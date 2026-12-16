import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { MAX_MONEY, TONG_CONFIG, canAttack, pvpAllowed, type CombatantInfo } from '@vltk/shared';
import type { Sim } from '../apps/server/src/world/entity.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vltk-tong-test-'));
const dbFile = path.join(tmpDir, 'db.sqlite');
process.env.DB_PATH = dbFile;

let db!: (typeof import('../apps/server/src/account/db.js'))['db'];
let addMemberDirect!: (typeof import('../apps/server/src/world/tong.js'))['addMemberDirect'];
let clearTongStateForTest!: (typeof import('../apps/server/src/world/tong.js'))['clearTongStateForTest'];
let createTong!: (typeof import('../apps/server/src/world/tong.js'))['createTong'];
let handleTongAction!: (typeof import('../apps/server/src/world/tong.js'))['handleTongAction'];
let registerCityWar!: (typeof import('../apps/server/src/world/tong.js'))['registerCityWar'];
let setCityOwner!: (typeof import('../apps/server/src/world/tong.js'))['setCityOwner'];
let tongChatSay!: (typeof import('../apps/server/src/world/tong.js'))['tongChatSay'];
let tongOnline!: (typeof import('../apps/server/src/world/tong.js'))['tongOnline'];
let teamOnline!: (typeof import('../apps/server/src/world/teams.js'))['teamOnline'];
let teamOrder!: (typeof import('../apps/server/src/world/teams.js'))['teamOrder'];

test.before(async () => {
  ({ db } = await import('../apps/server/src/account/db.js'));
  ({
    addMemberDirect, clearTongStateForTest, createTong, handleTongAction, registerCityWar, setCityOwner,
    tongChatSay, tongOnline,
  } = await import('../apps/server/src/world/tong.js'));
  ({ teamOnline, teamOrder } = await import('../apps/server/src/world/teams.js'));
});

function makeSim(charId: string, name: string, opts?: { level?: number; faction?: string; money?: number }): Sim {
  return {
    id: `sess_${charId}`,
    charId,
    kind: 'player',
    money: opts?.money ?? 500_000,
    knb: 0,
    a: {
      name,
      level: opts?.level ?? 25,
      faction: opts?.faction ?? 'shaolin',
      camp: 'justice',
      pk: 1,
      team: '',
      tongId: '',
      tongName: '',
      tongRole: '',
    },
  } as unknown as Sim;
}

function seedChar(charId: string, name: string, opts?: { level?: number; faction?: string; money?: number }) {
  const owner = `u_${charId}`;
  db.addUser({ username: owner, salt: 's', hash: 'h', characters: [charId] });
  db.replaceCharacter({
    id: charId,
    owner,
    name,
    faction: opts?.faction ?? 'shaolin',
    gender: 'male',
    level: opts?.level ?? 25,
    mapId: 78,
    x: 1000,
    y: 1000,
    series: 'kim',
    money: opts?.money ?? 500_000,
  });
}

function connectSeat(sim: Sim, sent: Array<{ type: string; msg: unknown }>) {
  tongOnline(sim.charId!, {
    sim,
    mapId: 78,
    send: (type, msg) => sent.push({ type, msg }),
    notify: () => {},
    syncInventory: () => {},
    syncStats: () => {},
    saveChar: () => {},
  });
}

