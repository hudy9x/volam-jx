import type { ActivityStateMsg } from '@vltk/shared';
import { Store } from './store';

export const activityState = new Store<ActivityStateMsg | null>(null);
