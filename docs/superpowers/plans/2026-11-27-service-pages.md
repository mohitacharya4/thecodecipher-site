# Service Pages Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Publish a `/services/` hub and five static, SEO-ready service pages (with prices in INR) built from Markdown in `content/services/`, editable in the CMS.

**Architecture:** Reuse the blog pipeline. Markdown helpers move from `build/build.mjs` to a shared `build/markdown.mjs`. A new `build/services.mjs` loads and validates services. A new `build/service-templates.mjs` renders the service and hub pages using the shared head, header, footer, TOC and FAQ helpers exported from `build/templates.mjs`. `build/build.mjs` writes the pages and adds them to sitemap.xml and llms.txt.

**Tech Stack:** Node 24 ESM, `marked`, `gray-matter`, `node:test`, Sveltia CMS (`admin/config.yml`), GitHub Pages via Actions.

**Spec:** `docs/superpowers/specs/2026-11-27-service-pages-design.md`

## Global Constraints

- Service URLs are exactly: `/services/`, `/services/mobile-app-development/`, `/services/ai-voice-and-chat-agents/`, `/services/web-application-development/`, `/services/seo-and-digital-marketing/`, `/services/technical-consulting/`.
- Prices in INR; no GST wording anywhere. International line on every service page and the hub: "Outside India? We work with clients in the US, UK and Europe too. Ask for USD pricing."
- No invented clients, numbers, testimonials or statistics. Proof is only our own products: Free Invoice Generator, Tabulo, Optipixa, this site's chat assistant.
- No horizontal scroll at 320px wide; text must wrap at large zoom. No fixed heights on text containers.
- Only files in the `PUBLIC` allowlist in `build/build.mjs` are published; `content/` and `docs/` stay private.
- Commits: never add a `Co-Authored-By` line (user's global rule). Do **not** push until the user has reviewed the copy (Task 8).
- Run all tests with `npm test`; build with `npm run build`.

---

### Task 1: Move Markdown helpers to `build/markdown.mjs`

Pure refactor so service pages can reuse the post Markdown rendering without a circular import.

**Files:**
- Create: `build/markdown.mjs`
- Modify: `build/build.mjs` (remove `isoDate`, `slugify`, `plainText`, `renderMarkdown`; replace inline FAQ parsing in `loadPosts`)

**Interfaces:**
- Produces:
  - `isoDate(value, field, file) → string | undefined` (YYYY-MM-DD; throws on invalid)
  - `slugify(text) → string`
  - `plainText(html) → string`
  - `renderMarkdown(markdown) → { html: string, toc: { id: string, text: string }[] }`
  - `renderFaq(list) → { question: string, answerHtml: string, answerText: string }[]` (drops entries missing question or answer)

- [ ] **Step 1: Create `build/markdown.mjs`**

```js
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
```

- [ ] **Step 2: Update `build/build.mjs`**

Delete the local `isoDate`, `slugify`, `plainText` and `renderMarkdown` functions. Add:

```js
import { isoDate, plainText, renderMarkdown, renderFaq } from './markdown.mjs';
```

In `loadPosts`, replace the `const md = new Marked(...)` and `const faq = (data.faq || [])...` block with:

```js
    const faq = renderFaq(data.faq);
```

Then run `grep -n "Marked\|plainText" build/build.mjs`. Remove the `import { Marked } from 'marked';` line if `Marked` is no longer used, and drop `plainText` from the import if it is unused.

- [ ] **Step 3: Run tests (refactor: all existing tests must still pass)**

Run: `npm test`
Expected: all tests pass (16), 0 fail.

- [ ] **Step 4: Commit**

```bash
git add build/markdown.mjs build/build.mjs
git commit -m "Move Markdown helpers into build/markdown.mjs for reuse"
```

---

### Task 2: Shared page parts and a Services nav link

Export the head, header, footer, TOC and FAQ helpers. Make the nav highlight the current section, and point "Services" to `/services/`.

**Files:**
- Modify: `build/templates.mjs`
- Test: `build/build.test.mjs`

**Interfaces:**
- Produces (exported from `build/templates.mjs`):
  - `head({ title, description, url, image, imageAlt, imageWidth, imageHeight, type, extra }) → string` (unchanged signature, now exported)
  - `header({ current }) → string` where `current` is `'blog' | 'services' | undefined`; sets `aria-current="page"` on that nav link
  - `footer() → string` (now exported, and footer links gain Services)
  - `tocNav(items: { id, text }[]) → string` (empty string when fewer than 2 items)
  - `faqSection(faq: { question, answerHtml }[]) → string` (empty string when no items)

- [ ] **Step 1: Write the failing test** (append to `build/build.test.mjs`)

```js
test('nav links to the services hub and marks the current section', () => {
  const html = readFileSync(join(out, 'blog', 'older-post', 'index.html'), 'utf8');
  assert.match(html, /<a href="\/services\/">Services<\/a>/);
  assert.match(html, /<a href="\/blog\/" aria-current="page">Blog<\/a>/);
  assert.match(html, /<span class="footer-links"><a href="\/services\/">Services<\/a> · <a href="\/blog\/">Blog<\/a>/);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test`
Expected: FAIL on `nav links to the services hub` (Services still points to `/#services`).

- [ ] **Step 3: Implement in `build/templates.mjs`**

Change `function head(` to `export function head(`.

Replace `header()` with:

```js
export function header({ current } = {}) {
  const link = (href, label, key) => `<a href="${href}"${current === key ? ' aria-current="page"' : ''}>${label}</a>`;
  return `  <a class="skip" href="#main">Skip to content</a>

  <header class="site-header">
   <div class="header-inner wrap">
    <a class="wordmark" href="/" aria-label="The Code Cipher, home">
      <img src="/assets/favicon.svg" alt="" width="28" height="28">
      <span>The Code Cipher</span>
    </a>
    <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Open menu">
      <svg class="menu-icon" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path class="menu-icon-open" d="M4 7h16M4 12h16M4 17h16"/><path class="menu-icon-close" d="M6 6l12 12M18 6L6 18"/></svg>
    </button>
    <nav id="site-nav" aria-label="Main">
      <a href="/#products">Products</a>
      ${link('/services/', 'Services', 'services')}
      ${link('/blog/', 'Blog', 'blog')}
      <a href="/#contact">Contact</a>
      <a class="menu-cta button" href="/#contact">Get in touch</a>
    </nav>
    <a class="button button--small header-cta" href="/#contact">Get in touch</a>
   </div>
  </header>`;
}
```

Change `function footer()` to `export function footer()` and its links line to:

```js
    <span class="footer-links"><a href="/services/">Services</a> · <a href="/blog/">Blog</a> · <a href="/feed.xml">RSS</a></span>
```

Add these helpers above `postPage`:

```js
export function tocNav(items) {
  if (items.length < 2) return '';
  return `<nav class="toc" aria-labelledby="toc-title">
          <p class="toc-title" id="toc-title">On this page</p>
          <ol>
            ${items.map((h) => `<li><a href="#${h.id}">${esc(h.text)}</a></li>`).join('\n            ')}
          </ol>
        </nav>`;
}

export function faqSection(faq) {
  if (!faq.length) return '';
  return `<section class="faq" aria-labelledby="faq">
            <h2 id="faq">Frequently asked questions</h2>
            ${faq.map((f) => `<details>
              <summary><h3>${esc(f.question)}</h3></summary>
              <div class="faq-answer">${f.answerHtml}</div>
            </details>`).join('\n            ')}
          </section>`;
}
```

In `postPage`, replace the inline `toc` and `faq` constants with `const toc = tocNav(post.toc);` and `const faq = faqSection(post.faq);`, and change `${header()}` to `${header({ current: 'blog' })}`. In `blogIndexPage`, change `${header()}` to `${header({ current: 'blog' })}`.

- [ ] **Step 4: Run tests**

Run: `npm test`
Expected: all pass, including the new test.

- [ ] **Step 5: Commit**

```bash
git add build/templates.mjs build/build.test.mjs
git commit -m "Export shared page parts and link the nav to /services/"
```

---

### Task 3: Load and validate services (`build/services.mjs`)

**Files:**
- Create: `build/services.mjs`
- Create: `build/test-fixtures.mjs`
- Test: `build/services.test.mjs`

**Interfaces:**
- Consumes: `isoDate`, `renderMarkdown`, `renderFaq` from `build/markdown.mjs`; `SITE` from `build/templates.mjs`
- Produces:
  - `loadServices(root) → Service[]` sorted by `order`, then `name`. Returns `[]` when `content/services` is missing.
  - `Service = { slug, name, title, h1, description, summary, order: number, priceFrom: number, priceLabel, pricing: { item, price, note }[], faq: { question, answerHtml, answerText }[], html, toc: { id, text }[], updated: 'YYYY-MM-DD', relatedTags: string[], enquireSubject, path: '/services/<slug>/', url }`
  - `relatedPosts(service, posts) → Post[]`: up to 3 posts sharing a tag with `service.relatedTags`

- [ ] **Step 1: Write the fixtures and the failing tests**

`build/test-fixtures.mjs` (shared fixtures; not a `*.test.mjs` file, so importing it registers no tests):

```js
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const SERVICE_FRONT = {
  title: '"Mobile App Development in India"',
  h1: '"Mobile app development for Indian businesses"',
  name: '"Mobile app development"',
  description: '"iOS and Android apps from ₹75,000."',
  summary: '"We build iOS and Android apps from ₹75,000."',
  order: '2',
  price_from: '75000',
  price_label: '"from ₹75,000"',
  updated: '2026-11-27',
};

export function writeService(root, slug, overrides = {}, extra = '') {
  const front = { ...SERVICE_FRONT, ...overrides };
  const lines = Object.entries(front).filter(([, v]) => v !== null).map(([k, v]) => `${k}: ${v}`);
  const dir = join(root, 'content', 'services', slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.md'), `---\n${lines.join('\n')}\n${extra}---\n\n## Who it's for\n\nText.\n\n## What you get\n\nMore.\n`);
}

