// Builds pokopia/pokemon.json (every Pokémon in Pokémon Pokopia with its specialties, favorite flavor and,
// for Litter Pokémon, the item it litters) from Serebii's Pokopia pages. About a dozen page requests.
// Run by hand from the repo root: node pokopia/scripts/update-pokemon.mjs
// Pokémon data courtesy of Serebii.net.
import { writeFileSync } from 'node:fs';

const BASE = 'https://www.serebii.net/pokemonpokopia/';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
// Each Pokédex page, and the label the tracker shows for Pokémon that are only in that one
const DEXES = [['availablepokemon', ''], ['eventpokedex', 'Event'], ['basinpokedex', 'Bubbly Basin'], ['dazzlingpokedex', 'Dazzling Decorations']];
const FLAVORS = ['Sweet', 'Spicy', 'Sour', 'Bitter', 'Dry'];

async function page(path) {
  const res = await fetch(BASE + path, { headers: { 'User-Agent': UA } });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.text();
}
const decode = s => s.replace(/&eacute;/g, 'é').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;/g, "'")
  .replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();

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

// Some Pokémon (mostly newer ones) are missing from the flavor lists: read their own Pokédex page ("Sour Flavors")
for (const mon of bySlug.values()) {
  if (mon.flavor) continue;
  const html = await page(`pokedex/${mon.slug}.shtml`);
  const fav = decode(html).match(new RegExp(`\\b(${FLAVORS.join('|')}) flavors?\\b`, 'i'));
  if (fav) mon.flavor = FLAVORS.find(f => f.toLowerCase() === fav[1].toLowerCase());
}

const titleCase = s => s.replace(/\b[a-z]/g, c => c.toUpperCase());
for (const p of pokemonRows(await page('litter.shtml'))) {
  const mon = bySlug.get(p.slug);
  const item = decode((p.cells[p.cells.length - 1].match(/<img[^>]*alt="([^"]+)"/) || [])[1] || '');
  if (!mon) { console.warn(`Litter page lists ${p.name} (${p.slug}), not in any Pokédex`); continue; }
  mon.litter = titleCase(item);
  if (!mon.specialties.includes('Litter')) mon.specialties.push('Litter');
}

const pokemon = [...bySlug.values()].sort((a, b) => a.name.localeCompare(b.name));
const missing = k => pokemon.filter(p => !p[k] || (Array.isArray(p[k]) && !p[k].length)).map(p => p.name);
console.log(`${pokemon.length} Pokémon`);
console.log(`No favorite flavor: ${missing('flavor').join(', ') || 'none'}`);
console.log(`No specialty: ${missing('specialties').join(', ') || 'none'}`);
console.log(`Litter without item: ${pokemon.filter(p => p.specialties.includes('Litter') && !p.litter).map(p => p.name).join(', ') || 'none'}`);
writeFileSync(new URL('../pokemon.json', import.meta.url),
  JSON.stringify({ source: 'Serebii.net', updated: new Date().toISOString().slice(0, 10), pokemon }, null, 0)
    .replace(/\},\{/g, '},\n{') + '\n');
