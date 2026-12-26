import {createOpenHandoff} from '../openHandoff';
import type {SurfaceOpen} from './surfaceEvents';

const handoff = createOpenHandoff<SurfaceOpen>(open => `${open.extId}\u0000${open.surfaceId}`);

export const requestOpenSurface = handoff.request;
export const onSurfaceOpenRequest = handoff.onRequest;
export const onSurfaceOpen = handoff.onOpen;
