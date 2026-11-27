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
