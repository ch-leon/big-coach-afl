// scripts/lab-page.ts — `npm run lab:page`: the Aussie rules lab as one self-contained file,
// dist-lab/index.html. Nothing deploys from this repository yet, so this is how the match gets
// onto a phone: open the file, or host it anywhere that serves a page. It asks the network for nothing,
// and it also has to run in somebody else's locked-down frame, with no storage and no workers.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build, type Plugin } from 'vite';
import siteConfig from '../vite.config';

const root = fileURLToPath(new URL('..', import.meta.url));
// The site's own cut-down Phaser, and nothing else of the site's.
const site = siteConfig({ command: 'build', mode: 'production' });
const phaser = (site.plugins ?? []).flat().find((p): p is Plugin => !!p && 'name' in p && p.name === 'nrl-phaser-build');
if (!phaser) throw new Error('vite.config.ts no longer has the plugin that builds Phaser');

const result = await build({
  root, configFile: false, logLevel: 'warn', publicDir: false, ...(site.resolve && { resolve: site.resolve }), plugins: [phaser],
  define: { __NRL_PLATFORM__: JSON.stringify('web'), 'import.meta.env.VITE_RELEASE': '""' },
  build: {
    write: false, assetsInlineLimit: Number.MAX_SAFE_INTEGER, cssCodeSplit: false, modulePreload: false,
    ...(site.build?.target && { target: site.build.target }), ...(site.build?.commonjsOptions && { commonjsOptions: site.build.commonjsOptions }),
    rollupOptions: { input: `${root}src/match/aussie/lab/page.ts`, output: { inlineDynamicImports: true, format: 'iife' } },
  },
});
const out = (Array.isArray(result) ? result : [result]).flatMap((r) => ('output' in r ? r.output : []));
const js = out.flatMap((f) => (f.type === 'chunk' ? [f.code] : [])).join('\n');
const css = out.flatMap((f) => (f.type === 'asset' && f.fileName.endsWith('.css') ? [String(f.source)] : [])).join('\n');
const left = out.filter((f) => f.type === 'asset' && !f.fileName.endsWith('.css')).map((f) => f.fileName);
if (left.length) throw new Error(`These did not fit in the page: ${left.join(', ')}`);

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Aussie rules lab</title>
<meta name="claude:search" content="A playable Aussie rules football match in pixel art. Two made-up suburban clubs of twelve, sleeveless guernseys and short shorts, on an oval with four posts at each end, a picket fence, a crowd on the hill and a siren. It plays itself from the first bounce to the siren, with commentary and sound, while you coach one side: swap any two players on a magnet board and see what it does at both ends of the ground. Pick from four clubs. Best on a phone turned sideways.">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark">
<meta name="theme-color" content="#1c2a1e">
<style>
html { -webkit-text-size-adjust: 100%; text-size-adjust: 100%; font-size: 16px; }
html, body { margin: 0; height: 100%; background: #1c2a1e; overflow: hidden; overscroll-behavior: none; }
body { font-family: Inter, system-ui, sans-serif; color: #fff; }
canvas { image-rendering: pixelated; }
#game-root, #ui-root { position: absolute; inset: 0; }
#game-root canvas { display: block; touch-action: none; }
#ui-root { pointer-events: none; }
${css}
</style>
</head>
<body>
<div id="game-root"></div>
<div id="ui-root"></div>
<script>
${js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')}
</script>
</body>
</html>
`;
mkdirSync(`${root}dist-lab`, { recursive: true });
writeFileSync(`${root}dist-lab/index.html`, html);
console.log(`dist-lab/index.html, ${(Buffer.byteLength(html) / 1e6).toFixed(2)} MB (${(gzipSync(html).length / 1e6).toFixed(2)} MB sent compressed)`);
