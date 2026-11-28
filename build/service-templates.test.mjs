import { test } from 'node:test';
import assert from 'node:assert/strict';
import { servicePage, servicesIndexPage, INTERNATIONAL, inSentence } from './service-templates.mjs';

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

test('inSentence lowercases only a leading ordinary word and keeps acronyms', () => {
  assert.equal(inSentence('Mobile app development'), 'mobile app development');
  assert.equal(inSentence('Idea validation and MVP'), 'idea validation and MVP');
  assert.equal(inSentence('AI voice and chat agents'), 'AI voice and chat agents');
  assert.equal(inSentence('SEO and digital marketing'), 'SEO and digital marketing');
});
