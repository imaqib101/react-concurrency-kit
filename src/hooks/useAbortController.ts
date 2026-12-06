import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseAbortControllerOptions {
  /**
   * When true, calling `nextSignal()` automatically aborts the previous
   * active controller before creating a new one. Defaults to `true`.
   */
  abortPrevious?: boolean;
  /**
   * When true, aborts the active controller automatically on component unmount.
   * Defaults to `true`.
   */
  abortOnUnmount?: boolean;
}

export interface UseAbortControllerReturn {
  /** Current AbortSignal (lazily created on mount/first access). */
  signal: AbortSignal;
  /**
   * Creates and returns a fresh AbortSignal, aborting the previous one if
   * `abortPrevious` is enabled (default).
   */
  nextSignal: (reason?: unknown) => AbortSignal;
  /** Aborts the current controller with an optional reason. */
  abort: (reason?: unknown) => void;
  /** Whether the current controller has been aborted. */
  isAborted: boolean;
}

/**
 * Manages an AbortController tied to the React component lifecycle,
 * preventing stale async updates on unmount or superseded requests.
 */
export function useAbortController(
  options: UseAbortControllerOptions = {}
): UseAbortControllerReturn {
  const { abortPrevious = true, abortOnUnmount = true } = options;

  const controllerRef = useRef<AbortController | null>(null);
  if (controllerRef.current === null) {
    controllerRef.current = new AbortController();
  }

  const [isAborted, setIsAborted] = useState<boolean>(false);
  const [signal, setSignal] = useState<AbortSignal>(() => controllerRef.current!.signal);

  const abort = useCallback((reason?: unknown) => {
    const controller = controllerRef.current;
    if (controller && !controller.signal.aborted) {
      controller.abort(reason);
      setIsAborted(true);
    }
  }, []);

  const nextSignal = useCallback(
    (reason?: unknown): AbortSignal => {
      const current = controllerRef.current;
      if (abortPrevious && current && !current.signal.aborted) {
        current.abort(reason);
      }
      const next = new AbortController();
      controllerRef.current = next;
      setSignal(next.signal);
      setIsAborted(false);
      return next.signal;
    },
    [abortPrevious]
  );

  useEffect(() => {
    return () => {
      if (abortOnUnmount && controllerRef.current && !controllerRef.current.signal.aborted) {
        controllerRef.current.abort('Component unmounted');
      }
    };
  }, [abortOnUnmount]);

  return {
    signal,
    nextSignal,
    abort,
    isAborted,
  };
}
