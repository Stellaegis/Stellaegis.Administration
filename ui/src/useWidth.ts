import { useCallback, useState } from 'react';

/** The width of an element, followed as its panel is resized; `null` until it is drawn. The element takes the `ref`. */
export function useWidth(): [ref: (element: HTMLElement | null) => (() => void) | undefined, width: number | null] {
  const [width, setWidth] = useState<number | null>(null);
  const ref = useCallback((element: HTMLElement | null) => {
    if (!element) {
      return undefined;
    }
    const observer = new ResizeObserver(([entry]) => setWidth(entry ? entry.contentRect.width : null));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}
