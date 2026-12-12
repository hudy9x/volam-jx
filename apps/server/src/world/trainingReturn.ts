import { MAPS, isNoAutoReturnMap, isTrainingMapTooHard, isVuotAiMap, snapToMap, type TrainingMap, type TrainingReturnPoint } from '@vltk/shared';
import { db, type CharacterRecord } from '../account/db.js';
import { mapAvailable } from '../mapRegistry.js';
import type { Sim } from './entity.js';

/**
 * Khi nhân vật bật `autoMap` (và không bị khóa map cố định cho bot), nếu điểm quay lại
 * đã lưu (`trainingReturn`) có quái vượt ngưỡng an toàn so với cấp hiện tại thì bỏ qua
 * để hệ thống tự chọn bãi phù hợp thay vì đẩy nhân vật quay lại bãi quá mạnh.
 */
export function shouldBypassSavedTrainingReturn(
  char: Pick<CharacterRecord, 'auto' | 'bot'>,
  savedMapId: number,
  level: number,
  list: Pick<TrainingMap, 'mapId' | 'lo' | 'hi'>[],
): boolean {
  if (!char.auto?.settings.autoMap) return false;
  const botMapCfg = char.bot?.setup?.map;
  if (botMapCfg && botMapCfg.mode !== 'village' && Array.isArray(botMapCfg.maps) && botMapCfg.maps.length > 0) {
    return false;
  }
  const savedMap = list.find(t => t.mapId === savedMapId);
  return !!savedMap && isTrainingMapTooHard(savedMap, level);
}

/** Remember the departure point only on a valid field → town transfer, including revival. */
export function rememberTrainingReturn(sim: Sim, fromMapId: number, toMapId: number): void {
  const fromMap = MAPS[fromMapId];
  if (!sim.charId || !fromMap || fromMap.safe || fromMap.type === 'Battlefield' || isNoAutoReturnMap(fromMapId) || !MAPS[toMapId]?.safe || !mapAvailable(fromMapId)) return;
  const { x, y } = sim.a;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  db.updateCharacter(sim.charId, { trainingReturn: { mapId: fromMapId, x, y } });
}

/** The server owns the saved coordinates; clients send an intention, never a destination. */
export function resolveSavedTrainingReturn(char: CharacterRecord, currentMapId: number): { point?: TrainingReturnPoint; error?: string; adjusted?: boolean } {
  if (!MAPS[currentMapId]?.safe) {
    if (MAPS[currentMapId]?.type === 'Country') return {};
    return { error: 'Chỉ trở lại bãi luyện công từ trong thành.' };
  }
  const point = char.trainingReturn;
  if (!point) return {};
  if (MAPS[point.mapId]?.type === 'Battlefield') {
    db.updateCharacter(char.id, { trainingReturn: undefined });
    return {};
  }
  if (isNoAutoReturnMap(point.mapId)) {
    db.updateCharacter(char.id, { trainingReturn: undefined });
    return { error: isVuotAiMap(point.mapId) ? 'Không thể tự động quay lại khu vực Vượt Ải.' : 'Không thể tự động quay lại Phong Lăng độ hoặc Mạc Bắc Thảo Nguyên.' };
  }
  if (!Number.isInteger(point.mapId) || !Number.isFinite(point.x) || !Number.isFinite(point.y) || !mapAvailable(point.mapId, true) || MAPS[point.mapId]?.safe) {
    db.updateCharacter(char.id, { trainingReturn: undefined });
    return { error: 'Bãi luyện công đã lưu không còn hợp lệ hoặc đã bị tắt. Đã xóa điểm trở lại.' };
  }
  const size = MAPS[point.mapId].raw.size;
  if (point.x < 0 || point.y < 0 || point.x >= size.width || point.y >= size.height) return { error: 'Tọa độ quay lại đã lưu không hợp lệ.' };
  const allowed = char.bot?.setup.map.mode === 'village' ? undefined : char.bot?.setup.map.maps;
  if (allowed?.length && !allowed.includes(point.mapId)) return { error: 'Bãi đã lưu không còn nằm trong thiết lập bản đồ của bot. Hãy chọn bãi khác.' };
  try {
    const [x, y] = snapToMap(point.mapId, point.x, point.y);
    return { point: { mapId: point.mapId, x, y }, adjusted: x !== point.x || y !== point.y };
  } catch { return { error: 'Không tìm được điểm đứng hợp lệ gần vị trí đã lưu.' }; }
}
