import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BAG_SIZE,
  ITEMS,
  QUALITY,
  STASH_SIZE,
  type Item,
} from '../packages/shared/src/index.js';
import {
  BOT_STASH_GAP_MS,
  BotStashManager,
  isBotStashCandidate,
  type BotStashHost,
} from '../tools/bots/runner/BotStash.js';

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
  const goodBoot: Item = { uid: 'g-boot', def: BOOT_DEF, q: QUALITY.magic, magic: [['fastwalkrun_p', 40]] };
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
  bag[1] = { uid: 'good-1', def: BOOT_DEF, q: QUALITY.magic, magic: [['fastwalkrun_p', 40]] };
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
