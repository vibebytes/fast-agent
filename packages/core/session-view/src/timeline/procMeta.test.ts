import test from 'node:test';
import assert from 'node:assert/strict';
import {
	applyBridgeEvent,
	createTimelineProjectionCache,
	createTranscriptState,
	toTimelineItems
} from '../index.js';
import type {TimelineItem} from '../timeline.js';

type ToolItem = Extract<TimelineItem, {kind: 'tool'}>;

/** Flatten tool rows out of process stacks so assertions stay layout-agnostic. */
function toolItems(items: TimelineItem[]): ToolItem[] {
	const out: ToolItem[] = [];
	for (const item of items) {
		if (item.kind === 'tool') out.push(item);
		else if (item.kind === 'processStack') {
			for (const step of item.steps) if (step.kind === 'tool') out.push(step);
		}
	}
	return out;
}

function toolById(items: TimelineItem[], id: string): ToolItem {
	const found = toolItems(items).find(i => i.id === id);
	assert.ok(found, `expected tool item ${id}`);
	return found!;
}

const OUT_P1 = '/ws/.fast/artifacts/terminal/p1.log';

function envelope(obj: Record<string, unknown>): string {
	return JSON.stringify({
		status: 'exited',
		outputPreview: '',
		outFile: '',
		procId: '',
		exitCode: null,
		reason: null,
		...obj
	});
}

test('shell foreground command keeps procMeta after output preview unwrapping', () => {
	let state = createTranscriptState();
	state = applyBridgeEvent(state, {
		type: 'turn_started',
		turnId: 't1',
		clientMessageId: 'm1',
		text: 'status'
	});
	state = applyBridgeEvent(state, {
		type: 'tool_started',
		turnId: 't1',
		id: 's1',
		tool: 'shell',
		args: {command: 'git status'}
	});
	state = applyBridgeEvent(state, {
		type: 'tool_output',
		turnId: 't1',
		id: 's1',
		tool: 'shell',
		stream: 'stdout',
		text: envelope({
			status: 'exited',
			outputPreview: 'M a.ts',
			outFile: OUT_P1,
			procId: 'p1',
			exitCode: 0
		})
	});
	state = applyBridgeEvent(state, {
		type: 'tool_finished',
		turnId: 't1',
		id: 's1',
		tool: 'shell',
		success: true,
		fields: {}
	});

	const item = toolById(toTimelineItems(state), 's1');
	assert.equal(item.output, 'M a.ts');
	assert.ok(item.procMeta, 'expected procMeta on shell item');
	assert.equal(item.procMeta?.action, 'run');
	assert.equal(item.procMeta?.mode, 'fg');
	assert.equal(item.procMeta?.procId, 'p1');
	assert.equal(item.procMeta?.outFile, OUT_P1);
	assert.equal(item.procMeta?.command, 'git status');
	assert.equal(item.procMeta?.envelopeStatus, 'exited');
});

test('shell explicit background projects mode=bg with explicit_background reason', () => {
	let state = createTranscriptState();
	state = applyBridgeEvent(state, {
		type: 'turn_started',
		turnId: 't2',
		clientMessageId: 'm2',
		text: 'dev server'
	});
	state = applyBridgeEvent(state, {
		type: 'tool_started',
		turnId: 't2',
		id: 's2',
		tool: 'shell',
		args: {command: 'npm run dev', is_background: 'true'}
	});
	state = applyBridgeEvent(state, {
		type: 'tool_output',
		turnId: 't2',
		id: 's2',
		tool: 'shell',
		stream: 'stdout',
		text: envelope({
			status: 'running',
			outFile: '/ws/.fast/artifacts/terminal/p2.log',
			procId: 'p2',
			reason: 'explicit_background'
		})
	});
	state = applyBridgeEvent(state, {
		type: 'tool_finished',
		turnId: 't2',
		id: 's2',
		tool: 'shell',
		success: true,
		fields: {}
	});

	const meta = toolById(toTimelineItems(state), 's2').procMeta;
	assert.ok(meta);
	assert.equal(meta?.action, 'run');
	assert.equal(meta?.mode, 'bg');
	assert.equal(meta?.envelopeStatus, 'running');
	assert.equal(meta?.envelopeReason, 'explicit_background');
});

