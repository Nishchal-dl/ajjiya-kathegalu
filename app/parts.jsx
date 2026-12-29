// Small pieces that more than one screen uses.
import { Link } from './router.jsx';
import { text } from './text.js';

/** @typedef {import('../shared/published.js').Both} Words */

/** Kannada with its English below it. @param {{ words: Words, class?: string }} props */
export const Both = ({ words, class: name = '' }) => (
  <p class={name}>
    {words.kn}
    <span class="english" lang="en">
      {words.en}
    </span>
  </p>
);

/** A saree border of diamonds, after Kasuti embroidery. At most once per screen. */
export const KasutiBorder = () => (
  <svg class="kasuti" aria-hidden="true">
    <pattern id="kasuti" width="20" height="12" patternUnits="userSpaceOnUse">
      <path d="M10 1L17 6L10 11L3 6Z" fill="none" stroke="currentColor" stroke-width="1.5" />
      <path d="M10 4L13 6L10 8L7 6ZM0 4L2.5 6L0 8ZM20 4L17.5 6L20 8Z" fill="currentColor" />
    </pattern>
    <rect width="100%" height="12" fill="url(#kasuti)" />
  </svg>
);

/** @param {{ words: Words, children?: import('preact').ComponentChildren }} props */
export const Message = ({ words, children }) => (
  <main class="message">
    <Both words={words} class="large" />
    {children}
  </main>
);

/** What to show until something is loaded. @param {{ status: 'loading' | 'missing' | 'failed' }} props */
export function Waiting({ status }) {
  if (status === 'loading') return <Message words={text.loading} />;
  if (status === 'failed') return <ConnectionDropped />;
  return (
    <Message words={text.notFound}>
      <Link to="/" class="button">
        {text.backToShelf.kn}
      </Link>
    </Message>
  );
}

export const ConnectionDropped = () => (
  <Message words={text.connectionDropped}>
    <button class="button" onClick={() => location.reload()}>
      {text.tryAgain.kn}
    </button>
  </Message>
);
