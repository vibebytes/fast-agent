/**
 * Desktop-product wire DTOs — settings, edges, FS, engines, DSH settings.
 * Not referenced by session-view projections; invoke maps import them.
 */

export type {
	DiffHunk,
	FileReviewDiff,
	HunkLine,
	ReviewAnchor,
	ReviewChange,
	ReviewChangeDetail,
	ReviewChangeState,
	ReviewDiffSnapshot,
	ReviewKind,
	ReviewList,
	ReviewPreview,
	ReviewRefusal,
	ReviewRestored,
	ReviewSide
} from './review.js';

export type GitFileChangeKind = 'modified' | 'added' | 'deleted';

/** Wire shape of engine `cluster_status` events and command replies. */
export type ClusterStatusPayload = {
	phase: string;
	peerAddress?: string;
	advertisedAddress?: string;
	error?: string;
	updatedAt?: number;
};

/** One member row of the desktop cluster member map (from ListRoster/roster_changed). */
export type ClusterRosterItem = {
	id?: string;
	agentId?: string;
	displayName?: string;
	endpoints?: string[];
	fingerprint?: string;
	token?: string;
	presence?: string;
	mainSessionId?: string;
	/** Engine marks the local node in the roster so the map can pin it to the center. */
	self?: boolean;
};

export type GitFileChange = {
	/** Project-relative path with `/` separators. */
	path: string;
	kind: GitFileChangeKind;
};

export type GitRepoStatus = {
	/** Workspace-relative repository root; empty for the workspace root. */
	path: string;
	name: string;
	branch: string;
	files: GitFileChange[];
};

export type GitFileDiff = {
	path: string;
	additions: number;
	deletions: number;
	hunks: Array<{header: string; lines: string[]}>;
	binary?: boolean;
	truncated?: boolean;
	original?: string | null;
	modified?: string | null;
};

export type GitFileDiffResult =
	| {ok: true; file: GitFileDiff | null}
	| {ok: false; error: string};

export type GitStatus = {
	branch: string;
	dirty: boolean;
	/** Working-tree / index changes for file-tree decorations. */
	files: GitFileChange[];
	/** All repositories under the workspace, including nested ones. */
	repos?: GitRepoStatus[];
};

export type DirEntry = {
	name: string;
	kind: 'dir' | 'file';
	relativePath: string;
	mtime?: number | null;
};

/** Bridge editor FS failure codes (`command_result.fs.code`). */
export type WorkspaceFsCode =
	| 'outside'
	| 'too-large'
	| 'binary'
	| 'conflict'
	| 'missing'
	| 'no-slot'
	| 'busy'
	| 'is-dir'
	| 'not-found'
	| 'not-dir'
	| 'denied'
	| 'invalid'
	| 'exists';

export type HostDirCode =
	| 'not-found'
	| 'not-dir'
	| 'denied'
	| 'invalid'
	| 'exists'
	| 'unknown-command'
	| 'timeout';

export type HostDirEntry = {
	name: string;
	path: string;
	kind: 'dir' | 'file';
};

export type HostDirResult =
	| {
			ok: true;
			path: string;
			home: string;
			entries: HostDirEntry[];
			truncated?: boolean;
	  }
	| {
			ok: false;
			error: string;
			code?: HostDirCode;
			/** Old engine unknown-command — dialog should drop the tree. Timeout uses `code` only. */
			fallback?: boolean;
			home?: string;
			entries: [];
	  };

export type HostDirCreateResult =
	| {ok: true; path: string; home: string; name: string}
	| {ok: false; error: string; code?: HostDirCode; fallback?: boolean; home?: string};

export type EdgeCapabilities = {
	canOpenLocalFolder: boolean;
	canCreateLocalProject: boolean;
	canOpenRemoteFolder: boolean;
};

export type EdgePublic = {
	id: string;
	name: string;
	ip: string;
	port: number;
};

export type EdgesList = {
	activeId: string;
	pendingEdgeId?: string | null;
	servers: EdgePublic[];
	capabilities: EdgeCapabilities;
	hostHome?: string;
	runActive?: boolean;
	/** Cluster individual displayName for the active / pending edge. */
	nodeName?: string;
};

