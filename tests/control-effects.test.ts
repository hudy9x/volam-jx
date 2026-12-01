import assert from 'node:assert/strict';
import test from 'node:test';
import { Actor } from '../apps/server/src/net/schema.js';
import { makeSim } from '../apps/server/src/world/entity.js';
import { applyHit } from '../apps/server/src/world/systems/combat.js';
import { applyHitEffects, updateEffects } from '../apps/server/src/world/systems/effects.js';
import { addState, expireStates } from '../apps/server/src/world/systems/status.js';
import { SkillEngine } from '../packages/shared/src/skills/engine/SkillEngine.js';
import type { World } from '../apps/server/src/world/World.js';

for (const kind of ['player', 'monster'] as const) {
  test(`${kind}: flinch interrupts casting and queued commands, preserving combat target`, () => {
    const a = new Actor(); a.hp = 100; a.attackTarget = 'enemy';
    const sim = makeSim(kind, kind, a, 'kim', 100);
    sim.castUntil = 5000; sim.path = [{x: 10, y: 0}];
    sim.pending = {skill: 1} as typeof sim.pending;
    let interrupted = '';
    const w = {now: 1000, events: [], engine: {interrupt(id: string) {interrupted = id;}}} as unknown as World;
    applyHitEffects(w, sim, sim, {stunMs: 0, slowMs: 0, poison: null, hurtMs: 200});
    assert.equal(interrupted, kind); assert.equal(sim.castUntil, 1200);
    assert.equal(sim.a.anim, 'hurt'); assert.equal(sim.a.actionMs, 200);
    assert.equal(sim.pending, null); assert.deepEqual(sim.path, []);
    assert.equal(sim.a.attackTarget, 'enemy');
    w.now = 1050;
    applyHitEffects(w, sim, sim, {stunMs: 800, slowMs: 0, poison: null, hurtMs: 100});
    assert.equal(sim.castUntil, 1850, 'hurt must not shorten a stun');
    assert.equal(sim.a.ctl & 1, 1);
  });
  test(`${kind}: poison ticks and expires with synced control flag`, () => {
    const a = new Actor(); a.hp = 100;
    const sim = makeSim(kind, kind, a, 'kim', 100);
    const w = {now: 1000, events: [], sims: new Map([[kind, sim]])} as unknown as World;
    applyHitEffects(w, sim, sim, {stunMs: 0, slowMs: 0, hurtMs: 0, poison: {tick: 10, periodMs: 100, totalMs: 300}});
    assert.equal(a.ctl, 4);
    let damage = 0; w.now = 1300; updateEffects(w, sim, (_, n) => {damage += n;});
    assert.equal(damage, 30); assert.equal(a.ctl, 0);
  });
}

test('engine interrupts pending cast, retaining released work and held aura', () => {
  const e = new SkillEngine({now: () => 1000} as any) as any;
  const fired: string[] = [];
  e.auras.set('caster', {s: {id: 1}, level: 1, next: 5000});
  e.timers = [{at: 2000, owner: 'caster', casting: true, run: () => fired.push('cast')},
    {at: 2000, owner: 'caster', run: () => fired.push('released')},
    {at: 2000, owner: 'other', casting: true, run: () => fired.push('other')}];
  e.missiles = [{mid: 1}];
  e.interrupt('caster');
  assert.equal(e.timers.length, 2); assert.equal(e.auras.size, 1); assert.equal(e.missiles.length, 1);
  e.cancel('caster'); assert.equal(e.timers.length, 1); assert.equal(e.auras.size, 0);
});

test('a hit interrupts a cast even when both timers are due in the same tick', () => {
  const e = new SkillEngine({now: () => 2000} as any) as any;
  const fired: string[] = [];
  e.timers = [{at: 1900, owner: 'enemy', run: () => {fired.push('hit'); e.interrupt('caster');}},
    {at: 2000, owner: 'caster', casting: true, run: () => fired.push('cast')}];
  e.update(); assert.deepEqual(fired, ['hit']);
});

