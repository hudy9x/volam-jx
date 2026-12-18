import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  C2S, DEFAULT_BOT_SCENARIO, ITEMS, KNB_PRICE, MAPS, QUALITY, bestSlotFor, createGold, evaluateNeeds, quoteItem,
  type AutoActor, type BotScenario, type Item, type StallDetailMsg,
} from '@vltk/shared';
import { BotNeeds, type NeedsHost } from '../tools/bots/runner/BotNeeds.ts';
import { EconomyTracker, setEconomyTracker } from '../tools/bots/runner/EconomyTracker.ts';
import { tierSkillsForFaction } from '../tools/bots/runner/BotProgression.ts';
import { BotStallMarket, StallCoordinator, type StallMarketHost, type StallNeeds } from '../tools/bots/runner/BotStallMarket.ts';

setEconomyTracker(new EconomyTracker(null));

/** Đã học và luyện chiêu 90 (không còn ưu tiên để dành tiền mua bí kíp). */
const MASTERED = Object.fromEntries(tierSkillsForFaction('shaolin', 90).map(id => [id, 20]));

const blue = (uid: string, def: string, magic: Item['magic'], series = 2): Item => ({ uid, def, q: QUALITY.magic, series, magic });

test('evaluateNeeds: đồ trống = 0, dòng hợp tuyến tăng độ hài lòng, vũ khí sai loại bị bỏ', () => {
  const empty = evaluateNeeds({ equip: {}, charSeries: 2, kind: 'external' });
  assert.equal(empty.satisfaction, 0);
  assert.equal(empty.worst?.slot, 'weapon');
  const weapon = blue('w', 'melee-0-10', [['attackspeed_v', 30], ['addphysicsdamage_p', 100]]);
  const pick = bestSlotFor({ equip: {}, charSeries: 2, kind: 'external' }, weapon);
  assert.equal(pick?.slot, 'weapon');
  assert.ok(pick!.gain > 0.05);
  // Vũ khí hợp với nội công thì ngoại công chấm thấp hơn.
  const magicWeapon = blue('m', 'melee-0-10', [['addcoldmagic_v', 200]]);
  assert.ok(bestSlotFor({ equip: {}, charSeries: 2, kind: 'internal' }, magicWeapon)!.gain
    > bestSlotFor({ equip: {}, charSeries: 2, kind: 'external' }, magicWeapon)!.gain);
  assert.equal(bestSlotFor({ equip: {}, charSeries: 2, kind: 'external', weaponOk: () => false }, weapon), null);
  assert.equal(bestSlotFor({ equip: {}, charSeries: 2, kind: 'external', skipSlots: ['weapon'] }, weapon), null);
  // Dòng ẩn chưa sáng (không có ô kích hoạt) không được tính.
  const hiddenOnly = blue('h', 'armor-0-2', [['freezetimereduce_p', 40, 1]], 3);
  const r = evaluateNeeds({ equip: { armor: hiddenOnly }, charSeries: -1, kind: 'external' });
  assert.equal(r.totals.find(t => t.attr === 'freezetimereduce_p')?.value, 0);
});

test('quoteItem: sàn NPC ≤ gợi ý ≤ trần, món hiếm đắt hơn, gq cao đắt hơn, trộn giá thị trường', () => {
  const common = blue('c', 'melee-0-10', [['lifemax_v', 20]]);
  const rare = blue('r', 'melee-0-10', [['steallifeenhance_p', 4]]);
  for (const level of [40, 80, 130, 180]) {
    for (const item of [common, rare]) {
      const q = quoteItem(item, { level })!;
      assert.ok(q.floor <= q.suggested && q.suggested <= q.ceiling, `${level} ${item.uid}`);
      assert.ok(q.low <= q.suggested && q.suggested <= q.high);
    }
    assert.ok(quoteItem(rare, { level })!.suggested > quoteItem(common, { level })!.suggested);
  }
  // Giá theo nhóm người mua (cấp yêu cầu của món), không theo cấp người bán.
  assert.equal(quoteItem(rare, { level: 170 })!.suggested, quoteItem(rare, { level: 70 })!.suggested);
  // Món xoàng (chỉ dòng vô dụng / dòng không thể có trên loại món) chỉ đáng giá gần sàn NPC.
  const junk = blue('jk', 'pendant-0-10', [['steallifeenhance_p', 3], ['staminamax_v', 20]]);
  const qj = quoteItem(junk, { level: 150 })!;
  assert.ok(qj.suggested <= qj.floor + 1000, `${qj.suggested} > sàn ${qj.floor}`);
  const gold = Object.values(ITEMS).find(d => d.gold)!;
  const hi = createGold(gold, 'g1', 8, () => 0.999), lo = createGold(gold, 'g0', 8, () => 0.001);
  assert.equal(hi.gq, 10); assert.equal(lo.gq, 0);
  assert.ok(quoteItem(hi, { level: 150 })!.suggested > quoteItem(lo, { level: 150 })!.suggested);
  const base = quoteItem(rare, { level: 100 })!;
  const blended = quoteItem(rare, { level: 100, market: { median: base.suggested * 3, n: 20 } })!;
  assert.ok(blended.suggested > base.suggested * 2 && blended.confidence > base.confidence);
  // Giá ≥ 5 triệu chuyển sang KNB.
  const combo = blue('k', 'melee-0-10', [['attackspeed_v', 30], ['addphysicsdamage_p', 100], ['steallifeenhance_p', 10]]);
  const qk = quoteItem(combo, { level: 180 })!;
  assert.equal(qk.currency, 'knb');
  assert.equal(qk.price, Math.round(qk.suggested / KNB_PRICE));
});