export type EdgeDetail = EdgePublic & {
	token: string;
	fingerprint?: string;
	caPem?: string;
	insecureSkipVerify?: boolean;
};

export type EdgeUpsertInput = {
	id?: string;
	name: string;
	ip: string;
	port: number;
	token: string;
	fingerprint?: string;
	caPem?: string;
	insecureSkipVerify?: boolean;
};

export type EdgeTestInput = {
	ip: string;
	port: number;
	token: string;
	fingerprint?: string;
	caPem?: string;
	insecureSkipVerify?: boolean;
};

export type EdgeFailure = {
	ok: false;
	code: string;
	message: string;
	fingerprint?: string;
	display?: string;
};

export type EdgeOk = {ok: true; fingerprint?: string};

export type EdgeSelectResult = EdgeOk | EdgeFailure;
export type EdgeTestResult = EdgeOk | EdgeFailure;

/** Pairing export for the mobile app (S7.2): LAN WSS URL + token + cert fingerprint. */
export type MobilePairingInfo = {
	available: boolean;
	/** Desktop UI: engine down, local opt-in off, or no LAN wss. */
	reason?: 'engine' | 'off' | 'no_lan';
	host: string;
	port: number;
	/** `wss://<host>:<port>/bridge` */
	serverUrl: string;
	token: string;
	fingerprint: string;
	/** Engine error detail when a `SetLanPairing` switch command failed. */
	error?: string;
};

/** Cloudflare Tunnel 通道（§cloudflare-tunnel-pairing.md §4.5.1）：主进程为唯一状态所有者。 */
export type CloudflareTunnelFailureCode =
	| 'spawn' // cloudflared 进程拉起失败
	| 'download' // 二进制缺失 / 下载失败（首跑 / 镜像不可达）
	| 'timeout' // 边缘握手 / URL 解析超时
	| 'origin' // origin 预检失败（引擎 loopback 口未开）
	| 'remote' // 当前活跃 Edge 为远程引擎（v1 仅支持本机）
	| 'crash'; // 自愈重启超限

export type CloudflareTunnelStatus =
 | {state: 'disabled'}
 | {state: 'starting'; since: number; generation: number}
 | {state: 'ready'; url: string; serverKey: string; generation: number; startedAt: number}
 | {state: 'stopping'}
 | {state: 'failed'; code: CloudflareTunnelFailureCode; message?: string; generation: number};
export type EdgeDeleteResult = EdgeOk | EdgeFailure;
export type EdgeUpsertResult = {ok: true; id: string} | EdgeFailure;

export type ListWorkspaceDirResult =
	| {
			ok: true;
			relativePath: string;
			entries: DirEntry[];
			/** Host capped the listing (default 5000); tree shows a hint. */
			truncated?: boolean;
	  }
	| {
			ok: false;
			error: string;
			code?: WorkspaceFsCode;
			entries: [];
	  };

/** @deprecated Prefer ListWorkspaceDirResult — alias kept for transitional imports. */
export type ListDirResult = ListWorkspaceDirResult;

export type GetWorkspaceFileResult =
	| {
			ok: true;
			relativePath: string;
			content: string;
			mtime: number;
			bytes?: number;
	  }
	| {
			ok: false;
			error: string;
			code?: WorkspaceFsCode;
	  };

/** @deprecated Prefer GetWorkspaceFileResult. */
export type ReadFileResult = GetWorkspaceFileResult;

export type SaveWorkspaceFileResult =
	| {
			ok: true;
			relativePath?: string;
			mtime: number;
			bytes: number;
	  }
	| {
			ok: false;
			error: string;
			code?: WorkspaceFsCode;
			/** Disk mtime cursor after conflict (must replace the tab's savedMtimeMs). */
			mtime?: number;
	  };

export type DeleteWorkspaceFileResult =
	| {ok: true; relativePath: string}
	| {ok: false; error: string; code?: WorkspaceFsCode};

export type CreateWorkspaceDirResult =
	| {ok: true; relativePath: string}
	| {ok: false; error: string; code?: WorkspaceFsCode};

