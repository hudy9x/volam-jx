import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveLayerFrame } from '../apps/client/src/art/jx/frame.ts';
import { KIMO_SHEETS } from '../apps/client/src/art/jx/kimo.gen.ts';
import { VUHON_SHEETS } from '../apps/client/src/art/jx/vuhon.gen.ts';

test('resolveLayerFrame tách đúng 8 hướng cho Kim Ô Long Huyết Trượng (dirs=1, perDir=88)', () => {
  const key = 'char/man/ma_rw_038_st05';
  const meta = KIMO_SHEETS[key];
  assert.ok(meta);
  assert.equal(meta[4], 88);
  assert.equal(meta[5], 1);

  for (let dir = 0; dir < 8; dir++) {
    for (let frame = 0; frame < 11; frame++) {
      assert.deepEqual(
        resolveLayerFrame(key, meta, dir, frame, 11),
        { row: 0, col: dir * 11 + frame },
      );
    }
  }
});

test('resolveLayerFrame tách đúng 8 hướng cho sheet Vũ Hồn (dirs=1, perDir=120)', () => {
  const key = 'char/man/ma_lw_162_st07';
  const meta = VUHON_SHEETS[key];
  assert.ok(meta);
  assert.equal(meta[4], 120);
  assert.equal(meta[5], 1);

  for (let dir = 0; dir < 8; dir++) {
    for (let frame = 0; frame < 15; frame++) {
      assert.deepEqual(
        resolveLayerFrame(key, meta, dir, frame, 15),
        { row: 0, col: dir * 15 + frame },
      );
    }
  }
});

test('resolveLayerFrame giữ nguyên sheet chuẩn 8 hướng và sheet NPC 1 hướng', () => {
  const normalMeta = [100, 100, 50, 50, 11, 8, 11];
  for (let dir = 0; dir < 8; dir++) {
    assert.deepEqual(
      resolveLayerFrame('char/man/ma_bd_001_st01', normalMeta, dir, 5, 11),
      { row: dir, col: 5 },
    );
  }

  const npcMeta = [120, 120, 60, 60, 64, 1, 16];
  assert.deepEqual(
    resolveLayerFrame('npc/boss023/boss023_at01', npcMeta, 3, 10, 64),
    { row: 0, col: 10 },
  );
  assert.deepEqual(
    resolveLayerFrame('npc/boss023/boss023_at01', npcMeta, 3, 4, 16),
    { row: 0, col: 16 },
  );
});
