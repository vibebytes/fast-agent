import assert from 'node:assert/strict';
import test from 'node:test';
import {JSDOM} from 'jsdom';
import React, {act} from 'react';
import type {LiveProc} from '@fast-ide/session-view';
import type {AgentReview} from '../review/useAgentReview';
import type {WorkspaceStore} from '../workspaceStore';

type FastIdeStub = {
	getWorkspaceFile: (path: string) => Promise<
		| {ok: true; content: string; relativePath?: string; mtime?: number; bytes?: number}
		| {ok: false; error: string; code?: string}
	>;
	saveWorkspaceFile: (...args: unknown[]) => Promise<unknown>;
	listExtensions: () => Promise<{ok: true; extensions: []}>;
	onBridgeEvent: (cb: (payload: {event: unknown; projectId?: string}) => void) => () => void;
	getProject: () => Promise<{bridgeConnectionId: null}>;
	listWorkspaceDir: () => Promise<{ok: true; entries: []}>;
	listSessionArchives: () => Promise<[]>;
	onSessionArchive: () => () => void;
	mintSurfaceToken: () => Promise<{ok: false}>;
};

type Mods = {
	dom: JSDOM;
	createRoot: typeof import('react-dom/client').createRoot;
	ProcLogPane: typeof import('./ProcLogPane').ProcLogPane;
	RightWorkbench: typeof import('../RightWorkbench').RightWorkbench;
	procLogTab: typeof import('../railTabs').procLogTab;
	procLogTabId: typeof import('../railTabs').procLogTabId;
	newTabOptions: typeof import('../railTabs').newTabOptions;
	railTabTitle: typeof import('../railTabs').railTabTitle;
	railTabTooltip: typeof import('../railTabs').railTabTooltip;
	requestOpenProcLog: typeof import('../procLog/openRequest').requestOpenProcLog;
	onProcLogOpenRequest: typeof import('../procLog/openRequest').onProcLogOpenRequest;
	shellT: typeof import('../i18n/t').shellT;
};

let shared: Promise<Mods> | null = null;

function setupDom(): JSDOM {
	const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'http://localhost/'});
	const g = globalThis as Record<string, unknown>;
	const w = dom.window as unknown as Record<string, unknown>;
	g.window = dom.window;
	g.document = dom.window.document;
	Object.defineProperty(g, 'navigator', {
		value: dom.window.navigator,
		configurable: true,
		writable: true
	});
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
		'HTMLDivElement',
		'HTMLSpanElement',
		'Range',
		'NodeFilter',
		'Document',
		'DocumentFragment',
		'DOMRect',
		'DOMRectReadOnly'
	]) {
		const value = w[key];
		if (value !== undefined) g[key] = value;
	}
	g.getComputedStyle = dom.window.getComputedStyle.bind(dom.window);
	g.requestAnimationFrame = (cb: (t: number) => void) => setTimeout(() => cb(0), 0);
	g.cancelAnimationFrame = (id: ReturnType<typeof setTimeout>) => clearTimeout(id);
	g.ResizeObserver = class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
	g.IntersectionObserver = class {
		observe() {}
		unobserve() {}
		disconnect() {}
	};
	w.ResizeObserver = g.ResizeObserver;
	w.IntersectionObserver = g.IntersectionObserver;
	w.requestAnimationFrame = g.requestAnimationFrame;
	w.cancelAnimationFrame = g.cancelAnimationFrame;
	dom.window.HTMLElement.prototype.scrollIntoView = () => {};
	dom.window.HTMLElement.prototype.hasPointerCapture = () => false;
	dom.window.HTMLElement.prototype.releasePointerCapture = () => {};
	dom.window.HTMLElement.prototype.setPointerCapture = () => {};
	w.matchMedia = () => ({
		matches: false,
		addEventListener() {},
		removeEventListener() {},
		addListener() {},
		removeListener() {},
		onchange: null,
		dispatchEvent: () => false,
		media: ''
	});
	g.IS_REACT_ACT_ENVIRONMENT = true;
	return dom;
}