export type ReadMediaResult =
	| {
			ok: true;
			relativePath: string;
			mimeType: string;
			dataUrl: string;
	  }
	| {
			ok: false;
			error: string;
	  };

export type TeamRow = {
	id: string;
	name: string;
	kind: string;
	status: string;
	projectId: string;
	projectDisplayName?: string | null;
	workspaceId?: string | null;
	originGoalId?: string | null;
	verifierAgentId?: string | null;
	defaultWorkflowSpec?: string | null;
	description?: string | null;
	members?: Array<{name: string; teamRole: string; agentId: string}>;
	createdAt?: string | null;
};

/** Agents UI row — ListAgents / CreateAgent / UpdateAgent / GetAgent / CloneAgent / Archive*. */
export type AgentRow = {
	id: string;
	name: string;
	status: string;
	projectId: string;
	projectDisplayName?: string | null;
	teamId?: string | null;
	teamRole?: string | null;
	model?: string | null;
	taskBrief?: string | null;
	declarationJson?: string | null;
	latestRunId?: string | null;
	createdAt?: string | null;
};

export type AmbientRule = {
	id: string;
	scope: string;
	projectId?: string | null;
	text: string;
	enabled: boolean;
	createdAt?: string | null;
};

/** One settings namespace document (GetSettings / PatchSettings; settings-center-storage.md). */
export type SettingsDoc = {
	scope: string;
	scopeId: string;
	namespace: string;
	payload: unknown;
	schemaVersion: number;
	updatedAt?: string | null;
	/** Only on scope=effective reads: global | project | merged. */
	source?: string | null;
};

export type SettingsScope = 'global' | 'project' | 'effective';

/** Model row inside a provider's models_json (ListProviders DTO). */
export type ProviderModel = {
	modelId: string;
	displayName: string;
	aliases?: string[];
	supportsThinking?: boolean;
	supportedEfforts?: string[];
	defaultEffort?: string;
	maxTokens?: number;
	/** Sampling temperature; absent = omitted from outbound requests so the vendor default applies. */
	temperature?: number;
	/** Input context window in tokens; absent = compaction falls back to the agent's YAML budget. */
	contextWindow?: number;
	/** Wire lowercase (e.g. ["text","image"]); absent = text-only. */
	inputModalities?: string[];
	/** Media capability tags (e.g. ["image_generation"]); absent = none declared. */
	capabilities?: string[];
	/** Free zone membership (vendor `free`); locked rows keep this flag. */
	free?: boolean;
	/** User set `free` explicitly — refresh must not overwrite it. */
	freeLocked?: boolean;
	/** Explicit prompt_cache_key toggle; absent = default by provider (api.openai.com & openrouter.ai). */
	promptCacheKey?: boolean;
	/** OpenRouter provider routing: `'price' | 'throughput' | 'pin:<Vendor>'`; absent = default. */
	routing?: string;
	enabled: boolean;
	source: string;
};

/** Settings-center provider row — never includes ciphertext (List/Upsert/…Provider). */
export type ProviderRow = {
	id: string;
	kind: string;
	vendor: string;
	name: string;
	baseUrl?: string | null;
	status?: string | null;
	statusDetail?: string | null;
	last4?: string | null;
	/** Credential kind from meta_json (`none` / `api_key` / `oauth`); desktop never parses meta. */
	authType?: 'none' | 'api_key' | 'oauth' | string;
	/** Secret stored (or oauth token present). */
	hasSecret?: boolean;
	/** Vendor free-zone default from meta_json; seeds the add-model form only. */
	free?: boolean;
	modelCount: number;
	enabledModelCount: number;
	enabled: boolean;
	/** Compaction fallback budget when a model row has no contextWindow. */
	defaultContextWindow?: number;
	meta?: unknown;
	models?: ProviderModel[];
	updatedAt?: string | null;
};

/** StartProviderLogin payload — the user approves `userCode` at `verifyUrl`. */
export type ProviderLoginPrompt = {
	deviceCode: string;
	userCode: string;
	verifyUrl: string;
	intervalSeconds: number;
	expiresAt: string;
};

