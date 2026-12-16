import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AutoPlay, C2S, DEFAULT_BOT_SCENARIO, ITEMS, LAM_THUY_TINH_ID, QUALITY, TAYTUY_MAP_ID, TINH_HONG_ID,
  bestSlotFor, createGold, createItem, evaluateNeeds, resolveBotFactionProfile, resolveBotStage, upgradeGain,
  type AutoHost, type BotScenario, type Item,
} from '@vltk/shared';
import { BotClient, type RunStats } from '../tools/bots/runner/BotClient.ts';
import { BotNeeds, MIN_GAIN, type NeedsHost } from '../tools/bots/runner/BotNeeds.ts';
import { BOT_SHOP_RESERVE_MONEY, BotProgression, tierSkillsForFaction } from '../tools/bots/runner/BotProgression.ts';
import { EconomyTracker, setEconomyTracker } from '../tools/bots/runner/EconomyTracker.ts';

setEconomyTracker(new EconomyTracker(null));

const MASTERED = Object.fromEntries(tierSkillsForFaction('shaolin', 90).map(id => [id, 20]));
const blue = (uid: string, def: string, magic: Item['magic'], series = 2): Item => ({ uid, def, q: QUALITY.magic, series, magic });

test('evaluateNeeds: nhận biết đồ trắng yếu so với level và tự chọn đồ bậc cao hơn trong túi', () => {
  const weakWeapon = createItem(ITEMS['melee-1-1']!, 'w-lv1');
  const strongWeapon = createItem(ITEMS['melee-1-8']!, 'w-lv8');
  const weakArmor = createItem(ITEMS['armor-0-1']!, 'a-lv1');
  const strongArmor = createItem(ITEMS['armor-0-8']!, 'a-lv8');

  const baseInput = {
    equip: { weapon: weakWeapon, armor: weakArmor },
    charSeries: 0,
    kind: 'external' as const,
    level: 75,
    faction: 'tianwang',
  };
  const weaponGain = upgradeGain(baseInput, strongWeapon, 'weapon');
  const armorGain = upgradeGain(baseInput, strongArmor, 'armor');
  assert.ok(weaponGain >= MIN_GAIN, `weaponGain=${weaponGain}`);
  assert.ok(armorGain >= MIN_GAIN, `armorGain=${armorGain}`);

  const host: NeedsHost = {
    name: 'bot_lv75',
    equip: { weapon: weakWeapon, armor: weakArmor },
    bag: [strongArmor, strongWeapon],
    money: 50_000,
    knb: 0,
    levels: {},
    stats: { progress: { level: 75 } } as any,
    rand: () => 0,
    me: () => ({ level: 75, faction: 'tianwang', hp: 1000 }),
    profileDecision: () => null,
    charSeries: () => 0,
    wearable: () => true,
    grinding: () => true,
  };
  const needs = new BotNeeds(host);
  const pick = needs.bestEquipFromBag();
  assert.ok(pick);
  assert.equal(pick?.slot, 'weapon');
  assert.equal(pick?.index, 1);
});

test('evaluateNeeds: khớp tài liệu blue-item-rare-attributes (ngoại công, nội công theo phái, giày tốc chạy)', () => {
  const coldExt = blue('w1', 'melee-0-10', [['addcolddamage_v', 80]], 2);
  const fireExt = blue('w2', 'melee-0-10', [['addfiredamage_v', 80]], 3);
  const extBase = { equip: {}, charSeries: 2, kind: 'external' as const, level: 90 };
  assert.ok(bestSlotFor(extBase, coldExt)!.gain > bestSlotFor(extBase, fireExt)!.gain);

  // Ngũ Độc ưu tiên Độc sát nội công; Nga Mi ưu tiên Băng sát nội công.
  const poisonWeapon = blue('wp', 'melee-0-10', [['addpoisonmagic_v', 45]], 1);
  const coldMagicWeapon = blue('wc', 'melee-0-10', [['addcoldmagic_v', 180]], 2);
  assert.ok(
    bestSlotFor({ equip: {}, charSeries: 1, kind: 'internal', level: 90, faction: 'wudu' }, poisonWeapon)!.gain
    > bestSlotFor({ equip: {}, charSeries: 1, kind: 'internal', level: 90, faction: 'wudu' }, coldMagicWeapon)!.gain,
  );
  assert.ok(
    bestSlotFor({ equip: {}, charSeries: 2, kind: 'internal', level: 90, faction: 'emei' }, coldMagicWeapon)!.gain
    > bestSlotFor({ equip: {}, charSeries: 2, kind: 'internal', level: 90, faction: 'emei' }, poisonWeapon)!.gain,
  );

  // Giày không tốc chạy dù dòng ẩn đẹp vẫn bị chấm thấp hơn giày có tốc chạy 35%.
  const noRunBoot = blue('b1', 'boot-0-10', [['lifemax_v', 200], ['physicsres_p', 25]], 3);
  const fastBoot = blue('b2', 'boot-0-10', [['fastwalkrun_p', 35]], 3);
  const bootBase = { equip: {}, charSeries: 3, kind: 'external' as const, level: 90 };
  assert.ok(bestSlotFor(bootBase, fastBoot)!.gain > bestSlotFor(bootBase, noRunBoot)!.gain);
});

