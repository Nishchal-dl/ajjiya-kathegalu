// Ajji's drawing: flat, with two expressions. Its size and place are set once in the style sheet and
// must stay the same in every state, so a screen changes only `speaking`.
import { text } from './text.js';

/** @param {{ speaking: boolean }} props Mouth and eyes open while she speaks; otherwise a quiet smile. */
export const Ajji = ({ speaking }) => (
  <svg class="ajji" viewBox="0 0 160 160" role="img" aria-label={text.ajji.kn}>
    {/* Hair knot, saree over the shoulders, neck. */}
    <circle cx="80" cy="19" r="15" fill="#A9AFBD" />
    <path d="M12 160C14 126 40 112 80 112S146 126 148 160Z" fill="#34406F" />
    <path d="M66 96H94V115C90 124 70 124 66 115Z" fill="#9C6547" />
    {/* Ears with studs, face, hair parted in the middle. */}
    <circle cx="45" cy="72" r="7" fill="#B87D5B" />
    <circle cx="115" cy="72" r="7" fill="#B87D5B" />
    <circle cx="44" cy="80" r="3" fill="#7A1F2B" />
    <circle cx="116" cy="80" r="3" fill="#7A1F2B" />
    <path d="M46 62C46 36 60 26 80 26S114 36 114 62V74C114 95 98 108 80 108S46 95 46 74Z" fill="#B87D5B" />
    <path d="M42 68C38 36 56 20 80 20S122 36 118 68C113 52 100 42 80 37C60 42 47 52 42 68Z" fill="#A9AFBD" />
    <circle cx="80" cy="51" r="3.5" fill="#7A1F2B" />
    {/* The border of the saree, falling from her left shoulder. */}
    <path d="M97 114L58 160H80L114 117Z" fill="#7A1F2B" />
    <g fill="none" stroke="#1E2440" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="64" cy="70" r="11" />
      <circle cx="96" cy="70" r="11" />
      <path d="M75 69Q80 66 85 69" />
      {!speaking && <path d="M58 71Q64 66 70 71M90 71Q96 66 102 71M69 91Q80 99 91 91" />}
    </g>
    {speaking && (
      <g fill="#1E2440">
        <circle cx="64" cy="70" r="3" />
        <circle cx="96" cy="70" r="3" />
        <path d="M69 88Q80 91 91 88Q89 100 80 100T69 88Z" fill="#5C1720" />
      </g>
    )}
  </svg>
);