function setFastIde(dom: JSDOM, over: Partial<FastIdeStub> = {}): FastIdeStub {
	const stub: FastIdeStub = {
		getWorkspaceFile: async () => ({ok: true, content: ''}),
		saveWorkspaceFile: async () => ({ok: true}),
		listExtensions: async () => ({ok: true, extensions: []}),
		onBridgeEvent: () => () => {},
		getProject: async () => ({bridgeConnectionId: null}),
		listWorkspaceDir: async () => ({ok: true, entries: []}),
		listSessionArchives: async () => [],
		onSessionArchive: () => () => {},
		mintSurfaceToken: async () => ({ok: false}),
		...over
	};
	(dom.window as unknown as Record<string, unknown>).fastIde = stub;
	(globalThis as Record<string, unknown>).fastIde = stub;
	return stub;
}

async function loadMods(): Promise<Mods> {
	if (!shared) {
		shared = (async () => {
			const dom = setupDom();
			setFastIde(dom);
			const [
				{createRoot},
				paneMod,
				workbenchMod,
				railMod,
				openMod,
				tMod
			] = await Promise.all([
				import('react-dom/client'),
				import('./ProcLogPane'),
				import('../RightWorkbench'),
				import('../railTabs'),
				import('../procLog/openRequest'),
				import('../i18n/t')
			]);
			return {
				dom,
				createRoot,
				ProcLogPane: paneMod.ProcLogPane,
				RightWorkbench: workbenchMod.RightWorkbench,
				procLogTab: railMod.procLogTab,
				procLogTabId: railMod.procLogTabId,
				newTabOptions: railMod.newTabOptions,
				railTabTitle: railMod.railTabTitle,
				railTabTooltip: railMod.railTabTooltip,
				requestOpenProcLog: openMod.requestOpenProcLog,
				onProcLogOpenRequest: openMod.onProcLogOpenRequest,
				shellT: tMod.shellT
			};
		})();
	}
	return shared;
}

function mockReview(): AgentReview {
	return {
		list: {changes: []},
		pending: [],
		diff: null,
		diffFor: () => undefined,
		fileDiff: async () => null,
		busy: false,
		notice: null,
		expired: new Set(),
		refresh: () => {},
		keep: async () => true,
		planUndo: async () => null,
		applyUndo: async () => true,
		redo: async () => true,
		reviewDiffOn: false
	} as unknown as AgentReview;
}

