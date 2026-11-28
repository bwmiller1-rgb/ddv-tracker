// Builds critters.json (critter colors, where/when they appear, favorite and liked foods) from the
// Dreamlight Valley Wiki "Critters" page. One page request. Run by hand: node scripts/update-critters.mjs
// Item data © Dreamlight Valley Wiki contributors, CC BY-NC-SA.
import { writeFileSync, readFileSync, existsSync } from 'node:fs';

const API = 'https://dreamlightvalleywiki.com/api.php';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// Notes the wiki attaches to some schedule cells
const WEATHER = { raining: 'rain or heavy clouds only', clearsky: 'clear skies only' };
// Same realm grouping as the item list
const REALMS = {
  Main: ['Plaza', 'Peaceful Meadow', 'Dazzle Beach', 'Forest of Valor', 'Glade of Trust', 'Sunlit Plateau',
    'Frosted Heights', 'Forgotten Lands'],
  Eternity: ['Ancient\'s Landing', 'Glittering Dunes', 'Wild Tangle', 'The Docks', 'The Courtyard', 'The Overlook', 'Glittering Dunes', 'The Wastes', 'The Oasis',
    'The Borderlands', 'Wild Tangle', 'Ancient\'s Landing'],
  Storybook: ['Mythopia', 'Everafter', 'The Elysian Fields', 'The Fiery Plains', 'Everafter', 'The Wild Woods', 'Teapot Falls',
    'The Fallen Fortress', 'The Beanstalk Marshes', 'The Bind'],
  Honeyglow: ['Braveheart Grove', 'Drowsybloom Acre', 'Gloommeadow', 'Nectar Apiary'],
  Wishblossom: ['Wishing Alps', 'Pixie Acres', 'Glamour Gulch', 'Wishing Alps'],
  Sea: ['Shipwreck Shores', 'Candy Cove', 'Kingdom of Oublié'],
};
const realmOf = place => Object.keys(REALMS).find(r => REALMS[r].includes(place)) || '';

const res = await fetch(API + '?' + new URLSearchParams({ action: 'parse', page: 'Critters', prop: 'wikitext', format: 'json' }),
  { headers: { 'User-Agent': UA } });
const raw = (await res.json()).parse.wikitext['*'];