export const PRICING_AND_FAQ = [
  'pricing:',
  '  - item: "Simple app (4–8 screens)"',
  '    price: "from ₹75,000"',
  '    note: "One platform or both"',
  '  - item: "Complex app"',
  '    price: "Quote"',
  'faq:',
  '  - question: "How much does an app cost in India?"',
  '    answer: "From **₹75,000**."',
  '  - question: "How long does it take?"',
  '    answer: "Four to eight weeks."',
  'related_tags: [Guides]',
  '',
].join('\n');
```

`build/services.test.mjs`:

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadServices, relatedPosts } from './services.mjs';
import { writeService, PRICING_AND_FAQ } from './test-fixtures.mjs';

function tmpRoot() {
  return mkdtempSync(join(tmpdir(), 'tcc-svc-'));
}

test('loads a valid service with parsed fields', () => {
  const root = tmpRoot();
  writeService(root, 'mobile-app-development', {}, PRICING_AND_FAQ);
  const [s] = loadServices(root);
  assert.equal(s.path, '/services/mobile-app-development/');
  assert.equal(s.url, 'https://thecodecipher.com/services/mobile-app-development/');
  assert.equal(s.priceFrom, 75000);
  assert.equal(s.updated, '2026-11-27');
  assert.equal(s.pricing.length, 2);
  assert.equal(s.pricing[1].note, '');
  assert.equal(s.faq[0].answerText, 'From ₹75,000.');
  assert.deepEqual(s.toc.map((t) => t.text), ["Who it's for", 'What you get']);
  assert.equal(s.enquireSubject, 'Enquiry: Mobile app development');
});

test('services are sorted by order and drafts are skipped', () => {
  const root = tmpRoot();
  writeService(root, 'b-service', { order: '2', name: '"B"' }, PRICING_AND_FAQ);
  writeService(root, 'a-service', { order: '1', name: '"A"' }, PRICING_AND_FAQ);
  writeService(root, 'hidden', { order: '0' }, `${PRICING_AND_FAQ}draft: true\n`);
  assert.deepEqual(loadServices(root).map((s) => s.slug), ['a-service', 'b-service']);
});

test('missing content/services returns no services', () => {
  assert.deepEqual(loadServices(tmpRoot()), []);
});

test('a missing required field fails with the field name', () => {
  const root = tmpRoot();
  writeService(root, 'x', { price_from: null }, PRICING_AND_FAQ);
  assert.throws(() => loadServices(root), /"price_from" is required/);
});

test('non-numeric price_from fails', () => {
  const root = tmpRoot();
  writeService(root, 'x', { price_from: '"lots"' }, PRICING_AND_FAQ);
  assert.throws(() => loadServices(root), /"price_from" must be a positive number/);
});

test('no pricing rows fails', () => {
  const root = tmpRoot();
  writeService(root, 'x', {}, 'faq:\n  - question: "a?"\n    answer: "b"\n  - question: "c?"\n    answer: "d"\n');
  assert.throws(() => loadServices(root), /"pricing" needs at least one row/);
});

test('fewer than two FAQ entries fails', () => {
  const root = tmpRoot();
  writeService(root, 'x', {}, 'pricing:\n  - item: "a"\n    price: "b"\nfaq:\n  - question: "a?"\n    answer: "b"\n');
  assert.throws(() => loadServices(root), /"faq" needs at least 2 questions/);
});

test('a bad folder name fails', () => {
  const root = tmpRoot();
  writeService(root, 'Bad_Name', {}, PRICING_AND_FAQ);
  assert.throws(() => loadServices(root), /must be lowercase words joined by hyphens/);
});

test('relatedPosts returns up to 3 posts that share a tag', () => {
  const posts = ['A', 'B', 'C', 'D'].map((t, i) => ({ title: t, tags: i === 1 ? ['Other'] : ['Guides'] }));
  const related = relatedPosts({ relatedTags: ['Guides'] }, posts);
  assert.deepEqual(related.map((p) => p.title), ['A', 'C', 'D']);
  assert.deepEqual(relatedPosts({ relatedTags: [] }, posts), []);
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test`
Expected: FAIL with `Cannot find module ... services.mjs`.

