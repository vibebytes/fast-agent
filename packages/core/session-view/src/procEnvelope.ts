export type ProcEnvelopeStatus = 'running' | 'exited' | 'killed' | 'rejected';

/** Structured subset of the bridge ShellEnvelope that survives output normalization. */
export type ProcEnvelopeInfo = {
	procId?: string;
	outFile?: string;
	status?: ProcEnvelopeStatus;
	reason?: string;
};

const SHELL_PROC_TOOLS: ReadonlySet<string> = new Set([
	'shell',
	'shell_wait',
	'shell_kill',
	'shell_list'
]);

const ENVELOPE_STATUSES: ReadonlySet<string> = new Set([
	'running',
	'exited',
	'killed',
	'rejected'
]);

export function isShellProcTool(tool: string | undefined | null): boolean {
	return !!tool && SHELL_PROC_TOOLS.has(tool.trim().toLowerCase());
}

function envelopeString(parsed: Record<string, unknown>, keys: string[]): string | undefined {
	for (const key of keys) {
		const value = parsed[key];
		if (typeof value === 'string' && value.trim()) return value.trim();
	}
	return undefined;
}

function parseEnvelopeObject(text: string): Record<string, unknown> | null {
	const trimmed = text.trim();
	if (!trimmed.startsWith('{')) return null;
	// Streamed envelopes may arrive clipped mid-string; close missing quotes/braces.
	const candidates = [trimmed, `${trimmed}"}`, `${trimmed}"`, `${trimmed}}`];
	for (const candidate of candidates) {
		try {
			const value: unknown = JSON.parse(candidate);
			if (value && typeof value === 'object' && !Array.isArray(value)) {
				return value as Record<string, unknown>;
			}
		} catch {
			// continue
		}
	}
	return null;
}

export function parseShellEnvelopeInfo(
	raw: string | undefined | null
): ProcEnvelopeInfo | undefined {
	if (!raw) return undefined;
	const parsed = parseEnvelopeObject(raw);
	if (!parsed) return undefined;
	const statusRaw = envelopeString(parsed, ['status'])?.toLowerCase();
	if (!statusRaw || !ENVELOPE_STATUSES.has(statusRaw)) return undefined;
	const procId = envelopeString(parsed, ['procId', 'proc_id']);
	const outFile = envelopeString(parsed, ['outFile', 'out_file']);
	const reason = envelopeString(parsed, ['reason']);
	return {
		status: statusRaw as ProcEnvelopeStatus,
		...(procId ? {procId} : {}),
		...(outFile ? {outFile} : {}),
		...(reason ? {reason} : {})
	};
}
