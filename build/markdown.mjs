// Markdown and date helpers shared by blog posts and service pages.
import { Marked } from 'marked';
import { esc } from './templates.mjs';

export function isoDate(value, field, file) {
  if (value === undefined || value === null || value === '') return undefined;
  const d = value instanceof Date ? value : new Date(String(value));
  if (Number.isNaN(d.getTime())) throw new Error(`${file}: "${field}" is not a valid date (${value})`);
  return d.toISOString().slice(0, 10);
}

export function slugify(text) {
  return text.toLowerCase().replace(/<[^>]+>/g, '').replace(/&[a-z#0-9]+;/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'section';
}

export function plainText(html) {
  return html.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
}

export function renderMarkdown(markdown) {
  const toc = [];
  const used = new Map();
  const md = new Marked({ gfm: true });
  md.use({
    renderer: {
      heading({ tokens, depth }) {
        const inner = this.parser.parseInline(tokens);
        // The page owns its only h1, so body headings start at h2.
        const level = Math.max(depth, 2);
        let id = slugify(inner);
        const n = used.get(id) || 0;
        used.set(id, n + 1);
        if (n) id = `${id}-${n + 1}`;
        if (level === 2) toc.push({ id, text: plainText(inner) });
        return `<h${level} id="${id}">${inner}</h${level}>\n`;
      },
      image({ href, title, text }) {
        const t = title ? ` title="${esc(title)}"` : '';
        return `<img src="${esc(href)}" alt="${esc(text)}"${t} loading="lazy" decoding="async">`;
      },
    },
  });
  return { html: md.parse(markdown), toc };
}

// Front-matter FAQ ([{ question, answer }]) → rendered HTML and plain text for JSON-LD.
export function renderFaq(list) {
  const md = new Marked({ gfm: true });
  return (list || [])
    .filter((f) => f && f.question && f.answer)
    .map((f) => {
      const answerHtml = md.parse(String(f.answer));
      return { question: String(f.question), answerHtml, answerText: plainText(answerHtml) };
    });
}
