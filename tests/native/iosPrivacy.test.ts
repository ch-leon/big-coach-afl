import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const project = readFileSync('ios/App/App.xcodeproj/project.pbxproj', 'utf8');
const manifest = (target: string) => readFileSync(`ios/App/${target}/PrivacyInfo.xcprivacy`, 'utf8');

// Each reason belongs to a category in the same dictionary. The app and extension
// compile ClubSnapshotStore. Only the app links Capacitor Filesystem.
describe('iPhone required reasons (#1678)', () => {
  it.each(['App', 'BigCoachWidgets'])('declares shared defaults in %s', target => {
    const xml = manifest(target);
    const entries = [...xml.matchAll(/<dict>\s*<key>NSPrivacyAccessedAPIType<\/key>([\s\S]*?)<\/dict>/g)]
      .map(m => [...m[1]!.matchAll(/<string>([^<]+)<\/string>/g)].map(s => s[1]));
    expect(entries).toContainEqual(['NSPrivacyAccessedAPICategoryUserDefaults', '1C8F.1']);
    if (target === 'App') expect(entries).toContainEqual(['NSPrivacyAccessedAPICategoryFileTimestamp', 'C617.1']);
    else expect(xml).not.toContain('NSPrivacyAccessedAPICategoryFileTimestamp');
  });

  it('checks exact reasons inside string arrays in the packaged app and widget', () => {
    const archive = mkdtempSync(join(tmpdir(), 'coach privacy '));
    const app = join(archive, 'Products/Applications/App.app');
    const widget = join(app, 'PlugIns/BigCoachWidgets.appex');
    const check = () => spawnSync('python3', ['scripts/ios/check-privacy.py', archive], { encoding: 'utf8' });
    try {
      mkdirSync(widget, { recursive: true });
      writeFileSync(join(app, 'PrivacyInfo.xcprivacy'), manifest('App'));
      const path = join(widget, 'PrivacyInfo.xcprivacy');
      const source = manifest('BigCoachWidgets');
      writeFileSync(path, source);
      expect(check().status).toBe(0);
      for (const invalid of [
        '<string>1C8F.1</string>',
        '<string>x1C8F.1invalid</string>',
        '<array><string>x1C8F.1invalid</string></array>',
        '<array><string>1C8F.1</string><integer>1</integer></array>',
      ]) {
        writeFileSync(path, source.replace(/<array>\s*<string>1C8F\.1<\/string>\s*<\/array>/, invalid));
        const result = check();
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('BigCoachWidgets.appex');
      }
    } finally {
      rmSync(archive, { recursive: true, force: true });
    }
  });

  it('copies the app manifest and includes the widget manifest via its synchronized folder', () => {
    const resources = /\/\* App \*\/ = \{\s*isa = PBXNativeTarget;[\s\S]*?([A-F0-9]+) \/\* Resources \*\//.exec(project)?.[1];
    expect(resources).toBeTruthy();
    const phase = project.split(`${resources} /* Resources */ = {`)[1]?.split('};')[0];
    expect(phase).toContain('PrivacyInfo.xcprivacy in Resources');
    expect(project).toMatch(/fileSystemSynchronizedGroups = \(\s*\w+ \/\* BigCoachWidgets \*\//);
    const exclusions = project.match(/membershipExceptions = \(([^)]*)\)/g) ?? [];
    expect(exclusions.join('')).not.toContain('PrivacyInfo.xcprivacy');
  });
});
