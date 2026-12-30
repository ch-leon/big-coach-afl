// Private, manual use only. Serve the result behind the listening site's access
// check. Never copy it into public/, dist/, releases or CI artifacts.
import './check-caller-c.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const { lines } = JSON.parse(readFileSync(new URL('./caller-c-lines.json', import.meta.url), 'utf8'));
const pack = Buffer.concat(lines.map(({ key }) => readFileSync(join(process.env.CALLER_C_DIR, key + '.m4a'))));
mkdirSync('e2e-output', { recursive: true });
const testers = process.argv.includes('--testers');
writeFileSync(testers ? 'e2e-output/caller-testers.html' : 'e2e-output/caller-trial.html', `<!doctype html>
<html lang="en-AU">
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Big Coach · Full match with Caller C</title>
<style>
body{margin:0;padding:16px 20px;background:#061729;color:#f6fbff;font:16px/1.4 system-ui,sans-serif}
main{max-width:490px;margin:3vh auto}h1{font-size:28px;letter-spacing:-1px;margin:6px 0}
b,a{color:#93e6d1}b{letter-spacing:1.5px;font-size:13px}p{color:#d2e6f9;margin:10px 0}
button{background:#ffd446;color:#061729;width:100%;font:bold 17px system-ui;border:none;border-radius:12px;padding:15px;cursor:pointer}
a{display:inline-block;padding:10px 0}
</style>
<main>
${testers ? `<b>BIG COACH · PRIVATE PLAYTEST</b>
<h1>Coach the Reapers</h1>
<p>Your first game is a semi-final. Turn your phone sideways, turn the sound up and listen for Caller C, our AI match commentator.</p>
<button>Open Big Coach ›</button>
<p role="status">Tap Play with Caller C in the new tab, then Play the Semi. Watch at 1× to hear the most calls.</p>
<p>Already playing? You can also continue a League Career. Your dev saves work as usual.</p>
<p>Keep this link in the test group. Use it again after refreshing.</p>` : `<b>BIG COACH · PRIVATE TRIAL</b>
<h1>Take Caller C into your season</h1>
<p>Finish any match and close other dev tabs first. This opens the dev game in a new tab. Your career saves as usual.</p>
<button>Open dev with Caller C ›</button>
<p role="status">Tap Play with Caller C in the new tab. Watch a League Career match at 1× with sound on.</p>
<p>Try Player → Rename → Turbo for a named call. Reopen this link after a refresh to turn the voice back on.</p>
<a href="/assets/replay.html">‹ Recorded plays</a>`}
</main>
<script>
const dev = 'https://nrl-sim-dev.pages.dev';
const message = document.querySelector('[role=status]');
let tab;
addEventListener('message', event => {
  if (!tab || event.source !== tab || event.origin !== dev || event.data?.type !== 'caller-ready') return;
  const pack = Uint8Array.from(atob('${pack.toString('base64')}'), c => c.charCodeAt(0)).buffer;
  tab.postMessage({ type: 'caller-pack', pack }, dev, [pack]);
  tab = null;
  message.textContent = 'Ready. Continue in the game tab.';
});
document.querySelector('button').onclick = () => {
  tab = window.open(dev + '/?callerTrial=1', '_blank');
  message.textContent = tab ? 'If the new tab goes straight to the game, apply any pending game update and reopen from here.' :
    'Open this link in Safari or Chrome and allow pop-ups for this site.';
};
</script></html>`, { mode: 0o600 });
