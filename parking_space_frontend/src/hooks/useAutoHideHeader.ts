import { useEffect, useState, type RefObject } from 'react';

/** About two scrolls (two mouse-wheel notches, or a couple of short swipes) in one direction. */
const TWO_SCROLLS = 200;
const SHOW_EVENT = 'app:show-header';

/**
 * Bring the header back for a jump made by the app itself (e.g. the next step
 * of a form), so that jump isn't taken for the visitor scrolling down.
 */
export const showHeader = () => window.dispatchEvent(new Event(SHOW_EVENT));

/**
 * Hides the header after two scrolls down and shows it again after two scrolls
 * up. Always shown at the top of the page, while its menu is open, and while
 * something inside it has keyboard focus.
 */
export const useAutoHideHeader = (ref: RefObject<HTMLElement>) => {
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const position = () => {
      // Clamped: iOS reports positions past both ends while it rubber-bands.
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      return Math.min(max, Math.max(0, window.scrollY));
    };
    let last = position();
    let travelled = 0; // distance since the last change of direction; + is down
    let ignoreNext = false;

    const onScroll = () => {
      const y = position();
      const step = y - last;
      last = y;
      if (ignoreNext) { ignoreNext = false; travelled = 0; return; }
      const height = ref.current?.offsetHeight ?? 0;
      if (y <= height) { travelled = 0; setHidden(false); return; }
      if (step === 0) return;
      travelled = Math.sign(step) === Math.sign(travelled) ? travelled + step : step;
      if (travelled >= TWO_SCROLLS) {
        const inUse = ref.current?.querySelector('[aria-expanded="true"], :focus-visible');
        if (!inUse) setHidden(true);
      } else if (travelled <= -TWO_SCROLLS) {
        setHidden(false);
      }
    };

    const onShow = () => {
      setHidden(false);
      travelled = 0;
      // If the jump actually moved the page, its scroll event is still to come.
      ignoreNext = position() !== last;
    };
    const onFocusIn = (e: FocusEvent) => {
      if (e.target instanceof Element && ref.current?.contains(e.target) && e.target.matches(':focus-visible')) setHidden(false);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener(SHOW_EVENT, onShow);
    document.addEventListener('focusin', onFocusIn);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener(SHOW_EVENT, onShow);
      document.removeEventListener('focusin', onFocusIn);
    };
  }, [ref]);

  return hidden;
};
