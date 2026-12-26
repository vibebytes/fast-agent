import {shellT as t} from './i18n/t';
import {
	memo,
	Suspense,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState
} from 'react';
import type {GitFileChange, GitStatus} from '@fast-ide/session-view';
import {Button} from '@fast-ide/ui/components/button';
import {
	Command,
	CommandEmpty,
	CommandGroup,
	CommandInput,
	CommandItem,
	CommandList
} from '@fast-ide/ui/components/command';
import {Popover, PopoverContent, PopoverTrigger} from '@fast-ide/ui/components/popover';
import {cn} from '@fast-ide/ui/lib/utils';
import {PanelRight, Plus, X} from 'lucide-react';
import type {CodeChange, ProjectState} from './env';
import {ConflictChoiceDialog, type ConflictChoiceRequest} from './ConflictChoiceDialog';
import {CloseDirtyDialog, type CloseDirtyRequest} from './CloseDirtyDialog';
import {
	isSelfEcho,
	missingDocumentPatch,
	openFileAlert,
	probeDisk,
	resolveConflict,
	saveDocument
} from './documentFs';
import {type CloseDirtyChoice, type ConflictChoice} from './documentMerge';
import type {EditorCursorStatus, MonacoEditorHandle} from './MonacoEditor';
import {ErrorBoundary} from './ErrorBoundary';
import type {ReviewRow} from './review/agentReview';
import {openGitDiff, openReviewDiff} from './review/openReviewDiff';
import type {AgentReview} from './review/useAgentReview';
import {RailTabBody} from './railBody';
import {mcpAppBus, parseAppEvent} from './mcpApp/store';
import {liveKeysOf} from './mcpApp/catalog';
import {useMcpAppCatalog} from './mcpApp/useMcpAppCatalog';
import {onOpenMcpApp} from './mcpApp/openRequest';
import {onProcLogOpen} from './procLog/openRequest';
import {parseSurfaceOpen, parseSurfaceState} from './surfaces/surfaceEvents';
import type {SurfaceOpen} from './surfaces/surfaceEvents';
import {onSurfaceOpen} from './surfaces/openRequest';
import {
	applySurfaceOpen,
	dropSurfaceTabs,
	patchSurfaceState,
	refreshOpenSurfaceTab,
	registerAvailableSurface,
	surfaceCloseKey,
	surfaceTabId,
	type SurfaceOpenIntent
} from './surfaces/surfaceTabs';
import {unlistedSurfaceExtIds} from './surfaces/surfaceSweep';
import {loadSurfaceTabs, readSurfaceTabs, saveSurfaceTabs} from './surfaces/surfacePersistence';
import {SurfaceMenuItems} from './surfaces/SurfaceMenuItems';
import {useSurfaces} from './surfaces/useSurfaces';
import {
	createRailTab,
	diffTabId,
	gitDiffTabId,
	filesTab,
	FILES_TAB_ID,
	mcpAppTab,
	mcpAppTabId,
	newTabOptions,
	newTabId,
	procLogTab,
	procLogTabId,
	railTabTitle,
	railTabTooltip,
	withdrawMcpAppTabs,
	type NewTabKind,
	type RailTab,
	type RailTabKind,
	TabKindIcon
} from './railTabs';
import {basename} from './session/path';
import {initialHandledRequestNonce} from './railOpenRequest';
import type {WorkspaceStore} from './workspaceStore';

export type {RailTabKind, RailTab};
export {createRailTab};

