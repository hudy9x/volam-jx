import { SATTHU_MAX_PER_DAY, VUOTAI_MAX_PER_DAY, approachDistance, castRange, describeFilter, getSkill, isMelee } from '@vltk/shared';
import { keyLabel } from '../../input/keymap';
import { settings } from '../../state/settings';
import { skillbar } from '../../state/skillbar';
import { dialogs } from '../kit/dialog';
import { $, mount } from '../kit/dom';
import { bindSettingInputs } from '../kit/settingInputs';
import { ItemFilterDialog } from './itemFilterDialog';
import './auto.css';

const ID = 'auto-dlg';
const TABS = [
  ['combat', 'Chiến đấu'],
  ['training', 'Bãi luyện'],
  ['quests', 'Nhiệm vụ'],
  ['loot', 'Nhặt đồ'],
  ['potions', 'Thuốc'],
] as const;

const HTML = `
<section id="${ID}" class="dlg hidden" data-title="Tự động đánh">
  <div class="tabs auto-tabs" role="tablist" aria-label="Cài đặt Auto">
    ${TABS.map(([id, title], i) => `<button type="button" class="tab${i === 0 ? ' on' : ''}" id="auto-tab-${id}" role="tab" aria-controls="auto-panel-${id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${title}</button>`).join('')}
  </div>
  <div class="auto-panels">
    <div id="auto-panel-combat" role="tabpanel" aria-labelledby="auto-tab-combat" tabindex="0">
      <div class="auto-h">Mục tiêu &amp; PK</div>
      <label class="check"><input type="checkbox" data-set="autoMonster" /> Tự động đánh quái</label>
      <label class="check"><input type="checkbox" data-set="autoPk" /> Tự động đánh người (ưu tiên cao hơn đánh quái)</label>
      <label class="check"><input type="checkbox" data-set="autoSkipBoss" /> Bỏ qua boss</label>
      <label class="row" id="auto-row-priority">Ưu tiên mục tiêu <select data-set="autoPriority"><option value="near">Gần nhất</option><option value="boss">Hoàng Kim → Boss Xanh → quái thường</option><option value="blue">Boss Xanh → Quái thường (bỏ Hoàng Kim)</option></select></label>

      <div class="auto-h">Kỹ năng &amp; Bùa</div>
      <label class="check"><input type="checkbox" data-set="autoRotate" /> Xoay chiêu: dùng lần lượt chiêu tấn công trên phím 1 – 9 (cả khi đánh boss)</label>
      <label class="check"><input type="checkbox" data-set="autoBuff" /> Tự dùng bùa lợi đã học và duy trì hào quang</label>
      <label class="check"><input type="checkbox" data-set="autoSkill120" /> Tự động sử dụng chiêu 120 (Mê Ảnh Tung, Ngự Tuyết Ẩn, Ma Âm Phệ Phách…)</label>
      <label class="check"><input type="checkbox" data-set="autoCurse" /> Tự dùng bùa hại trên phím 1 – 9 (lên người chơi, boss hoặc khi có từ 3 quái)</label>

      <div class="auto-h">Tiếp cận &amp; Điều khiển</div>
      <label class="check"><input type="checkbox" data-set="autoMount" /> Tự động lên ngựa khi di chuyển xa / đánh trên ngựa</label>
      <label class="slider">Chiêu tầm xa: đứng cách quái (% tầm chiêu) <input type="range" min="30" max="100" step="5" data-set="autoReachPct" /><span></span></label>
      <label class="check"><input type="checkbox" data-set="autoMeleeClose" /> Chiêu cận chiến: áp sát quái</label>
      <label class="slider">Độ trễ sau khi thao tác tay (ms) <input type="range" min="0" max="3000" step="50" data-set="autoManualPauseMs" /><span></span></label>
      <div class="muted" id="auto-reach"></div>
      <p class="muted">Ưu tiên mục tiêu trong bán kính 600 quanh nhân vật trước; khi đã xác nhận giao chiến, Auto giữ mục tiêu đến khi hạ xong ở cả 3 chế độ và nhặt đồ giữa các lượt đánh. Click di chuyển sẽ chờ đi tới đích (tối thiểu độ trễ đã cài) rồi tự đánh ngay.</p>
    </div>

    <div id="auto-panel-training" role="tabpanel" aria-labelledby="auto-tab-training" tabindex="0" hidden>
      <div class="auto-h">Phạm vi tìm quái</div>
      <label class="check"><input type="checkbox" data-set="autoSeek" /> Tự tìm quái khắp bản đồ khi quanh đây đã hết</label>
      <label class="check" id="auto-row-roam"><input type="checkbox" data-set="autoRoam" /> Tự động dò đường khi không có quái</label>
      <label class="check" id="auto-row-quiet"><input type="checkbox" data-set="autoFindQuietSpot" /> Tìm bãi vắng (né khi đông người ngoài tổ đội)</label>
      <label class="slider" id="auto-row-radius">Phạm vi quanh chỗ đứng (khi không tự tìm) <input type="range" min="200" max="1200" step="50" data-set="autoRadius" /><span></span></label>
      <label class="check" id="auto-row-return"><input type="checkbox" data-set="autoReturn" /> Hết quái thì quay về chỗ bắt đầu (khi không tự tìm quái)</label>

      <div class="auto-h">Tổ đội</div>
      <label class="check"><input type="checkbox" data-set="autoInviteTeam" /> Tự mời tổ đội</label>
      <label class="check"><input type="checkbox" data-set="autoFollowLeader" /> Luôn đi theo đội trưởng</label>
      <label class="slider" id="auto-row-follow-radius">Phạm vi quanh đội trưởng <input type="range" min="150" max="1200" step="50" data-set="autoFollowLeaderRadius" /><span></span></label>

      <div class="auto-h">Di chuyển &amp; Hồi sinh</div>
      <label class="check"><input type="checkbox" data-set="autoMap" /> Tự đổi bãi luyện công theo cấp</label>
      <label class="check"><input type="checkbox" data-set="autoReturnTraining" /> Tự quay lại bãi luyện công trước đó (đúng vị trí đã lưu)</label>
      <label class="check"><input type="checkbox" data-set="autoRevive" /> Trọng thương thì tự hồi sinh</label>
      <p class="muted">Tự tìm đường vòng vật cản; đích chưa giao chiến bị kẹt đường sẽ tạm bỏ qua 10 giây. Auto vẫn bật khi đổi bản đồ; trong thành sẽ mua thuốc, bán đồ thừa rồi trở lại điểm đã lưu nếu bật “Tự quay lại bãi”.</p>
    </div>

    <div id="auto-panel-quests" role="tabpanel" aria-labelledby="auto-tab-quests" tabindex="0" hidden>
      <div class="quest-box">
        <div class="auto-h">Vượt Ải (Thách Thức Thời Gian)</div>
        <label class="check"><input type="checkbox" data-set="autoVuotAi" /> Tự động báo danh &amp; vượt ải tại Nhiếp Thí Trần</label>
        <label class="slider" id="auto-row-vuotai-limit">Số lượt Vượt Ải tối đa mỗi ngày <input type="range" min="1" max="${VUOTAI_MAX_PER_DAY}" step="1" data-set="autoVuotAiLimit" /><span></span></label>
        <p class="muted">Yêu cầu cấp 80+, 30.000 lượng và 1 Sát Thủ Giản/lượt. Chỉ tự vào đúng khung giờ mở báo danh (kể cả môi trường dev). Tự về thành đứng cạnh Nhiếp Thí Trần, tiếp tế trước khi vào và không rời ải khi hết thuốc.</p>
      </div>

      <div class="quest-box">
        <div class="auto-h">Nhiệm vụ Long Ngũ (2x–6x)</div>
        <label class="check"><input type="checkbox" data-set="autoLongNgu" /> Tự động làm Nhiệm vụ Long Ngũ (Chính phái → Trung lập → Tà phái)</label>
        <p class="muted">Yêu cầu cấp 20+ và đã gia nhập môn phái. Tự gặp Long Ngũ nhận từng chặng (20/30/40/50/60), dịch chuyển tới Boss, đánh bại rồi quay về trả để nhận trọn bộ Kim Phong &amp; Thiên Hoàng.</p>
      </div>

      <div class="quest-box">
        <div class="auto-h">Săn Boss Sát Thủ</div>
        <label class="check"><input type="checkbox" data-set="autoSatThu" /> Tự động nhận &amp; săn Boss Sát Thủ tại Nhiếp Thí Trần</label>
        <label class="slider" id="auto-row-satthu-limit">Số lượt Sát Thủ tối đa mỗi ngày <input type="range" min="1" max="${SATTHU_MAX_PER_DAY}" step="1" data-set="autoSatThuLimit" /><span></span></label>
        <p class="muted">Yêu cầu cấp 80+. Tự về thành đứng cạnh Nhiếp Thí Trần nhận lệnh, dịch chuyển tới map và ưu tiên tiêu diệt đúng Boss mục tiêu (bỏ qua “Bỏ qua boss”) để nhận EXP + Sát Thủ Giản.</p>
      </div>

      <div class="quest-box">
        <div class="auto-h">Nhiệm vụ Dã Tẩu</div>
        <label class="check"><input type="checkbox" data-set="autoDaTau" /> Tự động làm Nhiệm vụ Dã Tẩu tại Bạch Bào Tẩu</label>
        <label class="row" id="auto-row-datau-reward">Phần thưởng ưu tiên <select data-set="autoDaTauReward"><option value="exp">Kinh nghiệm (EXP)</option><option value="money">Ngân lượng</option><option value="item">Mảnh Sơn Hà Xã Tắc</option><option value="random">Ngẫu nhiên</option></select></label>
        <label class="check" id="auto-row-datau-buy-smith"><input type="checkbox" data-set="autoDaTauBuySmith" /> Tự mua vật phẩm nhiệm vụ ở Thợ Rèn</label>
        <label class="check" id="auto-row-datau-buy-stall"><input type="checkbox" data-set="autoDaTauBuyStall" /> Tự tìm mua vật phẩm nhiệm vụ ở sạp hàng khác</label>
        <p class="muted">Tự về thành đứng gần Bạch Bào Tẩu nhận/trả nhiệm vụ, tiếp tế hoặc đi mua vật phẩm nhiệm vụ, rồi dịch chuyển tới bản đồ nhiệm vụ (tối đa 40 lượt/ngày).</p>
      </div>

      <div class="priority-box">
        <strong>Thứ tự ưu tiên khi bật nhiều nhiệm vụ:</strong><br />
        1. Đang ở trong phòng Vượt Ải → 2. Vượt Ải (đúng giờ báo danh) → 3. Săn Boss Sát Thủ → 4. Dã Tẩu → 5. Luyện công thường.
      </div>
    </div>

    <div id="auto-panel-loot" role="tabpanel" aria-labelledby="auto-tab-loot" tabindex="0" hidden>
      <div class="auto-h">Nhặt đồ</div>
      <label class="check"><input type="checkbox" data-set="autoPickup" /> Tự nhặt trang bị &amp; vật phẩm (của mình, tổ đội hoặc không chủ)</label>
      <label class="row" id="auto-row-loot-filter">Lọc trang bị nhặt <select data-set="autoLoot"><option value="all">Tất cả trang bị &amp; vật phẩm</option><option value="magic">Chỉ đồ xanh trở lên (và vật phẩm nhiệm vụ)</option><option value="money">Không nhặt trang bị</option></select></label>
      <label class="check"><input type="checkbox" data-set="autoMoney" /> Tự nhặt ngân lượng (độc lập, kể cả khi túi đầy)</label>
      <label class="check"><input type="checkbox" data-set="autoLootPriority" /> Ưu tiên nhặt đồ (phạm vi 1200, nhặt trước khi đánh quái / boss)</label>
      <label class="check"><input type="checkbox" data-set="autoSort" /> Tự động sắp xếp hành trang khi hết chỗ trống</label>

      <div class="auto-h">Tự bán đồ (mỗi 30 giây &amp; khi về thành)</div>
      <label class="check"><input type="checkbox" data-set="autoJunk" /> Tự bán đồ trắng không mặc được</label>
      <label class="check"><input type="checkbox" data-set="autoSellBlue" /> Tự bán đồ xanh trong túi</label>
      <label class="check"><input type="checkbox" data-set="autoSellAllBlue" /> Tự bán toàn bộ đồ xanh (bán mọi đồ xanh bất kể thuộc tính)</label>
      <label class="check" id="auto-row-keep-valuable"><input type="checkbox" data-set="autoKeepValuable" /> Giữ đồ xanh từ 3 sao trở lên (theo Giám định) để rao bán</label>
      <div class="row-inline" id="auto-row-item-filter">
        <label class="check"><input type="checkbox" data-set="autoUseItemFilter" /> Dùng bộ lọc trang bị nâng cao</label>
        <button type="button" class="btn" id="auto-open-item-filter">Cấu hình bộ lọc…</button>
      </div>
      <div class="muted" id="auto-item-filter-summary"></div>

      <div class="auto-h">Chế độ Nhặt rác khi nghèo</div>
      <label class="check"><input type="checkbox" data-set="autoScavenge" /> Tự chuyển sang Nhặt rác khi hết thuốc &amp; ít bạc</label>
      <div class="scavenge-grid" id="auto-row-scavenge-nums">
        <label class="row">Kích hoạt khi dưới (lượng) <input type="number" min="500" max="500000" step="500" data-set="autoScavengeMinMoney" /></label>
        <label class="row">Mục tiêu dừng (lượng) <input type="number" min="2000" max="5000000" step="1000" data-set="autoScavengeTargetMoney" /></label>
      </div>
      <p class="muted">Khi kích hoạt, nhân vật tạm ngừng đánh quái, cưỡi ngựa sang bãi đông người an toàn nhặt mọi đồ rơi và về thành bán cho tới khi đủ ngân lượng mục tiêu.</p>
    </div>

    <div id="auto-panel-potions" role="tabpanel" aria-labelledby="auto-tab-potions" tabindex="0" hidden>
      <div class="auto-h">Thuốc hồi phục</div>
      <label class="slider">Uống thuốc khi Sinh lực dưới (%) <input type="range" min="0" max="90" step="5" data-set="autoHp" /><span></span></label>
      <label class="row">Chế độ bơm máu <select data-set="autoHpMode"><option value="normal">Chế độ 1: Tiêu chuẩn (1 bình / lượt)</option><option value="burst">Chế độ 2: Chống sốc sát thương (bơm liên tục 2–3 bình)</option></select></label>
      <label class="slider" id="auto-hp-burst-row">Số bình máu bơm liên tục (chế độ 2) <input type="range" min="2" max="3" step="1" data-set="autoHpBurstCount" /><span></span></label>
      <label class="slider">Uống thuốc khi Nội lực dưới (%) <input type="range" min="0" max="90" step="5" data-set="autoMp" /><span></span></label>
      <label class="check"><input type="checkbox" data-set="autoBuyPotion" /> Hết thuốc Sinh lực thì về thành mua (≤ 20% ngân lượng)</label>
      <p class="muted">Chế độ 1 chờ bình hiện tại bơm xong mới uống tiếp. Chế độ 2 bơm liên tục 2–3 bình cách 150 ms để cộng dồn hồi máu, giảm sốc sát thương. Khi đang ở trong phòng Vượt Ải, Auto sẽ không tự về thành mua thuốc để tránh mất lượt.</p>

      <div class="auto-h">Thuốc tăng May mắn (Kỳ Trân Các)</div>
      <label class="check"><input type="checkbox" data-set="autoLuckElixir" /> Tự mua &amp; dùng Thiên Sơn Bảo Lộ + Quế Hoa Tửu (+30 May mắn)</label>
      <p class="muted">Quế Hoa Tửu (5.000 lượng / 30 phút, +20 May mắn cho cả đội) &amp; Thiên Sơn Bảo Lộ (10.000 lượng / 1 giờ, +10 May mắn). Tự mua khi ở thành (luôn chừa lại 10.000 lượng dự phòng) và uống ngoài bãi để tăng chất lượng đồ rơi.</p>
    </div>
  </div>
  <div class="auto-footer">
    <p class="muted">${keyLabel('auto')} mở cài đặt · ${keyLabel('autoToggle')} (hoặc Shift+${keyLabel('auto')}) bật / tắt nhanh. Lưu riêng cho nhân vật; tự tiếp tục sau khi tải lại nếu đang bật.</p>
    <button type="button" class="btn" id="auto-on">▶ Chạy auto</button>
  </div>
