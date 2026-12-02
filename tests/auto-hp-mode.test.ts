import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AutoPlay,
  DEFAULT_AUTO,
  ITEMS,
  POTION_BURST_GAP_MS,
  POTION_PULSE_MS,
  normalizeAuto,
  potionMs,
  type AutoActor,
  type AutoActorState,
  type AutoHost,
  type Item,
} from '../packages/shared/src/index.js';
import { drinkPotion, updatePotions } from '../apps/server/src/world/systems/potions.js';
import type { Sim } from '../apps/server/src/world/entity.js';
import type { World } from '../apps/server/src/world/World.js';

function potionRig() {
  const self: AutoActor & { state: AutoActorState } = {
    id: 'self',
    x: 0,
    y: 0,
    isSelf: true,
    state: {
      kind: 'player',
      level: 100,
      hp: 10000,
      maxHp: 10000,
      mp: 5000,
      maxMp: 5000,
      boss: 0,
      sprite: '',
    },
  };
  const bag: (Item | null)[] = [
    { uid: 'hp-1', def: 'potion-0-5', qty: 50 },
    { uid: 'mp-1', def: 'potion-1-5', qty: 50 },
  ];
  const uses: { at: number; index: number; def: string }[] = [];
  const host: AutoHost = {
    learnedSkills: () => [],
    aura: () => {},
    self: () => self,
    actors: () => [],
    safe: () => false,
    skillAt: () => null,
    usable: id => id === 1,
    ready: () => true,
    cost: () => 0,
    range: () => 100,
    melee: () => true,
    cast: () => {},
    move: () => {},
    bag: () => bag,
    money: () => 100000,
    use: index => {
      const it = bag[index];
      if (!it) return;
      uses.push({ at: currentNow, index, def: it.def });
      if ((it.qty ?? 1) > 1) it.qty = (it.qty ?? 1) - 1;
      else bag[index] = null;
    },
    sell: () => {},
    buy: () => {},
    wearable: () => false,
    drops: () => [],
    pickup: () => {},
    train: () => {},
    goTown: () => {},
    respawn: () => {},
    notice: () => {},
    stop: () => {},
  };
  let currentNow = 0;
  const auto = new AutoPlay(host);
  const step = (now: number, opts = { ...DEFAULT_AUTO, autoBuff: false, autoBuyPotion: false, autoHp: 50, autoMp: 20 }) => {
    currentNow = now;
    auto.update(now, opts);
  };
  return { auto, self, bag, uses, step };
}

test('normalizeAuto handles autoHpMode and autoHpBurstCount bounds', () => {
  assert.equal(DEFAULT_AUTO.autoHpMode, 'normal');
  assert.equal(DEFAULT_AUTO.autoHpBurstCount, 2);

  const valid = normalizeAuto({ autoHpMode: 'burst', autoHpBurstCount: 3 });
  assert.equal(valid.autoHpMode, 'burst');
  assert.equal(valid.autoHpBurstCount, 3);

  const clampedLow = normalizeAuto({ autoHpMode: 'invalid', autoHpBurstCount: 1 });
  assert.equal(clampedLow.autoHpMode, 'normal');
  assert.equal(clampedLow.autoHpBurstCount, 2);

  const clampedHigh = normalizeAuto({ autoHpMode: 'burst', autoHpBurstCount: 99 });
  assert.equal(clampedHigh.autoHpMode, 'burst');
  assert.equal(clampedHigh.autoHpBurstCount, 3);
});

test('mode 1 (normal) drinks 1 potion per cycle and keeps rush under half threshold', () => {
  const r = potionRig();
  const opts = {
    ...DEFAULT_AUTO,
    autoBuff: false,
    autoBuyPotion: false,
    autoHp: 60,
    autoHpMode: 'normal' as const,
    autoHpBurstCount: 3,
    autoMp: 0,
  };
  const pumpMs = potionMs(ITEMS['potion-0-5']); // (10 - 1) * 200 = 1800ms
  r.auto.start();

  // HP 40% (< 60%, >= 30%): chi uong 1 binh, khong burst them du HP van 40%
  r.self.state.hp = 4000;
  for (let t = 1000; t <= 2800; t += 50) r.step(t, opts);
  assert.equal(r.uses.length, 1);

  // Sau khi het thoi gian bom (1000 + 1800 + 300 = 3100ms): uong binh thu 2
  r.step(3100, opts);
  assert.equal(r.uses.length, 2);

  // HP tut duoi nua nguong (< 30%): van kich hoat rush cach 500ms
  r.self.state.hp = 2000;
  r.step(3550, opts);
  assert.equal(r.uses.length, 2);
  r.step(3600, opts);
  assert.equal(r.uses.length, 3);
  assert.ok(pumpMs > 0);
});