for (const kind of ['player', 'monster'] as const) {
  test(`${kind}: a real pending cast emits no missile after flinch and can cast again`, async () => {
    const {monsterCombat, getSkill} = await import('../packages/shared/src/index.js');
    const a = new Actor(); Object.assign(a, {hp: 100, maxHp: 100, mounted: false});
    const sim = makeSim('caster', kind, a, 'kim', 100); sim.mp = 1e9; sim.skills.set(14, 1);
    const events: any[] = [];
    const w = {now: 1000, events, sims: new Map([[sim.id, sim]])} as unknown as World;
    const engine = new SkillEngine({now: () => w.now, random: () => .5,
      get: id => id === sim.id ? sim : undefined, combatants: () => [sim], hostile: () => false, friendly: () => true,
      stats: () => monsterCombat(10, 'kim', 0, 0, {}), damage() {}, heal() {}, addState() {}, removeState() {}, emit: e => events.push(e)});
    Object.assign(w, {engine});
    engine.cast(sim, 14, undefined, {x: 300, y: 0}, 800); sim.castUntil = 1800;
    w.now = 1200; applyHitEffects(w, sim, sim, {stunMs: 0, slowMs: 0, poison: null, hurtMs: 200});
    w.now = 2500; engine.update(); assert.equal(events.filter(e => e.t === 'msl').length, 0);
    engine.cast(sim, 14, undefined, {x: 300, y: 0}, 800);
    w.now = 3300; engine.update(); w.now += (getSkill(14)!.wait ?? 0) * 1000 / 18 + 1; engine.update();
    assert.equal(events.filter(e => e.t === 'msl').length, 1, 'a new cast works after recovery');
  });
}

test('doubled stun keeps skill duration, equipment reduction, attacker enhancement and miss rules', async () => {
  const {hitEffects, getSkill, monsterCombat} = await import('../packages/shared/src/index.js');
  const skill = getSkill(20)!; // level 20: 27 frames = 1500ms before the user multiplier
  const hit = {miss: false, dmg: 10, crit: false, fatal: false, parts: {phys: 10, cold: 0, fire: 0, light: 0}, poison: null};
  const attacker = monsterCombat(10, 'kim', 0, 0, {});
  for (const [reduce, expected] of [[0, 3000], [40, 1800], [80, 600], [100, 150]] as const) {
    const target = monsterCombat(10, 'kim', 0, 0, {stuntimereduce_p: [reduce, 0, 0]});
    const fx = hitEffects(skill, 20, attacker, target, hit, () => 0);
    assert.equal(fx.stunMs, expected);
    const actor = new Actor(); actor.hp = 100;
    for (const kind of ['player', 'monster'] as const) {
      const sim = makeSim(kind, kind, actor, 'kim', 100);
      const w = {now: 1000, events: []} as unknown as World;
      applyHitEffects(w, sim, sim, {...fx, hurtMs: 0});
      assert.equal(sim.effects!.stunUntil, 1000 + expected);
      w.now = 1000 + expected - 1; updateEffects(w, sim, () => {}); assert.equal(actor.ctl & 1, 1);
      w.now++; updateEffects(w, sim, () => {}); assert.equal(actor.ctl & 1, 0);
    }
  }
  const enhanced = monsterCombat(10, 'kim', 0, 0, {anti_stuntimereduce_p: [50, 0, 0]});
  assert.equal(hitEffects(skill, 20, enhanced, attacker, hit, () => 0).stunMs, 4500);
  assert.equal(hitEffects(skill, 20, attacker, attacker, {...hit, miss: true}, () => 0).stunMs, 0);
  assert.equal(hitEffects(skill, 20, attacker, attacker, hit, () => .99).stunMs, 0);
});

