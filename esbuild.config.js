const esbuild = require('esbuild');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const watch = process.argv.includes('--watch');

// ── KaTeX assets ──
// The stylesheet and fonts are copied out of node_modules rather than committed,
// so they can never drift from the version of the library bundled into bundle.js.
// Only .woff2 is copied: KaTeX's @font-face lists it first, so Chromium never
// requests the .woff/.ttf fallbacks — shipping them would waste ~900 KB.
function copyKatexAssets() {
  const src = path.join(__dirname, 'node_modules', 'katex', 'dist');
  const dest = path.join(__dirname, 'assets', 'katex');
  if (!fs.existsSync(src)) {
    console.error('katex not installed — run: npm i katex');
    process.exit(1);
  }
  fs.mkdirSync(path.join(dest, 'fonts'), { recursive: true });
  fs.copyFileSync(path.join(src, 'katex.min.css'), path.join(dest, 'katex.min.css'));
  for (const f of fs.readdirSync(path.join(src, 'fonts'))) {
    if (f.endsWith('.woff2')) {
      fs.copyFileSync(path.join(src, 'fonts', f), path.join(dest, 'fonts', f));
    }
  }
}

// ── Esbuild options ──
const options = {
  entryPoints: ['src/renderer/renderer.js'],
  bundle: true,
  outfile: 'src/renderer/bundle.js',
  format: 'iife',
  platform: 'browser',
  sourcemap: true,
  external: [],
  define: {
    'process.env.NODE_ENV': '"production"'
  }
};

copyKatexAssets();

if (watch) {
  esbuild.context(options).then(ctx => {
    ctx.watch().then(() => {
      console.log('esbuild watching src/renderer/renderer.js...');
      const electron = spawn('npx', ['electron', '.'], { stdio: 'inherit', shell: true });
      electron.on('close', () => process.exit(0));
    });
  }).catch(() => process.exit(1));
} else {
  esbuild.build(options).then(() => {
    console.log('esbuild build complete.');
  }).catch(() => process.exit(1));
}
