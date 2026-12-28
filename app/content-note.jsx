// The warning about a heavy subject, and where help is.
import { Both } from './parts.jsx';
import { text } from './text.js';

/** @typedef {import('../shared/published.js').ContentNote} Note */

/** Shows nothing for a book or an episode that is not marked. @param {{ note: Note | null }} props */
export const ContentNote = ({ note }) =>
  note && (
    <div class="content-note">
      <Both words={note.text} />
      <Helpline note={note} />
    </div>
  );

/** Only for suicide or self-harm. @param {{ note: Note | null }} props */
export const Helpline = ({ note }) =>
  note?.subjects.includes('self-harm') ? (
    <a class="helpline" href="tel:14416">
      <span class="number">{text.helpline.kn}</span>
      <span class="english" lang="en">
        {text.helpline.en}
      </span>
    </a>
  ) : null;
