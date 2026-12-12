// Builds pokopia/pokemon.json: every Pokémon in Pokémon Pokopia with its specialties, favorite flavor, the item it
// litters (Litter Pokémon), ideal habitat, favorite things, and the habitats that attract it with the areas they
// work in. Reads the Pokédex, flavor and litter lists, then each Pokémon's own page (about 400 requests, a few minutes).
// Run from the repo root: NODE_USE_ENV_PROXY=1 node pokopia/scripts/update-pokemon.mjs
// Pokémon data courtesy of Serebii.net.
import { writeFileSync } from 'node:fs';
import { page, decode, titleCase } from './serebii.mjs';

// Each Pokédex page, and the label the tracker shows for Pokémon that are only in that one
const DEXES = [['availablepokemon', ''], ['eventpokedex', 'Event'], ['basinpokedex', 'Bubbly Basin'], ['dazzlingpokedex', 'Dazzling Decorations']];
const FLAVORS = ['Sweet', 'Spicy', 'Sour', 'Bitter', 'Dry'];

// Table rows that start with a "#001" number cell -> { slug, no, name, specialties, cells }
function pokemonRows(html) {
  // Split at each number cell (the specialty cell holds a nested table, so splitting on <tr> would cut rows short)
  return html.split(/(?=<td class="cen">#\d+<\/td>)/).map(r => {
    r = r.split(/<\/table>\s*<\/td>\s*<\/tr>\s*<\/table>/)[0];   // stop at the end of the list table
    const no = (r.match(/^<td class="cen">#(\d+)<\/td>/) || [])[1];
    const slug = (r.match(/href="\/pokemonpokopia\/pokedex\/([a-z0-9-]+)\.shtml"/) || [])[1];
    if (!no || !slug) return null;
    const cells = r.split(/<td class="cen">/).slice(1);
    const name = decode((cells[2] || '').match(/<u>([\s\S]*?)<\/u>/)?.[1] || '');
    const specialties = [...r.matchAll(/pokedex\/specialty\/[a-z0-9-]+\.shtml"><u>([^<]+)<\/u>/g)].map(m => decode(m[1]));
    return { slug, no: +no, name, specialties: [...new Set(specialties)], cells };
  }).filter(Boolean);
}

// A Pokémon's own page -> ideal habitat, favorite things, flavor, and its habitats with areas, rarity, time, weather
function details(html) {
  const out = { ideal: '', likes: [], flavor: '', habitats: [] };
  const stats = html.slice(html.indexOf('Ideal Habitat'), html.indexOf('Habitats & Locations'));
  out.ideal = [...stats.matchAll(/idealhabitat\/[a-z0-9-]+\.shtml"><u>([^<]+)<\/u>/g)].map(m => decode(m[1])).join(', ');
  for (const [, href, text] of stats.matchAll(/href="\/pokemonpokopia\/(favorites\/[a-z0-9-]+|flavors)\.shtml"><u>([^<]+)<\/u>/g)) {
    const t = decode(text);
    const fav = t.match(new RegExp(`^(${FLAVORS.join('|')}) flavors?$`, 'i'));
    if (fav) out.flavor = FLAVORS.find(f => f.toLowerCase() === fav[1].toLowerCase());
    else if (href.startsWith('favorites')) out.likes.push(t);
  }
  const hab = html.slice(html.indexOf('Habitats & Locations'), html.indexOf('</main>'));
  const names = [...hab.matchAll(/<td class="fooevo"><a href="\/pokemonpokopia\/habitatdex\/[^"]+\.shtml">([^<]+)<\/a><\/td>/g)].map(m => decode(m[1]));
  const areas = hab.split(/<b>Location<\/b>/).slice(1).map(c => [...c.split('</td>')[0].matchAll(/<u>([^<]+)<\/u>/g)].map(m => decode(m[1])));
  const rarity = hab.split(/<b>Rarity<\/b>/).slice(1).map(c => decode(c.split('</td>')[0]).replace(/^:\s*/, '')
    .replace(/^(.+?)\1$/, '$1'));   // Serebii sometimes doubles it: "CommonCommon"
  const tw = hab.split(/<b>Time<\/b>/).slice(1).map(c => {
    const cells = c.split(/<td valign="top">/).slice(1, 3).map(x => x.split(/<\/td>|<\/tr>/)[0].split(/<br\s*\/?>/).map(decode).filter(Boolean));
    return { time: cells[0] || [], weather: cells[1] || [] };
  });
  out.habitats = names.map((name, i) => ({ name, areas: areas[i] || [], rarity: rarity[i] || '', ...(tw[i] || { time: [], weather: [] }) }));
  return out;
}

const bySlug = new Map();
for (const [path, dex] of DEXES) {
  for (const p of pokemonRows(await page(path + '.shtml'))) {
    if (bySlug.has(p.slug)) continue;   // first dex it appears in wins
    bySlug.set(p.slug, { name: p.name, slug: p.slug, no: p.no, dex, specialties: p.specialties.filter(s => s !== '???'), flavor: '', litter: '' });
  }
}

for (const flavor of FLAVORS) {
  for (const p of pokemonRows(await page(`pokedex/flavor/${flavor.toLowerCase()}.shtml`))) {
    const mon = bySlug.get(p.slug);
    if (mon) mon.flavor = flavor;
    else console.warn(`Flavor page lists ${p.name} (${p.slug}), not in any Pokédex`);
  }
}

for (const p of pokemonRows(await page('litter.shtml'))) {
  const mon = bySlug.get(p.slug);
  const item = decode((p.cells[p.cells.length - 1].match(/<img[^>]*alt="([^"]+)"/) || [])[1] || '');
  if (!mon) { console.warn(`Litter page lists ${p.name} (${p.slug}), not in any Pokédex`); continue; }
  mon.litter = titleCase(item);
  if (!mon.specialties.includes('Litter')) mon.specialties.push('Litter');
}

// Each Pokémon's own page (also fills in favorite flavors missing from the flavor lists)
let n = 0;
for (const mon of bySlug.values()) {
  if (++n % 50 === 0) console.log(`  ${n} / ${bySlug.size} Pokémon pages`);
  const d = details(await page(`pokedex/${mon.slug}.shtml`));
  mon.flavor = mon.flavor || d.flavor;
  Object.assign(mon, { ideal: d.ideal, likes: d.likes, habitats: d.habitats });
}

const pokemon = [...bySlug.values()].sort((a, b) => a.name.localeCompare(b.name));
const missing = k => pokemon.filter(p => !p[k] || (Array.isArray(p[k]) && !p[k].length)).map(p => p.name);
console.log(`${pokemon.length} Pokémon`);
console.log(`No favorite flavor: ${missing('flavor').join(', ') || 'none'}`);
console.log(`No specialty: ${missing('specialties').join(', ') || 'none'}`);
console.log(`No habitat: ${missing('habitats').join(', ') || 'none'}`);
console.log(`Litter without item: ${pokemon.filter(p => p.specialties.includes('Litter') && !p.litter).map(p => p.name).join(', ') || 'none'}`);
writeFileSync(new URL('../pokemon.json', import.meta.url),
  JSON.stringify({ source: 'Serebii.net', updated: new Date().toISOString().slice(0, 10), pokemon }, null, 0)
    .replace(/\},\{"name"/g, '},\n{"name"') + '\n');
