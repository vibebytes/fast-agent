import {lazy} from 'react';
import type {GitFileChange, GitStatus} from '@fast-ide/session-view';
import type {ProjectState} from './env';
import type {EditorCursorStatus, MonacoEditorHandle} from './MonacoEditor';
import {BrowserPane} from './panes/BrowserPane';
import {CanvasPane} from './panes/CanvasPane';
import {ChangesPane} from './panes/ChangesPane';
import {ContextPane} from './panes/ContextPane';
import {DocumentPane} from './panes/DocumentPane';
import {FilesPane} from './panes/FilesPane';
import {GitDiffPane} from './panes/GitDiffPane';
import {ProcLogPane} from './panes/ProcLogPane';
import {ReviewDiffPane} from './panes/ReviewDiffPane';
import {TerminalPane} from './panes/TerminalPane';
import {McpAppView} from './mcpApp/McpAppView';
import {SurfaceHost} from './surfaces/SurfaceHost';
import type {MintSurfaceToken} from './surfaces/SurfaceHost';
import type {ReviewRow} from './review/agentReview';
import type {AgentReview} from './review/useAgentReview';
import type {RailTab} from './railTabs';
import type {WorkspaceStore} from './workspaceStore';

const ScheduledJobsPane = lazy(() =>
	import('./panes/ScheduledJobsPane').then(m => ({default: m.ScheduledJobsPane}))
);

export function RailTabBody({
	tab,
	project,
	onPatch,
	onOpenFile,
	onEditorStatus,
	activeFilePath,
	gitFiles,
	gitStatus,
	review,
	diffRefresh,
	onOpenDiff,
	onOpenGitDiff,
	onRefreshGit,
	focusSessionId,
	onOpenLivingSession,
	onOpenTeams,
	active,
	documentActive,
	onDocumentSave,
	onDocumentBuffer,
	mintSurfaceToken,
	store
}: {
	tab: RailTab;
	project: ProjectState | null;
	onPatch: (patch: Partial<RailTab>) => void;
	onOpenFile: (relativePath: string) => void;
	onEditorStatus?: (status: EditorCursorStatus | null) => void;
	activeFilePath?: string | null;
	gitFiles?: GitFileChange[];
	gitStatus?: GitStatus | null;
	review: AgentReview;
	diffRefresh: number;
	onOpenDiff: (row: ReviewRow) => void;
	onOpenGitDiff: (repoPath: string, path: string) => void;
	onRefreshGit?: () => void;
	focusSessionId?: string | null;
	onOpenLivingSession?: (sessionId: string, projectId?: string) => void;
	onOpenTeams?: (req: {
		tab?: 'teams' | 'agents' | 'goals';
		goalId?: string;
		teamId?: string;
		agentId?: string;
	}) => void;
	/** Tab is the visible one; pages poll only while this is true. */
	active?: boolean;
	documentActive?: boolean;
	onDocumentSave?: (content: string) => void;
	onDocumentBuffer?: (handle: MonacoEditorHandle | null) => void;
	mintSurfaceToken?: MintSurfaceToken;
	store?: WorkspaceStore;
}) {
	switch (tab.kind) {
		case 'files':
			return (
				<FilesPane
					project={project}
					onOpenFile={onOpenFile}
					activeFilePath={activeFilePath}
					gitFiles={gitFiles}
					agentReview={review.list}
					onRefreshGit={onRefreshGit}
				/>
			);
		case 'changes':
			return (
				<ChangesPane
					status={gitStatus ?? null}
					onOpenDiff={onOpenGitDiff}
					onRefresh={onRefreshGit}
				/>
			);
		case 'diff':
			return tab.repoPath !== undefined ? (
				<GitDiffPane tab={tab} refreshToken={diffRefresh} active={active ?? false} />
			) : (
				<ReviewDiffPane
					tab={tab}
					review={review}
					projectId={project?.id ?? null}
					refreshToken={diffRefresh}
				/>
			);
		case 'context':
			return <ContextPane project={project} />;
		case 'browser':
			return <BrowserPane tab={tab} onPatch={onPatch} />;
		case 'document':
			return (
				<DocumentPane
					tab={tab}
					onPatch={onPatch}
					onEditorStatus={onEditorStatus}
					active={documentActive}
					onSave={onDocumentSave}
					bufferRef={onDocumentBuffer}
					review={review}
				/>
			);
		case 'canvas':
			return <CanvasPane />;
		case 'terminal':
			return <TerminalPane title={tab.title} />;
		case 'surface':
			return <SurfaceHost tab={tab} onPatch={onPatch} mintToken={mintSurfaceToken} />;
		case 'mcp-app':
			return tab.mcpServer && tab.mcpResourceUri ? (
				<McpAppView
					server={tab.mcpServer}
					resourceUri={tab.mcpResourceUri}
					title={tab.title}
					active={active ?? false}
				/>
			) : null;
		case 'proc-log':
			return (
				<ProcLogPane
					tab={tab}
					project={project}
					active={active ?? false}
					store={store}
					focusSessionId={focusSessionId}
				/>
			);
		case 'scheduled':
			return (
				<ScheduledJobsPane
					focusSessionId={focusSessionId}
					onOpenSession={(sessionId, projectId) => {
						if (onOpenLivingSession) onOpenLivingSession(sessionId, projectId);
						else void window.fastIde.selectTask(sessionId);
					}}
					onOpenTeams={onOpenTeams}
				/>
			);
	}
}

