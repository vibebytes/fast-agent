import assert from 'node:assert/strict';
import test, {type TestContext} from 'node:test';
import {JSDOM} from 'jsdom';
import React, {act} from 'react';
import type {GitStatus} from '@fast-ide/session-view';

type ProbeProps = {projectPath: string | null; refreshKey: string};

/**
 * The Changes panel is fed by a 12s poll plus focus and code-change triggers. Every reply is a fresh
 * object off IPC, so an unchanged working tree must not reach React state — otherwise the whole
 * App -> RightWorkbench -> ChangesPane tree re-renders thousands of file rows per poll.
 */
async function setup(t: TestContext, reply: () => GitStatus) {
	const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
		url: 'http://localhost/'
	});
	const g = globalThis as Record<string, unknown>;
	g.window = dom.window;
	g.document = dom.window.document;
	Object.defineProperty(g, 'navigator', {value: dom.window.navigator, configurable: true});
	g.IS_REACT_ACT_ENVIRONMENT = true;
	let calls = 0;
	const forced: boolean[] = [];
	(dom.window as unknown as Record<string, unknown>).fastIde = {
		gitStatus: async (force?: boolean) => {
			calls += 1;
			forced.push(force === true);
			return reply();
		}
	};

	const {createRoot} = await import('react-dom/client');
	const {useGitStatus} = await import('./useGitStatus');
	const seen: Array<GitStatus | null> = [];
	let refreshForce: (() => void) | null = null;
	const Probe = (props: ProbeProps) => {
		const {gitStatus, refreshGitForce} = useGitStatus(props.projectPath, props.refreshKey);
		refreshForce = refreshGitForce;
		seen.push(gitStatus);
		return null;
	};
	const container = dom.window.document.getElementById('root')!;
	const root = createRoot(container);
	t.after(() => {
		act(() => root.unmount());
		dom.window.close();
	});
	const settle = () =>
		act(async () => {
			await new Promise(resolve => setTimeout(resolve, 20));
		});
	const mount = (refreshKey: string) =>
		act(async () => {
			root.render(React.createElement(Probe, {projectPath: '/ws', refreshKey}));
		});
	return {
		mount,
		seen,
		calls: () => calls,
		forced: () => forced,
		refresh: () => refreshForce?.(),
		settle
	};
}

const snapshot = (branch: string): GitStatus => ({
	branch,
	dirty: true,
	files: [{path: 'a.txt', kind: 'modified'}],
	repos: [{path: '', name: 'project', branch, files: [{path: 'a.txt', kind: 'modified'}]}]
});

test('an unchanged snapshot does not reach React state', async t => {
	const {mount, seen, calls, settle} = await setup(t, () => snapshot('main'));
	await mount('');
	await settle();
	const boot = seen.at(-1);
	assert.ok(boot, 'boot poll should deliver a snapshot');
	assert.equal(calls(), 1);

	await mount('b');
	const afterRerender = seen.length;
	await settle();

	assert.equal(calls(), 2, 'code-change trigger must re-ask the main process');
	assert.equal(seen.length, afterRerender, 'identical snapshot must not re-render');
	assert.equal(seen.at(-1), boot, 'snapshot identity stays stable');
});

test('a changed working tree replaces the snapshot', async t => {
	let branch = 'main';
	const {mount, seen, settle} = await setup(t, () => snapshot(branch));
	await mount('');
	await settle();
	assert.equal(seen.at(-1)?.branch, 'main');

	branch = 'feature';
	await mount('b');
	await settle();

	assert.equal(seen.at(-1)?.branch, 'feature');
});

test('becoming visible refreshes immediately instead of waiting for the poll', async t => {
	const {mount, calls, settle} = await setup(t, () => snapshot('main'));
	await mount('');
	await settle();
	const afterBoot = calls();
	assert.equal(afterBoot, 1);

	const doc = (globalThis as unknown as {document: Document}).document;
	const win = (globalThis as unknown as {window: {Event: typeof Event}}).window;
	let direct = 0;
	doc.addEventListener('visibilitychange', () => {
		direct += 1;
	});
	let visibility: 'hidden' | 'visible' = 'hidden';
	Object.defineProperty(doc, 'visibilityState', {get: () => visibility, configurable: true});
	doc.dispatchEvent(new win.Event('visibilitychange'));
	await settle();
	assert.equal(direct, 1, 'a directly registered listener must see the event');
	assert.equal(calls(), afterBoot, 'a hidden window must not spend a scan');

	visibility = 'visible';
	assert.equal(doc.visibilityState, 'visible', 'the test must really flip visibility');
	doc.dispatchEvent(new win.Event('visibilitychange'));
	await settle();
	assert.equal(calls(), afterBoot + 1, 'regaining visibility must refresh right away');
});

test('pressing refresh forces a probe and reaches React state even when nothing changed', async t => {
	const {mount, seen, forced, refresh, settle} = await setup(t, () => snapshot('main'));
	await mount('');
	await settle();
	const before = seen.length;

	await act(async () => {
		refresh();
		await new Promise(resolve => setTimeout(resolve, 20));
	});

	assert.equal(forced().at(-1), true, 'refresh must ask the main process for a forced probe');
	assert.equal(seen.length, before + 1, 'refresh must reach React state even when the bytes match');
});
