import { openMarketPreview, offerPrice } from '../windows/market';
import { CHAT, itemDef, type ChatLine } from '@vltk/shared';
import { chat, chatLoading, chatOnlineCount, type ChatView } from '../../state/chat';
import { SYSLOG_KEEP, syslog, type SysLog } from '../../state/syslog';
import { storage } from '../../platform/storage';
import { isTouchDevice } from '../../platform/mobile';
import { $, mount } from '../kit/dom';
import type { HudContext } from './context';
import './chat.css';
import { localPoint } from '../kit/viewport';

const HTML = `
<div id="hud-chat" class="on-world">
  <div class="chat-body">
    <div class="chat-rail" aria-hidden="true">
      <button type="button" class="chat-rail-btn chat-rail-top" id="chat-top" title="Xuống tin mới nhất"></button>
      <button type="button" class="chat-rail-btn chat-rail-shadow" id="chat-shadow" title="Đậm / nhạt nền khung chat"></button>
      <div class="chat-scroll-track" id="chat-scroll-track">
        <div class="chat-scroll-thumb" id="chat-scroll-thumb"></div>
      </div>
      <button type="button" class="chat-rail-btn chat-rail-up" id="chat-up" title="Cuộn lên"></button>
      <button type="button" class="chat-rail-btn chat-rail-down" id="chat-down" title="Cuộn xuống"></button>
      <button type="button" class="chat-rail-btn chat-rail-size" id="chat-size" title="Mở rộng / thu nhỏ chiều cao"></button>
    </div>
    <div class="chat-main">
      <div class="chat-log" id="chat-log" role="log" aria-live="polite"></div>
      <div class="chat-log sys-log" id="sys-log" role="log"></div>
      <input id="chat-input" type="text" maxlength="${CHAT.maxLength}" autocomplete="off"
        placeholder="Bấm vào đây để chat (Thế giới)" aria-label="Nội dung chat" />
    </div>
  </div>
  <div class="chat-head" role="tablist">
    <button type="button" class="chat-tab on" id="chat-tab-world" role="tab" data-ch="world">Thế giới</button>
    <button type="button" class="chat-tab" id="chat-tab-trade" role="tab" data-ch="trade">Mua bán</button>
    <button type="button" class="chat-tab" id="chat-tab-tong" role="tab" data-ch="tong">Bang hội</button>
    <button type="button" class="chat-tab" id="chat-tab-sys" role="tab" data-ch="sys">Hệ thống<i class="chat-dot"></i></button>
    <span class="chat-online" id="chat-online" title="Số nhân vật đang trực tuyến (mọi bản đồ)"></span>
    <button type="button" class="chat-fold" id="chat-fold" title="Thu gọn / mở khung chat">–</button>
  </div>
</div>`;

const FOLD_KEY = 'vltk.chatFolded';
const TAB_KEY = 'vltk.chatTab';
type Channel = 'world' | 'trade' | 'tong' | 'sys';