test('evaluateNeeds & BotNeeds: ưu tiên giữ/mặc Hoàng Kim cổ điển Kim Phong, chỉ thay khi đồ xanh vượt trội dòng ẩn sáng', () => {
  const kpArmor = createGold(ITEMS['gold-178']!, 'kp-armor', 5, () => 0.5);
  const kpHelm = createGold(ITEMS['gold-177']!, 'kp-helm', 5, () => 0.5);
  const kpBelt = createGold(ITEMS['gold-181']!, 'kp-belt', 5, () => 0.5);

  const midGreenArmor = blue('g-mid', 'armor-0-8', [['lifemax_v', 120]], 0);
  const godGreenArmor = blue(
    'g-god',
    'armor-0-10',
    [['fasthitrecover_v', 40], ['physicsres_p', 25, 1], ['lifemax_v', 200], ['freezetimereduce_p', 40, 1]],
    2,
  );
  // charSeries = 0 (Kim) + kpHelm (series 2) kích sáng dòng ẩn cho áo Thủy (series 2) và không làm tắt dây chuyền.
  const input = {
    equip: { armor: kpArmor, helm: kpHelm, belt: kpBelt },
    charSeries: 0,
    kind: 'external' as const,
    level: 90,
    faction: 'shaolin',
  };

  assert.ok(upgradeGain(input, midGreenArmor, 'armor') < 0, 'Đồ xanh tầm trung không được thắng áo Kim Phong');
  assert.ok(upgradeGain(input, godGreenArmor, 'armor') > 0, 'Đồ xanh dòng hiện chuẩn + dòng ẩn sáng vượt trội phải thắng áo Kim Phong');

  const needs = new BotNeeds({
    name: 'bot_kp',
    equip: { armor: godGreenArmor },
    bag: [],
    money: 50_000,
    knb: 0,
    levels: MASTERED,
    stats: { progress: { level: 90 } } as any,
    rand: () => 0,
    me: () => ({ level: 90, faction: 'shaolin', hp: 1000 }),
    profileDecision: () => null,
    charSeries: () => 0,
    wearable: () => true,
    grinding: () => true,
  });
  assert.equal(needs.keepForSelf(kpArmor), true, 'Luôn giữ đồ Hoàng Kim cổ điển');
});

test('evaluateNeeds: đồ May mắn chỉ ưu tiên khi purpose = boss_hunt, không ưu tiên khi combat', () => {
  // Thủy (2) sinh Mộc (1) -> luckRing (series 1) sáng dòng ẩn khi charSeries = 2.
  // Hỏa (3) sinh Thổ (4) -> resRing (series 4) sáng dòng ẩn khi amulet có series = 3.
  const luckRing = blue('r-luck', 'ring-0-10', [['lifemax_v', 50], ['lucky_v', 10, 1]], 1);
  const resRing = blue('r-res', 'ring-0-10', [['lifemax_v', 180], ['coldres_p', 25, 1]], 4);
  const fireAmulet = blue('am-fire', 'amulet-0-10', [['allres_p', 10]], 3);

  const combatBase = { equip: { amulet: fireAmulet }, charSeries: 2, kind: 'external' as const, level: 90, purpose: 'combat' as const };
  assert.ok(bestSlotFor(combatBase, resRing)!.gain > bestSlotFor(combatBase, luckRing)!.gain);

  const huntBase = { ...combatBase, purpose: 'boss_hunt' as const };
  assert.ok(bestSlotFor(huntBase, luckRing)!.gain > bestSlotFor(huntBase, resRing)!.gain);
});

