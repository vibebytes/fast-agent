export {
	ARTIFACT_OPEN_TAG,
	parseArtifactSpec,
	readArtifact,
	stripArtifact,
	type ArtifactKind,
	type ArtifactOpen,
	type ArtifactSpec
} from './artifact.js';

export {
	documentCard,
	forgetDocument,
	isChatAssistant,
	rememberDocument
} from './chatDocument.js';

export {
	awaitingConfirmPlan,
	goalCardFromPush,
	goalConfirmStarted,
	goalFlowSeed,
	goalKeepsBusy,
	goalPushClobbersConfirm,
	paintAwaitingConfirm,
	patchedGoalCard,
	startedGoalCardFromConfirm,
	applyGoalPush,
	type GoalPushFields,
	type GoalReplyFields
} from './goalCard.js';

export {
	followUpQueueFrom,
	parseEngineKind,
	parseMentionsJson,
	paintsCommandError,
	sessionTitleDecision,
	skillErrorNeedsEngineSlashHint,
	type FollowUpQueueItem,
	type SessionTitleReply,
	type TitleReplyDecision
} from './hostEvent.js';

export {
	normalizeSlashBadge,
	mergeSlashCatalogs,
	slashCatalogFromBridgeCommands,
	withNormalizedBadge,
	type BridgeCommandInfo,
	type SlashBadgeId
} from './slashCatalog.js';

export {
	applyCodeChangeEvent,
	createCodeChangesState,
	type CodeChangeEntry,
	type CodeChangesState
} from './codeChangesProjection.js';

export {
	projectStreamEvent,
	type StreamProjectionInput,
	type StreamProjectionResult
} from './streamProjection.js';

export {
	queueClearCommands,
	queueEditCommands,
	queuePauseCommand,
	queueRemoveCommands,
	queueReorderCommands,
	queueSteerPlan,
	type QueueSource,
	type QueueSteerPlan
} from './runQueue.js';

export {
	IDLE_RUN_CHROME,
	SETTLED_RUN_CHROME,
	canStopSession,
	chromeAwaitingSettlement,
	chromeFromServer,
	chromePostRun,
	chromeRunId,
	runChromeTransition
} from './runChrome.js';

export {
	bareRunId,
	entryMatchesKey,
	entryTurnIdIs,
	isGoalNoticeId,
	isScheduledId,
	sameRunId,
	sameTurn,
	serverRunIdOf,
	type TurnKey
} from './turnIdentity.js';

export {
	LEASE_TERMINALS,
	createLeaseWatch,
	hasLocalRun,
	isLeaseRenewal,
	type LeaseTimers,
	type LeaseWatchDeps,
	type LeaseWatchHandle,
	type LeaseWatchTask
} from './leaseWatch.js';

export {
	emptySessionSeq,
	eventSeqOf,
	offer,
	seqTerminal,
	unitIdOf,
	type OfferCtx,
	type OfferResult,
	type SessionSeq
} from './sessionSeq.js';

export {
	appendProcPreview,
	applyBridgeEvent,
	applyInterruptStart,
	applyLocalCancel,
	applyLeaseExpiry,
	createTranscriptState,
	LIVE_PROC_PREVIEW_MAX,
	nextFireAtFromDetail,
	oldestLoadedTurnId,
	type EntrySegment,
	type ChildTranscriptView,
	type CompactingView,
	type ContextPruneView,
	type GoalFlowMember,
	type GoalFlowView,
	type LiveChildWork,
	type LiveProc,
	type LiveTask,
	type NetworkWaitState,
	type PendingApproval,
	type PendingQuestion,
	type PendingQuestionBatch,
	type PromptCacheStatus,
	type TranscriptSubagent,
	type QuestionBatchItem,
	type QuestionBatchIntent,
	type QuestionBatchOption,
	type ToolCallView,
	type TranscriptEntry,
	type TranscriptState,
	type UsageView
} from './transcriptProjection.js';

export {
	childTranscriptText,
	compactionNotice,
	contextPruneNotice,
	contextPruneText,
	contextUsage,
	formatCompactTokens,
	tokenSpan,
	usageFooter,
	type CompactionNotice,
	type ContextBreakdownCategory,
	type ContextBreakdownItem,
	type ContextUsageLevel,
	type ContextUsageOptions,
	type ContextUsageView,
	type DeltaSurfaces,
	type UsageBucketRow,
	type UsageFooterView
} from './transcript/usage.js';

export {deltaEventAllowed} from './transcript/delta.js';

