import type { DevEditCharStateMsg } from '@vltk/shared';
import { Store } from './store';

/** Latest S2C.devEditChar response (editable stats, skills & equipment of another player / bot). */
export const devEditState = new Store<DevEditCharStateMsg | null>(null);