function needsHost(over: { money?: number; knb?: number; level?: number; bag?: (Item | null)[] }, wallet?: { money: number; knb: number }): NeedsHost {
  return {
    name: 'bot_needs', equip: {}, bag: over.bag ?? [],
    get money() { return wallet ? wallet.money : over.money ?? 0; },
    get knb() { return wallet ? wallet.knb : over.knb ?? 0; },
    levels: MASTERED, stats: { progress: { level: over.level ?? 120 } } as any, rand: () => 0,
    me: () => ({ level: over.level ?? 120, faction: 'shaolin', hp: 100 }),
    profileDecision: () => null, charSeries: () => 0, wearable: () => true, grinding: () => true,
  };
}

test('BotNeeds: chọn chế độ kiếm tiền / đi chợ / đủ đồ; giữ món cần, giá bán không dưới sàn NPC', () => {
  const poor = new BotNeeds(needsHost({ money: 1000 }));
  poor.update(0);
  assert.equal(poor.mode, 'earn');
  assert.deepEqual(poor.autoOverride(), { autoKeepValuable: true, autoSellAllBlue: false });
  const rich = new BotNeeds(needsHost({ money: 0, knb: 50 }));
  rich.update(0);
  assert.equal(rich.mode, 'shop');
  assert.deepEqual(rich.autoOverride(), {});
  const armor = blue('a', 'armor-0-10', [['fasthitrecover_v', 40], ['lifemax_v', 200]]);
  assert.equal(rich.keepForSelf(armor), true);
  const junkRing = blue('j', 'ring-0-10', [['staminamax_v', 20]]);
  assert.equal(rich.keepForSelf(junkRing), false);
  const price = rich.sellPrice(armor)!;
  const floor = Math.floor((ITEMS['armor-0-10']?.price ?? 0) / 4);
  assert.ok((price.currency === 'knb' ? price.price * KNB_PRICE : price.price) >= floor);
  // Lớp nhu cầu chỉ đánh giá theo nhịp 30–60 giây.
  rich.update(10_000);
  assert.equal(rich.mode, 'shop');
});

test('EconomyTracker: chỉ cộng khoảng tăng khi đang luyện công, cập nhật mốc tối đa ±20%', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'econ-')), '.economy.json');
  const t = new EconomyTracker(file);
  const ref = t.ref().bands.find(b => b.levelMin <= 130 && b.levelMax >= 130)!.perHour;
  let money = 0;
  for (let min = 0; min <= 180; min++) {
    t.observe('b1', min * 60_000, money, 130, true);
    money += 10_000; // 600k/giờ, cao hơn mốc
  }
  t.observe('b1', 181 * 60_000, money - 50_000, 130, true); // giảm tiền (mua thuốc) bị bỏ qua
  t.observe('b1', 182 * 60_000, money, 130, false); // đi bán đồ: không tính
  t.flush(10 ** 9);
  const after = t.ref().bands.find(b => b.levelMin <= 130 && b.levelMax >= 130)!.perHour;
  assert.equal(after, Math.round(ref * 1.2));
  assert.ok(fs.existsSync(file));
});

