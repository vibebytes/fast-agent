import {createOpenHandoff} from '../openHandoff';
import type {ProcLogTabRef} from '../railTabs';

export type ProcLogOpenRequest = ProcLogTabRef;

const handoff = createOpenHandoff<ProcLogOpenRequest>(req => req.logPath);

export function requestOpenProcLog(request: ProcLogOpenRequest): void {
	if (!request.logPath.trim()) return;
	handoff.request(request);
}

export const onProcLogOpenRequest = handoff.onRequest;
export const onProcLogOpen = handoff.onOpen;
