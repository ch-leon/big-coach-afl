import type { CommentaryMode } from '../fx/voiceCommentary';

// Only the authenticated listening page supplies the audio. Never persist its
// bytes or the tab's temporary voice selection in a career or Labs preferences.
interface Trial {
  mode: CommentaryMode;
  clips: ReadonlyMap<string, ArrayBuffer>;
}
let trial: Trial | undefined;

export function currentTrial(): Trial | undefined {
  return import.meta.env.VITE_APP_ENV === 'dev' ? trial : undefined;
}

export function beginTrial(clips: ReadonlyMap<string, ArrayBuffer>): void {
  trial = { mode: 'caller-c', clips };
}
