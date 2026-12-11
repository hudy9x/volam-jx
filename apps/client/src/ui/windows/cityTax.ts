import { moneyText, type CityTreasuryMsg } from '@vltk/shared';
import { cityTaxState } from '../../state/cityTax';
import { dialogs } from '../kit/dialog';
import { $, mount } from '../kit/dom';

const ID = 'city-tax-win';

const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Ngân khố & Thuế thành">
  <div id="city-tax-body" style="padding:10px 12px;min-width:300px;max-width:440px;display:flex;flex-direction:column;gap:8px;font-size:13px;"></div>
</section>`;

function esc(s: string): string {
  return s.replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] ?? ch));
}

/** Cửa sổ tra cứu ngân khố thuế thành thị, thuế thôn trấn và Thái Thú đương nhiệm qua NPC Quan Thuế. */
export class CityTaxWindow {
  constructor(parent: HTMLElement) {
    mount(parent, HTML);
    dialogs.register(ID);
    cityTaxState.watch(msg => {
      if (dialogs.isOpen(ID)) this.render(msg);
    }, false);
  }

  open(): void {
    this.render(cityTaxState.get());
    dialogs.open(ID);
  }

  private render(msg: CityTreasuryMsg | null): void {
    const body = $('city-tax-body');
    if (!msg) {
      body.innerHTML = '<div class="muted">Đang tra cứu sổ sách thuế thành thị…</div>';
      return;
    }
    const cityPct = Math.round(msg.cityTaxRate * 100);
    const villagePct = Math.round(msg.villageTaxRate * 100);
    const govText = msg.governorName
      ? `<b>${esc(msg.governorName)}</b>${msg.governorGuild ? ` <span class="muted">(${esc(msg.governorGuild)})</span>` : ''}`
      : '<span class="muted">Chưa có (Chờ Công Thành Chiến)</span>';
    const curLoc = msg.isVillage
      ? `${esc(msg.mapName)} <span class="muted">(Thôn trực thuộc ${esc(msg.cityName)} · thuế ${villagePct}%)</span>`
      : `${esc(msg.cityName)} <span class="muted">(Thành thị · thuế ${cityPct}%)</span>`;

    const rows = msg.villages.length
      ? msg.villages.map(v => `
          <div style="display:flex;justify-content:space-between;gap:8px;padding:3px 0;border-bottom:1px dashed rgba(255,255,255,0.08);">
            <span>${esc(v.name)} <span class="muted">(${v.txCount} lượt)</span></span>
            <span>${moneyText(v.taxMoney)} lượng${v.taxKnb > 0 ? ` · ${v.taxKnb.toLocaleString('vi-VN')} KNB` : ''}</span>
          </div>`).join('')
      : '<div class="muted">Không có thôn trấn trực thuộc.</div>';

    body.innerHTML = `
      <div><b>Thành chủ quản:</b> ${esc(msg.cityName)}</div>
      <div><b>Vị trí hiện tại:</b> ${curLoc}</div>
      <div><b>Thái Thú (Chủ thành):</b> ${govText}</div>
      <div style="padding:8px;border:1px solid rgba(255,255,255,0.14);border-radius:6px;background:rgba(0,0,0,0.2);">
        <div><b>Ngân khố thuế tích lũy:</b></div>
        <div style="margin-top:4px;font-size:14px;">
          <b>${moneyText(msg.taxMoney)} lượng</b>
          ${msg.taxKnb > 0 ? ` · <b>${msg.taxKnb.toLocaleString('vi-VN')} KNB</b>` : ''}
          <span class="muted">(${msg.txCount} giao dịch)</span>
        </div>
        <div class="muted" style="margin-top:4px;font-size:12px;">
          Biểu thuế hiện hành: Thành thị <b>${cityPct}%</b> · Thôn trấn trực thuộc <b>${villagePct}%</b>
        </div>
      </div>
      <div>
        <div style="margin-bottom:4px;"><b>Thuế từ các thôn trấn trực thuộc:</b></div>
        ${rows}
      </div>
    `;
  }
}