/** OpenRouter (etc.) search candidate (SearchProviderModels). */
export type SearchModelRow = {
	modelId: string;
	displayName: string;
	contextLength?: number | null;
	vendorHint?: string | null;
};

/** UpsertProvider host args (presetKey seeds catalog; seedModels for custom). */
export type UpsertProviderInput = {
	name: string;
	id?: string;
	presetKey?: string;
	baseUrl?: string;
	kind?: string;
	metaJson?: string;
	credential?: string;
	seedModelsJson?: string;
};

/** PatchProviderModels op — enable / rename / add / setFree / remove. */
export type ProviderModelPatch = {
	op: 'enable' | 'rename' | 'add' | 'setFree' | 'remove' | string;
	modelId: string;
	enabled?: boolean;
	displayName?: string;
	aliases?: string[];
	supportsThinking?: boolean;
	supportedEfforts?: string[];
	defaultEffort?: string;
	inputModalities?: string[];
	/** Present = replace the model's capability tags (empty list clears them). */
	capabilities?: string[];
	/** setFree: move the row in/out of the free zone (locks it against refresh). */
	free?: boolean;
	/** add / enable: context window in tokens; `0` clears it. */
	contextWindow?: number;
	/** add / enable: sampling temperature; `null` clears it so the vendor default applies. */
	temperature?: number | null;
	/** add / enable: whether to send `prompt_cache_key` in outbound requests. */
	promptCacheKey?: boolean;
};

/** Settings-center installed skill row (List/Create/SetSkillEnabled). */
export type SkillRow = {
	name: string;
	description: string;
	scope: string;
	source: string;
	marketId?: string | null;
	enabled: boolean;
	location?: string | null;
	dirName?: string | null;
};

/** Settings-center configurable tool (ListConfigurableTools / PutConfigurableTool). */
export type ModelToolCandidate = {
	key: string;
	display: string;
	platform: string;
	tokenPresent: boolean;
};

export type ConfigurableToolField = {
	key: string;
	type: 'secret' | 'text' | 'number' | 'toggle' | 'choice' | 'model-ref';
	required: boolean;
	options?: string[];
	capability?: string;
	/** Present on a receive-form model-ref: the input modality the candidates were filtered by. */
	modality?: string;
	candidates?: ModelToolCandidate[];
};

export type ConfigurableToolSecret = {
	present: boolean;
	last4?: string | null;
};

export type ConfigurableTool = {
	name: string;
	titleKey: string;
	summaryKey: string;
	status: string;
	/** Engine form. Absent on an older engine: render each field as before. `model` is the legacy name of `output`. */
	form?: 'model' | 'output' | 'receive' | 'fields';
	capability?: string;
	/** Present when form is receive: the input modality candidates were filtered by. */
	modality?: string;
	/** Engine-declared group (general/image/video/speech/other); absent = client heuristic. */
	group?: string;
	/** builtin or external. Absent on an older engine. */
	origin?: 'builtin' | 'external';
	/** Owning extension id. Null for engine-core tools. */
	extension?: string | null;
	/** Display text when the tool has no i18n key. */
	title?: string;
	summary?: string;
	/** Effective session scope computed by the engine; absent = stored values decide. */
	sessionScope?: string;
	fields: ConfigurableToolField[];
	values: Record<string, unknown>;
	secrets: Record<string, ConfigurableToolSecret>;
};

export type PutConfigurableToolInput = {
	name: string;
	enabled: boolean;
	values?: Record<string, unknown>;
	secrets?: Record<string, string>;
	clearSecrets?: string[];
};

/** Skills.sh market search row (SearchSkillMarket). */
export type MarketSkillRow = {
	id: string;
	skillId: string;
	name: string;
	source: string;
	installs: number;
	isInstalled: boolean;
	description?: string;
	author?: string;
};

/** CreateSkill host args. */
export type CreateSkillInput = {
	name: string;
	scope: string;
	template?: string;
};

