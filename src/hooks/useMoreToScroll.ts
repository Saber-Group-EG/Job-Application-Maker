import { useCallback, useEffect, useState } from 'react';

// Whether a sideways-scrolling box has more content past its end edge (the
// left in Arabic, the right in English). Tables use it to fade that edge, so
// a cut-off column reads as "scroll for more" and not as a broken cell.
// Returns a callback ref for the box and the CSS mask to put on it
// (undefined when nothing is past the end).
export function useMoreToScroll<E extends HTMLElement = HTMLDivElement>(): [(el: E | null) => void, string | undefined] {
  const [el, setEl] = useState<E | null>(null);
  const [mask, setMask] = useState<string | undefined>(undefined);
  const ref = useCallback((node: E | null) => setEl(node), []);
  useEffect(() => {
    if (!el) return;
    const check = () => {
      const max = el.scrollWidth - el.clientWidth;
      // RTL boxes scroll from 0 towards negative values in current browsers.
      const more = max > 1 && Math.abs(el.scrollLeft) < max - 1;
      setMask(more ? endFadeMask(getComputedStyle(el).direction === 'rtl' ? 'rtl' : 'ltr') : undefined);
    };
    check();
    el.addEventListener('scroll', check, { passive: true });
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(check) : null;
    ro?.observe(el);
    if (el.firstElementChild) ro?.observe(el.firstElementChild);
    return () => {
      el.removeEventListener('scroll', check);
      ro?.disconnect();
    };
  }, [el]);
  return [ref, mask];
}

/** Fades the end edge (logical: left in RTL) of a scrolling box. */
export const endFadeMask = (dir: 'rtl' | 'ltr') =>
  `linear-gradient(to ${dir === 'rtl' ? 'right' : 'left'}, transparent 0, #000 48px)`;
