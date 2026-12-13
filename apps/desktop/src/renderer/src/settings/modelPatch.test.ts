import assert from 'node:assert/strict';
import test from 'node:test';
import {
	addModelOp,
	addModelOps,
	applyModelPatch,
	capabilityOp,
	contextWindowOp,
	defaultPromptCacheKey,
	editModelOps,
	formatContextWindow,
	freeOp,
	imageInputOp,
	parseContextWindow,
	parseRouting,
	promptCacheKeyOp,
	routingPrefill,
	routingSubmitValue,
	isOpenRouter,
	searchAddOps,
	temperatureOp,
	visibilityOp
} from './modelPatch.js';

type Row = {modelId: string; [k: string]: unknown};
type P = {id: string; models?: Row[]; enabledModelCount?: number; modelCount?: number};

const mkProvider = (models?: Row[]): P => ({
	id: 'p1',
	models,
	enabledModelCount: (models ?? []).filter((m) => m.enabled === true).length,
	modelCount: (models ?? []).length
});

test('enable keeps modalities and capabilities untouched', () => {
	const list: P[] = [
		mkProvider([
			{modelId: 'm1', enabled: false, source: 'engine', inputModalities: ['text'], capabilities: ['image_generation']}
		])
	];
	const out = applyModelPatch(list, 'p1', [{op: 'enable', modelId: 'm1', enabled: true}]);
	assert.ok(out);
	assert.equal(out[0].models![0].enabled, true);
	assert.deepEqual(out[0].models![0].inputModalities, ['text']);
	assert.deepEqual(out[0].models![0].capabilities, ['image_generation']);
	assert.equal(out[0].enabledModelCount, 1);
});

test('enable can patch modalities and capabilities including clearing', () => {
	const list: P[] = [
		mkProvider([
			{modelId: 'm1', enabled: false, source: 'engine', inputModalities: ['text'], capabilities: ['ocr']}
		])
	];
	const out = applyModelPatch(list, 'p1', [
		{op: 'enable', modelId: 'm1', enabled: true, inputModalities: ['text', 'image'], capabilities: []}
	]);
	assert.ok(out);
	assert.equal(out[0].models![0].enabled, true);
	assert.deepEqual(out[0].models![0].inputModalities, ['text', 'image']);
	assert.deepEqual(out[0].models![0].capabilities, []);
});

test('add creates a manual model with media fields and updates counts', () => {
	const out = applyModelPatch([mkProvider([])], 'p1', [
		{
			op: 'add',
			modelId: 'm9',
			displayName: 'M9',
			inputModalities: ['text', 'image'],
			capabilities: ['image_generation']
		}
	]);
	assert.ok(out);
	const m = out[0].models![0];
	assert.equal(m.modelId, 'm9');
	assert.equal(m.displayName, 'M9');
	assert.equal(m.enabled, true);
	assert.equal(m.source, 'manual');
	assert.deepEqual(m.inputModalities, ['text', 'image']);
	assert.deepEqual(m.capabilities, ['image_generation']);
	assert.equal(out[0].modelCount, 1);
	assert.equal(out[0].enabledModelCount, 1);
});

test('add without media fields leaves them undefined', () => {
	const out = applyModelPatch([mkProvider([])], 'p1', [{op: 'add', modelId: 'm9'}]);
	assert.ok(out);
	assert.equal(out[0].models![0].inputModalities, undefined);
	assert.equal(out[0].models![0].capabilities, undefined);
});

test('add omits a default effort that is not in the supported list', () => {
	const op = addModelOp({
		modelId: 'm', displayName: 'M', supportsThinking: true, supportedEfforts: [], defaultEffort: 'medium',
		supportsImage: false, capabilities: []
	});
	assert.equal(op.defaultEffort, undefined);
	const added = applyModelPatch([mkProvider([])], 'p1', [op]);
	assert.equal(added![0].models![0].defaultEffort, undefined);
});

