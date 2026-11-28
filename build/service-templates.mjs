// HTML for the /services/ hub and each service page. Like posts, everything
// crawlers need (text, prices, FAQ, JSON-LD) is in the static HTML.
import { SITE, esc, jsonLd, head, header, footer, card, tocNav, faqSection } from './templates.mjs';

const EMAIL = 'thecodecipher@gmail.com';
const CAL = 'https://cal.com/thecodecipher/15min';
export const INTERNATIONAL = 'Outside India? We work with clients in the US, UK and Europe too. Ask for USD pricing.';

// A service name as it reads mid-sentence: "Mobile app development" -> "mobile app
// development", while acronyms such as AI, SEO and MVP keep their capitals.
export function inSentence(name) {
  return /^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name;
}

function mailto(service) {
  const body = `Hi,\n\nI'd like to talk about ${inSentence(service.name)}.\n\nWhat we need:\n\nTimeline:\n\nRough budget:\n\nCompany / website:\n\nThanks,\n`;
  return `mailto:${EMAIL}?subject=${encodeURIComponent(service.enquireSubject)}&body=${encodeURIComponent(body)}`;
}

function ctas(service, where) {
  return `<p class="service-ctas">
          <a class="button" data-umami-event="Enquire: ${esc(service.name)}" href="${esc(mailto(service))}">Enquire about ${esc(inSentence(service.name))} <span aria-hidden="true">→</span></a>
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
          <p class="contact-line" id="cta-title">Ready to talk about ${esc(inSentence(service.name))}?</p>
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
