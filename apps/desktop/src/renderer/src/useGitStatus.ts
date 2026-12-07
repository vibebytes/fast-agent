import {useCallback, useEffect, useRef, useState} from 'react';
import type {GitStatus} from '@fast-ide/session-view';

/**
 * Git status chrome (perf doc P2-14, extracted from App): 12s poll + window
 * focus + code-change fingerprint trigger. Main process holds the TTL /
 * in-flight merge (P0-5); this hook only owns the renderer trigger policy.
 */
export function useGitStatus(
	projectPath: string | null,
	codeChangesRefreshKey: string
): {gitStatus: GitStatus | null; refreshGitForce: () => void} {
	const [gitStatus, setGitStatus] = useState<GitStatus | null>(null);
	// Every reply is a fresh object off IPC; keeping the old one when the payload
	// is byte-identical stops the whole workbench re-rendering thousands of rows
	// on each poll (a warm poll of a 1k-file repo tree used to paint for ~100ms).
	const lastReply = useRef<{projectPath: string | null; body: string} | null>(null);

	const refreshGit = useCallback(
		async (opts?: {force?: boolean}) => {
			if (!projectPath) {
				lastReply.current = null;
				setGitStatus(null);
				return;
			}
			if (typeof window.fastIde.gitStatus !== 'function') return;
			// Fire-and-forget vs tree: never await from FilesPane mount path.
			const next = await window.fastIde.gitStatus(opts?.force);
			const body = JSON.stringify(next ?? null);
			const last = lastReply.current;
			// A forced refresh is a user gesture: it must reach React even when the bytes match, or
			// the button looks dead on a clean tree.
			if (last?.projectPath === projectPath && last.body === body && !opts?.force) return;
			lastReply.current = {projectPath, body};
			setGitStatus(next);
		},
		[projectPath]
	);

	useEffect(() => {
		if (!projectPath) {
			setGitStatus(null);
			return;
		}
		// Defer so root listDir paints before the first git probe (non-git dirs
		// used to re-probe on every project.status tick and feel like retries).
		const boot = window.setTimeout(() => void refreshGit(), 0);
		const timer = window.setInterval(() => void refreshGit(), 12_000);
		const onFocus = () => void refreshGit();
		// A hidden/occluded window has its 12s timer throttled to about a minute by Chromium, so
		// coming back must probe at once instead of showing whatever the tree looked like before.
		const onVisibility = () => {
			if (document.visibilityState === 'visible') void refreshGit();
		};
		window.addEventListener('focus', onFocus);
		window.addEventListener('pageshow', onFocus);
		document.addEventListener('visibilitychange', onVisibility);
		return () => {
			window.clearTimeout(boot);
			window.clearInterval(timer);
			window.removeEventListener('focus', onFocus);
			window.removeEventListener('pageshow', onFocus);
			document.removeEventListener('visibilitychange', onVisibility);
		};
	}, [refreshGit, projectPath]);

	// Agent code changes are a practical stand-in for "files were written".
	// Keyed by content fingerprint, not array identity (P0-5).
	useEffect(() => {
		if (!codeChangesRefreshKey) return;
		void refreshGit();
	}, [codeChangesRefreshKey, refreshGit]);

	const refreshGitForce = useCallback(() => void refreshGit({force: true}), [refreshGit]);

	return {gitStatus, refreshGitForce};
}
