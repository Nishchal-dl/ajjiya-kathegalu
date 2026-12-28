import '@fontsource/noto-sans-kannada/kannada-400.css';
import '@fontsource/tiro-kannada/kannada-400.css';
import './style.css';
import { render } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Choose } from './choose.jsx';
import { Plan } from './plan.jsx';

/** @template T @typedef {import('../server.js').Shown<T>} Shown */
/**
 * What every screen's component gets. `act` saves a decision, or `approve`s; it returns whether that worked.
 * @template T @typedef {{ shown: Shown<T>, act: (action: string, input: unknown) => Promise<boolean> }} ScreenProps
 */

/** By the names in `screens.js`. @type {Record<string, import('preact').ComponentType<ScreenProps<any>>>} */
const screens = { choose: Choose, plan: Plan };

/** @param {string} path @param {unknown} [input] */
async function request(path, input) {
  const response = await fetch(`/api/${path}`, input === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }).catch(() => {
    throw new Error('The review page has stopped. Start it again with node pipeline review, then reload.');
  });
  const reply = await response.json();
  if (!response.ok) throw new Error(reply.error);
  return reply;
}

/** `#/<screen>/<book>[/<episode>]`, or the list of books. */
function Page() {
  const [path, setPath] = useState(location.hash.slice(2));
  useEffect(() => {
    const changed = () => setPath(location.hash.slice(2));
    addEventListener('hashchange', changed);
    return () => removeEventListener('hashchange', changed);
  }, []);
  return path ? <Screen key={path} path={path} /> : <Books />;
}

function Books() {
  const [books, setBooks] = useState(/** @type {any[] | null} */ (null));
  const [error, setError] = useState('');
  useEffect(() => void request('books').then(setBooks, (e) => setError(e.message)), []);
  return (
    <main class="books">
      <h1>Review</h1>
      {error && <p class="error" role="alert">{error}</p>}
      {books?.length === 0 && <p>There are no books yet.</p>}
      {books?.map((book) => (
        <section key={book.name}>
          <h2 lang="kn">{book.title.kn}</h2>
          <p class="quiet">{book.title.en}</p>
          <p class="row">{book.links.map((/** @type {any} */ l) => <a key={l.path} href={`#/${l.path}`}>{l.title}</a>)}</p>
        </section>
      ))}
    </main>
  );
}

/** @param {{ path: string }} props */
function Screen({ path }) {
  const [shown, setShown] = useState(/** @type {Shown<any> | null} */ (null));
  const [error, setError] = useState('');
  useEffect(() => void request(path).then(setShown, (e) => setError(e.message)), []);
  const Component = screens[path.split('/')[0]];

  /** @param {string} action @param {unknown} input */
  async function act(action, input) {
    try {
      setShown(await request(`${path}/${action}`, input));
      setError('');
      return true;
    } catch (e) {
      setError(/** @type {Error} */ (e).message);
      return false;
    }
  }
  return (
    <>
      <header>
        <a href="#/">All books</a>
        {shown && <h1><span lang="kn">{shown.book.title.kn}</span> <span class="quiet">{shown.book.title.en}{shown.episode !== null && `, episode ${shown.episode}`}</span></h1>}
      </header>
      {error && <p class="error floating" role="alert">{error} <button class="plain" onClick={() => setError('')}>Close</button></p>}
      {shown && Component ? <Component shown={shown} act={act} /> : !error && <p class="loading">Loading…</p>}
    </>
  );
}

render(<Page />, /** @type {HTMLElement} */ (document.getElementById('page')));
