import type { TipLine } from '@vltk/shared';

export interface MergedTipSpan {
  text: string;
  muted?: boolean;
}

export type MergedTipLine = MergedTipSpan[];

/** Matches signed/unsigned numbers (with optional decimal and %) or Vietnamese min-max ranges `X đến Y`. */
const VALUE_TOKEN_RE = /[+-]?\d+(?:\.\d+)?%?(?:\s+đến\s+[+-]?\d+(?:\.\d+)?%?)?/g;

const lineText = (line: TipLine): string => line.map(s => s.text).join('');

const skeletonOf = (text: string): string => text.replace(VALUE_TOKEN_RE, '#');

function pushSpan(out: MergedTipSpan[], text: string, muted?: boolean): void {
  if (!text) return;
  const last = out[out.length - 1];
  if (last && !!last.muted === !!muted) {
    last.text += text;
    return;
  }
  out.push(muted ? { text, muted: true } : { text });
}

function mergeTwoLines(cur: string, nxt: string): MergedTipLine {
  const curMatches = [...cur.matchAll(VALUE_TOKEN_RE)];
  const nxtMatches = [...nxt.matchAll(VALUE_TOKEN_RE)];
  if (!curMatches.length || curMatches.length !== nxtMatches.length) {
    return cur === nxt ? [{ text: cur }] : [{ text: cur }, { text: ` → ${nxt}`, muted: true }];
  }

  const out: MergedTipSpan[] = [];
  let cursor = 0;
  for (let i = 0; i < curMatches.length; i++) {
    const cm = curMatches[i];
    const nm = nxtMatches[i];
    const start = cm.index ?? 0;
    const curVal = cm[0];
    const nxtVal = nm[0];

    pushSpan(out, cur.slice(cursor, start));
    pushSpan(out, curVal);
    if (nxtVal !== curVal) {
      pushSpan(out, ` → ${nxtVal}`, true);
    }
    cursor = start + curVal.length;
  }
  pushSpan(out, cur.slice(cursor));
  return out;
}

/**
 * Merge `next`-level skill attribute lines inline into `current`-level lines so next-level values
 * appear dimmed right beside current values (e.g. `45% → 55%`) instead of as a separate section.
 */
export function mergeSkillTipLines(current: TipLine[], next: TipLine[] | null): MergedTipLine[] {
  const curTexts = current.map(lineText);
  if (!next) {
    return curTexts.map(text => [{ text }]);
  }

  const nxtTexts = next.map(lineText);
  const nxtSkeletons = nxtTexts.map(skeletonOf);
  const used = new Array<boolean>(nxtTexts.length).fill(false);

  const out: MergedTipLine[] = curTexts.map(cur => {
    const skel = skeletonOf(cur);
    const matchIdx = nxtSkeletons.findIndex((s, j) => !used[j] && s === skel);
    if (matchIdx < 0) return [{ text: cur }];
    used[matchIdx] = true;
    return mergeTwoLines(cur, nxtTexts[matchIdx]);
  });

  for (let j = 0; j < nxtTexts.length; j++) {
    if (used[j]) continue;
    out.push([{ text: `${nxtTexts[j]} (cấp kế)`, muted: true }]);
  }

  return out;
}
