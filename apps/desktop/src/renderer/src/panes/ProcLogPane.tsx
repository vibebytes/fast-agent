import {useCallback, useEffect, useRef, useState, useSyncExternalStore} from 'react';
import {shellT as t} from '../i18n/t';
import type {ProjectState} from '../env';
import {tintOutputLine} from '../outputTint';
import type {RailTab} from '../railTabs';
import type {WorkspaceStore} from '../workspaceStore';

const DEFAULT_POLL_MS = 1500;

function toWorkspacePath(logPath: string, projectPath?: string | null): string {
	const trimmed = logPath.trim();
	if (projectPath && trimmed.startsWith(projectPath)) {
		return trimmed.slice(projectPath.length).replace(/^[/\\]+/, '');
	}
	return trimmed;
}

type LoadState =
	| {kind: 'loading'}
	| {kind: 'ready'; content: string}
	| {kind: 'error'};

export function ProcLogPane({
	tab,
	project,
	active = true,
	store,
	focusSessionId,
	pollIntervalMs = DEFAULT_POLL_MS
}: {
	tab: RailTab;
	project?: ProjectState | null;
	active?: boolean;
	store?: WorkspaceStore;
	focusSessionId?: string | null;
	pollIntervalMs?: number;
}) {
	const logPath = tab.procLog?.logPath ?? '';
	const procId = tab.procLog?.procId;
	const sessionId = tab.procLog?.sessionId ?? focusSessionId ?? null;

	// Read-only liveness check against the Process Drawer's liveProcs list.
	const subscribe = useCallback(
		(listener: () => void) =>
			store && sessionId && procId
				? store.subscribeTranscript(sessionId, listener)
				: () => {},
		[store, sessionId, procId]
	);
	const getAlive = useCallback(() => {
		if (!store || !sessionId || !procId) return false;
		return Boolean(store.getTranscript(sessionId).liveProcs?.some(p => p.procId === procId));
	}, [store, sessionId, procId]);
	const isAlive = useSyncExternalStore(subscribe, getAlive, getAlive);

	const [state, setState] = useState<LoadState>({kind: 'loading'});
	const scrollRef = useRef<HTMLPreElement>(null);
	const targetPath = toWorkspacePath(logPath, project?.path);

	useEffect(() => {
		if (!targetPath) {
			setState({kind: 'error'});
			return;
		}
		let cancelled = false;
		setState(prev => (prev.kind === 'error' ? {kind: 'loading'} : prev));

		const readOnce = async () => {
			if (typeof window.fastIde?.getWorkspaceFile !== 'function') {
				if (!cancelled) setState({kind: 'error'});
				return;
			}
			const result = await window.fastIde.getWorkspaceFile(targetPath);
			if (cancelled) return;
			if (!result.ok) {
				setState(prev => (prev.kind === 'ready' ? prev : {kind: 'error'}));
				return;
			}
			const el = scrollRef.current;
			const stickToBottom =
				el != null && el.scrollHeight - el.scrollTop - el.clientHeight < 40;
			let changed = false;
			setState(prev => {
				if (prev.kind === 'ready' && prev.content === result.content) return prev;
				changed = true;
				return {kind: 'ready', content: result.content};
			});
			if (changed && stickToBottom) {
				requestAnimationFrame(() => {
					const node = scrollRef.current;
					if (node) node.scrollTop = node.scrollHeight;
				});
			}
		};

		void readOnce();
		if (!active || !isAlive) {
			return () => {
				cancelled = true;
			};
		}
		const timer = setInterval(() => {
			void readOnce();
		}, pollIntervalMs);
		return () => {
			cancelled = true;
			clearInterval(timer);
		};
	}, [targetPath, active, isAlive, pollIntervalMs]);

	// Reset content when switching to a different log file on the same pane instance.
	const lastPathRef = useRef(targetPath);
	if (lastPathRef.current !== targetPath) {
		lastPathRef.current = targetPath;
		setState({kind: 'loading'});
	}

	if (state.kind === 'loading') {
		return (
			<div className="flex h-full min-h-0 items-center justify-center px-4 text-xs text-muted-foreground">
				{t('shell.toolCard.procLogLoading')}
			</div>
		);
	}

	if (state.kind === 'error') {
		return (
			<div className="flex h-full min-h-0 items-center justify-center px-4 text-xs text-muted-foreground">
				{t('shell.toolCard.procLogLoadFailed')}
			</div>
		);
	}

	const trimmed = state.content.replace(/\n$/, '');
	if (!trimmed) {
		return (
			<div className="flex h-full min-h-0 items-center justify-center px-4 text-xs text-muted-foreground">
				{t('shell.toolCard.procLogEmpty')}
			</div>
		);
	}

	const lines = trimmed.split('\n');
	return (
		<pre
			ref={scrollRef}
			data-scrollable
			className="h-full min-h-0 overflow-auto px-4 py-3 pb-8 font-mono text-[12px] leading-5 text-muted-foreground whitespace-pre-wrap break-all"
		>
			{lines.map((line, i) => (
				<span key={i} className="block">
					{tintOutputLine(line.length === 0 ? ' ' : line)}
				</span>
			))}
		</pre>
	);
}
