import '@fontsource/noto-sans-kannada/kannada-400.css';
import '@fontsource/noto-sans-kannada/latin-400.css';
import '@fontsource/tiro-kannada/kannada-400.css';
import '@fontsource/tiro-kannada/latin-400.css';
import './style.css';
import { render } from 'preact';
import { Listening } from './listening.jsx';
import { Waiting } from './parts.jsx';
import { usePath } from './router.jsx';
import { Shelf } from './shelf.jsx';

function App() {
  const path = usePath();
  if (path === '/') return <Shelf />;
  const listening = /^\/([a-z0-9-]+)\/([1-9]\d*)$/.exec(path);
  if (listening) return <Listening book={listening[1]} episode={Number(listening[2])} />;
  return <Waiting status="missing" />;
}

render(<App />, /** @type {HTMLElement} */ (document.getElementById('app')));
