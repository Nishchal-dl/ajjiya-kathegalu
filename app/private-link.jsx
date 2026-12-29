import { Listening } from './listening.jsx';
import { useLoaded } from './load.js';
import { Waiting } from './parts.jsx';
import { loadMe } from './remember.js';
import { Shelf } from './shelf.jsx';

/** Arriving by private link: opens the last book they listened to, at their place. The address stays as it is. @param {{ path: string }} props */
export function ArriveByLink({ path }) {
  const loaded = useLoaded(loadMe, path);
  if (loaded.status !== 'ready') return <Waiting status={loaded.status} />;
  const { link, places } = loaded.value;
  // Another link means that the browser refused the cookie, so this is not the link's listener.
  if (link !== path || !places[0]) return <Shelf />;
  return <Listening book={places[0].book} episode={places[0].episode} />;
}
