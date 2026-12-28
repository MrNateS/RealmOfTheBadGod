import { build, context } from 'esbuild';
import { credits } from './credits.js';

await credits();
const opts = { entryPoints: ['client/main.js'], bundle: true, format: 'esm', minify: true, sourcemap: process.env.NODE_ENV !== 'production', legalComments: 'none', target: 'es2022', outfile: 'client/public/bundle.js', logLevel: 'info' };
if (process.argv.includes('--watch')) await (await context(opts)).watch(); else await build(opts);
