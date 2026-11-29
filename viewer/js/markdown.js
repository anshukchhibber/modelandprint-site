// A small, SAFE markdown renderer for the print guides (docs/*.md) and the
// library's articles (knowledge/*.md): every character of source text is
// HTML-escaped before any markup is added, link targets are limited to
// http(s) and relative paths, and relative links / images resolve against
// the document's own folder. Covers what the documents use: headings,
// paragraphs, **bold**, *italic*, `code`, fenced code, lists (- / 1., nested
// by indent), tables, blockquotes, images, links, rules.
// opts.link(target) may turn a link into a page URL (the library maps a link
// to a .md FILE onto that file's PAGE - see links.js).

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function safeUrl(u, base) {
  u = u.trim();
  if (/^https?:\/\//i.test(u)) return u;
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return null;      // javascript:, data: ...
  if (u.startsWith('/') || u.startsWith('#')) return u;
  return base + u;                                       // relative to the doc
}

const slugify = t => t.toLowerCase().replace(/<[^>]+>/g, '')
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';

// A web address written out in the text may break after its / . _ - ? = #
// (a <wbr>), never inside a word: a phone broke "American_wire_gau|ge".
// Works on ALREADY-ESCAPED text and leaves tags (and so every href) alone.
function urlBreaks(html) {
  return html.split(/(<[^>]+>)/).map(seg => seg.startsWith('<') ? seg
    : seg.replace(/https?:\/\/[^\s<]+/gi, u => u.replace(/^(https?:\/\/)(.*)$/i, (m, sch, rest) =>
      sch + rest.replace(/([/._\-?=#])(?=[^/._\-?=#])/g, '$1<wbr>')))).join('');
}

// inline markup on ALREADY-ESCAPED text; code spans are protected first
function inline(text, base, opts) {
  const codes = [];
  let s = text.replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (m, alt, u) => {
    const url = safeUrl(u.replace(/&amp;/g, '&'), base);
    return url ? `<img src="${esc(url)}" alt="${alt}" loading="lazy">` : m;
  });
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, t, u) => {
    const raw = u.replace(/&amp;/g, '&');
    const page = opts && opts.link ? opts.link(raw) : null;
    const url = page || safeUrl(raw, base);
    if (!url) return t;
    const ext = /^https?:/i.test(url) ? ' target="_blank" rel="noopener"' : '';
    return `<a href="${esc(url)}"${ext}>${t}</a>`;
  });
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
       .replace(/(^|[^\w*])\*([^*\s][^*]*)\*(?!\w)/g, '$1<em>$2</em>')
       .replace(/(^|[^\w])_([^_\s][^_]*)_(?!\w)/g, '$1<em>$2</em>');
  s = urlBreaks(s);
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
}

// A list block -> nested <ul>/<ol>. items: [{indent, ordered, start, text}].
// An item indented 2+ spaces deeper than the list it follows opens a list
// INSIDE the item before it; coming back out closes it.
function listHtml(items, base, opts) {
  let i = 0;
  const level = indent => {
    const first = items[i], tag = first.ordered ? 'ol' : 'ul';
    const start = first.ordered && first.start !== 1 ? ` start="${first.start}"` : '';
    const lis = [];
    while (i < items.length && items[i].indent > indent - 2) {
      if (items[i].indent >= indent + 2 && lis.length) {
        lis[lis.length - 1] += level(items[i].indent);
        continue;
      }
      if (items[i].ordered !== first.ordered) break;      // 1. then - : a new list
      lis.push(inline(esc(items[i].text), base, opts));
      i++;
    }
    return `<${tag}${start}>` + lis.map(t => `<li>${t}</li>`).join('') + `</${tag}>`;
  };
  let html = '';
  while (i < items.length) html += level(items[i].indent);
  return html;
}

// -> {html, toc: [{level, text, id}]}
function renderMarkdown(src, base = '', opts = null) {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const out = [], toc = [], ids = new Set();
  let i = 0;
  const isTableSep = l => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l);
  const cells = l => l.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
  const item = /^(\s*)([-*]|(\d+)\.)\s+(.*)$/;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    let m;
    if ((m = line.match(/^```(\w*)/))) {                 // fenced code
      const body = [];
      for (i++; i < lines.length && !lines[i].startsWith('```'); i++) body.push(lines[i]);
      i++;
      out.push(`<pre><code>${esc(body.join('\n'))}</code></pre>`);
    } else if ((m = line.match(/^(#{1,6})\s+(.*)$/))) {  // heading
      const level = m[1].length, text = inline(esc(m[2].trim()), base, opts);
      let id = slugify(m[2]);
      while (ids.has(id)) id += '-x';
      ids.add(id);
      if (level >= 2 && level <= 3) toc.push({ level, text: m[2].replace(/[*`]/g, '').replace(/(^|\W)_+|_+(?=\W|$)/g, '$1'), id });
      out.push(`<h${level} id="${id}">${text}</h${level}>`);
      i++;
    } else if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) {    // rule
      out.push('<hr>');
      i++;
    } else if (line.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes('|') && lines[i].trim()) rows.push(cells(lines[i++]));
      out.push('<div class="mdTable"><table><thead><tr>' +
        head.map(c => `<th>${inline(esc(c), base, opts)}</th>`).join('') + '</tr></thead><tbody>' +
        rows.map(r => '<tr>' + r.map(c => `<td>${inline(esc(c), base, opts)}</td>`).join('') + '</tr>').join('') +
        '</tbody></table></div>');
    } else if (/^\s*>/.test(line)) {                      // blockquote
      const body = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, ''));
      out.push(`<blockquote>${renderMarkdown(body.join('\n'), base, opts).html}</blockquote>`);
    } else if (item.test(line)) {                         // list
      const items = [];
      while (i < lines.length) {
        const l = lines[i];
        if (!l.trim()) {
          // a blank line ends the list unless the next line is still part of
          // it (the next item, or text indented under the last one)
          const nx = lines[i + 1];
          if (nx == null || !(item.test(nx) || /^\s{2,}\S/.test(nx))) break;
          i++;
          continue;
        }
        const lm = l.match(item);
        if (lm) items.push({ indent: lm[1].length, ordered: lm[3] != null,
                             start: lm[3] != null ? +lm[3] : 1, text: lm[4] });
        else if (/^(#{1,6}\s|```)/.test(l)) break;        // a heading ends it
        else items[items.length - 1].text += ' ' + l.trim();              // wrapped
        i++;
      }
      out.push(listHtml(items, base, opts));
    } else {                                              // paragraph
      const body = [];
      while (i < lines.length && lines[i].trim() && !/^(#{1,6}\s|```|\s*>|\s*([-*]|\d+\.)\s+)/.test(lines[i])
             && !(lines[i].includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])))
        body.push(lines[i++].trim());
      out.push(`<p>${inline(esc(body.join(' ')), base, opts)}</p>`);
    }
  }
  return { html: out.join('\n'), toc };
}

// A reply's own marks - **bold**, *italic*, `code` - as DOM nodes (text goes in
// as text, never as HTML), keeping every line break and space of the reply:
// the chat's plan bubble is pre-wrap text, so a block renderer would double its
// spacing. A mark that never closes stays as the person typed it.
function richInline(text) {
  const frag = document.createDocumentFragment();
  const re = /\*\*([^*\n]+?)\*\*|`([^`\n]+)`|(?<![*\w])\*([^*\s][^*\n]*?)\*(?![*\w])/g;
  let at = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > at) frag.append(text.slice(at, m.index));
    const tag = m[1] != null ? 'b' : m[2] != null ? 'code' : 'i';
    const node = document.createElement(tag);
    node.textContent = m[1] != null ? m[1] : m[2] != null ? m[2] : m[3];
    frag.append(node);
    at = m.index + m[0].length;
  }
  if (at < text.length) frag.append(text.slice(at));
  return frag;
}

export { renderMarkdown, richInline, slugify, urlBreaks };
