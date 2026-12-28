// Permanent random IDs for acts, scenes and lines, in the form the published files ask for.
import { randomInt } from 'node:crypto';

const LETTERS = 'abcdefghijklmnopqrstuvwxyz0123456789';

export const newId = () => Array.from({ length: 12 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
