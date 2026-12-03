import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { usePreviousDistinct } from '../src/hooks/usePreviousDistinct';

describe('usePreviousDistinct', () => {
  it('should return undefined initially and track distinct previous values', () => {
    const { result, rerender } = renderHook(({ val }) => usePreviousDistinct(val), {
      initialProps: { val: 1 },
    });

    expect(result.current).toBeUndefined();

    // Rerender with same value should not change previous distinct
    rerender({ val: 1 });
    expect(result.current).toBeUndefined();

    // Rerender with new value 2
    rerender({ val: 2 });
    expect(result.current).toBe(1);

    // Rerender with duplicate 2 should not update previous distinct
    rerender({ val: 2 });
    expect(result.current).toBe(1);

    // Rerender with 3
    rerender({ val: 3 });
    expect(result.current).toBe(2);
  });

  it('should support custom comparator function', () => {
    const { result, rerender } = renderHook(
      ({ val }) =>
        usePreviousDistinct(val, (prev, next) => prev?.id === next.id),
      {
        initialProps: { val: { id: 1, name: 'A' } },
      }
    );

    expect(result.current).toBeUndefined();

    // Rerender with same id but different name
    rerender({ val: { id: 1, name: 'A-updated' } });
    expect(result.current).toBeUndefined();

    // Rerender with new id
    rerender({ val: { id: 2, name: 'B' } });
    expect(result.current).toEqual({ id: 1, name: 'A-updated' });
  });
});
