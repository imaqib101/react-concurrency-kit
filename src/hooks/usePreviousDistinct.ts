import { useRef, useEffect } from 'react';

export function usePreviousDistinct<T>(
  value: T,
  compare: (prev: T | undefined, next: T) => boolean = (prev, next) => prev === next
): T | undefined {
  const prevRef = useRef<T | undefined>(undefined);
  const curRef = useRef<T>(value);

  const isDifferent = !compare(curRef.current, value);

  if (isDifferent) {
    prevRef.current = curRef.current;
    curRef.current = value;
  }

  useEffect(() => {
    curRef.current = value;
  }, [value]);

  return prevRef.current;
}
