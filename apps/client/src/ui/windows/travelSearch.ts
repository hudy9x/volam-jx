import { mapElementRate, matchesMapSeriesFilter, type MapSeriesFilter } from '@vltk/shared';

export interface TravelEntryLike {
  id: number;
  name: string;
  baseName?: string;
  type: string;
  hasMonsters?: boolean;
}

export interface TravelSearchResult<T extends TravelEntryLike> {
  activeType: string;
  items: T[];
}

export interface TravelSearchOptions<T extends TravelEntryLike> {
  entries: readonly T[];
  kinds: readonly string[];
  currentType: string;
  query: string;
  searchAll: boolean;
  manualTab?: boolean;
  seriesFilter?: MapSeriesFilter;
}

/** Lowercase without Vietnamese marks, for searching map names typed without diacritics. */
export function foldTravelQuery(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase().trim();
}

function isMatch(entry: TravelEntryLike, q: string): boolean {
  return foldTravelQuery(entry.name).includes(q) || String(entry.id) === q;
}

function isExact(entry: TravelEntryLike, q: string): boolean {
  return foldTravelQuery(entry.name) === q
    || (entry.baseName !== undefined && foldTravelQuery(entry.baseName) === q)
    || String(entry.id) === q;
}

function isPrefix(entry: TravelEntryLike, q: string): boolean {
  return foldTravelQuery(entry.name).startsWith(q);
}

function isElementFilter(filter: MapSeriesFilter): filter is Exclude<MapSeriesFilter, 'all' | 'balanced' | 'elemental'> {
  return filter !== 'all' && filter !== 'balanced' && filter !== 'elemental';
}

function sortBySeriesFilter<T extends TravelEntryLike>(items: readonly T[], filter: MapSeriesFilter): T[] {
  if (!isElementFilter(filter)) return [...items];
  return items
    .map((entry, idx) => ({ entry, idx, rate: mapElementRate(entry.id, filter) }))
    .sort((a, b) => b.rate - a.rate || a.idx - b.idx)
    .map(x => x.entry);
}

/** Resolve active tab and matching map entries for Xa phu search. */
export function resolveTravelSearch<T extends TravelEntryLike>(opts: TravelSearchOptions<T>): TravelSearchResult<T> {
  const { entries, kinds, currentType, query, searchAll, manualTab = false, seriesFilter = 'all' } = opts;
  const fallbackType = kinds.includes(currentType) ? currentType : (kinds[0] ?? '');
  const q = foldTravelQuery(query);
  const filteredEntries = seriesFilter === 'all'
    ? entries
    : sortBySeriesFilter(
        entries.filter(e => matchesMapSeriesFilter(e.id, seriesFilter, e.hasMonsters ?? true)),
        seriesFilter,
      );

  if (!q) {
    if (seriesFilter !== 'all' && searchAll) {
      return { activeType: fallbackType, items: [...filteredEntries] };
    }
    let activeType = fallbackType;
    if (seriesFilter !== 'all' && !manualTab && !filteredEntries.some(e => e.type === activeType)) {
      const firstMatchType = kinds.find(k => filteredEntries.some(e => e.type === k));
      if (firstMatchType) activeType = firstMatchType;
    }
    return {
      activeType,
      items: filteredEntries.filter(e => !activeType || e.type === activeType),
    };
  }

  if (!searchAll) {
    return {
      activeType: fallbackType,
      items: filteredEntries.filter(e => (!fallbackType || e.type === fallbackType) && isMatch(e, q)),
    };
  }

  const matchedAll = filteredEntries.filter(e => isMatch(e, q));
  if (matchedAll.length === 0) {
    return { activeType: fallbackType, items: [] };
  }

  if (manualTab) {
    return {
      activeType: fallbackType,
      items: matchedAll.filter(e => !fallbackType || e.type === fallbackType),
    };
  }

  const exact = matchedAll.find(e => isExact(e, q));
  let activeType: string;
  if (exact) {
    activeType = exact.type;
  } else if (matchedAll.every(e => e.type === matchedAll[0].type)) {
    activeType = matchedAll[0].type;
  } else {
    const prefix = matchedAll.find(e => isPrefix(e, q));
    if (prefix) {
      activeType = prefix.type;
    } else if (matchedAll.some(e => e.type === fallbackType)) {
      activeType = fallbackType;
    } else {
      activeType = matchedAll[0].type;
    }
  }

  const priority = (e: T): number => (isExact(e, q) ? 0 : e.type === activeType ? 1 : 2);
  const items = matchedAll
    .map((entry, idx) => ({ entry, idx, prio: priority(entry) }))
    .sort((a, b) => a.prio - b.prio || a.idx - b.idx)
    .map(x => x.entry);

  return { activeType, items };
}
