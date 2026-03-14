const esbuild = require('esbuild');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const watch = process.argv.includes('--watch');

// ── Prebuild: copy KaTeX assets if missing ──
const katexDest = path.join(__dirname, 'assets', 'katex');
const katexCssTarget = path.join(katexDest, 'katex.min.css');
if (!fs.existsSync(katexCssTarget)) {
  console.log('Copying KaTeX assets to assets/katex/...');
  fs.mkdirSync(katexDest, { recursive: true });
  fs.cpSync(
    path.join(__dirname, 'node_modules', 'katex', 'dist', 'katex.min.css'),
    katexCssTarget
  );
  fs.cpSync(
    path.join(__dirname, 'node_modules', 'katex', 'dist', 'fonts'),
    path.join(katexDest, 'fonts'),
    { recursive: true }
  );
  console.log('KaTeX assets copied.');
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
