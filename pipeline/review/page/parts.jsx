// Pieces that more than one screen uses.
import { useEffect, useState } from 'preact/hooks';

/** @typedef {import('../../../shared/published.js').Both} Both */

/** @param {number[]} pages */
export const onPages = (pages) => `p. ${pages.length > 3 ? `${pages[0]}–${pages.at(-1)}` : pages.join(', ')}`;

/**
 * What stands in the way of an approval, and the button for it.
 * @param {{ approval: import('../server.js').Approval, unsaved: boolean, title: string, ready: string, button: string, done: string, after: import('preact').ComponentChildren, approve: () => void }} props
 */
export function Approve({ approval: { state, at, problems }, unsaved, title, ready, button, done, after, approve }) {
  if (state === 'approved' && !unsaved) {
    return (
      <section class="approve approved" role="status">
        <h3>{done}</h3>
        <p>{at && new Date(at).toLocaleString('en-IN', { dateStyle: 'long', timeStyle: 'short' })}. {after}</p>
      </section>
    );
  }
  const left = [...problems, ...(unsaved ? ['Save or confirm the words you have typed.'] : [])];
  return (
    <section class="approve">
      <h3>{title}</h3>
      {state === 'changed' && <p class="warning">Something has changed since you approved it, so it needs approving again.</p>}
      {left.length > 0 ? <ul>{left.map((p) => <li key={p}>{p}</li>)}</ul> : <p>{ready}</p>}
      <button class="button" disabled={left.length > 0} onClick={approve}>{button}</button>
    </section>
  );
}

/**
 * Words in Kannada and English that a person confirms. A suggestion only fills the boxes.
 * @param {{ name: string, saved: Both | null, start: Both | null, mark: (unsaved: boolean) => void, save: (words: Both) => Promise<boolean> }} props
 */
export function BothForm({ name, saved, start, mark, save }) {
  const [draft, setDraft] = useState(start ?? saved ?? { kn: '', en: '' });
  const isSaved = saved !== null && saved.kn === draft.kn.trim() && saved.en === draft.en.trim();
  // Words taken from a suggestion over saved ones are not saved yet.
  useEffect(() => {
    if (saved) mark(!isSaved);
  }, [isSaved]);
  /** @param {Partial<Both>} change */
  const edit = (change) => {
    setDraft({ ...draft, ...change });
    mark(true);
  };
  return (
    <form onSubmit={async (e) => { e.preventDefault(); if (await save(draft)) mark(false); }}>
      <p class="state">{isSaved ? <span class="done">Confirmed</span> : saved ? 'Changed, not confirmed yet' : draft.kn ? "The machine's suggestion. Correct it, then confirm" : 'Write it, then confirm'}</p>
      <label>What listeners read, in Kannada<input lang="kn" required value={draft.kn} onInput={(e) => edit({ kn: e.currentTarget.value })} /></label>
      <label>The same in English<input required value={draft.en} onInput={(e) => edit({ en: e.currentTarget.value })} /></label>
      {!isSaved && <button class="small-button">Confirm the {name}</button>}
    </form>
  );
}

/** Marks whole words in a line. It ignores joining marks, and punctuation between words. @param {string} kn @param {string[]} found */
export function marked(kn, found) {
  if (!found.length) return kn;
  const letters = '[\\p{L}\\p{M}\\p{N}\\u200B-\\u200D]';
  const patterns = found.map((words) => words.split(' ').map((word) => [...word.replace(/[\u200B-\u200D]/g, '')].map((c) => `${c}[\\u200B-\\u200D]*`).join('')).join('[^\\p{L}\\p{M}\\p{N}]+'));
  return kn.split(new RegExp(`(?<!${letters})(${patterns.join('|')})(?!${letters})`, 'u')).map((piece, i) => (i % 2 ? <mark key={i}>{piece}</mark> : piece));
}
