import { useEffect, useState, type RefObject } from 'react';
import { ArrowDown } from 'lucide-react';
import { cn } from '@/lib/cn';

/** Still counts as "at the top" within this many pixels of scroll. */
const TOP_ZONE = 40;

/**
 * Phone-only line of text at the bottom of the first screen. The QR hero fills
 * it, so someone who came for parking can't see we offer it. Shown only at the
 * top of the page.
 *
 * Must be the last child of the hero: it sticks to the bottom of the screen
 * while the hero runs past it and rests on the hero's bottom edge otherwise,
 * so it never covers the parking section.
 */
export const ScrollToParkingHint = ({ target }: { target: RefObject<HTMLElement> }) => {
  const [atTop, setAtTop] = useState(true);

  useEffect(() => {
    const onScroll = () => setAtTop(window.scrollY <= TOP_ZONE);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const goToParking = () => {
    const el = target.current;
    if (!el) return;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // The header hides on the way down, so the section goes to the very top.
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY, behavior: calm ? 'instant' : 'smooth' });
  };

  return (
    <div
      className={cn(
        'pointer-events-none sticky bottom-0 z-10 -mt-14 flex h-14 items-end justify-center bg-gradient-to-t from-slate-950 to-transparent pb-1 transition-opacity duration-300 md:hidden',
        // `invisible` also takes it out of the tab order and screen readers
        atTop ? 'opacity-100' : 'invisible opacity-0',
      )}
    >
      <button
        type="button"
        onClick={goToParking}
        className="pointer-events-auto inline-flex min-h-11 items-center gap-1.5 px-4 text-[13px] font-medium text-white/85 focus:outline-none focus-visible:underline"
      >
        Scroll for parking spaces
        <ArrowDown aria-hidden className="h-3.5 w-3.5 motion-safe:animate-bounce" />
      </button>
    </div>
  );
};
