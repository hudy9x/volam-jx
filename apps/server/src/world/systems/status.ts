import { applyState, attr, attrOf, expireStatesWithRemoved, getSkill, pruneLuckBuffs, stateDurationMs, staticShieldPool, type StateApply } from '@vltk/shared';
import type { Sim } from '../entity.js';
import type { World } from '../World.js';
import { syncStates, syncVitals } from './sync.js';
import { refreshStats } from '../progress.js';
import { clearEffects, combatOf, refreshMonsterCombat, refreshMoveScale } from './effects.js';

function hasStaticShield(sim: Sim): boolean {
  for (const skillId of sim.states.keys()) {
    const s = getSkill(skillId);
    if (s?.attrs?.staticmagicshield_p) return true;
  }
  return false;
}

/** Stats again after the states changed. */
export function statesChanged(w: World, sim: Sim): void {
  if (sim.kind === 'player' && sim.progress) { refreshStats(sim); w.hooks.progress(sim); }
  else if (sim.kind === 'monster' && sim.def) refreshMonsterCombat(sim);
  refreshMoveScale(w, sim);
}

/** Xóa sạch mọi trạng thái dị thường (bùa hại trong states + choáng/làm chậm/độc trong effects). */
export function clearNegativeStates(w: World, sim: Sim): void {
  for (const [id, st] of [...sim.states.entries()]) {
    if (st.kind === 'debuff') sim.states.delete(id);
  }
  sim.randMoveOrigin = undefined;
  sim.randMoveAt = undefined;
  if (sim.effects) clearEffects(w, sim);
}

export function addState(w: World, sim: Sim, st: StateApply & { reflected?: boolean }): void {
  if (sim.dead) return;
  // Thứ tự chuẩn JX1 khi nhận bùa hại từ đối phương:
  // 1. Miễn dịch dị thường (Võ Đang 738 ignorenegativestate_p >= 100) -> 2. Bỏ qua bùa (Thiên Vương 708) -> 3. Phản bùa (Thiếu Lâm 709).
  if (st.kind === 'debuff') {
    const bag = combatOf(sim).bag;
    const immunePct = attrOf(bag, 'ignorenegativestate_p');
    if (immunePct >= 100) return;
    if (st.by && st.by !== sim.id) {
      const ignorePct = attrOf(bag, 'ignoreskill_p');
      if (ignorePct > 0 && w.random() * 100 < ignorePct) return;
      if (!st.reflected) {
        const returnPct = attrOf(bag, 'returnskill_p');
        if (returnPct > 0 && w.random() * 100 < returnPct) {
          const source = w.sims.get(st.by);
          if (source && !source.dead) {
            addState(w, source, { ...st, by: sim.id, reflected: true });
          }
          return;
        }
      }
    }
  }
  const s = getSkill(st.skill);
  // Xuất Ứ Bất Nhiễm (716 đồng đội / 738 bản thân): xóa sạch trạng thái dị thường ngay khi nhận buff.
  if (st.kind === 'buff' && s?.attrs?.ignorenegativestate_p) clearNegativeStates(w, sim);
  const prev = sim.states.get(st.skill);
  const wasActive = prev !== undefined && (prev.until === 0 || prev.until > w.now);
  const prevLevel = prev?.level;
  const prevKind = prev?.kind;
  const prevAttrCount = prev?.attrs.length ?? 0;
  applyState(sim.states, st, w.now);
  if (s?.attrs?.randmove) {
    sim.pending = null;
    sim.queuedMove = undefined;
    sim.lockedAttack = undefined;
    sim.a.attackTarget = '';
    sim.path = [];
    sim.randMoveAt = 0;
    sim.randMoveOrigin ??= { x: sim.a.x, y: sim.a.y };
  }
  const shieldAttr = s ? attr(s, 'staticmagicshield_p', st.level ?? 1) : null;
  // Không nạp đầy lại shieldHp khi cùng skill khiên tĩnh đang còn hiệu lực (vd. Phất Y 2133 → 2134 tick lại mỗi 1s).
  if (!wasActive && shieldAttr && shieldAttr[0] > 0 && sim.a.maxMp > 0) {
    const pool = staticShieldPool(sim.a.maxMp, sim.a.maxHp, shieldAttr[0]);
    sim.shieldHp = Math.max(sim.shieldHp ?? 0, pool);
  }
  // Hồi sinh lực tức thì theo % MaxHP (vd. 1991 Trung Vũ Lưu Phong BUFF).
  const resumePct = s ? attr(s, 'resume_life_p', st.level ?? 1)?.[0] ?? 0 : 0;
  if (resumePct > 0 && sim.a.maxHp > 0 && !sim.tkTowerTier) {
    const gain = Math.floor((sim.a.maxHp * resumePct) / 100);
    if (gain > 0) {
      const before = sim.hp;
      sim.hp = Math.min(sim.a.maxHp, sim.hp + gain);
      const actual = Math.floor(sim.hp - before);
      if (actual > 0) w.events.push({ t: 'heal', id: sim.id, v: actual });
      syncVitals(sim);
    }
  }
  const next = sim.states.get(st.skill);
  const unchangedAura = wasActive && !!st.aura && !st.attrs && !!next
    && next.level === prevLevel && next.kind === prevKind && next.attrs.length === prevAttrCount;
  if (!unchangedAura) {
    syncStates(sim);
    statesChanged(w, sim);
  }
}

