import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { foldTravelQuery, resolveTravelSearch, type TravelEntryLike } from '../apps/client/src/ui/windows/travelSearch.js';

interface TestEntry extends TravelEntryLike {
  tkCamp?: 'tong' | 'kim';
}

const KINDS = ['Thành thị', 'Bãi luyện công', 'Hang động', 'Chiến trường'] as const;

const ENTRIES: TestEntry[] = [
  { id: 1, name: 'Phượng Tường', baseName: 'Phượng Tường', type: 'Thành thị' },
  { id: 78, name: 'Tương Dương', baseName: 'Tương Dương', type: 'Thành thị' },
  { id: 9, name: 'Trường Giang Nguyên Đầu', baseName: 'Trường Giang Nguyên Đầu', type: 'Bãi luyện công' },
  { id: 75, name: 'Khoái Hoạt Lâm', baseName: 'Khoái Hoạt Lâm', type: 'Bãi luyện công' },
  { id: 193, name: 'Vũ Di Sơn', baseName: 'Vũ Di Sơn', type: 'Bãi luyện công' },
  { id: 224, name: 'Sa Mạc Địa Biểu', baseName: 'Sa Mạc Địa Biểu', type: 'Bãi luyện công' },
  { id: 40, name: 'Động Đình Hồ', baseName: 'Động Đình Hồ', type: 'Hang động' },
  { id: 41, name: 'Động Dương Giác', baseName: 'Động Dương Giác', type: 'Hang động' },
  { id: 323, name: 'Điểm báo danh Tống Kim (sơ cấp) · Phe Tống', baseName: 'Điểm báo danh Tống Kim (sơ cấp)', type: 'Chiến trường', tkCamp: 'tong' },
  { id: 323, name: 'Điểm báo danh Tống Kim (sơ cấp) · Phe Kim', baseName: 'Điểm báo danh Tống Kim (sơ cấp)', type: 'Chiến trường', tkCamp: 'kim' },
];

test('foldTravelQuery normalizes Vietnamese diacritics, đ/Đ, case and whitespace', () => {
  assert.equal(foldTravelQuery('  Động Đình Hồ  '), 'dong dinh ho');
  assert.equal(foldTravelQuery('Trường Giang Nguyên Đầu'), 'truong giang nguyen dau');
  assert.equal(foldTravelQuery('PHƯỢNG TƯỜNG'), 'phuong tuong');
});

test('resolveTravelSearch with searchAll=false filters only inside current tab and keeps active tab', () => {
  const res = resolveTravelSearch({
    entries: ENTRIES,
    kinds: KINDS,
    currentType: 'Thành thị',
    query: 'dong dinh ho',
    searchAll: false,
  });
  assert.equal(res.activeType, 'Thành thị');
  assert.deepEqual(res.items, []);
});

test('resolveTravelSearch with searchAll=true activates tab of exact map name (with or without diacritics) and puts exact match first', () => {
  const withoutMarks = resolveTravelSearch({
    entries: ENTRIES,
    kinds: KINDS,
    currentType: 'Thành thị',
    query: 'dong dinh ho',
    searchAll: true,
  });
  assert.equal(withoutMarks.activeType, 'Hang động');
  assert.equal(withoutMarks.items[0]?.id, 40);

  const withMarks = resolveTravelSearch({
    entries: ENTRIES,
    kinds: KINDS,
    currentType: 'Thành thị',
    query: 'Động Đình Hồ',
    searchAll: true,
  });
  assert.equal(withMarks.activeType, 'Hang động');
  assert.equal(withMarks.items[0]?.id, 40);
});

test('resolveTravelSearch with searchAll=true matches map ID including split TK 323 cards and activates its tab', () => {
  const res = resolveTravelSearch({
    entries: ENTRIES,
    kinds: KINDS,
    currentType: 'Thành thị',
    query: '323',
    searchAll: true,
  });
  assert.equal(res.activeType, 'Chiến trường');
  assert.deepEqual(res.items.map(i => i.tkCamp), ['tong', 'kim']);
});

test('resolveTravelSearch with searchAll=true activates single matching tab for partial query in another tab', () => {
  const res = resolveTravelSearch({
    entries: ENTRIES,
    kinds: KINDS,
    currentType: 'Thành thị',
    query: 'sa mac',
    searchAll: true,
  });
  assert.equal(res.activeType, 'Bãi luyện công');
  assert.deepEqual(res.items.map(i => i.id), [224]);
});