- [ ] **Step 3: Implement `build/services.mjs`**

```js
// Loads service pages from content/services/<slug>/index.md and validates them,
// so a missing price or FAQ fails the build instead of publishing a thin page.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import matter from 'gray-matter';
import { SITE } from './templates.mjs';
import { isoDate, renderMarkdown, renderFaq } from './markdown.mjs';

const REQUIRED = ['title', 'h1', 'name', 'description', 'summary', 'order', 'price_from', 'price_label', 'updated'];

export function loadServices(root) {
  const dir = join(root, 'content', 'services');
  if (!existsSync(dir)) return [];
  const services = [];
  for (const slug of readdirSync(dir)) {
    const file = join(dir, slug, 'index.md');
    if (!existsSync(file)) continue;
    const { data, content } = matter(readFileSync(file, 'utf8'));
    if (data.draft) continue;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      throw new Error(`${file}: folder name "${slug}" must be lowercase words joined by hyphens`);
    }
    for (const field of REQUIRED) {
      if (data[field] === undefined || data[field] === null || data[field] === '') {
        throw new Error(`${file}: "${field}" is required`);
      }
    }
    const priceFrom = Number(data.price_from);
    if (!Number.isFinite(priceFrom) || priceFrom <= 0) {
      throw new Error(`${file}: "price_from" must be a positive number in INR (e.g. 75000)`);
    }
    const pricing = (data.pricing || [])
      .filter((r) => r && r.item && r.price)
      .map((r) => ({ item: String(r.item), price: String(r.price), note: r.note ? String(r.note) : '' }));
    if (!pricing.length) throw new Error(`${file}: "pricing" needs at least one row with item and price`);
    const faq = renderFaq(data.faq);
    if (faq.length < 2) throw new Error(`${file}: "faq" needs at least 2 questions with answers`);

    const { html, toc } = renderMarkdown(content);
    const name = String(data.name);
    const path = `/services/${slug}/`;
    services.push({
      slug,
      name,
      title: String(data.title),
      h1: String(data.h1),
      description: String(data.description),
      summary: String(data.summary),
      order: Number(data.order),
      priceFrom,
      priceLabel: String(data.price_label),
      pricing,
      faq,
      html,
      toc,
      updated: isoDate(data.updated, 'updated', file),
      relatedTags: (data.related_tags || []).map(String),
      enquireSubject: data.enquire_subject ? String(data.enquire_subject) : `Enquiry: ${name}`,
      path,
      url: `${SITE.url}${path}`,
    });
  }
  return services.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
}

export function relatedPosts(service, posts) {
  if (!service.relatedTags.length) return [];
  return posts.filter((p) => p.tags.some((t) => service.relatedTags.includes(t))).slice(0, 3);
}
```

- [ ] **Step 4: Run tests**

Run: `npm test`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add build/services.mjs build/services.test.mjs build/test-fixtures.mjs
git commit -m "Load and validate service pages from content/services"
```

---

### Task 4: Service page and hub templates, plus their styles

**Files:**
- Create: `build/service-templates.mjs`
- Modify: `blog.css` (append a "Service pages" block)
- Test: `build/service-templates.test.mjs`

**Interfaces:**
- Consumes: `SITE, esc, jsonLd, head, header, footer, card, tocNav, faqSection` from `build/templates.mjs`; the `Service` shape from Task 3
- Produces:
  - `servicePage(service, relatedPosts) → string` (full HTML document)
  - `servicesIndexPage(services) → string` (full HTML document)
  - `INTERNATIONAL` (string constant)

- [ ] **Step 1: Write the failing tests** in `build/service-templates.test.mjs`

```js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { servicePage, servicesIndexPage, INTERNATIONAL } from './service-templates.mjs';

const service = {
  slug: 'mobile-app-development', name: 'Mobile app development', title: 'Mobile App Development in India',
  h1: 'Mobile app development for <Indian> businesses', description: 'iOS & Android apps.',
  summary: 'We build apps from ₹75,000.', order: 2, priceFrom: 75000, priceLabel: 'from ₹75,000',
  pricing: [{ item: 'Simple app', price: 'from ₹75,000', note: '4–8 screens' }, { item: 'Complex app', price: 'Quote', note: '' }],
  faq: [{ question: 'Cost?', answerHtml: '<p>From ₹75,000.</p>', answerText: 'From ₹75,000.' },
    { question: 'Time?', answerHtml: '<p>Weeks.</p>', answerText: 'Weeks.' }],
  html: '<h2 id="who">Who</h2><p>Text</p>', toc: [{ id: 'who', text: 'Who' }],
  updated: '2026-11-27', relatedTags: [], enquireSubject: 'Enquiry: Mobile app development',
  path: '/services/mobile-app-development/', url: 'https://thecodecipher.com/services/mobile-app-development/',
};

