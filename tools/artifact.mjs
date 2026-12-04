// After `npm run build`: write dist/artifact.html (index.html without the document wrapper, which claude.ai adds)
// and drop the BOQ print button, which does nothing inside a hosted frame.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';

const dist = (name) => new URL(`../dist/${name}`, import.meta.url);

const index = readFileSync(dist('index.html'), 'utf8');
const head = /<head>([\s\S]*?)<\/head>/.exec(index)[1].replace(/<meta (charset|name="viewport")[^>]*>/g, '');
const body = /<body>([\s\S]*?)<\/body>/.exec(index)[1];
const themed = head.replace('saved || (', 'saved || document.documentElement.dataset.theme || (');
assert.notEqual(themed, head, 'theme script not found');
writeFileSync(dist('artifact.html'),
  `${themed}\n<style>html, body { height: 100%; }</style>\n<script>window.MODELS_AS_TEXT = true;</script>\n${body}`);

// .glb is not a served type: ship base64 text (src/main.js decodes it)
for (const name of ['house', 'structure', 'rebar']) {
  const glb = readFileSync(dist(`models/${name}.glb`));
  const text = glb.toString('base64');
  assert.ok(Buffer.from(text, 'base64').equals(glb), `${name}: base64 round trip`);
  writeFileSync(dist(`models/${name}.glb.txt`), text);
}

const boq = readFileSync(dist('boq.html'), 'utf8');
const noPrint = boq.replace(/\s*<button type="button" id="print"[^>]*>[^<]*<\/button>/, '');
assert.notEqual(noPrint, boq, 'print button not found');
writeFileSync(dist('boq.html'), noPrint);
console.log('dist/artifact.html written');
