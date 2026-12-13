import {useState} from 'react';
import {useTranslation} from 'react-i18next';
import {BrainCircuit, Check, Image as ImageIcon, Route, Sparkles, Zap} from 'lucide-react';
import {OUTPUT_CAPABILITIES, orderedCapabilities, parseContextWindow, parseTemperature, routingPrefill, routingSubmitValue, type RoutingMode} from './modelPatch';
import {Input} from '@fast-ide/ui/components/input';
import {Switch} from '@fast-ide/ui/components/switch';
import {cn} from '@fast-ide/ui/lib/utils';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle
} from '@fast-ide/ui/components/dialog';
import {SettingsButton} from './SettingsPrimitives';
import type {SeedModel} from './useProviders';

export function AddModelDialog({
	open,
	providerName,
	model,
	defaultFree,
	defaultPromptCacheKey,
	openRouter,
	onOpenChange,
	onSubmit
}: {
	open: boolean;
	providerName?: string;
	model?: SeedModel;
	defaultFree?: boolean;
	defaultPromptCacheKey?: boolean;
	openRouter?: boolean;
	onOpenChange: (open: boolean) => void;
	onSubmit: (input: {
		modelId: string;
		displayName: string;
		supportsThinking: boolean;
		supportedEfforts: string[];
		supportsImage: boolean;
		defaultEffort?: string;
		capabilities: string[];
		free: boolean;
		contextWindow?: number;
		temperature?: number;
		promptCacheKey: boolean;
		routing?: string | null;
	}) => Promise<boolean>;
}) {
	const {t} = useTranslation();
	const editing = model !== undefined;
	const [modelId, setModelId] = useState(model?.modelId ?? '');
	const [displayName, setDisplayName] = useState(model?.displayName ?? '');
	const [supportsThinking, setSupportsThinking] = useState(model?.supportsThinking ?? false);
	const [supportsImage, setSupportsImage] = useState(model?.inputModalities?.includes('image') ?? false);
	const [free, setFree] = useState(model?.free ?? defaultFree ?? false);
	const [promptCacheKey, setPromptCacheKey] = useState(model?.promptCacheKey ?? defaultPromptCacheKey ?? false);
	const [capabilities, setCapabilities] = useState<string[]>(model?.capabilities ?? []);
	const [supportedEfforts, setSupportedEfforts] = useState<string[]>(
		model ? [...(model.supportedEfforts ?? [])] : ['low', 'medium', 'high', 'max']
	);
	const [defaultEffort, setDefaultEffort] = useState(
		model?.defaultEffort ?? model?.supportedEfforts?.[0] ?? 'medium'
	);
	const [userToggledThinking, setUserToggledThinking] = useState(false);
	const [saving, setSaving] = useState(false);
	const [contextWindowText, setContextWindowText] = useState(
		model?.contextWindow ? String(model.contextWindow) : ''
	);
	const contextWindow = parseContextWindow(contextWindowText);
	const [temperatureText, setTemperatureText] = useState(
		typeof model?.temperature === 'number' ? String(model.temperature) : ''
	);
	const temperature = parseTemperature(temperatureText);
	const initialRouting = model?.routing;
	const prefill = routingPrefill(initialRouting);
	const [routingMode, setRoutingMode] = useState<RoutingMode>(prefill.mode);
	const [pinVendor, setPinVendor] = useState(prefill.vendor);
	const routingValue = routingSubmitValue(routingMode, pinVendor, initialRouting);
	const pinInvalid = routingMode === 'pin' && pinVendor.trim() === '';

	const onModelIdChange = (val: string) => {
		setModelId(val);
		if (!userToggledThinking) {
			const q = val.toLowerCase();
			const isThinkingHeuristic =
				q.includes('reasoner') ||
				q.includes('r1') ||
				q.includes('thinking') ||
				q.includes('thought') ||
				q.includes('o1') ||
				q.includes('o3') ||
				q.includes('o4') ||
				q.includes('claude-3-7') ||
				q.includes('sonnet-3.7') ||
				q.includes('glm-5') ||
				q.includes('qwq');
			if (isThinkingHeuristic) {
				setSupportsThinking(true);
			}
		}
	};

	const toggleEffort = (effort: string) => {
		setSupportedEfforts(prev => {
			const next = prev.includes(effort)
				? prev.filter(e => e !== effort)
				: [...prev, effort];
			if (next.length > 0 && !next.includes(defaultEffort)) {
				setDefaultEffort(next[0] ?? 'medium');
			}
			return next;
		});
	};

	const allEfforts = ['low', 'medium', 'high', 'max'];

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent
				className="flex max-h-[calc(100dvh-2rem)] min-w-0 flex-col overflow-hidden sm:max-w-md"
				showCloseButton
			>
				<DialogHeader className="shrink-0">
					<DialogTitle>
						{t(editing ? 'settings.models.editModel' : 'settings.models.addModel')}
						{providerName ? ` · ${providerName}` : ''}
					</DialogTitle>
					<DialogDescription>
						{editing
							? t('settings.models.editModelDescription')
							: providerName
								? t('settings.models.addModelDescriptionNamed', {provider: providerName})
								: t('settings.models.addModelDescription')}
					</DialogDescription>
				</DialogHeader>

				<div className="min-h-0 min-w-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden py-1 pr-1">
					<label className="block space-y-1.5">
						<span className="text-xs font-medium text-foreground">{t('settings.models.modelId')}</span>
						<Input
							value={modelId}
							onChange={e => onModelIdChange(e.target.value)}
							placeholder="e.g. glm-5.3, deepseek-reasoner, claude-3-7-sonnet..."
							className={cn('min-w-0 text-xs font-mono', editing && 'bg-muted/40 text-muted-foreground')}
							readOnly={editing}
							autoFocus={!editing}
						/>
					</label>

					<label className="block space-y-1.5">
						<span className="text-xs font-medium text-foreground">{t('settings.models.displayName')}</span>
						<Input
							value={displayName}
							onChange={e => setDisplayName(e.target.value)}
							placeholder={modelId.trim() || t('settings.models.displayNamePlaceholder')}
							className="text-xs"
						/>
					</label>

					<label className="block space-y-1.5">
						<span className="text-xs font-medium text-foreground">{t('settings.models.contextWindow')}</span>
						<Input
							value={contextWindowText}
							onChange={e => setContextWindowText(e.target.value)}
							placeholder={t('settings.models.contextWindowPlaceholder')}
							aria-invalid={contextWindow === null}
							className="text-xs font-mono"
						/>
						<span
							className={cn(
								'block text-[10.5px]',
								contextWindow === null ? 'text-destructive' : 'text-muted-foreground'
							)}
						>
							{contextWindow === null
								? t('settings.models.contextWindowInvalid')
								: t('settings.models.contextWindowDesc')}
						</span>
					</label>

					<label className="block space-y-1.5">
						<span className="text-xs font-medium text-foreground">{t('settings.models.temperature')}</span>
						<Input
							value={temperatureText}
							onChange={e => setTemperatureText(e.target.value)}
							placeholder={t('settings.models.temperaturePlaceholder')}
							aria-invalid={temperature === null}
							className="text-xs font-mono"
						/>
						<span
							className={cn(
								'block text-[10.5px]',
								temperature === null ? 'text-destructive' : 'text-muted-foreground'
							)}
						>
							{temperature === null
								? t('settings.models.temperatureInvalid')
								: t('settings.models.temperatureDesc')}
						</span>
					</label>

					<div className="rounded-xl border border-border/70 bg-muted/25 dark:bg-muted/15 p-3.5 space-y-3">
						<div className="flex items-center justify-between gap-3">
							<div className="flex items-center gap-2.5 min-w-0">
								<div className="size-7 rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0 border border-blue-500/20">
									<BrainCircuit className="size-4 stroke-[2.2]" />
								</div>
								<div className="min-w-0">
									<div className="text-xs font-semibold text-foreground">
										{t('settings.models.supportsThinking')}
									</div>
									<div className="text-[10.5px] text-muted-foreground truncate">
										{t('settings.models.supportsThinkingDesc')}
									</div>
								</div>
							</div>
							<Switch
								size="sm"
								checked={supportsThinking}
								onCheckedChange={checked => {
									setUserToggledThinking(true);
									setSupportsThinking(checked);
								}}
							/>
						</div>

						{supportsThinking && (
							<div className="space-y-2.5 pt-2 border-t border-border/50 animate-in fade-in-50 duration-150">
								<div className="space-y-1.5">
									<span className="text-[11px] font-medium text-muted-foreground">
										{t('settings.models.supportedEfforts')}
									</span>
									<div className="flex flex-wrap gap-1.5">
										{allEfforts.map(e => {
											const checked = supportedEfforts.includes(e);
											const effortNames: Record<string, string> = {
												low: t('settings.models.effortLow'),
												medium: t('settings.models.effortMedium'),
												high: t('settings.models.effortHigh'),
												max: t('settings.models.effortMax')
											};
											return (
												<button
													key={e}
													type="button"
													onClick={() => toggleEffort(e)}
													className={cn(
														'h-6 px-2.5 rounded-lg text-[11px] font-medium transition-all cursor-pointer border flex items-center gap-1',
														checked
															? 'bg-primary/15 text-primary border-primary/30 font-semibold shadow-2xs'
															: 'bg-background/80 text-muted-foreground border-border/60 hover:text-foreground hover:bg-muted/60'
													)}
												>
													{checked && <Check className="size-3 stroke-[2.5]" />}
													<span>{effortNames[e] ?? e}</span>
												</button>
											);
										})}
									</div>
								</div>

								{supportedEfforts.length > 0 && (
									<div className="flex items-center justify-between gap-2 pt-1">
										<span className="text-[11px] font-medium text-muted-foreground">
											{t('settings.models.defaultEffort')}
										</span>
										<div className="inline-flex h-6 items-center rounded-lg border border-border/60 bg-background/80 p-0.5 shadow-2xs shrink-0">
											{supportedEfforts.map(e => (
												<button
													key={e}
													type="button"
													onClick={() => setDefaultEffort(e)}
													className={cn(
														'h-full rounded-[5px] px-2 text-[10.5px] font-medium transition-all cursor-pointer',
														defaultEffort === e
															? 'bg-primary text-primary-foreground font-semibold shadow-2xs'
															: 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
													)}
												>
													{e}
												</button>
											))}
										</div>
									</div>
								)}
							</div>
						)}
					</div>

					<div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/25 dark:bg-muted/15 p-3.5">
						<div className="flex items-center gap-2.5 min-w-0">
							<div className="size-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-500/20">
								<ImageIcon className="size-4 stroke-[2.2]" />
							</div>
							<div className="min-w-0">
								<div className="text-xs font-semibold text-foreground">
									{t('settings.models.supportsImage')}
								</div>
								<div className="text-[10.5px] text-muted-foreground truncate">
									{t('settings.models.supportsImageDesc')}
								</div>
							</div>
						</div>
						<Switch size="sm" checked={supportsImage} onCheckedChange={setSupportsImage} />
					</div>

					<div className="flex items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/25 dark:bg-muted/15 p-3.5">
						<div className="flex items-center gap-2.5 min-w-0">
							<div className="size-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 border border-amber-500/20">
								<Sparkles className="size-4 stroke-[2.2]" />
							</div>
							<div className="min-w-0">
								<div className="text-xs font-semibold text-foreground">
									{t('settings.models.freeSwitch')}
								</div>
								<div className="text-[10.5px] text-muted-foreground truncate">
									{t('settings.models.freeSwitchDesc')}
								</div>
							</div>
						</div>
						<Switch size="sm" checked={free} onCheckedChange={setFree} />
					</div>

					<div className="rounded-xl border border-border/70 bg-muted/25 dark:bg-muted/15 p-3.5 space-y-2">
						<div className="flex items-center justify-between gap-3">
							<div className="flex items-center gap-2.5 min-w-0">
								<div className="size-7 rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400 flex items-center justify-center shrink-0 border border-violet-500/20">
									<Zap className="size-4 stroke-[2.2]" />
								</div>
								<div className="min-w-0">
									<div className="text-xs font-semibold text-foreground">
										{t('settings.models.promptCacheKey')}
									</div>
									<div className="text-[10.5px] text-muted-foreground truncate">
										{t('settings.models.promptCacheKeyDesc')}
									</div>
								</div>
							</div>
							<Switch size="sm" checked={promptCacheKey} onCheckedChange={setPromptCacheKey} />
						</div>
						{promptCacheKey ? (
							<p className="text-[10.5px] text-amber-600 dark:text-amber-400">
								{t('settings.models.promptCacheKeyWarn')}
							</p>
						) : null}
					</div>

					{openRouter && (
						<div className="rounded-xl border border-border/70 bg-muted/25 dark:bg-muted/15 p-3.5 space-y-2.5">
							<div className="flex items-center gap-2.5 min-w-0">
								<div className="size-7 rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0 border border-sky-500/20">
									<Route className="size-4 stroke-[2.2]" />
								</div>
								<div className="min-w-0">
									<div className="text-xs font-semibold text-foreground">
										{t('settings.models.routing')}
									</div>
									<div className="text-[10.5px] text-muted-foreground truncate">
										{t('settings.models.routingDesc')}
									</div>
								</div>
							</div>
							<div className="flex flex-wrap gap-1.5">
								{(['default', 'price', 'throughput', 'pin'] as const).map(mode => {
									const checked = routingMode === mode;
									const labels: Record<string, string> = {
										default: t('settings.models.routingDefault'),
										price: t('settings.models.routingPrice'),
										throughput: t('settings.models.routingThroughput'),
										pin: t('settings.models.routingPin')
									};
									return (
										<button
											key={mode}
											type="button"
											onClick={() => setRoutingMode(mode)}
											className={cn(
												'h-6 px-2.5 rounded-lg text-[11px] font-medium transition-all cursor-pointer border flex items-center gap-1',
												checked
													? 'bg-primary/15 text-primary border-primary/30 font-semibold shadow-2xs'
													: 'bg-background/80 text-muted-foreground border-border/60 hover:text-foreground hover:bg-muted/60'
											)}
										>
											{checked && <Check className="size-3 stroke-[2.5]" />}
											<span>{labels[mode]}</span>
										</button>
									);
								})}
							</div>
							{routingMode === 'pin' && (
								<div className="space-y-1.5 pt-1 animate-in fade-in-50 duration-150">
									<Input
										value={pinVendor}
										onChange={e => setPinVendor(e.target.value)}
										placeholder={t('settings.models.routingPinPlaceholder')}
										aria-invalid={pinInvalid}
										className="text-xs font-mono"
									/>
									<span
										className={cn(
											'block text-[10.5px]',
											pinInvalid ? 'text-destructive' : 'text-amber-600 dark:text-amber-400'
										)}
									>
										{pinInvalid
											? t('settings.models.routingPinInvalid')
											: t('settings.models.routingPinWarn')}
									</span>
								</div>
							)}
						</div>
					)}

					<div className="rounded-xl border border-border/70 bg-muted/25 dark:bg-muted/15 p-3.5 space-y-2">
						<div className="text-xs font-semibold text-foreground">{t('settings.models.outputCapabilities')}</div>
						<div className="flex flex-wrap gap-1.5">
							{OUTPUT_CAPABILITIES.map(tag => {
								const checked = capabilities.includes(tag);
								return (
									<button
										key={tag}
										type="button"
										onClick={() =>
											setCapabilities(prev =>
												orderedCapabilities(prev.includes(tag) ? prev.filter(item => item !== tag) : [...prev, tag])
											)
										}
										className={cn(
											'h-6 px-2.5 rounded-lg text-[11px] font-medium transition-all cursor-pointer border',
											checked
												? 'bg-primary/15 text-primary border-primary/30 font-semibold'
												: 'bg-background/80 text-muted-foreground border-border/60 hover:text-foreground'
										)}
									>
										{t(`settings.models.cap.${tag}`)}
									</button>
								);
							})}
						</div>
					</div>
				</div>

				<DialogFooter className="shrink-0 gap-2 border-t border-border/50 pt-4">
					<SettingsButton variant="outline" onClick={() => onOpenChange(false)}>
						{t('shell.common.cancel')}
					</SettingsButton>
					<SettingsButton
						disabled={
							saving ||
							!modelId.trim() ||
							contextWindow === null ||
							temperature === null ||
							pinInvalid
						}
						onClick={() => {
							setSaving(true);
							void onSubmit({
								modelId: modelId.trim(),
								displayName: displayName.trim(),
								supportsThinking,
								supportedEfforts,
								supportsImage,
								defaultEffort: supportsThinking ? defaultEffort : undefined,
								capabilities,
								free,
								promptCacheKey,
								routing: openRouter ? routingValue : undefined,
								...(contextWindow ? {contextWindow} : {}),
								...(typeof temperature === 'number' ? {temperature} : {})
							}).finally(() => setSaving(false));
						}}
					>
						{saving ? t('shell.common.saving') : t('shell.common.save')}
					</SettingsButton>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
