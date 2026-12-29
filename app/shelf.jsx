import { allowSound } from './audio.js';
import { ContentNote } from './content-note.jsx';
import { CopyLink } from './copy-link.jsx';
import { loadShelf, useLoaded } from './load.js';
import { Both, Waiting } from './parts.jsx';
import { isFinished, isNew, loadMe } from './remember.js';
import { Link } from './router.jsx';
import { text } from './text.js';

/** @typedef {import('../shared/published.js').BookForApp} BookForApp */
/** @typedef {import('./remember.js').Me} Me */

export function Shelf() {
  const shelf = useLoaded(async () => {
    const [books, me] = await Promise.all([loadShelf(), loadMe()]);
    return books && { books, me };
  }, '');
  if (shelf.status !== 'ready') return <Waiting status={shelf.status} />;
  const { books, me } = shelf.value;
  return (
    <main class="shelf">
      <header>
        <h1>{text.appName.kn}</h1>
        {me.link && <CopyLink link={me.link} />}
      </header>
      <Both words={text.aboutAjji} />
      {books.map((book) => (
        <Book key={book.book} book={book} me={me} />
      ))}
    </main>
  );
}

/** @param {{ book: BookForApp, me: Me }} props */
function Book({ book, me }) {
  const { translation, shortened } = book.edition;
  return (
    <article class="book" aria-labelledby={`woman-${book.book}`}>
      <h2 id={`woman-${book.book}`}>{book.woman.kn}</h2>
      <Both words={book.hook} class="hook" />
      {translation && <Both words={text.translatedBy(translation.translator, translation.from)} class="small" />}
      {shortened && <Both words={text.shortened} class="small" />}
      <ContentNote note={book.contentNote} />
      <ul>
        {book.episodes.map(({ episode, title }) => (
          <li key={episode}>
            {/* To somebody new she speaks as soon as the next screen is there, which a phone allows only after this. */}
            <Link to={`/${book.book}/${episode}`} class="episode" onFollow={isNew(me) ? allowSound : undefined}>
              <span class="small">{text.episode(episode).kn}</span>
              {title.kn}
              <span class="english" lang="en">
                {title.en}
              </span>
            </Link>
            {isFinished(me, book.book, episode) && (
              <Link to={`/${book.book}/${episode}/pages`} class="quiet">
                {text.readPages.kn}
              </Link>
            )}
          </li>
        ))}
      </ul>
    </article>
  );
}