test('BotProgression: tự mở Lễ bao Kim Phong khi đủ ô trống & tự nâng cấp đồ Thợ Rèn khi yếu so với level', () => {
  const sent: { type: string; msg: any }[] = [];
  const weakWeapon = createItem(ITEMS['melee-4-1']!, 'w-lv1');
  const bag: (Item | null)[] = Array(60).fill(null);
  bag[0] = createItem(ITEMS['lebao-kimphong']!, 'box-kp');

  const bot: any = {
    name: 'bot_prog_1',
    online: true,
    stopped: false,
    money: 100_000,
    bag,
    equip: { weapon: weakWeapon },
    levels: {},
    stats: { series: 'kim', progress: { level: 75, potentialPoints: 0, skillPoints: 0 } },
    currentActivityState: null,
    me: () => ({ hp: 1000, level: 75, faction: 'tianwang', gender: 'male' }),
    safe: () => true,
    host: { wearable: () => true },
    send: (type: string, msg: any) => sent.push({ type, msg }),
  };

  const prog = new BotProgression(bot);
  assert.equal(prog.update(1000), true);
  assert.equal(sent.at(-1)?.type, C2S.use);
  assert.equal(sent.at(-1)?.msg.index, 0);

  // Bỏ Lễ bao, kiểm tra nâng cấp vũ khí yếu cấp 1 ở Thợ Rèn khi nhân vật cấp 75
  bag[0] = null;
  assert.equal(prog.update(3000), true);
  assert.equal(sent.at(-1)?.type, C2S.buy);
  const boughtDef = ITEMS[sent.at(-1)?.msg.item];
  assert.ok(boughtDef && boughtDef.level >= 6, `Kỳ vọng mua vũ khí cấp cao hơn, nhận ${boughtDef?.id}`);
  assert.ok(bot.money - boughtDef.price >= BOT_SHOP_RESERVE_MONEY || boughtDef.price <= bot.money - BOT_SHOP_RESERVE_MONEY);
});

test('AutoPlay.sellJunk: không bán mất đồ nâng cấp nhờ shouldKeepEquip', () => {
  const sold: number[] = [];
  const upgradeArmor = blue('up-armor', 'armor-0-8', [['fasthitrecover_v', 40], ['lifemax_v', 200]], 0);
  const junkArmor = blue('jk-armor', 'armor-0-2', [['staminamax_v', 10]], 0);
  const bag: (Item | null)[] = [upgradeArmor, junkArmor];

  const host: AutoHost = {
    now: () => 50_000,
    self: () => ({ id: 'me', x: 100, y: 100, isSelf: true, state: { kind: 'player', name: 'me', hp: 1000, maxHp: 1000, mp: 500, maxMp: 500, level: 80 } }),
    actors: () => [],
    drops: () => [],
    bag: () => bag,
    money: () => 50_000,
    safe: () => true,
    learned: () => [],
    learnedSkills: () => [],
    keys: () => [],
    left: () => 1,
    aura: () => -1,
    cooldown: () => 0,
    wearable: () => true,
    move: () => undefined,
    cast: () => undefined,
    use: () => undefined,
    pickup: () => undefined,
    sell: i => sold.push(i),
    sellBatch: idx => sold.push(...idx),
    buy: () => undefined,
    goTown: () => undefined,
    train: () => undefined,
    shouldKeepEquip: it => it.uid === 'up-armor',
    notice: () => undefined,
    stop: () => undefined,
  };

  const auto = new AutoPlay(host);
  auto.start();
  auto.update(50_000, { ...DEFAULT_BOT_SCENARIO.auto, autoSellBlue: true, autoKeepValuable: false });
  assert.deepEqual(sold, [1], 'Chỉ bán món rác [1], giữ lại món nâng cấp [0]');
});

test('BotClient.autoSettings: tự bật autoLuckElixir khi săn Boss Sát Thủ hoặc luyện công cấp >= 50 đủ tiền', () => {
  const run: RunStats = { orders: 0, dropped: 0, deaths: 0, rejoins: 0, transfers: 0, errors: 0, lastError: '' };
  const sc: BotScenario = {
    ...DEFAULT_BOT_SCENARIO,
    activities: { ...DEFAULT_BOT_SCENARIO.activities, grind: true },
    auto: { ...DEFAULT_BOT_SCENARIO.auto, autoLuckElixir: false, autoSatThu: false },
  };
  const client = new BotClient({ username: 'botfixed_221', token: 't', charId: 'c1', mapId: 53 }, sc, () => 0, run);
  client.levels = MASTERED;
  client.me = () => ({ id: 'me', kind: 'player', name: 'bot', hp: 1000, level: 85, faction: 'shaolin' });

  // 1. Nghèo & không săn boss -> tắt
  client.money = 10_000;
  client.stats = { progress: { level: 85, potentialPoints: 0, skillPoints: 0 } } as any;
  assert.equal(client.autoSettings.autoLuckElixir, false);

  // 2. Luyện công cấp >= 50 và đủ 50k -> tự bật
  client.money = 60_000;
  assert.equal(client.autoSettings.autoLuckElixir, true);

  // 3. Săn Boss Sát Thủ và có >= 25k -> tự bật
  sc.auto.autoSatThu = true;
  client.money = 30_000;
  assert.equal(client.autoSettings.autoLuckElixir, true);
});

