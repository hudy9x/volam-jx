import fs from 'node:fs';
import { StringDecoder } from 'node:string_decoder';
import type { RawTraceEvent, RawTraceMetadata } from './types.js';

export interface StreamParseCallbacks {
  onMetadata?: (meta: RawTraceMetadata) => void;
  onEvent: (event: RawTraceEvent) => void;
  onProgress?: (bytesRead: number) => void;
  /** Cooperative yield interval (events) so huge chunks do not monopolize the event loop. */
  yieldEveryEvents?: number;
}

const enum State {
  RootStart = 0,
  ObjKeyOrEnd = 1,
  ObjKeyString = 2,
  ObjColon = 3,
  ObjValue = 4,
  ObjCommaOrEnd = 5,
  ArrayElemOrEnd = 6,
  ArrayCommaOrEnd = 7,
  CaptureBalanced = 8,
  SkipValue = 9,
  Done = 10,
}

const enum CaptureTarget {
  Event = 0,
  Metadata = 1,
}

function isWs(code: number): boolean {
  return code === 32 || code === 9 || code === 10 || code === 13;
}

function isDelimiter(code: number): boolean {
  return isWs(code) || code === 44 /* , */ || code === 125 /* } */ || code === 93 /* ] */;
}

/**
 * Incremental O(N) streaming parser for Chrome Performance Trace JSON.
 * Handles both `{ metadata, traceEvents: [...] }` and bare `[...]` arrays
 * without holding the entire file string or parsed event array in memory.
 */
export class TraceJsonStreamParser {
  private readonly callbacks: StreamParseCallbacks;
  private readonly decoder = new StringDecoder('utf8');
  private state: State = State.RootStart;
  private rootIsArray = false;
  private currentKey = '';
  private buf = '';
  private pos = 0;
  private bomChecked = false;

  // Incremental capture state (for strings, balanced objects/arrays)
  private captureTarget: CaptureTarget = CaptureTarget.Event;
  private captureAfterState: State = State.ObjCommaOrEnd;
  private captureStart = 0;
  private scanOffset = 0;
  private depth = 0;
  private inString = false;
  private escaped = false;
  private skipPrimitive = false;
  private skipStringOnly = false;

  private eventCount = 0;
  private bytesRead = 0;

  constructor(callbacks: StreamParseCallbacks) {
    this.callbacks = callbacks;
  }

  get totalEvents(): number {
    return this.eventCount;
  }

  push(chunk: Buffer | string): void {
    const str = typeof chunk === 'string' ? chunk : this.decoder.write(chunk);
    this.bytesRead += typeof chunk === 'string' ? Buffer.byteLength(chunk) : chunk.length;
    if (!str) return;
    this.appendAndParse(str);
    this.callbacks.onProgress?.(this.bytesRead);
  }

  async pushAsync(chunk: Buffer | string): Promise<void> {
    const str = typeof chunk === 'string' ? chunk : this.decoder.write(chunk);
    this.bytesRead += typeof chunk === 'string' ? Buffer.byteLength(chunk) : chunk.length;
    if (!str) return;
    await this.appendAndParseAsync(str);
    this.callbacks.onProgress?.(this.bytesRead);
  }

  finish(): void {
    const tail = this.decoder.end();
    if (tail) this.appendAndParse(tail);
    this.finalizeState();
  }

  async finishAsync(): Promise<void> {
    const tail = this.decoder.end();
    if (tail) await this.appendAndParseAsync(tail);
    this.finalizeState();
  }

  private finalizeState(): void {
    this.skipWhitespace();
    if (this.state !== State.Done || this.pos < this.buf.length) {
      throw new Error('File trace JSON không hợp lệ hoặc bị cắt ngang trước khi kết thúc.');
    }
  }

