import assert from 'node:assert/strict';
import test from 'node:test';
import {JSDOM} from 'jsdom';
import React, {act} from 'react';
import type {LiveProc, TimelineItem} from '@fast-ide/session-view';
import type {WorkspaceStore} from './workspaceStore';
import {timelineItemEqual} from './timelineItemEqual';

type ToolItem = Extract<TimelineItem, {kind: 'tool'}>;

type Mods = {
	dom: JSDOM;
	createRoot: typeof import('react-dom/client').createRoot;
	ProcessRow: (props: {
		item: ToolItem;
		store?: WorkspaceStore;
		taskId?: string;
	}) => React.ReactElement;
	formatProcBudget: (ms: number) => string;
	shellT: (key: string, params?: Record<string, string | number>) => string;
	onProcLogOpen: (
		fn: (request: {
			logPath: string;
			procId?: string;
			command?: string;
			sessionId?: string;
		}) => void
	) => () => void;
};

let shared: Promise<Mods> | null = null;

function setupDom(): JSDOM {
	const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost/'});
	const g = globalThis as Record<string, unknown>;
	g.React = React;
	g.window = dom.window;
	g.document = dom.window.document;
	Object.defineProperty(g, 'navigator', {
		value: dom.window.navigator,
		configurable: true,
		writable: true
	});
	const w = dom.window as unknown as Record<string, unknown>;
	for (const key of [
		'HTMLElement',
		'Element',
		'Node',
		'SVGElement',
		'Event',
		'KeyboardEvent',
		'MouseEvent',
		'CustomEvent',
		'HTMLInputElement',
		'HTMLButtonElement',
		'HTMLSelectElement',
		'HTMLTextAreaElement',
		'HTMLAnchorElement',
		'HTMLIframeElement',
		'HTMLHtmlElement',
		'HTMLBodyElement',
		'HTMLDivElement',
		'HTMLSpanElement',
		'Range',
		'NodeFilter',
		'ShadowRoot',
		'Document',
		'DocumentFragment',
		'DOMRect',
		'DOMRectReadOnly'
	]) {
		const value = w[key];
		if (value === undefined) continue;
		g[key] = value;
	}
	g.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
	g.requestAnimationFrame = (cb: (t: number) => void) => setTimeout(() => cb(0), 0);
	g.cancelAnimationFrame = (id: ReturnType<typeof setTimeout>) => clearTimeout(id);
	g.ResizeObserver = class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
	w.ResizeObserver = g.ResizeObserver;
	w.requestAnimationFrame = g.requestAnimationFrame;
	w.cancelAnimationFrame = g.cancelAnimationFrame;
	dom.window.HTMLElement.prototype.scrollIntoView = () => {};
	dom.window.HTMLElement.prototype.hasPointerCapture = () => false;
	dom.window.HTMLElement.prototype.releasePointerCapture = () => {};
	dom.window.HTMLElement.prototype.setPointerCapture = () => {};
	g.IS_REACT_ACT_ENVIRONMENT = true;
	return dom;
}

async function loadMods(): Promise<Mods> {
	if (!shared) {
		shared = (async () => {
			const dom = setupDom();
			const [{createRoot}, rowMod, tMod, openMod] = await Promise.all([
				import('react-dom/client'),
				import('./ProcessRow'),
				import('./i18n/t'),
				import('./procLog/openRequest')
			]);
			return {
				dom,
				createRoot,
				ProcessRow: rowMod.ProcessRow,
				formatProcBudget: rowMod.formatProcBudget,
				shellT: tMod.shellT,
				onProcLogOpen: openMod.onProcLogOpen
			};
		})();
	}
	return shared;
}

function liveProc(over: Partial<LiveProc> & {procId: string}): LiveProc {
	return {
		command: 'sbt test',
		status: 'running',
		startedAt: Date.now(),
		...over
	};
}

type FakeStore = {
	store: WorkspaceStore;
	setProcs: (next: LiveProc[]) => void;
};

function fakeStore(initial: LiveProc[] = []): FakeStore {
	let current = initial;
	const listeners = new Set<() => void>();
	const store = {
		getTranscript: () => ({liveProcs: current}),
		subscribeTranscript: (_taskId: string | null, listener: () => void) => {
			listeners.add(listener);
			return () => listeners.delete(listener);
		}
	};
	return {
		store: store as unknown as WorkspaceStore,
		setProcs(next: LiveProc[]) {
			current = next;
			for (const fn of [...listeners]) fn();
		}
	};
}

