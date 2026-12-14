/** SessionController tests — model / provider catalog. Loaded by SessionController.test.ts. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
	applyBridgeEvent,
	chromeAwaitingSettlement,
	chromeFromServer,
	chromeRunId,
	createTranscriptState,
	type TranscriptState
} from '@fast-ide/session-view';
import type {BridgeCommand, BridgeEvent} from '@fastllm/bridge-protocol';
import {SessionController} from '../SessionController.js';
import {assertSkillCommandPinned} from '../skillSlashContract.js';
import {catalogFromProviders} from '../modelCatalog.js';
import {platformModel} from '../../../renderer/src/composerPlatform.js';
import {cueController, withSid} from './kit.js';

test('model list command_result populates catalog without transcript noise', () => {
	const sent: BridgeCommand[] = [];
	const controller = new SessionController({
		clientId: 'cli',
		send: cmd => {
			sent.push(cmd);
			return true;
		}
	});
	const _bind12 = controller.createTask('T');
	controller.acceptNewSession('sess', _bind12.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess', clientId: 'cli'});
	assert.equal(controller.requestModelList(), true);
	assert.ok(sent.some(c => c.type === 'command' && c.name === 'model' && c.args === ''));
	controller.handleEvent({
		type: 'command_result',
		name: 'model',
		message: '* default\n  gpt-4o\n',
		status: 'success'
	});
	assert.equal(controller.modelCatalog.length, 2);
	assert.equal(controller.getActiveTask()?.transcript.entries.length, 0);
	assert.equal(controller.selectModel('gpt-4o'), true);
	assert.ok(sent.some(c => c.type === 'command' && c.name === 'model' && c.args === 'gpt-4o'));
});

test('provider catalog is not overwritten by yaml /model dump', () => {
	const sent: BridgeCommand[] = [];
	const controller = new SessionController({
		clientId: 'cli',
		send: cmd => {
			sent.push(cmd);
			return true;
		}
	});
	const bind = controller.createTask('T');
	controller.acceptNewSession('sess', bind.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess', clientId: 'cli'});
	controller.applyProviderCatalog([
		{
			id: 'deepseek/deepseek-v4-pro',
			display: 'DeepSeek V4 Pro',
			aliases: ['deepseek-v4-pro'],
			current: true,
			supportsThinking: true,
			supportedEfforts: ['xhigh']
		},
		{
			id: 'zhipu/glm-5.2',
			display: 'GLM-5.2',
			aliases: ['glm-5.2'],
			current: false
		}
	]);
	sent.length = 0;
	assert.equal(controller.requestModelList(), true);
	assert.ok(
		!sent.some(c => c.type === 'command' && c.name === 'model'),
		'ListProviders catalog must not re-fetch yaml /model'
	);
	controller.handleEvent({
		type: 'command_result',
		name: 'model',
		message: [
			'Current model: anthropic/claude-opus-4-5',
			'',
			'  anthropic/claude-opus-4-5',
			'  anthropic/claude-sonnet-4-5',
			'  deepseek/deepseek-v4-pro',
			'',
			'Usage: /model <name|alias>'
		].join('\n'),
		status: 'success'
	});
	assert.deepEqual(
		controller.modelCatalog.map(e => e.id),
		['deepseek/deepseek-v4-pro', 'zhipu/glm-5.2']
	);
	assert.equal(
		controller.modelCatalog.some(e => e.id.includes('claude')),
		false
	);
});

test('applyProviderCatalog snaps yaml default chrome onto a ListProviders row', () => {
	const controller = new SessionController({
		clientId: 'cli',
		send: () => true
	});
	assert.equal(controller.model, 'default');
	assert.equal(controller.modelDisplay, '');
	controller.handleEvent({
		type: 'ready',
		protocolVersion: 2,
		model: 'default',
		modelDisplay: 'openrouter/nvidia/nemotron-3-ultra-550b-a55b:free'
	});
	assert.equal(controller.modelDisplay, '', 'yaml stub must not paint Composer');
	controller.applyProviderCatalog([
		{
			id: 'deepseek/deepseek-v4-flash',
			display: 'DeepSeek V4 Flash',
			aliases: ['deepseek-v4-flash'],
			current: false
		},
		{
			id: 'zhipu/glm-5.2',
			display: 'GLM-5.2',
			aliases: ['glm-5.2'],
			current: false
		}
	]);
	assert.equal(controller.model, 'deepseek/deepseek-v4-flash');
	assert.equal(controller.modelDisplay, 'DeepSeek V4 Flash');
	assert.equal(controller.modelCatalog.find(e => e.current)?.id, 'deepseek/deepseek-v4-flash');
	assert.equal(
		controller.modelCatalog.some(e => e.display.includes('nemotron')),
		false
	);
});

test('applyProviderCatalog keeps a catalog pick that is already selected', () => {
	const controller = new SessionController({
		clientId: 'cli',
		send: () => true
	});
	controller.applyProviderCatalog([
		{
			id: 'deepseek/deepseek-v4-flash',
			display: 'DeepSeek V4 Flash',
			aliases: ['deepseek-v4-flash'],
			current: false
		},
		{
			id: 'zhipu/glm-5.2',
			display: 'GLM-5.2',
			aliases: ['glm-5.2'],
			current: false
		}
	]);
	assert.equal(controller.selectModel('zhipu/glm-5.2'), true);
	controller.applyProviderCatalog([
		{
			id: 'deepseek/deepseek-v4-flash',
			display: 'DeepSeek V4 Flash',
			aliases: ['deepseek-v4-flash'],
			current: false
		},
		{
			id: 'zhipu/glm-5.2',
			display: 'GLM-5.2',
			aliases: ['glm-5.2'],
			current: false
		}
	]);
	assert.equal(controller.model, 'zhipu/glm-5.2');
	assert.equal(controller.modelDisplay, 'GLM-5.2');
});

test('ready applies Engine modelDisplay when it is a real catalog id', () => {
	const controller = new SessionController({
		clientId: 'cli',
		send: () => true
	});
	assert.equal(controller.modelDisplay, '');
	controller.handleEvent({
		type: 'ready',
		protocolVersion: 2,
		model: 'openai/gpt-5.6-luna',
		modelDisplay: 'openai/gpt-5.6-luna'
	});
	assert.equal(controller.model, 'openai/gpt-5.6-luna');
	assert.equal(controller.modelDisplay, 'openai/gpt-5.6-luna');
	const task = controller.createTask('T');
	assert.equal(
		task.modelDisplay,
		'openai/gpt-5.6-luna',
		'new tasks inherit resolved display from ready'
	);
});

test('ready with bare default alias does not paint yaml nemotron', () => {
	const controller = new SessionController({
		clientId: 'cli',
		send: () => true
	});
	controller.handleEvent({
		type: 'ready',
		protocolVersion: 2,
		model: 'default',
		modelDisplay: 'default'
	});
	assert.equal(controller.modelDisplay, '');
	assert.equal(controller.modelDisplay.toLowerCase() === 'default', false);
	assert.equal(controller.modelDisplay.includes('nemotron'), false);
});

test('healDefaultModelDisplay paints real default model name over alias stub', () => {
	const controller = new SessionController({
		clientId: 'cli',
		send: () => true
	});
	assert.equal(
		controller.healDefaultModelDisplay(
			'default',
			'openrouter/nvidia/nemotron-3-ultra-550b-a55b:free'
		),
		false,
		'must refuse to paint the yaml default stub'
	);
	controller.createTask('T');
	assert.equal(controller.healDefaultModelDisplay('default', 'openai/gpt-5.6-luna'), true);
	assert.equal(controller.modelDisplay, 'openai/gpt-5.6-luna');
	assert.equal(controller.getActiveTask()?.modelDisplay, 'openai/gpt-5.6-luna');
	assert.equal(
		controller.healDefaultModelDisplay('default', 'default'),
		false,
		'must refuse to paint the bare alias'
	);
});

test('submit sends painted model, not the alias stub default', () => {
	const sent: BridgeCommand[] = [];
	const controller = new SessionController({
		clientId: 'cli',
		send: cmd => {
			sent.push(cmd);
			return true;
		},
		createId: () => 'msg-1'
	});
	assert.equal(
		controller.healDefaultModelDisplay('default', 'openai/gpt-5.6-luna'),
		true
	);
	const task = controller.createTask('T');
	controller.acceptNewSession('sess', task.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess', clientId: 'cli'});
	sent.length = 0;
	assert.equal(controller.sendMessage('hello'), true);
	const submit = sent.find(c => c.type === 'SubmitUserMessage');
	assert.ok(submit);
	if (submit?.type === 'SubmitUserMessage') {
		assert.notEqual(submit.useModel, 'default');
		assert.equal(submit.useModel, 'openai/gpt-5.6-luna');
	}
});

test('submit after setRunMode still does not send useModel default', () => {
	const sent: BridgeCommand[] = [];
	const controller = new SessionController({
		clientId: 'cli',
		send: cmd => {
			sent.push(cmd);
			return true;
		},
		createId: () => 'msg-2'
	});
	controller.healDefaultModelDisplay('default', 'openai/gpt-5.6-luna');
	const task = controller.createTask('T');
	controller.acceptNewSession('sess', task.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess', clientId: 'cli'});
	assert.equal(controller.setRunMode('plan', task.id), true);
	sent.length = 0;
	assert.equal(controller.sendMessage('plan it'), true);
	const submit = sent.find(c => c.type === 'SubmitUserMessage');
	assert.ok(submit);
	if (submit?.type === 'SubmitUserMessage') {
		assert.notEqual(submit.useModel, 'default');
		assert.equal(submit.useModel, 'openai/gpt-5.6-luna');
	}
});

test('hydrate after ready does not reinstall Default placeholder on chrome', () => {
	const controller = new SessionController({
		clientId: 'cli',
		send: () => true
	});
	assert.equal(controller.healDefaultModelDisplay('default', 'openai/gpt-5.6-luna'), true);
	const early = controller.createTask('Early');
	assert.equal(early.modelDisplay, 'openai/gpt-5.6-luna');
	controller.handleEvent({
		type: 'ready',
		protocolVersion: 2,
		model: 'default',
		modelDisplay: 'openrouter/nvidia/nemotron-3-ultra-550b-a55b:free'
	});
	assert.equal(
		controller.modelDisplay,
		'openai/gpt-5.6-luna',
		'yaml stub ready must not clobber a resolved catalog label'
	);
	assert.equal(controller.getActiveTask()?.modelDisplay, 'openai/gpt-5.6-luna');
	controller.handleEvent({
		type: 'sessions_list',
		sessions: [
			{
				id: 'sess-early',
				title: 'Early',
				lastModified: new Date().toISOString(),
				messageCount: 0,
				isCurrent: true
			}
		]
	});
	assert.equal(controller.modelDisplay, 'openai/gpt-5.6-luna');
	const sibling = controller.createTask('Sibling');
	controller.selectTask(early.id);
	assert.equal(
		controller.modelDisplay,
		'openai/gpt-5.6-luna',
		'selecting a pre-ready task must not paint Default'
	);
	controller.selectTask(sibling.id);
	assert.equal(controller.modelDisplay, 'openai/gpt-5.6-luna');
});

test('ready and Attached do not pull yaml /model for catalog', () => {
	const sent: BridgeCommand[] = [];
	const controller = new SessionController({
		clientId: 'cli',
		send: cmd => {
			sent.push(cmd);
			return true;
		}
	});
	controller.handleEvent({
		type: 'ready',
		protocolVersion: 2,
		model: 'default',
		modelDisplay: 'default'
	});
	const task = controller.createTask('T');
	controller.acceptNewSession('sess', task.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess', clientId: 'cli'});
	assert.ok(
		!sent.some(c => c.type === 'command' && c.name === 'model'),
		'Composer catalog is ListProviders, not yaml /model'
	);
});

test('Attached skips model list when concrete default label is already painted', () => {
	const sent: BridgeCommand[] = [];
	const controller = new SessionController({
		clientId: 'cli',
		send: cmd => {
			sent.push(cmd);
			return true;
		}
	});
	assert.equal(controller.modelDisplay, '');
	const task = controller.createTask('T');
	controller.acceptNewSession('sess', task.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess', clientId: 'cli'});
	assert.ok(
		!sent.some(c => c.type === 'command' && c.name === 'model' && c.args === ''),
		'concrete default label must not trigger a redundant /model refresh'
	);
});

test('model selection is remembered per task across selectTask', () => {
	const controller = new SessionController({
		clientId: 'cli',
		send: () => true
	});
	const a = controller.createTask('A');
	controller.acceptNewSession('sess-a', a.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess-a', clientId: 'cli'});
	const b = controller.createTask('B');
	controller.acceptNewSession('sess-b', b.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess-b', clientId: 'cli'});

	controller.selectTask(a.id);
	assert.equal(controller.requestModelList(), true);
	controller.handleEvent({
		type: 'command_result',
		name: 'model',
		message: '* default\n  gpt-4o\n  claude\n',
		status: 'success'
	});
	assert.equal(controller.selectModel('gpt-4o'), true);
	assert.equal(controller.model, 'gpt-4o');
	assert.equal(controller.getActiveTask()?.model, 'gpt-4o');

	controller.selectTask(b.id);
	assert.equal(controller.model, 'default');
	assert.equal(controller.selectModel('claude'), true);
	assert.equal(controller.getActiveTask()?.model, 'claude');

	controller.selectTask(a.id);
	assert.equal(controller.model, 'gpt-4o');
	assert.equal(controller.modelDisplay, 'gpt-4o');
	assert.equal(controller.getActiveTask()?.model, 'gpt-4o');
});

test('submit on a task with unresolved model falls back to the catalog model shown in Composer', () => {
	const sent: BridgeCommand[] = [];
	const controller = new SessionController({
		clientId: 'cli',
		send: cmd => {
			sent.push(cmd);
			return true;
		},
		createId: () => 'msg-cat-fallback'
	});
	const first = controller.createTask('First');
	const second = controller.createTask('Second');
	controller.acceptNewSession('sess-1', first.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess-1', clientId: 'cli'});
	controller.acceptNewSession('sess-2', second.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess-2', clientId: 'cli'});

	// First task already has a non-default model when catalog arrives, leaving Second at 'default'
	controller.selectTask(first.id);
	controller.requestModelList();
	controller.handleEvent({
		type: 'command_result',
		name: 'model',
		message: '* default\n  zhipu/glm-5.2\n',
		status: 'success'
	});
	assert.equal(controller.selectModel('zhipu/glm-5.2'), true);
	controller.applyProviderCatalog([
		{
			id: 'deepseek/deepseek-v4-flash',
			display: 'DeepSeek V4 Flash',
			aliases: ['deepseek-v4-flash'],
			current: false
		},
		{
			id: 'zhipu/glm-5.2',
			display: 'GLM-5.2',
			aliases: ['glm-5.2'],
			current: true
		}
	]);

	// Switch to Second (still at 'default'), then create a brand new session without re-selecting model
	controller.selectTask(second.id);
	const third = controller.createTask('New Session');
	controller.acceptNewSession('sess-3', third.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess-3', clientId: 'cli'});

	sent.length = 0;
	assert.equal(controller.sendMessage('hello from new session'), true);
	const submit = sent.find(c => c.type === 'SubmitUserMessage');
	assert.ok(submit);
	if (submit?.type === 'SubmitUserMessage') {
		assert.equal(submit.useModel, 'zhipu/glm-5.2');
	}
});

test('SessionController keeps model and sampling strictly isolated per parallel task', () => {
	const sent: BridgeCommand[] = [];
	let idSeq = 0;
	const controller = new SessionController({
		clientId: 'cli',
		send: command => {
			sent.push(command);
			return true;
		},
		now: () => 4600,
		createId: () => `msg-iso-${++idSeq}`
	});
	controller.applyProviderCatalog([
		{
			id: 'deepseek/deepseek-v4-flash',
			display: 'DeepSeek V4 Flash',
			aliases: ['deepseek-v4-flash'],
			current: true,
			supportsThinking: false
		},
		{
			id: 'openrouter/gemini-4-arogen',
			display: 'Gemini 4 Arogen',
			aliases: ['gemini-4-arogen'],
			current: false,
			supportsThinking: true
		}
	]);

	const taskA = controller.createTask('Session A');
	const taskB = controller.createTask('Session B');
	controller.acceptNewSession('sess-a', taskA.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess-a', clientId: 'cli'});
	controller.acceptNewSession('sess-b', taskB.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess-b', clientId: 'cli'});

	controller.selectTask(taskA.id);
	assert.equal(controller.selectModel('deepseek/deepseek-v4-flash', taskA.id), true);
	assert.equal(
		controller.setModelSettings(
			{platform: 'deepseek', model: 'deepseek-v4-flash', effort: 'low', thinking: false},
			taskA.id
		),
		true
	);

	controller.selectTask(taskB.id);
	assert.equal(controller.selectModel('openrouter/gemini-4-arogen', taskB.id), true);
	assert.equal(
		controller.setModelSettings(
			{platform: 'openrouter', model: 'gemini-4-arogen', effort: 'high', thinking: true},
			taskB.id
		),
		true
	);

	controller.selectTask(taskA.id);
	controller.handleEvent({
		type: 'model_changed',
		sessionId: 'sess-b',
		model: 'openrouter/gemini-4-arogen',
		modelDisplay: 'Gemini 4 Arogen'
	});
	assert.equal(controller.model, 'deepseek/deepseek-v4-flash');
	assert.equal(controller.modelDisplay, 'DeepSeek V4 Flash');

	sent.length = 0;
	assert.equal(controller.sendMessage('run on A'), true);
	const submitA = sent.find(c => c.type === 'SubmitUserMessage');
	assert.ok(submitA);
	if (submitA?.type === 'SubmitUserMessage') {
		assert.equal(submitA.sessionId, 'sess-a');
		assert.equal(submitA.useModel, 'deepseek/deepseek-v4-flash');
		assert.equal(submitA.effort, 'low');
		assert.equal(submitA.thinking, false);
	}

	controller.selectTask(taskB.id);
	sent.length = 0;
	assert.equal(controller.sendMessage('run on B'), true);
	const submitB = sent.find(c => c.type === 'SubmitUserMessage');
	assert.ok(submitB);
	if (submitB?.type === 'SubmitUserMessage') {
		assert.equal(submitB.sessionId, 'sess-b');
		assert.equal(submitB.useModel, 'openrouter/gemini-4-arogen');
		assert.equal(submitB.effort, 'high');
		assert.equal(submitB.thinking, true);
	}
});

test('model command_result error is painted into the owning task, not swallowed', () => {
	const controller = new SessionController({
		clientId: 'cli',
		send: () => true
	});
	const task = controller.createTask('T');
	controller.acceptNewSession('sess', task.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess', clientId: 'cli'});
	controller.applyProviderCatalog([
		{
			id: 'openrouter/gemini-4-arogen',
			display: 'Gemini 4 Arogen',
			aliases: ['gemini-4-arogen'],
			current: false
		}
	]);
	controller.handleEvent({
		type: 'command_result',
		sessionId: 'sess',
		name: 'model',
		message: 'Unknown model: openrouter/moonshotai/kimi-k3.1-pro\nUse /model to list available models.',
		status: 'error'
	});
	const active = controller.getActiveTask();
	assert.ok(active);
	const painted = active.transcript.entries.filter(e => e.status === 'error');
	assert.equal(
		painted.length,
		1,
		'engine /model rejection must reach the user instead of being swallowed'
	);
	assert.ok(painted[0].text.includes('Unknown model'));
});

test('setEngineKind with expectedTaskId targeting non-active session does not mutate active session engineKind', () => {
	const sent: BridgeCommand[] = [];
	const controller = new SessionController({
		clientId: 'cli',
		send: cmd => {
			sent.push(cmd);
			return true;
		}
	});
	controller.setAvailableEngines(['fast', 'dsh']);

	const taskA = controller.createTask('Session A');
	const taskB = controller.createTask('Session B');
	controller.acceptNewSession('sess-a', taskA.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess-a', clientId: 'cli'});
	controller.acceptNewSession('sess-b', taskB.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess-b', clientId: 'cli'});

	controller.selectTask(taskA.id);
	assert.equal(controller.engineKind, 'fast');
	assert.equal(taskA.engineKind, 'fast');
	assert.equal(taskB.engineKind, 'fast');

	sent.length = 0;
	assert.equal(controller.setEngineKind('dsh', taskB.id), true);
	assert.equal(taskB.engineKind, 'dsh');
	assert.equal(taskA.engineKind, 'fast');
	assert.equal(controller.engineKind, 'fast');
	assert.deepEqual(sent, [{type: 'SetEngine', sessionId: 'sess-b', kind: 'dsh'}]);
});

test('composerSampling and sendMessage on task B do not inherit task A sticky effort, thinking, or engineKind', () => {
	const sent: BridgeCommand[] = [];
	const controller = new SessionController({
		clientId: 'cli',
		send: cmd => {
			sent.push(cmd);
			return true;
		}
	});
	controller.setAvailableEngines(['fast', 'dsh']);
	controller.applyProviderCatalog([
		{
			id: 'anthropic/claude-sonnet-4-6',
			display: 'Claude Sonnet 4.6',
			aliases: ['claude-sonnet-4-6'],
			current: true,
			supportsThinking: true,
			defaultEffort: 'medium'
		}
	]);

	const taskA = controller.createTask('Session A');
	const taskB = controller.createTask('Session B');
	controller.acceptNewSession('sess-a', taskA.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess-a', clientId: 'cli'});
	controller.acceptNewSession('sess-b', taskB.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess-b', clientId: 'cli'});

	controller.selectTask(taskA.id);
	assert.equal(
		controller.setModelSettings(
			{platform: 'anthropic', model: 'claude-sonnet-4-6', effort: 'high', thinking: false},
			taskA.id
		),
		true
	);
	assert.equal(controller.setEngineKind('dsh', taskA.id), true);

	assert.equal(taskB.effort, undefined);
	assert.equal(taskB.thinking, undefined);
	assert.equal(taskB.engineKind, 'fast');

	controller.selectTask(taskB.id);
	sent.length = 0;
	assert.equal(controller.sendMessage('hello from B', undefined, taskB.id), true);
	const submitB = sent.find(c => c.type === 'SubmitUserMessage');
	assert.ok(submitB);
	if (submitB?.type === 'SubmitUserMessage') {
		assert.equal(submitB.sessionId, 'sess-b');
		assert.equal(submitB.effort, undefined);
		assert.equal(submitB.thinking, true);
		assert.equal(submitB.engineKind, 'fast');
	}
});

test('resolving active model heals other tasks still on placeholder default without overwriting resolved tasks', () => {
	const controller = new SessionController({
		clientId: 'cli',
		send: () => true
	});
	const taskA = controller.createTask('Session A');
	const taskB = controller.createTask('Session B');
	const taskC = controller.createTask('Session C');
	controller.acceptNewSession('sess-a', taskA.id);
	controller.acceptNewSession('sess-b', taskB.id);
	controller.acceptNewSession('sess-c', taskC.id);

	controller.selectModel('openrouter/gemini-4-arogen', taskC.id);
	assert.equal(taskB.model, 'default');
	assert.equal(taskC.model, 'openrouter/gemini-4-arogen');

	controller.selectTask(taskA.id);
	assert.equal(controller.healDefaultModelDisplay('default', 'Claude Sonnet 4.6'), true);

	assert.equal(taskA.model, 'Claude Sonnet 4.6');
	assert.equal(taskB.model, 'Claude Sonnet 4.6');
	assert.equal(taskB.modelDisplay, 'Claude Sonnet 4.6');
	assert.equal(taskC.model, 'openrouter/gemini-4-arogen');
});

test('early model_changed for a sessionId not yet bound is replayed when that session attaches', () => {
	const controller = new SessionController({
		clientId: 'cli',
		send: () => true
	});
	const taskA = controller.createTask('Session A');
	controller.acceptNewSession('sess-a', taskA.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess-a', clientId: 'cli'});
	controller.selectModel('deepseek/deepseek-v4-flash', taskA.id);

	const taskB = controller.createTask('Session B');
	controller.handleEvent({
		type: 'model_changed',
		sessionId: 'sess-b',
		model: 'openrouter/gemini-4-arogen',
		modelDisplay: 'Gemini 4 Arogen'
	});

	assert.equal(taskA.model, 'deepseek/deepseek-v4-flash');

	controller.acceptNewSession('sess-b', taskB.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess-b', clientId: 'cli'});

	assert.equal(taskB.model, 'openrouter/gemini-4-arogen');
	assert.equal(taskB.modelDisplay, 'Gemini 4 Arogen');
});

test('healDefaultModelDisplay heals sibling placeholder tasks when global chrome is already resolved', () => {
	const controller = new SessionController({
		clientId: 'cli',
		send: () => true
	});
	const taskA = controller.createTask('Session A');
	const taskB = controller.createTask('Session B');
	controller.selectTask(taskA.id);
	controller.selectModel('openai/gpt-5.6-luna', taskA.id);
	assert.equal(controller.model, 'openai/gpt-5.6-luna');
	assert.equal(taskB.model, 'default');
	controller.healDefaultModelDisplay('default', 'deepseek/deepseek-v4-flash');
	assert.equal(taskB.modelDisplay, 'deepseek/deepseek-v4-flash');
	assert.equal(taskA.model, 'openai/gpt-5.6-luna');
});

const namespacedProviders = [
	{
		id: 'http-127-0-0-1-3425',
		name: 'http://127.0.0.1:3425',
		enabled: true,
		authType: 'api_key',
		hasSecret: true,
		models: [
			{
				modelId: 'cursor/gpt-6.3-astra@1m',
				displayName: 'cursor/gpt-6.3-astra@1m',
				aliases: [],
				supportsThinking: true,
				supportedEfforts: ['low', 'medium', 'high', 'max'],
				defaultEffort: 'max',
				enabled: true
			}
		]
	},
	{
		id: 'deepseek',
		name: 'DeepSeek',
		enabled: true,
		authType: 'api_key',
		hasSecret: true,
		models: [
			{
				modelId: 'deepseek-flash',
				displayName: 'deepseek-flash',
				aliases: [],
				supportsThinking: true,
				supportedEfforts: ['low', 'medium', 'high'],
				defaultEffort: 'high',
				enabled: true
			}
		]
	}
] as never;

function pickCatalogModel(
	controller: SessionController,
	picked: 'http-127-0-0-1-3425' | 'deepseek',
	taskId: string,
	effort: string
): void {
	const catalog = controller.modelCatalog;
	const entry = catalog.find(e => e.providerId === picked);
	assert.ok(entry, `catalog entry for ${picked}`);
	const pm = platformModel(entry!);
	controller.selectModel(entry!.id, taskId);
	controller.setModelSettings({platform: pm.platform, model: pm.model, effort, thinking: true}, taskId);
}

function submittedUseModel(
	controller: SessionController,
	taskId: string,
	text: string,
	sent: BridgeCommand[]
): string | undefined {
	sent.length = 0;
	assert.equal(controller.sendMessage(text, undefined, taskId), true);
	const submit = sent.find(c => c.type === 'SubmitUserMessage');
	assert.ok(submit, 'submit command emitted');
	return submit?.type === 'SubmitUserMessage' ? submit.useModel : undefined;
}

test('a local provider whose model id carries a vendor namespace sends its own providerId as the platform', () => {
	const sent: BridgeCommand[] = [];
	let seq = 0;
	const controller = new SessionController({
		clientId: 'cli',
		send: cmd => {
			sent.push(cmd);
			return true;
		},
		createId: () => `msg-${++seq}`
	});
	const task = controller.createTask('T');
	controller.acceptNewSession('sess', task.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess', clientId: 'cli'});
	controller.applyProviderCatalog(catalogFromProviders(namespacedProviders, 'deepseek/deepseek-flash'));

	pickCatalogModel(controller, 'http-127-0-0-1-3425', task.id, 'max');
	assert.equal(
		submittedUseModel(controller, task.id, 'hello', sent),
		'http-127-0-0-1-3425/cursor/gpt-6.3-astra@1m'
	);
});

test('switching model after a provider failure sends the new model instead of the failed one', () => {
	const sent: BridgeCommand[] = [];
	let seq = 0;
	const controller = new SessionController({
		clientId: 'cli',
		send: cmd => {
			sent.push(cmd);
			return true;
		},
		createId: () => `msg-${++seq}`
	});
	const task = controller.createTask('T');
	controller.acceptNewSession('sess', task.id);
	controller.handleEvent({type: 'Attached', sessionId: 'sess', clientId: 'cli'});
	controller.applyProviderCatalog(catalogFromProviders(namespacedProviders, 'deepseek/deepseek-flash'));

	pickCatalogModel(controller, 'http-127-0-0-1-3425', task.id, 'max');
	assert.equal(
		submittedUseModel(controller, task.id, 'hello', sent),
		'http-127-0-0-1-3425/cursor/gpt-6.3-astra@1m'
	);

	// provider answers 429 insufficient_quota on the run above; the user picks another provider
	pickCatalogModel(controller, 'deepseek', task.id, 'high');
	assert.equal(submittedUseModel(controller, task.id, 'hello again', sent), 'deepseek/deepseek-flash');
	assert.equal(task.model, 'deepseek/deepseek-flash');

	pickCatalogModel(controller, 'http-127-0-0-1-3425', task.id, 'max');
	assert.equal(
		submittedUseModel(controller, task.id, 'back again', sent),
		'http-127-0-0-1-3425/cursor/gpt-6.3-astra@1m'
	);
});
