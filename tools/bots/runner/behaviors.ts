import { AutoPlay, TK_SIGNUP_MAP_ID, isPldBoatMap, isTkBattleMap, isVuotAiMap, tkTierForLevel, type BotScenario, type BotTongKimTactic, type TkCamp } from '@vltk/shared';
import type { Behavior, BotClient } from './BotClient.js';
import { TongKimBehavior } from './TongKimBehavior.js';

/** Activities run together; announcements and invitations are handled by BotClient. */
export function makeBehavior(bot: BotClient, sc: BotScenario, botIndex = 0): Behavior {
  const wantTk = Boolean(sc.activities.tongkim || (sc.behaviors.tongkim ?? 0) > 0);
  if (wantTk && sc.activities.grind) {
    return new HybridGrindTongKim(bot, sc, botIndex);
  }
  if (wantTk) {
    return new TongKimBehavior(bot, sc, botIndex);
  }
  return sc.activities.grind ? new Grind(bot) : new Social(bot);
}

export class HybridGrindTongKim implements Behavior {
  readonly kind = 'grind' as const;
  private readonly grind: Grind;
  private readonly tk: TongKimBehavior;
  private activeMode: 'grind' | 'tongkim' = 'grind';

  constructor(private readonly bot: BotClient, sc: BotScenario, botIndex: number) {
    this.grind = new Grind(bot);
    this.tk = new TongKimBehavior(bot, sc, botIndex);
  }

  setLiveTactic(tactic: BotTongKimTactic | null, camp?: TkCamp): void {
    this.tk.setLiveTactic(tactic, camp);
  }

  private isMyTierOpen(): boolean {
    if (isTkBattleMap(this.bot.mapId)) return true;
    const me = this.bot.me();
    const lv = me?.level ?? 0;
    const tier = tkTierForLevel(lv);
    if (!tier) return false;
    const tiers = this.bot.sharedTkTiers?.() ?? this.bot.tkState?.tiers;
    const matched = tiers?.find(t => t.tier === tier);
    if (matched) return matched.phase === 'signup' || matched.phase === 'fighting';
    if (this.bot.tkState?.tier === tier) {
      return this.bot.tkState.phase === 'signup' || this.bot.tkState.phase === 'fighting';
    }
    return false;
  }

  private canEnterTongKim(): boolean {
    if (isTkBattleMap(this.bot.mapId)) return true;
    if (this.bot.isStalling()) return false;
    if (isVuotAiMap(this.bot.mapId) || isPldBoatMap(this.bot.mapId)) return false;
    if (this.bot.satThuParty?.isInParty(this.bot.name)) return false;
    return this.isMyTierOpen();
  }

  onMap(now: number): void {
    if (this.bot.mapId === TK_SIGNUP_MAP_ID || isTkBattleMap(this.bot.mapId)) {
      this.activeMode = this.isMyTierOpen() || isTkBattleMap(this.bot.mapId) ? 'tongkim' : 'grind';
    } else if (!this.canEnterTongKim()) {
      this.activeMode = 'grind';
    }
    if (this.activeMode === 'tongkim') this.tk.onMap(now);
    else this.grind.onMap();
  }

  update(now: number): void {
    const shouldTk = this.canEnterTongKim();
    if (shouldTk && this.activeMode !== 'tongkim') {
      this.activeMode = 'tongkim';
      this.tk.onMap(now);
    } else if (!shouldTk && this.activeMode === 'tongkim' && !isTkBattleMap(this.bot.mapId)) {
      this.activeMode = 'grind';
      this.grind.onMap();
    }
    if (this.activeMode === 'tongkim') this.tk.update(now);
    else this.grind.update(now);
  }
}
class Grind implements Behavior {
  readonly kind = 'grind';
  private auto: AutoPlay;
  constructor(private bot: BotClient) { this.auto = new AutoPlay(bot.host); }
  onMap(): void { this.auto.start(); }
  update(now: number): void {
    this.bot.updateNeeds(now);
    if (this.bot.updateStallMarket(now) || this.bot.isStalling()) return;
    if (this.bot.updateSatThuParty(now)) { this.bot.reviveIfDead(now, 3000); return; }
    this.bot.updateProgression(now);
    if (this.bot.autoStopped && now - this.bot.autoStopped > 8000) { this.bot.autoStopped = 0; this.auto.start(); }
    if (!this.bot.autoStopped) this.auto.update(now, this.bot.autoSettings);
  }
}
class Social implements Behavior {
  readonly kind = 'idle';
  constructor(private bot: BotClient) {}
  onMap(): void {}
  update(now: number): void {
    if (this.bot.updateStallMarket(now) || this.bot.isStalling()) return;
    this.bot.reviveIfDead(now, 5000);
  }
}
