/**
 * OpenAI-compatible chat-completions stub for the engine E2E.
 * Serves scripted turns as SSE and records every request body, so the test can
 * prove the real provider stack (catalog lookup, message encode, auth) ran.
 * A responder function may pick the turn from the request (tool calls, wake detection).
 */
import {createServer} from 'node:http';
import type {AddressInfo} from 'node:net';

export type StubToolCall = {name: string; arguments: Record<string, unknown>};

export type StubTurn = {
	text?: string;
	reasoning?: string;
	toolCalls?: StubToolCall[];
	inputTokens?: number;
	outputTokens?: number;
};

export type StubRequest = Record<string, unknown>;

export type StubResponder = (request: StubRequest, index: number) => StubTurn;

export type StubLlm = {
	baseUrl: string;
	requests: StubRequest[];
	close: () => Promise<void>;
};

const sse = (payload: Record<string, unknown>) => `data: ${JSON.stringify(payload)}\n\n`;

const chunk = (delta: Record<string, unknown>, finish: string | null = null) =>
	sse({
		id: 'chatcmpl-stub',
		object: 'chat.completion.chunk',
		model: 'stub-model',
		choices: [{index: 0, delta, finish_reason: finish}]
	});

export async function startStubLlm(script: StubTurn[] | StubResponder): Promise<StubLlm> {
	const requests: StubRequest[] = [];
	let served = 0;
	const pick: StubResponder =
		typeof script === 'function' ? script : (_req, i) => script[Math.min(i, script.length - 1)] ?? {};
	const server = createServer((req, res) => {
		let body = '';
		req.on('data', piece => (body += piece));
		req.on('end', () => {
			const parsed = body ? (JSON.parse(body) as StubRequest) : {};
			if (body) requests.push(parsed);
			const index = served;
			served += 1;
			const turn = pick(parsed, index);
			res.writeHead(200, {'content-type': 'text/event-stream', 'cache-control': 'no-cache'});
			if (turn.reasoning) res.write(chunk({reasoning_content: turn.reasoning}));
			for (const piece of (turn.text ?? '').match(/\S+\s*/g) ?? []) {
				res.write(chunk({content: piece}));
			}
			const calls = turn.toolCalls ?? [];
			if (calls.length > 0) {
				res.write(
					chunk({
						tool_calls: calls.map((call, i) => ({
							index: i,
							id: `call_${index}_${i}`,
							type: 'function',
							function: {name: call.name, arguments: JSON.stringify(call.arguments)}
						}))
					})
				);
			}
			res.write(chunk({}, calls.length > 0 ? 'tool_calls' : 'stop'));
			const input = turn.inputTokens ?? 33;
			const output = turn.outputTokens ?? 11;
			res.write(
				sse({
					choices: [],
					usage: {prompt_tokens: input, completion_tokens: output, total_tokens: input + output}
				})
			);
			res.write('data: [DONE]\n\n');
			res.end();
		});
	});
	await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
	const {port} = server.address() as AddressInfo;
	return {
		baseUrl: `http://127.0.0.1:${port}/v1`,
		requests,
		close: () => new Promise<void>(resolve => server.close(() => resolve()))
	};
}
