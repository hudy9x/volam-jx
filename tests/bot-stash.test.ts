import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BAG_SIZE,
  C2S,
  DEFAULT_BOT_SCENARIO,
  ITEMS,
  QUALITY,
  STASH_SIZE,
  evaluateNeeds,
  upgradeGain,
  type Item,
  type StallDetailMsg,
} from '../packages/shared/src/index.js';
import {
  BOT_STASH_GAP_MS,
  BotStashManager,
  isBotStashCandidate,
  type BotStashHost,
} from '../tools/bots/runner/BotStash.js';
import {
  BotStallMarket,
  StallCoordinator,
  type StallMarketHost,
  type StallNeeds,
} from '../tools/bots/runner/BotStallMarket.js';

const BOOT_DEF = Object.values(ITEMS).find(d => d.kind === 'boot' && !d.gold)!.id;
const ARMOR_DEF = Object.values(ITEMS).find(d => d.kind === 'armor' && !d.gold)!.id;
const GOLD_DEF = Object.values(ITEMS).find(d => Boolean(d.gold))!.id;
const HORSE_DEF = Object.values(ITEMS).find(d => d.kind === 'horse')!.id;
const BOOK_DEF = Object.values(ITEMS).find(d => d.kind === 'book')!.id;

function makeBag(): (Item | null)[] {
  return Array(BAG_SIZE).fill(null);
}

function makeStash(): (Item | null)[] {
  return Array(STASH_SIZE).fill(null);
}

test('isBotStashCandidate phân biệt đúng vật phẩm cần cất và vật phẩm giữ lại hành trang', () => {
  const goodBoot: Item = { uid: 'g-boot', def: BOOT_DEF, q: QUALITY.magic, series: 2, magic: [['fastwalkrun_p', 32], ['fireres_p', 18, 1]] };
  const poorBoot: Item = { uid: 'p-boot', def: BOOT_DEF, q: QUALITY.magic, magic: [['fireres_p', 15]] };
  const fairArmor: Item = {
    uid: 'f-armor',
    def: ARMOR_DEF,
    q: QUALITY.magic,
    magic: [['fasthitrecover_v', 20], ['lifemax_v', 80, 1]],
  };
  const whiteArmor: Item = { uid: 'w-armor', def: ARMOR_DEF, q: QUALITY.normal };
  const goldItem: Item = { uid: 'gold-1', def: GOLD_DEF, q: QUALITY.gold };
  const horseItem: Item = { uid: 'horse-1', def: HORSE_DEF, q: QUALITY.normal };
  const bookItem: Item = { uid: 'book-1', def: BOOK_DEF, q: QUALITY.normal };
  const crystalItem: Item = { uid: 'cry-1', def: 'tu-thuytinh', q: QUALITY.normal };
  const vanlocToken: Item = { uid: 'vl-1', def: 'vanloc-lenh', q: QUALITY.normal };
  const hpPotion: Item = { uid: 'hp-1', def: 'potion-0-5', qty: 10 };
  const portalItem: Item = { uid: 'tp-1', def: 'townportal-forever' };
  const shxtItem: Item = { uid: 'shxt-1', def: 'shxt-piece', qty: 50 };

  assert.equal(isBotStashCandidate(goodBoot, ITEMS[BOOT_DEF]), true);
  assert.equal(isBotStashCandidate(goldItem, ITEMS[GOLD_DEF]), true);
  assert.equal(isBotStashCandidate(horseItem, ITEMS[HORSE_DEF]), true);
  assert.equal(isBotStashCandidate(bookItem, ITEMS[BOOK_DEF]), true);
  assert.equal(isBotStashCandidate(crystalItem, ITEMS['tu-thuytinh']), true);
  assert.equal(isBotStashCandidate(vanlocToken, ITEMS['vanloc-lenh']), true);

  assert.equal(isBotStashCandidate(poorBoot, ITEMS[BOOT_DEF]), false);
  assert.equal(isBotStashCandidate(fairArmor, ITEMS[ARMOR_DEF]), false);
  assert.equal(isBotStashCandidate(whiteArmor, ITEMS[ARMOR_DEF]), false);
  assert.equal(isBotStashCandidate(hpPotion, ITEMS['potion-0-5']), false);
  assert.equal(isBotStashCandidate(portalItem, ITEMS['townportal-forever']), false);
  assert.equal(isBotStashCandidate(shxtItem, ITEMS['shxt-piece']), false);

  // Bảo vệ vật phẩm Dã Tẩu đang cần và đồ giữ để mặc
  assert.equal(
    isBotStashCandidate(goodBoot, ITEMS[BOOT_DEF], { activeDaTauItemId: BOOT_DEF }),
    false,
  );
  assert.equal(
    isBotStashCandidate(goodBoot, ITEMS[BOOT_DEF], { shouldKeepForEquip: it => it.uid === 'g-boot' }),
    false,
  );
});

