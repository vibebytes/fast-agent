import {shellT as t} from './i18n/t';
import {useCallback, useMemo, useState, useSyncExternalStore} from 'react';
import type {LiveProc, TimelineItem} from '@fast-ide/session-view';
import {TextShimmer} from '@fast-ide/ui/components/ai-shimmer';
import {cn} from '@fast-ide/ui/lib/utils';
import {Check, ChevronDown, Copy, FileText, Terminal} from 'lucide-react';
import {requestOpenProcLog} from './procLog/openRequest';
import {tintOutputLine} from './outputTint';
import {LiveTicker} from './session/LiveTicker';
import {tickerTailLines} from './session/tickerTail';
import {formatElapsed, useElapsedLabel} from './session/drawerPreview';
import {parseShellEnvelope} from './toolPresentation';
import type {WorkspaceStore} from './workspaceStore';

type ToolItem = Extract<TimelineItem, {kind: 'tool'}>;
type ProcMeta = NonNullable<ToolItem['procMeta']>;

export type ProcPhase =
	| 'running'
	| 'backgrounded'
	| 'still-running'
	| 'failed'
	| 'stopped'
	| 'done';

const PHASE_SURFACE_CLASS: Record<ProcPhase, string> = {
	running: 'border-emerald-500/30 bg-muted/35',
	backgrounded: 'border-border/55 bg-muted/35',
	'still-running': 'border-amber-500/30 bg-muted/35',
	failed: 'border-red-500/30 bg-red-500/[0.03]',
	stopped: 'border-border/55 bg-muted/30',
	done: 'border-border/55 bg-muted/35'
};

const PHASE_BADGE_CLASS: Record<ProcPhase, string> = {
	running: 'border-emerald-500/30 bg-emerald-500/10',
	backgrounded: 'border-border/60 bg-background/85',
	'still-running': 'border-amber-500/30 bg-amber-500/10',
	failed: 'border-red-500/30 bg-red-500/10 text-red-600/85 dark:text-red-400/85',
	stopped: 'border-border/55 bg-background/75 text-muted-foreground/60',
	done: 'border-border/60 bg-background/85 text-foreground/65'
};

/** Compact wait-budget label (`上限 1h` / `Limit 1h`). */
export function formatProcBudget(ms: number): string {
	if (!Number.isFinite(ms) || ms <= 0) return '';
	const sec = Math.max(1, Math.round(ms / 1000));
	if (sec >= 3600) return `${Math.round(sec / 3600)}h`;
	if (sec >= 60) return `${Math.round(sec / 60)}m`;
	return `${sec}s`;
}

function procPhase(item: ToolItem, meta: ProcMeta, liveProc: LiveProc | undefined): ProcPhase {
	const env = meta.envelopeStatus;
	const exit = item.exitCode != null ? String(item.exitCode) : null;
	if (meta.action === 'list') return 'done';
	if (meta.action === 'kill') {
		if (item.status === 'error') return 'failed';
		return item.status === 'running' ? 'running' : 'stopped';
	}
	if (meta.action === 'wait') {
		if (meta.envelopeReason === 'wait_timeout' || env === 'running') return 'still-running';
		if (env === 'killed' || item.status === 'cancelled') return 'stopped';
		if (item.status === 'running') return 'running';
		return item.status === 'error' || (exit !== null && exit !== '0') ? 'failed' : 'done';
	}
	if (meta.mode === 'fg') {
		if (item.status === 'running') return 'running';
		if (item.status === 'error' || (exit !== null && exit !== '0')) return 'failed';
		return item.status === 'cancelled' || env === 'killed' ? 'stopped' : 'done';
	}
	if (item.status === 'error' || env === 'rejected') return 'failed';
	if (env === 'killed') return 'stopped';
	if (item.status === 'running') return 'running';
	return liveProc ? 'backgrounded' : 'done';
}

const BG_PHASE_COPY: Record<
	Exclude<ProcPhase, 'running' | 'backgrounded'>,
	{verb: string; fallback: string}
> = {
	'still-running': {
		verb: 'shell.toolCard.procStillRunningBg',
		fallback: 'shell.toolCard.procStillRunningBgFallback'
	},
	failed: {
		verb: 'shell.toolCard.procFailedBg',
		fallback: 'shell.toolCard.procFailedBgFallback'
	},
	stopped: {
		verb: 'shell.toolCard.procStoppedBg',
		fallback: 'shell.toolCard.procStoppedBgFallback'
	},
	done: {
		verb: 'shell.toolCard.procFinishedBg',
		fallback: 'shell.toolCard.procFinishedBgFallback'
	}
};

