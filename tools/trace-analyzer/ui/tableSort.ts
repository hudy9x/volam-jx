const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

function readCellValue(row: HTMLTableRowElement, cellIndex: number, type: string): number | string {
  const cell = row.cells[cellIndex];
  const raw = cell?.dataset.value ?? cell?.textContent?.trim() ?? '';
  if (type === 'number') {
    const n = Number(raw);
    return Number.isFinite(n) ? n : 0;
  }
  return raw;
}

function reorderRows(tbody: HTMLTableSectionElement, rows: HTMLTableRowElement[]): void {
  const move = (tbody as unknown as { moveBefore?: (node: Node, child: Node | null) => void }).moveBefore;
  for (const row of rows) {
    if (typeof move === 'function') move.call(tbody, row, null);
    else tbody.append(row);
  }
}

export function sortTableByButton(
  table: HTMLTableElement,
  button: HTMLButtonElement,
  statusEl?: HTMLElement | null,
): void {
  const th = button.closest('th');
  const tbody = table.tBodies[0];
  if (!th || !tbody || !table.tHead?.rows[0]) return;

  const current = th.getAttribute('aria-sort');
  const nextDir = current === 'ascending' ? 'descending' : 'ascending';

  for (const header of Array.from(table.tHead.rows[0].cells)) {
    header.removeAttribute('aria-sort');
  }
  th.setAttribute('aria-sort', nextDir);

  const colIdx = th.cellIndex;
  const colType = th.dataset.type ?? 'text';
  const factor = nextDir === 'ascending' ? 1 : -1;

  const rows = Array.from(tbody.rows);
  const keyed = rows.map(row => ({
    row,
    val: readCellValue(row, colIdx, colType),
  }));

  keyed.sort((a, b) => {
    if (colType === 'number') {
      return factor * ((a.val as number) - (b.val as number));
    }
    return factor * collator.compare(String(a.val), String(b.val));
  });

  reorderRows(
    tbody,
    keyed.map(k => k.row),
  );

  if (statusEl) {
    const label = button.textContent?.trim() ?? 'cột';
    const dirLabel = nextDir === 'ascending' ? 'tăng dần' : 'giảm dần';
    statusEl.textContent = `Đã sắp xếp theo ${label}, ${dirLabel}, ${rows.length} dòng.`;
  }
}

/**
 * Wires sortable header buttons using Invoker Commands (`commandfor` / `command="--sort"`),
 * with click-listener fallback ONLY when invoker commands are unsupported by the browser.
 */
export function wireSortableTable(table: HTMLTableElement, statusEl?: HTMLElement | null): void {
  table.addEventListener('command', (event: Event) => {
    const cmdEv = event as Event & { command?: string; source?: Element | null };
    if (cmdEv.command === '--sort' && cmdEv.source instanceof HTMLButtonElement) {
      sortTableByButton(table, cmdEv.source, statusEl);
    }
  });

  if (!('commandForElement' in HTMLButtonElement.prototype)) {
    for (const button of Array.from(table.tHead?.querySelectorAll<HTMLButtonElement>('button[command="--sort"]') ?? [])) {
      button.addEventListener('click', () => sortTableByButton(table, button, statusEl));
    }
  }
}
