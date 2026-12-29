// The app's addresses. Moving between screens never reloads the page.
import { useEffect, useState } from 'preact/hooks';

const MOVED = 'ajji:moved';

/** The current address, kept up to date. */
export function usePath() {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const update = () => setPath(location.pathname);
    addEventListener('popstate', update);
    addEventListener(MOVED, update);
    return () => {
      removeEventListener('popstate', update);
      removeEventListener(MOVED, update);
    };
  }, []);
  return path;
}

/** @param {string} path */
export function go(path) {
  history.pushState({ cameFromApp: true }, '', path);
  moved();
}

/** Goes to another screen that takes this one's place, also for the back button. @param {string} path */
export function replace(path) {
  history.replaceState(history.state, '', path);
  moved();
}

/** Closes a screen: back to the one before it, or to `otherwise` if they came straight to this address. @param {string} otherwise */
export function leave(otherwise) {
  if (history.state?.cameFromApp) history.back();
  else go(otherwise);
}

function moved() {
  dispatchEvent(new Event(MOVED));
  scrollTo(0, 0);
}

/** @param {{ to: string, onFollow?: () => void, class?: string, 'aria-label'?: string, children: import('preact').ComponentChildren }} props `onFollow` runs within the tap. */
export function Link({ to, onFollow, children, ...rest }) {
  /** @param {MouseEvent} event */
  const follow = (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    onFollow?.();
    go(to);
  };
  return (
    <a href={to} onClick={follow} {...rest}>
      {children}
    </a>
  );
}