test('shell timeout auto-background projects mode=bg with timeout_backgrounded', () => {
	let state = createTranscriptState();
	state = applyBridgeEvent(state, {
		type: 'turn_started',
		turnId: 't3',
		clientMessageId: 'm3',
		text: 'cargo test'
	});
	state = applyBridgeEvent(state, {
		type: 'tool_started',
		turnId: 't3',
		id: 's3',
		tool: 'shell',
		args: {command: 'cargo test'}
	});
	state = applyBridgeEvent(state, {
		type: 'tool_output',
		turnId: 't3',
		id: 's3',
		tool: 'shell',
		stream: 'stdout',
		text: envelope({
			status: 'running',
			outFile: '/ws/.fast/artifacts/terminal/p3.log',
			procId: 'p3',
			reason: 'timeout_backgrounded'
		})
	});
	state = applyBridgeEvent(state, {
		type: 'tool_finished',
		turnId: 't3',
		id: 's3',
		tool: 'shell',
		success: true,
		fields: {}
	});

	const meta = toolById(toTimelineItems(state), 's3').procMeta;
	assert.ok(meta);
	assert.equal(meta?.mode, 'bg');
	assert.equal(meta?.envelopeReason, 'timeout_backgrounded');
});

test('shell_wait resolves command/outFile from an earlier shell in the same session', () => {
	let state = createTranscriptState();
	state = applyBridgeEvent(state, {
		type: 'turn_started',
		turnId: 't4',
		clientMessageId: 'm4',
		text: 'run sbt tests'
	});
	state = applyBridgeEvent(state, {
		type: 'tool_started',
		turnId: 't4',
		id: 's4',
		tool: 'shell',
		args: {command: 'sbt test'}
	});
	state = applyBridgeEvent(state, {
		type: 'tool_output',
		turnId: 't4',
		id: 's4',
		tool: 'shell',
		stream: 'stdout',
		text: envelope({
			status: 'running',
			outFile: '/ws/.fast/artifacts/terminal/p4.log',
			procId: 'p4',
			reason: 'explicit_background'
		})
	});
	state = applyBridgeEvent(state, {
		type: 'tool_finished',
		turnId: 't4',
		id: 's4',
		tool: 'shell',
		success: true,
		fields: {}
	});
	state = applyBridgeEvent(state, {
		type: 'tool_started',
		turnId: 't4',
		id: 'w4',
		tool: 'shell_wait',
		args: {procId: 'p4', timeout_ms: '3600000', tail_lines: '50'}
	});

	const meta = toolById(toTimelineItems(state), 'w4').procMeta;
	assert.ok(meta);
	assert.equal(meta?.action, 'wait');
	assert.equal(meta?.mode, 'bg');
	assert.equal(meta?.procId, 'p4');
	assert.equal(meta?.command, 'sbt test');
	assert.equal(meta?.outFile, '/ws/.fast/artifacts/terminal/p4.log');
	assert.equal(meta?.timeoutMs, 3600000);
	assert.equal(meta?.tailLines, 50);
	assert.equal(meta?.isPoll, false);
});

test('shell_wait resolves command from session liveProcs without mutating them', () => {
	let state = createTranscriptState();
	state = applyBridgeEvent(state, {
		type: 'proc_updated',
		procId: 'p5',
		status: 'running',
		command: 'pytest -q',
		outFile: '/ws/.fast/artifacts/terminal/p5.log'
	});
	state = applyBridgeEvent(state, {
		type: 'turn_started',
		turnId: 't5',
		clientMessageId: 'm5',
		text: 'wait for pytest'
	});
	state = applyBridgeEvent(state, {
		type: 'tool_started',
		turnId: 't5',
		id: 'w5',
		tool: 'shell_wait',
		args: {procId: 'p5'}
	});

	const liveBefore = state.liveProcs;
	const liveJson = JSON.stringify(state.liveProcs);
	const meta = toolById(toTimelineItems(state), 'w5').procMeta;
	assert.ok(meta);
	assert.equal(meta?.command, 'pytest -q');
	assert.equal(meta?.outFile, '/ws/.fast/artifacts/terminal/p5.log');
	assert.equal(state.liveProcs, liveBefore, 'projection must not replace liveProcs');
	assert.equal(JSON.stringify(state.liveProcs), liveJson, 'projection must not mutate liveProcs');
});

