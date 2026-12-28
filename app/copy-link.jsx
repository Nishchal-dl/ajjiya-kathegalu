import { useEffect, useState } from 'preact/hooks';
import { CopyIcon, DoneIcon } from './icons.jsx';
import { text } from './text.js';

/** Copies the private link. Its words are for screen readers only. @param {{ link: string }} props */
export function CopyLink({ link }) {
  const [result, setResult] = useState(/** @type {'copied' | 'failed' | null} */ (null));
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), 3000);
    return () => clearTimeout(timer);
  }, [result]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(new URL(link, location.origin).href);
      setResult('copied');
    } catch {
      setResult('failed');
    }
  };
  return (
    <>
      <button class="icon-button" aria-label={text.copyLink.kn} onClick={copy}>
        {result === 'copied' ? <DoneIcon /> : <CopyIcon />}
      </button>
      <span class="only-heard" role="status">
        {result === 'copied' && text.linkCopied.kn}
        {result === 'failed' && text.linkNotCopied.kn}
      </span>
    </>
  );
}
