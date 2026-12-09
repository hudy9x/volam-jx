export interface DiagEntry {
  at: string;
  ms: number;
  ev: string;
  detail?: Record<string, unknown>;
}

const DIAG_KEY = 'vltk.diag.log';
const MAX_ENTRIES = 40;
let installed = false;

export function readDiagLog(): DiagEntry[] {
  try {
    const raw = localStorage.getItem(DIAG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as DiagEntry[]) : [];
  } catch {
    return [];
  }
}

export function logDiag(ev: string, detail?: Record<string, unknown>): void {
  const entry: DiagEntry = {
    at: new Date().toISOString(),
    ms: Date.now(),
    ev,
    ...(detail ? { detail } : {}),
  };
  try {
    const entries = readDiagLog();
    entries.push(entry);
    if (entries.length > MAX_ENTRIES) {
      entries.splice(0, entries.length - MAX_ENTRIES);
    }
    localStorage.setItem(DIAG_KEY, JSON.stringify(entries));
  } catch {
    /* localStorage may be unavailable or full */
  }
  console.warn('[vltk:diag]', ev, detail ?? '');
}

export function dumpPreviousDiagLog(): void {
  const entries = readDiagLog();
  if (entries.length > 0) {
    console.info('[vltk:diag] sự kiện phiên trước:', entries.slice(-15));
  }
}

export function installDiagListeners(): void {
  if (installed) return;
  installed = true;

  window.addEventListener('beforeunload', () => logDiag('window:beforeunload'));
  window.addEventListener('pagehide', e => logDiag('window:pagehide', { persisted: e.persisted }));
  window.addEventListener('error', e => logDiag('window:error', {
    message: e.message,
    filename: e.filename,
    lineno: e.lineno,
    colno: e.colno,
  }));
  window.addEventListener('unhandledrejection', e => logDiag('window:unhandledrejection', {
    reason: String(e.reason),
  }));

  if (import.meta.hot) {
    import.meta.hot.on('vite:beforeFullReload', payload => {
      logDiag('vite:beforeFullReload', payload ? { ...(payload as object) } : undefined);
    });
    import.meta.hot.on('vite:ws:disconnect', () => {
      logDiag('vite:ws:disconnect');
    });
  }
}
