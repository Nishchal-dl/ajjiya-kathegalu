// The lines of the story, scrolling with her voice: the current one in the middle, the others faded.
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { text } from './text.js';

/** @typedef {ReturnType<typeof import('./playback.js').shownLines>[number]} ShownLine */
/** @typedef {(event: import('./playback.js').PlaybackEvent) => void} Send */

/** How far, in pixels, the listener scrolls before the screen stops following her. */
const LOOKING_AROUND = 24;
/** Lines longer than this many characters are set smaller, so that they fit with their caption. */
const LONG = 90;

/**
 * @param {object} props
 * @param {ShownLine[]} props.lines
 * @param {boolean} props.captions
 * @param {boolean} props.following Whether the current line is kept in the middle.
 * @param {(following: boolean) => void} props.onFollow
 * @param {Send} props.send
 */
export function Lines({ lines, captions, following, onFollow, send }) {
  const list = useRef(/** @type {HTMLOListElement | null} */ (null));
  /** Where the list was last scrolled to for her, and whether the listener moved it since. */
  const scroll = useRef({ top: 0, touched: false, first: true });
  const now = lines.find((shown) => shown.now)?.place;

  /** @param {ScrollBehavior} behavior */
  const centre = (behavior) => {
    const box = list.current;
    // The list also changes size when it goes away, at the end of the episode.
    if (!box) return;
    const line = /** @type {HTMLElement} */ (box.querySelector('[aria-current]'));
    // A line too long for the space starts at the top of it.
    const above = Math.max(8, (box.clientHeight - line.offsetHeight) / 2);
    const top = Math.min(Math.max(0, line.offsetTop - above), box.scrollHeight - box.clientHeight);
    scroll.current = { top, touched: false, first: false };
    box.scrollTo({ top, behavior });
  };

  useLayoutEffect(() => {
    if (!following) return;
    const still = scroll.current.first || matchMedia('(prefers-reduced-motion: reduce)').matches;
    centre(still ? 'instant' : 'smooth');
  }, [now, following, captions]);

  // The middle also moves when the phone turns, the fonts arrive, or the page was hidden while she went on.
  useEffect(() => {
    if (!following) return;
    const again = () => document.hidden || centre('instant');
    let measured = false;
    const size = new ResizeObserver(() => {
      if (measured) again();
      measured = true;
    });
    size.observe(/** @type {Element} */ (list.current));
    document.addEventListener('visibilitychange', again);
    document.fonts.addEventListener('loadingdone', again);
    return () => {
      size.disconnect();
      document.removeEventListener('visibilitychange', again);
      document.fonts.removeEventListener('loadingdone', again);
    };
  }, [following]);

  const touch = () => void (scroll.current.touched = true);
  // Tapping something is not looking around, even while the list is still moving to her line.
  const key = (/** @type {KeyboardEvent} */ event) => /^(Arrow|Page|Home|End)/.test(event.key) && touch();
  const focus = (/** @type {FocusEvent} */ { target }) => {
    if (target instanceof Element && target.matches(':focus-visible') && !target.closest('[aria-current]')) touch();
  };
  const lookAround = () => {
    const { top, touched } = scroll.current;
    if (following && touched && Math.abs(/** @type {Element} */ (list.current).scrollTop - top) > LOOKING_AROUND) onFollow(false);
  };
  const comeBack = () => {
    onFollow(true);
    // The button goes away, so the focus moves to the line it led to.
    /** @type {HTMLElement | null | undefined} */ (list.current?.querySelector('[aria-current] button'))?.focus({ preventScroll: true });
  };

  return (
    <section class={following ? 'stage' : 'stage looking'}>
      <ol ref={list} class="lines" onWheel={touch} onTouchMove={touch} onKeyDown={key} onFocusIn={focus} onScroll={lookAround}>
        {lines.map((shown) => (
          <LineOfStory key={shown.line.id} {...shown} captions={captions} send={send} />
        ))}
      </ol>
      <span id="replay-hint" hidden>
        {text.replayFromHere.kn}
      </span>
      {!following && (
        <button class="come-back" onClick={comeBack}>
          {text.backToAjji.kn}
        </button>
      )}
    </section>
  );
}

/** @param {ShownLine & { captions: boolean, send: Send }} props */
function LineOfStory({ line, place, now, heard, captions, send }) {
  const label = { book: null, aside: text.ajjisWords.kn, dramatised: text.ajjiImagines.kn }[line.type];
  const size = line.kn.length > LONG ? 'kannada long' : 'kannada';
  const pages = line.type === 'book' ? [...new Set(line.passages.map((p) => p.page))] : [];
  return (
    <li class={`line ${line.type === 'book' ? '' : 'ajjis-words'} ${heard ? '' : 'next'}`} aria-current={now ? 'true' : undefined} data-testid={now ? 'line' : undefined}>
      {label && <p class="small">{label}</p>}
      {heard ? (
        <button class={size} aria-describedby="replay-hint" onClick={() => send({ type: 'replay', place })}>
          {line.kn}
        </button>
      ) : (
        <p class={size}>{line.kn}</p>
      )}
      {now && captions && (
        <p class="caption" lang="en">
          {line.en}
        </p>
      )}
      {heard && line.type === 'book' && (
        <button class="page-tag" aria-label={text.seeInBook(pages).kn} onClick={() => send({ type: 'openPassage', place })}>
          <span>{now ? text.seeInBook(pages).kn : text.pages(pages).kn}</span>
        </button>
      )}
    </li>
  );
}
