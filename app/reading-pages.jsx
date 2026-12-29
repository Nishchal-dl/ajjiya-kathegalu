// The reading pages: two or three real pages around the moment, once the episode is finished. Ajji
// and her indigo stay away, because these are not her words.
//
// Only the listener's own progress opens this screen, and nothing of the pages is loaded before. It
// guards against spoilers, not against someone determined: the published episode file is public.
import { useEffect, useState } from 'preact/hooks';
import { ContentNote } from './content-note.jsx';
import { CloseIcon } from './icons.jsx';
import { loadEpisode, useLoaded } from './load.js';
import { Both, ConnectionDropped, KasutiBorder, Waiting } from './parts.jsx';
import { isFinished, loadMe } from './remember.js';
import { leave, replace } from './router.jsx';
import { text } from './text.js';
import { fileUrl } from '../shared/published.js';

/** @typedef {import('../shared/published.js').BookForApp} BookForApp */
/** @typedef {import('../shared/published.js').EpisodeFile} EpisodeFile */

/** @param {{ book: string, episode: number }} props */
export function ReadingPages({ book, episode }) {
  const address = `/${book}/${episode}`;
  const loaded = useLoaded(async () => (isFinished(await loadMe(), book, episode) ? loadEpisode(book, episode) : 'not yet'), address);
  const tooEarly = loaded.status === 'ready' && loaded.value === 'not yet';
  useEffect(() => {
    if (tooEarly) replace(address);
  }, [tooEarly]);
  if (loaded.status !== 'ready') return <Waiting status={loaded.status} />;
  if (loaded.value === 'not yet') return <Waiting status="loading" />;
  return <Pages {...loaded.value} />;
}

/** @param {{ book: BookForApp, episode: EpisodeFile }} props */
function Pages({ book, episode }) {
  const [english, setEnglish] = useState(false);
  const [trouble, setTrouble] = useState(false);
  if (trouble) return <ConnectionDropped />;
  return (
    <main class="reading">
      <KasutiBorder />
      <header class="reading-top">
        <button class="icon-button" aria-label={text.close.kn} onClick={() => leave('/')}>
          <CloseIcon />
        </button>
        <h1>{episode.title.kn}</h1>
        <button class="icon-button" aria-pressed={english} aria-label={text.inEnglish.kn} onClick={() => setEnglish(!english)}>
          <span class="captions-mark">EN</span>
        </button>
      </header>
      <ContentNote note={episode.contentNote} />
      {episode.readingPages.map((page) => (
        // Another language always shows the words, not the photo.
        <Page key={`${page.page} ${english}`} book={book} page={page} english={english} onTrouble={() => setTrouble(true)} />
      ))}
    </main>
  );
}

/** @param {{ book: BookForApp, page: EpisodeFile['readingPages'][number], english: boolean, onTrouble: () => void }} props */
function Page({ book, page, english, onTrouble }) {
  const [asPhoto, setAsPhoto] = useState(false);
  const { name, translation } = book.edition;
  const words = english ? 'en' : 'kn';
  const whose = translation ? text.translatedBy(translation.translator, translation.from) : text.herOwnWords;
  return (
    <article class="reading-page" aria-label={text.pages([page.page]).kn}>
      <header>
        <Both words={english && !asPhoto ? text.translatedByMachine : whose} class="whose" />
        <p class="small" lang={english ? 'en' : undefined}>
          {[book.title[words], name[words], text.pages([page.page])[words]].join(' · ')}
        </p>
      </header>
      {asPhoto && page.photo ? (
        <img src={fileUrl(page.photo)} alt={text.pagePhoto.kn} onError={onTrouble} />
      ) : (
        page.paragraphs.map((sentences, i) => (
          <p key={i} class={english ? 'book-words in-english' : 'book-words'} lang={english ? 'en' : undefined}>
            {sentences.map((sentence, j) => (
              <>
                {j > 0 && ' '}
                <span class={sentence.used ? 'used' : undefined}>{sentence[words]}</span>
              </>
            ))}
          </p>
        ))
      )}
      {page.photo && (
        <button class="quiet" onClick={() => setAsPhoto(!asPhoto)}>
          {(asPhoto ? text.showWords : text.showPhoto).kn}
        </button>
      )}
    </article>
  );
}
