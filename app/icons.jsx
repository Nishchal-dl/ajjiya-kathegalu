// Icons are decoration: the button around one carries the words.

/** @param {{ children: import('preact').ComponentChildren }} props */
const Icon = ({ children }) => (
  <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    {children}
  </svg>
);

export const PlayIcon = () => (
  <Icon>
    <path d="M7 4L20 12L7 20Z" fill="currentColor" />
  </Icon>
);
export const PauseIcon = () => (
  <Icon>
    <path d="M8 4V20M16 4V20" stroke-width="4" stroke-linecap="butt" />
  </Icon>
);
export const MicIcon = () => (
  <Icon>
    <path d="M9 6A3 3 0 0 1 15 6V11A3 3 0 0 1 9 11ZM5 11A7 7 0 0 0 19 11M12 18V22" />
  </Icon>
);
export const BackIcon = () => (
  <Icon>
    <path d="M15 4L7 12L15 20" />
  </Icon>
);
export const ForwardIcon = () => (
  <Icon>
    <path d="M9 4L17 12L9 20" />
  </Icon>
);
export const CopyIcon = () => (
  <Icon>
    <path d="M9 9H20V21H9ZM15 9V3H4V15H9" />
  </Icon>
);
export const DoneIcon = () => (
  <Icon>
    <path d="M4 13L10 19L20 6" />
  </Icon>
);
export const CloseIcon = () => (
  <Icon>
    <path d="M5 5L19 19M19 5L5 19" />
  </Icon>
);
