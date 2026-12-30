import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Browsers may round Math.sin, hypot, pow and ** differently, which would make one seed two
// matches. The files the sim runs use only what every engine rounds the same way.
const DIR = fileURLToPath(new URL('../../../src/match/aussie/', import.meta.url));
const ALLOWED = new Set(['sqrt', 'min', 'max', 'abs', 'round', 'floor', 'ceil', 'sign', 'trunc']);

describe('exact maths', () => {
  for (const file of readdirSync(DIR).filter((f) => f.endsWith('.ts'))) {
    it(file, () => {
      // Measuring reads finished matches; its spread never feeds one.
      if (file === 'measure.ts') return;
      const code = readFileSync(DIR + file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      const used = [...code.matchAll(/Math\.(\w+)/g)].map((m) => m[1]!);
      expect(used.filter((f) => !ALLOWED.has(f))).toEqual([]);
      expect(code).not.toMatch(/\*\*/);
      expect(code).not.toMatch(/Date\.|performance\./);
      expect(code).not.toMatch(/from '.*\/(league|view|ui)\//);
    });
  }
});