  private appendAndParse(str: string): void {
    let incoming = str;
    if (!this.bomChecked) {
      this.bomChecked = true;
      if (incoming.charCodeAt(0) === 0xfeff) incoming = incoming.slice(1);
    }
    if (!incoming) return;
    this.buf = this.pos === 0 ? this.buf + incoming : this.buf.slice(this.pos) + incoming;
    if (this.state === State.CaptureBalanced || this.state === State.ObjKeyString) {
      this.scanOffset = this.scanOffset - this.pos;
      this.captureStart = 0;
    }
    this.pos = 0;

    while (this.step()) {
      // continue parsing buffer
    }
  }

  private async appendAndParseAsync(str: string): Promise<void> {
    let incoming = str;
    if (!this.bomChecked) {
      this.bomChecked = true;
      if (incoming.charCodeAt(0) === 0xfeff) incoming = incoming.slice(1);
    }
    if (!incoming) return;
    this.buf = this.pos === 0 ? this.buf + incoming : this.buf.slice(this.pos) + incoming;
    if (this.state === State.CaptureBalanced || this.state === State.ObjKeyString) {
      this.scanOffset = this.scanOffset - this.pos;
      this.captureStart = 0;
    }
    this.pos = 0;

    const yieldEvery = this.callbacks.yieldEveryEvents ?? 8000;
    let sinceYield = 0;
    while (this.step()) {
      sinceYield++;
      if (yieldEvery > 0 && sinceYield >= yieldEvery) {
        sinceYield = 0;
        await new Promise<void>(resolve => setImmediate(resolve));
      }
    }
  }

  private skipWhitespace(): boolean {
    while (this.pos < this.buf.length && isWs(this.buf.charCodeAt(this.pos))) {
      this.pos++;
    }
    return this.pos < this.buf.length;
  }