test('Tong creation validates level, faction, money, duplicate name & creates leader', () => {
  db.resetTongsForTest();
  clearTongStateForTest();

  seedChar('c_low', 'CapThap', { level: 10, money: 500_000 });
  const lowRes = createTong('c_low', 'BangTest1', 'justice');
  assert.equal(lowRes.ok, false);
  assert.match(lowRes.error ?? '', /cấp 20/i);

  seedChar('c_nofac', 'VoPhai', { level: 30, faction: '', money: 500_000 });
  const noFacRes = createTong('c_nofac', 'BangTest2', 'justice');
  assert.equal(noFacRes.ok, false);
  assert.match(noFacRes.error ?? '', /môn phái/i);

  seedChar('c_poor', 'Ngheo', { level: 30, money: 50_000 });
  const poorRes = createTong('c_poor', 'BangTest3', 'justice');
  assert.equal(poorRes.ok, false);

  seedChar('c_lead', 'BangChu1', { level: 30, money: 300_000 });
  const simLead = makeSim('c_lead', 'BangChu1', { level: 30, money: 300_000 });
  const sent: Array<{ type: string; msg: unknown }> = [];
  connectSeat(simLead, sent);

  const okRes = createTong('c_lead', 'Thiên Hạ', 'justice');
  assert.equal(okRes.ok, true);
  assert.equal(simLead.money, 300_000 - TONG_CONFIG.createFee);
  assert.equal(simLead.a.tongName, 'Thiên Hạ');
  assert.equal(simLead.a.tongRole, 'leader');

  seedChar('c_dup', 'BangChu2', { level: 30, money: 300_000 });
  const dupRes = createTong('c_dup', 'thiên hạ', 'evil');
  assert.equal(dupRes.ok, false);
  assert.match(dupRes.error ?? '', /tồn tại/i);
});

test('Tong roles, permissions, fund deposit/withdraw & disband', () => {
  db.resetTongsForTest();
  clearTongStateForTest();

  seedChar('t2_lead', 'ChuBang', { level: 40, money: 500_000 });
  seedChar('t2_mem', 'ThanhVien', { level: 30, money: 200_000 });
  seedChar('t2_other', 'NguoiLa', { level: 30, money: 200_000 });

  const simLead = makeSim('t2_lead', 'ChuBang', { level: 40, money: 500_000 });
  const simMem = makeSim('t2_mem', 'ThanhVien', { level: 30, money: 200_000 });
  const simOther = makeSim('t2_other', 'NguoiLa', { level: 30, money: 200_000 });
  connectSeat(simLead, []);
  connectSeat(simMem, []);
  connectSeat(simOther, []);

  const created = createTong('t2_lead', 'Hào Kiệt', 'balance');
  assert.equal(created.ok, true);
  const tongId = created.tong!.id;

  // Xin gia nhập & duyệt
  assert.equal(handleTongAction(simMem, { op: 'apply', tongId }).ok, true);
  assert.equal(handleTongAction(simLead, { op: 'approve', charId: 't2_mem', accept: true }).ok, true);
  assert.equal(simMem.a.tongId, tongId);
  assert.equal(simMem.a.tongRole, 'member');

  // Nạp & rút quỹ
  assert.equal(handleTongAction(simMem, { op: 'deposit', amount: 50_000 }).ok, true);
  assert.equal(simMem.money, 150_000);
  assert.equal(db.getTong(tongId)?.fund, 50_000);
  // Thành viên thường không được rút quỹ
  assert.equal(handleTongAction(simMem, { op: 'withdraw', amount: 10_000 }).ok, false);
  // Bang chủ rút quỹ
  assert.equal(handleTongAction(simLead, { op: 'withdraw', amount: 20_000 }).ok, true);
  assert.equal(db.getTong(tongId)?.fund, 30_000);

  // Chặn rút vượt MAX_MONEY
  simLead.money = MAX_MONEY;
  assert.equal(handleTongAction(simLead, { op: 'withdraw', amount: 10_000 }).ok, false);

  // Phong Trưởng lão, mời người thứ 3, nhường Bang chủ
  assert.equal(handleTongAction(simLead, { op: 'setRole', charId: 't2_mem', role: 'elder' }).ok, true);
  assert.equal(simMem.a.tongRole, 'elder');
  assert.equal(handleTongAction(simMem, { op: 'invite', targetName: 'NguoiLa' }).ok, true);
  assert.equal(handleTongAction(simOther, { op: 'acceptInvite', tongId, accept: true }).ok, true);
  assert.equal(simOther.a.tongId, tongId);

  // Nhường Bang chủ & giải tán
  assert.equal(handleTongAction(simLead, { op: 'transferLeader', charId: 't2_mem' }).ok, true);
  assert.equal(simMem.a.tongRole, 'leader');
  assert.equal(handleTongAction(simLead, { op: 'disband' }).ok, false);
  assert.equal(handleTongAction(simMem, { op: 'disband' }).ok, true);
  assert.equal(db.getTong(tongId), undefined);
  assert.equal(simMem.a.tongId, '');
});

