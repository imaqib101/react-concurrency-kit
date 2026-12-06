import { renderHook, act } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { useAbortController } from '../src/hooks/useAbortController';

describe('useAbortController', () => {
  it('provides an active, non-aborted signal initially', () => {
    const { result } = renderHook(() => useAbortController());
    expect(result.current.signal).toBeInstanceOf(AbortSignal);
    expect(result.current.signal.aborted).toBe(false);
    expect(result.current.isAborted).toBe(false);
  });

  it('aborts the current signal with an optional reason', () => {
    const { result } = renderHook(() => useAbortController());
    const initialSignal = result.current.signal;

    act(() => {
      result.current.abort('user_cancelled');
    });

    expect(initialSignal.aborted).toBe(true);
    expect(initialSignal.reason).toBe('user_cancelled');
    expect(result.current.isAborted).toBe(true);
  });

  it('aborts the previous signal when nextSignal is called by default', () => {
    const { result } = renderHook(() => useAbortController());
    const first = result.current.signal;

    let second!: AbortSignal;
    act(() => {
      second = result.current.nextSignal('superseded');
    });

    expect(first.aborted).toBe(true);
    expect(first.reason).toBe('superseded');
    expect(second.aborted).toBe(false);
    expect(result.current.signal).toBe(second);
    expect(result.current.isAborted).toBe(false);
  });

  it('keeps previous signal active when abortPrevious is false', () => {
    const { result } = renderHook(() =>
      useAbortController({ abortPrevious: false })
    );
    const first = result.current.signal;

    let second!: AbortSignal;
    act(() => {
      second = result.current.nextSignal();
    });

    expect(first.aborted).toBe(false);
    expect(second.aborted).toBe(false);
    expect(result.current.signal).toBe(second);
  });

  it('aborts the active signal on unmount by default', () => {
    const { result, unmount } = renderHook(() => useAbortController());
    const signal = result.current.signal;

    unmount();

    expect(signal.aborted).toBe(true);
    expect(signal.reason).toBe('Component unmounted');
  });

  it('does not abort on unmount when abortOnUnmount is false', () => {
    const { result, unmount } = renderHook(() =>
      useAbortController({ abortOnUnmount: false })
    );
    const signal = result.current.signal;

    unmount();

    expect(signal.aborted).toBe(false);
  });
});