// Wiki markup -> plain text: "{{name|Lobster}}" -> "Lobster", "[[A|B]]" -> "B", drop images, refs, comments
function text(s = '') {
  let t = s.replace(/<!--[\s\S]*?-->/g, '').replace(/\{\{!\}\}/g, ' ').replace(/\{\{\s*color\|[^{}]*\}\}/gi, '').replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/g, '')
    .replace(/<br\s*\/?>/gi, ', ').replace(/\[\[File:[^\]]*\]\]/gi, '').replace(/<[^>]+>/g, '');
  for (let k = 0; k < 4; k++)
    t = t.replace(/\{\{\s*inlineIcon\s*\|([^{}|]*)(\|[^{}]*)?\}\}/gi, (_, a) => /iconOnly/i.test(_) ? '' : a.trim())
         .replace(/\{\{\s*[^{}|]+\|([^{}|]*)(\|[^{}]*)?\}\}/g, (_, a) => a.trim())
         .replace(/\{\{[^{}]*\}\}/g, '');
  return t.replace(/\[\[:?(?:Category:)?([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[:?([^\]]+)\]\]/g, '$1')
    .replace(/'''?/g, '').replace(/\*/g, '').replace(/\s+/g, ' ').replace(/(,\s*)+/g, ', ').replace(/^[\s,]+|[\s,]+$/g, '');
}
const section = (from, to) => raw.slice(raw.indexOf(from), raw.indexOf(to));
// Table rows -> cells {attrs, content}, with rowspan cells copied into the rows they span
function rows(tbl) {
  const pending = [];
  return tbl.replace(/<!--[\s\S]*?-->/g, '').split('\n|}')[0].split('\n|-').slice(1).map(r => {
    const cells = r.split(/\n\|(?![}-])/).slice(1).flatMap(c => c.split('||')).map(c => {
      const m = c.match(/^([^|{}[\]]*=[^|{}[\]]*)\|([\s\S]*)$/);
      return m ? { attrs: m[1], content: m[2] } : { attrs: '', content: c };
    });
    const out = [];
    let col = 0;
    const fill = () => { while (pending[col]?.left > 0) { out[col] = pending[col].cell; pending[col].left--; col++; } };
    for (const cell of cells) {
      fill();
      out[col] = cell;
      const span = +(cell.attrs.match(/rowspan="?(\d+)/) || [])[1] || 1;
      if (span > 1) pending[col] = { cell, left: span - 1 };
      col++;
    }
    fill();
    return out;
  });
}
const sortKey = cell => (cell?.attrs.match(/data-sort-value="([^"]+)"/) || [])[1] || '';

// Species: favorite / liked food and how to approach them
const species = rows(section('==Critter Types==', '==Critter Schedules==')).map(c => ({
  name: text(c[1]?.content), favorite: text(c[2]?.content), liked: text(c[3]?.content), method: text(c[5]?.content),
})).filter(s => s.name);
const SPECIES_ALIASES = { Pegasi: 'Pegasus', Geese: 'Goose', Bees: 'Sweet Bee' };
const singular = n => SPECIES_ALIASES[n] || n.replace(/ies$/, 'y').replace(/(x|ch|sh)es$/, '$1').replace(/s$/, '');
const speciesFor = (variant, group) => species.find(s => s.name === variant) ||
  species.find(s => singular(s.name).toLowerCase().replace('raccoon', 'racoon').endsWith(group.toLowerCase()));

// One day's time window: "12 PM to 12 AM" -> {text, from: 720, to: 1440} (minutes after midnight)
function parseTime(cell) {
  const note = Object.keys(WEATHER).find(k => cell.content.includes(`name="${k}"`));
  const t = text(cell.content);
  if (/n\/a/i.test(t) || !t) return null;
  const toMin = s => { const m = s.match(/(\d+)\s*(AM|PM)/i); if (!m) throw new Error(`Unreadable critter time: ${t}`); return ((+m[1] % 12) + (/pm/i.test(m[2]) ? 12 : 0)) * 60; };
  const [from, to] = /all day/i.test(t) ? [0, 1440] : t.split(/\s+to\s+/i).map(toMin);
  return { text: t, from, to: to === 0 ? 1440 : to, ...(note && { note: WEATHER[note] }) };
}
// Each color variant: location and its time windows per weekday (a few, like Golden Goose, have two a day)
const byName = new Map();
for (const c of rows(section('==Critter Schedules==', '==Dreamlight and Memories=='))) {
  const name = text(c[1]?.content);
  if (!name) continue;
  const windows = DAYS.map((_, i) => c[3 + i] ? parseTime(c[3 + i]) : null);
  if (byName.has(name)) { byName.get(name).schedule.forEach((w, i) => windows[i] && w.push(windows[i])); continue; }
  // The wiki names the spot ("Delver Dale") and links its biome ("Wishing Alps")
  const area = text(c[2]?.content);
  const biome = ((c[2]?.content || '').match(/link=([^}|{]+)/) || [])[1]?.trim() || area;
  const location = biome === area ? area : `${biome} – ${area}`;
  const sp = speciesFor(name, sortKey(c[1]) || name);
  byName.set(name, { name, species: sp?.name || sortKey(c[1]) || name, location, realm: realmOf(biome),
    schedule: windows.map(w => w ? [w] : []),
    favorite: sp?.favorite || '', liked: sp?.liked || '', method: sp?.method || '' });
}
const critters = [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
if (critters.length < 50) throw new Error(`Only ${critters.length} critters found — wiki layout may have changed`);

const out = { source: 'Dreamlight Valley Wiki (dreamlightvalleywiki.com), CC BY-NC-SA', days: DAYS, count: critters.length, critters };
const file = new URL('../critters.json', import.meta.url);
const before = existsSync(file) ? JSON.stringify(JSON.parse(readFileSync(file, 'utf8')).critters) : '';
if (before === JSON.stringify(critters)) console.log('No changes.');
else { writeFileSync(file, JSON.stringify(out, null, 1) + '\n'); console.log(`Wrote ${critters.length} critters.`); }