test('CityWar registration requires >= 20 members & 100k fund; City tax claims into tong fund', () => {
  db.resetTongsForTest();
  db.resetCityTreasuriesForTest();
  clearTongStateForTest();

  seedChar('cw_lead', 'CongThanhChu', { level: 50, money: 500_000 });
  const created = createTong('cw_lead', 'Thần Long', 'justice', { bypassRequirements: true, initialFund: 200_000 });
  assert.equal(created.ok, true);
  const tongId = created.tong!.id;

  // Thêm 18 thành viên => tổng 19 người (< 20): bị từ chối đăng ký Công Thành
  for (let i = 1; i <= 18; i++) {
    const cid = `cw_m_${i}`;
    seedChar(cid, `ThanhVien${i}`, { level: 30 });
    assert.equal(addMemberDirect(tongId, cid, 'member').ok, true);
  }
  const fail19 = registerCityWar(tongId, 'cw_lead', 78);
  assert.equal(fail19.ok, false);
  assert.match(fail19.error ?? '', /20 thành viên/);

  // Thêm thành viên thứ 20 => đủ 20 người: đăng ký thành công và trừ 100k quỹ
  seedChar('cw_m_19', 'ThanhVien19', { level: 30 });
  assert.equal(addMemberDirect(tongId, 'cw_m_19', 'member').ok, true);
  const ok20 = registerCityWar(tongId, 'cw_lead', 78);
  assert.equal(ok20.ok, true);
  assert.equal(db.getTong(tongId)?.fund, 100_000);

  // Gán chủ thành Tương Dương (78), ghi thuế sạp hàng & thu thuế về quỹ bang
  assert.equal(setCityOwner(78, tongId).ok, true);
  const treasury = db.getCityTreasury(78);
  assert.equal(treasury.governorTongId, tongId);
  assert.equal(treasury.governorGuild, 'Thần Long');

  db.recordCityTax(78, 1_000_000, 'money'); // 5% = 50_000
  assert.equal(db.getCityTreasury(78).taxMoney, 50_000);

  const simLead = makeSim('cw_lead', 'CongThanhChu', { level: 50 });
  connectSeat(simLead, []);
  const claimRes = handleTongAction(simLead, { op: 'claimCityTax', cityId: 78 });
  assert.equal(claimRes.ok, true);
  assert.equal(db.getTong(tongId)?.fund, 150_000);
  assert.equal(db.getCityTreasury(78).taxMoney, 0);
});

