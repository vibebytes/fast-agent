/**
 * Full-stack E2E for「停止」/「插话」while a background Proc occupies the session:
 * the real engine binary over stdio (FAST_E2E_ENGINE, see e2e/engineSource.ts),
 * driven through the production BridgeClient + SessionController, a stub LLM that
 * scripts real `shell` / `shell_wait` tool calls, and a real OS `sleep` process.
 *
 * Contract (background-proc-composer-wake-design.md §4.2 / cancel matrix):
 *   Stop      → cancels the run AND kills the Proc; composer idle; no BackgroundWake.
 *   Interrupt → kills the Proc; the selected message runs well before the 10s H1
 *               deadline; the killed Proc never resurfaces as a BackgroundWake.
 */
import test from 'node:test';
import type {TestContext} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {startStubLlm, type StubLlm, type StubRequest, type StubResponder} from './e2e/stubLlmServer.js';
import {engineCommandFor, makeEngineFixture, stubProviderCommand, type EngineFixture} from './e2e/engineE2eFixture.js';
import {EngineSessionHarness} from './e2e/sessionHarness.js';
import type {TaskRecord} from './sessionContracts.js';

const WAKE_PROMPT = 'Background task(s) finished';
const BOOT_MS = 180_000;
/** Interrupt hard timeout is 10s; settling must land well inside it. */
const INTERRUPT_SETTLE_MS = 6_000;

type Msg = {role?: string; content?: unknown};
const messagesOf = (req: StubRequest): Msg[] => (req.messages as Msg[] | undefined) ?? [];
const textOf = (m: Msg | undefined): string =>
	m === undefined ? '' : typeof m.content === 'string' ? m.content : JSON.stringify(m.content ?? '');
const lastUser = (req: StubRequest): string => textOf([...messagesOf(req)].reverse().find(m => m.role === 'user'));
const isWake = (req: StubRequest): boolean => lastUser(req).includes(WAKE_PROMPT);

/**
 * `bg-wait` → spawn a background sleep, then block the run on shell_wait (the 08:59 shape).
 * `bg-only` → spawn a background sleep and finish the turn (only the Proc occupies the session).
 */
