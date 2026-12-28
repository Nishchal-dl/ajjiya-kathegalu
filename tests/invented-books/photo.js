// A "photo" of a printed page for the invented books: grey paper with bars where lines would be. It
// is drawn here, so nothing in it comes from a real book. A small JPEG writer is enough for that,
// because every 8 by 8 block of the picture has a single shade.

const [ACROSS, DOWN] = [60, 84];
const [PAPER, EDGE, INK] = [225, 170, 90];

/** Lines of different lengths, in paragraphs, always the same for one page. @param {number} page */
function shades(page) {
  return Array.from({ length: DOWN }, (_, y) => {
    const row = Math.floor((y - 10) / 3);
    const inText = y >= 10 && y < DOWN - 12 && (y - 10) % 3 === 0;
    const lastOfParagraph = (row + page) % 7 === 6;
    const end = lastOfParagraph ? 20 + ((page * 7 + row * 5) % 25) : ACROSS - 7;
    const start = (row + page) % 7 === 0 ? 11 : 7;
    const pageNumber = y === DOWN - 6;
    return Array.from({ length: ACROSS }, (_, x) => {
      if (x === 0 || y === 0 || x === ACROSS - 1 || y === DOWN - 1) return EDGE;
      const word = (x * 5 + row * 11 + page) % 9 !== 0;
      if (inText && x >= start && x < end && word) return INK;
      return pageNumber && (x === 29 || x === 30) ? INK : PAPER;
    });
  });
}

/** @param {number} page The number printed on the page. */
export function photoOf(page) {
  /** @type {number[]} */
  const bytes = [];
  /** @param {number} marker @param {number[]} data */
  const part = (marker, data) => bytes.push(0xff, marker, (data.length + 2) >> 8, (data.length + 2) & 255, ...data);
  const size = (/** @type {number} */ blocks) => [(blocks * 8) >> 8, (blocks * 8) & 255];

  bytes.push(0xff, 0xd8);
  part(0xdb, [0, ...Array(64).fill(8)]); // steps of 8, which make one step of a block's average one shade
  part(0xc0, [8, ...size(DOWN), ...size(ACROSS), 1, 1, 0x11, 0]);
  part(0xc4, [0x00, 0, 0, 0, 9, ...Array(12).fill(0), 0, 1, 2, 3, 4, 5, 6, 7, 8]); // nine codes of 4 bits, each its own number
  part(0xc4, [0x10, 1, ...Array(15).fill(0), 0]); // one code of 1 bit: "nothing more in this block"
  part(0xda, [1, 1, 0, 0, 63, 0]);

  let bits = '';
  let before = 128;
  for (const shade of shades(page).flat()) {
    const change = shade - before;
    before = shade;
    const length = change === 0 ? 0 : Math.abs(change).toString(2).length;
    const value = change < 0 ? change + 2 ** length - 1 : change;
    bits += length.toString(2).padStart(4, '0') + (length ? value.toString(2).padStart(length, '0') : '') + '0';
  }
  for (let i = 0; i < bits.length; i += 8) {
    const byte = parseInt(bits.slice(i, i + 8).padEnd(8, '1'), 2);
    bytes.push(byte, ...(byte === 0xff ? [0] : []));
  }
  bytes.push(0xff, 0xd9);
  return Uint8Array.from(bytes);
}
