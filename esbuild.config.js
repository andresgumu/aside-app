const esbuild = require('esbuild');
const { spawn } = require('child_process');

const watch = process.argv.includes('--watch');

const options = {
  entryPoints: ['src/renderer/renderer.js'],
  bundle: true,
  outfile: 'src/renderer/bundle.js',
  format: 'iife',
  platform: 'browser',
  sourcemap: true,
  external: [], // Do not bundle anything window.aside might mock from node
  define: {
    'process.env.NODE_ENV': '"production"'
  } // Helps trim unused react/vue dev warnings, just good practice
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
