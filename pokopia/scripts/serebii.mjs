// Shared helpers for the scripts that read Serebii's Pokémon Pokopia pages. Data courtesy of Serebii.net.
// Run the scripts with NODE_USE_ENV_PROXY=1 when behind a proxy. Set SEREBII_CACHE=<folder> to keep downloaded
// pages on disk while working on a script (each page is then fetched only once).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const BASE = 'https://www.serebii.net/pokemonpokopia/';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';
const CACHE = process.env.SEREBII_CACHE;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// One page's HTML. Waits a moment between requests to go easy on the site.
export async function page(path) {
  const file = CACHE && `${CACHE}/${path.replace(/\//g, '__')}`;
  if (file && existsSync(file)) return readFileSync(file, 'utf8');
  for (let attempt = 1; ; attempt++) {
    await sleep(250);
    try {
      const res = await fetch(BASE + path, { headers: { 'User-Agent': UA } });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      // Serebii serves Latin-1
      const html = new TextDecoder('latin1').decode(await res.arrayBuffer());
      if (file) { mkdirSync(CACHE, { recursive: true }); writeFileSync(file, html); }
      return html;
    } catch (err) {
      if (attempt >= 4) throw new Error(`${path}: ${err.message}`);
      await sleep(1000 * attempt);
    }
  }
}

// HTML -> plain text on one line (Ã© is an é that Serebii saved as UTF-8 inside its Latin-1 pages)
export const decode = s => String(s ?? '').replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, '')
  .replace(/&eacute;|Ã©/g, 'é').replace(/&Eacute;/g, 'É').replace(/&amp;/g, '&').replace(/&#0?39;|&apos;|&rsquo;/g, "'")
  .replace(/&quot;/g, '"').replace(/&nbsp;/g, ' ').replace(/&times;/g, '×').replace(/\s+/g, ' ').trim();
// HTML -> lines of text, split at <br>
export const lines = s => String(s ?? '').split(/<br\s*\/?>/i).map(decode).filter(Boolean);

// "Iron ore" and "Iron Ore" are the same thing: first letter of each word upper case, except small words
const SMALL = new Set(['of', 'the', 'and', 'a', 'in', 'on', 'to', 'with']);
export const titleCase = s => s.split(' ').map((w, i) => i && SMALL.has(w.toLowerCase()) ? w.toLowerCase()
  : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

// The page split at its <h2> headings -> [{ title, html }] (each heading sits just above its table)
export function sections(html) {
  const main = html.slice(Math.max(0, html.indexOf('<main')), html.indexOf('</main>') > 0 ? html.indexOf('</main>') : undefined);
  return main.split(/<h2>/i).slice(1).map(part => {
    const end = part.indexOf('</h2>');
    return { title: decode(part.slice(0, end)), html: part.slice(end + 5) };
  });
}

// Top-level table rows of a section -> arrays of cell HTML (nested tables stay inside their cell)
// (startDepth 1 = the HTML starts inside a table, e.g. a piece cut out of the middle of one)
export function rows(html, startDepth = 0) {
  const out = [];
  let depth = startDepth, row = null, cell = null;
  const re = /<(\/?)(table|tr|td|th)\b[^>]*>/gi;
  let m;
  while ((m = re.exec(html))) {
    const [tag, close, name] = [m[0], m[1], m[2].toLowerCase()];
    if (name === 'table') { depth += close ? -1 : 1; continue; }
    if (depth !== 1) continue;
    if (name === 'tr' && !close) { row = []; out.push(row); }
    else if ((name === 'td' || name === 'th') && !close) { cell = { span: +(tag.match(/colspan="?(\d+)/i) || [])[1] || 1, start: m.index + tag.length }; }
    else if ((name === 'td' || name === 'th') && close && cell && row) {
      for (let k = 0; k < cell.span; k++) row.push(html.slice(cell.start, m.index));   // a colspan cell fills each column it spans
      cell = null;
    }
  }
  return out;
}

// A list table whose first row holds the column names -> objects keyed by column name (cell HTML)
export function table(html, startDepth = 0) {
  const [head, ...body] = rows(html, startDepth);
  if (!head) return [];
  const seen = {};
  const keys = head.map(decode).map(k => (seen[k] = (seen[k] || 0) + 1) > 1 ? `${k} ${seen[k]}` : k);   // "Secondary Ingredients 2"
  return body.filter(r => r.length >= 2).map(r => Object.fromEntries(keys.map((k, i) => [k, r[i] ?? ''])));
}

// Image alt texts in a piece of HTML
export const alts = s => [...String(s).matchAll(/<img[^>]*alt="([^"]*)"/g)].map(m => decode(m[1])).filter(Boolean);
