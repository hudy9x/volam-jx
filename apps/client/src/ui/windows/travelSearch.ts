export interface TravelEntryLike {
  id: number;
  name: string;
  baseName?: string;
  type: string;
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

/** Resolve active tab and matching map entries for Xa phu search. */
export function resolveTravelSearch<T extends TravelEntryLike>(opts: TravelSearchOptions<T>): TravelSearchResult<T> {
  const { entries, kinds, currentType, query, searchAll, manualTab = false } = opts;
  const fallbackType = kinds.includes(currentType) ? currentType : (kinds[0] ?? '');
  const q = foldTravelQuery(query);

  if (!q) {
    return {
      activeType: fallbackType,
      items: entries.filter(e => !fallbackType || e.type === fallbackType),
    };
  }

  if (!searchAll) {
    return {
      activeType: fallbackType,
      items: entries.filter(e => (!fallbackType || e.type === fallbackType) && isMatch(e, q)),
    };
  }

  const matchedAll = entries.filter(e => isMatch(e, q));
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