  private step(): boolean {
    switch (this.state) {
      case State.Done: {
        if (!this.skipWhitespace()) {
          this.buf = '';
          this.pos = 0;
          return false;
        }
        throw new Error(`Dữ liệu dư thừa sau kết thúc JSON tại ký tự '${this.buf[this.pos]}'.`);
      }

      case State.RootStart: {
        if (!this.skipWhitespace()) return false;
        const ch = this.buf.charCodeAt(this.pos);
        if (ch === 123 /* { */) {
          this.pos++;
          this.rootIsArray = false;
          this.state = State.ObjKeyOrEnd;
          return true;
        }
        if (ch === 91 /* [ */) {
          this.pos++;
          this.rootIsArray = true;
          this.state = State.ArrayElemOrEnd;
          return true;
        }
        throw new Error('File trace phải bắt đầu bằng đối tượng JSON { ... } hoặc mảng [ ... ].');
      }

      case State.ObjKeyOrEnd: {
        if (!this.skipWhitespace()) return false;
        const ch = this.buf.charCodeAt(this.pos);
        if (ch === 125 /* } */) {
          this.pos++;
          this.state = State.Done;
          return true;
        }
        if (ch === 34 /* " */) {
          this.captureStart = this.pos;
          this.scanOffset = this.pos + 1;
          this.escaped = false;
          this.state = State.ObjKeyString;
          return true;
        }
        throw new Error(`Mong đợi tên khóa JSON hoặc '}', gặp '${this.buf[this.pos]}'.`);
      }

      case State.ObjKeyString: {
        const end = this.scanStringEnd();
        if (end < 0) return false;
        this.currentKey = JSON.parse(this.buf.slice(this.captureStart, end)) as string;
        this.pos = end;
        this.state = State.ObjColon;
        return true;
      }

      case State.ObjColon: {
        if (!this.skipWhitespace()) return false;
        if (this.buf.charCodeAt(this.pos) !== 58 /* : */) {
          throw new Error(`Mong đợi ':' sau khóa "${this.currentKey}".`);
        }
        this.pos++;
        this.state = State.ObjValue;
        return true;
      }

      case State.ObjValue: {
        if (!this.skipWhitespace()) return false;
        const ch = this.buf.charCodeAt(this.pos);
        if (this.currentKey === 'traceEvents') {
          if (ch !== 91 /* [ */) {
            throw new Error('Trường "traceEvents" phải là một mảng JSON.');
          }
          this.pos++;
          this.state = State.ArrayElemOrEnd;
          return true;
        }
        if (this.currentKey === 'metadata') {
          if (ch === 123 /* { */) {
            this.startBalancedCapture(CaptureTarget.Metadata, State.ObjCommaOrEnd);
            return true;
          }
          // null or unexpected metadata -> skip safely
          this.startSkipValue(State.ObjCommaOrEnd);
          return true;
        }
        this.startSkipValue(State.ObjCommaOrEnd);
        return true;
      }

      case State.ObjCommaOrEnd: {
        if (!this.skipWhitespace()) return false;
        const ch = this.buf.charCodeAt(this.pos);
        if (ch === 44 /* , */) {
          this.pos++;
          this.state = State.ObjKeyOrEnd;
          return true;
        }
        if (ch === 125 /* } */) {
          this.pos++;
          this.state = State.Done;
          return true;
        }
        throw new Error(`Mong đợi ',' hoặc '}' trong JSON gốc, gặp '${this.buf[this.pos]}'.`);
      }

      case State.ArrayElemOrEnd: {
        if (!this.skipWhitespace()) return false;
        const ch = this.buf.charCodeAt(this.pos);
        if (ch === 93 /* ] */) {
          this.pos++;
          this.state = this.rootIsArray ? State.Done : State.ObjCommaOrEnd;
          return true;
        }
        if (ch === 123 /* { */) {
          this.startBalancedCapture(CaptureTarget.Event, State.ArrayCommaOrEnd);
          return true;
        }
        // Fallback: non-object element in traceEvents array
        this.startSkipValue(State.ArrayCommaOrEnd);
        return true;
      }

      case State.ArrayCommaOrEnd: {
        if (!this.skipWhitespace()) return false;
        const ch = this.buf.charCodeAt(this.pos);
        if (ch === 44 /* , */) {
          this.pos++;
          this.state = State.ArrayElemOrEnd;
          return true;
        }
        if (ch === 93 /* ] */) {
          this.pos++;
          this.state = this.rootIsArray ? State.Done : State.ObjCommaOrEnd;
          return true;
        }
        throw new Error(`Mong đợi ',' hoặc ']' trong mảng traceEvents, gặp '${this.buf[this.pos]}'.`);
      }

      case State.CaptureBalanced: {
        const end = this.scanBalancedEnd();
        if (end < 0) return false;
        const raw = this.buf.slice(this.captureStart, end);
        this.pos = end;
        this.state = this.captureAfterState;
        const parsed = JSON.parse(raw);
        if (this.captureTarget === CaptureTarget.Event) {
          this.eventCount++;
          this.callbacks.onEvent(parsed as RawTraceEvent);
        } else {
          this.callbacks.onMetadata?.(parsed as RawTraceMetadata);
        }
        return true;
      }

      case State.SkipValue: {
        return this.stepSkipValue();
      }
    }
  }

  private scanStringEnd(): number {
    const len = this.buf.length;
    let i = this.scanOffset;
    while (i < len) {
      const ch = this.buf.charCodeAt(i);
      if (this.escaped) {
        this.escaped = false;
        i++;
        continue;
      }
      if (ch === 92 /* \ */) {
        this.escaped = true;
        i++;
        continue;
      }
      if (ch === 34 /* " */) {
        return i + 1;
      }
      i++;
    }
    this.scanOffset = len;
    // Keep captureStart intact at current pos
    this.pos = this.captureStart;
    return -1;
  }

  private startBalancedCapture(target: CaptureTarget, afterState: State): void {
    this.captureTarget = target;
    this.captureAfterState = afterState;
    this.captureStart = this.pos;
    this.scanOffset = this.pos + 1;
    this.depth = 1;
    this.inString = false;
    this.escaped = false;
    this.state = State.CaptureBalanced;
  }