test('duplicate add is a no-op returning null', () => {
	const list: P[] = [mkProvider([{modelId: 'm1', enabled: true, source: 'manual'}])];
	const out = applyModelPatch(list, 'p1', [{op: 'add', modelId: 'm1'}]);
	assert.equal(out, null);
});

test('unknown provider id returns null', () => {
	assert.equal(applyModelPatch([mkProvider([])], 'nope', [{op: 'enable', modelId: 'm1', enabled: true}]), null);
});

test('no effective change returns null', () => {
	const list: P[] = [mkProvider([{modelId: 'm1', enabled: true, source: 'engine'}])];
	assert.equal(applyModelPatch(list, 'p1', [{op: 'enable', modelId: 'missing', enabled: true}]), null);
});

test('add model op always sends capabilities and omits image input when off', () => {
	const none = addModelOp({
		modelId: 'm',
		displayName: '',
		supportsThinking: false,
		supportedEfforts: [],
		supportsImage: false,
		capabilities: []
	});
	assert.equal(none.op, 'add');
	assert.deepEqual(none.capabilities, []);
	assert.equal(none.inputModalities, undefined);
	assert.equal(none.displayName, 'm');

	const tagged = addModelOp({
		modelId: 'm',
		displayName: 'M',
		supportsThinking: false,
		supportedEfforts: [],
		supportsImage: true,
		capabilities: ['embeddings', 'decisions']
	});
	assert.deepEqual(tagged.capabilities, ['embeddings', 'decisions']);
	assert.deepEqual(tagged.inputModalities, ['text', 'image']);
});

test('visibility and image input ops do not send capabilities', () => {
	assert.equal('capabilities' in visibilityOp('m', false), false);
	assert.equal('capabilities' in imageInputOp('m', true), false);
	assert.deepEqual(imageInputOp('m', false).inputModalities, ['text']);
});

test('capability edit keeps the effective list and adds the new tag', () => {
	const op = capabilityOp('openai/gpt-image-2', ['image_generation'], 'embeddings', true);
	assert.equal(op.op, 'enable');
	assert.deepEqual(op.capabilities, ['image_generation', 'embeddings']);
	const cleared = capabilityOp('openai/gpt-image-2', ['image_generation', 'embeddings'], 'image_generation', false);
	assert.deepEqual(cleared.capabilities, ['embeddings']);
});

test('search add ops do not send capabilities', () => {
	const ops = searchAddOps(
		[
			{modelId: 'a', displayName: 'A'},
			{modelId: 'b', displayName: 'B'}
		],
		new Set(['b'])
	);
	assert.equal(ops.length, 1);
	assert.equal(ops[0].modelId, 'b');
	assert.equal(ops[0].op, 'add');
	assert.equal(ops[0].enabled, true);
	assert.equal('capabilities' in ops[0], false);
});

test('freeOp emits setFree with the requested flag', () => {
	assert.deepEqual(freeOp('kilo/x', true), {op: 'setFree', modelId: 'kilo/x', free: true});
	assert.deepEqual(freeOp('kilo/x', false), {op: 'setFree', modelId: 'kilo/x', free: false});
});

test('setFree moves the row and locks it against refresh', () => {
	const list: P[] = [mkProvider([{modelId: 'm1', enabled: true, source: 'discovered', free: false}])];
	const out = applyModelPatch(list, 'p1', [freeOp('m1', true)]);
	assert.ok(out);
	assert.equal(out[0].models![0].free, true);
	assert.equal(out[0].models![0].freeLocked, true);
	assert.equal(out[0].models![0].enabled, true);

	const back = applyModelPatch(out, 'p1', [freeOp('m1', false)]);
	assert.ok(back);
	assert.equal(back[0].models![0].free, false);
	assert.equal(back[0].models![0].freeLocked, true);
});

