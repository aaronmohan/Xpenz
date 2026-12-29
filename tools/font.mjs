import subset from 'subset-font';
import { readFileSync, writeFileSync } from 'node:fs';
let t = '₹−–—‘’“”…•·→←↑↓×÷≈©é';
for (let i = 32; i < 127; i++) t += String.fromCharCode(i);
const out = await subset(readFileSync('tools/inter.ttf'), t, {
  targetFormat: 'woff2',
  variationAxes: { opsz: { min: 14, max: 32, default: 14 }, wght: { min: 400, max: 800, default: 400 } },
});
writeFileSync('src/assets/inter.woff2', out);
console.log(out.length);