export type EngineWireRow = {
	id: string;
	kind: 'builtin' | 'extension';
	adapter: 'ready' | 'disabled' | 'failed';
	program: 'builtin' | 'installed' | 'missing' | 'installing';
	process: 'none' | 'stopped' | 'running';
	processDetail?: string;
	isDefault: boolean;
	inRegistry: boolean;
	actions: string[];
	installLog?: Array<{stream: 'stdout' | 'stderr'; text: string; seq: number}>;
};

export type EngineCallError = {
	code: string;
	message?: string;
	[key: string]: unknown;
};

export type EngineCallResult =
	| {ok: true; method: string; value: unknown}
	| {ok: false; error: EngineCallError};

export type ClusterStatusWire = {
	phase: 'idle' | 'joining' | 'joined' | 'leaving' | 'failed';
	peerAddress?: string;
	advertisedAddress?: string;
	error?: string;
	updatedAt?: number;
};

export type ClusterRosterMember = {
	id: string;
	displayName?: string;
	presence?: string;
	main?: boolean;
};

export type ClusterRosterWire = {
	members: ClusterRosterMember[];
};

export type McpServerRowWire = {
	name: string;
	transport?: string;
	command?: string;
	args?: string[] | string;
	env?: Record<string, string> | string[];
	url?: string;
	enabled?: boolean;
	restartRequired?: boolean;
	state?: string | null;
	pid?: number | null;
	restarts?: number | null;
	lastError?: string | null;
	stderrTail?: string | null;
	connectionStatus?: string | null;
	discoveredToolCount?: number | null;
};

/** A tool whose `_meta.ui` names a `ui://` page the desktop can mount. */
export type McpAppRowWire = {
	server: string;
	tool: string;
	remoteTool: string;
	resourceUri: string;
	visibility: string[];
	csp?: Record<string, unknown>;
};

export type McpControlResultWire = {
	ok: boolean;
	name: string;
	op: string;
	state: string;
	pid?: number | null;
	restarts?: number | null;
	restartRequired?: boolean;
	lastError?: string | null;
	message?: string;
};


export type DshSelection = {
	provider: string;
	model: string;
	reasoningEffort?: string;
};

export type DshModelGroup = {
	id: string;
	name: string;
	models: Array<{
		id: string;
		name: string;
		description?: string;
		reasoning?: {efforts: Array<{id: string; name: string; description?: string}>; defaultEffort?: string};
	}>;
};

export type DshModelFailure = {id: string; name: string; message: string};

export type DshModelsValue = {
	current: DshSelection;
	routable: boolean;
	groups: DshModelGroup[];
	failures: DshModelFailure[];
};

export type DshModelsResult = {ok: true; value: DshModelsValue} | {ok: false; error: EngineCallError};

export type DshSettingsPathOp =
	| {op: 'set'; path: string[]; value: unknown}
	| {op: 'unset'; path: string[]};

/** Settings-page facade ops. Method names live only in `bridge/dsh/settings.ts`. */
export type DshSettingsOp =
	| {op: 'describe'}
	| {op: 'update'; ns: string; patch: Record<string, unknown>; expectedRevision?: number}
	| {op: 'mutate'; ns: string; ops: DshSettingsPathOp[]; expectedRevision?: number}
	| {op: 'replace'; ns: string; section: Record<string, unknown>; expectedRevision?: number}
	| {op: 'openDocument'}
	| {op: 'credentialsDescribe'; refs: string[]}
	| {op: 'credentialsSet'; ref: string; value: string}
	| {op: 'credentialsUnset'; ref: string}
	| {op: 'llmModels'}
	| {op: 'llmProviders'}
	| {op: 'llmDiscoverModels'; input: Record<string, unknown>}
	| {op: 'agentPresetList'}
	| {op: 'agentPresetSelect'; sessionId: string; agentPreset: string}
	| {op: 'agentPresetRead'; agentPreset: string}
	| {op: 'agentPresetCopy'; from: string; agentPreset: string; name?: string}
	| {op: 'agentPresetOpenDocument'; agentPreset: string}
	| {op: 'agentPresetRemove'; agentPreset: string}
	| {op: 'sessionList'}
	| {op: 'pluginInventoryList'};