test('shell_wait marks timeout_ms=0 as poll and keeps wait_timeout envelope', () => {
	let state = createTranscriptState();
	state = applyBridgeEvent(state, {
		type: 'turn_started',
		turnId: 't6',
		clientMessageId: 'm6',
		text: 'poll'
	});
	state = applyBridgeEvent(state, {
		type: 'tool_started',
		turnId: 't6',
		id: 'w6-poll',
		tool: 'shell_wait',
		args: {procId: 'p6', timeout_ms: '0'}
	});
	state = applyBridgeEvent(state, {
		type: 'tool_started',
		turnId: 't6',
		id: 'w6-timeout',
		tool: 'shell_wait',
		args: {procId: 'p6', timeout_ms: '60000'}
	});
	state = applyBridgeEvent(state, {
		type: 'tool_output',
		turnId: 't6',
		id: 'w6-timeout',
		tool: 'shell_wait',
		stream: 'stdout',
		text: envelope({
			status: 'running',
			outputPreview: 'still working',
			outFile: '/ws/.fast/artifacts/terminal/p6.log',
			procId: 'p6',
			reason: 'wait_timeout'
		})
	});
	state = applyBridgeEvent(state, {
		type: 'tool_finished',
		turnId: 't6',
		id: 'w6-timeout',
		tool: 'shell_wait',
		success: true,
		fields: {}
	});

	const items = toTimelineItems(state);
	assert.equal(toolById(items, 'w6-poll').procMeta?.isPoll, true);
	const timedOut = toolById(items, 'w6-timeout');
	assert.equal(timedOut.output, 'still working');
	assert.equal(timedOut.procMeta?.envelopeStatus, 'running');
	assert.equal(timedOut.procMeta?.envelopeReason, 'wait_timeout');
});

test('shell_kill and shell_list project action/mode without command for list', () => {
	let state = createTranscriptState();
	state = applyBridgeEvent(state, {
		type: 'turn_started',
		turnId: 't7',
		clientMessageId: 'm7',
		text: 'manage procs'
	});
	state = applyBridgeEvent(state, {
		type: 'tool_started',
		turnId: 't7',
		id: 's7',
		tool: 'shell',
		args: {command: 'sbt test'}
	});
	state = applyBridgeEvent(state, {
		type: 'tool_output',
		turnId: 't7',
		id: 's7',
		tool: 'shell',
		stream: 'stdout',
		text: envelope({
			status: 'running',
			outFile: '/ws/.fast/artifacts/terminal/p7.log',
			procId: 'p7',
			reason: 'explicit_background'
		})
	});
	state = applyBridgeEvent(state, {
		type: 'tool_finished',
		turnId: 't7',
		id: 's7',
		tool: 'shell',
		success: true,
		fields: {}
	});
	state = applyBridgeEvent(state, {
		type: 'tool_started',
		turnId: 't7',
		id: 'k7',
		tool: 'shell_kill',
		args: {procId: 'p7'}
	});
	state = applyBridgeEvent(state, {
		type: 'tool_output',
		turnId: 't7',
		id: 'k7',
		tool: 'shell_kill',
		stream: 'stdout',
		text: envelope({
			status: 'killed',
			outFile: '/ws/.fast/artifacts/terminal/p7.log',
			procId: 'p7'
		})
	});
	state = applyBridgeEvent(state, {
		type: 'tool_finished',
		turnId: 't7',
		id: 'k7',
		tool: 'shell_kill',
		success: true,
		fields: {}
	});
	state = applyBridgeEvent(state, {
		type: 'tool_started',
		turnId: 't7',
		id: 'l7',
		tool: 'shell_list',
		args: {status: 'running'}
	});

	const items = toTimelineItems(state);
	const kill = toolById(items, 'k7');
	assert.equal(kill.procMeta?.action, 'kill');
	assert.equal(kill.procMeta?.mode, 'bg');
	assert.equal(kill.procMeta?.command, 'sbt test');

	const list = toolById(items, 'l7');
	assert.equal(list.procMeta?.action, 'list');
	assert.equal(list.procMeta?.mode, 'bg');
	assert.equal(list.procMeta?.command, undefined);
});

test('non-shell tools keep procMeta undefined', () => {
	let state = createTranscriptState();
	state = applyBridgeEvent(state, {
		type: 'turn_started',
		turnId: 't8',
		clientMessageId: 'm8',
		text: 'read a file'
	});
	for (const [id, tool] of [
		['r1', 'read_file'],
		['g1', 'goal'],
		['a1', 'call_agent']
	] as const) {
		state = applyBridgeEvent(state, {
			type: 'tool_started',
			turnId: 't8',
			id,
			tool,
			args: {path: 'a.ts'}
		});
		state = applyBridgeEvent(state, {
			type: 'tool_finished',
			turnId: 't8',
			id,
			tool,
			success: true,
			fields: {}
		});
	}

	const items = toTimelineItems(state);
	const flat = items.flatMap(i => (i.kind === 'processStack' ? i.steps : [i]));
	for (const item of flat) {
		if (item.kind === 'tool') {
			assert.equal(item.procMeta, undefined, `${item.id} must not carry procMeta`);
		}
		if (item.kind === 'exploring') {
			for (const tool of item.tools) assert.equal('procMeta' in tool, false);
		}
	}
});