test('setFree on an unknown model is a no-op', () => {
	assert.equal(applyModelPatch([mkProvider([])], 'p1', [freeOp('nope', true)]), null);
});

test('addModelOps emits add then setFree only when free is requested', () => {
	const base = {
		modelId: 'm-free',
		displayName: 'M Free',
		supportsThinking: false,
		supportedEfforts: [],
		supportsImage: false,
		capabilities: [] as string[]
	};
	assert.deepEqual(addModelOps({...base, free: true}), [
		addModelOp(base),
		freeOp('m-free', true)
	]);
	assert.deepEqual(addModelOps(base), [addModelOp(base)]);
	assert.deepEqual(addModelOps({...base, free: false}), [addModelOp(base)]);
});

test('editModelOps sends every editable field without changing visibility', () => {
	const ops = editModelOps({
		modelId: 'm',
		displayName: 'New name',
		supportsThinking: true,
		supportedEfforts: ['high', 'low'],
		defaultEffort: 'high',
		supportsImage: true,
		capabilities: ['decisions', 'embeddings'],
		free: true,
		contextWindow: 128000,
		temperature: 0.4,
		promptCacheKey: false
	});
	assert.deepEqual(ops, [
		{op: 'rename', modelId: 'm', displayName: 'New name'},
		{
			op: 'enable',
			modelId: 'm',
			supportsThinking: true,
			supportedEfforts: ['high', 'low'],
			defaultEffort: 'high',
			inputModalities: ['text', 'image'],
			capabilities: ['embeddings', 'decisions'],
			contextWindow: 128000,
			temperature: 0.4,
			promptCacheKey: false
		},
		{op: 'setFree', modelId: 'm', free: true}
	]);
	assert.equal('enabled' in ops[1]!, false);
});

test('editModelOps clears optional fields and disables thinking cleanly', () => {
	const ops = editModelOps({
		modelId: 'm',
		displayName: '',
		supportsThinking: false,
		supportedEfforts: ['high'],
		defaultEffort: 'high',
		supportsImage: false,
		capabilities: [],
		free: false,
		promptCacheKey: true
	}, {free: true});
	assert.deepEqual(ops, [
		{op: 'rename', modelId: 'm', displayName: 'm'},
		{
			op: 'enable',
			modelId: 'm',
			supportsThinking: false,
			supportedEfforts: [],
			inputModalities: ['text'],
			capabilities: [],
			contextWindow: 0,
			temperature: null,
			promptCacheKey: true
		},
		{op: 'setFree', modelId: 'm', free: false}
	]);

	const original = [mkProvider([{
		modelId: 'm', displayName: 'Old', enabled: false, source: 'catalog', supportsThinking: true,
		supportedEfforts: ['high'], defaultEffort: 'high', inputModalities: ['text', 'image'],
		capabilities: ['decisions'], contextWindow: 128000, temperature: 0.4, promptCacheKey: false, free: true
	}])];
	const edited = applyModelPatch(original, 'p1', ops);
	assert.ok(edited);
	const row = edited[0].models![0];
	assert.equal(row.displayName, 'm');
	assert.equal(row.supportsThinking, false);
	assert.deepEqual(row.supportedEfforts, []);
	assert.equal('defaultEffort' in row, false);
	assert.deepEqual(row.inputModalities, ['text']);
	assert.deepEqual(row.capabilities, []);
	assert.equal('contextWindow' in row, false);
	assert.equal('temperature' in row, false);
	assert.equal(row.promptCacheKey, true);
	assert.equal(row.free, false);
	assert.equal(row.enabled, false);
	assert.equal(row.source, 'catalog');
});

