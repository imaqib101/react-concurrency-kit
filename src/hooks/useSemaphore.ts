import { useCallback, useEffect, useRef, useState } from 'react';

export class SemaphoreQueueFullError extends Error {
  public readonly maxQueueSize: number;

  constructor(maxQueueSize: number) {
    super(`Semaphore queue full (maxQueueSize=${maxQueueSize})`);
    this.name = 'SemaphoreQueueFullError';
    this.maxQueueSize = maxQueueSize;
  }
}

export class SemaphoreCancelledError extends Error {
  constructor(reason = 'Semaphore waiter cancelled') {
    super(reason);
    this.name = 'SemaphoreCancelledError';
  }
}

export interface UseSemaphoreOptions {
  /** Maximum number of concurrent permits. Defaults to `1`. */
  maxConcurrent?: number;
  /** Maximum number of queued waiters before rejecting. Defaults to `Infinity`. */
  maxQueueSize?: number;
  /** Reject pending queued waiters automatically on unmount. Defaults to `true`. */
  rejectPendingOnUnmount?: boolean;
}

export interface UseSemaphoreReturn {
  /** Acquires a permit and returns a one-shot release function. */
  acquire: () => Promise<() => void>;
  /** Acquires a permit, runs `task`, and guarantees permit release in `finally`. */
  run: <T>(task: () => Promise<T>) => Promise<T>;
  /** Cancels all currently queued waiters and returns the count cancelled. */
  cancelPending: (reason?: string) => number;
  /** Number of currently active permits. */
  activeCount: number;
  /** Number of waiters currently queued. */
  queuedCount: number;
  /** Whether `activeCount >= maxConcurrent`. */
  isSaturated: boolean;
}

interface Waiter {
  resolve: (release: () => void) => void;
  reject: (err: Error) => void;
}

/**
 * React hook providing an async semaphore / concurrency gate with bounded
 * queueing, live reactive counts, and unmount cleanup.
 */
export function useSemaphore(options: UseSemaphoreOptions = {}): UseSemaphoreReturn {
  const {
    maxConcurrent = 1,
    maxQueueSize = Infinity,
    rejectPendingOnUnmount = true,
  } = options;

  if (!Number.isInteger(maxConcurrent) || maxConcurrent < 1) {
    throw new RangeError('maxConcurrent must be an integer >= 1');
  }
  if (maxQueueSize !== Infinity && (!Number.isInteger(maxQueueSize) || maxQueueSize < 0)) {
    throw new RangeError('maxQueueSize must be Infinity or an integer >= 0');
  }

  const activeRef = useRef(0);
  const queueRef = useRef<Waiter[]>([]);
  const mountedRef = useRef(true);
  const maxConcurrentRef = useRef(maxConcurrent);
  maxConcurrentRef.current = maxConcurrent;

  const [activeCount, setActiveCount] = useState(0);
  const [queuedCount, setQueuedCount] = useState(0);

  const syncCounts = useCallback(() => {
    if (mountedRef.current) {
      setActiveCount(activeRef.current);
      setQueuedCount(queueRef.current.length);
    }
  }, []);

  const createRelease = useCallback((): (() => void) => {
    let released = false;
    return () => {
      if (released) return;
      released = true;

      if (queueRef.current.length > 0 && activeRef.current <= maxConcurrentRef.current) {
        const nextWaiter = queueRef.current.shift()!;
        syncCounts();
        nextWaiter.resolve(createRelease());
        return;
      }

      activeRef.current = Math.max(0, activeRef.current - 1);
      syncCounts();
    };
  }, [syncCounts]);

  const acquire = useCallback((): Promise<() => void> => {
    if (activeRef.current < maxConcurrentRef.current) {
      activeRef.current += 1;
      syncCounts();
      return Promise.resolve(createRelease());
    }

    if (queueRef.current.length >= maxQueueSize) {
      return Promise.reject(new SemaphoreQueueFullError(maxQueueSize));
    }

    return new Promise<() => void>((resolve, reject) => {
      queueRef.current.push({ resolve, reject });
      syncCounts();
    });
  }, [createRelease, maxQueueSize, syncCounts]);

  const run = useCallback(
    async <T,>(task: () => Promise<T>): Promise<T> => {
      const release = await acquire();
      try {
        return await task();
      } finally {
        release();
      }
    },
    [acquire]
  );

  const cancelPending = useCallback(
    (reason?: string): number => {
      const pending = queueRef.current.splice(0, queueRef.current.length);
      if (pending.length > 0) {
        syncCounts();
        const err = new SemaphoreCancelledError(reason);
        for (const waiter of pending) {
          waiter.reject(err);
        }
      }
      return pending.length;
    },
    [syncCounts]
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (rejectPendingOnUnmount && queueRef.current.length > 0) {
        const pending = queueRef.current.splice(0, queueRef.current.length);
        const err = new SemaphoreCancelledError('Component unmounted');
        for (const waiter of pending) {
          waiter.reject(err);
        }
      }
    };
  }, [rejectPendingOnUnmount]);

  return {
    acquire,
    run,
    cancelPending,
    activeCount,
    queuedCount,
    isSaturated: activeCount >= maxConcurrent,
  };
}