test('faction-profiles & resolveBotStage: 12 phái luyện ngoại công giai đoạn < 90 và giữ stage=train tới khi 9x đạt cấp 20', () => {
  const expectedTrainRoutes: Record<string, string[]> = {
    shaolin: ['fist'],
    tianwang: ['spear', 'blade', 'hammer'],
    wudu: ['blade'],
    tangmen: ['dart', 'crossbow'],
    emei: ['sword'],
    cuiyan: ['blade'],
    gaibang: ['staff'],
    tianren: ['spear'],
    kunlun: ['blade'],
    huashan: ['sword'],
    vuhontang: ['blade'],
    xiaoyao: ['sword'],
  };
  for (const [faction, allowed] of Object.entries(expectedTrainRoutes)) {
    const d = resolveBotFactionProfile({ faction, level: 45, botName: `bot_${faction}` });
    assert.ok(d, `Thiếu profile cho ${faction}`);
    assert.equal(d.stage, 'train', `${faction} lv45 phải là train`);
    assert.ok(allowed.includes(d.routeId ?? ''), `${faction} lv45 chọn ${d.routeId}, kỳ vọng trong ${allowed.join(',')}`);
  }
  // Cấp 95 nhưng chiêu 9x Nga Mi (#328) mới cấp 10 < 20 -> vẫn stage='train'
  assert.equal(resolveBotStage('emei', 95, { 328: 10 }), 'train');
  // Đạt cấp 20 chiêu 9x -> stage='mastered'
  assert.equal(resolveBotStage('emei', 95, { 328: 20 }), 'mastered');
});

test('evaluateNeeds: giai đoạn train ngoại công ưu tiên vũ khí hệ Thủy (tốc đánh + băng sát + hút NL/SL) và giữ đồ build đích', () => {
  const waterSword = blue('w-water', 'melee-0-8', [['attackspeed_v', 20], ['addcolddamage_v', 70, 1], ['stealmanaenhance_p', 5]], 2);
  const fireSword = blue('w-fire', 'melee-0-8', [['attackspeed_v', 20], ['addcolddamage_v', 70, 1], ['stealmanaenhance_p', 5]], 3);
  const trainInput = { equip: {}, charSeries: 0, kind: 'external' as const, level: 65, stage: 'train' as const };
  assert.ok(
    bestSlotFor(trainInput, waterSword)!.gain > bestSlotFor(trainInput, fireSword)!.gain,
    'Vũ khí hệ Thủy phải được ưu tiên hơn hệ khác ở giai đoạn train',
  );

  // Bot Nga Mi đang giai đoạn train (kiếm) nhưng targetRouteId='palm' -> vẫn giữ đồ cực phẩm nội công Băng sát
  const endgamePalmWeapon = blue('w-palm', 'melee-0-10', [['addcoldmagic_v', 190], ['allskill_v', 2]], 2);
  const needs = new BotNeeds({
    name: 'bot_emei_palm',
    equip: { weapon: createItem(ITEMS['melee-0-8']!, 'cur-w') },
    bag: [],
    money: 50_000,
    knb: 0,
    levels: { 328: 10 },
    stats: { progress: { level: 92 } } as any,
    rand: () => 0,
    me: () => ({ level: 92, faction: 'emei', hp: 1000 }),
    profileDecision: () => ({
      phase: { minLevel: 1, maxLevel: 89, routes: ['sword'], mainSkills: [], autoRotate: true, mountMode: 'auto', weaponMode: 'auto' },
      routeId: 'sword',
      targetRouteId: 'palm',
      stage: 'train',
      mainSkills: [],
      autoRotate: true,
      mountMode: 'auto',
      weaponMode: 'auto',
    }),
    charSeries: () => 2,
    wearable: () => true,
    grinding: () => true,
  });
  assert.equal(needs.keepForSelf(endgamePalmWeapon), true, 'Phải giữ lại đồ cực phẩm cho build đích khi đang train');
});