function hasRandMove(sim: Sim): boolean {
  for (const skillId of sim.states.keys()) {
    if (getSkill(skillId)?.attrs?.randmove) return true;
  }
  return false;
}

export function removeState(w: World, sim: Sim, skill: number): void {
  if (!sim.states.delete(skill)) return;
  if (!hasStaticShield(sim)) sim.shieldHp = 0;
  if (!hasRandMove(sim)) { sim.randMoveOrigin = undefined; sim.randMoveAt = undefined; }
  syncStates(sim);
  statesChanged(w, sim);
}

export function clearStates(sim: Sim): void {
  sim.states.clear();
  sim.shieldHp = 0;
  sim.randMoveOrigin = undefined;
  sim.randMoveAt = undefined;
  syncStates(sim);
  if (sim.kind === 'player' && sim.progress) refreshStats(sim);
  else if (sim.kind === 'monster' && sim.def) refreshMonsterCombat(sim);
}

export function expireStates(w: World, sim: Sim): void {
  if (sim.kind === 'player' && sim.luckBuffs) {
    const now = Date.now();
    const expired = (['guihuajiu', 'tianshanyulu'] as const).some(k => {
      const entry = sim.luckBuffs?.[k];
      return !!entry && entry.until <= now;
    });
    if (expired) {
      sim.luckBuffs = pruneLuckBuffs(sim.luckBuffs, now);
      if (sim.progress) refreshStats(sim);
      w.hooks.progress(sim);
    }
  }
  const { changed, removed } = expireStatesWithRemoved(sim.states, w.now);
  if (!changed) return;
  if (!hasStaticShield(sim)) sim.shieldHp = 0;
  if (!hasRandMove(sim)) { sim.randMoveOrigin = undefined; sim.randMoveAt = undefined; }
  syncStates(sim);
  statesChanged(w, sim);
  for (const r of removed) {
    const s = getSkill(r.id);
    const castAttr = s ? attr(s, 'cast_when_buff_removed', r.level) : null;
    if (!castAttr || castAttr[0] <= 0) continue;
    const sub = getSkill(castAttr[0]);
    if (!sub) continue;
    const srcSkillId = castAttr[2];
    const subLv = srcSkillId > 0 ? (sim.skills.get(srcSkillId) ?? 0) : r.level;
    if (subLv <= 0) continue;
    const ms = Math.max(1000, stateDurationMs(sub, subLv));
    addState(w, sim, { skill: sub.id, kind: 'buff', ms, by: sim.id, level: subLv });
  }
}
