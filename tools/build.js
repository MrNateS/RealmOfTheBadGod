import { build, context } from 'esbuild';
const opts = { entryPoints: ['client/main.js'], bundle: true, format: 'esm', minify: true, sourcemap: true, target: 'es2022', outfile: 'client/public/bundle.js', logLevel: 'info' };
if (process.argv.includes('--watch')) await (await context(opts)).watch(); else await build(opts);
