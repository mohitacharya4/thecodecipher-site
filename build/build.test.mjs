import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, gitDate } from './build.mjs';
import { SITE } from './templates.mjs';
import { writeService, PRICING_AND_FAQ } from './test-fixtures.mjs';

let root, out;

function post(slug, front, body = '## First heading\n\nSome text.\n\n## Second heading\n\nMore text.') {
  const dir = join(root, 'content', 'posts', slug);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.md'), `---\n${front}\n---\n\n${body}\n`);
  return dir;
}

function jsonLd(html) {
  const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  return blocks.flatMap((m) => {
    const data = JSON.parse(m[1]);
    return data['@graph'] || [data];
  });
}

before(() => {
  root = mkdtempSync(join(tmpdir(), 'tcc-site-'));
  out = join(root, '_site');
  writeFileSync(join(root, 'index.html'),
    '<html><head><title>Home</title><link rel="stylesheet" href="style.css"></head><body><nav><a href="#x">X</a></nav><main>\n<!-- blog:start -->\n<!-- blog:end -->\n</main></body></html>');
  writeFileSync(join(root, 'style.css'), 'body{}');
  writeFileSync(join(root, 'robots.txt'), 'User-agent: *\nAllow: /\n');
  mkdirSync(join(root, 'assets'));
  writeFileSync(join(root, 'assets', 'logo.png'), 'x');
  writeFileSync(join(root, 'secret-notes.txt'), 'should not be published');

  const a = post('older-post', [
    'title: "How to shrink a photo to 50 KB"',
    'description: "A step-by-step guide to hitting an exact file size."',
    'summary: "Set a target size, then lower quality until the file fits."',
    'date: 2026-10-01',
    'tags: [Photos, Guides]',
    'cover: cover.jpg',
    'cover_alt: "A phone showing a photo at 49 KB"',
    'faq:',
    '  - question: "Does it upload my photo?"',
    '    answer: "No. Everything runs **on your phone**."',
  ].join('\n'));
  // A minimal PNG header: signature + IHDR declaring 1600 x 900.
  const png = Buffer.alloc(33);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png, 0);
  png.writeUInt32BE(13, 8);
  png.write('IHDR', 12, 'ascii');
  png.writeUInt32BE(1600, 16);
  png.writeUInt32BE(900, 20);
  writeFileSync(join(a, 'cover.jpg'), png);

  post('newer-post', [
    'title: "Why exact decimal math matters <really>"',
    'description: "Floating point surprises & how to avoid them."',
    'summary: "Binary floats cannot store 0.1 exactly."',
    'date: 2026-10-20',
    'updated: 2026-10-25',
    'tags: [Guides]',
  ].join('\n'));

  post('secret-draft', [
    'title: "Unfinished"',
    'description: "x"',
    'summary: "x"',
    'date: 2026-10-30',
    'draft: true',
  ].join('\n'));

  writeService(root, 'mobile-app-development', {}, PRICING_AND_FAQ);
  writeService(root, 'technical-consulting', { order: '5', name: '"Technical consulting"', updated: '2026-11-28' }, PRICING_AND_FAQ);
  writeService(root, 'secret-service', { order: '9' }, `${PRICING_AND_FAQ}draft: true\n`);

  build({ root, out, today: '2026-11-03' });
});

test('drafts are not published anywhere', () => {
  assert.equal(existsSync(join(out, 'blog', 'secret-draft')), false);
  for (const f of ['index.html', 'sitemap.xml', 'feed.xml', 'llms.txt', 'blog/index.html']) {
    assert.doesNotMatch(readFileSync(join(out, f), 'utf8'), /Unfinished|secret-draft/, f);
  }
});

test('only allow-listed site files are copied', () => {
  assert.ok(existsSync(join(out, 'style.css')));
  assert.ok(existsSync(join(out, 'assets', 'logo.png')));
  assert.equal(existsSync(join(out, 'secret-notes.txt')), false);
  assert.equal(existsSync(join(out, 'content')), false);
});

