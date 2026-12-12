// Builds pokopia/areas.json for the Areas tab: what you can find in each area and on each Dream Island
// (materials, plants & blocks, items, Poké Ball items, treasure, Sparkling Ripples, shop unlocks).
// Run after update-items.mjs (Dream Islands without their own page are filled in from items.json).
// Run from the repo root: NODE_USE_ENV_PROXY=1 node pokopia/scripts/update-areas.mjs
// Data courtesy of Serebii.net.
import { readFileSync, writeFileSync } from 'node:fs';
import { page, sections, table, decode, alts, titleCase } from './serebii.mjs';

const AREAS = [['Withered Wastelands', 'witheredwastelands'], ['Bleak Beach', 'bleakbeach'], ['Rocky Ridges', 'rockyridges'],
  ['Sparkling Skylands', 'sparklingskylands'], ['Palette Town', 'palettetown'], ['Bubbly Basin', 'bubblybasin']];
// Serebii's section titles -> what the tracker shows
const GROUPS = [
  [/Naturally Occuring Materials/i, 'Materials'], [/Plants & Blocks/i, 'Plants & blocks'], [/Items Found in Area/i, 'Items lying around'],
  [/PokéBalls|Poké Balls|PokeBalls/i, 'In Poké Balls'], [/Treasure/i, 'Treasure'], [/Sparkling Ripples/i, 'Sparkling Ripples'], [/Shop/i, 'Shop unlocks'],
];
const tidy = s => titleCase(s.replace(/\s+/g, ' ').trim());
const uniq = arr => [...new Map(arr.map(x => [JSON.stringify(x).toLowerCase(), x])).values()];

function groups(html) {
  const out = [];
  for (const s of sections(html)) {
    const g = GROUPS.find(([re]) => re.test(s.title));
    if (!g) continue;
    let list;
    if (g[1] === 'Shop unlocks') {
      list = table(s.html).map(r => ({ name: tidy(decode(r.Name)), lv: +(decode(r.Level).match(/\d+/) || [])[0] || 0 })).filter(x => x.name);
    } else if (g[1] === 'In Poké Balls') {
      const qty = [...s.html.matchAll(/Quantity\s*:\s*(\d+)/gi)].map(m => +m[1]);
      list = alts(s.html).map((name, i) => ({ name: tidy(name), qty: qty[i] || 1 }));
    } else {
      list = alts(s.html).map(tidy);
    }
    list = uniq(list);
    if (list.length) out.push({ title: g[1], list });
  }
  return out;
}

const areas = [];
for (const [name, slug] of AREAS) areas.push({ name, kind: 'area', groups: groups(await page(`locations/${slug}.shtml`)) });

// Dream Islands: the doll list (with each island's focus resources), then each island's own page
const { items } = JSON.parse(readFileSync(new URL('../items.json', import.meta.url), 'utf8'));
const dreamTable = sections(await page('dreamislands.shtml')).find(s => /List of Dream Islands/i.test(s.title));
for (const r of table(dreamTable.html)) {
  const doll = decode(r.Doll);
  if (!doll) continue;
  const focus = ['Focus 1', 'Focus 2', 'Focus 3'].map(k => tidy(decode(r[k]))).filter(f => f && f !== 'Random');
  const link = (r.Doll.match(/href="(dreamisland\/[a-z0-9-]+\.shtml)"/) || [])[1];
  let g = link ? groups(await page(link)) : [];
  if (!g.length) {
    // No page of its own: use the items that list this island as a natural source
    const here = items.filter(i => i.how.some(h => h.toLowerCase() === `${doll.toLowerCase()} dream island (natural)`)).map(i => tidy(i.name));
    if (here.length) g = [{ title: 'Materials', list: uniq(here) }];
  }
  areas.push({ name: `${tidy(doll)} Dream Island`, kind: 'dream', focus, random: !focus.length, groups: g });
}

for (const a of areas) console.log(`${a.name}: ${a.groups.map(g => `${g.title} ${g.list.length}`).join(', ') || '(nothing listed)'}${a.focus?.length ? ' · focus ' + a.focus.join(', ') : ''}`);
writeFileSync(new URL('../areas.json', import.meta.url),
  JSON.stringify({ source: 'Serebii.net', updated: new Date().toISOString().slice(0, 10), areas }).replace(/\},\{"name"/g, '},\n{"name"') + '\n');
