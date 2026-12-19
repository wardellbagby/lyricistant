/** The most items an array can have before logging summarizes it. */
const MAX_LOGGED_ITEMS = 10;

const isBinary = (value: unknown): value is ArrayBuffer | ArrayBufferView =>
  value instanceof ArrayBuffer || ArrayBuffer.isView(value);

const toLoggableValue = (value: unknown): unknown => {
  if (isBinary(value)) {
    return `[${value.byteLength} bytes]`;
  }
  if (Array.isArray(value) && value.length > MAX_LOGGED_ITEMS) {
    return `[${value.length} items]`;
  }
  return value;
};

/**
 * Prepares the arguments of a message between the renderer and the platform to
 * be logged, by replacing long arrays (e.g., every lyric in the notebook, or
 * every search result) with how many items they hold, and binary data (e.g., an
 * attached audio file), whether it's an argument or one of an argument's
 * fields, with its size. Logging serializes what it's given, and doing that to
 * a whole library on every message is slow enough to make the app lag.
 */
export const toLoggableArguments = (args: unknown[]): unknown[] =>
  args.map((arg) => {
    if (
      arg == null ||
      typeof arg !== 'object' ||
      Array.isArray(arg) ||
      isBinary(arg)
    ) {
      return toLoggableValue(arg);
    }
    const record = arg as Record<string, unknown>;
    const keys = Object.keys(record);
    if (!keys.some((key) => isBinary(record[key]))) {
      return arg;
    }
    const result: Record<string, unknown> = {};
    keys.forEach((key) => {
      result[key] = toLoggableValue(record[key]);
    });
    return result;
  });