test('poison DoT bypasses manashield_p (Toa Vong Vo Nga) and drains HP directly', async () => {
  const {monsterCombat} = await import('../packages/shared/src/index.js');
  const mkPlayer = (id: string, element: 'moc' | 'tho', hp: number, mp: number, manashieldPct = 0) => {
    const a = new Actor();
    Object.assign(a, {id, name: id, hp, maxHp: hp, mp, maxMp: mp, level: 80, pk: 1, camp: element === 'moc' ? 'evil' : 'justice'});
    const sim = makeSim(id, 'player', a, element, hp);
    sim.mp = mp;
    sim.combat = monsterCombat(80, element, 0, 0, manashieldPct ? {manashield_p: [manashieldPct, 0, 0]} : {});
    return sim;
  };
  const attacker = mkPlayer('wudu', 'moc', 2000, 1000, 0);
  const target = mkPlayer('wudang', 'tho', 1000, 5000, 99);
  const w = {
    now: 1000,
    meta: {id: 1, safe: false},
    rules: {},
    events: [],
    sims: new Map([[attacker.id, attacker], [target.id, target]]),
    engine: {cancel() {}, onDeath() {}, interrupt() {}},
    hooks: {announce() {}, notify() {}, progress() {}},
  } as unknown as World;

  // Direct hit still uses manashield_p: 99% to MP, 1% to HP.
  applyHit(w, attacker, target, {dmg: 100, crit: false});
  assert.equal(target.mp, 4901);
  assert.equal(target.hp, 999);

  // Poison DoT ticks must bypass manashield_p: MP untouched, full damage to HP.
  applyHitEffects(w, attacker, target, {stunMs: 0, slowMs: 0, hurtMs: 0, poison: {tick: 200, periodMs: 100, totalMs: 300}});
  w.now = 1300;
  updateEffects(w, target, (by, dmg) => applyHit(w, by ?? target, target, {dmg, crit: false, dot: true}));
  assert.equal(target.mp, 4901, 'poison ticks must not drain MP via manashield_p');
  assert.equal(target.hp, 399, 'all 3 poison ticks (600 dmg) must drain HP directly');
  assert.equal(target.dead, false);

  // Fatal poison DoT kills target even with ample MP remaining.
  applyHit(w, attacker, target, {dmg: 500, crit: false, dot: true});
  assert.equal(target.mp, 4901, 'fatal poison tick must not be absorbed by MP');
  assert.equal(target.hp, 0);
  assert.equal(target.dead, true);
});

test('poison DoT bypasses staticmagicshield_p (shieldHp) and overcapped resist still pierced by ngũ hành counter', async () => {
  const {monsterCombat, effectiveResist, resolveHit, PVP} = await import('../packages/shared/src/index.js');
  const aAtt = new Actor();
  Object.assign(aAtt, {id: 'wudu2', name: 'wudu2', hp: 2000, maxHp: 2000, mp: 1000, maxMp: 1000, level: 120, pk: 1, camp: 'evil'});
  const attacker = makeSim('wudu2', 'player', aAtt, 'moc', 2000);
  attacker.combat = monsterCombat(120, 'moc', 0, 0, {});

  const aTgt = new Actor();
  Object.assign(aTgt, {id: 'xy', name: 'xy', hp: 1000, maxHp: 1000, mp: 3000, maxMp: 3000, level: 120, pk: 1, camp: 'neutral'});
  const target = makeSim('xy', 'player', aTgt, 'tho', 1000);
  target.mp = 3000;
  target.shieldHp = 30000;
  target.combat = monsterCombat(120, 'tho', 0, 0, {});

  const w = {
    now: 1000,
    meta: {id: 1, safe: false},
    rules: {},
    events: [],
    sims: new Map([[attacker.id, attacker], [target.id, target]]),
    engine: {cancel() {}, onDeath() {}, interrupt() {}},
    hooks: {announce() {}, notify() {}, progress() {}},
  } as unknown as World;

  // Direct hit is absorbed by staticmagicshield_p (shieldHp).
  applyHit(w, attacker, target, {dmg: 400, crit: false});
  assert.equal(target.shieldHp, 29600);
  assert.equal(target.hp, 1000);

  // Poison DoT bypasses staticmagicshield_p and drains HP directly.
  applyHit(w, attacker, target, {dmg: 350, crit: false, dot: true});
  assert.equal(target.shieldHp, 29600, 'poison DoT must not be absorbed by staticmagicshield_p');
  assert.equal(target.hp, 650, 'poison DoT must drain HP directly through staticmagicshield_p');

  // Overcapped resist (110% > 75% cap) is clamped to 75% BEFORE ngũ hành counter (-35% => 40%).
  const woodAttacker = monsterCombat(120, 'moc', 0, 0, {});
  const earthTarget = monsterCombat(120, 'tho', 0, 0, {});
  earthTarget.resist.poison = 110;
  earthTarget.resistMax.poison = 75;
  const mockWoodSkill = {id: 9999, name: 'WoodTest', series: 1, attrs: {seriesdamage_p: [[[1, 35]], [[1, 0]], [[1, 0]]]}} as never;
  const effRes = effectiveResist('poison', {skill: mockWoodSkill, level: 1, attacker: woodAttacker, target: earthTarget, targetLife: 1000, pvp: true});
  assert.equal(effRes, 40, 'overcapped 110% resist must clamp to 75% before subtracting 35% counter');

  // PvP counter damage scale = 0.4 (2x normal 0.2).
  assert.equal(PVP.counterDamageScale, 0.4);
  const hit = resolveHit(
    {phys: [0, 0], cold: [0, 0], fire: [0, 0], light: [0, 0], poison: {tick: 1000, frames: 60, period: 10}},
    {skill: mockWoodSkill, level: 1, attacker: woodAttacker, target: earthTarget, targetLife: 1000, pvp: true},
    () => 0,
  );
  // 1000 * (1 - 0.40) * 0.4 = 240
  assert.equal(hit.poison?.tick, 240);
});

