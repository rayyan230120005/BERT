// build.mjs
import esbuild from 'esbuild';

esbuild.build({
  entryPoints: ['src/background.mjs'],
  bundle: true,
  platform: 'browser',
  outfile: 'dist/background.bundle.js',
  format: 'esm',
  sourcemap: 'inline',
  minify: false,
  define: { 'process.env.NODE_ENV': '"development"' }
}).then(() => {
  console.log('Built background bundle');
}).catch((e) => {
  console.error(e);
  process.exit(1);
});