</section>`;

/** Tự động đánh (Hệ thống, or the auto key): the switch and its options (state/settings.ts). The fighting: shared auto/AutoPlay.ts. */
export class AutoWindow {
  private readonly filterDialog: ItemFilterDialog;

  constructor(parent: HTMLElement, setAuto: (on: boolean) => void) {
    const el = mount(parent, HTML);
    this.filterDialog = new ItemFilterDialog(parent);
    dialogs.register(ID);
    $('auto-on').addEventListener('click', () => setAuto($('auto-on').dataset.on !== 'true'));
    const tabs = [...el.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const selectTab = (tab: HTMLButtonElement) => {
      for (const item of tabs) {
        const selected = item === tab;
        item.classList.toggle('on', selected);
        item.setAttribute('aria-selected', String(selected));
        item.tabIndex = selected ? 0 : -1;
        $(item.getAttribute('aria-controls')!).hidden = !selected;
      }
      el.querySelector('.auto-panels')!.scrollTop = 0;
    };
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => selectTab(tab));
      tab.addEventListener('keydown', e => {
        const next = e.key === 'ArrowRight' ? (index + 1) % tabs.length
          : e.key === 'ArrowLeft' ? (index + tabs.length - 1) % tabs.length
          : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
        if (next < 0) return;
        e.preventDefault();
        selectTab(tabs[next]);
        tabs[next].focus();
      });
    });
    bindSettingInputs(el);
    const sellAllBlue = el.querySelector<HTMLInputElement>('[data-set="autoSellAllBlue"]');
    const keepValuable = el.querySelector<HTMLInputElement>('[data-set="autoKeepValuable"]');
    const useFilter = el.querySelector<HTMLInputElement>('[data-set="autoUseItemFilter"]');
    sellAllBlue?.addEventListener('change', () => {
      if (sellAllBlue.checked) settings.set({ autoSellAllBlue: true, autoKeepValuable: false, autoUseItemFilter: false });
    });
    keepValuable?.addEventListener('change', () => {
      if (keepValuable.checked) settings.set({ autoKeepValuable: true, autoSellAllBlue: false });
    });
    useFilter?.addEventListener('change', () => {
      if (useFilter.checked) settings.set({ autoUseItemFilter: true, autoSellAllBlue: false });
    });
    $('auto-open-item-filter').addEventListener('click', () => {
      this.filterDialog.open(settings.get().autoItemFilter, filter => {
        settings.set({ autoItemFilter: filter, autoUseItemFilter: true, autoSellAllBlue: false });
      });
    });
    settings.watch(s => {
      $('auto-row-priority').classList.toggle('is-disabled', s.autoSkipBoss);
      $('auto-row-roam').classList.toggle('is-disabled', !s.autoSeek && !s.autoDaTau && !s.autoVuotAi);
      $('auto-row-radius').classList.toggle('is-disabled', s.autoSeek);
      $('auto-row-return').classList.toggle('is-disabled', s.autoSeek);
      $('auto-row-follow-radius').classList.toggle('is-disabled', !s.autoFollowLeader);
      $('auto-row-vuotai-limit').classList.toggle('is-disabled', !s.autoVuotAi);
      $('auto-row-satthu-limit').classList.toggle('is-disabled', !s.autoSatThu);
      $('auto-row-datau-reward').classList.toggle('is-disabled', !s.autoDaTau);
      $('auto-row-datau-buy-smith').classList.toggle('is-disabled', !s.autoDaTau);
      $('auto-row-datau-buy-stall').classList.toggle('is-disabled', !s.autoDaTau);
      $('auto-row-loot-filter').classList.toggle('is-disabled', !s.autoPickup);
      $('auto-row-keep-valuable').classList.toggle('is-disabled', !s.autoSellBlue || s.autoSellAllBlue);
      $('auto-row-item-filter').classList.toggle('is-disabled', !s.autoSellBlue || s.autoSellAllBlue);
      $('auto-row-scavenge-nums').classList.toggle('is-disabled', !s.autoScavenge);
      const summaryLines = s.autoItemFilter ? describeFilter(s.autoItemFilter) : [];
      $('auto-item-filter-summary').textContent = s.autoItemFilter
        ? `Đang cấu hình ${summaryLines.length} nhóm điều kiện (${s.autoItemFilter.name ?? 'Tùy chỉnh'}).`
        : 'Chưa cấu hình bộ lọc riêng (dùng mẫu mặc định khi mở).';
      $('auto-hp-burst-row').hidden = s.autoHpMode !== 'burst';
      this.showReach();
    });
    skillbar.watch(() => this.showReach());
  }

  /** What the approach settings mean for the skill of the left mouse button. */
  private showReach(): void {
    const id = skillbar.skillAt('left');
    const s = id !== null ? getSkill(id) : undefined;
    if (!s) { $('auto-reach').textContent = ''; return; }
    const range = castRange(s, Math.max(1, skillbar.levelOf(s.id)));
    $('auto-reach').textContent = `${s.name} (chuột trái): tầm ${range} → đứng cách quái khoảng ${approachDistance(range, isMelee(s), settings.get())}.`;
  }

  open(): void {
    dialogs.open(ID);
  }

  setChecked(on: boolean): void {
    const btn = $('auto-on');
    btn.dataset.on = String(on);
    btn.classList.toggle('running', on);
    btn.textContent = on ? '❚❚ Dừng auto' : '▶ Chạy auto';
  }
}