test('editing efforts clears a default that is no longer supported', () => {
	const ops = editModelOps({
		modelId: 'm', displayName: 'M', supportsThinking: true, supportedEfforts: [], defaultEffort: 'high',
		supportsImage: false, capabilities: [], free: false, promptCacheKey: false
	});
	assert.equal('defaultEffort' in ops[1]!, false);
	const edited = applyModelPatch([mkProvider([{
		modelId: 'm', displayName: 'M', enabled: true, source: 'catalog', supportsThinking: true,
		supportedEfforts: ['high'], defaultEffort: 'high'
	}])], 'p1', ops);
	assert.ok(edited);
	assert.deepEqual(edited[0].models![0].supportedEfforts, []);
	assert.equal('defaultEffort' in edited[0].models![0], false);
});

test('editing unrelated fields does not lock an unchanged free setting', () => {
	const input = {
		modelId: 'm', displayName: 'M', supportsThinking: false, supportedEfforts: [],
		supportsImage: false, capabilities: [], free: false, promptCacheKey: false
	};
	const ops = editModelOps(input, {free: false});
	assert.deepEqual(ops.map(op => op.op), ['rename', 'enable']);
	const original = [mkProvider([{
		modelId: 'm', displayName: 'M', enabled: true, source: 'catalog', free: false, freeLocked: false
	}])];
	const edited = applyModelPatch(original, 'p1', ops);
	assert.ok(edited);
	assert.equal(edited[0].models![0].freeLocked, false);
});

test('remove and rename keep old behaviour and recount', () => {
	const list: P[] = [
		mkProvider([
			{modelId: 'm1', enabled: true, source: 'engine', displayName: 'Old'},
			{modelId: 'm2', enabled: false, source: 'manual'}
		])
	];
	const removed = applyModelPatch(list, 'p1', [{op: 'remove', modelId: 'm1'}]);
	assert.ok(removed);
	assert.deepEqual(
		removed[0].models!.map((m) => m.modelId),
		['m2']
	);
	assert.equal(removed[0].modelCount, 1);
	assert.equal(removed[0].enabledModelCount, 0);

	const renamed = applyModelPatch(list, 'p1', [{op: 'rename', modelId: 'm1', displayName: 'New'}]);
	assert.ok(renamed);
	assert.equal(renamed[0].models![0].displayName, 'New');
});

test('parseContextWindow accepts plain, k and m forms; empty clears; junk is null', () => {
	assert.equal(parseContextWindow('128000'), 128000);
	assert.equal(parseContextWindow(' 128k '), 128000);
	assert.equal(parseContextWindow('1,048,576'), 1048576);
	assert.equal(parseContextWindow('1.5M'), 1500000);
	assert.equal(parseContextWindow(''), 0);
	assert.equal(parseContextWindow('0'), null);
	assert.equal(parseContextWindow('-5'), null);
	assert.equal(parseContextWindow('abc'), null);
});

test('formatContextWindow renders compact labels', () => {
	assert.equal(formatContextWindow(128000), '128k');
	assert.equal(formatContextWindow(1048576), '1M');
	assert.equal(formatContextWindow(2000000), '2M');
	assert.equal(formatContextWindow(512), '512');
});

test('context window: add carries it, enable sets it, 0 clears it', () => {
	const add = addModelOp({
		modelId: 'm', displayName: '', supportsThinking: false, supportedEfforts: [], supportsImage: false,
		capabilities: [], contextWindow: 128000
	});
	assert.equal(add.contextWindow, 128000);
	const added = applyModelPatch([mkProvider([])], 'p1', [add]);
	assert.equal(added![0].models![0].contextWindow, 128000);
	const set = applyModelPatch(added!, 'p1', [contextWindowOp('m', 200000)]);
	assert.equal(set![0].models![0].contextWindow, 200000);
	assert.equal(set![0].models![0].enabled, true);
	const cleared = applyModelPatch(set!, 'p1', [contextWindowOp('m', 0)]);
	assert.equal('contextWindow' in cleared![0].models![0], false);
});