function RightWorkbenchImpl({
	changes,
	project,
	layout,
	onCollapse,
	defaultFilesOnOpen,
	openFileRequest,
	onOpenFileRequestHandled,
	openDiffRequest,
	focusSessionId,
	onOpenLivingSession,
	onOpenTeams,
	onEditorStatus,
	gitFiles,
	gitStatus,
	review,
	onReviewDirtyPaths,
	onRefreshGit,
	store
}: {
	changes: CodeChange[];
	project: ProjectState | null;
	layout: 'coding' | 'general';
	onCollapse: () => void;
	defaultFilesOnOpen?: boolean;
	/** When set (e.g. from chat file cards), open that path as a document tab. */
	openFileRequest?: {
		path: string;
		line?: number;
		endLine?: number;
		nonce: number;
	} | null;
	onOpenFileRequestHandled?: () => void;
	/** When set (e.g. from the composer review strip), open that agent change as a diff tab. */
	openDiffRequest?: {changeId: string; path: string; nonce: number} | null;
	/** @deprecated Kept for App wiring; clearing the request races Strict Mode remounts. */
	onOpenDiffRequestHandled?: () => void;
	/** Active Task/session for LivingTask expand-follow. */
	focusSessionId?: string | null;
	onOpenLivingSession?: (sessionId: string, projectId?: string) => void;
	onOpenTeams?: (req: {
		tab?: 'teams' | 'agents' | 'goals';
		goalId?: string;
		teamId?: string;
		agentId?: string;
	}) => void;
	onEditorStatus?: (status: EditorCursorStatus | null) => void;
	gitFiles?: GitFileChange[];
	gitStatus?: GitStatus | null;
	/** Agent checkpoint review for the conversation drawer and diff tabs. */
	review: AgentReview;
	/** Document tabs whose buffer has diverged — Keep/Undo must confirm before covering them. */
	onReviewDirtyPaths?: (paths: readonly string[]) => void;
	onRefreshGit?: () => void;
	store?: WorkspaceStore;
}) {
	const [tabs, setTabs] = useState<RailTab[]>(() => [
		filesTab(),
		createRailTab(layout === 'coding' ? 'changes' : 'context')
	]);
	const [availableSurfaces, setAvailableSurfaces] = useState<Map<string, SurfaceOpenIntent>>(() => {
		const map = new Map<string, SurfaceOpenIntent>();
		for (const row of readSurfaceTabs(loadSurfaceTabs())) {
			map.set(surfaceTabId(row.extId, row.surfaceId), {
				extId: row.extId,
				surfaceId: row.surfaceId,
				title: row.title,
				url: row.url ?? '',
				roomId: row.roomId
			});
		}
		return map;
	});
	const [activeId, setActiveId] = useState(FILES_TAB_ID);
	const [menuOpen, setMenuOpen] = useState(false);
	const [lastDocumentPath, setLastDocumentPath] = useState<string | null>(null);
	const [bridgeConnectionId, setBridgeConnectionId] = useState<string | null>(null);
	const [diffRefresh, setDiffRefresh] = useState(0);
	const [conflictRequest, setConflictRequest] = useState<ConflictChoiceRequest | null>(null);
	const [closeDirtyRequest, setCloseDirtyRequest] = useState<CloseDirtyRequest | null>(null);
	const buffersRef = useRef(new Map<string, MonacoEditorHandle>());
	/** A tab the user closed stays closed: later results must not reopen it. */
	const mcpAppClosedRef = useRef(new Set<string>());
	const surfaceClosedKeysRef = useRef(new Set<string>());
	const tabsRef = useRef(tabs);
	tabsRef.current = tabs;
	const surfaces = useSurfaces();

	// Panel tools are gated by a per-instance bearer; the engine clamps scope to provides.tools.
	const mintSurfaceToken = useCallback(
		async (input: {extId: string; surfaceId: string; instanceKey: string}) => {
			const res = await window.fastIde.mintSurfaceToken(input);
			return res.ok ? {token: res.token, toolScope: res.toolScope} : null;
		},
		[]
	);

	// Panel tabs survive a restart; a dead extension is dropped by the withdraw sweep below.
	useEffect(() => {
		saveSurfaceTabs(tabs);
	}, [tabs]);

	useEffect(() => {
		const paths = tabs.flatMap(tab =>
			tab.kind === 'document' && tab.dirty && tab.filePath ? [tab.filePath] : []
		);
		onReviewDirtyPaths?.(paths);
	}, [tabs, onReviewDirtyPaths]);

	useEffect(() => () => onReviewDirtyPaths?.([]), [onReviewDirtyPaths]);
	const conflictBusy = useRef(false);
	/** While a conflict dialog is open, keep the newest disk snapshot per tab. */
	const conflictPending = useRef(
		new Map<string, {diskContent: string; diskMtime: number; diskBytes?: number}>()
	);

	const chooseConflict = useCallback((path: string): Promise<ConflictChoice> => {
		return new Promise(resolve => {
			setConflictRequest({path, resolve});
		});
	}, []);

	const chooseCloseDirty = useCallback((title: string): Promise<CloseDirtyChoice> => {
		return new Promise(resolve => {
			setCloseDirtyRequest({title, resolve});
		});
	}, []);

	const active = tabs.find(t => t.id === activeId) ?? tabs[0] ?? null;

	useEffect(() => {
		let cancelled = false;
		void window.fastIde.getProject().then(snap => {
			if (!cancelled && snap.bridgeConnectionId) setBridgeConnectionId(snap.bridgeConnectionId);
		});
		return () => {
			cancelled = true;
		};
	}, [project?.id, project?.workspaceId]);

	// Keep-alive (perf doc P2-12): once activated, a pane stays mounted and is
	// hidden with CSS — FilesPane tree state, Browser webviews and Monaco models
	// survive tab switches. Panes mount on first activation only.
	const [everActive, setEverActive] = useState<Set<string>>(() => new Set([FILES_TAB_ID]));
	useEffect(() => {
		const id = active?.id;
		if (!id) return;
		setEverActive(prev => (prev.has(id) ? prev : new Set(prev).add(id)));
	}, [active?.id]);

	useEffect(() => {
		if (active?.kind === 'document' && active.filePath) {
			setLastDocumentPath(active.filePath);
		}
	}, [active?.id, active?.kind, active?.filePath]);

	function addTab(kind: NewTabKind) {
		const sameKind = tabs.filter(t => t.kind === kind).length;
		const tab = createRailTab(kind, sameKind + 1);
		setTabs(prev => [...prev, tab]);
		setActiveId(tab.id);
		setMenuOpen(false);
	}

	async function openFileTab(
		relativePath: string,
		line?: number,
		endLine?: number,
		_forcePlain = false
	) {
		const cleanPath = relativePath.trim().replace(/^@/, '').replace(/^\.\//, '');
		let targetPath = cleanPath;
		if (project?.path && targetPath.startsWith(project.path)) {
			targetPath = targetPath.slice(project.path.length).replace(/^[/\\]+/, '');
		}
		if (!targetPath.includes('/')) {
			const fromGit = gitFiles?.find(g => g.path.endsWith('/' + targetPath) || g.path === targetPath)?.path;
			const fromReview = review?.list?.changes?.find(c => c.path.endsWith('/' + targetPath) || c.path === targetPath)?.path;
			const fromChanges = changes?.find(c => c.path.endsWith('/' + targetPath) || c.path === targetPath)?.path;
			if (fromGit) targetPath = fromGit;
			else if (fromReview) targetPath = fromReview;
			else if (fromChanges) targetPath = fromChanges;
		}
		const targetPos = line ? {line, endLine, nonce: Date.now()} : undefined;

		// Pending agent edits overlay themselves on the document editor. Diff tabs stay a
		// secondary "Full" action from the change cards — opening a file from any entry
		// (tree, transcript, strip) is always the editable buffer.

		// 1. Check if tab already exists in current tabs ref
		const existing = tabsRef.current.find(
			t =>
				t.kind === 'document' &&
				(t.filePath === targetPath ||
					t.filePath === targetPath.replace(/^[/\\]+/, '') ||
					t.filePath?.endsWith(`/${targetPath}`) ||
					basename(t.filePath ?? '') === targetPath)
		);
		if (existing) {
			setEverActive(prev => (prev.has(existing.id) ? prev : new Set(prev).add(existing.id)));
			if (targetPos) {
				setTabs(prev => prev.map(t => (t.id === existing.id ? {...t, targetPosition: targetPos} : t)));
			}
			setActiveId(existing.id);
			if (line) {
				const buf = buffersRef.current.get(existing.id);
				buf?.revealPosition?.(line, 1, endLine);
			}
			return;
		}

		// 2. Fetch file content
		if (typeof window.fastIde.getWorkspaceFile !== 'function') {
			window.alert('getWorkspaceFile API unavailable — restart the desktop app after update');
			return;
		}
		const result = await window.fastIde.getWorkspaceFile(targetPath);
		if (!result.ok) {
			openFileAlert(result);
			return;
		}

		const filePath = result.relativePath ?? targetPath;

		// 3. Check again in case it was opened during the async fetch
		const existingAfterFetch = tabsRef.current.find(
			t => t.kind === 'document' && t.filePath === filePath
		);
		if (existingAfterFetch) {
			setEverActive(prev => (prev.has(existingAfterFetch.id) ? prev : new Set(prev).add(existingAfterFetch.id)));
			if (targetPos) {
				setTabs(prev => prev.map(t => (t.id === existingAfterFetch.id ? {...t, targetPosition: targetPos} : t)));
			}
			setActiveId(existingAfterFetch.id);
			if (line) {
				const buf = buffersRef.current.get(existingAfterFetch.id);
				buf?.revealPosition?.(line, 1, endLine);
			}
			return;
		}

		// 4. Create new tab with deterministic pre-generated ID
		const tabId = newTabId();
		const tab: RailTab = {
			id: tabId,
			kind: 'document',
			title: basename(filePath),
			filePath,
			workspaceId: project?.workspaceId ?? undefined,
			baseContent: result.content,
			savedMtimeMs: result.mtime,
			savedBytes: result.bytes,
			dirty: false,
			editorEpoch: 0,
			targetPosition: targetPos
		};

		setEverActive(prev => (prev.has(tabId) ? prev : new Set(prev).add(tabId)));
		setTabs(prev => [...prev, tab]);
		setActiveId(tabId);
	}

	const patchTabMeta = useCallback((tabId: string, patch: Partial<RailTab>) => {
		setTabs(prev => prev.map(t => (t.id === tabId ? {...t, ...patch} : t)));
	}, []);

	const applyDiskSilent = useCallback(
		(tabId: string, content: string, mtime: number, bytes?: number) => {
			const buf = buffersRef.current.get(tabId);
			if (buf) {
				// In-place reload — keep cursor/undo; avoid Monaco remount storms.
				buf.setValue(content);
				patchTabMeta(tabId, {
					baseContent: content,
					savedMtimeMs: mtime,
					savedBytes: bytes,
					dirty: false
				});
				return;
			}
			patchTabMeta(tabId, {
				baseContent: content,
				savedMtimeMs: mtime,
				savedBytes: bytes,
				dirty: false,
				editorEpoch: (tabsRef.current.find(t => t.id === tabId)?.editorEpoch ?? 0) + 1
			});
		},
		[patchTabMeta]
	);

	const runConflict = useCallback(
		async (tab: RailTab, diskContent: string, diskMtime: number, diskBytes?: number) => {
			if (conflictBusy.current) {
				conflictPending.current.set(tab.id, {diskContent, diskMtime, diskBytes});
				return;
			}
			conflictBusy.current = true;
			try {
				let content = diskContent;
				let mtime = diskMtime;
				let bytes = diskBytes;
				for (;;) {
					const buf = buffersRef.current.get(tab.id);
					const ours = buf?.getValue() ?? tab.baseContent ?? '';
					const liveTab = tabsRef.current.find(t => t.id === tab.id) ?? tab;
					const applied = await resolveConflict({
						tab: liveTab,
						ours,
						diskContent: content,
						diskMtime: mtime,
						diskBytes: bytes,
						choose: chooseConflict
					});
					if (applied) {
						if (applied.buffer != null) buf?.setValue(applied.buffer);
						patchTabMeta(tab.id, applied.patch);
					}
					const pending = conflictPending.current.get(tab.id);
					conflictPending.current.delete(tab.id);
					if (!pending) break;
					// Disk moved again while the dialog was open — re-prompt with the latest.
					content = pending.diskContent;
					mtime = pending.diskMtime;
					bytes = pending.diskBytes;
				}
			} finally {
				conflictBusy.current = false;
			}
		},
		[patchTabMeta, chooseConflict]
	);

	const saveActiveDocument = useCallback(
		async (content: string) => {
			const tab = tabsRef.current.find(t => t.id === activeId);
			if (!tab || tab.kind !== 'document' || !tab.filePath) return;
			const patch = await saveDocument({
				tab,
				content,
				buffer: buffersRef.current.get(tab.id),
				choose: chooseConflict
			});
			if (patch) {
				patchTabMeta(tab.id, patch);
				// Hub learns connectionId from Save echo; only fetch when renderer still lacks it.
				if (!bridgeConnectionId) {
					void window.fastIde.getProject().then(snap => {
						if (snap.bridgeConnectionId) setBridgeConnectionId(snap.bridgeConnectionId);
					});
				}
			}
		},
		[activeId, patchTabMeta, bridgeConnectionId, chooseConflict]
	);

	const markDocumentMissing = useCallback(
		(tabId: string) => {
			patchTabMeta(tabId, missingDocumentPatch());
		},
		[patchTabMeta]
	);

	const refreshDocumentFromDisk = useCallback(
		async (tab: RailTab) => {
			const probe = await probeDisk(tab, buffersRef.current.get(tab.id));
			if (probe.kind === 'silent') {
				applyDiskSilent(tab.id, probe.content, probe.mtime, probe.bytes);
			} else if (probe.kind === 'advance-cursor') {
				patchTabMeta(tab.id, {savedMtimeMs: probe.mtime, savedBytes: probe.bytes});
			} else if (probe.kind === 'conflict') {
				await runConflict(tab, probe.diskContent, probe.diskMtime, probe.diskBytes);
			} else if (probe.kind === 'missing') {
				markDocumentMissing(tab.id);
			}
		},
		[applyDiskSilent, runConflict, markDocumentMissing, patchTabMeta]
	);

	/**
	 * One tab per change, so opening the same file from the strip twice does not stack up.
	 *
	 * `diffTabId` is computed **before** `setTabs`: React 18 queues the updater for the next
	 * render, so reading a `focusId` written inside the updater left `setActiveId` with
	 * `undefined` and the rail stuck on Changes ("click did nothing").
	 */
	function openDiffTab(changeId: string, filePath: string) {
		if (!changeId) return;
		const id = diffTabId(changeId);
		setEverActive(prev => (prev.has(id) ? prev : new Set(prev).add(id)));
		setTabs(prev => openReviewDiff({tabs: prev, activeId: id}, changeId, filePath).tabs);
		setActiveId(id);
	}

	function openGitFileDiffTab(repoPath: string, filePath: string) {
		const id = gitDiffTabId(repoPath, filePath);
		setEverActive(prev => (prev.has(id) ? prev : new Set(prev).add(id)));
		setTabs(prev => openGitDiff({tabs: prev, activeId: id}, repoPath, filePath).tabs);
		setActiveId(id);
	}

	// Track which App nonce we already applied. Do **not** clear App's openDiffRequest on
	// success — Strict Mode remounts wipe rail state while a cleared request cannot re-open.
	const handledDiffNonce = useRef<number | null>(
		initialHandledRequestNonce(defaultFilesOnOpen === true, openDiffRequest?.nonce)
	);
	useLayoutEffect(() => {
		if (!openDiffRequest?.changeId) return;
		if (handledDiffNonce.current === openDiffRequest.nonce) return;
		handledDiffNonce.current = openDiffRequest.nonce;
		openDiffTab(openDiffRequest.changeId, openDiffRequest.path);
	}, [openDiffRequest?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps -- keyed by nonce only

	const handledFileNonce = useRef<number | null>(
		initialHandledRequestNonce(defaultFilesOnOpen === true, openFileRequest?.nonce)
	);
	useEffect(() => {
		if (!openFileRequest?.path) return;
		if (handledFileNonce.current === openFileRequest.nonce) return;
		handledFileNonce.current = openFileRequest.nonce;
		let cancelled = false;
		void openFileTab(openFileRequest.path, openFileRequest.line, openFileRequest.endLine).finally(() => {
			if (!cancelled) onOpenFileRequestHandled?.();
		});
		return () => {
			cancelled = true;
		};
	}, [openFileRequest?.nonce]); // eslint-disable-line react-hooks/exhaustive-deps -- keyed by nonce only

	async function closeTab(id: string) {
		if (id === FILES_TAB_ID) return;
		const tab = tabsRef.current.find(t => t.id === id);
		if (tab?.kind === 'mcp-app') mcpAppClosedRef.current.add(id);
		if (tab?.kind === 'surface' && tab.surface) surfaceClosedKeysRef.current.add(surfaceCloseKey(tab.surface));
		if (tab?.kind === 'document' && tab.dirty) {
			const choice = await chooseCloseDirty(railTabTitle(tab));
			if (choice === 'cancel') return;
			if (choice === 'save') {
				if (!tab.filePath) {
					window.alert('Untitled files cannot be saved yet.');
					return;
				}
				const content = buffersRef.current.get(id)?.getValue() ?? tab.baseContent ?? '';
				const patch = await saveDocument({
					tab,
					content,
					buffer: buffersRef.current.get(id),
					choose: chooseConflict
				});
				if (!patch || patch.dirty) return;
			}
		}
		buffersRef.current.delete(id);
		setTabs(prev => {
			const next = prev.filter(t => t.id !== id);
			if (activeId === id) {
				const idx = prev.findIndex(t => t.id === id);
				const fallback = next[Math.max(0, idx - 1)] ?? next[0];
				if (fallback) setActiveId(fallback.id);
			}
			return next;
		});
	}

	// Per-tab patch — with keep-alive, hidden panes must patch themselves, not
	// whatever tab happens to be active (P2-12).
	function patchTab(tabId: string, patch: Partial<RailTab>) {
		setTabs(prev => prev.map(t => (t.id === tabId && !t.pinned ? {...t, ...patch} : t)));
	}

	useEffect(() => {
		if (active?.kind !== 'document') {
			onEditorStatus?.(null);
		}
	}, [active?.id, active?.kind, onEditorStatus]);

	// Tab re-activate: re-Get when a Document becomes active.
	useEffect(() => {
		if (active?.kind !== 'document' || !active.filePath) return;
		void refreshDocumentFromDisk(active);
	}, [active?.id]); // eslint-disable-line react-hooks/exhaustive-deps -- keyed by tab id

	// Window focus: same probe for the active Document.
	useEffect(() => {
		const onFocus = () => {
			const tab = tabsRef.current.find(t => t.id === activeId);
			if (tab?.kind === 'document' && tab.filePath) void refreshDocumentFromDisk(tab);
		};
		window.addEventListener('focus', onFocus);
		return () => window.removeEventListener('focus', onFocus);
	}, [activeId, refreshDocumentFromDisk]);

	// Slice 5 — workspace_file_changed decision table.
	useEffect(() => {
		const unsub = window.fastIde.onBridgeEvent(payload => {
			const event = payload.event;
			if (event.type !== 'workspace_file_changed') return;
			if (project?.id && payload.projectId !== project.id) return;
			if (isSelfEcho(event, bridgeConnectionId)) return;

			const rel = event.relativePath.replace(/^[/\\]+/, '');
			for (const tab of tabsRef.current) {
				if (tab.kind === 'diff' && tab.filePath?.replace(/^[/\\]+/, '') === rel) {
					setDiffRefresh(n => n + 1);
				}
				if (tab.kind !== 'document' || tab.filePath?.replace(/^[/\\]+/, '') !== rel) continue;
				// Same decision table as focus/activate — never conflict on event alone.
				void refreshDocumentFromDisk(tab);
			}
		});
		return unsub;
	}, [project?.id, bridgeConnectionId, refreshDocumentFromDisk]);

	// Extension surfaces: the extension's `ext.surface.open` intent creates/focuses the tab.
	// ListExtensions replays retained open intents, so idempotence is mandatory: a replay of the
	// instance already shown (or user-closed) must not recreate the tab nor steal focus — otherwise
	// switching tabs is impossible and a closed vibe3d tab resurrects on every bridge roundtrip.
	const openSurface = useCallback((open: SurfaceOpen) => {
		// Preview on tabsRef decides focus; the functional update below stays cumulative even
		// when two open intents land in the same tick (tabsRef lags behind the pending update).
		const focusId = applySurfaceOpen(tabsRef.current, open, surfaceClosedKeysRef.current).focusId;
		setTabs(prev => applySurfaceOpen(prev, open, surfaceClosedKeysRef.current).tabs);
		if (focusId) {
			setEverActive(prev => (prev.has(focusId) ? prev : new Set(prev).add(focusId)));
			setActiveId(focusId);
		}
	}, []);

	useEffect(() => {
		return window.fastIde.onBridgeEvent(payload => {
			const open = parseSurfaceOpen(payload.event);
			if (open) {
				setAvailableSurfaces(prev => registerAvailableSurface(prev, open));
				setTabs(prev => refreshOpenSurfaceTab(prev, open, surfaceClosedKeysRef.current));
				return;
			}
			const state = parseSurfaceState(payload.event);
			if (state) setTabs(prev => patchSurfaceState(prev, state));
		});
	}, []);

	// An artifact-card click is explicit, so drop the "the user closed this" memory first: the
	// same room must reopen. Everything else goes through the reducer above.
	useEffect(() => {
		return onSurfaceOpen(open => {
			surfaceClosedKeysRef.current.delete(surfaceCloseKey(open));
			setAvailableSurfaces(prev => registerAvailableSurface(prev, open));
			openSurface(open);
		});
	}, [openSurface]);

	// MCP Apps: the first result for a `ui://` resource opens its tab; later ones only feed it.
	useEffect(() => {
		return window.fastIde.onBridgeEvent(payload => {
			if (project?.id && payload.projectId !== project.id) return;
			const app = parseAppEvent(payload.event);
			if (!app) {
				mcpAppBus.noteCall(payload.event);
				return;
			}
			mcpAppBus.dispatch(payload.event);
			if (app.event.kind !== 'result') return;
			const {server, resourceUri, tool} = app.event.result;
			const id = mcpAppTabId(server, resourceUri);
			if (mcpAppClosedRef.current.has(id)) return;
			if (tabsRef.current.some(tab => tab.id === id)) return;
			setTabs(prev =>
				prev.some(tab => tab.id === id) ? prev : [...prev, mcpAppTab(server, resourceUri, tool || resourceUri)]
			);
			setEverActive(prev => (prev.has(id) ? prev : new Set(prev).add(id)));
			setActiveId(id);
		});
	}, [project?.id]);

	// Settings entry: same tab as a result would open, plus the buffered result on mount.
	useEffect(() => {
		return onOpenMcpApp(({server, resourceUri, title}) => {
			const id = mcpAppTabId(server, resourceUri);
			mcpAppClosedRef.current.delete(id);
			setTabs(prev =>
				prev.some(tab => tab.id === id) ? prev : [...prev, mcpAppTab(server, resourceUri, title)]
			);
			setEverActive(prev => (prev.has(id) ? prev : new Set(prev).add(id)));
			setActiveId(id);
		});
	}, []);

	// Process logs: singleton read-only tab per logPath; drains requests buffered while collapsed.
	useEffect(() => {
		return onProcLogOpen(req => {
			const id = procLogTabId(req.logPath);
			setTabs(prev => (prev.some(tab => tab.id === id) ? prev : [...prev, procLogTab(req)]));
			setEverActive(prev => (prev.has(id) ? prev : new Set(prev).add(id)));
			setActiveId(id);
		});
	}, []);

	// An app tab must never outlive its server: a removed server (or a dropped `ui://` page) closes
	// it. This is a withdrawal, not a user close, so it must **not** touch `mcpAppClosedRef` — if the
	// server comes back the page is allowed to open again.
	const appCatalog = useMcpAppCatalog(true, bridgeConnectionId ?? 'local');
	useEffect(() => {
		const live = liveKeysOf(appCatalog);
		if (!live) return;
		const next = withdrawMcpAppTabs(tabsRef.current, live, activeId);
		if (next.tabs === tabsRef.current) return;
		setTabs(() => next.tabs);
		setActiveId(next.activeId);
	}, [appCatalog, activeId]);

	// A surface tab must never outlive its extension: withdraw / uninstall closes it. Liveness needs
	// positive proof — the entry list is a menu (Active + pane/web only), so an install retry
	// (`Failed`) or a stale snapshot would otherwise close the tab the instant the user opens it.
	useEffect(() => {
		if (!surfaces.loaded) return;
		const suspects = unlistedSurfaceExtIds(tabsRef.current, surfaces.live);
		if (suspects.length === 0) return;
		let cancelled = false;
		void (async () => {
			const gone = new Set<string>();
			let alive = false;
			for (const extId of suspects) {
				const res = await window.fastIde.extensionStatus(extId);
				if (!res.ok) continue;
				if (res.extension && res.extension.phase !== 'Uninstalled') {
					alive = true;
					continue;
				}
				gone.add(extId);
			}
			if (cancelled) return;
			// The snapshot only reloads on `extensions_changed`, so an extension installed after the
			// last reload is missing from it even though it is running — refresh instead of closing.
			if (alive) surfaces.reload();
			if (gone.size === 0) return;
			setAvailableSurfaces(prev => {
				const nextAvail = new Map(prev);
				for (const [k, v] of nextAvail) if (gone.has(v.extId)) nextAvail.delete(k);
				return nextAvail;
			});
			const next = [...gone].reduce(dropSurfaceTabs, tabsRef.current);
			if (next.length === tabsRef.current.length) return;
			setTabs(next);
			setActiveId(prev => (next.some(tab => tab.id === prev) ? prev : FILES_TAB_ID));
		})();
		return () => {
			cancelled = true;
		};
	}, [surfaces.loaded, surfaces.live, surfaces.reload]);

	return (
		<div className="flex h-full min-h-0 min-w-0 flex-col bg-background">
			<div className="app-region-drag flex h-10 shrink-0 items-center gap-1 border-b border-border/60 bg-muted/20 px-2 select-none">
				<div className="app-region-no-drag flex min-w-0 flex-1 items-center gap-1 overflow-x-auto scrollbar-none">
					{tabs.map(tab => (
						<button
							key={tab.id}
							type="button"
							onClick={() => setActiveId(tab.id)}
							className={cn(
								'group flex h-7 max-w-[9rem] shrink-0 items-center gap-1.5 rounded-md px-2 text-xs transition-all duration-150',
								tab.id === active?.id
									? 'bg-background text-foreground shadow-2xs border border-border/80 font-medium'
									: 'text-muted-foreground/90 hover:bg-muted/50 hover:text-foreground'
							)}
							title={railTabTooltip(tab)}
						>
							<TabKindIcon kind={tab.kind} />
							<span className="min-w-0 truncate tracking-tight">
								{railTabTitle(tab)}
								{tab.kind === 'document' && tab.dirty ? ' •' : ''}
							</span>
							{!tab.pinned ? (
								<span
									role="button"
									tabIndex={0}
									className={cn(
										'rounded-sm p-0.5 opacity-0 group-hover:opacity-100 hover:bg-muted-foreground/15 hover:text-foreground active:scale-95 transition-all duration-150',
										tab.id === active?.id && 'opacity-60'
									)}
									aria-label={t('shell.tabs.close', {title: railTabTitle(tab)})}
									onClick={e => {
										e.stopPropagation();
										void closeTab(tab.id);
									}}
									onKeyDown={e => {
										if (e.key === 'Enter' || e.key === ' ') {
											e.preventDefault();
											e.stopPropagation();
											void closeTab(tab.id);
										}
									}}
								>
									<X className="size-3" />
								</span>
							) : null}
						</button>
					))}
				</div>

				<Popover open={menuOpen} onOpenChange={setMenuOpen}>
					<PopoverTrigger asChild>
						<Button
							type="button"
							variant="ghost"
							size="icon"
							className="app-region-no-drag size-7 shrink-0"
							aria-label={t('shell.tabs.newTab')}
							title={t('shell.tabs.newTab')}
						>
							<Plus className="size-4" />
						</Button>
					</PopoverTrigger>
					<PopoverContent className="w-72 p-0" align="end" sideOffset={6}>
						<Command>
							<CommandInput placeholder={t('shell.tabs.openAny')} />
							<CommandList>
								<CommandEmpty>{t('shell.palette.empty')}</CommandEmpty>
								<CommandGroup>
									{newTabOptions(t).map(option => (
										<CommandItem
											key={option.kind}
											value={`${option.label} ${option.hint}`}
											onSelect={() => addTab(option.kind)}
										>
											<option.icon className="size-4 text-muted-foreground" />
											<span className="flex-1">{option.label}</span>
										</CommandItem>
									))}
									<SurfaceMenuItems
										available={availableSurfaces}
										onSelect={open => {
											surfaceClosedKeysRef.current.delete(surfaceCloseKey(open));
											openSurface(open);
											setMenuOpen(false);
										}}
									/>
								</CommandGroup>
							</CommandList>
						</Command>
					</PopoverContent>
				</Popover>

				<Button
					type="button"
					variant="ghost"
					size="icon"
					className="app-region-no-drag size-7 shrink-0"
					aria-label={t('shell.tabs.collapseRight')}
					title={t('shell.tabs.collapseRight')}
					onClick={onCollapse}
				>
					<PanelRight className="size-4" />
				</Button>
			</div>

			<div className="min-h-0 min-w-0 flex-1 overflow-hidden">
				{tabs
					.filter(tab => tab.id === active?.id || everActive.has(tab.id))
					.map(tab => (
						<div
							key={tab.kind === 'files' ? `files:${project?.path ?? 'none'}` : tab.id}
							className={cn(
								'h-full min-h-0 w-full min-w-0 overflow-hidden',
								tab.id === active?.id ? 'block' : 'hidden'
							)}
						>
							<ErrorBoundary label={railTabTitle(tab)}>
								<Suspense
									fallback={
										<div className="flex h-full items-center justify-center text-xs text-muted-foreground">
											{t('shell.common.loading')}
										</div>
									}
								>
									<RailTabBody
										tab={tab}
										project={project}
										onPatch={patch => patchTab(tab.id, patch)}
										onOpenFile={path => void openFileTab(path, undefined, undefined, true)}
										onOpenGitDiff={openGitFileDiffTab}
										onEditorStatus={tab.id === active?.id ? onEditorStatus : undefined}
										activeFilePath={lastDocumentPath}
										gitFiles={gitFiles}
										gitStatus={gitStatus}
										review={review}
										diffRefresh={diffRefresh}
										onOpenDiff={row => {
											// Same sync-id path as the composer strip — never rely on
											// writing focusId inside a setTabs updater.
											if (row.changeId) openDiffTab(row.changeId, row.path);
										}}
										onRefreshGit={onRefreshGit}
										focusSessionId={focusSessionId}
										onOpenLivingSession={onOpenLivingSession}
										onOpenTeams={onOpenTeams}
										active={tab.id === active?.id}
										documentActive={tab.id === active?.id}
										onDocumentSave={content => void saveActiveDocument(content)}
										onDocumentBuffer={handle => {
											if (handle) buffersRef.current.set(tab.id, handle);
											else buffersRef.current.delete(tab.id);
										}}
										mintSurfaceToken={mintSurfaceToken}
										store={store}
									/>
								</Suspense>
							</ErrorBoundary>
						</div>
					))}
			</div>
			<ConflictChoiceDialog
				request={conflictRequest}
				onSettled={() => setConflictRequest(null)}
			/>
			<CloseDirtyDialog
				request={closeDirtyRequest}
				onSettled={() => setCloseDirtyRequest(null)}
			/>
		</div>
	);
}

/** Memo boundary (perf doc P0-3): re-render only when changes/project/git/callbacks change. */
export const RightWorkbench = memo(RightWorkbenchImpl);
