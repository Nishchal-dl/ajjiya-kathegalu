// Whether English captions are shown. On at first; this browser remembers the choice.
import { useState } from 'preact/hooks';

const KEY = 'ajji:captions';

/** @returns {[on: boolean, toggle: () => void]} */
export function useCaptions() {
  const [on, setOn] = useState(remembered);
  const toggle = () => {
    setOn(!on);
    try {
      localStorage.setItem(KEY, on ? 'off' : 'on');
    } catch {
      // A browser that refuses to store anything still switches them for now.
    }
  };
  return [on, toggle];
}

function remembered() {
  try {
    return localStorage.getItem(KEY) !== 'off';
  } catch {
    return true;
  }
}