test('temperature: add carries it, enable sets it, null clears it', () => {
	const add = addModelOp({
		modelId: 'm', displayName: '', supportsThinking: false, supportedEfforts: [], supportsImage: false,
		capabilities: [], temperature: 1
	});
	assert.equal(add.temperature, 1);
	const added = applyModelPatch([mkProvider([])], 'p1', [add]);
	assert.equal(added![0].models![0].temperature, 1);
	const set = applyModelPatch(added!, 'p1', [temperatureOp('m', 0.6)]);
	assert.equal(set![0].models![0].temperature, 0.6);
	const cleared = applyModelPatch(set!, 'p1', [temperatureOp('m', null)]);
	assert.equal('temperature' in cleared![0].models![0], false);
});

test('temperature: blank add omits the field', () => {
	const add = addModelOp({
		modelId: 'm', displayName: '', supportsThinking: false, supportedEfforts: [], supportsImage: false,
		capabilities: []
	});
	assert.equal('temperature' in add, false);
});

test('defaultPromptCacheKey defaults on only for api.openai.com and openrouter.ai', () => {
	assert.equal(defaultPromptCacheKey('https://api.openai.com/v1'), true);
	assert.equal(defaultPromptCacheKey('HTTPS://API.OPENAI.COM/V1'), true);
	assert.equal(defaultPromptCacheKey('https://openrouter.ai/api/v1'), true);
	assert.equal(defaultPromptCacheKey(undefined, 'openai'), true);
	assert.equal(defaultPromptCacheKey('', 'OpenRouter'), true);
	assert.equal(defaultPromptCacheKey('https://api.deepseek.com/v1', 'deepseek'), false);
	assert.equal(defaultPromptCacheKey('https://api.deepseek.com/v1'), false);
	assert.equal(defaultPromptCacheKey(), false);
});

test('promptCacheKeyOp emits an enable op with the boolean flag', () => {
	assert.deepEqual(promptCacheKeyOp('m', true), {op: 'enable', modelId: 'm', promptCacheKey: true});
	assert.deepEqual(promptCacheKeyOp('m', false), {op: 'enable', modelId: 'm', promptCacheKey: false});
});

test('prompt cache key: add carries it, enable toggles it, other patches leave it', () => {
	const add = addModelOp({
		modelId: 'm', displayName: '', supportsThinking: false, supportedEfforts: [], supportsImage: false,
		capabilities: [], promptCacheKey: true
	});
	assert.equal(add.promptCacheKey, true);
	const added = applyModelPatch([mkProvider([])], 'p1', [add]);
	assert.equal(added![0].models![0].promptCacheKey, true);
	const off = applyModelPatch(added!, 'p1', [promptCacheKeyOp('m', false)]);
	assert.equal(off![0].models![0].promptCacheKey, false);
	assert.equal(off![0].models![0].enabled, true);
	const on = applyModelPatch(off!, 'p1', [promptCacheKeyOp('m', true)]);
	assert.equal(on![0].models![0].promptCacheKey, true);
	const untouched = applyModelPatch(on!, 'p1', [visibilityOp('m', false)]);
	assert.equal(untouched![0].models![0].promptCacheKey, true);
});

test('add without promptCacheKey omits the field', () => {
	const add = addModelOp({
		modelId: 'm', displayName: '', supportsThinking: false, supportedEfforts: [], supportsImage: false,
		capabilities: []
	});
	assert.equal('promptCacheKey' in add, false);
});

test('isOpenRouter matches baseUrl or provider id', () => {
	assert.equal(isOpenRouter('https://openrouter.ai/api/v1', undefined), true);
	assert.equal(isOpenRouter('https://api.example.com/v1', 'OpenRouter'), true);
	assert.equal(isOpenRouter('https://api.example.com/v1', 'openai'), false);
	assert.equal(isOpenRouter(undefined, undefined), false);
});