function makeTool(over: Partial<ToolItem> & {tool: string}): ToolItem {
	return {
		kind: 'tool',
		id: 'tool-1',
		status: 'success',
		title: '',
		command: null,
		output: null,
		exitCode: null,
		summary: null,
		...over
	} as ToolItem;
}

async function render(
	item: ToolItem,
	opts: {store?: WorkspaceStore} = {}
): Promise<{container: HTMLElement; unmount: () => Promise<void>; mods: Mods}> {
	const mods = await loadMods();
	const container = mods.dom.window.document.createElement('div');
	mods.dom.window.document.body.appendChild(container);
	const root = mods.createRoot(container);
	await act(async () => {
		root.render(
			React.createElement(mods.ProcessRow, {item, store: opts.store, taskId: 'task-1'})
		);
	});
	return {
		container,
		mods,
		unmount: async () => {
			await act(async () => root.unmount());
			container.remove();
		}
	};
}

test('process rows never leak raw shell tool names or envelope fragments', async () => {
	const mods = await loadMods();
	const {ProcessRow} = mods;
	const cases: Array<{item: ToolItem; expect?: string}> = [
		{
			item: makeTool({
				tool: 'shell_wait',
				status: 'running',
				title: 'shell_wait',
				summary: 'id: 84f902e3 · timeout: 3600s',
				procMeta: {action: 'wait', mode: 'bg', procId: 'p', command: 'sbt test'}
			}),
			expect: 'sbt test'
		},
		{
			item: makeTool({
				tool: 'shell_wait',
				status: 'running',
				summary: 'id: 84f902e3 · timeout: 3600s',
				procMeta: {action: 'wait', mode: 'bg'}
			}),
			expect: mods.shellT('shell.toolCard.procWaitingBgFallback')
		},
		{
			item: makeTool({
				tool: 'shell_kill',
				procMeta: {action: 'kill', mode: 'bg', procId: 'p', command: 'npm run dev'}
			}),
			expect: 'npm run dev'
		},
		{
			item: makeTool({
				tool: 'shell_kill',
				procMeta: {action: 'kill', mode: 'bg', procId: 'p'}
			}),
			expect: mods.shellT('shell.toolCard.procStoppedBgFallback')
		},
		{
			item: makeTool({
				tool: 'shell_list',
				procMeta: {action: 'list', mode: 'bg'}
			}),
			expect: mods.shellT('shell.toolCard.procListBg')
		}
	];

	const container = mods.dom.window.document.createElement('div');
	mods.dom.window.document.body.appendChild(container);
	const root = mods.createRoot(container);
	try {
		for (const c of cases) {
			await act(async () => {
				root.render(React.createElement(ProcessRow, {item: c.item, taskId: 'task-1'}));
			});
			const text = container.textContent ?? '';
			assert.ok(text.length > 0, 'row renders visible text');
			for (const banned of ['shell_wait', 'shell_kill', 'shell_list', 'timeout:', 'id:']) {
				assert.equal(text.includes(banned), false, `row must not show "${banned}": ${text}`);
			}
			if (c.expect) assert.ok(text.includes(c.expect), `expected "${c.expect}" in "${text}"`);
		}
	} finally {
		await act(async () => root.unmount());
		container.remove();
	}
});

test('running wait stays one line until live output arrives, then shows a 2-row ticker', async () => {
	const mods = await loadMods();
	const item = makeTool({
		tool: 'shell_wait',
		status: 'running',
		procMeta: {action: 'wait', mode: 'bg', procId: 'p9', command: 'sbt test'}
	});

	const quiet = await render(item);
	try {
		assert.equal(quiet.container.querySelector('[data-live-ticker]'), null);
		assert.equal(quiet.container.querySelector('[data-proc-expanded]'), null);
		assert.ok((quiet.container.textContent ?? '').includes('sbt test'));
	} finally {
		await quiet.unmount();
	}

	const fake = fakeStore([
		liveProc({
			procId: 'p9',
			outputPreview: 'l1\nl2\nl3\nl4\n'
		})
	]);
	const live = await render(item, {store: fake.store});
	try {
		const ticker = live.container.querySelector('[data-live-ticker]');
		assert.ok(ticker, 'live ticker appears once output is streaming');
		assert.equal(ticker?.getAttribute('data-ticker-rows'), '2');
		const tickerText = ticker?.textContent ?? '';
		assert.ok(tickerText.includes('l3'), `ticker shows l3: ${tickerText}`);
		assert.ok(tickerText.includes('l4'), `ticker shows l4: ${tickerText}`);
		assert.equal(tickerText.includes('l1'), false);
		assert.equal(tickerText.includes('l2'), false);
	} finally {
		await live.unmount();
	}
});

