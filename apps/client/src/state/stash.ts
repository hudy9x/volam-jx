import { STASH_SIZE, type StashMsg } from '@vltk/shared';
import { Store } from './store';

/** Account-shared stash (3 pages = STASH_SIZE), synced from server via S2C.stash. */
export const stash = new Store<StashMsg>({ stash: Array(STASH_SIZE).fill(null), money: 0, knb: 0 });
/** Quick-transfer mode toggled by the "Cất" button in Rương chứa đồ. */
export const stashQuickMode = new Store<boolean>(false);
/** Currently active tab page in StashWindow (0..STASH_PAGES-1). */
export const stashActivePage = new Store<number>(0);
/** Currently active tab page in InventoryWindow (0..BAG_PAGES-1). */
export const bagActivePage = new Store<number>(0);