test('parseRouting normalizes sorts, pin vendors, and explicit default', () => {
	assert.equal(parseRouting('Price'), 'price');
	assert.equal(parseRouting(' THROUGHPUT '), 'throughput');
	assert.equal(parseRouting('pin: Anthropic '), 'pin:Anthropic');
	assert.equal(parseRouting('Pin:Google'), 'pin:Google');
	assert.equal(parseRouting('Default'), 'default');
	assert.equal(parseRouting(' default '), 'default');
	assert.equal(parseRouting(''), null);
	assert.equal(parseRouting('fastest'), null);
	assert.equal(parseRouting('pin:'), null);
	assert.equal(parseRouting('pin:  '), null);
});

test('routingPrefill is case-insensitive and maps unknown to default', () => {
	assert.deepEqual(routingPrefill(undefined), {mode: 'default', vendor: ''});
	assert.deepEqual(routingPrefill(''), {mode: 'default', vendor: ''});
	assert.deepEqual(routingPrefill('Price'), {mode: 'price', vendor: ''});
	assert.deepEqual(routingPrefill('THROUGHPUT'), {mode: 'throughput', vendor: ''});
	assert.deepEqual(routingPrefill('pin:Anthropic'), {mode: 'pin', vendor: 'Anthropic'});
	assert.deepEqual(routingPrefill('PIN: Google '), {mode: 'pin', vendor: 'Google'});
	assert.deepEqual(routingPrefill('default'), {mode: 'default', vendor: ''});
	assert.deepEqual(routingPrefill('fastest'), {mode: 'default', vendor: ''});
});

test('routingSubmitValue sends only when the user changed the routing', () => {
	assert.equal(routingSubmitValue('price', '', 'pin:Anthropic'), 'price');
	assert.equal(routingSubmitValue('pin', 'Anthropic', 'pin:Anthropic'), undefined);
	assert.equal(routingSubmitValue('pin', 'Google', 'pin:Anthropic'), 'pin:Google');
	assert.equal(routingSubmitValue('default', '', 'price'), 'default');
	assert.equal(routingSubmitValue('default', '', undefined), undefined);
	assert.equal(routingSubmitValue('default', '', 'fastest'), undefined);
	assert.equal(routingSubmitValue('pin', '', 'price'), undefined);
	assert.equal(routingSubmitValue('price', '', 'Price'), undefined);
});

test('applyModelPatch applies routing set and clear optimistically', () => {
	const list: P[] = [mkProvider([{modelId: 'm1', enabled: true, source: 'catalog'}])];
	const set = applyModelPatch(list, 'p1', [{op: 'enable', modelId: 'm1', routing: 'pin:Anthropic'}]);
	assert.ok(set);
	assert.equal(set[0].models![0].routing, 'pin:Anthropic');
	const clear = applyModelPatch(set, 'p1', [{op: 'enable', modelId: 'm1', routing: null}]);
	assert.ok(clear);
	assert.equal('routing' in clear[0].models![0], false);
	const untouched = applyModelPatch(clear, 'p1', [visibilityOp('m1', false)]);
	assert.equal('routing' in untouched![0].models![0], false);
});

test('add op carries routing onto the manual row', () => {
	const add = addModelOp({
		modelId: 'm', displayName: 'M', supportsThinking: false, supportedEfforts: [], supportsImage: false,
		capabilities: [], routing: 'throughput'
	});
	assert.equal(add.routing, 'throughput');
	const added = applyModelPatch([mkProvider([])], 'p1', [add]);
	assert.equal(added![0].models![0].routing, 'throughput');
});

test('editModelOps carries routing into the enable op (null clears)', () => {
	const base = {
		modelId: 'm', displayName: 'M', supportsThinking: false, supportedEfforts: [], supportsImage: false,
		capabilities: [] as readonly string[], free: false, promptCacheKey: true
	};
	const keep = editModelOps({...base, routing: 'price'});
	assert.equal(keep[1].routing, 'price');
	const clear = editModelOps({...base, routing: null});
	assert.equal(clear[1].routing, null);
});
