import '@fontsource/noto-sans-kannada/kannada-400.css';
import '@fontsource/noto-sans-kannada/latin-400.css';
import '@fontsource/tiro-kannada/kannada-400.css';
import '@fontsource/tiro-kannada/latin-400.css';
import './style.css';
import { render } from 'preact';
import { Listening } from './listening.jsx';
import { Waiting } from './parts.jsx';
import { ArriveByLink } from './private-link.jsx';
import { ReadingPages } from './reading-pages.jsx';
import { usePath } from './router.jsx';
import { Shelf } from './shelf.jsx';

function App() {
  const path = usePath();
  if (path === '/') return <Shelf />;
  if (path.startsWith('/l/')) return <ArriveByLink path={path} />;
  const [, book, episode, pages] = /^\/([a-z0-9-]+)\/([1-9]\d*)(\/pages)?$/.exec(path) ?? [];
  if (pages) return <ReadingPages key={path} book={book} episode={Number(episode)} />;
  if (book) return <Listening book={book} episode={Number(episode)} />;
  return <Waiting status="missing" />;
}

render(<App />, /** @type {HTMLElement} */ (document.getElementById('app')));
