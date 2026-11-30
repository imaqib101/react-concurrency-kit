import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useIntersectionObserver } from '../src/hooks/useIntersectionObserver';

type MutableRef<T> = { current: T };

// ---------------------------------------------------------------------------
// IntersectionObserver mock — happy-dom doesn't ship one
// ---------------------------------------------------------------------------

type IOCallback = (entries: IntersectionObserverEntry[]) => void;

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];
  callback: IOCallback;
  options: IntersectionObserverInit;
  targets: Element[] = [];
  disconnected = false;

  constructor(callback: IOCallback, options: IntersectionObserverInit = {}) {
    this.callback = callback;
    this.options = options;
    MockIntersectionObserver.instances.push(this);
  }

  observe(target: Element) {
    this.targets.push(target);
  }

  disconnect() {
    this.disconnected = true;
  }

  unobserve(target: Element) {
    this.targets = this.targets.filter((t) => t !== target);
  }

  /** Helper: fire a synthetic intersection event from tests. */
  fire(isIntersecting: boolean, target?: Element) {
    const el = target ?? this.targets[0] ?? document.createElement('div');
    this.callback([
      {
        isIntersecting,
        target: el,
        intersectionRatio: isIntersecting ? 1 : 0,
        boundingClientRect: el.getBoundingClientRect(),
        intersectionRect: new DOMRect(),
        rootBounds: null,
        time: performance.now(),
      } as IntersectionObserverEntry,
    ]);
  }
}

// ---------------------------------------------------------------------------
// Setup / teardown
// ---------------------------------------------------------------------------

beforeEach(() => {
  MockIntersectionObserver.instances = [];
  vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('useIntersectionObserver', () => {
  it('initialises with isIntersecting=false and null entry', () => {
    const { result } = renderHook(() => useIntersectionObserver());
    expect(result.current.isIntersecting).toBe(false);
    expect(result.current.entry).toBeNull();
  });

  it('exposes a ref for attaching to a DOM element', () => {
    const { result } = renderHook(() => useIntersectionObserver());
    expect(result.current.ref).toBeDefined();
  });

  it('creates an IntersectionObserver on mount (non-lazy)', () => {
    const el = document.createElement('div');
    const { result } = renderHook(() => useIntersectionObserver());

    // Attach ref manually (simulate React setting it)
    act(() => {
      (result.current.ref as MutableRef<Element | null>).current = el;
      result.current.observe();
    });

    expect(MockIntersectionObserver.instances.length).toBeGreaterThan(0);
  });

  it('updates isIntersecting when the observer fires', () => {
    const el = document.createElement('div');
    const { result } = renderHook(() => useIntersectionObserver());

    act(() => {
      (result.current.ref as MutableRef<Element | null>).current = el;
      result.current.observe();
    });

    act(() => {
      MockIntersectionObserver.instances.at(-1)!.fire(true, el);
    });

    expect(result.current.isIntersecting).toBe(true);
    expect(result.current.entry).not.toBeNull();
    expect(result.current.entry!.isIntersecting).toBe(true);
  });

  it('updates to false when target leaves viewport', () => {
    const el = document.createElement('div');
    const { result } = renderHook(() => useIntersectionObserver());

    act(() => {
      (result.current.ref as MutableRef<Element | null>).current = el;
      result.current.observe();
    });

    act(() => { MockIntersectionObserver.instances.at(-1)!.fire(true, el); });
    expect(result.current.isIntersecting).toBe(true);

    act(() => { MockIntersectionObserver.instances.at(-1)!.fire(false, el); });
    expect(result.current.isIntersecting).toBe(false);
  });

  it('disconnects after first intersection when triggerOnce=true', () => {
    const el = document.createElement('div');
    const { result } = renderHook(() =>
      useIntersectionObserver({ triggerOnce: true })
    );

    act(() => {
      (result.current.ref as MutableRef<Element | null>).current = el;
      result.current.observe();
    });

    const observer = MockIntersectionObserver.instances.at(-1)!;
    expect(observer.disconnected).toBe(false);

    act(() => { observer.fire(true, el); });

    expect(result.current.isIntersecting).toBe(true);
    expect(observer.disconnected).toBe(true);
  });

  it('does NOT disconnect on non-intersecting events when triggerOnce=true', () => {
    const el = document.createElement('div');
    const { result } = renderHook(() =>
      useIntersectionObserver({ triggerOnce: true })
    );

    act(() => {
      (result.current.ref as MutableRef<Element | null>).current = el;
      result.current.observe();
    });

    const observer = MockIntersectionObserver.instances.at(-1)!;
    act(() => { observer.fire(false, el); });
    expect(observer.disconnected).toBe(false);
  });

  it('does not create an observer immediately in lazy mode', () => {
    renderHook(() => useIntersectionObserver({ lazy: true }));
    // No observer created yet (ref is null so observe() is a no-op)
    const activeInstances = MockIntersectionObserver.instances.filter(
      (i) => !i.disconnected
    );
    expect(activeInstances.every((i) => i.targets.length === 0)).toBe(true);
  });

  it('imperative disconnect() stops the observer', () => {
    const el = document.createElement('div');
    const { result } = renderHook(() => useIntersectionObserver());

    act(() => {
      (result.current.ref as MutableRef<Element | null>).current = el;
      result.current.observe();
    });

    const observer = MockIntersectionObserver.instances.at(-1)!;
    expect(observer.disconnected).toBe(false);

    act(() => { result.current.disconnect(); });
    expect(observer.disconnected).toBe(true);
  });

  it('cleans up the observer on unmount', () => {
    const el = document.createElement('div');
    const { result, unmount } = renderHook(() => useIntersectionObserver());

    act(() => {
      (result.current.ref as MutableRef<Element | null>).current = el;
      result.current.observe();
    });

    const observer = MockIntersectionObserver.instances.at(-1)!;
    unmount();
    expect(observer.disconnected).toBe(true);
  });
});
