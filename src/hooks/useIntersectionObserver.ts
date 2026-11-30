import { useEffect, useRef, useState, useCallback, type RefObject } from 'react';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface UseIntersectionObserverOptions extends IntersectionObserverInit {
  /**
   * If `true`, the observer disconnects after the target intersects for the
   * first time — useful for one-shot lazy loading (default: false).
   */
  triggerOnce?: boolean;
  /**
   * When `true` the hook does not attach the observer until you call
   * `observe()` explicitly (default: false — observation starts on mount).
   */
  lazy?: boolean;
}

export interface UseIntersectionObserverReturn {
  /** Attach this ref to the DOM element you want to observe. */
  ref: RefObject<Element | null>;
  /** Latest IntersectionObserverEntry; `null` before any intersection event. */
  entry: IntersectionObserverEntry | null;
  /** Whether the target is currently intersecting the root. */
  isIntersecting: boolean;
  /** Imperatively start observing (useful with `lazy: true`). */
  observe: () => void;
  /** Imperatively stop observing without unmounting. */
  disconnect: () => void;
}

// ---------------------------------------------------------------------------
// Implementation
// ---------------------------------------------------------------------------

/**
 * Production React hook that wraps `IntersectionObserver` with automatic
 * cleanup, SSR safety, `triggerOnce` lazy-load support, and imperative
 * `observe()`/`disconnect()` controls.
 *
 * @example
 * // Infinite scroll sentinel
 * const { ref, isIntersecting } = useIntersectionObserver({ threshold: 0.1 });
 * useEffect(() => { if (isIntersecting) fetchNextPage(); }, [isIntersecting]);
 * return <div ref={ref} />;
 */
export function useIntersectionObserver(
  options: UseIntersectionObserverOptions = {}
): UseIntersectionObserverReturn {
  const { triggerOnce = false, lazy = false, root, rootMargin, threshold } = options;

  const targetRef = useRef<Element | null>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);
  const [entry, setEntry] = useState<IntersectionObserverEntry | null>(null);

  const disconnect = useCallback(() => {
    if (observerRef.current) {
      observerRef.current.disconnect();
      observerRef.current = null;
    }
  }, []);

  const observe = useCallback(() => {
    // SSR guard — IntersectionObserver is browser-only.
    if (typeof IntersectionObserver === 'undefined') return;
    if (!targetRef.current) return;

    // Avoid double-registering.
    disconnect();

    const observer = new IntersectionObserver(
      ([latestEntry]) => {
        setEntry(latestEntry);
        if (triggerOnce && latestEntry.isIntersecting) {
          disconnect();
        }
      },
      { root, rootMargin, threshold }
    );

    observer.observe(targetRef.current);
    observerRef.current = observer;
  }, [root, rootMargin, threshold, triggerOnce, disconnect]);

  // Auto-start unless lazy mode is requested.
  useEffect(() => {
    if (!lazy) {
      observe();
    }
    return disconnect;
  }, [lazy, observe, disconnect]);

  return {
    ref: targetRef,
    entry,
    isIntersecting: entry?.isIntersecting ?? false,
    observe,
    disconnect,
  };
}
