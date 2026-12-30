import manifest from '../../scripts/caller-c-lines.json';
import { devCommentaryOn } from './flags';
import { beginTrial, currentTrial } from './callerTrial';

const listeningSite = 'https://big-coach-caller-c.straightcooked.workers.dev';
const byteCount = manifest.lines.reduce((sum, line) => sum + line.bytes, 0);

// One authenticated transfer in manifest order. Reject the whole pack on version
// skew so a stale listening page can't call the wrong player or ruling.
export async function verifyTrialPack(pack: ArrayBuffer): Promise<Map<string, ArrayBuffer>> {
  if (pack.byteLength !== byteCount || byteCount > 500_000) throw new Error('Wrong pack size');
  const clips = new Map<string, ArrayBuffer>();
  let offset = 0;
  for (const { key, bytes, sha256 } of manifest.lines) {
    const clip = pack.slice(offset, offset + bytes);
    const hash = await crypto.subtle.digest('SHA-256', clip);
    if (Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('') !== sha256) {
      throw new Error('Wrong clip');
    }
    clips.set(import.meta.env.BASE_URL + 'audio/caller-c/' + key + '.m4a', clip);
    offset += bytes;
  }
  return clips;
}

export function receiveTrialPack(opener: Window): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    function cleanup() {
      clearTimeout(timer);
      window.removeEventListener('message', receive);
    }
    function receive(event: MessageEvent) {
      if (event.origin !== listeningSite || event.source !== opener || event.data?.type !== 'caller-pack') return;
      cleanup();
      const pack = event.data.pack;
      if (pack instanceof ArrayBuffer) resolve(pack);
      else reject(new Error('Missing audio'));
    }
    const timer = setTimeout(() => { cleanup(); reject(new Error('Trial timed out')); }, 10_000);
    window.addEventListener('message', receive);
    try { opener.postMessage({ type: 'caller-ready' }, listeningSite); }
    catch (error) { cleanup(); reject(error); }
  });
}

function requestPlayback(): void {
  try {
    const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession;
    if (session) session.type = 'playback';
  } catch { /* Keep normal sound on devices without session selection. */ }
}

// A separate, deliberate tap works before the match AudioContext exists.
function soundCheck(panel: HTMLElement, clip: ArrayBuffer): () => void {
  const url = URL.createObjectURL(new Blob([clip], { type: 'audio/mp4' }));
  const sample = new Audio(url);
  const check = document.createElement('button');
  check.style.cssText = 'border:1px solid #93e6d1;border-radius:12px;color:#93e6d1;background:#0e353e;padding:12px;margin-bottom:12px;font:bold 16px system-ui';
  check.textContent = '▶ Check sound · “One to beat!”';
  check.onclick = () => {
    requestPlayback();
    sample.currentTime = 0;
    void sample.play().catch(() => { check.textContent = 'Tap to retry sound'; });
  };
  panel.append(check);
  return () => { sample.pause(); URL.revokeObjectURL(url); };
}

export async function launchCallerTrial(): Promise<void> {
  const panel = document.createElement('section');
  panel.style.cssText = 'position:fixed;inset:0;z-index:9999;display:grid;place-content:center;text-align:center;padding:20px;background:#061729;overflow:auto';
  const title = document.createElement('h1');
  title.textContent = 'Caller C';
  title.style.margin = '0';
  const message = document.createElement('p');
  message.setAttribute('role', 'status');
  message.textContent = 'Checking the match recordings…';
  panel.append(title, message);
  document.body.append(panel);
  let ready = false;
  let stopCheck: (() => void) | undefined;
  try {
    if (!window.opener) throw new Error('Open from the listening page');
    const clips = await verifyTrialPack(await receiveTrialPack(window.opener));
    beginTrial(clips);
    ready = true;
    message.textContent = 'Turn sideways and play the semi or a League Career match at 1×. Commentary stays on in this tab until you refresh.';
  } catch {
    message.textContent = 'No recordings loaded. Reopen your private link in Safari or Chrome and try again.';
  }
  if (ready) {
    const sample = currentTrial()?.clips.get(import.meta.env.BASE_URL + 'audio/caller-c/one.m4a');
    if (sample) {
      try { stopCheck = soundCheck(panel, sample); }
      catch { /* The optional media preview must never block a match. */ }
    }
  }
  const button = document.createElement('button');
  button.style.cssText = 'border:none;border-radius:12px;background:#ffd446;color:#061729;padding:15px;font:bold 17px system-ui';
  button.textContent = ready ? 'Play with Caller C' : devCommentaryOn() ? 'Continue' : 'Continue without Caller C';
  await new Promise<void>(resolve => {
    button.onclick = () => {
      if (ready) requestPlayback();
      stopCheck?.();
      panel.remove();
      resolve();
    };
    panel.append(button);
  });
}
