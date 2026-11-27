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