export {
	COMPACTION_WAIT_REASON,
	fileOp,
	formatFileOpEn,
	formatThoughtChromeEn,
	networkWaitLabel,
	thoughtChromeFrom,
	type FileOp,
	type NetworkWait,
	type ThoughtChrome
} from './chrome.js';

export {
	CANCEL_SETTLEMENT_TIMEOUT_MS,
	RUN_LEASE_INTERVAL_MS,
	RUN_LEASE_TTL_MS,
	canAutoDequeue,
	canFlushQueuedInput,
	composerGate,
	composerGateFromRunFlags,
	type ComposerGate,
	type ComposerLockReason,
	type ComposerRunFlags,
	type RunState,
	type TurnTerminal
} from './composerGate.js';

export {
	createTaskLifecycle,
	type DeleteResult,
	type EngineKind,
	type HydrateOptions,
	type LifecycleTask,
	type RemovableKeys,
	type SessionMetaInfo,
	type TaskLifecycleDeps
} from './taskLifecycle.js';

export {
	createComposerSend,
	type ComposerSampling,
	type ComposerSendDeps,
	type ComposerTaskLike
} from './composerSend.js';

export {
	DefaultModelDisplay,
	composerModelLabel,
	concreteModelDisplay,
	isPlaceholderModelDisplay,
	isUnresolvedModelDisplay,
	isYamlDefaultStub,
	wireUseModel
} from './defaultModel.js';

export {matchCatalogEntry, sameModelRef} from './modelMatch.js';

export {
	catalogEntryFor,
	createCatalogSettings,
	parseRunMode,
	resolveComposerChrome,
	type CatalogSettingsDeps,
	type CatalogSettingsTaskLike,
	type RunMode
} from './catalogSettings.js';

export {
	shouldSoundOnSettle,
	type CompletionCueInput,
	type CompletionCueKind
} from './completionCue.js';

export {
	PROCESS_STACK_MIN_STEPS,
	toTimelineItems,
	projectEntryToTimelineItems,
	wrapProcessStacks,
	wrapForeignFolds,
	foldForeignEntries,
	isForeignFoldItem,
	isForeignFoldRow,
	splitForeignColumns,
	splitForeignEntryColumns,
	FOREIGN_ORIGIN,
	goalFlowInsertIndex,
	placeGoalFlow,
	staleErrorCardIds,
	regenUserIdOf,
	type ProcessStackStep,
	type TimelineItem,
	type TimelineOptions,
	type TimelineSource,
	type ChatListRow,
	type ForeignEntryFold,
	type ProcAction,
	type ProcEnvelopeInfo,
	type ProcEnvelopeStatus,
	type ProcIndex,
	type ProcIndexEntry,
	type ProcMeta,
	type ProcMode
} from './timeline.js';

export {
	buildProcIndex,
	entryProcFingerprint,
	isShellProcTool,
	parseShellEnvelopeInfo,
	procIndexFingerprint,
	procMetaForTool
} from './timeline/procMeta.js';

/** @deprecated Production hosts: prefer createSessionViewProjector / projectSessionView. */
export {
	createTimelineProjectionCache,
	type TimelineProjectionCache
} from './timelineCache.js';

export {
	activeUserEntryIdForStop,
	createSessionViewProjector,
	projectSessionView,
	reviewFiles,
	type ProjectSessionViewOptions,
	type ReviewFile,
	type SessionViewCodeChange
} from './sessionView.js';

export {
	findLastSafeSplitPoint,
	splitStreamingMarkdown
} from './markdownSplit.js';

/** Perf harness (docs/features/message-flow-performance.md 刀 1) — test/bench use only. */
export {
	SYNTHETIC_DEFAULTS,
	syntheticOptionsFromEnv,
	syntheticSession,
	syntheticStreamingDelta,
	type SyntheticOptions
} from './perf/syntheticSession.js';

export {
	classifyToolActivity,
	countDiffStats,
	diffPreview,
	formatActivitySummary,
	isWriteTool,
	lineNumberFor,
	parseDiffWithLineNumbers,
	type ActivityCounts,
	type DiffLine
} from './diff.js';

export {
	buildApprovalViewModel,
	extractCommandFromToolCall,
	extractExternalDirectories,
	formatApprovalEn,
	formatApprovalReasonEn,
	formatApprovalTitleEn,
	formatRiskBadgeEn,
	formatShellIntentEn,
	formatSubjectLabelEn,
	riskBadge,
	shellApprovalIntent,
	shellIntent,
	shellRisk,
	type ApprovalReason,
	type ApprovalTitle,
	type ApprovalTitleHint,
	type ApprovalViewModel,
	type ApprovalViewModelEn,
	type RiskBadge,
	type ShellIntent,
	type ShellRisk,
	type SubjectLabel
} from './approvalDetails.js';

