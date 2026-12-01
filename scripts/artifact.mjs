// Copy the single-file build to release/rackside-mobile.html and report its size.
import { copyFileSync, mkdirSync, statSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
mkdirSync('release', { recursive: true });
copyFileSync('dist-artifact/index.html', 'release/rackside-mobile.html');
const buf = readFileSync('release/rackside-mobile.html');
const sha = createHash('sha256').update(buf).digest('hex').slice(0, 16);
console.log(`release/rackside-mobile.html ${statSync('release/rackside-mobile.html').size} bytes sha256:${sha}`);