test('foreground success collapses to one line; failure exposes the last two output lines', async () => {
	const mods = await loadMods();
	const ok = makeTool({
		tool: 'shell',
		status: 'success',
		exitCode: '0',
		output: 'M a.ts',
		procMeta: {
			action: 'run',
			mode: 'fg',
			procId: 'p1',
			command: 'git status',
			envelopeStatus: 'exited'
		}
	});
	const okRender = await render(ok);
	try {
		assert.equal(okRender.container.querySelector('[data-live-ticker]'), null);
		assert.equal(okRender.container.querySelector('[data-proc-expanded]'), null);
		assert.ok((okRender.container.textContent ?? '').includes('git status'));
	} finally {
		await okRender.unmount();
	}

	const failed = makeTool({
		tool: 'shell',
		status: 'error',
		exitCode: '1',
		output: 'line1\nline2\nerror last',
		procMeta: {
			action: 'run',
			mode: 'fg',
			procId: 'p2',
			command: 'cargo test',
			envelopeStatus: 'exited'
		}
	});
	const failRender = await render(failed);
	try {
		const ticker = failRender.container.querySelector('[data-live-ticker]');
		assert.ok(ticker, 'failed command shows its tail');
		const tickerText = ticker?.textContent ?? '';
		assert.ok(tickerText.includes('line2'));
		assert.ok(tickerText.includes('error last'));
		assert.equal(tickerText.includes('line1'), false);
	} finally {
		await failRender.unmount();
	}
});

test('background starts and wait timeouts never paint as success; proc exit calms the row', async () => {
	const mods = await loadMods();
	const successLabel = mods.shellT('shell.toolCard.success');
	const bg = makeTool({
		tool: 'shell',
		status: 'success',
		procMeta: {
			action: 'run',
			mode: 'bg',
			procId: 'pb',
			command: 'npm run dev',
			envelopeStatus: 'running',
			envelopeReason: 'explicit_background'
		}
	});
	const fake = fakeStore([
		liveProc({procId: 'pb', command: 'npm run dev', outputPreview: 'ready on :3000\nwatching\n'})
	]);
	const bgRender = await render(bg, {store: fake.store});
	try {
		const text = bgRender.container.textContent ?? '';
		assert.ok(text.includes(mods.shellT('shell.toolCard.procStartedBg')), text);
		assert.equal(
			bgRender.container.querySelector(`[aria-label="${successLabel}"]`),
			null,
			'background start must not paint a success check'
		);
		assert.equal(
			bgRender.container.querySelector('[data-proc-state]')?.getAttribute('data-proc-state'),
			'backgrounded'
		);
		assert.equal(
			bgRender.container.querySelector('[data-proc-pulse]'),
			null,
			'background start stays calm without pulsing so shell_wait owns the live spotlight'
		);
		assert.equal(
			bgRender.container.querySelector('[data-proc-elapsed]'),
			null,
			'background start does not tick elapsed time'
		);
		assert.equal(
			text.includes('ready on :3000'),
			false,
			'background start collapses to L0 single line without duplicating live ticker'
		);

		await act(async () => {
			fake.setProcs([]);
		});
		assert.equal(
			bgRender.container.querySelector('[data-proc-state]')?.getAttribute('data-proc-state'),
			'done'
		);
	} finally {
		await bgRender.unmount();
	}

	const timeout = makeTool({
		tool: 'shell_wait',
		status: 'success',
		procMeta: {
			action: 'wait',
			mode: 'bg',
			procId: 'pw',
			command: 'sbt test',
			envelopeStatus: 'running',
			envelopeReason: 'wait_timeout',
			timeoutMs: 60000
		}
	});
	const timeoutRender = await render(timeout, {
		store: fakeStore([liveProc({procId: 'pw'})]).store
	});
	try {
		const text = timeoutRender.container.textContent ?? '';
		assert.ok(text.includes(mods.shellT('shell.toolCard.procStillRunningBg')), text);
		assert.equal(
			timeoutRender.container.querySelector(`[aria-label="${successLabel}"]`),
			null
		);
		assert.equal(
			timeoutRender.container
				.querySelector('[data-proc-state]')
				?.getAttribute('data-proc-state'),
			'still-running'
		);
	} finally {
		await timeoutRender.unmount();
	}
});