export {normalizeToolOutput, parseExitCode, resolveToolStatus, toolResultSuccessAttr} from './toolOutput.js';

export {
	mergePlanPatch,
	normalizeTodoStatus,
	normalizeTodos,
	parsePlanPayloadJson,
	planBuildDisplayContent,
	planBuildSubmitText,
	planFromWire,
	planTodoProgress,
	type PlanTodoStatus,
	type PlanTodoView,
	type PlanView
} from './plan.js';

export type {
	AgentRow,
	AmbientRule,
	CreateSkillInput,
	ConfigurableTool,
	ConfigurableToolField,
	PutConfigurableToolInput,
	MarketSkillRow,
	ProviderLoginPrompt,
	ProviderModel,
	ProviderModelPatch,
	ProviderRow,
	SearchModelRow,
	SettingsDoc,
	SettingsScope,
	SkillRow,
	UpsertProviderInput,
	BridgeErrorEnvelope,
	BridgeEventEnvelope,
	BridgeExitEnvelope,
	BridgeLogEnvelope,
	CodeChange,
	CompletionCue,
	DirEntry,
	EngineHostStatus,
	EngineWireRow,
	GitFileChange,
	GitFileChangeKind,
	GitRepoStatus,
	GitFileDiff,
	GitFileDiffResult,
	GitStatus,
	InvokeArgs,
	InvokeChannel,
	InvokeChannels,
	InvokeResult,
	ListDirResult,
	ListWorkspaceDirResult,
	GetWorkspaceFileResult,
	SaveWorkspaceFileResult,
	DeleteWorkspaceFileResult,
	CreateWorkspaceDirResult,
	WorkspaceFsCode,
	HostDirCode,
	HostDirEntry,
	HostDirResult,
	HostDirCreateResult,
	EdgeCapabilities,
	EdgePublic,
	EdgesList,
	EdgeDetail,
	EdgeUpsertInput,
	EdgeTestInput,
	EdgeFailure,
	EdgeSelectResult,
	EdgeTestResult,
	EdgeDeleteResult,
	EdgeUpsertResult,
	ClusterRosterItem,
	ClusterStatusPayload,
	CloudflareTunnelFailureCode,
	CloudflareTunnelStatus,
	MobilePairingInfo,
	ModelCatalogEntry,
	ModelSettingsInput,
	ProjectGetResult,
	ProjectSnapshot,
	ProjectState,
	ProjectStatus,
	ProjectsFocus,
	ProjectsSnapshot,
	PushChannel,
	PushChannels,
	MentionChip,
	QueueItem,
	DshCaps,
	DshDeltaCaps,
	DshQueueItem,
	DshGoalView,
	ReadFileResult,
	ReadMediaResult,
	ReviewAnchor,
	ReviewChange,
	ReviewChangeDetail,
	ReviewChangeState,
	DiffHunk,
	FileReviewDiff,
	HunkLine,
	ReviewDiffSnapshot,
	ReviewKind,
	ReviewList,
	ReviewPreview,
	ReviewRefusal,
	ReviewRestored,
	ReviewSide,
	SendMessageResult,
	SlashCatalogEntry,
	GoalCardView,
	TaskMutationResult,
	TaskSelectTrace,
	TaskSummary,
	TaskBodySnapshot,
	TasksMeta,
	TasksSnapshot,
	TeamRow,
	TranscriptPatch,
	TranscriptTailPatch,
	UiSend,
	WorkspaceFocus,
	EngineCallResult,
	EngineCallError,
	DshSelection,
	DshModelGroup,
	DshModelFailure,
	DshModelsValue,
	DshModelsResult,
	DshSkillsResult,
	DshSettingsPathOp,
	DshSettingsOp
} from './wire.js';

export {dshGoalFromEvent} from './wire.js';

export {
	sessionIdFromEvent,
	createSessionAttachStore,
	resolveEventTask,
	settleAttachedEvent,
	AttachHistoryLimit,
	requestSessionAttach,
	resyncSessionAttach,
	detachTargets,
	detachAllSessions,
	heartbeatAttached,
	type AttachableTask,
	type SessionAttachStore,
	type ResolveTaskDeps,
	type SettleAttachedDeps,
	type AttachRequest
} from './sessionAttach.js';
