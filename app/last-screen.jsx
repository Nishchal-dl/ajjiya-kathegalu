// What a listener sees when the episode is over, below Ajji: the real pages first.
import { Helpline, needsHelpline } from './content-note.jsx';
import { ForwardIcon } from './icons.jsx';
import { Link } from './router.jsx';
import { text } from './text.js';

/** @param {{ story: import('./listening.jsx').Story, helpline: boolean, onListenAgain: () => void }} props */
export function LastScreen({ story: { book, episode }, helpline, onListenAgain }) {
  const address = `/${book.book}/${episode.episode}`;
  // Its name is all that is told: not its hook, its subject or its moment.
  const next = episode.ending.kind === 'teaser' ? book.episodes.find((e) => e.episode > episode.episode) : undefined;
  return (
    <section class="last">
      <Link to={`${address}/pages`} class="button">
        {text.readPages.kn}
      </Link>
      {next ? (
        <Link to={`/${book.book}/${next.episode}`} class="next-episode">
          <span class="small">{text.nextEpisode.kn}</span>
          <span class="where-to">
            {next.title.kn}
            <ForwardIcon />
          </span>
          <span class="english" lang="en">
            {next.title.en}
          </span>
        </Link>
      ) : (
        <Link to="/" class="next-episode">
          <span class="where-to">
            {text.backToShelf.kn}
            <ForwardIcon />
          </span>
        </Link>
      )}
      {(helpline || needsHelpline(episode.contentNote)) && <Helpline />}
      <button class="quiet" onClick={onListenAgain}>
        {text.listenAgain.kn}
      </button>
    </section>
  );
}
