// A person listens to the whole recording once, marks lines to record again, and approves it. The
// approval is for exactly those two files.
import { openReview } from '../review/server.js';
import { RECORDING, recordingContent, recordingOf } from '../recording.js';
import { eachReviewed, lines } from './second-review.js';

/** @type {import('../steps.js').Step} */
export default {
  name: 'listen',
  // Not `record`: a person who has marked a line must be able to come back and listen to the rest.
  needs: ['script'],
  forEpisode: true,
  summary: 'Open the review page, where you listen once, mark lines to record again, and approve the recording',
  options: {},

  run: (context, book, episode) => openReview(context, `listen/${book.name}/${episode}`),

  status: (book) =>
    eachReviewed(book, async (episode, _, view) => {
      const { latest, isJoined, missing } = await recordingOf(book, episode, view);
      if (!latest || missing.length || !isJoined) return { episode, state: 'to do' };
      const state = view.approvals.state(RECORDING, recordingContent(latest));
      if (state === 'approved') return { episode, state: 'done', note: `recording ${latest.run}, ${lines(latest.clips.length)}` };
      return { episode, state: 'waiting', note: state === 'changed' ? 'the recording has changed since you approved it' : 'listen to it, then approve it' };
    }),
};
