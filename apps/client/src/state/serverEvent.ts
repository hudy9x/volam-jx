import type { ServerEventStateMsg } from '@vltk/shared';
import { Store } from './store';

/** Trạng thái & cấu hình Sự kiện Server mới nhất (S2C.serverEvent). */
export const serverEventState = new Store<ServerEventStateMsg | null>(null);
