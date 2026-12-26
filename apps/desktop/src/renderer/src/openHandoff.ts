/**
 * Conversation → workbench hand-off for explicit "open this" clicks. While the right rail
 * is collapsed, the tab owner is unmounted; requests buffer in a bounded backlog and drain
 * when the workbench mounts.
 */
export function createOpenHandoff<T>(dedupeKey: (request: T) => string) {
	type Handler = (request: T) => void;
	const railListeners = new Set<Handler>();
	const tabListeners = new Set<Handler>();
	let backlog: T[] = [];

	return {
		request(item: T): void {
			for (const fn of railListeners) fn(item);
			if (tabListeners.size > 0) {
				for (const fn of tabListeners) fn(item);
				return;
			}
			const key = dedupeKey(item);
			backlog = [...backlog.filter(prev => dedupeKey(prev) !== key), item].slice(-8);
		},
		/** Rail expansion only; consumes nothing so the tab owner still sees the request on mount. */
		onRequest(fn: Handler): () => void {
			railListeners.add(fn);
			return () => railListeners.delete(fn);
		},
		onOpen(fn: Handler): () => void {
			tabListeners.add(fn);
			const drained = backlog;
			backlog = [];
			for (const item of drained) fn(item);
			return () => tabListeners.delete(fn);
		}
	};
}
