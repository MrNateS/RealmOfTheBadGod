import { writeFile } from 'node:fs/promises';
import { STATIONS } from '../client/stations.js';

const LICENSES = { 'CC BY 4.0': 'https://creativecommons.org/licenses/by/4.0/', 'CC0 1.0': 'https://creativecommons.org/publicdomain/zero/1.0/' };
const esc = (s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const rows = STATIONS.map((s) => `<h2>${esc(s.name)}</h2>\n<p>License: <a href="${LICENSES[s.license]}">${s.license}</a></p>\n<ul>${s.songs.map(([t, , page]) => `<li><a href="https://freemusicarchive.org/music/${esc(page)}/">${esc(t)}</a></li>`).join('')}</ul>`).join('\n');
/** Writes the page that credits every song on the radio, which their licenses ask for. */
export const credits = () => writeFile('client/public/credits.html', `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Music credits, Domain of the Rad Deity</title>
<style>body{font:16px/1.5 "Trebuchet MS",sans-serif;max-width:640px;margin:40px auto;padding:0 20px;background:#f5ebd1;color:#221d33}a{color:#2d4f8f}h2{margin:28px 0 0}p{margin:4px 0}</style>
<h1>Music credits</h1>
<p>The radio plays these songs from the Free Music Archive. Thank you to every artist. The songs were compressed and set to an even volume, and are otherwise unchanged. The artists have not endorsed this game.</p>
${rows}
</html>
`);
