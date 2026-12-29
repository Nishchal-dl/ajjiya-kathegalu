// The words of Ajji's shared recordings, approved kind by kind, and then how they sound.
import { useState } from 'preact/hooks';
import { Approve } from './parts.jsx';

/** @typedef {import('../recordings.js').RecordingsData} Data */
/** @typedef {Data['kinds'][number]} Kind */
/** @typedef {import('./main.jsx').ScreenProps<Data>} Props */

/** @param {Props} props */
export function Recordings({ shown, act }) {
  const { data, approvals } = shown;
  const approve = (/** @type {string} */ what) => act('approve', { what, print: approvals[what].print });
  const left = data.kinds.filter(({ kind }) => approvals[`wording:${kind}`].state !== 'approved');
  return (
    <main class="choose script recordings">
      <div class="left">
        <p class="quiet">Ajji says these in every book, so read each as if you heard it often. They are a draft until you approve them here.</p>
        {data.kinds.map((kind) => (
          <Versions key={kind.kind} kind={kind} approval={approvals[`wording:${kind.kind}`]} approve={() => approve(`wording:${kind.kind}`)} act={act} />
        ))}
      </div>
      <aside>
        <section class="approve">
          <h3>{left.length ? `Words of ${left.length} of ${data.kinds.length} kinds to approve` : 'All the words are approved'}</h3>
          {left.length > 0 && <p>{left.map(({ kind }) => kind).join(', ')}</p>}
          {!left.length && data.unvoiced > 0 && <p>Next, run <code>{data.command}</code>, then reload this page. {data.unvoiced} are not voiced yet.</p>}
        </section>
        <Approve
          approval={approvals.voice}
          unsaved={false}
          title="Approve how they sound"
          ready="Listen to each one. Approving covers exactly these recordings."
          button="Approve the sound"
          done="Sound approved"
          after="A recording made again needs a new approval."
          approve={() => approve('voice')}
        />
        <section>
          <h3>What to listen for</h3>
          <p class="quiet">A word said wrongly, or a feeling that doesn't suit. To voice one again: <code>{data.command} --again thinking-2</code></p>
        </section>
      </aside>
    </main>
  );
}

/** @param {{ kind: Kind, approval: import('../server.js').Approval, approve: () => void, act: Props['act'] }} props */
function Versions({ kind: { kind, when, rule, most, versions }, approval, approve, act }) {
  const [draft, setDraft] = useState(/** @type {{ kn: string, en: string }[] | null} */ (null));
  const shown = draft ?? versions;
  /** @param {number} at @param {Partial<{ kn: string, en: string }>} change */
  const edit = (at, change) => setDraft(shown.map(({ kn, en }, i) => (i === at ? { kn, en, ...change } : { kn, en })));
  /** @param {{ kn: string, en: string }[]} now */
  const save = async (now) => {
    if (await act('words', { kind, versions: now.map(({ kn, en }) => ({ kn, en })) })) setDraft(null);
  };
  const isApproved = approval.state === 'approved' && !draft;
  return (
    <section class="script-part" aria-label={kind}>
      <h3>{when} <span class="quiet">{kind}</span></h3>
      {rule && <p class="quiet">{rule}</p>}
      <ol class="lines">
        {shown.map((one, i) => (
          <li key={i} class="line">
            <span class="quiet">{i + 1}</span>
            <div class="said">
              <label>Kannada<textarea lang="kn" rows={2} value={one.kn} onInput={(e) => edit(i, { kn: e.currentTarget.value })} /></label>
              <label>Caption<input value={one.en} onInput={(e) => edit(i, { en: e.currentTarget.value })} /></label>
              {!draft && versions[i]?.sound && <audio controls preload="none" src={`/files/recordings/${versions[i].sound}`} />}
              {!draft && versions[i]?.isFlash && <span class="chip warn">Voiced with v4 Flash</span>}
            </div>
            <div class="line-tools">{shown.length > 1 && <button class="plain" onClick={() => setDraft(shown.filter((_, other) => other !== i))}>Take it out</button>}</div>
          </li>
        ))}
      </ol>
      {approval.problems.length > 0 && !draft && <ul class="warning">{approval.problems.map((p) => <li key={p}>{p}</li>)}</ul>}
      <p class="row">
        {isApproved && <span class="done">Approved</span>}
        {approval.state === 'changed' && !draft && <span class="warning">Changed since you approved it</span>}
        {draft && <button class="small-button" onClick={() => save(draft)}>Save the words</button>}
        {draft && <button class="plain" onClick={() => setDraft(null)}>Undo</button>}
        {!isApproved && !draft && <button class="small-button" disabled={approval.problems.length > 0} onClick={approve}>Approve these words</button>}
        {shown.length < most && <button class="plain" onClick={() => setDraft([...shown.map(({ kn, en }) => ({ kn, en })), { kn: '', en: '' }])}>Add a version</button>}
      </p>
    </section>
  );
}
