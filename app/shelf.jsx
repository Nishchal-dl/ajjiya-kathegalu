import { ContentNote } from './content-note.jsx';
import { loadShelf, useLoaded } from './load.js';
import { Both, Waiting } from './parts.jsx';
import { Link } from './router.jsx';
import { text } from './text.js';

/** @typedef {import('../shared/published.js').BookForApp} BookForApp */

export function Shelf() {
  const shelf = useLoaded(loadShelf, '');
  if (shelf.status !== 'ready') return <Waiting status={shelf.status} />;
  return (
    <main class="shelf">
      <h1>{text.appName.kn}</h1>
      <Both words={text.aboutAjji} />
      {shelf.value.map((book) => (
        <Book key={book.book} book={book} />
      ))}
    </main>
  );
}

/** @param {{ book: BookForApp }} props */
function Book({ book }) {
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
            <Link to={`/${book.book}/${episode}`} class="episode">
              <span class="small">{text.episode(episode).kn}</span>
              {title.kn}
              <span class="english" lang="en">
                {title.en}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </article>
  );
}