function procScript(sleepCmd: string): StubResponder {
	return req => {
		// Title generation and other side calls carry no tools: never script a tool call there.
		if (!Array.isArray(req.tools) || req.tools.length === 0) return {text: 'title'};
		const msgs = messagesOf(req);
		const last = msgs[msgs.length - 1];
		const user = lastUser(req);
		if (user.includes(WAKE_PROMPT)) return {text: 'woke up'};
		if (last?.role === 'tool') {
			const body = textOf(last);
			const procId = /procId\\*"\s*:\s*\\*"([^"\\]+)/.exec(body)?.[1];
			if (procId && user.includes('bg-wait') && body.includes('running')) {
				return {toolCalls: [{name: 'shell_wait', arguments: {procId, timeout_ms: 120_000}}]};
			}
			return {text: 'background started'};
		}
		if (user.includes('bg-wait') || user.includes('bg-only')) {
			return {toolCalls: [{name: 'shell', arguments: {command: sleepCmd, is_background: true}}]};
		}
		return {text: 'ack'};
	};
}

const procAlive = (pattern: string): boolean => spawnSync('pgrep', ['-f', pattern]).status === 0;

const WATCHED = new Set([
	'command_result', 'run_cancelled', 'run_done', 'run_failed', 'turn_started', 'turn_finished',
	'turn_cancelled', 'proc_updated', 'background_task_completed', 'background_wake_suppressed', 'follow_up_changed'
]);

/** Composer + wire state for a failed settle — the harness tail alone hides which layer stuck. */
function settleState(b: {h: EngineSessionHarness; task: TaskRecord}): string {
	const t = b.task.transcript;
	return [
		`gate=${JSON.stringify(b.h.controller.gate())}`,
		`chrome=${JSON.stringify(t.chrome)}`,
		`liveProcs=${JSON.stringify(t.liveProcs ?? [])}`,
		`streaming=${t.entries.some(e => e.status === 'streaming')}`,
		'engine logs:',
		...b.h.logs
			.filter(l => /kill|cancel|proc|supervisor|executor|timeout|error/i.test(l))
			.slice(-50),
		'events:',
		...b.h.events
			.filter(e => WATCHED.has(e.type))
			.slice(-25)
			.map(e => `  ${JSON.stringify(e).slice(0, 260)}`)
	].join('\n');
}

async function awaitIdle(b: {h: EngineSessionHarness; task: TaskRecord}, what: string, timeoutMs: number): Promise<void> {
	const deadline = Date.now() + timeoutMs;
	while (b.h.controller.gate().runState !== 'idle') {
		if (Date.now() > deadline) assert.fail(`${what} timed out\n${settleState(b)}`);
		await new Promise(r => setTimeout(r, 200));
	}
}

type Booted = {
	h: EngineSessionHarness;
	task: TaskRecord;
	stub: StubLlm;
	sleepCmd: string;
	close: () => Promise<void>;
};

async function boot(t: TestContext, label: string): Promise<Booted | null> {
	const sleepCmd = `sleep 61.${1000 + Math.floor(Math.random() * 9000)}`;
	const stub = await startStubLlm(procScript(sleepCmd));
	const fixture: EngineFixture = await makeEngineFixture(stub.baseUrl);
	const launch = engineCommandFor(fixture.env);
	if (!launch) {
		await stub.close();
		await fixture.cleanup();
		t.skip('no engine: set FAST_E2E_ENGINE=stage or place fast/modules/engine/current');
		return null;
	}
	const h = EngineSessionHarness.start(fixture.project, fixture.env, launch, `proc-e2e-${label}`);
	const close = async () => {
		spawnSync('pkill', ['-f', sleepCmd]);
		await h.close();
		await stub.close();
		await fixture.cleanup();
	};
	try {
		h.bridge.send(stubProviderCommand(stub.baseUrl) as never);
		const upsert = await h.waitEvent(
			'command_result',
			(e: {name?: string}) => e.name === 'UpsertProvider',
			{what: 'UpsertProvider(stub)', timeoutMs: BOOT_MS}
		);
		assert.equal((upsert as {status?: string}).status, 'accepted', `stub provider rejected: ${JSON.stringify(upsert)}`);
		const c = h.controller;
		const task = c.createTask(label);
		h.bridge.send({type: 'command', name: 'new', args: label});
		const restored = await h.waitEvent('session_restored', undefined, {what: 'session_restored', timeoutMs: BOOT_MS});
		const sessionId = String((restored as {sessionId?: string}).sessionId);
		c.acceptNewSession(sessionId, task.id);
		await h.waitUntil(() => c.isAttached(sessionId), Boolean, 'attached', BOOT_MS);
		return {h, task, stub, sleepCmd, close};
	} catch (err) {
		await close();
		throw err;
	}
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

async function startProc(b: Booted, marker: 'bg-wait' | 'bg-only'): Promise<void> {
	const {h} = b;
	assert.equal(h.controller.sendMessage(`${marker} run the background job`), true);
	await h.waitUntil(() => procAlive(b.sleepCmd), Boolean, 'background sleep spawned', 60_000);
	await h.waitUntil(
		() => b.task.transcript.liveProcs?.some(p => p.status === 'running') === true,
		Boolean,
		'drawer shows the running Proc',
		30_000
	);
	if (marker === 'bg-only') {
		await h.waitEvent('turn_finished', undefined, {what: 'bg-only turn finished', timeoutMs: 60_000});
	}
	assert.equal(h.controller.gate().runState, 'running', 'the Proc keeps the composer occupied');
}

async function assertNoWake(b: Booted, quietMs = 3_000): Promise<void> {
	await sleep(quietMs);
	assert.equal(
		b.stub.requests.filter(isWake).length,
		0,
		`a killed Proc resurfaced as a BackgroundWake run\n${b.h.diagnose()}`
	);
}

async function interruptAndAwaitSubmit(b: Booted, text: string): Promise<number> {
	const {h} = b;
	assert.equal(h.controller.sendMessage(text), true);
	await h.waitUntil(() => b.task.queue.length, n => n === 1, 'message queued behind the Proc', 30_000);
	const t0 = Date.now();
	assert.equal(h.controller.interruptQueueItem(b.task.queue[0].id), true);
	await h.waitUntil(
		() => b.stub.requests.some(r => lastUser(r).includes(text)),
		Boolean,
		'interrupt message reached the model',
		INTERRUPT_SETTLE_MS
	);
	return Date.now() - t0;
}

test('Stop while the run waits on a background Proc cancels the run and kills the Proc', {timeout: 300_000}, async t => {
	const b = await boot(t, 'stop-wait');
	if (!b) return;
	try {
		await startProc(b, 'bg-wait');
		assert.equal(b.h.controller.cancelRun('user_stopped'), true, `Stop dispatched\n${settleState(b)}`);
		await b.h.waitUntil(() => procAlive(b.sleepCmd), alive => !alive, 'Stop killed the OS process', 15_000);
		await awaitIdle(b, 'composer idle after Stop', 20_000);
		const requestsAfterStop = b.stub.requests.length;
		await assertNoWake(b);
		assert.equal(b.stub.requests.length, requestsAfterStop, 'nothing ran after Stop');
	} finally {
		await b.close();
	}
});

test('Stop when only a background Proc occupies the session kills it without a wake', {timeout: 300_000}, async t => {
	const b = await boot(t, 'stop-proc-only');
	if (!b) return;
	try {
		await startProc(b, 'bg-only');
		assert.equal(
			b.h.controller.cancelRun('user_stopped'),
			true,
			`Stop is available while only a Proc runs\n${settleState(b)}`
		);
		await b.h.waitUntil(() => procAlive(b.sleepCmd), alive => !alive, 'Stop killed the OS process', 15_000);
		await awaitIdle(b, 'composer idle after Stop', 20_000);
		await assertNoWake(b);
	} finally {
		await b.close();
	}
});

test('插话 while the run waits on a background Proc runs the message before the deadline', {timeout: 300_000}, async t => {
	const b = await boot(t, 'interrupt-wait');
	if (!b) return;
	try {
		await startProc(b, 'bg-wait');
		const ms = await interruptAndAwaitSubmit(b, 'cut in while waiting');
		console.info(`[proc-e2e] interrupt-wait submit latency ${ms}ms`);
		await b.h.waitUntil(() => procAlive(b.sleepCmd), alive => !alive, 'interrupt killed the OS process', 15_000);
		await awaitIdle(b, 'interrupt turn settles', 30_000);
		assert.equal(b.task.queue.length, 0, 'interrupt item did not bounce back to the queue');
		await assertNoWake(b);
	} finally {
		await b.close();
	}
});

test('插话 when only a background Proc occupies the session kills it and never wakes', {timeout: 300_000}, async t => {
	const b = await boot(t, 'interrupt-proc-only');
	if (!b) return;
	try {
		await startProc(b, 'bg-only');
		const ms = await interruptAndAwaitSubmit(b, 'cut in over the proc');
		console.info(`[proc-e2e] interrupt-proc-only submit latency ${ms}ms`);
		await b.h.waitUntil(() => procAlive(b.sleepCmd), alive => !alive, 'interrupt killed the OS process', 15_000);
		await awaitIdle(b, 'interrupt turn settles', 30_000);
		assert.equal(b.task.queue.length, 0, 'interrupt item did not bounce back to the queue');
		await assertNoWake(b);
	} finally {
		await b.close();
	}
});