function graph(html) {
  return [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
    .flatMap((m) => JSON.parse(m[1])['@graph']);
}

test('service page has SEO head, escaped h1, pricing, FAQ and CTAs', () => {
  const html = servicePage(service, []);
  assert.match(html, /<title>Mobile App Development in India<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/thecodecipher.com\/services\/mobile-app-development\/">/);
  assert.match(html, /<h1[^>]*>Mobile app development for &lt;Indian&gt; businesses<\/h1>/);
  assert.match(html, /<th scope="row">Simple app<span class="pricing-note">4–8 screens<\/span><\/th><td>from ₹75,000<\/td>/);
  assert.ok(html.includes(INTERNATIONAL));
  assert.match(html, /<h2 id="faq">Frequently asked questions<\/h2>/);
  assert.match(html, /href="mailto:thecodecipher@gmail.com\?subject=Enquiry%3A%20Mobile%20app%20development&amp;body=/);
  assert.match(html, /href="https:\/\/cal.com\/thecodecipher\/15min"/);
  assert.match(html, /<a href="\/services\/" aria-current="page">Services<\/a>/);
  assert.match(html, /<a href="#pricing">Pricing<\/a>/);
  assert.doesNotMatch(html, /GST/);
});

test('service page JSON-LD has Service with INR offer, FAQPage and BreadcrumbList', () => {
  const g = graph(servicePage(service, []));
  const s = g.find((n) => n['@type'] === 'Service');
  assert.equal(s.provider['@id'], 'https://thecodecipher.com/#org');
  assert.equal(s.areaServed.name, 'India');
  assert.equal(s.offers.priceSpecification.priceCurrency, 'INR');
  assert.equal(s.offers.priceSpecification.minPrice, 75000);
  assert.equal(g.find((n) => n['@type'] === 'FAQPage').mainEntity.length, 2);
  const crumbs = g.find((n) => n['@type'] === 'BreadcrumbList').itemListElement;
  assert.deepEqual(crumbs.map((c) => c.name), ['Home', 'Services', 'Mobile app development']);
});

test('hub lists every service with price and ItemList JSON-LD', () => {
  const html = servicesIndexPage([service, { ...service, slug: 'b', name: 'B', path: '/services/b/', url: 'https://thecodecipher.com/services/b/' }]);
  assert.match(html, /<link rel="canonical" href="https:\/\/thecodecipher.com\/services\/">/);
  assert.match(html, /href="\/services\/mobile-app-development\/"/);
  assert.match(html, /from ₹75,000/);
  assert.ok(html.includes(INTERNATIONAL));
  const list = graph(html).find((n) => n['@type'] === 'ItemList');
  assert.deepEqual(list.itemListElement.map((i) => i.position), [1, 2]);
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test`
Expected: FAIL with `Cannot find module ... service-templates.mjs`.

- [ ] **Step 3: Implement `build/service-templates.mjs`**

```js
// HTML for the /services/ hub and each service page. Like posts, everything
// crawlers need (text, prices, FAQ, JSON-LD) is in the static HTML.
import { SITE, esc, jsonLd, head, header, footer, card, tocNav, faqSection } from './templates.mjs';

const EMAIL = 'thecodecipher@gmail.com';
const CAL = 'https://cal.com/thecodecipher/15min';
export const INTERNATIONAL = 'Outside India? We work with clients in the US, UK and Europe too. Ask for USD pricing.';

function mailto(service) {
  const body = `Hi,\n\nI'd like to talk about ${service.name.toLowerCase()}.\n\nWhat we need:\n\nTimeline:\n\nRough budget:\n\nCompany / website:\n\nThanks,\n`;
  return `mailto:${EMAIL}?subject=${encodeURIComponent(service.enquireSubject)}&body=${encodeURIComponent(body)}`;
}

function ctas(service, where) {
  return `<p class="service-ctas">
          <a class="button" data-umami-event="Enquire: ${esc(service.name)}" href="${esc(mailto(service))}">Enquire about ${esc(service.name.toLowerCase())} <span aria-hidden="true">→</span></a>
          <a class="button button--ghost" data-umami-event="Book call: ${esc(service.name)} (${where})" href="${CAL}" target="_blank" rel="noopener">Book a 15-min call<span class="visually-hidden"> (opens Cal.com in a new tab)</span></a>
        </p>`;
}

function pricingTable(service) {
  const rows = service.pricing.map((r) => `<tr><th scope="row">${esc(r.item)}${r.note ? `<span class="pricing-note">${esc(r.note)}</span>` : ''}</th><td>${esc(r.price)}</td></tr>`);
  return `<section class="pricing" aria-labelledby="pricing">
            <h2 id="pricing">Pricing</h2>
            <table>
              <thead><tr><th scope="col">What you get</th><th scope="col">Price</th></tr></thead>
              <tbody>
                ${rows.join('\n                ')}
              </tbody>
            </table>
            <p class="pricing-intl">${INTERNATIONAL}</p>
          </section>`;
}

export function servicePage(service, related) {
  const graph = [
    {
      '@type': 'Service',
      '@id': `${service.url}#service`,
      name: service.name,
      serviceType: service.name,
      description: service.description,
      url: service.url,
      provider: { '@id': SITE.orgId },
      areaServed: { '@type': 'Country', name: 'India' },
      offers: {
        '@type': 'Offer',
        url: service.url,
        priceSpecification: { '@type': 'PriceSpecification', minPrice: service.priceFrom, priceCurrency: 'INR' },
      },
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE.url}/` },
        { '@type': 'ListItem', position: 2, name: 'Services', item: `${SITE.url}/services/` },
        { '@type': 'ListItem', position: 3, name: service.name, item: service.url },
      ],
    },
    {
      '@type': 'FAQPage',
      mainEntity: service.faq.map((f) => ({
        '@type': 'Question',
        name: f.question,
        acceptedAnswer: { '@type': 'Answer', text: f.answerText },
      })),
    },
  ];
  const toc = tocNav([...service.toc, { id: 'pricing', text: 'Pricing' }, { id: 'faq', text: 'Frequently asked questions' }]);

  return `${head({
    title: service.title,
    description: service.description,
    url: service.url,
    image: SITE.ogImage,
    imageAlt: service.h1,
    imageWidth: 1200,
    imageHeight: 630,
    type: 'website',
    extra: jsonLd({ '@context': 'https://schema.org', '@graph': graph }).replace(/^/gm, '  '),
  })}
<body class="blog-page service-page">
${header({ current: 'services' })}

  <main id="main">
    <article class="post">
      <header class="post-head wrap">
        <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span aria-hidden="true">/</span><a href="/services/">Services</a></nav>
        <h1 class="post-title" data-decode aria-label="${esc(service.h1)}">${esc(service.h1)}</h1>
        <p class="service-price">${esc(service.priceLabel)}</p>
        ${ctas(service, 'top')}
      </header>

      <div class="post-layout wrap">
        <aside class="answer" aria-labelledby="answer-title">
          <p class="answer-label" id="answer-title">Short answer</p>
          <p class="answer-text">${esc(service.summary)}</p>
        </aside>
        ${toc}
        <div class="prose">
          ${service.html}
          ${pricingTable(service)}
          ${faqSection(service.faq)}
        </div>
      </div>
    </article>

    <section class="post-cta wrap" aria-labelledby="cta-title">
      <div class="contact-card">
        <div class="contact-text">
          <p class="contact-line" id="cta-title">Ready to talk about ${esc(service.name.toLowerCase())}?</p>
          <p class="contact-sub">Tell us what you need. We reply within 24 hours with questions or a quote.</p>
        </div>
        <div class="contact-actions">
          <a class="button button--light" data-umami-event="Enquire: ${esc(service.name)}" href="${esc(mailto(service))}">Enquire by email <span aria-hidden="true">→</span></a>
          <a class="button button--on-band" data-umami-event="Book call: ${esc(service.name)} (bottom)" href="${CAL}" target="_blank" rel="noopener">Book a 15-min call<span class="visually-hidden"> (opens Cal.com in a new tab)</span></a>
        </div>
      </div>
    </section>

    ${related.length ? `<section class="section wrap related" aria-labelledby="related-title">
      <h2 id="related-title" class="eyebrow">Related reading</h2>
      <div class="post-grid">
        ${related.map((p) => card(p)).join('\n        ')}
      </div>
    </section>` : ''}
  </main>

${footer()}`;
}

export function servicesIndexPage(services) {
  const url = `${SITE.url}/services/`;
  const description = 'Mobile apps, AI voice and chat agents, web applications, SEO and technical consulting for Indian businesses, with starting prices for each.';
  const graph = [
    {
      '@type': 'ItemList',
      itemListElement: services.map((s, i) => ({ '@type': 'ListItem', position: i + 1, url: s.url, name: s.name })),
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE.url}/` },
        { '@type': 'ListItem', position: 2, name: 'Services', item: url },
      ],
    },
  ];
  const cards = services.map((s) => `<a class="service-card" href="${s.path}">
          <h2 class="service-card-title">${esc(s.name)}</h2>
          <span class="service-card-text">${esc(s.description)}</span>
          <span class="service-card-price">${esc(s.priceLabel)}</span>
          <span class="post-card-more">Details and pricing <span aria-hidden="true">→</span></span>
        </a>`);

  return `${head({
    title: `Services and pricing · ${SITE.name}`,
    description,
    url,
    image: SITE.ogImage,
    imageAlt: `${SITE.name} services`,
    imageWidth: 1200,
    imageHeight: 630,
    type: 'website',
    extra: jsonLd({ '@context': 'https://schema.org', '@graph': graph }).replace(/^/gm, '  '),
  })}
<body class="blog-page service-page">
${header({ current: 'services' })}

  <main id="main">
    <section class="blog-hero wrap">
      <nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a></nav>
      <h1 class="blog-title" data-decode aria-label="Software, AI and marketing services for Indian businesses">Software, AI and marketing services for Indian businesses</h1>
      <p class="lede">The team that builds our own products, the Free Invoice Generator, Tabulo and Optipixa, builds for you too. Every service shows a starting price, so you know where you stand before we talk.</p>
    </section>

    <section class="section wrap" aria-label="All services">
      <div class="service-grid">
        ${cards.join('\n        ')}
      </div>
      <p class="pricing-intl">${INTERNATIONAL}</p>
    </section>

    <section class="post-cta wrap" aria-labelledby="cta-title">
      <div class="contact-card">
        <div class="contact-text">
          <p class="contact-line" id="cta-title">Not sure which one you need?</p>
          <p class="contact-sub">Book a free 15-minute call and we’ll point you in the right direction, even if it isn’t us.</p>
        </div>
        <div class="contact-actions">
          <a class="button button--light" data-umami-event="Book call: services hub" href="${CAL}" target="_blank" rel="noopener">Book a 15-min call <span aria-hidden="true">→</span><span class="visually-hidden"> (opens Cal.com in a new tab)</span></a>
          <a class="button button--on-band" data-umami-event="Contact: services hub" href="/#contact">Get in touch <span aria-hidden="true">→</span></a>
        </div>
      </div>
    </section>
  </main>

${footer()}`;
}
```

- [ ] **Step 4: Append the styles to `blog.css`**

```css
/* Service pages */
.service-price { margin: 12px 0 0; font: 600 18px/1.4 var(--body); color: var(--accent); }
.service-ctas { display: flex; flex-wrap: wrap; gap: 12px; margin: 24px 0 0; }
.service-ctas .button { min-width: 0; max-width: 100%; white-space: normal; }
.pricing table { display: table; width: 100%; table-layout: auto; }
.pricing th[scope="row"] { font: 600 16px/1.45 var(--body); text-transform: none; letter-spacing: 0; color: var(--ink); }
.pricing td { font-weight: 600; color: var(--ink); overflow-wrap: anywhere; }
.pricing-note { display: block; margin-top: 4px; font: 400 14px/1.5 var(--body); color: var(--muted); }
.pricing-intl { margin-top: 16px; color: var(--muted); font-size: 15px; }
.service-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr));
  gap: 20px;
}
.service-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 24px;
  border: 1px solid var(--rule);
  border-radius: 16px;
  background: var(--surface);
  color: inherit;
  text-decoration: none;
  transition: border-color 0.15s;
}
.service-card:hover { border-color: var(--accent); }
.service-card:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.service-card-title { margin: 0; font: 700 22px/1.2 var(--display); }
.service-card-text { color: var(--muted); }
.service-card-price { font-weight: 600; color: var(--accent); }
```

- [ ] **Step 5: Run tests**

Run: `npm test`
Expected: all pass.

- [ ] **Step 6: Commit**

```bash
git add build/service-templates.mjs build/service-templates.test.mjs blog.css
git commit -m "Add service page and services hub templates"
```

---

### Task 5: Wire services into the build, sitemap and llms.txt

**Files:**
- Modify: `build/build.mjs` (`build()`, `sitemap()`, `llms()`)
- Test: `build/build.test.mjs` (fixture plus new tests)

**Interfaces:**
- Consumes: `loadServices`, `relatedPosts` (Task 3); `servicePage`, `servicesIndexPage` (Task 4); `writeService`, `PRICING_AND_FAQ` from `build/test-fixtures.mjs`
- Produces: `_site/services/index.html`, `_site/services/<slug>/index.html`; sitemap and llms.txt entries

- [ ] **Step 1: Add services to the shared fixture and write failing tests**

In `build/build.test.mjs`, add the import `import { writeService, PRICING_AND_FAQ } from './test-fixtures.mjs';`. Inside `before()`, just before `build({ root, out, today: '2026-11-03' });`, add:

```js
  writeService(root, 'mobile-app-development', {}, PRICING_AND_FAQ);
  writeService(root, 'technical-consulting', { order: '5', name: '"Technical consulting"', updated: '2026-11-28' }, PRICING_AND_FAQ);
  writeService(root, 'secret-service', { order: '9' }, `${PRICING_AND_FAQ}draft: true\n`);