test('Combat rules & Tong chat respect tongId, cityWarMode & SQLite persistence', () => {
  const mk = (id: string, tongId: string, pk = 1, cityWarMode = false): CombatantInfo => ({
    kind: 'player', id, dead: false, pk, camp: 'justice', team: '', tongId, cityWarMode, protectedUntil: 0,
  });
  const rules = { safe: false, pvp: true };

  // Cùng bang không đánh nhau ở Chiến đấu (pk=1) và trong cityWarMode
  assert.equal(pvpAllowed(mk('a', 't1', 1), mk('b', 't1', 1)), false);
  assert.equal(canAttack(mk('a', 't1', 1, true), mk('b', 't1', 1, true), rules, 1000), false);
  // Khác bang đánh được nhau trong cityWarMode
  assert.equal(canAttack(mk('a', 't1', 1, true), mk('c', 't2', 1, true), rules, 1000), true);

  // Chat bang chỉ gửi cho thành viên cùng bang & kiểm tra SQLite flush
  db.resetTongsForTest();
  clearTongStateForTest();
  seedChar('ch_1', 'ChatA');
  seedChar('ch_2', 'ChatB');
  seedChar('ch_3', 'ChatKhac');
  const s1 = makeSim('ch_1', 'ChatA');
  const s2 = makeSim('ch_2', 'ChatB');
  const s3 = makeSim('ch_3', 'ChatKhac');
  const box1: Array<{ type: string; msg: unknown }> = [];
  const box2: Array<{ type: string; msg: unknown }> = [];
  const box3: Array<{ type: string; msg: unknown }> = [];
  connectSeat(s1, box1);
  connectSeat(s2, box2);
  connectSeat(s3, box3);

  const t = createTong('ch_1', 'Hội Quán', 'justice', { bypassRequirements: true });
  assert.equal(t.ok, true);
  assert.equal(addMemberDirect(t.tong!.id, 'ch_2', 'member').ok, true);

  box1.length = 0; box2.length = 0; box3.length = 0;
  const chatErr = tongChatSay('ch_1', 'ChatA', 'Tập kết cổng Nam!', 10_000);
  assert.equal(chatErr, null);
  assert.equal(box1.some(x => x.type === 'chat'), true);
  assert.equal(box2.some(x => x.type === 'chat'), true);
  assert.equal(box3.some(x => x.type === 'chat'), false);

  // Cooldown chat
  const spamErr = tongChatSay('ch_1', 'ChatA', 'Spam nhanh', 10_200);
  assert.match(spamErr ?? '', /chờ/i);

  // Flush & xác nhận bảng SQLite tongs + tong_members
  db.flush();
  const verifyDb = new DatabaseSync(dbFile, { readOnly: true });
  const tongRows = verifyDb.prepare('SELECT id, name FROM tongs').all() as Array<{ id: string; name: string }>;
  const memberRows = verifyDb.prepare('SELECT char_id, tong_id, role FROM tong_members').all() as Array<{ char_id: string; tong_id: string; role: string }>;
  verifyDb.close();

  assert.equal(tongRows.length, 1);
  assert.equal(tongRows[0].name, 'Hội Quán');
  assert.equal(memberRows.length, 2);
});

test('Team members inherit team leader Tong camp instead of leader faction camp', () => {
  db.resetTongsForTest();
  clearTongStateForTest();

  // Đội trưởng phái Hoa Sơn (balance) nhưng ở bang Chính phái (justice)
  seedChar('tm_lead', 'DoiTruong', { level: 90, faction: 'huashan' });
  // Thành viên phái Nga My (justice) nhưng ở bang Trung lập (balance)
  seedChar('tm_mem', 'ThanhVienNgaMy', { level: 90, faction: 'emei' });

  const sLead = makeSim('tm_lead', 'DoiTruong', { level: 90, faction: 'huashan' });
  const sMem = makeSim('tm_mem', 'ThanhVienNgaMy', { level: 90, faction: 'emei' });
  connectSeat(sLead, []);
  connectSeat(sMem, []);

  assert.equal(createTong('tm_lead', 'BangChinh', 'justice', { bypassRequirements: true }).ok, true);
  assert.equal(createTong('tm_mem', 'BangTrungLap', 'balance', { bypassRequirements: true }).ok, true);
  assert.equal(sLead.a.camp, 'justice');
  assert.equal(sMem.a.camp, 'balance');

  teamOnline('tm_lead', { sim: sLead, mapId: 78, send: () => {}, notify: () => {} });
  teamOnline('tm_mem', { sim: sMem, mapId: 78, send: () => {}, notify: () => {} });
  teamOrder('tm_lead', 'invite', 'ThanhVienNgaMy');
  teamOrder('tm_mem', 'accept', 'DoiTruong');

  assert.equal(sLead.a.camp, 'justice');
  assert.equal(sMem.a.camp, 'justice');
});
