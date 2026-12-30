import { readdirSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { decodeFlag, encodeFlag } from '../src/match/core/flag';
import * as keys from '../src/core/storageKeys';

// This game and rugby league can be open on one web origin and installed on one phone
// (docs/FORK.md). Nothing here may read, write or deploy over the league game.

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const read = (file: string): string => readFileSync(posix.join(ROOT, file), 'utf8');
function files(dir: string): string[] {
  return readdirSync(posix.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
    const path = `${dir}/${e.name}`;
    return e.isDirectory() ? files(path) : [path];
  });
}

describe('the fork is its own game', () => {
  it('keeps every browser key, lock, cache and engine id out of the league namespace', () => {
    const league = /nrl-sim[-:](?!dev\.pages)|nrlsim\.|nrl-live-(?!toggle)|nrl-uk-pack|\bnrl1\b/;
    const hits = files('src').filter((f) => /\.ts$/.test(f)).flatMap((f) =>
      read(f).split('\n').flatMap((line, i) => (league.test(line) ? [`${f}:${i + 1}: ${line.trim()}`] : [])));
    expect(hits).toEqual([]);
    const strings = Object.values(keys).flatMap((v) => (typeof v === 'string' ? [v as string] : []));
    expect(strings.length).toBeGreaterThan(30);
    for (const key of strings) expect(key).toMatch(/^aussie-/);
  });

  it('writes its own Flag codes and refuses the league ones', () => {
    const code = encodeFlag({ seed: 7, tick: 12, home: 'a', away: 'b', note: 'hi' });
    expect(code).toMatch(/^aussie1:/);
    expect(decodeFlag(code)?.tick).toBe(12);
    expect(decodeFlag(code.replace(/^aussie1/, 'nrl1'))).toBeNull();
  });

  it('installs beside the league app, never over it', () => {
    for (const f of ['capacitor.config.ts', 'android/app/build.gradle', 'ios/App/App.xcodeproj/project.pbxproj']) {
      expect(read(f), f).toContain('bigfootycoach');
      expect(read(f), f).not.toContain('bigrugbycoach');
    }
  });

  it('has no workflow that deploys, and none but Fork CI that starts by itself', () => {
    for (const f of files('.github/workflows')) {
      const text = read(f);
      expect(text, f).not.toMatch(/wrangler|deploy-pages|pages deploy|CLOUDFLARE_|POSTHOG_PROJECT_TOKEN/);
      if (f.endsWith('fork-ci.yml')) continue;
      const on = /^on:\n((?:[ ].*\n|\n)+)/m.exec(text)?.[1] ?? '';
      expect(on, f).toContain('workflow_dispatch');
      expect(on, f).not.toMatch(/^ {2}(?:push|pull_request|schedule):/m);
    }
  });
});
