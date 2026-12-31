import { MouseEvent, PointerEvent, useRef } from 'react';

const SWIPE_DISTANCE = 32;

export interface SwipeHandlers {
  onPointerDown: (event: PointerEvent) => void;
  onPointerMove: (event: PointerEvent) => void;
  onPointerUp: () => void;
  onPointerCancel: () => void;
  onClickCapture: (event: MouseEvent) => void;
}

/**
 * Detects a touch or pen swipe along one axis on the element the returned
 * handlers are spread onto.
 *
 * @param axis The axis to watch for swipes along.
 * @param onSwipe Invoked once per gesture with the swipe's direction: -1 for
 *   left or up, 1 for right or down.
 */
export const useSwipe = (
  axis: 'x' | 'y',
  onSwipe: (direction: -1 | 1) => void,
): SwipeHandlers => {
  const start = useRef<{ x: number; y: number }>(null);
  const hasSwiped = useRef(false);

  return {
    onPointerDown: (event: PointerEvent) => {
      hasSwiped.current = false;
      // Mouse drags are left for selecting text.
      if (event.pointerType === 'mouse') {
        return;
      }
      start.current = { x: event.clientX, y: event.clientY };
    },
    onPointerMove: (event: PointerEvent) => {
      if (!start.current || hasSwiped.current) {
        return;
      }
      const dx = event.clientX - start.current.x;
      const dy = event.clientY - start.current.y;
      const along = axis === 'x' ? dx : dy;
      const across = axis === 'x' ? dy : dx;
      if (
        Math.abs(along) >= SWIPE_DISTANCE &&
        Math.abs(along) > Math.abs(across) * 2
      ) {
        hasSwiped.current = true;
        onSwipe(along < 0 ? -1 : 1);
      }
    },
    onPointerUp: () => {
      start.current = null;
    },
    onPointerCancel: () => {
      start.current = null;
    },
    // A swipe that ends over a word chip shouldn't also pick that word.
    onClickCapture: (event: MouseEvent) => {
      const shouldSuppress = hasSwiped.current;
      hasSwiped.current = false;
      // Keyboard clicks (detail 0) never come from the swipe, so let them through.
      if (shouldSuppress && event.detail > 0) {
        event.stopPropagation();
        event.preventDefault();
      }
    },
  };
};
