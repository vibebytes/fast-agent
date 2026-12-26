import type {ExtNote, ExtRow} from '@fastllm/bridge-client';

export function visibleExtensionRows(
	rows: readonly ExtRow[],
	failedId?: string | null
): ExtRow[] {
	return rows.filter(
		row =>
			row.id !== 'vibe3d' &&
			(row.phase !== 'Uninstalled' || row.enabled === false || failedId === row.id)
	);
}

export function visibleExtensionLedger(notes: readonly ExtNote[]): ExtNote[] {
	return notes.filter(note => note.id !== 'vibe3d');
}
