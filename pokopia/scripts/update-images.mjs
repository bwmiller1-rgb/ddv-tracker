// Downloads a small picture of every Pokémon in pokopia/pokemon.json into pokopia/img/<slug>.webp (96 px).
// Pictures are the Pokémon HOME renders from the PokeAPI sprites project on GitHub. Pokémon only found in
// Pokopia (Peakychu, Mosslax...) use the Pokémon they're based on. Needs ImageMagick ("convert").
// Only fetches pictures that are missing; delete a file to fetch it again.
// Run from the repo root: NODE_USE_ENV_PROXY=1 node pokopia/scripts/update-images.mjs
import { existsSync, mkdirSync, readFileSync, writeFileSync, unlinkSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

const SPRITES = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/home/';
const CSV = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv/pokemon.csv';
// Pokopia names that aren't plain PokeAPI names -> sprite file (without .png)
const SPECIAL = {
  'Paldean Wooper': '10253', 'Toxtricity Amped Form': '849', 'Toxtricity Low Key Form': '10184',
  'Tatsugiri Curly Form': '978', 'Tatsugiri Droopy Form': '10258', 'Tatsugiri Stretchy Form': '10259',
  'Shellos East Sea': '422-east', 'Gastrodon East Sea': '423-east', 'Mimikyu': '778', 'Pumpkaboo': '710', 'Gourgeist': '711',
  'Frillish Male Form': '592', 'Frillish Female Form': 'female/592', 'Jellicent Male Form': '593', 'Jellicent Female Form': 'female/593',
  // Only in Pokopia: the Pokémon they're based on
  'Peakychu': '25', 'Mosslax': '143', 'Professor Tangrowth': '465', 'Stereo Rotom': '479',
};

const dir = new URL('../img/', import.meta.url);
mkdirSync(dir, { recursive: true });
const { pokemon } = JSON.parse(readFileSync(new URL('../pokemon.json', import.meta.url), 'utf8'));
const ids = new Map((await (await fetch(CSV)).text()).split('\n').slice(1).map(l => l.split(',')).map(([id, ident]) => [ident, id]));
const key = name => name.toLowerCase().replace(/[.'’:]/g, '').replace(/é/g, 'e').replace(/\s+/g, '-');

const missing = [];
for (const p of pokemon) {
  const out = new URL(`${p.slug}.webp`, dir);
  if (existsSync(out)) continue;
  const file = SPECIAL[p.name] || ids.get(key(p.name));
  if (!file) { missing.push(p.name); continue; }
  const res = await fetch(SPRITES + file + '.png');
  if (!res.ok) { missing.push(`${p.name} (HTTP ${res.status})`); continue; }
  const tmp = `${tmpdir()}/pokopia-${p.slug}.png`;
  writeFileSync(tmp, Buffer.from(await res.arrayBuffer()));
  // Trim the empty border so every Pokémon fills its square, then shrink
  execFileSync('convert', [tmp, '-trim', '+repage', '-resize', '96x96', '-background', 'none', '-gravity', 'center',
    '-extent', '96x96', '-quality', '82', out.pathname]);
  unlinkSync(tmp);
  console.log(p.name);
}
console.log(missing.length ? `No picture for: ${missing.join(', ')}` : 'Every Pokémon has a picture');
