import { build, context } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { credits } from './credits.js';

// Three.js always carries its own materials, shadows, reflections and headset support along.
// This game brings all its own shaders, so those parts are swapped for empty ones.
const EMPTY = {
  'renderers/webxr/WebXRManager.js': 'export class WebXRManager { constructor(){ this.enabled=false; this.isPresenting=false; this.cameraAutoUpdate=true; } addEventListener(){} removeEventListener(){} setAnimationLoop(){} getEnvironmentBlendMode(){} hasDepthSensing(){ return false; } getFoveation(){} setFoveation(){} dispose(){} }',
  'renderers/webgl/WebGLShadowMap.js': 'export function WebGLShadowMap(){ this.enabled=false; this.autoUpdate=false; this.needsUpdate=false; this.type=0; this.render=()=>{}; }',
  'extras/PMREMGenerator.js': 'export class PMREMGenerator { dispose(){} }',
};
const slim = { name: 'slim-three', setup(b) {
  b.onResolve({ filter: /^three$/ }, async () => (await b.resolve('three/src/Three.js', { kind: 'import-statement', resolveDir: process.cwd() })));
  b.onLoad({ filter: /three[\\/]src[\\/].*\.js$/ }, async ({ path }) => {
    const p = path.replaceAll('\\', '/'), name = p.slice(p.indexOf('three/src/') + 10);
    if (EMPTY[name]) return { contents: EMPTY[name] };
    if (name.startsWith('renderers/shaders/ShaderChunk/') && !name.includes('colorspace_pars')) return { contents: "export default '';" };
    if (name.startsWith('renderers/shaders/ShaderLib/')) return { contents: "export const vertex='',fragment='';" };
  });
} };
const opts = { entryPoints: ['client/main.js'], bundle: true, format: 'esm', minify: true, sourcemap: process.env.NODE_ENV !== 'production', legalComments: 'none', target: 'es2022', outfile: 'client/public/bundle.js', logLevel: 'info', plugins: [slim] };

/** Everything a live server needs, ready to send: pages packed as small as they go, and the server in one file. */
async function pack() {
  await rm('dist', { recursive: true, force: true }); await mkdir('dist/public', { recursive: true });
  const read = (f) => readFile(`client/public/${f}`), tag = (raw) => createHash('sha1').update(raw).digest('base64url').slice(0, 10);
  const files = { 'bundle.js': await read('bundle.js'), 'style.css': await read('style.css'), 'credits.html': await read('credits.html') };
  // Named by content, so a browser keeps them until they really change.
  let page = (await read('index.html')).toString(); for (const f of ['bundle.js', 'style.css']) page = page.replaceAll(`"${f}"`, `"${f}?v=${tag(files[f])}"`);
  files['index.html'] = Buffer.from(page);
  for (const [f, raw] of Object.entries(files)) {
    await writeFile(`dist/public/${f}.br`, brotliCompressSync(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_LGWIN]: 24, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }));
    await writeFile(`dist/public/${f}.gz`, gzipSync(raw, { level: 9 }));
  }
  await build({ entryPoints: ['server/index.js', 'server/moved.js'], outdir: 'dist', bundle: true, platform: 'node', format: 'esm', target: 'node22', minifySyntax: true, minifyWhitespace: true, legalComments: 'none', external: ['pg-native'], logLevel: 'warning',
    banner: { js: "import { createRequire as nodeRequire } from 'node:module'; const require = nodeRequire(import.meta.url);" } });
}
await credits();
if (process.argv.includes('--watch')) await (await context(opts)).watch(); else { await build(opts); await pack(); }