function fakeStore(initial: LiveProc[] = []) {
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

async function flush(ms = 20): Promise<void> {
	await act(async () => {
		await new Promise(resolve => setTimeout(resolve, ms));
	});
}

test('railTabs exposes procLogTab/procLogTabId, tooltip, and excludes proc-log from newTabOptions', async () => {
	const mods = await loadMods();
	const path = '/ws/.fast/artifacts/terminal/84f902e3.log';
	const tab = mods.procLogTab({
		logPath: path,
		procId: '84f902e3-1111',
		command: 'sbt test',
		sessionId: 'sess-1'
	});
	assert.equal(tab.kind, 'proc-log');
	assert.equal(tab.title, '84f902e3.log');
	assert.equal(tab.id, mods.procLogTabId(path));
	assert.deepEqual(tab.procLog, {
		logPath: path,
		procId: '84f902e3-1111',
		command: 'sbt test',
		sessionId: 'sess-1'
	});
	assert.equal(mods.railTabTitle(tab), '84f902e3.log');
	assert.equal(mods.railTabTooltip(tab), `sbt test\n${path}`);
	assert.equal(
		mods.newTabOptions().some(opt => (opt.kind as string) === 'proc-log'),
		false,
		'proc-log must not appear in + new tab menu'
	);
});

test('ProcLogPane renders read-only tinted log with zero controls and never saves', async () => {
	const mods = await loadMods();
	let saveCalls = 0;
	let requestedPath = '';
	setFastIde(mods.dom, {
		getWorkspaceFile: async p => {
			requestedPath = p;
			return {
				ok: true,
				content: '[info] Compiling 12 Scala sources\nerror: something failed\n'
			};
		},
		saveWorkspaceFile: async () => {
			saveCalls++;
			return {ok: true};
		}
	});

	const container = mods.dom.window.document.createElement('div');
	mods.dom.window.document.body.appendChild(container);
	const root = mods.createRoot(container);
	try {
		const tab = mods.procLogTab({
			logPath: '/ws/.fast/artifacts/terminal/84f902e3.log',
			procId: '84f902e3'
		});
		await act(async () => {
			root.render(
				React.createElement(mods.ProcLogPane, {
					tab,
					project: {id: 'p1', name: 'ws', path: '/ws', workspaceId: null},
					active: true
				})
			);
		});
		await flush();

		assert.equal(requestedPath, '.fast/artifacts/terminal/84f902e3.log');
		assert.equal(saveCalls, 0);
		assert.equal(container.querySelectorAll('button').length, 0, 'zero buttons');
		assert.equal(container.querySelectorAll('input').length, 0, 'zero inputs');
		const text = container.textContent ?? '';
		assert.ok(text.includes('[info] Compiling 12 Scala sources'), text);
		assert.ok(text.includes('error: something failed'), text);
		assert.ok(container.querySelector('[data-scrollable]'), 'scrollable log surface');
	} finally {
		await act(async () => root.unmount());
		container.remove();
	}
});

test('ProcLogPane handles missing file without alert and renders empty-log fallback', async () => {
	const mods = await loadMods();
	let alertCalls = 0;
	(mods.dom.window as unknown as Record<string, unknown>).alert = () => {
		alertCalls++;
	};
	setFastIde(mods.dom, {
		getWorkspaceFile: async () => ({ok: false, error: 'missing', code: 'missing'})
	});

	const container = mods.dom.window.document.createElement('div');
	mods.dom.window.document.body.appendChild(container);
	const root = mods.createRoot(container);
	try {
		const tab = mods.procLogTab({logPath: '.fast/artifacts/terminal/missing.log'});
		await act(async () => {
			root.render(React.createElement(mods.ProcLogPane, {tab, active: true}));
		});
		await flush();

		assert.equal(alertCalls, 0, 'must never call window.alert');
		assert.ok(
			(container.textContent ?? '').includes(mods.shellT('shell.toolCard.procLogLoadFailed')),
			container.textContent ?? ''
		);

		setFastIde(mods.dom, {
			getWorkspaceFile: async () => ({ok: true, content: ''})
		});
		const emptyTab = mods.procLogTab({logPath: '.fast/artifacts/terminal/empty.log'});
		await act(async () => {
			root.render(React.createElement(mods.ProcLogPane, {tab: emptyTab, active: true}));
		});
		await flush();

		assert.ok(
			(container.textContent ?? '').includes(mods.shellT('shell.toolCard.procLogEmpty')),
			container.textContent ?? ''
		);
	} finally {
		await act(async () => root.unmount());
		container.remove();
	}
});

test('ProcLogPane polls silently while active and alive, and stops when exited or inactive', async () => {
	const mods = await loadMods();
	let reads = 0;
	setFastIde(mods.dom, {
		getWorkspaceFile: async () => {
			reads++;
			return {ok: true, content: `line-${reads}\n`};
		}
	});
	const fake = fakeStore([
		{procId: 'p-live', command: 'sbt test', status: 'running', startedAt: Date.now()}
	]);
	const tab = mods.procLogTab({
		logPath: '.fast/artifacts/terminal/p-live.log',
		procId: 'p-live',
		sessionId: 'sess-1'
	});

	const container = mods.dom.window.document.createElement('div');
	mods.dom.window.document.body.appendChild(container);
	const root = mods.createRoot(container);
	try {
		await act(async () => {
			root.render(
				React.createElement(mods.ProcLogPane, {
					tab,
					active: true,
					store: fake.store,
					pollIntervalMs: 30
				})
			);
		});
		await flush(95);
		assert.ok(reads >= 2, `expected repeated polling while alive, got ${reads}`);
		assert.ok((container.textContent ?? '').includes(`line-${reads}`));

		// Process exits → polling stops.
		await act(async () => {
			fake.setProcs([]);
		});
		await flush(25);
		const afterExit = reads;
		await flush(90);
		assert.equal(reads, afterExit, 'must stop polling once process is no longer live');

		// Process alive again, but tab becomes inactive → no polling.
		await act(async () => {
			fake.setProcs([
				{procId: 'p-live', command: 'sbt test', status: 'running', startedAt: Date.now()}
			]);
			root.render(
				React.createElement(mods.ProcLogPane, {
					tab,
					active: false,
					store: fake.store,
					pollIntervalMs: 30
				})
			);
		});
		await flush(25);
		const whileInactive = reads;
		await flush(90);
		assert.equal(reads, whileInactive, 'must not poll while tab is inactive');
	} finally {
		await act(async () => root.unmount());
		container.remove();
	}
});

test('collapsed backlog expands rail, drains on RightWorkbench mount, and deduplicates same logPath', async () => {
	const mods = await loadMods();
	setFastIde(mods.dom, {
		getWorkspaceFile: async () => ({ok: true, content: 'hello from log\n'})
	});

	const railSignals: string[] = [];
	const offRail = mods.onProcLogOpenRequest(req => railSignals.push(req.logPath));
	const logPath = '/ws/.fast/artifacts/terminal/84f902e3.log';

	// Request fires while RightWorkbench is unmounted (collapsed rail).
	mods.requestOpenProcLog({logPath, procId: '84f902e3', command: 'sbt test', sessionId: 's1'});
	assert.deepEqual(railSignals, [logPath]);

	const container = mods.dom.window.document.createElement('div');
	mods.dom.window.document.body.appendChild(container);
	const root = mods.createRoot(container);
	try {
		await act(async () => {
			root.render(
				React.createElement(mods.RightWorkbench, {
					changes: [],
					project: {id: 'p1', name: 'ws', path: '/ws', workspaceId: null},
					layout: 'coding',
					onCollapse: () => {},
					review: mockReview()
				})
			);
		});
		await flush();

		const expectedTooltip = `sbt test\n${logPath}`;
		const countTabs = () =>
			[...container.querySelectorAll('button')].filter(
				btn => btn.getAttribute('title') === expectedTooltip
			).length;
		const activeTab = () => container.querySelector('button[class*="font-medium"]');

		assert.equal(countTabs(), 1, 'backlog drained into one proc-log tab with command+path tooltip');
		assert.ok(activeTab()?.textContent?.includes('84f902e3.log'), 'proc-log tab is active');
		assert.ok((container.textContent ?? '').includes('hello from log'));

		// Switch away to Files, then request the same logPath again → focus existing tab without duplicating.
		const filesBtn = container.querySelector('button[title="Files"]') as HTMLElement | null;
		assert.ok(filesBtn, 'Files tab exists');
		await act(async () => {
			filesBtn!.dispatchEvent(new mods.dom.window.MouseEvent('click', {bubbles: true}));
		});
		assert.ok(activeTab()?.textContent?.includes('Files'));

		await act(async () => {
			mods.requestOpenProcLog({logPath, procId: '84f902e3', command: 'sbt test', sessionId: 's1'});
		});
		assert.equal(countTabs(), 1, 'same logPath must not create a duplicate tab');
		assert.ok(activeTab()?.textContent?.includes('84f902e3.log'), 're-focuses existing tab');
	} finally {
		offRail();
		await act(async () => root.unmount());
		container.remove();
	}
});

test('ProcLogPane skips re-render when polling returns unchanged content', async () => {
	const mods = await loadMods();
	let reads = 0;
	setFastIde(mods.dom, {
		getWorkspaceFile: async () => {
			reads++;
			return {ok: true, content: 'steady output\n'};
		}
	});
	const fake = fakeStore([
		{procId: 'p-steady', command: 'npm run dev', status: 'running', startedAt: Date.now()}
	]);
	const tab = mods.procLogTab({
		logPath: '.fast/artifacts/terminal/p-steady.log',
		procId: 'p-steady',
		sessionId: 'sess-1'
	});

	let commits = 0;
	const container = mods.dom.window.document.createElement('div');
	mods.dom.window.document.body.appendChild(container);
	const root = mods.createRoot(container);
	try {
		await act(async () => {
			root.render(
				React.createElement(
					React.Profiler,
					{
						id: 'proc-log',
						onRender: () => {
							commits++;
						}
					},
					React.createElement(mods.ProcLogPane, {
						tab,
						active: true,
						store: fake.store,
						pollIntervalMs: 25
					})
				)
			);
		});
		await flush(45);
		assert.ok((container.textContent ?? '').includes('steady output'));
		const commitsAfterLoad = commits;
		const readsAfterLoad = reads;
		await flush(120);
		assert.ok(reads >= readsAfterLoad + 2, `expected >=2 extra polls, got ${reads - readsAfterLoad}`);
		assert.equal(commits, commitsAfterLoad, 'unchanged poll content must not trigger re-renders');
	} finally {
		await act(async () => root.unmount());
		container.remove();
	}
});