```

Append these tests:

```js
test('service pages and the hub are built; drafts are not', () => {
  const page = readFileSync(join(out, 'services', 'mobile-app-development', 'index.html'), 'utf8');
  assert.match(page, /<h1[^>]*>Mobile app development for Indian businesses<\/h1>/);
  assert.match(page, /\/blog\/older-post\//, 'related post with a shared tag is linked');
  const hub = readFileSync(join(out, 'services', 'index.html'), 'utf8');
  assert.ok(hub.indexOf('/services/mobile-app-development/') < hub.indexOf('/services/technical-consulting/'));
  assert.equal(existsSync(join(out, 'services', 'secret-service')), false);
  assert.equal(existsSync(join(out, 'content')), false);
});

test('sitemap and llms.txt include the services', () => {
  const sitemap = readFileSync(join(out, 'sitemap.xml'), 'utf8');
  assert.match(sitemap, /<loc>https:\/\/thecodecipher.com\/services\/<\/loc>\s*<lastmod>2026-11-28<\/lastmod>/);
  assert.match(sitemap, /<loc>https:\/\/thecodecipher.com\/services\/mobile-app-development\/<\/loc>\s*<lastmod>2026-11-27<\/lastmod>/);
  assert.doesNotMatch(sitemap, /secret-service/);
  const llms = readFileSync(join(out, 'llms.txt'), 'utf8');
  assert.match(llms, /## Services/);
  assert.match(llms, /- \[Mobile app development\]\(https:\/\/thecodecipher.com\/services\/mobile-app-development\/\): We build iOS and Android apps from ₹75,000\./);
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test`
Expected: the two new tests FAIL (no `_site/services`).

- [ ] **Step 3: Implement in `build/build.mjs`**

Imports:

```js
import { loadServices, relatedPosts } from './services.mjs';
import { servicePage, servicesIndexPage } from './service-templates.mjs';
```

Replace `sitemap(posts, homeUpdated)` with:

```js
function sitemap(posts, homeUpdated, services = []) {
  const latest = posts.reduce((m, p) => (p.updated > m ? p.updated : m), '');
  const home = latest > homeUpdated ? latest : homeUpdated;
  const servicesUpdated = services.reduce((m, s) => (s.updated > m ? s.updated : m), '');
  const urls = [
    { loc: `${SITE.url}/`, lastmod: home },
    ...(services.length ? [{ loc: `${SITE.url}/services/`, lastmod: servicesUpdated }] : []),
    ...services.map((s) => ({ loc: s.url, lastmod: s.updated })),
    { loc: `${SITE.url}/blog/`, lastmod: latest || homeUpdated },
    ...posts.map((p) => ({ loc: p.url, lastmod: p.updated })),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url>\n    <loc>${esc(u.loc)}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n  </url>`).join('\n')}
</urlset>
`;
}
```

Change `function llms(posts)` to `function llms(posts, services = [])`. In its template, add `- [Services](${SITE.url}/services/): what we build for businesses, with starting prices in INR` after the Home line. Add this block before `## Blog posts`:

```js
${services.length ? `## Services

${services.map((s) => `- [${s.name}](${s.url}): ${s.summary}`).join('\n')}

` : ''}
```

In `build()`, after the posts loop, add:

```js
  const services = loadServices(root);
  for (const service of services) {
    const dest = join(out, 'services', service.slug);
    mkdirSync(dest, { recursive: true });
    writeFileSync(join(dest, 'index.html'), servicePage(service, relatedPosts(service, posts)));
  }
  if (services.length) writeFileSync(join(out, 'services', 'index.html'), servicesIndexPage(services));
```

Update the calls to `sitemap(posts, gitDate(root, 'index.html') || SITE.updated, services)` and `llms(posts, services)`. Update the file's top comment to mention service pages.

- [ ] **Step 4: Run tests**

Run: `npm test`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add build/build.mjs build/build.test.mjs
git commit -m "Build service pages and add them to the sitemap and llms.txt"
```

---

### Task 6: CMS "Services" collection

**Files:**
- Modify: `admin/config.yml` (append under `collections:`)

- [ ] **Step 1: Append the collection** (indented to match the `posts` collection)

```yaml
  - name: services
    label: Services
    label_singular: Service
    description: >-
      One page per service at /services/<slug>/. Prices shown here are what visitors see.
      Saving publishes the page within about two minutes, unless "Draft" is on.
    folder: content/services
    path: '{{slug}}/index'
    media_folder: ''
    public_folder: ''
    create: true
    slug: '{{slug}}'
    identifier_field: name
    summary: '{{order}}. {{name}} · {{price_label}}'
    sortable_fields: [order, name]
    preview_path: /services/{{slug}}/
    fields:
      - { name: name, label: Service name, widget: string, hint: 'Short name, e.g. "Mobile app development". Used on cards and in breadcrumbs.' }
      - { name: title, label: Page title (SEO), widget: string, maxlength: 70, hint: 'What shows on Google. Under 60 characters shows in full.' }
      - { name: h1, label: Page heading, widget: string, hint: 'The big heading on the page. Include the search term, e.g. "Mobile app development for Indian businesses".' }
      - { name: description, label: Meta description, widget: text, minlength: 70, maxlength: 170 }
      - { name: summary, label: Short answer, widget: text, hint: 'Two or three sentences that answer "what do you do and what does it cost". Include the starting price.' }
      - { name: order, label: Order, widget: number, value_type: int, hint: 'Position on the services page and homepage (1 = first).' }
      - { name: price_from, label: Lowest price (₹, number only), widget: number, value_type: int, hint: 'e.g. 75000. Used by Google; not shown as text.' }
      - { name: price_label, label: Price label, widget: string, hint: 'e.g. "from ₹75,000". Shown under the heading and on cards.' }
      - name: pricing
        label: Pricing table
        widget: list
        min: 1
        fields:
          - { name: item, label: What you get, widget: string }
          - { name: price, label: Price, widget: string, hint: 'e.g. "from ₹75,000", "₹2–5 lakh", "Quote"' }
          - { name: note, label: Note, widget: string, required: false }
      - name: faq
        label: FAQ
        widget: list
        min: 2
        hint: 'At least 2. Always include one about cost.'
        fields:
          - { name: question, label: Question, widget: string }
          - { name: answer, label: Answer, widget: markdown }
      - { name: related_tags, label: Related blog tags, widget: list, required: false, hint: 'Blog posts with these tags show as Related reading.' }
      - { name: enquire_subject, label: Enquiry email subject, widget: string, required: false }
      - { name: updated, label: Last updated, widget: datetime, date_format: 'YYYY-MM-DD', time_format: false, format: 'YYYY-MM-DD' }
      - { name: draft, label: Draft, widget: boolean, default: false, required: false }
      - { name: body, label: Page content, widget: markdown, hint: 'Use ## headings: Who it''s for, What you get, How we work, Proof.' }
```

- [ ] **Step 2: Validate the YAML parses**

Run: `node -e "const m=require('gray-matter');const y=require('fs').readFileSync('admin/config.yml','utf8');console.log(m('---\n'+y+'\n---').data.collections.map(c=>c.name))"`
Expected: `[ 'posts', 'services' ]`

- [ ] **Step 3: Commit**

```bash
git add admin/config.yml
git commit -m "Add Services collection to the CMS"
```

---

### Task 7: Write the five service pages

**Files (create):**
- `content/services/mobile-app-development/index.md`
- `content/services/ai-voice-and-chat-agents/index.md`
- `content/services/web-application-development/index.md`
- `content/services/seo-and-digital-marketing/index.md`
- `content/services/technical-consulting/index.md`

YAML rule: quote any string value that contains a comma, colon or `#`. The pricing rows below already do.

Body rules for every page: 800–1,200 words, in the site's plain and direct voice (match `content/posts/ai-agents-for-business/index.md`), using `##` headings in this order: **Who it's for**, **What you get**, **How we work** (4 numbered steps: Call → Proposal and fixed quote → Build in weekly demos → Launch and support), **Why work with us** (proof from our own products only). Use question-style phrasing in headings where natural. Link to our products with full URLs. No invented clients, figures or testimonials.

- [ ] **Step 1: Create `mobile-app-development/index.md`** with this front matter, then the body

```yaml
---
name: Mobile app development
title: Mobile App Development in India · From ₹75,000
h1: Mobile app development for Indian businesses
description: iOS and Android apps built with React Native, from a 4–8 screen app at ₹75,000 to full apps with login, payments and an admin panel. Fixed quotes, weekly demos.
summary: We design and build iOS and Android apps for Indian businesses with React Native, so one codebase runs on both. A simple 4–8 screen app starts at ₹75,000. Apps with login, payments and an admin panel typically cost ₹2–5 lakh.
order: 2
price_from: 75000
price_label: from ₹75,000
pricing:
  - item: "Simple app"
    price: "from ₹75,000"
    note: "4–8 screens, iOS and Android, store release"
  - item: "App with login, payments and admin panel"
    price: "₹2–5 lakh"
  - item: "Marketplace or complex app"
    price: "Quote"
  - item: "Maintenance and updates"
    price: "about 15% of build cost a year"
    note: "OS updates, fixes and small changes"
faq:
  - question: How much does it cost to make an app in India?
    answer: A simple 4–8 screen app starts at ₹75,000. An app with user accounts, payments and an admin panel usually costs ₹2–5 lakh. Marketplaces and apps with real-time features are quoted after a short call. Budget about 15% of the build cost a year for maintenance.
  - question: How long does it take to build an app?
    answer: A simple app takes about 4–6 weeks. Apps with payments and an admin panel take 2–4 months. You see a working build every week.
  - question: Do you build for both Android and iPhone?
    answer: Yes. We use React Native, so one codebase runs on Android and iOS. That keeps the cost close to building one app.
  - question: Will you publish the app on the Play Store and App Store?
    answer: Yes. We prepare the store listing, screenshots and privacy policy, and handle the review process. The developer accounts are in your name.
related_tags: []
updated: 2026-11-27
---
```

Body proof: Tabulo (live on Google Play: https://play.google.com/store/apps/details?id=com.thecodecipher.tabulo) and Optipixa (https://optipixa.thecodecipher.com/). Built to work on small phones, at large text sizes and on patchy networks (taken from the homepage card).

- [ ] **Step 2: Create `ai-voice-and-chat-agents/index.md`**

```yaml
---
name: AI voice and chat agents
title: AI Voice Agents & WhatsApp Chatbots for Business in India
h1: AI voice and chat agents for Indian businesses
description: AI voice agents that answer calls and book appointments, and chat or WhatsApp agents that reply instantly. Setup from ₹25,000, monthly plans from ₹2,999.
summary: We build AI agents that answer your calls, website chat and WhatsApp at any hour, book appointments, qualify leads and hand the rest to your team. A chat or WhatsApp agent costs from ₹25,000 to set up plus from ₹2,999 a month. A voice agent costs from ₹40,000 plus from ₹4,999 a month, with call minutes at cost.
order: 1
price_from: 25000
price_label: setup from ₹25,000
pricing:
  - item: "Chat or WhatsApp agent"
    price: "setup from ₹25,000 + from ₹2,999/month"
    note: "Website chat or WhatsApp Business, connected to your booking or CRM tool"
  - item: "Voice agent (phone)"
    price: "setup from ₹40,000 + from ₹4,999/month"
    note: "Call minutes billed at cost, about ₹3–5 a minute"
  - item: "Custom integrations"
    price: "Quote"
    note: "Your own systems, multiple languages, multiple locations"
faq:
  - question: How much does an AI voice agent cost in India?
    answer: Setup starts at ₹40,000, then from ₹4,999 a month for hosting, monitoring and updates. Call minutes are billed at cost, usually ₹3–5 a minute. A chat or WhatsApp agent starts at ₹25,000 plus ₹2,999 a month.
  - question: How is this different from an off-the-shelf AI receptionist?
    answer: Ready-made tools are cheaper per month but work the same way for every business. We build the agent around your services, prices and booking flow, and connect it to the tools you already use, such as your calendar, CRM or WhatsApp Business.
  - question: Can the agent speak Hindi?
    answer: Yes. Voice and chat agents can work in English, Hindi and mixed Hinglish, and switch to match the caller.
  - question: What happens when the agent can't answer?
    answer: It says so plainly, takes the person's details and passes them to your team by WhatsApp, email or a call transfer. It never makes up prices or promises.
related_tags: [AI agents]
updated: 2026-11-27
---
```

Body proof: the "Ask us" assistant on this site (answers at any hour and says when it doesn't know). Link to the blog post `/blog/ai-agents-for-business/`. Good fits: clinics, salons, repair and home services (voice); shops and services that get WhatsApp enquiries (chat). Check the actual tags in `content/posts/ai-agents-for-business/index.md` and set `related_tags` to match.

- [ ] **Step 3: Create `web-application-development/index.md`**

```yaml
---
name: Web application development
title: Web Application & SaaS MVP Development in India
h1: Web application development for growing businesses
description: Custom web applications and SaaS MVPs built to handle real traffic, from ₹3 lakh. Architecture, APIs, data, cloud deployment and monitoring.
summary: We build custom web applications and SaaS products, from a first MVP to platforms that serve real traffic. An MVP typically costs ₹3–10 lakh depending on user roles, payments and integrations. Larger platforms are quoted after a short call.
order: 3
price_from: 300000
price_label: from ₹3 lakh
pricing:
  - item: "MVP or internal tool"
    price: "from ₹3 lakh"
    note: "Typically ₹3–10 lakh. Login, core workflows, admin, deployment"
  - item: "Larger platform"
    price: "Quote"
    note: "Multi-tenant SaaS, billing, integrations, high traffic"
  - item: "Hosting, monitoring and support"
    price: "Quote"
    note: "Monthly plan sized to your traffic"
faq:
  - question: How much does a web application cost in India?
    answer: An MVP with login, core workflows and an admin area typically costs ₹3–10 lakh. Platforms with billing, many user roles or heavy integrations are quoted after a short call.
  - question: How long does an MVP take?
    answer: Usually 6–12 weeks, with a working version to try every week.
  - question: Who owns the code?
    answer: You do. The code, the cloud accounts and the domain are in your name from day one.
related_tags: []
updated: 2026-11-27
---
```

Body proof: the Free Invoice Generator (https://invoicegenerator.thecodecipher.com/): works on any device, nothing uploaded. Also this website: a static build with structured data and a CMS.

- [ ] **Step 4: Create `seo-and-digital-marketing/index.md`**

```yaml
---
name: SEO and digital marketing
title: SEO Services for Small Businesses in India · From ₹15,000
h1: SEO and digital marketing for Indian businesses
description: Technical SEO audits from ₹10,000, monthly SEO from ₹15,000 and Google and Meta ad management from ₹12,000 a month, measured against enquiries and sales.
summary: We help Indian businesses get found on Google and AI search, and run ads that are tracked to real enquiries. An SEO audit costs ₹10,000. Monthly SEO starts at ₹15,000. Ad management starts at ₹12,000 a month, with ad spend paid separately.
order: 4
price_from: 10000
price_label: from ₹10,000
pricing:
  - item: "SEO audit"
    price: "₹10,000 one-off"
    note: "Technical issues, site structure, keywords and a prioritised fix list"
  - item: "Monthly SEO"
    price: "from ₹15,000/month"
    note: "Fixes, new pages and posts, reporting"
  - item: "Google and Meta ad management"
    price: "from ₹12,000/month"
    note: "Ad spend paid separately, straight to Google or Meta"
faq:
  - question: How much do SEO services cost in India?
    answer: Our SEO audit is ₹10,000 one-off and monthly SEO starts at ₹15,000. Be wary of packages under about ₹8,000 a month. They rarely include the content and technical work that actually moves rankings.
  - question: How long does SEO take to work?
    answer: Usually 3–6 months for a new or small site to see steady search traffic. Fixing technical problems can show results sooner.
  - question: Do you guarantee first-page rankings?
    answer: No, and nobody honestly can. We commit to the work, show you what we did every month, and measure it against enquiries and sales, not vanity metrics.
related_tags: []
updated: 2026-11-27
---
```

Body proof: this site's own setup (structured data, sitemap, llms.txt, fast static pages) and the blog guides. Mention AI answer engines (ChatGPT, Gemini, Perplexity) as well as Google.

- [ ] **Step 5: Create `technical-consulting/index.md`**

```yaml
---
name: Technical consulting
title: Software Architecture & Technical Consulting in India
h1: Technical consulting for new and legacy projects
description: Architecture reviews and legacy audits from ₹25,000, hourly consulting at ₹2,500, and a free 15-minute first call. Choose the right stack or modernise what you have.
summary: We help you choose the right stack and architecture before code is written, or audit and modernise a legacy system without stopping the business. The first 15-minute call is free. Consulting is ₹2,500 an hour, and an architecture review or legacy audit starts at ₹25,000.
order: 5
price_from: 2500
price_label: from ₹2,500/hour
pricing:
  - item: "First call"
    price: "Free"
    note: "15 minutes, booked online"
  - item: "Hourly consulting"
    price: "₹2,500/hour"
  - item: "Architecture review or legacy audit"
    price: "from ₹25,000"
    note: "Written report with risks, options and a step-by-step plan"
faq:
  - question: How much does a software consultant cost in India?
    answer: Our consulting is ₹2,500 an hour, and a full architecture review or legacy audit starts at ₹25,000 with a written report. The first 15-minute call is free.
  - question: Can you modernise our old system without downtime?
    answer: Usually, yes. We migrate in stages, running old and new side by side, so the business keeps working while each piece moves over.
  - question: Do we have to hire you to build what you recommend?
    answer: No. The report is yours to use with any team.
related_tags: []
updated: 2026-11-27
---
```

Body proof: decisions behind our own products, e.g. offline-first apps (Optipixa) and a static, crawlable site with a CMS (this site).

- [ ] **Step 6: Build and check**

Run: `npm test && npm run build && ls _site/services`
Expected: tests pass; folders for 5 services plus `index.html`.

- [ ] **Step 7: Commit**

```bash
git add content/services
git commit -m "Add five service pages with prices and FAQs"
```

---

### Task 8: Link everything in, update README, verify, hand to the user for review

**Files:**
- Modify: `index.html` (nav, service cards, Organization `hasOfferCatalog` URLs)
- Modify: `style.css` (details link)
- Modify: `content/posts/ai-agents-for-business/index.md`, `content/posts/reduce-photo-size-to-50-kb/index.md`
- Modify: `README.md`

- [ ] **Step 1: Homepage links in `index.html`**

- Nav: `<a href="#services">Services</a>` → `<a href="/services/">Services</a>`. Keep the hero and products-section `#services` buttons as they are.
- In each `<li class="service ...">`, add a link immediately before that card's Enquire link:
  - featured marketing card: `<a class="details details--light" href="/services/seo-and-digital-marketing/">Details and pricing <span aria-hidden="true">→</span></a>`
  - mobile: `href="/services/mobile-app-development/"`
  - AI: `href="/services/ai-voice-and-chat-agents/"`
  - web: `href="/services/web-application-development/"`
  - consult: `href="/services/technical-consulting/"`
  
  The non-featured cards use `class="details"`. Each link text is `Details and pricing <span class="visually-hidden">for <service name></span> <span aria-hidden="true">→</span>`.
- JSON-LD `hasOfferCatalog`: add `"url"` to each `itemOffered` Service, using the matching URL above.

- [ ] **Step 2: Style the details link in `style.css`** (after the `.enquire` rules)

```css
.details {
  align-self: flex-start;
  margin-top: 18px;
  font-weight: 600;
  color: var(--ink);
  text-decoration: underline;
  text-underline-offset: 3px;
}
.details + .enquire { margin-top: 8px; }
.details--light { display: inline-block; margin-top: 20px; color: inherit; }
```

- [ ] **Step 3: Blog post links**

- `ai-agents-for-business/index.md`: in the paragraph about the **Ask us** assistant, change "We build the same kind of agent for other businesses" to "[We build the same kind of agent for other businesses](/services/ai-voice-and-chat-agents/)".
- `reduce-photo-size-to-50-kb/index.md`: after the Optipixa paragraph, add: "Want an app like this for your own business? See our [mobile app development](/services/mobile-app-development/) service."

- [ ] **Step 4: README**

Add a "Service pages" section after "Writing blog posts": services live in `content/services/<slug>/index.md`; edit them and their prices in /admin/ → Services; the required fields are listed (`name`, `title`, `h1`, `description`, `summary`, `order`, `price_from`, `price_label`, `pricing`, `faq` with 2 or more items, `updated`); the build fails when any is missing. Add `content/services/` and `build/services.mjs`, `build/service-templates.mjs` and `build/markdown.mjs` to the project structure. Mention the services hub and pages in the build bullet list.

- [ ] **Step 5: Full verification**

Run: `npm test && npm run build`
Expected: all tests pass, build succeeds.

Run: `npm run preview`, then check `/services/` and each service page in a browser at 320px width and at 200% zoom. There must be no horizontal scroll, the pricing table must wrap, and the CTAs must wrap. Check the light and dark themes. Check the homepage cards show both links.

Validate the JSON-LD from `_site/services/ai-voice-and-chat-agents/index.html` by parsing it with Node (the same as the tests do).

- [ ] **Step 6: Commit (do not push)**

```bash
git add index.html style.css content/posts README.md
git commit -m "Link service pages from the homepage, nav and posts; document them in README"
```

- [ ] **Step 7: User review gate**

Show the user the page URLs from the local preview and a summary of each page's copy and prices. Push only after they approve: `git push origin main`. After the deploy, check `https://thecodecipher.com/services/` loads and `sitemap.xml` lists the six URLs. Suggest running Google's Rich Results Test on one page, and submitting the URLs in Search Console.

- [ ] **Step 8: Follow-up (separate repo, needs approval)**

Offer to update `thecodecipher-chat/src/knowledge.js` with the services, prices and page URLs. Do not deploy it without explicit approval.
