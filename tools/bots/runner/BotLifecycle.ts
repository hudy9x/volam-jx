import { BOT_TRADE_RULES, C2S, type BotScenario } from '@vltk/shared';

export const ONLINE_SESSION_RANGE_MS: readonly [number, number] = [40 * 60_000, 75 * 60_000];
export const REST_BREAK_RANGE_MS: readonly [number, number] = [5 * 60_000, 15 * 60_000];
export const CONTEXT_CHAT_COOLDOWN_MS = 10 * 60_000;

const TEAM_GREETINGS = [
  'Chào cả nhà, cùng train nhé!',
  'Xin slot train cùng ae!',
  'Hello tổ đội, lên cấp nhanh nào!',
  'Cùng cày cấp nhé anh em!',
] as const;

const STALL_THANKS = [
  'Cảm ơn bác nhé, đồ ngon quá!',
  'Đã hốt món ngon, tks chủ sạp!',
  'Giá mềm quá, cảm ơn chủ sạp nha!',
] as const;

export interface LifecycleHost {
  readonly scenario: BotScenario;
  readonly rand: () => number;
  readonly online: boolean;
  readonly stopped: boolean;
  isStalling(): boolean;
  send(type: string, msg: unknown): void;
  takeBreak(durationMs: number): void | Promise<void>;
  getWorldChatAt(): number;
  setWorldChatAt(nextAt: number): void;
}

function between(rand: () => number, min: number, max: number): number {
  return min + rand() * (max - min);
}

/**
 * Quản lý vòng đời xã hội tự nhiên cho bot:
 * - Chu kỳ Online 40–75 phút rồi tự nghỉ offline 5–15 phút (không tính là lỗi mất kết nối).
 * - Chat ngữ cảnh nhẹ (chào khi vào tổ đội, cảm ơn khi mua được đồ sạp) có throttle toàn cục.
 */
export class BotLifecycle {
  private nextBreakAt = Infinity;
  private nextContextChatAt = 0;

  constructor(private bot: LifecycleHost, initNow = 0) {
    this.nextContextChatAt = initNow + this.bot.rand() * 120_000;
  }

  onConnected(now: number): void {
    if (!this.bot.scenario.activities.socialLifecycle) {
      this.nextBreakAt = Infinity;
      return;
    }
    this.nextBreakAt = now + between(this.bot.rand, ...ONLINE_SESSION_RANGE_MS);
  }

  update(now: number): boolean {
    if (!this.bot.scenario.activities.socialLifecycle) return false;
    if (!this.bot.online || this.bot.stopped) return false;
    if (now < this.nextBreakAt) return false;
    if (this.bot.isStalling()) return false;

    this.nextBreakAt = Infinity;
    const breakMs = Math.round(between(this.bot.rand, ...REST_BREAK_RANGE_MS));
    void this.bot.takeBreak(breakMs);
    return true;
  }

  onTeamJoined(now: number): boolean {
    if (!this.canSendContextChat(now)) return false;
    if (this.bot.rand() >= 0.25) return false;
    const text = TEAM_GREETINGS[Math.floor(this.bot.rand() * TEAM_GREETINGS.length)];
    return this.emitChat(now, text);
  }

  onStallPurchased(now: number): boolean {
    if (!this.canSendContextChat(now)) return false;
    if (this.bot.rand() >= 0.35) return false;
    const text = STALL_THANKS[Math.floor(this.bot.rand() * STALL_THANKS.length)];
    return this.emitChat(now, text);
  }

  private canSendContextChat(now: number): boolean {
    if (!this.bot.online || this.bot.stopped || !this.bot.scenario.activities.chat) return false;
    if (now < this.nextContextChatAt) return false;
    if (now < this.bot.getWorldChatAt()) return false;
    return true;
  }

  private emitChat(now: number, text: string): boolean {
    this.nextContextChatAt = now + CONTEXT_CHAT_COOLDOWN_MS;
    this.bot.setWorldChatAt(now + BOT_TRADE_RULES.fleetGapMs);
    this.bot.send(C2S.chat, { text });
    return true;
  }
}
