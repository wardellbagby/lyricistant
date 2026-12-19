/** The most items an array can have before logging summarizes it. */
const MAX_LOGGED_ITEMS = 10;

/**
 * Prepares the arguments of a message between the renderer and the platform to
 * be logged, by replacing long arrays (e.g., every lyric in the notebook, or
 * every search result) with how many items they hold. Logging serializes what
 * it's given, and doing that to a whole notebook on every message is slow
 * enough to make the app lag.
 */
export const toLoggableArguments = (args: unknown[]): unknown[] =>
  args.map((arg) =>
    Array.isArray(arg) && arg.length > MAX_LOGGED_ITEMS
      ? `[${arg.length} items]`
      : arg,
  );
