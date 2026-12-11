import type { CityTreasuryMsg } from '@vltk/shared';
import { Store } from './store';

/** Ngân khố & thông tin thuế thành thị / thôn trấn mới nhất nhận từ Quan Thuế (S2C.cityTax). */
export const cityTaxState = new Store<CityTreasuryMsg | null>(null);