const hhmmss = (at: number) => new Date(at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

const CH_ICON: Record<string, string> = {
  world: '/assets/ui/chat/ch-world.webp',
  trade: '/assets/ui/chat/ch-city.webp',
  tong: '/assets/ui/chat/ch-tong.webp',
};

/**
 * Tách dòng log hệ thống thành text mặc định (đỏ) và phần cần nhấn mạnh (vàng).
 * Dùng DOM textNode thuần (không innerHTML).
 */
const SYS_HL_RE = /(Boss Hoàng Kim [^.(:\n]+(?:\s*\(cấp\s*\d+\))?|[+-−]\s*[\d.,]+(?:\s*(?:điểm\s*)?(?:kinh nghiệm|EXP|lượng|KNB|điểm tích lũy))?|\(×[\d.,]+\)|(?<=Nhặt được\s|Mua\s|Bán\s|Mở\s|Chế tạo\s|Vào bản đồ\s|Đổi\s)[^.:(\n]+)/g;

function renderSysText(container: HTMLElement, text: string): void {
  let last = 0;
  SYS_HL_RE.lastIndex = 0;
  for (const m of text.matchAll(SYS_HL_RE)) {
    const idx = m.index ?? 0;
    if (idx > last) container.appendChild(document.createTextNode(text.slice(last, idx)));
    const hl = document.createElement('span');
    hl.className = 'sys-hl';
    hl.textContent = m[0];
    container.appendChild(hl);
    last = idx + m[0].length;
  }
  if (last < text.length) container.appendChild(document.createTextNode(text.slice(last)));
}

/**
 * Khung chat phong cách VLTK1 (volam-3005 UiMsgCentrePad):
 * - Cột trái: thanh cuộn & các nút điều khiển bằng sprite gốc.
 * - Tab kênh nằm phía dưới khung log; ẩn timestamp, giữ nút thả cảm xúc.
 * - Kênh Hệ thống chỉ dùng 2 màu: đỏ (text mặc định) + vàng (highlight).
 */
export class ChatBox {
  private readonly log: HTMLElement;
  private readonly sys: HTMLElement;
  private readonly input: HTMLInputElement;
  private readonly root: HTMLElement;
  private readonly track: HTMLElement;
  private readonly thumb: HTMLElement;
  private channel: Channel = 'world';

  constructor(parent: HTMLElement, private ctx: HudContext) {
    const root = this.root = mount(parent, HTML);
    this.log = $('chat-log');
    this.sys = $('sys-log');
    this.input = $<HTMLInputElement>('chat-input');
    this.track = $('chat-scroll-track');
    this.thumb = $('chat-scroll-thumb');

    const folded = (() => {
      try {
        return storage.get(FOLD_KEY) === null ? isTouchDevice() : storage.getJson<boolean>(FOLD_KEY) === true;
      } catch {
        return isTouchDevice();
      }
    })();
    const fold = (f: boolean, persist = true) => {
      root.classList.toggle('folded', f);
      $('chat-fold').textContent = f ? '+' : '–';
      $('chat-fold').title = f ? 'Mở khung chat' : 'Thu gọn khung chat';
      if (persist) {
        try { storage.setJson(FOLD_KEY, f); } catch { /* per-device convenience only */ }
      }
      if (!f) this.syncThumb();
    };
    fold(folded, false);
    $('chat-fold').addEventListener('click', () => fold(!root.classList.contains('folded')));
    for (const ch of ['world', 'trade', 'tong', 'sys'] as const) {
      $(`chat-tab-${ch}`).addEventListener('click', () => { this.show(ch); fold(false); });
    }

    // Các nút trên cột trái
    $('chat-shadow').addEventListener('click', () => root.classList.toggle('opaque'));
    $('chat-size').addEventListener('click', () => {
      root.classList.toggle('tall');
      requestAnimationFrame(() => this.syncThumb());
    });
    $('chat-top').addEventListener('click', () => {
      const el = this.activeLog();
      el.scrollTop = el.scrollHeight;
      if (this.channel === 'sys') this.sysStick = true;
      else this.stick = true;
      this.syncThumb();
    });
    $('chat-up').addEventListener('click', () => {
      const el = this.activeLog();
      el.scrollTop = Math.max(0, el.scrollTop - 54);
    });
    $('chat-down').addEventListener('click', () => {
      const el = this.activeLog();
      el.scrollTop = Math.min(el.scrollHeight, el.scrollTop + 54);
    });
    this.bindScrollbarDrag();

    this.input.addEventListener('keydown', e => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        const text = this.input.value.trim();
        if (text) this.ctx.actions()?.chat(text, this.channel === 'trade' ? 'trade' : this.channel === 'tong' ? 'tong' : 'world');
        this.input.value = '';
        if (!text) this.input.blur();
      } else if (e.key === 'Escape') this.input.blur();
    });
    document.addEventListener('pointerdown', e => {
      if (document.activeElement === this.input && e.target !== this.input) this.input.blur();
    }, true);

    this.sys.addEventListener('scroll', () => {
      if (this.sys.clientHeight > 0) this.sysStick = this.sys.scrollHeight - this.sys.scrollTop - this.sys.clientHeight < 24;
      if (this.channel === 'sys') this.syncThumb();
    }, { passive: true });
    new ResizeObserver(() => {
      if (this.sysStick) this.sys.scrollTop = this.sys.scrollHeight;
      if (this.channel === 'sys') this.syncThumb();
    }).observe(this.sys);
    syslog.watch(v => this.renderSys(v));

    let saved: string | null = null;
    try { saved = storage.getJson<string>(TAB_KEY); } catch { /* per-device convenience only */ }
    this.show(saved === 'sys' || saved === 'trade' || saved === 'tong' ? saved : 'world');

    this.log.addEventListener('scroll', () => {
      if (this.log.clientHeight > 0) this.stick = this.log.scrollHeight - this.log.scrollTop - this.log.clientHeight < 24;
      if (this.log.scrollTop < 30 && !this.stick) this.loadOlder();
      if (this.channel !== 'sys') this.syncThumb();
    }, { passive: true });
    new ResizeObserver(() => {
      if (this.stick) this.log.scrollTop = this.log.scrollHeight;
      if (this.channel !== 'sys') this.syncThumb();
    }).observe(this.log);
    chat.watch(v => this.render(v));
    chatOnlineCount.watch(n => {
      const el = $('chat-online');
      const next = n ? `${n} online` : '';
      if (el.textContent !== next) el.textContent = next;
    });
  }

  private activeLog(): HTMLElement {
    return this.channel === 'sys' ? this.sys : this.log;
  }

  private syncThumb(): void {
    const el = this.activeLog();
    const trackH = this.track.clientHeight;
    const thumbH = this.thumb.offsetHeight || 27;
    if (trackH <= thumbH) return;
    const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
    const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, el.scrollTop / maxScroll)) : 1;
    this.thumb.style.top = `${Math.round(ratio * (trackH - thumbH))}px`;
  }

  private bindScrollbarDrag(): void {
    let dragging = false;
    let startY = 0;
    let startTop = 0;

    const scrollToRatio = (ratio: number) => {
      const el = this.activeLog();
      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      el.scrollTop = Math.round(Math.min(1, Math.max(0, ratio)) * maxScroll);
    };

    this.thumb.addEventListener('pointerdown', e => {
      e.preventDefault();
      e.stopPropagation();
      dragging = true;
      startY = e.clientY;
      startTop = this.thumb.offsetTop;
      this.thumb.setPointerCapture(e.pointerId);
    });
    this.thumb.addEventListener('pointermove', e => {
      if (!dragging) return;
      const trackH = this.track.clientHeight;
      const thumbH = this.thumb.offsetHeight || 27;
      const span = Math.max(1, trackH - thumbH);
      scrollToRatio((startTop + (e.clientY - startY)) / span);
    });
    const endDrag = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      if (this.thumb.hasPointerCapture(e.pointerId)) this.thumb.releasePointerCapture(e.pointerId);
    };
    this.thumb.addEventListener('pointerup', endDrag);
    this.thumb.addEventListener('pointercancel', endDrag);

    this.track.addEventListener('pointerdown', e => {
      if (e.target === this.thumb) return;
      const rect = this.track.getBoundingClientRect();
      const thumbH = this.thumb.offsetHeight || 27;
      const span = Math.max(1, rect.height - thumbH);
      scrollToRatio((e.clientY - rect.top - thumbH / 2) / span);
    });
  }

  /** Reactions dưới mỗi dòng chat và nút "+" mở bảng chọn CHAT.reactions. */
  private reactRow(l: ChatLine, self: string | undefined): HTMLElement {
    const box = document.createElement('span');
    box.className = 'chat-reacts';
    for (const e of CHAT.reactions) {
      const who = l.reacts?.[e];
      if (!who?.length) continue;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = `chat-react${self && who.includes(self) ? ' mine' : ''}`;
      chip.textContent = `${e} ${who.length}`;
      chip.title = `${who.slice(0, 10).join(', ')}${who.length > 10 ? '…' : ''} · bấm để xem tất cả`;
      chip.addEventListener('click', () => this.onShowReacts?.(l.id, e));
      box.appendChild(chip);
    }
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'chat-react-add';
    add.textContent = '☺+';
    add.title = 'Thả cảm xúc';
    add.addEventListener('click', ev => { ev.stopPropagation(); this.openPicker(l.id, add); });
    box.appendChild(add);
    return box;
  }

  private openPicker(id: number, anchor: HTMLElement): void {
    this.picker?.remove();
    const pick = document.createElement('div');
    pick.className = 'chat-picker';
    const self = this.ctx.self()?.name;
    const mine = CHAT.reactions.find(e => self && chat.get().lines.find(l => l.id === id)?.reacts?.[e]?.includes(self));
    for (const e of CHAT.reactions) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = e;
      if (e === mine) { b.classList.add('mine'); b.title = 'Bấm để gỡ'; }
      b.addEventListener('click', () => { this.ctx.actions()?.chatReact(id, e); pick.remove(); });
      pick.appendChild(b);
    }
    $('hud-chat').appendChild(pick);
    const box = $('hud-chat'), a = anchor.getBoundingClientRect();
    const [x, y] = localPoint(box, a.left, a.top);
    pick.style.left = `${Math.max(0, Math.min(x - 60, box.clientWidth - 210))}px`;
    pick.style.top = `${y - 36}px`;
    this.picker = pick;
    setTimeout(() => document.addEventListener('pointerdown', e => { if (!pick.contains(e.target as Node)) pick.remove(); }, { once: true }));
  }

  private picker: HTMLElement | null = null;
  private sysStick = true;
  private sysAdded = 0;

  private show(ch: Channel): void {
    this.channel = ch;
    this.root.classList.toggle('on-world', ch !== 'sys');
    $('chat-tab-trade').classList.toggle('on', ch === 'trade');
    $('chat-tab-trade').setAttribute('aria-selected', String(ch === 'trade'));
    $('chat-tab-tong').classList.toggle('on', ch === 'tong');
    $('chat-tab-tong').setAttribute('aria-selected', String(ch === 'tong'));
    const chLabel = ch === 'trade' ? 'Mua bán' : ch === 'tong' ? 'Bang hội' : 'Thế giới';
    this.input.placeholder = `Bấm vào đây để chat (${chLabel})`;
    this.root.classList.toggle('on-sys', ch === 'sys');
    $('chat-tab-world').classList.toggle('on', ch === 'world');
    $('chat-tab-sys').classList.toggle('on', ch === 'sys');
    $('chat-tab-world').setAttribute('aria-selected', String(ch === 'world'));
    $('chat-tab-sys').setAttribute('aria-selected', String(ch === 'sys'));
    if (ch === 'sys') { $('chat-tab-sys').classList.remove('new'); this.sysStick = true; this.sys.scrollTop = this.sys.scrollHeight; }
    else { this.stick = true; this.log.scrollTop = this.log.scrollHeight; }
    this.render(chat.get());
    this.syncThumb();
    try { storage.setJson(TAB_KEY, ch); } catch { /* per-device convenience only */ }
  }

  /** Kênh Hệ thống: 2 màu Đỏ (mặc định) + Vàng (highlight). */
  private renderSys({ lines, added }: SysLog): void {
    if (added > this.sysAdded && this.channel !== 'sys') $('chat-tab-sys').classList.add('new');
    this.sysAdded = added;
    const head = document.createElement('div');
    head.className = 'chat-more';
    head.textContent = lines.length ? `— ${lines.length} / ${SYSLOG_KEEP} dòng gần nhất —` : 'Chưa có thông báo hệ thống.';
    this.sys.replaceChildren(head, ...lines.map(l => {
      const row = document.createElement('div');
      row.className = `chat-line sys-line sys-${l.kind}`;
      row.title = hhmmss(l.at);
      const icon = document.createElement('img');
      icon.className = 'chat-ch-icon sys';
      icon.src = '/assets/ui/chat/ch-gm.webp';
      icon.alt = '';
      const text = document.createElement('span');
      text.className = 'chat-text';
      renderSysText(text, l.text);
      row.append(icon, text);
      return row;
    }));
    if (this.sysStick) this.sys.scrollTop = this.sys.scrollHeight;
    if (this.channel === 'sys') this.syncThumb();
  }

  /** Opens the "who reacted" window (set by the Hud). */
  onShowReacts: ((lineId: number, emoji: string) => void) | null = null;

  private loadOlder(): void {
    const v = chat.get(), first = v.lines[0];
    const actions = this.ctx.actions();
    if (v.done || v.loading || !first || !actions) return;
    chatLoading();
    actions.chatMore(first.id);
  }

  private firstId = -1;
  private stick = true;

  private render(v: ChatView): void {
    const { lines } = v;
    const fromBottom = this.log.scrollHeight - this.log.scrollTop;
    const prepended = this.firstId >= 0 && lines.length > 0 && lines[0].id < this.firstId;
    if (!prepended && lines[0]?.id !== this.firstId) this.stick = true;
    const atBottom = this.stick;
    this.firstId = lines[0]?.id ?? -1;
    const self = this.ctx.self()?.name;
    const head = document.createElement('div');
    head.className = 'chat-more';
    head.textContent = v.loading ? 'Đang tải tin cũ…' : v.done ? (lines.length ? '— Hết lịch sử —' : '') : '↑ Cuộn lên để xem tin cũ';
    const activeCh = this.channel === 'trade' ? 'trade' : this.channel === 'tong' ? 'tong' : 'world';
    this.log.replaceChildren(head, ...lines.filter(l => l.ch === activeCh).map(l => {
      const row = document.createElement('div');
      row.className = `chat-line ch-${l.ch}`;
      row.title = hhmmss(l.at);
      const icon = document.createElement('img');
      icon.className = 'chat-ch-icon';
      icon.src = CH_ICON[l.ch] ?? CH_ICON.world;
      icon.alt = '';
      const from = document.createElement('span');
      from.className = `chat-from${l.from === self ? ' me' : ''}`;
      from.textContent = `${l.from}:`;
      const text = document.createElement('span');
      text.className = 'chat-text';
      text.textContent = l.text;
      row.append(icon, from, text);
      if (l.offer) {
        const item = document.createElement('button'); item.type = 'button'; item.className = 'chat-item';
        item.textContent = `<${itemDef(l.offer.item)?.name ?? 'Vật phẩm'}> · ${offerPrice(l)}`;
        item.addEventListener('click', () => openMarketPreview(l)); row.appendChild(item);
      }
      row.appendChild(this.reactRow(l, self));
      return row;
    }));
    if (prepended && !atBottom) this.log.scrollTop = this.log.scrollHeight - fromBottom;
    else if (atBottom) this.log.scrollTop = this.log.scrollHeight;
    if (!v.done && !v.loading && this.log.clientHeight > 0 && this.log.scrollHeight <= this.log.clientHeight + 4) this.loadOlder();
    if (this.channel !== 'sys') this.syncThumb();
  }
}