test('symbol-only expand button reveals command, output, budget and opens the proc log', async () => {
	const mods = await loadMods();
	const requests: Array<unknown> = [];
	const off = mods.onProcLogOpen(req => requests.push(req));
	try {
		const item = makeTool({
			tool: 'shell_wait',
			status: 'success',
			exitCode: '0',
			command: 'sbt test',
			output: '[info] line1\n[info] line2',
			procMeta: {
				action: 'wait',
				mode: 'bg',
				procId: '84f902e3-1111-2222-3333-444455556666',
				command: 'sbt test',
				outFile: '/ws/.fast/artifacts/terminal/84f902e3.log',
				timeoutMs: 3600000,
				tailLines: 50,
				envelopeStatus: 'exited'
			}
		});
		const view = await render(item);
		try {
			const btn = view.container.querySelector('button[aria-expanded]') as HTMLElement | null;
			assert.ok(btn, 'expand button present');
			assert.equal(btn?.textContent?.trim(), '', 'expand button is a pure symbol');
			assert.equal(btn?.getAttribute('aria-expanded'), 'false');
			assert.equal(btn?.getAttribute('aria-label'), mods.shellT('shell.toolCard.procExpand'));

			await act(async () => {
				btn?.dispatchEvent(new mods.dom.window.MouseEvent('click', {bubbles: true}));
			});
			assert.equal(btn?.getAttribute('aria-expanded'), 'true');

			const panel = view.container.querySelector('[data-proc-expanded]');
			assert.ok(panel, 'expanded panel mounts on click');
			const text = panel?.textContent ?? '';
			assert.ok(text.includes('sbt test'), 'expanded panel shows the command');
			assert.ok(text.includes('[info] line1'));
			assert.ok(text.includes('[info] line2'));
			assert.ok(text.includes('84f902e3'), 'short proc id chip');
			assert.ok(
				text.includes(
					mods.shellT('shell.toolCard.procWaitBudget', {
						budget: mods.formatProcBudget(3600000)
					})
				),
				`budget label shown: ${text}`
			);

			const logButton = panel?.querySelector('button[data-proc-log]') as HTMLElement | null;
			assert.ok(logButton, 'log file button present');
			assert.ok((logButton?.textContent ?? '').includes('84f902e3.log'));

			await act(async () => {
				logButton?.dispatchEvent(new mods.dom.window.MouseEvent('click', {bubbles: true}));
			});
			assert.deepEqual(requests, [
				{
					logPath: '/ws/.fast/artifacts/terminal/84f902e3.log',
					procId: '84f902e3-1111-2222-3333-444455556666',
					command: 'sbt test',
					sessionId: 'task-1'
				}
			]);

			// Clicking the header row itself toggles collapse / expand as well (§3.1).
			const header = view.container.querySelector('[data-proc-header]') as HTMLElement | null;
			assert.ok(header, 'header row exists');
			await act(async () => {
				header!.dispatchEvent(new mods.dom.window.MouseEvent('click', {bubbles: true}));
			});
			assert.equal(view.container.querySelector('[data-proc-expanded]'), null);
			await act(async () => {
				header!.dispatchEvent(new mods.dom.window.MouseEvent('click', {bubbles: true}));
			});
			assert.ok(view.container.querySelector('[data-proc-expanded]'));
		} finally {
			await view.unmount();
		}
	} finally {
		off();
	}
});

test('settled process rows show duration and foreground running shimmers only the verb', async () => {
	const mods = await loadMods();
	const settled = makeTool({
		tool: 'shell',
		status: 'success',
		exitCode: '0',
		startedAt: 1000,
		finishedAt: 85_000,
		procMeta: {action: 'run', mode: 'fg', command: 'git status --short', envelopeStatus: 'exited'}
	});
	const settledView = await render(settled);
	try {
		const elapsed = settledView.container.querySelector('[data-proc-elapsed]');
		assert.equal(elapsed?.textContent, '1m 24s');
		assert.ok(settledView.container.querySelector('[data-proc-badge="done"]'));
		assert.equal(settledView.container.querySelector('[data-proc-pulse]'), null);
	} finally {
		await settledView.unmount();
	}

	const runningFg = makeTool({
		tool: 'shell',
		status: 'running',
		startedAt: Date.now() - 3000,
		procMeta: {action: 'run', mode: 'fg', command: 'cargo test --workspace'}
	});
	const runningView = await render(runningFg);
	try {
		const text = runningView.container.textContent ?? '';
		assert.ok(text.includes(mods.shellT('shell.toolCard.procRunFallback')), text);
		assert.ok(text.includes('cargo test --workspace'), text);
		assert.ok(
			runningView.container.querySelector('[data-proc-badge="running"] [data-proc-pulse]'),
			'running foreground row renders visible breathing pulse inside badge'
		);
		// The command keeps its two-tone split (head + args) instead of wrapping the whole command in shimmer.
		const spans = [...runningView.container.querySelectorAll('span.font-mono')].map(
			el => el.textContent
		);
		assert.ok(spans.includes('cargo'), `expected command head span, got ${JSON.stringify(spans)}`);
		assert.ok(
			spans.includes(' test --workspace'),
			`expected command args span, got ${JSON.stringify(spans)}`
		);
	} finally {
		await runningView.unmount();
	}
});

