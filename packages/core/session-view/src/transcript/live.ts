import type {BridgeEvent} from '@fastllm/bridge-protocol';
import {documentCard, rememberDocument} from '../chatDocument.js';
import {chromePostRun, chromeRunId, runChromeTransition} from '../runChrome.js';
import {entryMatchesKey, sameTurn} from '../turnIdentity.js';
import {
	applyCheckpoint,
	clearWaitState,
	markStreamIncomplete,
	patchAssistant,
	persistDelta,
	pushAssistantSegment,
	pushThinkingSegment
} from './entry.js';
import {subagentRunIdOf} from './tools.js';
import type {TranscriptEntry, TranscriptState} from './state.js';

export function fillsEmptyAssistant(state: TranscriptState, event: BridgeEvent): boolean {
	if (
		event.type !== 'final_answer' &&
		event.type !== 'checkpoint' &&
		event.type !== 'assistant_delta'
	)
		return false;
	const turnId = 'turnId' in event && typeof event.turnId === 'string' ? event.turnId : undefined;
	const text =
		event.type === 'checkpoint'
			? event.content
			: 'text' in event && typeof event.text === 'string'
				? event.text
				: '';
	if (!text.trim()) return false;
	const card = documentCard(state, turnId);
	return Boolean(card && !card.text.trim());
}

export function applyLlmNetworkWait(
	state: TranscriptState,
	event: Extract<BridgeEvent, {type: 'llm_network_wait'}>
): TranscriptState {
	return patchAssistant(state, event.runId, entry => {
		if (entry.status !== 'streaming') return entry;
		if (event.phase === 'cleared') {
			if (!entry.waitState) return entry;
			const {waitState: _removed, ...rest} = entry;
			return rest;
		}
		if (event.phase === 'retrying' || event.phase === 'waiting') {
			const discard =
				event.phase === 'retrying' && 'discard' in event && event.discard === true;
			const cleared = discard
				? {...entry, text: '', reasoning: undefined, segments: undefined}
				: entry;
			return {
				...cleared,
				waitState: {
					phase: event.phase,
					attempt: event.attempt,
					maxAttempts: event.maxAttempts,
					reason: event.reason,
					elapsedMs: event.elapsedMs
				}
			};
		}
		return entry;
	});
}

export function applyReasoningDelta(
	state: TranscriptState,
	event: Extract<BridgeEvent, {type: 'reasoning_delta'}>
): TranscriptState {
	if (subagentRunIdOf(event)) return state;
	if (
		event.turnId &&
		!chromePostRun(state.chrome) &&
		!documentCard(state, event.turnId, {strictTurn: true})
	) {
		// Reasoning never opens a card on its own: without a blank opener it waits for turn_started.
		if (!event.text || !claimableOpener(state)) return state;
		return bindStampedDelta(state, event.turnId, entry => pushThinkingSegment(entry, event.text));
	}
	return patchAssistant(state, event.turnId, entry =>
		clearWaitState(pushThinkingSegment(entry, event.text))
	);
}

/** Optimistic opener not yet bound to a server run: streaming, client-keyed, still blank. */
function claimableOpener(state: TranscriptState): TranscriptEntry | undefined {
	const card = documentCard(state);
	if (!card || card.status !== 'streaming') return undefined;
	if (card.turnId && card.turnId !== card.clientMessageId) return undefined;
	const blank =
		!card.text.trim() && !card.reasoning && !card.tools?.length && !card.segments?.length;
	return blank ? card : undefined;
}

// A stamped delta for an unknown run either claims the blank optimistic opener or opens its own
// card — never a card that already streamed content (that is the previous turn).
function bindStampedDelta(
	state: TranscriptState,
	turnId: string,
	update: (entry: TranscriptEntry) => TranscriptEntry
): TranscriptState {
	const candidate = claimableOpener(state);
	if (candidate) {
		const wasActive = entryMatchesKey(candidate, chromeRunId(state.chrome));
		return rememberDocument(
			{
				...state,
				chrome: wasActive
					? runChromeTransition(state.chrome, {run: {id: turnId, fromServer: true}})
					: state.chrome,
				entries: state.entries.map(entry => {
					if (entry === candidate) return {...clearWaitState(update(entry)), turnId};
					const pairedUser = entry.role === 'user' && sameTurn(entry, candidate);
					return pairedUser ? {...entry, turnId} : entry;
				})
			},
			turnId
		);
	}
	const fresh: TranscriptEntry = {
		id: `assistant-${turnId}`,
		role: 'assistant',
		text: '',
		reasoning: '',
		status: 'streaming',
		turnId,
		tools: [],
		segments: []
	};
	return {
		...rememberDocument(state, turnId),
		entries: [...state.entries, clearWaitState(update(fresh))]
	};
}

export function applyAssistantDelta(
	state: TranscriptState,
	event: Extract<BridgeEvent, {type: 'assistant_delta'}>
): TranscriptState {
	if (subagentRunIdOf(event)) return state;
	if (
		event.turnId &&
		!chromePostRun(state.chrome) &&
		!documentCard(state, event.turnId, {strictTurn: true})
	) {
		return bindStampedDelta(state, event.turnId, entry =>
			pushAssistantSegment(entry, event.text, event.unitId, persistDelta(event))
		);
	}
	return patchAssistant(state, event.turnId, entry =>
		clearWaitState(pushAssistantSegment(entry, event.text, event.unitId, persistDelta(event)))
	);
}

export function applyCheckpointEvent(
	state: TranscriptState,
	event: Extract<BridgeEvent, {type: 'checkpoint'}>
): TranscriptState {
	return patchAssistant(state, event.turnId, entry => applyCheckpoint(entry, event.unitId, event.content));
}

export function applyGap(state: TranscriptState): TranscriptState {
	return markStreamIncomplete(state);
}

export function applyFinalAnswer(
	state: TranscriptState,
	event: Extract<BridgeEvent, {type: 'final_answer'}>
): TranscriptState {
	return patchAssistant(state, event.turnId, entry => {
		const live = entry.text;
		if (live.trim().length === 0) {
			return pushAssistantSegment(entry, event.text, undefined, persistDelta(event));
		}
		if (event.text.startsWith(live)) {
			return pushAssistantSegment(entry, event.text, undefined, persistDelta(event));
		}
		const segments = entry.segments ?? [];
		const last = segments.at(-1);
		if (last && last.kind !== 'assistant' && !live.endsWith(event.text)) {
			return pushAssistantSegment(entry, event.text, undefined, persistDelta(event));
		}
		if (
			last?.kind === 'assistant' &&
			event.text.length > last.text.length &&
			event.text.startsWith(last.text)
		) {
			const suffix = event.text.slice(last.text.length);
			return pushAssistantSegment(entry, suffix, last.unitId, persistDelta(event));
		}
		return entry;
	});
}
