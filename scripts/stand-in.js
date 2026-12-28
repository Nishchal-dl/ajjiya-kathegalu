// Runs the stand-in for Sarvam by itself, to try pipeline commands without spending: `npm run stand-in`.
import { startStandIn } from '../tests/stand-in/index.js';

const { address } = await startStandIn({ port: Number(process.argv[2] ?? 0) });
console.log(`The stand-in for Sarvam is at ${address}

To use it, set these, and put an invented book in that other folder:
  SARVAM_ADDRESS=${address}
  SARVAM_API_KEY=stand-in
  PIPELINE_FOLDER=<another folder>`);