test('resolveTravelSearch with searchAll=true handles multi-tab matches and respects manualTab', () => {
  const multiEntries: TestEntry[] = [
    ...ENTRIES,
    { id: 500, name: 'Động Tiên', baseName: 'Động Tiên', type: 'Thành thị' },
  ];

  const auto = resolveTravelSearch({
    entries: multiEntries,
    kinds: KINDS,
    currentType: 'Bãi luyện công',
    query: 'dong',
    searchAll: true,
  });
  // Prefix match in 'Hang động' ('Động Đình Hồ') and 'Thành thị' ('Động Tiên');
  // first prefix match in multiEntries order is 'Hang động' (id 40).
  assert.equal(auto.activeType, 'Hang động');
  assert.deepEqual(auto.items.map(i => i.id), [40, 41, 500]);

  const manual = resolveTravelSearch({
    entries: multiEntries,
    kinds: KINDS,
    currentType: 'Thành thị',
    query: 'dong',
    searchAll: true,
    manualTab: true,
  });
  assert.equal(manual.activeType, 'Thành thị');
  assert.deepEqual(manual.items.map(i => i.id), [500]);
});

test('resolveTravelSearch with searchAll=true keeps current tab when query is empty or has no matches', () => {
  const empty = resolveTravelSearch({
    entries: ENTRIES,
    kinds: KINDS,
    currentType: 'Hang động',
    query: '   ',
    searchAll: true,
  });
  assert.equal(empty.activeType, 'Hang động');
  assert.deepEqual(empty.items.map(i => i.id), [40, 41]);

  const none = resolveTravelSearch({
    entries: ENTRIES,
    kinds: KINDS,
    currentType: 'Hang động',
    query: 'khong ton tai',
    searchAll: true,
  });
  assert.equal(none.activeType, 'Hang động');
  assert.deepEqual(none.items, []);
});

test('TravelWindow UI wires travel-search-all checkbox, resolveTravelSearch and responsive row styles', () => {
  const travelSrc = fs.readFileSync(path.resolve('apps/client/src/ui/windows/travel.ts'), 'utf8');
  const cssSrc = fs.readFileSync(path.resolve('apps/client/src/ui/windows/travel.css'), 'utf8');

  assert.match(travelSrc, /id="travel-search-all"/);
  assert.match(travelSrc, /Tìm tất cả/);
  assert.match(travelSrc, /resolveTravelSearch\(/);
  assert.match(travelSrc, /this\.type\s*=\s*resolved\.activeType/);
  assert.match(travelSrc, /id="travel-series-filters"/);
  assert.match(travelSrc, /formatMapSeriesRates\(/);
  assert.match(travelSrc, /vltk\.travel\.search_all/);
  assert.match(travelSrc, /searchAllInput\.checked\s*=\s*this\.searchAll/);
  assert.match(travelSrc, /localStorage\.setItem\(SEARCH_ALL_STORAGE_KEY/);
  assert.match(cssSrc, /\.travel-search-row\b/);
  assert.match(cssSrc, /\.travel-search-all\b/);
  assert.match(cssSrc, /\.travel-series-filters\b/);
  assert.match(cssSrc, /\.map-series\b/);
});

test('resolveTravelSearch filters by balanced, elemental, and specific element sorted by rate descending', () => {
  const seriesEntries: TestEntry[] = [
    { id: 1, name: 'Phượng Tường', baseName: 'Phượng Tường', type: 'Thành thị', hasMonsters: false },
    { id: 340, name: 'Mạc Cao Quật', baseName: 'Mạc Cao Quật', type: 'Bãi luyện công', hasMonsters: true },
    { id: 9, name: 'Trường Giang Nguyên Đầu', baseName: 'Trường Giang Nguyên Đầu', type: 'Hang động', hasMonsters: true }, // Hoa 0.6, Tho 0.3, Kim 0.1
    { id: 75, name: 'Khoái Hoạt Lâm', baseName: 'Khoái Hoạt Lâm', type: 'Bãi luyện công', hasMonsters: true }, // Moc 0.4, Hoa 0.4, Tho 0.2
    { id: 90, name: 'Phục Ngưu Sơn Đông', baseName: 'Phục Ngưu Sơn Đông', type: 'Bãi luyện công', hasMonsters: true }, // Kim 0.8, Thuy 0.2
  ];

  const balanced = resolveTravelSearch({
    entries: seriesEntries,
    kinds: KINDS,
    currentType: 'Thành thị',
    query: '',
    searchAll: false,
    seriesFilter: 'balanced',
  });
  assert.equal(balanced.activeType, 'Bãi luyện công');
  assert.deepEqual(balanced.items.map(i => i.id), [340]);

  const hoaAll = resolveTravelSearch({
    entries: seriesEntries,
    kinds: KINDS,
    currentType: 'Thành thị',
    query: '',
    searchAll: true,
    seriesFilter: 'hoa',
  });
  assert.deepEqual(hoaAll.items.map(i => i.id), [9, 75]);

  const kimAll = resolveTravelSearch({
    entries: seriesEntries,
    kinds: KINDS,
    currentType: 'Thành thị',
    query: '',
    searchAll: true,
    seriesFilter: 'kim',
  });
  assert.deepEqual(kimAll.items.map(i => i.id), [90, 9]);
});