test('BotStashManager chỉ cất trong thành, tôn trọng trạng thái bày sạp, rương đầy và giới hạn nhịp < 30 msg/s', () => {
  let safe = false;
  let alive = true;
  let stalling = false;
  let stallEnabled = false;
  const bag = makeBag();
  const stash = makeStash();
  const sent: number[] = [];

  bag[0] = { uid: 'pot', def: 'potion-0-5', qty: 15 };
  bag[1] = { uid: 'good-1', def: BOOT_DEF, q: QUALITY.magic, series: 2, magic: [['fastwalkrun_p', 32], ['fireres_p', 18, 1]] };
  bag[2] = { uid: 'gold-1', def: GOLD_DEF, q: QUALITY.gold };

  const host: BotStashHost = {
    safe: () => safe,
    alive: () => alive,
    isStalling: () => stalling,
    bag: () => bag,
    stash: () => stash,
    stallEnabled: () => stallEnabled,
    activeDaTauItemId: () => null,
    shouldKeepForEquip: () => false,
    sendBagToStash: from => {
      sent.push(from);
      const it = bag[from];
      if (it) {
        const emptyIdx = stash.findIndex(s => !s);
        if (emptyIdx >= 0) {
          stash[emptyIdx] = it;
          bag[from] = null;
        }
      }
    },
  };

  const mgr = new BotStashManager(host);

  // Ngoài thành -> không cất
  assert.equal(mgr.update(1000), false);
  assert.deepEqual(sent, []);

  // Vào thành nhưng đang bày sạp -> không cất
  safe = true;
  stalling = true;
  assert.equal(mgr.update(1000), false);
  assert.deepEqual(sent, []);

  // Đóng sạp, bot không bật stallEnabled -> cất từng món theo nhịp BOT_STASH_GAP_MS
  stalling = false;
  assert.equal(mgr.update(1000), true);
  assert.deepEqual(sent, [1]);
  assert.equal(mgr.update(1100), false); // chưa đủ BOT_STASH_GAP_MS
  assert.equal(mgr.update(1000 + BOT_STASH_GAP_MS), true);
  assert.deepEqual(sent, [1, 2]);
  assert.equal(bag[0]?.uid, 'pot');

  // Bot có bật bày sạp: chỉ cất khi túi >= 75% số ô
  stallEnabled = true;
  bag[3] = { uid: 'cry', def: 'tu-thuytinh' };
  assert.equal(mgr.update(5000), false);

  for (let i = 10; i < 240; i++) bag[i] = { uid: `fill-${i}`, def: 'shxt-piece', qty: 1 };
  assert.equal(mgr.update(5000), true);
  assert.equal(sent.at(-1), 3);

  // Rương đầy -> không gửi lệnh
  for (let i = 0; i < stash.length; i++) {
    if (!stash[i]) stash[i] = { uid: `st-${i}`, def: 'shxt-piece', qty: 1 };
  }
  bag[4] = { uid: 'horse-extra', def: HORSE_DEF };
  assert.equal(mgr.update(10_000), false);

  // Kiểm tra giới hạn gói tin: tick liên tục 2.000 ms (mỗi 50 ms) với 30 món giá trị -> <= 6 gói
  const bagRate = makeBag();
  const stashRate = makeStash();
  for (let i = 0; i < 30; i++) {
    bagRate[i] = { uid: `rate-${i}`, def: 'tu-thuytinh' };
  }
  let rateSent = 0;
  const mgrRate = new BotStashManager({
    safe: () => true,
    alive: () => true,
    isStalling: () => false,
    bag: () => bagRate,
    stash: () => stashRate,
    stallEnabled: () => false,
    activeDaTauItemId: () => null,
    shouldKeepForEquip: () => false,
    sendBagToStash: from => {
      rateSent++;
      bagRate[from] = null;
    },
  });
  for (let t = 1000; t <= 3000; t += 50) mgrRate.update(t);
  assert.ok(rateSent <= 6 && rateSent >= 5, `Tốc độ gửi phải <= 6 gói / 2s (thực tế ${rateSent})`);
});

