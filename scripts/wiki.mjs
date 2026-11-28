// Shared helpers for the scripts that read the Dreamlight Valley Wiki (critters, Grand Exhibition).
// Wiki content © Dreamlight Valley Wiki contributors, CC BY-NC-SA.
const API = 'https://dreamlightvalleywiki.com/api.php';
// The wiki sits behind Cloudflare, which lets ordinary browser user agents through
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15';

// One page's wikitext (one request)
export async function wikitext(page) {
  const res = await fetch(API + '?' + new URLSearchParams({ action: 'parse', page, prop: 'wikitext', format: 'json' }),
    { headers: { 'User-Agent': UA } });
  return (await res.json()).parse.wikitext['*'];
}

// Wiki markup -> plain text: "{{name|Lobster}}" -> "Lobster", "[[A|B]]" -> "B", drop images, refs, comments
export function text(s = '') {
  let t = s.replace(/<!--[\s\S]*?-->/g, '').replace(/\{\{!\}\}/g, ' ').replace(/\{\{\s*color\|[^{}]*\}\}/gi, '').replace(/<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>/g, '')
    .replace(/<br\s*\/?>/gi, ', ').replace(/\[\[File:[^\]]*\]\]/gi, '').replace(/<[^>]+>/g, '');
  for (let k = 0; k < 4; k++)
    t = t.replace(/\{\{\s*inlineIcon\s*\|([^{}|]*)(\|[^{}]*)?\}\}/gi, (_, a) => /iconOnly/i.test(_) ? '' : a.trim())
         .replace(/\{\{\s*[^{}|]+\|([^{}|]*)(\|[^{}]*)?\}\}/g, (_, a) => a.trim())
         .replace(/\{\{[^{}]*\}\}/g, '');
  return t.replace(/\[\[:?(?:Category:)?([^\]|]+)\|([^\]]+)\]\]/g, '$2').replace(/\[\[:?([^\]]+)\]\]/g, '$1')
    .replace(/'''?/g, '').replace(/\*/g, '').replace(/\s+/g, ' ').replace(/(,\s*)+/g, ', ').replace(/^[\s,]+|[\s,]+$/g, '');
}
// Table rows -> cells {attrs, content}, with rowspan cells copied into the rows they span
export function rows(tbl) {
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
