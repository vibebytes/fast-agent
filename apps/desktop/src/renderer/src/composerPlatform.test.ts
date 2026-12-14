import assert from 'node:assert/strict';
import test from 'node:test';
import {platformModel} from './composerPlatform.js';

test('platformModel prefers display platform and id model segment', () => {
	assert.deepEqual(
		platformModel({id: 'openrouter/claude-sonnet-4', display: 'openrouter/claude-sonnet-4'}),
		{platform: 'openrouter', model: 'claude-sonnet-4'}
	);
});

test('platformModel falls back when display lacks slash', () => {
	assert.deepEqual(platformModel({id: 'deepseek', display: 'DeepSeek'}), {
		platform: 'deepseek',
		model: 'deepseek'
	});
});

test('platformModel keeps the provider row slug when the display has its own slash namespace', () => {
	assert.deepEqual(
		platformModel({
			id: 'http-127-0-0-1-3425/cursor/gpt-6.3-astra@1m',
			display: 'cursor/gpt-6.3-astra@1m',
			providerId: 'http-127-0-0-1-3425'
		}),
		{platform: 'http-127-0-0-1-3425', model: 'cursor/gpt-6.3-astra@1m'}
	);
});

test('platformModel prefers the id namespace over a vendor display namespace', () => {
	assert.deepEqual(
		platformModel({
			id: 'custom-openai/openai/gpt-5.6-terra',
			display: 'openai/gpt-5.6-terra',
			providerId: 'custom-openai'
		}),
		{platform: 'custom-openai', model: 'openai/gpt-5.6-terra'}
	);
});
