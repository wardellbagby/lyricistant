import React, { useCallback, useEffect, useRef } from 'react';

/** Where on the screen a long press happened. */
export interface PressPosition {
  top: number;
  left: number;
}

const LONG_PRESS_MS = 500;
/** How far a finger or mouse can wander (e.g., while scrolling) and still count. */
const MOVE_TOLERANCE_PX = 10;

/**
 * Detects long presses (press and hold) as well as the platform's own "context
 * menu" gestures: right click, and the context menu key.
 *
 * Spread {@link handlers} on the element, and call {@link consumeLongPress} from
 * its click handler: a long press is followed by a click when the finger lifts,
 * and that click must be ignored.
 *
 * @param onLongPress Called with where the press happened.
 */
export const useLongPress = (
  onLongPress: (position: PressPosition) => void,
) => {
  const timer = useRef<number | undefined>(undefined);
  const origin = useRef<PressPosition | undefined>(undefined);
  const hasLongPressed = useRef(false);
  const callback = useRef(onLongPress);
  callback.current = onLongPress;

  const cancel = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = undefined;
  }, []);
  useEffect(() => cancel, [cancel]);

  const handlers = {
    onPointerDown: (event: React.PointerEvent) => {
      if (event.pointerType === 'mouse' && event.button !== 0) {
        return;
      }
      cancel();
      hasLongPressed.current = false;
      const position = { top: event.clientY, left: event.clientX };
      origin.current = position;
      timer.current = window.setTimeout(() => {
        timer.current = undefined;
        hasLongPressed.current = true;
        callback.current(position);
      }, LONG_PRESS_MS);
    },
    onPointerMove: (event: React.PointerEvent) => {
      if (
        origin.current &&
        Math.hypot(
          event.clientX - origin.current.left,
          event.clientY - origin.current.top,
        ) > MOVE_TOLERANCE_PX
      ) {
        cancel();
      }
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu: (event: React.MouseEvent<HTMLElement>) => {
      // Also stops the browser's own menu and iOS' text selection callout.
      event.preventDefault();
      cancel();
      if (event.clientX === 0 && event.clientY === 0) {
        // From the keyboard, so there's no pointer position to use.
        const { top, left, height } =
          event.currentTarget.getBoundingClientRect();
        callback.current({ top: top + height / 2, left: left + 24 });
      } else {
        callback.current({ top: event.clientY, left: event.clientX });
      }
    },
  };

  /** @returns Whether the click that's being handled ends a long press. */
  const consumeLongPress = (): boolean => {
    const result = hasLongPressed.current;
    hasLongPressed.current = false;
    return result;
  };

  return { handlers, consumeLongPress };
};