function procCopy(meta: ProcMeta, phase: ProcPhase): {verb?: string; fallback: string} {
	if (meta.action === 'list') return {fallback: t('shell.toolCard.procListBg')};

	if (meta.action === 'run' && meta.mode === 'fg') {
		if (phase === 'running') {
			const label = t('shell.toolCard.procRunFallback');
			return {verb: label, fallback: label};
		}
		if (phase === 'failed') return {fallback: t('shell.toolCard.procRunFailedFallback')};
		if (phase === 'stopped') return {fallback: t('shell.toolCard.cancelled')};
		return {fallback: t('shell.toolCard.procRunFallback')};
	}

	if (meta.action === 'run') {
		if (phase === 'failed' || phase === 'stopped') {
			const pair = BG_PHASE_COPY[phase];
			return {verb: t(pair.verb), fallback: t(pair.fallback)};
		}
		return meta.envelopeReason === 'timeout_backgrounded'
			? {
					verb: t('shell.toolCard.procMovedToBg'),
					fallback: t('shell.toolCard.procMovedToBgFallback')
				}
			: {
					verb: t('shell.toolCard.procStartedBg'),
					fallback: t('shell.toolCard.procStartedBgFallback')
				};
	}

	if (meta.action === 'wait' && phase === 'running') {
		return meta.isPoll
			? {
					verb: t('shell.toolCard.procCheckingBg'),
					fallback: t('shell.toolCard.procCheckingBgFallback')
				}
			: {
					verb: t('shell.toolCard.procWaitingBg'),
					fallback: t('shell.toolCard.procWaitingBgFallback')
				};
	}

	const key =
		meta.action === 'kill' && phase !== 'failed'
			? 'stopped'
			: phase === 'running' || phase === 'backgrounded'
				? 'done'
				: phase;
	const pair = BG_PHASE_COPY[key];
	return {verb: t(pair.verb), fallback: t(pair.fallback)};
}

function ProcBadge({meta, phase}: {meta: ProcMeta; phase: ProcPhase}) {
	const isFgRun = meta.action === 'run' && meta.mode === 'fg';
	let inner: React.ReactNode;
	if (phase === 'running') {
		inner = (
			<span className="relative flex size-2 items-center justify-center" data-proc-pulse>
				<span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-500/60 motion-reduce:animate-none" />
				<span className="relative inline-flex size-1.5 rounded-full bg-emerald-500" />
			</span>
		);
	} else if (phase === 'still-running') {
		inner = (
			<span className="relative flex size-2 items-center justify-center" data-proc-pulse>
				<span className="absolute inline-flex size-full animate-ping rounded-full bg-amber-500/50 motion-reduce:animate-none" />
				<span className="relative inline-flex size-1.5 rounded-full bg-amber-500" />
			</span>
		);
	} else if (phase === 'backgrounded') {
		inner = <span aria-hidden className="size-1.5 rounded-full bg-emerald-500/75" />;
	} else if (isFgRun) {
		inner = <Terminal className="size-3" aria-hidden />;
	} else if (phase === 'failed') {
		inner = <span aria-hidden className="size-1.5 rounded-full bg-red-500/90" />;
	} else {
		inner = <span aria-hidden className="size-1.5 rounded-full bg-muted-foreground/50" />;
	}
	return (
		<span
			data-proc-badge={phase}
			className={cn(
				'flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors duration-150',
				PHASE_BADGE_CLASS[phase]
			)}
		>
			{inner}
		</span>
	);
}

function CommandName({command}: {command: string}) {
	const spaceAt = command.search(/\s/);
	const head = spaceAt > 0 ? command.slice(0, spaceAt) : command;
	const rest = spaceAt > 0 ? command.slice(spaceAt) : '';
	return (
		<>
			<span className="font-mono text-[12px] leading-5 text-foreground/90">{head}</span>
			{rest ? (
				<span className="font-mono text-[12px] leading-5 text-muted-foreground/85">{rest}</span>
			) : null}
		</>
	);
}

function CopyChip({
	value,
	label,
	className,
	children
}: {
	value: string;
	label: string;
	className?: string;
	children: React.ReactNode;
}) {
	const [copied, setCopied] = useState(false);
	return (
		<button
			type="button"
			onClick={e => {
				e.stopPropagation();
				void navigator.clipboard.writeText(value);
				setCopied(true);
				setTimeout(() => setCopied(false), 1500);
			}}
			title={label}
			aria-label={label}
			className={cn(
				'inline-flex min-w-0 max-w-[14rem] cursor-pointer items-center gap-1 rounded border border-border/40 bg-muted/20 px-1.5 py-px font-mono text-[11px] leading-4 text-muted-foreground transition-colors duration-150 hover:border-border hover:bg-muted/40 hover:text-foreground',
				copied && 'text-emerald-600 dark:text-emerald-400',
				className
			)}
		>
			{copied ? <Check className="size-3 shrink-0" strokeWidth={2.5} /> : null}
			{children}
		</button>
	);
}

