/** Resolve platform + model key from a catalog entry (Composer sticky model_settings).
 *
 * The platform must be the Settings provider row slug (`providerId`), never a slash
 * segment of the display label: vendor model ids carry their own namespace
 * (`cursor/gpt-6.3-astra@1m`), so guessing from `display` yields `cursor` for a
 * provider actually registered as `http-127-0-0-1-3425` and the engine forwards
 * the doubled key to the dynamic platform (OpenRouter) instead of the local host.
 */
export function platformModel(entry: {
	id: string;
	display: string;
	providerId?: string;
}): {platform: string; model: string} {
	const idParts = entry.id.split('/');
	const displaySlash = entry.display.indexOf('/');
	const providerId = entry.providerId?.trim();
	const platform =
		providerId ||
		(idParts.length > 1
			? idParts[0]!
			: displaySlash > 0
				? entry.display.slice(0, displaySlash)
				: (idParts[0] ?? 'openrouter'));
	const catalogModel =
		idParts.length > 1
			? idParts.slice(1).join('/')
			: displaySlash > 0
				? entry.display.slice(displaySlash + 1)
				: entry.id;
	return {platform, model: catalogModel || entry.id};
}
