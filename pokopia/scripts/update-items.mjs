// Builds pokopia/items.json for the Items and Recipes tabs: every item (with where to find it), every crafting
// recipe (where to get it, materials) and every meal (ingredients, helper specialty, flavor), with paid DLC marked.
// About 6 page requests. Run from the repo root: NODE_USE_ENV_PROXY=1 node pokopia/scripts/update-items.mjs
// Data courtesy of Serebii.net.
import { writeFileSync } from 'node:fs';
import { page, sections, table, decode, lines, titleCase } from './serebii.mjs';

const DLCS = [['expansionpass/bubblybasin.shtml', 'Bubbly Basin'], ['expansionpass/dazzlingdecorations.shtml', 'Dazzling Decorations']];
const FLAVORS = ['sweet', 'spicy', 'sour', 'bitter', 'dry'];
const key = s => decode(s).toLowerCase().replace(/\s+recipe$/, '');
const listName = title => title.replace(/^List of /, '').replace(/ cookable$/, '');

// Paid DLC items (each pack's "New Items In Expansion" list); free update items aren't marked
const dlcOf = new Map();
for (const [path, dlc] of DLCS) {
  const s = sections(await page(path)).find(x => /New Items In Expansion/i.test(x.title));
  for (const r of table(s?.html || '')) if (key(r.Name)) dlcOf.set(key(r.Name), dlc);
}

// "Lumber * 1" -> "Lumber ×1"
const needs = cell => lines(cell).map(l => l.replace(/\s*\*\s*(\d+)/, ' ×$1'));
const clean = arr => arr.map(l => l.replace(/\s+/g, ' ').trim()).filter(l => l && l !== '-');

const items = [];
for (const s of sections(await page('items.shtml'))) {
  if (!s.title.startsWith('List of')) continue;
  for (const r of table(s.html)) {
    const name = decode(r.Name);
    if (!name) continue;
    const how = clean(lines(r.Locations));
    // Not on either pack's list but marked "Requires Expansion Pass"
    const dlc = dlcOf.get(key(name)) || (how.includes('Requires Expansion Pass') ? 'Expansion Pass' : '');
    items.push({ name, cat: listName(s.title), desc: decode(r.Description), how: how.filter(h => h !== 'Requires Expansion Pass'), dlc });
  }
}

const recipes = [];
for (const s of sections(await page('crafting.shtml'))) {
  if (!s.title.startsWith('List of')) continue;
  for (const r of table(s.html)) {
    const name = decode(r.Name);
    if (!name) continue;
    recipes.push({ name, cat: listName(s.title), how: clean(lines(r.Locations)), needs: clean(needs(r.Requirements)), dlc: dlcOf.get(key(name)) || '' });
  }
}

// Meals: the cooking table is split into groups (Salad, Bread...) by <h3> rows
const meals = [];
const cooking = sections(await page('cooking.shtml')).find(x => /Meals/i.test(x.title));
const [head, ...groups] = cooking.html.split(/<h3>/i);
for (const g of groups) {
  const type = decode(g.slice(0, g.indexOf('</h3>')));
  // Each group continues the same table, so reuse the header row with this group's rows
  for (const r of table(head + g.slice(g.indexOf('</h3>') + 5))) {
    const name = decode(r.Name);
    if (!name) continue;
    const desc = decode(r.Description);
    const flavor = (desc.toLowerCase().match(new RegExp(`\\b(${FLAVORS.join('|')})\\b`)) || [])[1] || '';
    meals.push({
      name, cat: type, desc, flavor: flavor && titleCase(flavor),
      needs: clean([...lines(r['Main Ingredient']), ...lines(r['Secondary Ingredients']), ...lines(r['Secondary Ingredients 2'])]),
      helper: decode(r['Pokémon Specialty']), dlc: dlcOf.get(key(name)) || '',
    });
  }
}

const count = (arr, k) => Object.entries(arr.reduce((c, x) => (c[x[k]] = (c[x[k]] || 0) + 1, c), {})).map(([a, b]) => `${a || '-'} ${b}`).join(', ');
console.log(`${items.length} items (${count(items, 'cat')})`);
console.log(`  DLC: ${count(items, 'dlc')}`);
console.log(`${recipes.length} recipes (${count(recipes, 'cat')})`);
console.log(`${meals.length} meals (${count(meals, 'cat')})`);
const lineEach = arr => arr.map(x => JSON.stringify(x)).join(',\n');
writeFileSync(new URL('../items.json', import.meta.url), `{"source":"Serebii.net","updated":"${new Date().toISOString().slice(0, 10)}",
"items":[
${lineEach(items)}],
"recipes":[
${lineEach(recipes)}],
"meals":[
${lineEach(meals)}]}
`);