test('each post is complete static HTML with SEO metadata', () => {
  const html = readFileSync(join(out, 'blog', 'older-post', 'index.html'), 'utf8');
  assert.match(html, /<title>How to shrink a photo to 50 KB · The Code Cipher<\/title>/);
  assert.match(html, /<meta name="description" content="A step-by-step guide to hitting an exact file size.">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/thecodecipher.com\/blog\/older-post\/">/);
  assert.match(html, /<meta property="og:image" content="https:\/\/thecodecipher.com\/blog\/older-post\/cover.jpg">/);
  assert.match(html, /Set a target size, then lower quality until the file fits\./, 'short answer in raw HTML');
  assert.match(html, /<h2 id="first-heading">First heading<\/h2>/);
  assert.match(html, /href="#second-heading"/, 'table of contents');
  assert.match(html, /<strong>on your phone<\/strong>/, 'FAQ answer rendered');
  assert.ok(existsSync(join(out, 'blog', 'older-post', 'cover.jpg')), 'post images copied');
});

test('post HTML escapes titles and descriptions', () => {
  const html = readFileSync(join(out, 'blog', 'newer-post', 'index.html'), 'utf8');
  assert.match(html, /<title>Why exact decimal math matters &lt;really&gt; · The Code Cipher<\/title>/);
  assert.match(html, /content="Floating point surprises &amp; how to avoid them."/);
});

test('post JSON-LD has BlogPosting, BreadcrumbList and FAQPage', () => {
  const graph = jsonLd(readFileSync(join(out, 'blog', 'older-post', 'index.html'), 'utf8'));
  const article = graph.find((n) => n['@type'] === 'BlogPosting');
  assert.equal(article.headline, 'How to shrink a photo to 50 KB');
  assert.equal(article.datePublished, '2026-10-01');
  assert.equal(article.dateModified, '2026-10-01');
  assert.equal(article.publisher['@id'], 'https://thecodecipher.com/#org');
  assert.equal(article.mainEntityOfPage, 'https://thecodecipher.com/blog/older-post/');
  assert.deepEqual(article.image, ['https://thecodecipher.com/blog/older-post/cover.jpg']);
  assert.ok(graph.find((n) => n['@type'] === 'BreadcrumbList'));
  const faq = graph.find((n) => n['@type'] === 'FAQPage');
  assert.equal(faq.mainEntity[0].name, 'Does it upload my photo?');
  assert.equal(faq.mainEntity[0].acceptedAnswer.text, 'No. Everything runs on your phone.');
});

test('posts without an FAQ have no FAQPage, and updated sets dateModified', () => {
  const graph = jsonLd(readFileSync(join(out, 'blog', 'newer-post', 'index.html'), 'utf8'));
  assert.equal(graph.find((n) => n['@type'] === 'FAQPage'), undefined);
  assert.equal(graph.find((n) => n['@type'] === 'BlogPosting').dateModified, '2026-10-25');
});

test('homepage gets the latest posts in plain HTML, newest first', () => {
  const html = readFileSync(join(out, 'index.html'), 'utf8');
  const newer = html.indexOf('/blog/newer-post/');
  const older = html.indexOf('/blog/older-post/');
  assert.ok(newer > 0 && older > newer);
  assert.match(html, /<link rel="alternate" type="application\/rss\+xml"/);
  assert.match(html, /href="\/blog\/"/);
});

test('blog index lists every post with ItemList JSON-LD', () => {
  const html = readFileSync(join(out, 'blog', 'index.html'), 'utf8');
  assert.match(html, /\/blog\/newer-post\//);
  assert.match(html, /\/blog\/older-post\//);
  const list = jsonLd(html).find((n) => n['@type'] === 'ItemList');
  assert.equal(list.itemListElement.length, 2);
});

test('sitemap, feed, llms.txt and robots are generated', () => {
  const sitemap = readFileSync(join(out, 'sitemap.xml'), 'utf8');
  assert.match(sitemap, /<loc>https:\/\/thecodecipher.com\/blog\/older-post\/<\/loc>\s*<lastmod>2026-10-01<\/lastmod>/);
  assert.match(sitemap, /<loc>https:\/\/thecodecipher.com\/blog\/newer-post\/<\/loc>\s*<lastmod>2026-10-25<\/lastmod>/);
  assert.match(sitemap, /<loc>https:\/\/thecodecipher.com\/blog\/<\/loc>/);
  // Not a git repo, so the homepage falls back to SITE.updated (newer than both posts).
  assert.match(sitemap, new RegExp(`<loc>https://thecodecipher.com/</loc>\\s*<lastmod>${SITE.updated}</lastmod>`));
  assert.match(readFileSync(join(out, 'feed.xml'), 'utf8'), /<title>Why exact decimal math matters &lt;really&gt;<\/title>/);
  assert.match(readFileSync(join(out, 'llms.txt'), 'utf8'), /\[How to shrink a photo to 50 KB\]\(https:\/\/thecodecipher.com\/blog\/older-post\/\)/);
  assert.match(readFileSync(join(out, 'robots.txt'), 'utf8'), /Disallow: \/admin\//);
});

test('gitDate reads the last commit date of a tracked file', () => {
  const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
  assert.match(gitDate(repo, 'index.html') ?? '', /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(gitDate(tmpdir(), 'nope.html'), undefined);
});

test('a cover image without alt text fails the build', () => {
  const r = mkdtempSync(join(tmpdir(), 'tcc-alt-'));
  writeFileSync(join(r, 'index.html'), '<head></head><!-- blog:start --><!-- blog:end -->');
  const dir = join(r, 'content', 'posts', 'no-alt');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'index.md'), '---\ntitle: T\ndescription: D\nsummary: S\ndate: 2026-10-01\ncover: c.jpg\n---\nBody');
  assert.throws(() => build({ root: r, out: join(r, '_site') }), /cover_alt/);
});

test('CSS and JS links carry a content version so browsers never use stale copies', () => {
  const home = readFileSync(join(out, 'index.html'), 'utf8');
  assert.match(home, /href="style\.css\?v=[0-9a-f]{8}"/);
  const post = readFileSync(join(out, 'blog', 'older-post', 'index.html'), 'utf8');
  assert.match(post, /href="\/style\.css\?v=[0-9a-f]{8}"/);
  assert.match(post, /src="\/decode\.js\?v=[0-9a-f]{8}"|src="\/decode\.js"/);
  const v = (html) => html.match(/style\.css\?v=([0-9a-f]{8})/)[1];
  assert.equal(v(home), v(post), 'same file, same version everywhere');
});

test('cipher covers carry the plain title for the hover decode', () => {
  const html = readFileSync(join(out, 'blog', 'index.html'), 'utf8');
  assert.match(html, /<span class="cipher-cover" aria-hidden="true"><span data-plain="Why exact decimal math matters &lt;really&gt;">/);
});

test('cover images get their real width and height, on the page and for link previews', () => {
  const html = readFileSync(join(out, 'blog', 'older-post', 'index.html'), 'utf8');
  assert.match(html, /<img src="\/blog\/older-post\/cover\.jpg"[^>]* width="1600" height="900"/);
  assert.match(html, /<meta property="og:image:width" content="1600">/);
  assert.match(html, /<meta property="og:image:height" content="900">/);
  const index = readFileSync(join(out, 'blog', 'index.html'), 'utf8');
  assert.match(index, /cover\.jpg"[^>]* width="1600" height="900"/);
});

test('every page header has a mobile menu button wired to the main nav', () => {
  const html = readFileSync(join(out, 'blog', 'older-post', 'index.html'), 'utf8');
  assert.match(html, /<button class="menu-toggle" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Open menu">/);
  assert.match(html, /<nav id="site-nav" aria-label="Main">/);
  assert.match(html, /class="menu-cta[^"]*" href="\/#contact"/);
});

test('nav links to the services hub and marks the current section', () => {
  const html = readFileSync(join(out, 'blog', 'older-post', 'index.html'), 'utf8');
  assert.match(html, /<a href="\/services\/">Services<\/a>/);
  assert.match(html, /<a href="\/blog\/" aria-current="page">Blog<\/a>/);
  assert.match(html, /<span class="footer-links"><a href="\/services\/">Services<\/a> · <a href="\/blog\/">Blog<\/a>/);
});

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