test('staticmagicshield_p scales by STATIC_SHIELD, caps at 100% MaxHP, and does not refill while same skill is active', async () => {
  const {STATIC_SHIELD, staticShieldPool, getSkill, describeAttr} = await import('../packages/shared/src/index.js');
  assert.equal(STATIC_SHIELD.scale, 0.15);
  assert.equal(STATIC_SHIELD.maxHpRatio, 1.0);

  // Tiêu Dao lv20 (1000% gốc → 150% = 1.5x MaxMP): 3000 MP -> 4500 shield when MaxHP >= 4500.
  assert.equal(staticShieldPool(3000, 6000, 1000), 4500);
  // Capped at 100% MaxHP when MaxHP < 1.5x MaxMP (also guards Côn Lôn 120 10000%).
  assert.equal(staticShieldPool(3000, 3500, 1000), 3500);
  assert.equal(staticShieldPool(3000, 5000, 10000), 5000);

  // Tooltip reflects scaled % and MaxHP cap.
  const s2134 = getSkill(2134);
  assert.ok(s2134);
  const tipText = describeAttr(s2134, 'staticmagicshield_p', 20).map(l => l.map(s => s.text).join('')).join('\n');
  assert.match(tipText, /150%/);
  assert.match(tipText, /100% sinh lực/);

  const a = new Actor();
  Object.assign(a, {id: 'xy-shield', name: 'xy-shield', hp: 6000, maxHp: 6000, mp: 3000, maxMp: 3000, level: 120, pk: 1, camp: 'neutral'});
  const sim = makeSim('xy-shield', 'player', a, 'tho', 6000);
  sim.mp = 3000;
  const w = {
    now: 1000,
    events: [],
    sims: new Map([[sim.id, sim]]),
    hooks: {progress() {}},
  } as unknown as World;

  // First activation of Phất Y_Thuẫn (2134) lv20 sets shieldHp = 4500.
  addState(w, sim, {skill: 2134, kind: 'buff', ms: 5000, by: sim.id, level: 20});
  assert.equal(sim.shieldHp, 4500);

  // Simulate direct damage partially depleting shieldHp.
  sim.shieldHp = 1200;

  // Re-applying 2134 1s later while still active extends duration but must NOT refill shieldHp.
  w.now = 2000;
  addState(w, sim, {skill: 2134, kind: 'buff', ms: 5000, by: sim.id, level: 20});
  assert.equal(sim.shieldHp, 1200, 're-applying active 2134 must not refill shieldHp');
  assert.equal(sim.states.get(2134)?.until, 7000);

  // Even if shield breaks to 0, re-applying 2134 while still active must not refill it.
  sim.shieldHp = 0;
  w.now = 3000;
  addState(w, sim, {skill: 2134, kind: 'buff', ms: 5000, by: sim.id, level: 20});
  assert.equal(sim.shieldHp, 0, 'broken shield must not refill while 2134 state is still active');

  // Activating a different static shield skill (Tiêu Dao Vũ 2139) grants a fresh pool.
  w.now = 3500;
  addState(w, sim, {skill: 2139, kind: 'buff', ms: 4000, by: sim.id, level: 20});
  assert.equal(sim.shieldHp, 4500);

  // After both states expire, shield resets to 0 and a new activation refills again.
  w.now = 9000;
  expireStates(w, sim);
  assert.equal(sim.shieldHp, 0);
  addState(w, sim, {skill: 2134, kind: 'buff', ms: 5000, by: sim.id, level: 20});
  assert.equal(sim.shieldHp, 4500);
});

