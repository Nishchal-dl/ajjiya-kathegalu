import { useLayoutEffect, useRef } from 'preact/hooks';
import { CloseIcon } from './icons.jsx';
import { Both } from './parts.jsx';
import { text } from './text.js';

/** @typedef {import('../shared/published.js').Passage | import('../shared/live.js').AnswerPassage} Passage */

/**
 * The page behind a book line of the story or of an answer: the book's own words, over the rest of the screen.
 * @param {{ passages: Passage[], edition: import('../shared/published.js').Edition, onClose: () => void }} props
 */
export function PassageSheet({ passages, edition, onClose }) {
  const dialog = useRef(/** @type {HTMLDialogElement | null} */ (null));
  // A modal dialog keeps the keyboard and screen readers inside, and closes with Escape or the
  // phone's back button. Closing it before it leaves the page gives the focus back to the page tag.
  useLayoutEffect(() => {
    const sheet = /** @type {HTMLDialogElement} */ (dialog.current);
    sheet.showModal();
    return () => sheet.close();
  }, []);
  const close = () => dialog.current?.close();

  const { translation, shortened } = edition;
  return (
    <dialog
      ref={dialog}
      class="sheet"
      aria-labelledby="passage-title"
      onClose={onClose}
      onClick={(event) => event.target === dialog.current && close()}
    >
      <div class="sheet-body">
        <header>
          <h2 id="passage-title">{text.inTheBook.kn}</h2>
          <button class="icon-button" aria-label={text.close.kn} onClick={close}>
            <CloseIcon />
          </button>
        </header>
        {passages.map((passage, i) => (
          <section key={i} class="passage">
            <h3 class="small">{text.pages([passage.page]).kn}</h3>
            <p class="book-words">{passage.kn}</p>
            <p class="english" lang="en">
              {passage.en}
            </p>
            {'unchecked' in passage && passage.unchecked && <Both words={text.translationUnchecked} class="small" />}
            {passage.editionNote && (
              <div class="edition-note">
                <h4 class="small">{text.editionNote.kn}</h4>
                <Both words={passage.editionNote} />
              </div>
            )}
          </section>
        ))}
        {(translation || shortened) && (
          <footer>
            {translation && <Both words={text.translatedBy(translation.translator, translation.from)} class="small" />}
            {shortened && <Both words={text.shortened} class="small" />}
          </footer>
        )}
      </div>
    </dialog>
  );
}
