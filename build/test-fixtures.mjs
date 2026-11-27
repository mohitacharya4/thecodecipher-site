// Shared test fixtures. Not a *.test.mjs file, so importing it registers no tests.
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
