// Only deploy-dev runs this, after Vite and the offline precache have finished.
// The authenticated source holds just the game cuts. Each cut is public on dev.
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const hash = data => createHash('sha256').update(data).digest('hex');
const version = '3dc6425c311918485ee0e3581689e52f04939e782652ae1f5f272fe25516d6e4';
const key = process.env.CALLER_C_BUILD_KEY;
if (!key || process.env.VITE_APP_ENV !== 'dev' || process.env.VITE_RELEASE) {
  throw new Error('Caller C staging requires the dev deployment and its build key');
}
const response = await fetch('https://big-coach-dev-commentary.straightcooked.workers.dev/' + version + '.bin', {
  headers: { Authorization: 'Bearer ' + key }, redirect: 'error', signal: AbortSignal.timeout(30000),
});
if (!response.ok) throw new Error('Caller C source returned ' + response.status);
const data = Buffer.from(await response.arrayBuffer());
if (hash(data) !== version) throw new Error('Unexpected Caller C pack');

const { lines, devLines, openers, surnames, general, banter, reactions, contact, situations } = JSON.parse(readFileSync(new URL('./caller-c-lines.json', import.meta.url), 'utf8'));
// The original invitation still transfers only its signed-off 56 cuts. The
// dev-only additions are individual files. The match cache caps its own requests.
if (lines.reduce((sum, line) => sum + line.bytes, 0) > 500000
    || devLines.reduce((sum, line) => sum + line.bytes, 0) > 20000
    || [...openers, ...surnames].reduce((sum, line) => sum + line.bytes, 0) > 280000
    || general.reduce((sum, line) => sum + line.bytes, 0) > 300000
    || banter.reduce((sum, line) => sum + line.bytes, 0) > 130000
    || reactions.reduce((sum, line) => sum + line.bytes, 0) > 150000
    || contact.reduce((sum, line) => sum + line.bytes, 0) > 200000
    || situations.reduce((sum, line) => sum + line.bytes, 0) > 100000) throw new Error('Caller C exceeds the audio budget');
const clips = new Map();
let offset = 0;
for (const { key, bytes, sha256 } of [...lines, ...devLines, ...openers, ...surnames, ...general, ...banter, ...reactions, ...contact, ...situations]) {
  const clip = data.subarray(offset, offset + bytes);
  if (!/^[a-z0-9-]+$/.test(key) || clips.has(key) || clip.length !== bytes || hash(clip) !== sha256) {
    throw new Error('Invalid Caller C clip ' + key);
  }
  clips.set(key, clip);
  offset += bytes;
}
if (offset !== data.length) throw new Error('Unexpected extra audio');
mkdirSync('dist/audio/caller-c', { recursive: true });
for (const [key, clip] of clips) writeFileSync('dist/audio/caller-c/' + key + '.m4a', clip, { flag: 'wx' });
console.log('Verified and staged ' + clips.size + ' Caller C clips, ' + offset + ' bytes');