test('mode 2 (burst) drinks 2 or 3 HP potions at 150ms gap, stops on recovery or cap, and stays < 30 msg/s', () => {
  // Burst = 3
  const r = potionRig();
  const opts3 = {
    ...DEFAULT_AUTO,
    autoBuff: false,
    autoBuyPotion: false,
    autoHp: 60,
    autoHpMode: 'burst' as const,
    autoHpBurstCount: 3,
    autoMp: 50,
  };
  r.auto.start();
  r.self.state.hp = 4500; // 45% (< 60%, >= 30%)
  for (let t = 1000; t <= 2000; t += 50) r.step(t, opts3);

  assert.equal(r.uses.length, 3);
  assert.deepEqual(
    r.uses.map(u => u.at),
    [1000, 1000 + POTION_BURST_GAP_MS, 1000 + POTION_BURST_GAP_MS * 2],
  );

  // Cho het dot bom cu (1300 + 1800 + 300 = 3400ms) moi mo dot burst moi
  r.step(3350, opts3);
  assert.equal(r.uses.length, 3);
  r.step(3400, opts3);
  assert.equal(r.uses.length, 4);

  // Neu mau hoi len dat nguong ngay sau binh dau dot moi -> dung, khong uong them binh 2/3
  r.self.state.hp = 6500;
  r.step(3550, opts3);
  r.step(3700, opts3);
  assert.equal(r.uses.length, 4);

  // Burst = 2 va kiem tra MP khong bi burst, dong thoi kiem tra <= 5 lenh trong 1000ms (< 30 msg/s)
  const r2 = potionRig();
  const opts2 = { ...opts3, autoHpBurstCount: 2, autoMp: 50 };
  r2.auto.start();
  r2.self.state.hp = 1000; // 10% (kich hoat ca burst lan rush)
  r2.self.state.mp = 1500; // 30% (< 50%, >= 25%: khong rush, chi 1 binh)
  for (let t = 1000; t < 2000; t += 50) r2.step(t, opts2);
  const hpUses = r2.uses.filter(u => u.def === 'potion-0-5');
  const mpUses = r2.uses.filter(u => u.def === 'potion-1-5');
  assert.equal(mpUses.length, 1, 'MP must stay 1 potion per cycle');
  assert.ok(hpUses.length >= 2 && hpUses.length <= 4, `HP uses in 1s=${hpUses.length}`);
  assert.ok(r2.uses.length < 30, `Total uses in 1s (${r2.uses.length}) must stay well below 30 msg/s`);
});

test('server drinkPotion stacks 3 concurrent pumps in burst mode for 3x heal per pulse', () => {
  const sim = {
    id: 'p1',
    hp: 1000,
    mp: 1000,
    a: { maxHp: 20000, maxMp: 5000 },
    combat: { bag: [] },
  } as unknown as Sim;
  const world = { now: Date.now() } as World;
  const def = ITEMS['potion-0-5']; // 500 HP * 10 pulses

  drinkPotion(sim, def);
  drinkPotion(sim, def);
  drinkPotion(sim, def);

  // Ngay khi uong 3 binh: moi binh bom ngay 1 pulse (3 * 500 = 1500)
  assert.equal(sim.hp, 1000 + 1500);
  assert.equal(sim.potions?.length, 3);

  // Sau 1 nhip POTION_PULSE_MS: ca 3 pump cung cong them 1500
  world.now += POTION_PULSE_MS + 50;
  updatePotions(world, sim);
  assert.equal(sim.hp, 1000 + 3000);
});