test('restored session keeps procMeta fidelity and resolves shell_wait command', () => {
	let state = createTranscriptState();
	state = applyBridgeEvent(state, {
		type: 'session_restored',
		sessionId: 'sess',
		turns: [
			{
				turnId: 'restored_p1',
				userText: 'run tests',
				assistantText: '',
				tools: [
					{
						id: 'rs1',
						tool: 'shell',
						args: {command: 'sbt test'},
						status: 'success',
						summary: envelope({
							status: 'running',
							outFile: '/ws/.fast/artifacts/terminal/rp1.log',
							procId: 'rp1',
							reason: 'explicit_background'
						})
					},
					{
						id: 'rw1',
						tool: 'shell_wait',
						args: {procId: 'rp1', timeout_ms: '60000', tail_lines: '20'},
						status: 'success',
						summary: envelope({
							status: 'exited',
							outputPreview: '[info] ok',
							outFile: '/ws/.fast/artifacts/terminal/rp1.log',
							procId: 'rp1',
							exitCode: 0
						})
					}
				]
			}
		]
	});

	const items = toTimelineItems(state);
	const shell = toolById(items, 'rs1');
	assert.equal(shell.procMeta?.procId, 'rp1');
	assert.equal(shell.procMeta?.outFile, '/ws/.fast/artifacts/terminal/rp1.log');
	assert.equal(shell.procMeta?.command, 'sbt test');
	const wait = toolById(items, 'rw1');
	assert.equal(wait.procMeta?.action, 'wait');
	assert.equal(wait.procMeta?.command, 'sbt test');
	assert.equal(wait.procMeta?.envelopeStatus, 'exited');
	assert.equal(wait.output, '[info] ok');
});

test('applyToolFinished records finishedAt and timelineCache invalidates only affected shell entries', () => {
	let state = createTranscriptState();
	state = applyBridgeEvent(state, {
		type: 'turn_started',
		turnId: 'a1',
		clientMessageId: 'm1',
		text: 'first'
	});
	state = applyBridgeEvent(state, {type: 'assistant_delta', turnId: 'a1', text: 'plain answer'});
	state = applyBridgeEvent(state, {
		type: 'turn_finished',
		turnId: 'a1',
		success: true,
		reason: 'done'
	});

	state = applyBridgeEvent(state, {
		type: 'turn_started',
		turnId: 'a2',
		clientMessageId: 'm2',
		text: 'wait bg'
	});
	state = applyBridgeEvent(state, {
		type: 'tool_started',
		turnId: 'a2',
		id: 'w1',
		tool: 'shell_wait',
		args: {procId: 'p-cache', timeout_ms: '60000'}
	});
	state = applyBridgeEvent(state, {
		type: 'tool_finished',
		turnId: 'a2',
		id: 'w1',
		tool: 'shell_wait',
		success: true,
		fields: {
			output: envelope({status: 'exited', procId: 'p-cache', exitCode: 0, outputPreview: 'done'})
		}
	});
	state = applyBridgeEvent(state, {
		type: 'turn_finished',
		turnId: 'a2',
		success: true,
		reason: 'done'
	});

	const project = createTimelineProjectionCache();
	const first = project(state);
	const firstPlain = first.find(i => i.kind === 'assistant');
	const firstWait = toolById(first, 'w1');
	assert.ok(firstPlain, 'plain assistant item exists');
	assert.ok(firstWait.startedAt != null && firstWait.finishedAt != null);
	assert.ok(firstWait.finishedAt! >= firstWait.startedAt!);
	assert.equal(firstWait.procMeta?.command, undefined);

	// Updating liveProcs supplies the command for p-cache: only the wait entry re-projects,
	// while the unrelated plain assistant entry keeps exact object identity.
	const updatedState = {
		...state,
		liveProcs: [
			{
				procId: 'p-cache',
				command: 'cargo test',
				outFile: '/ws/.fast/artifacts/terminal/p-cache.log',
				status: 'running' as const,
				startedAt: 1
			}
		]
	};
	const second = project(updatedState);
	const secondPlain = second.find(i => i.kind === 'assistant');
	const secondWait = toolById(second, 'w1');
	assert.equal(secondPlain, firstPlain, 'unrelated non-shell entry must keep cached item ref');
	assert.equal(secondWait.procMeta?.command, 'cargo test');
	assert.equal(secondWait.procMeta?.outFile, '/ws/.fast/artifacts/terminal/p-cache.log');
});
