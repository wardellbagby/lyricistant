import { expect } from '@jest/globals';
import { useSwipe } from '@lyricistant/renderer/detail/useSwipe';
import { renderHook } from '@testing-library/react';
import { MouseEvent, PointerEvent } from 'react';

const pointer = (clientX: number, clientY = 0, pointerType = 'touch') =>
  ({ clientX, clientY, pointerType }) as PointerEvent;

const click = (detail: number) =>
  ({
    detail,
    stopPropagation: jest.fn(),
    preventDefault: jest.fn(),
  }) as unknown as MouseEvent;

describe('useSwipe', () => {
  const renderSwipe = () => {
    const onSwipe = jest.fn();
    const { result } = renderHook(() => useSwipe('x', onSwipe));
    const swipe = () => {
      result.current.onPointerDown(pointer(0));
      result.current.onPointerMove(pointer(-40));
      result.current.onPointerUp();
    };
    return { handlers: result.current, onSwipe, swipe };
  };

  it('reports a swipe once it passes the threshold', () => {
    const { onSwipe, swipe } = renderSwipe();

    swipe();

    expect(onSwipe).toHaveBeenCalledTimes(1);
    expect(onSwipe).toHaveBeenCalledWith(-1);
  });

  it('ignores mouse drags', () => {
    const { handlers, onSwipe } = renderSwipe();

    handlers.onPointerDown(pointer(0, 0, 'mouse'));
    handlers.onPointerMove(pointer(-40, 0, 'mouse'));

    expect(onSwipe).not.toHaveBeenCalled();
  });

  it('swallows the click that ends a swipe', () => {
    const { handlers, swipe } = renderSwipe();
    const event = click(1);

    swipe();
    handlers.onClickCapture(event);

    expect(event.stopPropagation).toHaveBeenCalled();
  });

  it('lets keyboard clicks through after a swipe', () => {
    const { handlers, swipe } = renderSwipe();
    const event = click(0);

    swipe();
    handlers.onClickCapture(event);

    expect(event.stopPropagation).not.toHaveBeenCalled();
    expect(event.preventDefault).not.toHaveBeenCalled();
  });

  it('only swallows one click per swipe', () => {
    const { handlers, swipe } = renderSwipe();
    const second = click(1);

    swipe();
    handlers.onClickCapture(click(1));
    handlers.onClickCapture(second);

    expect(second.stopPropagation).not.toHaveBeenCalled();
  });
});
