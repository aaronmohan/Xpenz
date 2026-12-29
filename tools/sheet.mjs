import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
const [out, h, ...names] = process.argv.slice(2);
const b = await chromium.launch({ channel: 'chrome' });
const p = await b.newPage({ viewport: { width: names.length * 400 + 10, height: Number(h) } });
await p.setContent(`<body style="margin:10px;background:#777;display:flex;gap:10px;align-items:flex-start">${names.map((n) => `<img style="width:390px" src="data:image/png;base64,${readFileSync(`shots/${n}.png`).toString('base64')}">`).join('')}`);
await p.screenshot({ path: `shots/${out}.png` }); await b.close();