function logFileName(path: string): string {
	const parts = path.split(/[/\\]/).filter(Boolean);
	return parts.at(-1) ?? path;
}

function ProcOutput({output}: {output: string}) {
	const lines = output.replace(/\n$/, '').split('\n');
	return (
		<pre
			data-scrollable
			className="max-h-56 overflow-auto px-3 py-2 font-mono text-[12px] leading-5 text-muted-foreground whitespace-pre-wrap break-all"
		>
			{lines.map((line, i) => (
				<span key={i} className="block">
					{tintOutputLine(line.length === 0 ? ' ' : line)}
				</span>
			))}
		</pre>
	);
}

export function ProcessRow({
	item,
	store,
	taskId
}: {
	item: ToolItem;
	store?: WorkspaceStore;
	taskId?: string;
}) {
	const meta = item.procMeta!;
	const procId = meta.procId;
	const [open, setOpen] = useState(false);

	// Read-only subscription: the Process Drawer owns liveProcs writes.
	const subscribe = useCallback(
		(listener: () => void) =>
			store && taskId && procId ? store.subscribeTranscript(taskId, listener) : () => {},
		[store, taskId, procId]
	);
	const getLiveProc = useCallback(
		() =>
			store && taskId && procId
				? store.getTranscript(taskId).liveProcs?.find(p => p.procId === procId)
				: undefined,
		[store, taskId, procId]
	);
	const liveProc = useSyncExternalStore(subscribe, getLiveProc, getLiveProc);

	const phase = procPhase(item, meta, liveProc);
	const {verb, fallback} = procCopy(meta, phase);
	const command = meta.command?.trim() || undefined;
	const envelope = parseShellEnvelope(item.output);
	const staticOutput = (envelope ? (envelope.outputPreview ?? '') : (item.output ?? '')).replace(
		/\n$/,
		''
	);
	const liveOutput = liveProc?.outputPreview?.replace(/\n$/, '') ?? '';
	const output =
		phase === 'running' || phase === 'still-running' || phase === 'backgrounded'
			? liveOutput || staticOutput
			: staticOutput || liveOutput;
	const outFile = meta.outFile?.trim() || undefined;
	const shortId = procId ? (procId.length > 8 ? procId.slice(0, 8) : procId) : undefined;

	const tailSource = useMemo(() => {
		if (phase === 'running' || phase === 'still-running') return liveOutput || staticOutput;
		if (phase === 'failed') return staticOutput || liveOutput;
		return '';
	}, [phase, liveOutput, staticOutput]);
	const tickerLines = tailSource ? tickerTailLines(tailSource, 2) : [];

	const liveElapsed = useElapsedLabel(
		phase === 'running' || phase === 'still-running' ? item.startedAt : undefined
	);
	const settledElapsed =
		!liveElapsed &&
		phase !== 'backgrounded' &&
		item.startedAt != null &&
		item.finishedAt != null &&
		item.finishedAt >= item.startedAt
			? formatElapsed(item.finishedAt - item.startedAt)
			: '';
	const elapsed = liveElapsed || settledElapsed;
	const failedExit =
		phase === 'failed' && item.exitCode != null && item.exitCode !== '0' ? item.exitCode : null;

	const canExpand = Boolean(command || output || outFile || procId || meta.timeoutMs);
	const budget = meta.timeoutMs && meta.timeoutMs > 0 ? formatProcBudget(meta.timeoutMs) : '';

	const expandLabel = open ? t('shell.toolCard.procCollapse') : t('shell.toolCard.procExpand');
	const toggle = canExpand ? () => setOpen(v => !v) : undefined;

	return (
		<div
			className={cn(
				'group/proc min-w-0 overflow-hidden rounded-lg border transition-colors duration-150',
				PHASE_SURFACE_CLASS[phase]
			)}
			data-proc-state={phase}
		>
			<div
				data-proc-header
				onClick={toggle}
				className={cn(
					'flex min-w-0 items-center gap-2 px-2.5 py-1.5 text-[12px] leading-5 transition-colors duration-150 hover:bg-muted/45',
					canExpand && 'cursor-pointer'
				)}
			>
				<ProcBadge meta={meta} phase={phase} />
				<span className="flex min-w-0 flex-1 items-center gap-1.5">
					{command ? (
						<>
							{verb ? (
								phase === 'running' ? (
									<TextShimmer
										className="shrink-0 text-[12px] leading-5 font-normal text-muted-foreground/75"
										duration={1.8}
										spread={2}
									>
										{verb}
									</TextShimmer>
								) : (
									<span className="shrink-0 text-[12px] leading-5 text-muted-foreground/75">
										{verb}
									</span>
								)
							) : null}
							{verb ? (
								<span
									aria-hidden
									className="shrink-0 text-[12px] leading-5 text-muted-foreground/45"
								>
									·
								</span>
							) : null}
							<span className="min-w-0 flex-1 truncate leading-5">
								<CommandName command={command} />
							</span>
						</>
					) : phase === 'running' ? (
						<TextShimmer
							className="min-w-0 truncate text-[12px] leading-5 font-normal text-muted-foreground/75"
							duration={1.8}
							spread={2}
						>
							{fallback}
						</TextShimmer>
					) : (
						<span className="min-w-0 truncate text-[12px] leading-5 text-muted-foreground/75">
							{fallback}
						</span>
					)}
				</span>
				{elapsed ? (
					<span
						data-proc-elapsed
						className="shrink-0 font-mono text-[11px] tabular-nums text-muted-foreground/55"
					>
						{elapsed}
					</span>
				) : null}
				{failedExit ? (
					<span className="shrink-0 font-mono text-[11px] tabular-nums text-red-600/85 dark:text-red-400/85">
						exit {failedExit}
					</span>
				) : null}
				{canExpand ? (
					<button
						type="button"
						onClick={e => {
							e.stopPropagation();
							setOpen(v => !v);
						}}
						aria-expanded={open}
						aria-label={expandLabel}
						title={expandLabel}
						className="inline-flex size-5 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground/55 transition-colors duration-150 hover:bg-muted/50 hover:text-foreground"
					>
						<ChevronDown
							className={cn(
								'size-3.5 transition-transform duration-150',
								open && 'rotate-180'
							)}
							aria-hidden
						/>
					</button>
				) : null}
			</div>

			{!open && tickerLines.length > 0 ? (
				<div className="border-t border-border/40 bg-background/50 px-2.5 py-1">
					<LiveTicker lines={tickerLines} rows={2} />
				</div>
			) : null}

			{open ? (
				<div data-proc-expanded className="min-w-0 border-t border-border/40 bg-background/55">
					{command ? (
						<div className="flex items-center gap-2 border-b border-border/40 px-3 py-1.5">
							<pre className="min-w-0 flex-1 font-mono text-[12px] leading-5 whitespace-pre-wrap break-all text-foreground">
								<span className="text-muted-foreground/70">$ </span>
								{command}
							</pre>
							<CopyChip value={command} label={t('shell.toolCard.copyCommand')}>
								<Copy className="size-3 shrink-0" aria-hidden />
							</CopyChip>
						</div>
					) : null}
					{output ? <ProcOutput output={output} /> : null}
					<div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t border-border/40 px-3 py-1.5 text-[11px] leading-4 text-muted-foreground">
						{shortId ? (
							<CopyChip value={procId ?? ''} label={t('shell.toolCard.copyProcId')}>
								<span className="truncate">#{shortId}</span>
							</CopyChip>
						) : null}
						{budget ? (
							<span className="shrink-0 tabular-nums">
								{t('shell.toolCard.procWaitBudget', {budget})}
							</span>
						) : null}
						{outFile ? (
							<button
								type="button"
								data-proc-log
								onClick={e => {
									e.stopPropagation();
									requestOpenProcLog({
										logPath: outFile,
										...(procId ? {procId} : {}),
										...(command ? {command} : {}),
										...(taskId ? {sessionId: taskId} : {})
									});
								}}
								title={t('shell.toolCard.procOpenLog')}
								aria-label={t('shell.toolCard.procOpenLog')}
								className="ml-auto inline-flex min-w-0 max-w-[16rem] cursor-pointer items-center gap-1 rounded border border-border/40 bg-muted/20 px-1.5 py-px font-mono text-[11px] leading-4 text-muted-foreground transition-colors duration-150 hover:border-border hover:bg-muted/40 hover:text-foreground"
							>
								<FileText className="size-3 shrink-0 text-muted-foreground/60" aria-hidden />
								<span className="truncate">{logFileName(outFile)}</span>
							</button>
						) : null}
					</div>
				</div>
			) : null}
		</div>
	);
}