test('timelineItemEqual tracks procMeta and finishedAt changes', () => {
	const a = makeTool({
		tool: 'shell_wait',
		startedAt: 1000,
		finishedAt: 2000,
		procMeta: {
			action: 'wait',
			mode: 'bg',
			procId: 'p1',
			command: 'sbt test',
			envelopeStatus: 'running'
		}
	});
	const meta = a.procMeta!;
	assert.equal(timelineItemEqual(a, {...a, procMeta: {...meta}}), true);
	assert.equal(timelineItemEqual(a, {...a, finishedAt: 3000}), false);
	assert.equal(timelineItemEqual(a, {...a, procMeta: {...meta, command: 'cargo test'}}), false);
	assert.equal(timelineItemEqual(a, {...a, procMeta: {...meta, envelopeStatus: 'exited'}}), false);
	assert.equal(
		timelineItemEqual(a, {...a, procMeta: {...meta, envelopeReason: 'wait_timeout'}}),
		false
	);
});

test('rendering ProcessRow never mutates liveProcs', async () => {
	const mods = await loadMods();
	const fake = fakeStore([
		liveProc({procId: 'pz', command: 'sbt test', outputPreview: 'a\nb\n'})
	]);
	const before = fake.store.getTranscript('task-1').liveProcs;
	const beforeJson = JSON.stringify(before);
	const item = makeTool({
		tool: 'shell_wait',
		status: 'running',
		procMeta: {action: 'wait', mode: 'bg', procId: 'pz', command: 'sbt test'}
	});
	const view = await render(item, {store: fake.store});
	const btn = view.container.querySelector('button[aria-expanded]');
	try {
		if (btn) {
			await act(async () => {
				btn.dispatchEvent(new mods.dom.window.MouseEvent('click', {bubbles: true}));
			});
		}
	} finally {
		await view.unmount();
	}
	assert.equal(fake.store.getTranscript('task-1').liveProcs, before);
	assert.equal(JSON.stringify(fake.store.getTranscript('task-1').liveProcs), beforeJson);
});

test('expanded background start never dumps raw ShellEnvelope JSON and prefers live output', async () => {
	const mods = await loadMods();
	const rawEnvelope = JSON.stringify({
		status: 'running',
		outputPreview: '',
		outFile: '/ws/.fast/artifacts/terminal/bbb1d436.log',
		procId: 'bbb1d436-30bc-4f49-ba4a-7361d57316a',
		exitCode: null,
		reason: 'explicit_background'
	});
	const fake = fakeStore([
		liveProc({
			procId: 'bbb1d436-30bc-4f49-ba4a-7361d57316a',
			command: 'python3 monitor.py',
			outputPreview: ''
		})
	]);
	const item = makeTool({
		tool: 'shell',
		status: 'success',
		output: rawEnvelope,
		procMeta: {
			action: 'run',
			mode: 'bg',
			procId: 'bbb1d436-30bc-4f49-ba4a-7361d57316a',
			command: 'python3 monitor.py',
			outFile: '/ws/.fast/artifacts/terminal/bbb1d436.log',
			envelopeStatus: 'running',
			envelopeReason: 'explicit_background'
		}
	});
	const view = await render(item, {store: fake.store});
	try {
		assert.equal(
			view.container.textContent?.includes('explicit_background'),
			false,
			'collapsed ticker must not leak raw envelope JSON'
		);
		const btn = view.container.querySelector('button[aria-expanded]') as HTMLElement;
		await act(async () => {
			btn.dispatchEvent(new mods.dom.window.MouseEvent('click', {bubbles: true}));
		});
		const panel = view.container.querySelector('[data-proc-expanded]');
		assert.ok(panel, 'expanded panel present');
		assert.equal(
			panel?.textContent?.includes('explicit_background'),
			false,
			'expanded panel must not dump raw ShellEnvelope JSON'
		);
		assert.equal(panel?.textContent?.includes('outputPreview'), false);

		await act(async () => {
			fake.setProcs([
				liveProc({
					procId: 'bbb1d436-30bc-4f49-ba4a-7361d57316a',
					command: 'python3 monitor.py',
					outputPreview: '[monitor] step 1 ok\n'
				})
			]);
		});
		assert.ok(panel?.textContent?.includes('[monitor] step 1 ok'));
	} finally {
		await view.unmount();
	}
});
