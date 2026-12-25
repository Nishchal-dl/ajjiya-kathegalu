// PROTOTYPE. Fetch parse result -> out/pages.json
import {api,OUT,writeJ,spend} from './lib.mjs'; import fs from 'node:fs';
const id=process.argv[2]; const d=await api(`/doc-ai/v1/job/${id}/download-url`,null,'GET');
const url=d.url||d.download?.url||d.download_url; console.log(Object.keys(d));
fs.writeFileSync(process.argv[3],Buffer.from(await (await fetch(url)).arrayBuffer())); spend('vision parse 7 pages',3.5);