  private scanBalancedEnd(): number {
    const len = this.buf.length;
    let i = this.scanOffset;
    while (i < len) {
      const ch = this.buf.charCodeAt(i);
      if (this.inString) {
        if (this.escaped) {
          this.escaped = false;
        } else if (ch === 92 /* \ */) {
          this.escaped = true;
        } else if (ch === 34 /* " */) {
          this.inString = false;
        }
        i++;
        continue;
      }
      if (ch === 34 /* " */) {
        this.inString = true;
      } else if (ch === 123 /* { */ || ch === 91 /* [ */) {
        this.depth++;
      } else if (ch === 125 /* } */ || ch === 93 /* ] */) {
        this.depth--;
        if (this.depth === 0) {
          return i + 1;
        }
      }
      i++;
    }
    this.scanOffset = len;
    this.pos = this.captureStart;
    return -1;
  }

  private startSkipValue(afterState: State): void {
    this.captureAfterState = afterState;
    const ch = this.buf.charCodeAt(this.pos);
    this.inString = false;
    this.escaped = false;
    this.skipStringOnly = false;
    this.skipPrimitive = false;
    if (ch === 123 /* { */ || ch === 91 /* [ */) {
      this.depth = 1;
      this.pos++;
    } else if (ch === 34 /* " */) {
      this.depth = 0;
      this.skipStringOnly = true;
      this.pos++;
    } else {
      this.depth = 0;
      this.skipPrimitive = true;
    }
    this.state = State.SkipValue;
  }

  private stepSkipValue(): boolean {
    const len = this.buf.length;
    let i = this.pos;
    if (this.skipPrimitive) {
      while (i < len) {
        if (isDelimiter(this.buf.charCodeAt(i))) {
          this.pos = i;
          this.state = this.captureAfterState;
          return true;
        }
        i++;
      }
      this.buf = '';
      this.pos = 0;
      return false;
    }
    if (this.skipStringOnly) {
      while (i < len) {
        const ch = this.buf.charCodeAt(i);
        if (this.escaped) {
          this.escaped = false;
        } else if (ch === 92 /* \ */) {
          this.escaped = true;
        } else if (ch === 34 /* " */) {
          this.pos = i + 1;
          this.state = this.captureAfterState;
          return true;
        }
        i++;
      }
      this.buf = '';
      this.pos = 0;
      return false;
    }
    while (i < len) {
      const ch = this.buf.charCodeAt(i);
      if (this.inString) {
        if (this.escaped) {
          this.escaped = false;
        } else if (ch === 92 /* \ */) {
          this.escaped = true;
        } else if (ch === 34 /* " */) {
          this.inString = false;
        }
        i++;
        continue;
      }
      if (ch === 34 /* " */) {
        this.inString = true;
      } else if (ch === 123 /* { */ || ch === 91 /* [ */) {
        this.depth++;
      } else if (ch === 125 /* } */ || ch === 93 /* ] */) {
        this.depth--;
        if (this.depth === 0) {
          this.pos = i + 1;
          this.state = this.captureAfterState;
          return true;
        }
      }
      i++;
    }
    this.buf = '';
    this.pos = 0;
    return false;
  }
}

export async function parseTraceStream(
  stream: AsyncIterable<Buffer | string>,
  callbacks: StreamParseCallbacks,
): Promise<number> {
  const parser = new TraceJsonStreamParser(callbacks);
  for await (const chunk of stream) {
    await parser.pushAsync(chunk);
  }
  await parser.finishAsync();
  return parser.totalEvents;
}

export async function parseTraceFile(
  filePath: string,
  callbacks: StreamParseCallbacks,
): Promise<{ totalEvents: number; fileSizeBytes: number }> {
  const stat = await fs.promises.stat(filePath);
  const stream = fs.createReadStream(filePath, { highWaterMark: 256 * 1024 });
  const totalEvents = await parseTraceStream(stream, callbacks);
  return { totalEvents, fileSizeBytes: stat.size };
}
