import { useLayoutEffect, useRef } from 'preact/hooks';

/** Gives the phone's own bar the colour of the screen. @param {string} look Changes when the colour may. */
export function usePhoneBarColour(look) {
  const screen = useRef(/** @type {HTMLElement | null} */ (null));
  useLayoutEffect(() => {
    const bar = document.querySelector('meta[name="theme-color"]');
    if (!bar || !screen.current) return;
    const before = bar.getAttribute('content') ?? '';
    bar.setAttribute('content', getComputedStyle(screen.current).backgroundColor);
    return () => bar.setAttribute('content', before);
  }, [look]);
  return screen;
}
