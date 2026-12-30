declare module 'stream-json' {
  import type { Duplex } from 'node:stream';
  export function parserStream(options?: Record<string, unknown>): Duplex;
  export default parserStream;
}

declare module 'stream-json/filters/pick.js' {
  import type { Transform } from 'node:stream';
  interface StreamFactory<O> {
    (options?: O): unknown;
    asStream(options?: O): Transform;
  }
  export const pick: StreamFactory<{ filter: string | RegExp | ((stack: unknown[]) => boolean) }>;
  export default pick;
}

declare module 'stream-json/streamers/stream-array.js' {
  import type { Transform } from 'node:stream';
  interface StreamFactory<O> {
    (options?: O): unknown;
    asStream(options?: O): Transform;
  }
  export const streamArray: StreamFactory<Record<string, unknown>>;
  export default streamArray;
}