test('BotStallMarket + nhu cầu: đi tới sạp, xem hàng, đổi KNB rồi mua đúng món cần, nhịp < 30 lệnh/giây', () => {
  const mapId = 78;
  const meta = MAPS[mapId];
  const sx = meta.raw.entry.x + 250, sy = meta.raw.entry.y + 250;
  const items: Item[] = [
    blue('want', 'armor-0-10', [['fasthitrecover_v', 40], ['lifemax_v', 200]]),
    blue('junk', 'ring-0-10', [['staminamax_v', 20]]),
    blue('pricey', 'boot-0-10', [['fastwalkrun_p', 40]]),
  ];
  const detail: StallDetailMsg = {
    charId: 'seller', name: 'Người bán', title: 'Bán đồ', open: true, mapId, items: [...items, ...Array(117).fill(null)],
    prices: { want: { price: 2, currency: 'knb' }, junk: { price: 1000, currency: 'money' }, pricey: { price: 1999, currency: 'knb' } },
  } as unknown as StallDetailMsg;
  const state = { money: 5_000_000, knb: 0 };
  const sent: { type: string; msg: any; at: number }[] = [];
  let lastDetail: StallDetailMsg | null = null, version = 0, now = 0;
  const me = { x: sx - 400, y: sy, hp: 500, level: 120, faction: 'shaolin', mounted: false, stallTitle: '' };
  const needs = new BotNeeds(needsHost({}, state));
  needs.update(0);
  assert.equal(needs.mode, 'shop');
  const sc: BotScenario = { ...DEFAULT_BOT_SCENARIO, activities: { ...DEFAULT_BOT_SCENARIO.activities, sell: false } };
  const host: StallMarketHost = {
    name: 'bot_shopper', mapId, bag: [], equip: {}, get money() { return state.money; }, get knb() { return state.knb; },
    needs: needs as unknown as StallNeeds, levels: MASTERED, stats: { progress: { level: 120 } } as any, rand: () => 0, scenario: sc,
    get lastStallDetail() { return lastDetail; }, get stallDetailVersion() { return version; },
    online: true, stopped: false, safe: () => true, me: () => me,
    actors: () => [{ id: 'seller', x: sx, y: sy, isSelf: false, state: { kind: 'player', name: 'Người bán', hp: 500, stallTitle: 'Bán đồ' } } as AutoActor],
    sessionId: () => 'self', wearable: () => true,
    send: (type, msg: any) => {
      sent.push({ type, msg, at: now });
      if (type === C2S.move) { me.x = msg.x; me.y = msg.y; }
      if (type === C2S.stallInspect) { lastDetail = detail; version++; }
      if (type === C2S.buyKnb) { state.money -= msg.count * KNB_PRICE; state.knb += msg.count; }
    },
  };
  const market = new BotStallMarket(host, 0, new StallCoordinator());
  for (now = 30_000; now < 90_000; now += 100) market.update(now);
  const types = sent.map(s => s.type);
  assert.deepEqual(types.slice(0, 4), [C2S.move, C2S.stallInspect, C2S.buyKnb, C2S.stallBuy]);
  assert.deepEqual(sent[2].msg, { count: 2 });
  assert.deepEqual(sent[3].msg, { sellerCharId: 'seller', uid: 'want', price: 2, currency: 'knb' });
  for (let i = 0; i < sent.length; i++) {
    assert.ok(sent.filter(s => s.at >= sent[i].at && s.at < sent[i].at + 1000).length < 30);
  }
});

test('BotStallMarket + nhu cầu: không bày bán món bot cần, giá bán do bot tự tính', () => {
  const keep = blue('keep', 'armor-0-10', [['fasthitrecover_v', 40], ['lifemax_v', 200]]);
  const sell = blue('sell', 'melee-0-10', [['attackspeed_v', 30], ['steallifeenhance_p', 8]]);
  const bag: (Item | null)[] = [keep, sell, null];
  const needs = new BotNeeds(needsHost({ money: 1000, level: 150, bag }));
  needs.update(0);
  const host = {
    name: 'seller_bot', mapId: 78, bag, equip: {}, money: 1000, knb: 0, needs, levels: {}, stats: null, rand: () => 0,
    scenario: DEFAULT_BOT_SCENARIO, lastStallDetail: null, stallDetailVersion: 0, online: true, stopped: false,
    safe: () => true, me: () => undefined, actors: () => [], sessionId: () => '', wearable: () => true, send: () => undefined,
  } as unknown as StallMarketHost;
  const market = new BotStallMarket(host, 0, new StallCoordinator());
  const picks = (market as any).pickItemsToSell() as { uid: string; price: number; currency: string }[];
  assert.deepEqual(picks.map(p => p.uid), ['sell']);
  const expected = needs.sellPrice(sell)!;
  assert.equal(picks[0].price, expected.price);
  assert.equal(picks[0].currency, expected.currency);
});
