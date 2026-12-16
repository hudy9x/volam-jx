import type { TrembleResultMsg } from '@vltk/shared';
import { Store } from './store';

/** Kết quả khảm nạm Thủy Tinh mới nhất từ server. */
export const trembleResult = new Store<TrembleResultMsg | null>(null);
