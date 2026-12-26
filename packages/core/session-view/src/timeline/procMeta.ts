import {
	isShellProcTool,
	parseShellEnvelopeInfo,
	type ProcEnvelopeInfo,
	type ProcEnvelopeStatus
} from '../procEnvelope.js';
import type {LiveProc, ToolCallView, TranscriptEntry} from '../transcript/state.js';

export {isShellProcTool, parseShellEnvelopeInfo, type ProcEnvelopeInfo, type ProcEnvelopeStatus};

export type ProcAction = 'run' | 'wait' | 'kill' | 'list';
export type ProcMode = 'fg' | 'bg';

export type ProcMeta = {
	action: ProcAction;
	mode: ProcMode;
	procId?: string;
	command?: string;
	outFile?: string;
	timeoutMs?: number;
	tailLines?: number;
	isPoll?: boolean;
	envelopeStatus?: ProcEnvelopeStatus;
	envelopeReason?: string;
};

export type ProcIndexEntry = {command?: string; outFile?: string};
export type ProcIndex = Map<string, ProcIndexEntry>;

function textArg(value: string | undefined): string | undefined {
	return value?.trim() || undefined;
}

function numberArg(value: string | undefined): number | undefined {
	const trimmed = value?.trim();
	if (!trimmed) return undefined;
	const n = Number(trimmed);
	return Number.isFinite(n) ? n : undefined;
}

function shellMode(
	args: Record<string, string>,
	envelopeStatus: ProcEnvelopeStatus | undefined,
	envelopeReason: string | undefined
): ProcMode {
	const requestedBg = args.is_background === 'true' || args.is_background === '1';
	return requestedBg ||
		envelopeReason === 'explicit_background' ||
		envelopeReason === 'timeout_backgrounded' ||
		envelopeStatus === 'running'
		? 'bg'
		: 'fg';
}

function procIdOfTool(tool: ToolCallView): string | undefined {
	const args = tool.args ?? {};
	const envelope = tool.procInfo ?? parseShellEnvelopeInfo(tool.output);
	return textArg(args.procId) ?? textArg(args.proc_id) ?? envelope?.procId;
}

export function procMetaForTool(
	tool: ToolCallView,
	procIndex?: ProcIndex
): ProcMeta | undefined {
	if (!isShellProcTool(tool.tool)) return undefined;
	const name = tool.tool.trim().toLowerCase();
	const args = tool.args ?? {};
	const envelope = tool.procInfo ?? parseShellEnvelopeInfo(tool.output);
	const envelopeStatus = envelope?.status;
	const envelopeReason = envelope?.reason;
	const envelopeFields = {
		...(envelopeStatus ? {envelopeStatus} : {}),
		...(envelopeReason ? {envelopeReason} : {})
	};

	if (name === 'shell') {
		const command = textArg(args.command);
		const procId = envelope?.procId;
		const outFile = envelope?.outFile ?? (procId ? procIndex?.get(procId)?.outFile : undefined);
		const timeoutMs = numberArg(args.timeout_ms ?? args.timeoutMs);
		return {
			action: 'run',
			mode: shellMode(args, envelopeStatus, envelopeReason),
			...(procId ? {procId} : {}),
			...(command ? {command} : {}),
			...(outFile ? {outFile} : {}),
			...(timeoutMs != null && timeoutMs > 0 ? {timeoutMs} : {}),
			...envelopeFields
		};
	}

	if (name === 'shell_wait') {
		const procId = procIdOfTool(tool);
		const known = procId ? procIndex?.get(procId) : undefined;
		const timeoutMs = numberArg(args.timeout_ms ?? args.timeoutMs);
		const tailLines = numberArg(args.tail_lines ?? args.tailLines);
		const outFile = envelope?.outFile ?? known?.outFile;
		return {
			action: 'wait',
			mode: 'bg',
			isPoll: timeoutMs === 0,
			...(procId ? {procId} : {}),
			...(known?.command ? {command: known.command} : {}),
			...(outFile ? {outFile} : {}),
			...(timeoutMs != null ? {timeoutMs} : {}),
			...(tailLines != null ? {tailLines} : {}),
			...envelopeFields
		};
	}

	if (name === 'shell_kill') {
		const procId = procIdOfTool(tool);
		const known = procId ? procIndex?.get(procId) : undefined;
		const outFile = envelope?.outFile ?? known?.outFile;
		return {
			action: 'kill',
			mode: 'bg',
			...(procId ? {procId} : {}),
			...(known?.command ? {command: known.command} : {}),
			...(outFile ? {outFile} : {}),
			...envelopeFields
		};
	}

	return {action: 'list', mode: 'bg', ...envelopeFields};
}

type EntryProcLink = {procId: string; command?: string; outFile?: string};

const entryProcLinks = new WeakMap<TranscriptEntry, EntryProcLink[]>();

function procLinksOf(entry: TranscriptEntry): EntryProcLink[] {
	const hit = entryProcLinks.get(entry);
	if (hit) return hit;
	const links: EntryProcLink[] = [];
	for (const tool of entry.tools ?? []) {
		if (tool.tool?.trim().toLowerCase() !== 'shell') continue;
		const envelope = tool.procInfo ?? parseShellEnvelopeInfo(tool.output);
		const procId = envelope?.procId?.trim();
		if (!procId) continue;
		const command = textArg(tool.args?.command);
		links.push({
			procId,
			...(command ? {command} : {}),
			...(envelope?.outFile ? {outFile: envelope.outFile} : {})
		});
	}
	entryProcLinks.set(entry, links);
	return links;
}

function liveProcCommand(proc: LiveProc): string | undefined {
	const command = proc.command?.trim();
	// applyProcUpdated falls back to procId as command when omitted on the wire.
	return command && command !== proc.procId ? command : undefined;
}

export function buildProcIndex(state: {
	entries: readonly TranscriptEntry[];
	liveProcs?: readonly LiveProc[];
}): ProcIndex {
	const index: ProcIndex = new Map();
	for (const proc of state.liveProcs ?? []) {
		const procId = proc.procId?.trim();
		if (!procId) continue;
		const command = liveProcCommand(proc);
		index.set(procId, {
			...(command ? {command} : {}),
			...(proc.outFile ? {outFile: proc.outFile} : {})
		});
	}
	for (const entry of state.entries) {
		for (const link of procLinksOf(entry)) {
			const prev = index.get(link.procId);
			const command = link.command ?? prev?.command;
			const outFile = link.outFile ?? prev?.outFile;
			index.set(link.procId, {
				...(command ? {command} : {}),
				...(outFile ? {outFile} : {})
			});
		}
	}
	return index;
}

export function procIndexFingerprint(index: ProcIndex): string {
	let out = '';
	for (const [id, entry] of index) {
		out += `${id}\u0000${entry.command ?? ''}\u0000${entry.outFile ?? ''}\u0001`;
	}
	return out;
}

/** Per-entry proc dependency key so cache invalidation only touches affected shell entries. */
export function entryProcFingerprint(entry: TranscriptEntry, procIndex: ProcIndex): string {
	if (!entry.tools || entry.tools.length === 0) return '';
	let out = '';
	for (const tool of entry.tools) {
		if (!isShellProcTool(tool.tool)) continue;
		const procId = procIdOfTool(tool);
		if (!procId) continue;
		const hit = procIndex.get(procId);
		out += `${procId}\u0000${hit?.command ?? ''}\u0000${hit?.outFile ?? ''}\u0001`;
	}
	return out;
}