test('evaluateNeeds & upgradeGain ưu tiên đồ xanh Giám định cao hơn khi cùng Ngũ hành', () => {
  const fairBoot: Item = {
    uid: 'fair-boot',
    def: BOOT_DEF,
    q: QUALITY.magic,
    series: 1,
    magic: [['fastwalkrun_p', 20], ['lifemax_v', 40]],
  };
  const extremeBoot: Item = {
    uid: 'ext-boot',
    def: BOOT_DEF,
    q: QUALITY.magic,
    series: 1,
    magic: [['fastwalkrun_p', 40], ['fireres_p', 25, 1], ['lifemax_v', 150]],
  };
  const base = evaluateNeeds({ equip: {}, charSeries: 2, kind: 'external', level: 90 });
  const gainFair = upgradeGain({ equip: {}, charSeries: 2, kind: 'external', level: 90 }, fairBoot, 'boot', base);
  const gainExt = upgradeGain({ equip: {}, charSeries: 2, kind: 'external', level: 90 }, extremeBoot, 'boot', base);
  assert.ok(gainExt > gainFair, `Đồ Cực (${gainExt}) phải thắng đồ Khá (${gainFair})`);
});

test('BotStallMarket chỉ bày bán đồ xanh >= Xịn, tự rút rương ra 2 trang đầu & chỉ thu mua đồ >= Xịn khi ô đã có đồ xanh', () => {
  const fairArmor: Item = {
    uid: 'fair-armor',
    def: ARMOR_DEF,
    q: QUALITY.magic,
    magic: [['fasthitrecover_v', 20], ['lifemax_v', 80, 1]],
  };
  const goodBoot: Item = {
    uid: 'good-boot',
    def: BOOT_DEF,
    q: QUALITY.magic,
    series: 2,
    magic: [['fastwalkrun_p', 32], ['fireres_p', 18, 1]],
  };

  // 1) Bày bán: bỏ qua đồ xanh Khá, rút đồ xanh Xịn từ rương ra trang 0 rồi định giá + mở sạp
  const bag = makeBag();
  bag[0] = fairArmor;
  const stash = makeStash();
  stash[0] = goodBoot;
  const sent: Array<{ type: string; msg: any }> = [];
  const sc = {
    ...DEFAULT_BOT_SCENARIO,
    activities: { ...DEFAULT_BOT_SCENARIO.activities, sell: true },
    mail: { forceStallSeller: true, stallCities: [78] },
  };
  const needsSell: StallNeeds = {
    mode: 'earn',
    gainOf: () => null,
    keepForSelf: () => false,
    sellPrice: () => ({ currency: 'money', price: 25_000 }),
    maxPayMoney: () => 50_000,
    wealth: () => 100_000,
  };
  let mePos = { x: 1000, y: 1000 };
  let stallTitle = '';
  const sellHost: StallMarketHost = {
    name: 'seller_stash_bot',
    mapId: 78,
    bag,
    stash,
    equip: {},
    money: 50_000,
    knb: 0,
    levels: { 1: 1 },
    stats: { progress: { level: 80 } } as any,
    rand: () => 0,
    scenario: sc,
    lastStallDetail: null,
    stallDetailVersion: 0,
    online: true,
    stopped: false,
    safe: () => true,
    me: () => ({ id: 's1', x: mePos.x, y: mePos.y, hp: 1000, level: 80, faction: 'shaolin', mounted: false, stallTitle }),
    actors: () => [],
    sessionId: () => 's1',
    wearable: () => true,
    needs: needsSell,
    send: (type, msg) => {
      sent.push({ type, msg });
      if (type === C2S.stashToBag) {
        const it = stash[msg.from];
        stash[msg.from] = null;
        bag[1] = it;
      } else if (type === C2S.move) {
        mePos = { x: msg.x, y: msg.y };
      } else if (type === C2S.stallOpen) {
        stallTitle = msg.title || 'Shop';
      }
    },
  };
  const market = new BotStallMarket(sellHost, 0, new StallCoordinator());
  for (let t = 65_000; t <= 90_000; t += 400) market.update(t);

  const withdrawCmd = sent.find(s => s.type === C2S.stashToBag);
  assert.ok(withdrawCmd, 'Phải gửi C2S.stashToBag để rút đồ tốt từ rương');
  assert.deepEqual(withdrawCmd.msg, { from: 0, page: 0 });
  const priceCmds = sent.filter(s => s.type === C2S.stallPrice);
  assert.deepEqual(priceCmds.map(p => p.msg.uid), ['good-boot']);
  assert.ok(sent.some(s => s.type === C2S.stallOpen), 'Phải mở sạp sau khi rút & định giá');

  // 2) Thu mua: khi ô boot đã có đồ xanh, bỏ qua boot Khá và chỉ mua boot Xịn
  const curBoot: Item = { uid: 'cur-boot', def: BOOT_DEF, q: QUALITY.magic, magic: [['fastwalkrun_p', 20]] };
  const detail: StallDetailMsg = {
    charId: 'seller-2',
    name: 'seller2',
    title: 'Shop',
    mapId: 78,
    open: true,
    items: [
      { uid: 'stall-fair', def: BOOT_DEF, q: QUALITY.magic, magic: [['fastwalkrun_p', 20], ['lifemax_v', 40]] },
      goodBoot,
    ],
    prices: {
      'stall-fair': { price: 10_000, currency: 'money' },
      'good-boot': { price: 20_000, currency: 'money' },
    },
  };
  const buyHost: StallMarketHost = {
    ...sellHost,
    equip: { boot: curBoot },
    needs: {
      mode: 'shop',
      gainOf: it => ({ slot: 'boot', gain: it.uid === 'stall-fair' ? 0.05 : 0.08 }),
      keepForSelf: () => false,
      sellPrice: () => ({ currency: 'money', price: 20_000 }),
      maxPayMoney: () => 100_000,
      wealth: () => 100_000,
    },
  };
  const buyMarket = new BotStallMarket(buyHost, 0, new StallCoordinator());
  // Kiểm tra trường hợp chỉ có món Khá trên sạp -> không mua
  const fairOnlyDetail: StallDetailMsg = {
    ...detail,
    items: [detail.items[0]],
  };
  assert.equal((buyMarket as any).pickNeededFromStall(fairOnlyDetail, buyHost.needs!), null);
  // Có món Xịn -> mua món Xịn
  const pick = (buyMarket as any).pickNeededFromStall(detail, buyHost.needs!);
  assert.equal(pick?.uid, 'good-boot');
});
