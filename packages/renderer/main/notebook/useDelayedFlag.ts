import { useEffect, useRef, useState } from 'react';

/**
 * Follows a flag, but only turns on once it's been on for a while, and stays on
 * for a minimum amount of time once it has. Made for loading indicators, so
 * that quick work never flashes one, and slow work never shows one so briefly
 * it's a flicker.
 *
 * @param isActive The flag to follow, e.g., whether something is loading.
 * @param delayMs How long the flag must be on before this turns on.
 * @param minimumMs Once this has turned on, the least amount of time it stays
 * on for, even if the flag turns off sooner.
 */
export const useDelayedFlag = (
  isActive: boolean,
  delayMs: number,
  minimumMs: number,
): boolean => {
  const [isOn, setOn] = useState(false);
  const turnedOnAt = useRef(0);

  useEffect(() => {
    if (isActive === isOn) {
      return;
    }
    const timeout = isActive
      ? setTimeout(() => {
          turnedOnAt.current = Date.now();
          setOn(true);
        }, delayMs)
      : setTimeout(
          () => setOn(false),
          Math.max(0, minimumMs - (Date.now() - turnedOnAt.current)),
        );
    // Clearing also covers the flag flipping back before either fires: it
    // never turns on for work that finished in time, and stays on if more
    // work started before the minimum ran out.
    return () => clearTimeout(timeout);
  }, [isActive, isOn, delayMs, minimumMs]);

  return isOn;
};