test('poison still ticks at least once at poisonReduceMax=95 (Kim O 140% reduction)', async () => {
  const {EFFECTS, hitEffects, getSkill, monsterCombat} = await import('../packages/shared/src/index.js');
  assert.equal(EFFECTS.poisonReduceMax, 95);
  const skill = getSkill(1066)!; // Hình Tiêu Cốt Lập: 60 frames, period 10 frames
  const attacker = monsterCombat(150, 'moc', 0, 0, {});
  const hit = {miss: false, dmg: 0, crit: false, fatal: false, parts: {phys: 0, cold: 0, fire: 0, light: 0}, poison: {tick: 200, frames: 60, period: 10}};
  for (const reduce of [95, 140] as const) {
    const target = monsterCombat(150, 'tho', 0, 0, {poisontimereduce_p: [reduce, 0, 0]});
    const fx = hitEffects(skill, 20, attacker, target, hit, () => 0.5);
    assert.ok(fx.poison);
    assert.equal(fx.poison.totalMs, fx.poison.periodMs);
    const a = new Actor(); a.hp = 5000; a.maxHp = 5000;
    const sim = makeSim('wd', 'player', a, 'tho', 5000);
    const w = {now: 1000, events: [], sims: new Map([['wd', sim]]), engine: {interrupt() {}}} as unknown as World;
    applyHitEffects(w, sim, sim, fx, 1066);
    let total = 0;
    w.now = 1000 + fx.poison.totalMs + 10;
    updateEffects(w, sim, (_, dmg) => { total += dmg; });
    assert.equal(total, 200);
  }
});

test('Wudu 75/73/1066 vs Wudang full Kim O bypasses block_rate, ticks once uncursed, and stacks under 73', async () => {
  const {getSkill, attr, skillDamage, resolveHit, hitEffects, mergePoison, passiveBag, monsterCombat, attrOf} = await import('../packages/shared/src/index.js');
  const s1066 = getSkill(1066)!;
  const s73 = getSkill(73)!;
  assert.ok(s1066 && s73);
  const curseReduce = attr(s73, 'poisontimereduce_p', 20)?.[0] ?? 0;
  assert.equal(curseReduce, -300);

  const wuduBag = passiveBag([[75, 30]], -1);
  assert.equal(attrOf(wuduBag, 'anti_block_rate'), 30);
  assert.equal(attrOf(wuduBag, 'anti_poisonres_p'), 30);
  assert.equal(attrOf(wuduBag, 'me2earthdamage_p'), 20);
  const wudu = monsterCombat(150, 'moc', 0, 0, wuduBag);

  const mkWudang = (withCurse73: boolean) => monsterCombat(150, 'tho', 75, 0, {
    block_rate: [20, 0, 0],
    poisontimereduce_p: [140 + (withCurse73 ? curseReduce : 0), 0, 0],
  });

  // Without #73: block_rate=20 is negated by anti_block_rate=30 even at rng=0, and 1 tick still lands.
  const wdNoCurse = mkWudang(false);
  const hitNoCurse = resolveHit(skillDamage(s1066, 20, 1066, wudu), {skill: s1066, level: 20, attacker: wudu, target: wdNoCurse, targetLife: 10000, pvp: true}, () => 0);
  assert.equal(hitNoCurse.miss, false);
  assert.ok(hitNoCurse.poison && hitNoCurse.poison.tick > 0);
  const fxNoCurse = hitEffects(s1066, 20, wudu, wdNoCurse, hitNoCurse, () => 0);
  assert.ok(fxNoCurse.poison && fxNoCurse.poison.totalMs === fxNoCurse.poison.periodMs);

  // With #73 lv20 (-300%): net poisontimereduce_p = -160%, so poison lasts 2.6x longer (many ticks).
  const wdCursed = mkWudang(true);
  const hitCursed = resolveHit(skillDamage(s1066, 20, 1066, wudu), {skill: s1066, level: 20, attacker: wudu, target: wdCursed, targetLife: 10000, pvp: true}, () => 0);
  const fxCursed = hitEffects(s1066, 20, wudu, wdCursed, hitCursed, () => 0);
  assert.ok(fxCursed.poison);
  assert.ok(fxCursed.poison.totalMs > fxCursed.poison.periodMs * 10);
  const run = mergePoison(null, fxCursed.poison, 1000, true);
  assert.equal(run.tick, Math.min(600, fxCursed.poison.tick));
});
