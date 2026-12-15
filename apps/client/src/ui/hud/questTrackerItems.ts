import {
  LONGNGU_STAGE_BY_ID,
  MAPS, SATTHU_BY_ID, SATTHU_MAX_PER_DAY, countDaTauItemInBag, getDaTauProgress, isVuotAiMap,
  type ActivityStateMsg, type Item,
} from '@vltk/shared';

export interface QuestTrackerItem {
  kind: 'vuotai' | 'longngu' | 'satthu' | 'datau';
  category: string;
  title: string;
  progress: string;
  completed?: boolean;
  active: boolean;
}

/** Trích danh sách nhiệm vụ đang làm ngắn gọn để hiển thị dưới bản đồ nhỏ. */
export function buildActiveQuestItems(
  st: ActivityStateMsg | null,
  money = 0,
  mapId = 0,
  bag?: readonly (Item | null)[],
): QuestTrackerItem[] {
  if (!st) return [];
  const items: QuestTrackerItem[] = [];
  const inVuotAi = st.vuotAi.inRoom || isVuotAiMap(mapId);

  if (inVuotAi) {
    const wave = Math.max(1, st.vuotAi.wave);
    items.push({
      kind: 'vuotai',
      category: 'Vượt Ải',
      title: wave >= 25 ? 'Thách Thức Thời Gian (Boss)' : 'Thách Thức Thời Gian',
      progress: `Ải ${wave}/${st.vuotAi.totalWaves} · Quái ${st.vuotAi.aliveMobs}`,
      active: true,
    });
  }

  const ln = st.me.longNgu?.active;
  let longNguActive = false;
  if (ln) {
    const stg = LONGNGU_STAGE_BY_ID[ln.stageId];
    if (stg) {
      const mapName = MAPS[stg.mapId]?.name ?? `Map ${stg.mapId}`;
      longNguActive = !inVuotAi && (ln.killed ? Boolean(mapId && MAPS[mapId]?.safe) : mapId === stg.mapId);
      items.push({
        kind: 'longngu',
        category: 'Long Ngũ',
        title: `${stg.bossName} (${mapName})`,
        progress: ln.killed ? 'Đã hạ (về trả)' : `0/1 · Cấp ${stg.reqLevel}+`,
        completed: ln.killed,
        active: longNguActive,
      });
    }
  }

  const bossId = st.me.satThu.targetBossId;
  let satThuActive = false;
  if (bossId !== null) {
    const boss = SATTHU_BY_ID[bossId];
    if (boss) {
      const mapName = MAPS[boss.mapId]?.name ?? `Map ${boss.mapId}`;
      satThuActive = !inVuotAi && mapId === boss.mapId;
      items.push({
        kind: 'satthu',
        category: 'Săn Boss',
        title: `${boss.name} (${mapName})`,
        progress: `0/1 · Lượt ${st.me.satThu.completedToday}/${SATTHU_MAX_PER_DAY}`,
        active: satThuActive,
      });
    }
  }

  const dq = st.me.daTau.active;
  if (dq) {
    const bagItemQty = dq.kind === 'item' ? countDaTauItemInBag(bag, dq.itemId) : undefined;
    const prog = getDaTauProgress(dq, money, bagItemQty);
    const isSafeMap = Boolean(mapId && MAPS[mapId]?.safe);
    const daTauActive = !inVuotAi && !longNguActive && !satThuActive && (prog.completed
      ? isSafeMap
      : (dq.mapId ? mapId === dq.mapId : (mapId > 0 && !isSafeMap)));
    items.push({
      kind: 'datau',
      category: 'Dã Tẩu',
      title: dq.title,
      progress: prog.completed
        ? 'Hoàn thành (về trả)'
        : `${prog.current.toLocaleString('vi-VN')}/${prog.target.toLocaleString('vi-VN')} ${prog.unit} (${prog.percent}%)`,
      completed: prog.completed,
      active: daTauActive,
    });
  }

  return items;
}
