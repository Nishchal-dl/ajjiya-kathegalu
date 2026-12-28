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
