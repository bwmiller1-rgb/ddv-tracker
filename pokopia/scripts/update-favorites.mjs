// Adds what Pokémon ask for to pokopia/items.json: each item's tag (Toy, Decoration…) and favorite categories
// (Glass stuff, Hard stuff…), read from the item's own Serebii page. A request like "glass stuff - toy" is a
// favorite category plus a tag. About 1,900 page requests (around 15 minutes); run update-items.mjs first.
// Run from the repo root: NODE_USE_ENV_PROXY=1 node pokopia/scripts/update-favorites.mjs
// Data courtesy of Serebii.net.
import { readFileSync, writeFileSync } from 'node:fs';
import { page, decode } from './serebii.mjs';

const FILE = new URL('../items.json', import.meta.url);
const data = JSON.parse(readFileSync(FILE, 'utf8'));
const key = s => decode(s).toLowerCase();
// The tags Pokémon ask for (Serebii's item lists link to one page per tag). Anything else in the tag box is a
// typo or a stray note on the page, e.g. "Tot" for Toy.
const TAGS = ['Decoration', 'Food', 'Relaxation', 'Road', 'Toy'];
const TAG_FIX = { Tot: 'Toy' };

// Every item page, from the item database menu at the top of any item page
const menu = await page('items/honey.shtml');
const pages = [...menu.matchAll(/<option value="\/pokemonpokopia\/(items\/[^"]+\.shtml)">([^<]*)<\/option>/g)]
  .map(m => ({ path: m[1], name: decode(m[2]) }));
console.log(`${pages.length} item pages`);

const found = new Map();   // item name (lower case) -> { tags, favs }
let n = 0;
for (const p of pages) {
  if (++n % 100 === 0) console.log(`${n} / ${pages.length}`);
  let html;
  try { html = await page(p.path); } catch (err) { console.warn(`skipped ${p.name}: ${err.message}`); continue; }
  const name = decode((html.match(/<h1>([\s\S]*?)<\/h1>/) || [])[1]) || p.name;
  // The Category / Tag table: the row after its headings holds Category, then Tag
  const info = html.slice(html.indexOf('>Category</td>'), html.indexOf('>Trade Value</td>'));
  const cells = [...info.matchAll(/<td class="cen"[^>]*>([\s\S]*?)<\/td>/g)].map(m => m[1]);
  // Only the linked tag names (the cell can also hold a note in plain text)
  const tags = [...(cells[1] || '').matchAll(/<a [^>]*>[\s\S]*?<br \/>([^<]+)<\/a>/g)].map(m => decode(m[1])).map(t => TAG_FIX[t] || t).filter(t => TAGS.includes(t));
  // Favorite Categories are links to /favorites/ pages, before the flavor text
  const favPart = html.slice(html.indexOf('Favorite Categories'), html.indexOf('Flavor Text'));
  const favs = [...favPart.matchAll(/\/favorites\/[^"]+"><u>([^<]+)<\/u>/g)].map(m => decode(m[1]));
  found.set(key(name), { tags, favs });
  if (key(p.name) !== key(name)) found.set(key(p.name), { tags, favs });
}

let tagged = 0;
for (const it of data.items) {
  const f = found.get(key(it.name));
  if (!f) continue;
  if (f.tags.length) it.tags = f.tags; else delete it.tags;
  if (f.favs.length) it.favs = f.favs; else delete it.favs;
  if (f.tags.length || f.favs.length) tagged++;
}
// Same layout as update-items.mjs: one entry per line
const lineEach = arr => arr.map(x => JSON.stringify(x)).join(',\n');
const out = `{"source":${JSON.stringify(data.source)},"updated":${JSON.stringify(data.updated)},"favoritesUpdated":"${new Date().toISOString().slice(0, 10)}",
"items":[
${lineEach(data.items)}],
"recipes":[
${lineEach(data.recipes)}],
"meals":[
${lineEach(data.meals)}]}
`;
writeFileSync(FILE, out);
console.log(`${tagged} of ${data.items.length} items have a tag or favorite categories`);