test('BotProgression: đạt mốc 9x cấp 20 tự lên Đảo Tẩy Tủy (miễn phí -> Tinh Hồng Bảo Thạch) và tẩy/cộng điểm theo targetRoute', () => {
  const sent: { type: string; msg: any }[] = [];
  const bag: (Item | null)[] = Array(60).fill(null);
  const targetDecision = {
    phase: { minLevel: 90, maxLevel: 200, routes: ['sword', 'palm'], mainSkills: [], autoRotate: true, mountMode: 'auto' as const, weaponMode: 'auto' as const },
    routeId: 'palm',
    targetRouteId: 'palm',
    stage: 'mastered' as const,
    mainSkills: [],
    autoRotate: true,
    mountMode: 'auto' as const,
    weaponMode: 'auto' as const,
  };
  const bot: any = {
    name: 'bot_respec_emei',
    online: true,
    stopped: false,
    mapId: 78,
    money: 1_000_000,
    bag,
    equip: {},
    levels: { 328: 20 }, // 328 là nhánh sword, khác targetRouteId 'palm'
    stats: { series: 'thuy', tayTuyFreeUsed: false, tayTuyMode: null, progress: { level: 95, potentialPoints: 0, skillPoints: 0 } },
    currentActivityState: null,
    me: () => ({ hp: 1000, level: 95, faction: 'emei', gender: 'female' }),
    safe: () => true,
    profileDecision: () => targetDecision,
    host: { wearable: () => true },
    send: (type: string, msg: any) => sent.push({ type, msg }),
  };

  const prog = new BotProgression(bot);
  // 1. Chưa dùng lượt miễn phí -> vào đảo bằng free
  assert.equal(prog.update(1000), true);
  assert.deepEqual(sent.at(-1), { type: C2S.tayTuy, msg: { op: 'enter', mode: 'free' } });

  // 2. Giả lập đã dùng lượt miễn phí -> mua Tinh Hồng Bảo Thạch & Thủy Tinh rồi vào đảo bằng 'both'
  const progPaid = new BotProgression(bot);
  bot.stats.tayTuyFreeUsed = true;
  assert.equal(progPaid.update(3000), true);
  assert.deepEqual(sent.at(-1), { type: C2S.buy, msg: { item: TINH_HONG_ID, count: 6 } });

  bag[0] = { uid: 'th', def: TINH_HONG_ID, qty: 6 };
  assert.equal(progPaid.update(5000), true);
  assert.deepEqual(sent.at(-1), { type: C2S.buy, msg: { item: LAM_THUY_TINH_ID, count: 3 } });

  bag[1] = { uid: 'tt', def: LAM_THUY_TINH_ID, qty: 3 };
  assert.equal(progPaid.update(7000), true);
  assert.deepEqual(sent.at(-1), { type: C2S.tayTuy, msg: { op: 'enter', mode: 'both' } });

  // 3. Lên Đảo Tẩy Tủy (map 242): wash skills -> wash potential -> suggest skills/potential -> leave
  bot.mapId = TAYTUY_MAP_ID;
  bot.stats.tayTuyMode = 'both';
  assert.equal(progPaid.update(9000), true);
  assert.deepEqual(sent.at(-1), { type: C2S.tayTuy, msg: { op: 'wash', what: 'skills' } });

  bot.stats.progress.skillPoints = 94;
  bot.levels = { 328: 20, 80: 0 };
  assert.equal(progPaid.update(11_000), true);
  assert.deepEqual(sent.at(-1), { type: C2S.tayTuy, msg: { op: 'wash', what: 'potential' } });

  bot.stats.progress.potentialPoints = 470;
  assert.equal(progPaid.update(13_000), true);
  assert.deepEqual(sent.at(-1), { type: C2S.suggest, msg: { kind: 'skills', route: 'palm' } });

  bot.stats.progress.skillPoints = 0;
  assert.equal(progPaid.update(15_000), true);
  assert.deepEqual(sent.at(-1), { type: C2S.suggest, msg: { kind: 'potential', route: 'palm' } });

  bot.stats.progress.potentialPoints = 0;
  assert.equal(progPaid.update(17_000), true);
  assert.deepEqual(sent.at(-1), { type: C2S.tayTuy, msg: { op: 'leave' } });
});
