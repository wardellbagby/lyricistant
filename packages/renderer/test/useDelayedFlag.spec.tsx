import { expect } from '@jest/globals';
import { useDelayedFlag } from '@lyricistant/renderer/notebook/useDelayedFlag';
import { act, renderHook } from '@testing-library/react';

describe('useDelayedFlag', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  const renderFlag = () =>
    renderHook(({ isActive }) => useDelayedFlag(isActive, 250, 500), {
      initialProps: { isActive: false },
    });
  const advance = (ms: number) => act(() => jest.advanceTimersByTime(ms));

  it('never turns on when the flag turns off in time', () => {
    const { result, rerender } = renderFlag();

    rerender({ isActive: true });
    advance(249);
    rerender({ isActive: false });
    advance(1_000);

    expect(result.current).toBe(false);
  });

  it('turns on once the flag has been on for the delay', () => {
    const { result, rerender } = renderFlag();

    rerender({ isActive: true });
    advance(249);
    expect(result.current).toBe(false);

    advance(1);
    expect(result.current).toBe(true);
  });

  it('stays on for the minimum, even if the flag turns off right away', () => {
    const { result, rerender } = renderFlag();
    rerender({ isActive: true });
    advance(250);

    rerender({ isActive: false });
    advance(499);
    expect(result.current).toBe(true);

    advance(1);
    expect(result.current).toBe(false);
  });

  it('turns off right away once it has been on for the minimum', () => {
    const { result, rerender } = renderFlag();
    rerender({ isActive: true });
    advance(250);
    advance(600);

    rerender({ isActive: false });
    advance(0);

    expect(result.current).toBe(false);
  });

  it('stays on when the flag turns back on during the minimum', () => {
    const { result, rerender } = renderFlag();
    rerender({ isActive: true });
    advance(250);

    rerender({ isActive: false });
    advance(200);
    rerender({ isActive: true });
    advance(1_000);

    expect(result.current).toBe(true);
  });
});
