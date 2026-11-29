// Builds companions.json: companions that don't come from feeding wild critters (events, Disney "notable"
// companions, quest rewards, crafting, Premium Shop), from the Dreamlight Valley Wiki "Companions" page.
// One page request. Run by hand: node scripts/update-companions.mjs
// Wiki content © Dreamlight Valley Wiki contributors, CC BY-NC-SA.
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { wikitext } from './wiki.mjs';

// Wiki sections -> groups in the app. Adventure companions (Dory, Sebastian, Flounder) are tracked as villagers.
const GROUPS = [
  ['===Event Companions===', 'Event'],
  ['==Notable Companions==', 'Notable (Disney characters)'],
  ['===Quest Reward Companions===', 'Quest reward'],
  ['===Craftable Companions===', 'Craftable'],
  ['===Premium Companions===', 'Premium Shop'],
];
// The wiki marks how each one is obtained by formatting the name: plain, ''italic'', '''bold''', '''''both'''''
const HOW = { 0: 'Permanent', 2: 'Limited time', 3: 'Premium', 5: 'Premium · limited time' };

const raw = await wikitext('Companions');
const groups = GROUPS.map(([head, name]) => {
  const at = raw.indexOf(head);
  if (at < 0) throw new Error(`Section ${head} not found — wiki layout may have changed`);
  const rest = raw.slice(at + head.length), section = rest.slice(0, rest.search(/\n==/));
  const companions = [...section.matchAll(/^File:[^|\n]+\|('*)\[\[([^\]|]+)/gm)]
    .map(m => ({ name: m[2].trim(), how: HOW[m[1].length] || 'Permanent' }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { name, companions };
});
const count = groups.reduce((n, g) => n + g.companions.length, 0);
if (count < 100) throw new Error(`Only ${count} companions found — wiki layout may have changed`);

const out = { source: 'Dreamlight Valley Wiki (dreamlightvalleywiki.com), CC BY-NC-SA', count, groups };
const file = new URL('../companions.json', import.meta.url);
const before = existsSync(file) ? JSON.stringify(JSON.parse(readFileSync(file, 'utf8')).groups) : '';
if (before === JSON.stringify(groups)) console.log('No changes.');
else { writeFileSync(file, JSON.stringify(out, null, 1) + '\n'); console.log(`Wrote ${count} companions.`); }
