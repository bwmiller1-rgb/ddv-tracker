// Builds exhibition.json (Olaf's Grand Exhibition: each room's Aquarium, Diorama and Habitat displays,
// what goes in them and their rewards) from the Dreamlight Valley Wiki "The Grand Exhibition" page.
// One page request. Run by hand: node scripts/update-exhibition.mjs
// Wiki content © Dreamlight Valley Wiki contributors, CC BY-NC-SA.
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { wikitext, text, rows } from './wiki.mjs';

const raw = await wikitext('The Grand Exhibition');
const between = (s, from, to) => s.slice(s.indexOf(from), to ? s.indexOf(to) : undefined);
// "{{name|Softwood|67}}" -> { name: 'Softwood', qty: 67 }
const names = s => [...(s || '').matchAll(/\{\{name\|([^|}]+)(?:\|(\d+))?/g)].map(m => ({ name: m[1].trim(), ...(m[2] && { qty: +m[2] }) }));

// One display table: stage 1 (gems, flowers or food) then stage 2 (fish, critters, or dioramas built from materials)
function display(title, table) {
  const heads = [...table.matchAll(/^!\s*(?:colspan=\d+\s*\|\s*)?(.*)$/gm)].map(m => text(m[1]).replace(/\s*\(Stage \d\)/, ''));
  const data = rows(table).filter(r => r.length);
  const stage1 = { label: heads[0], items: names(data[0]?.[0]?.content).map(x => x.name) };
  if (/colspan/.test(table)) {
    // Diorama tables: one row per scene, each with its own materials
    return { title, stage1, stage2: { label: heads[1], dioramas: data.map(r => ({ title: text(r[1]?.content), materials: names(r[2]?.content) })) },
      rewards: names(data[0]?.[3]?.content).map(x => x.name) };
  }
  return { title, stage1, stage2: { label: heads[1], items: names(data[0]?.[1]?.content).map(x => x.name) },
    rewards: names(data[0]?.[2]?.content).map(x => x.name) };
}

const rooms = between(raw, '==Rooms==', '==Completion Rewards==').split(/\n===(?!=)/).slice(1).map(block => {
  const name = block.slice(0, block.indexOf('===')).trim();
  const reward = text((block.match(/Completion reward:\s*(.*)/) || [])[1]);
  const displays = [...block.matchAll(/^;\s*'''([^']+)'''\s*\n(\{\|[\s\S]*?\n\|\})/gm)].map(m => display(m[1].trim(), m[2]));
  return { name, reward, displays };
}).filter(r => r.displays.length);
const completion = [...between(raw, '==Completion Rewards==', '==Quests==').matchAll(/\|\[\[([^\]|]+)\]\]/g)].map(m => m[1]);
if (rooms.length < 8) throw new Error(`Only ${rooms.length} rooms found — wiki layout may have changed`);

const out = { source: 'Dreamlight Valley Wiki (dreamlightvalleywiki.com), CC BY-NC-SA', rooms, completion };
const file = new URL('../exhibition.json', import.meta.url);
const before = existsSync(file) ? JSON.stringify((({ rooms, completion }) => ({ rooms, completion }))(JSON.parse(readFileSync(file, 'utf8')))) : '';
if (before === JSON.stringify({ rooms, completion })) console.log('No changes.');
else { writeFileSync(file, JSON.stringify(out, null, 1) + '\n'); console.log(`Wrote ${rooms.length} rooms.`); }
