import test from 'node:test';
import assert from 'node:assert/strict';
import {
	applyBridgeEvent,
	applyInterruptStart,
	applyLocalCancel,
	composerGate,
	createTranscriptState
} from './index.js';

test('interrupt keeps its correlation through the replaced turn terminal', () => {
	let state = createTranscriptState();
	state = applyBridgeEvent(state, {
		type: 'turn_started',
		turnId: 'turn-old',
		clientMessageId: 'cmid-old',
		text: 'old'
	});
	state = applyBridgeEvent(state, {type: 'assistant_delta', turnId: 'turn-old', text: 'partial'});
	state = applyLocalCancel(state);
	state = applyInterruptStart(
		state,
		{type: 'turn_started', turnId: 'cmid-interrupt', clientMessageId: 'cmid-interrupt', text: 'steer'},
		true
	);
	assert.ok(state.pendingInterrupt, 'optimistic interrupt correlation is armed');

	// A held delta for the replaced turn flushes just before its terminal.
	state = applyBridgeEvent(state, {type: 'assistant_delta', turnId: 'turn-old', text: ' held tail'});
	const optimistic = state.entries.find(e => e.clientMessageId === 'cmid-interrupt' && e.role === 'assistant');
	assert.equal(optimistic?.text, '', 'replaced turn prose must not leak into the interrupt card');

	// Engine settles the replaced turn first. Its terminal carries the old turn id.
	state = applyBridgeEvent(state, {type: 'run_cancelled', runId: 'run-old', reason: 'interrupted'});
	state = applyBridgeEvent(state, {type: 'turn_finished', turnId: 'turn-old', success: false});
	assert.ok(state.pendingInterrupt, 'old terminal must not consume the interrupt correlation');

	// The interrupt turn echo remaps the optimistic opener to the server turn.
	state = applyBridgeEvent(state, {
		type: 'turn_started',
		turnId: 'turn-new',
		clientMessageId: 'cmid-interrupt',
		text: ''
	});
	state = applyBridgeEvent(state, {type: 'assistant_delta', turnId: 'turn-new', text: 'ok'});
	state = applyBridgeEvent(state, {type: 'turn_finished', turnId: 'turn-new', success: true});

	assert.equal(state.entries.some(e => e.status === 'streaming'), false);
	assert.equal(composerGate(state, true).runState, 'idle');
});
