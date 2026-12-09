import { renderHook, act } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import {
  useSemaphore,
  SemaphoreQueueFullError,
  SemaphoreCancelledError,
} from '../src/hooks/useSemaphore';

function deferred<T = void>() {
  let resolve!: (value: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('useSemaphore', () => {
  it('validates maxConcurrent and maxQueueSize options', () => {
    expect(() => renderHook(() => useSemaphore({ maxConcurrent: 0 }))).toThrow(RangeError);
    expect(() => renderHook(() => useSemaphore({ maxQueueSize: -1 }))).toThrow(RangeError);
  });

  it('bounds concurrent executions and updates active/queued counts', async () => {
    const { result } = renderHook(() => useSemaphore({ maxConcurrent: 2 }));

    const d1 = deferred<string>();
    const d2 = deferred<string>();
    const d3 = deferred<string>();

    let p1!: Promise<string>;
    let p2!: Promise<string>;
    let p3!: Promise<string>;

    act(() => {
      p1 = result.current.run(() => d1.promise);
      p2 = result.current.run(() => d2.promise);
      p3 = result.current.run(() => d3.promise);
    });

    expect(result.current.activeCount).toBe(2);
    expect(result.current.queuedCount).toBe(1);
    expect(result.current.isSaturated).toBe(true);

    await act(async () => {
      d1.resolve('one');
      await p1;
    });

    expect(result.current.activeCount).toBe(2);
    expect(result.current.queuedCount).toBe(0);

    await act(async () => {
      d2.resolve('two');
      d3.resolve('three');
      expect(await p2).toBe('two');
      expect(await p3).toBe('three');
    });

    expect(result.current.activeCount).toBe(0);
    expect(result.current.isSaturated).toBe(false);
  });

  it('rejects when maxQueueSize is exceeded', async () => {
    const { result } = renderHook(() =>
      useSemaphore({ maxConcurrent: 1, maxQueueSize: 1 })
    );

    const d1 = deferred<void>();
    const d2 = deferred<void>();

    act(() => {
      void result.current.run(() => d1.promise);
      void result.current.run(() => d2.promise);
    });

    await expect(result.current.run(async () => 'overflow')).rejects.toBeInstanceOf(
      SemaphoreQueueFullError
    );

    await act(async () => {
      d1.resolve();
      d2.resolve();
    });
  });

  it('cancels pending waiters via cancelPending and on unmount', async () => {
    const { result, unmount } = renderHook(() => useSemaphore({ maxConcurrent: 1 }));

    const blocker = deferred<void>();
    let queuedPromise!: Promise<void>;

    act(() => {
      void result.current.run(() => blocker.promise);
      queuedPromise = result.current.run(async () => {});
    });

    expect(result.current.queuedCount).toBe(1);

    let cancelled = 0;
    act(() => {
      cancelled = result.current.cancelPending('user_aborted');
    });

    expect(cancelled).toBe(1);
    expect(result.current.queuedCount).toBe(0);
    await expect(queuedPromise).rejects.toBeInstanceOf(SemaphoreCancelledError);

    let unmountPromise!: Promise<void>;
    act(() => {
      unmountPromise = result.current.run(async () => {});
    });

    unmount();
    await expect(unmountPromise).rejects.toBeInstanceOf(SemaphoreCancelledError);

    blocker.resolve();
  });

  it('makes release idempotent when using acquire directly', async () => {
    const { result } = renderHook(() => useSemaphore({ maxConcurrent: 1 }));

    let release!: () => void;
    await act(async () => {
      release = await result.current.acquire();
    });

    expect(result.current.activeCount).toBe(1);

    act(() => {
      release();
      release();
    });

    expect(result.current.activeCount).toBe(0);
  });
});
