# Service pages: design

Date: 2026-11-27 · Status: approved in chat, pending spec review

## Goal

Give each of the five services its own indexable page so the site can rank for service searches. Today the site has only 4 indexable URLs and Google sends about 1 visit a month. Pages target **Indian businesses** with narrow, specific searches, and stay welcoming to international readers.

## Pages and URLs

| URL | Primary search intent |
|---|---|
| `/services/` | Hub: all services with starting prices |
| `/services/mobile-app-development/` | mobile app development company / cost in India |
| `/services/ai-voice-and-chat-agents/` | AI voice agent, AI receptionist, WhatsApp chatbot for business |
| `/services/web-application-development/` | web application / SaaS MVP development cost in India |
| `/services/seo-and-digital-marketing/` | SEO services / digital marketing for small business in India |
| `/services/technical-consulting/` | software / architecture consulting, legacy modernisation |

## Prices (starting points, editable in the CMS)

No GST wording until the business is GST-registered. Every page ends with: "International clients: USD pricing on request."

- **Mobile apps:** Simple app (4–8 screens) from ₹75,000 · App with login, payments and admin panel ₹2–5 lakh · Marketplace or complex app: quote · Maintenance about 15% of build cost per year
- **AI agents:** Chat or WhatsApp agent: setup from ₹25,000 + from ₹2,999/month · Voice agent: setup from ₹40,000 + from ₹4,999/month, plus call minutes at cost (about ₹3–5/min)
- **Web applications:** MVP from ₹3 lakh (typically ₹3–10 lakh) · Larger platforms: quote
- **SEO and digital marketing:** SEO audit ₹10,000 one-off · SEO retainer from ₹15,000/month · Ad management from ₹12,000/month, ad spend paid separately
- **Consulting:** First 15-minute call free · ₹2,500/hour · Architecture review or legacy audit from ₹25,000

## Content source

Each service is `content/services/<slug>/index.md`. The folder name is the URL slug.

Front matter:

| Field | Required | Notes |
|---|---|---|
| `title` | yes | `<title>` and og:title, ≤ 60 chars ideally |
| `h1` | yes | On-page heading with the search term |
| `description` | yes | Meta description |
| `summary` | yes | "Short answer" box, including the starting price |
| `name` | yes | Short service name, e.g. "Mobile app development" (cards, breadcrumbs, Service JSON-LD) |
| `order` | yes | Integer; order on the hub and homepage |
| `price_from` | yes | Lowest price as a number in INR, e.g. `75000` (used in JSON-LD and the hub) |
| `price_label` | yes | Display text, e.g. "from ₹75,000" |
| `pricing` | yes, ≥ 1 row | List of `{ item, price, note? }` |
| `faq` | yes, ≥ 2 items | `{ question, answer }`; one answer must cover cost |
| `updated` | yes | ISO date; sitemap lastmod |
| `related_tags` | no | Blog tags whose posts show as "Related reading" |
| `enquire_subject` | no | Email subject for the Enquire link (defaults to "Enquiry: <name>") |
| `draft` | no | Skips the page |

The Markdown body holds the prose sections: who it's for, what you get, how we work, and proof. The body uses H2 headings, like posts.

A missing required field, a bad slug, or an FAQ with fewer than 2 entries fails the build with a clear message (same style as `loadPosts`).

## Page layout (`servicePage` template)

1. Shared head, header and footer from `templates.mjs`. Canonical URL, og tags, and the default site OG image.
2. Breadcrumb: Home › Services › {name}
3. `h1`, then the "Short answer" box (`summary`)
4. Calls to action: "Enquire" mailto (Umami event `Enquire: {name}`) and "Book a 15-min call" (the existing Cal.com link)
5. Markdown body
6. Pricing table from `pricing`, followed by the USD line
7. FAQ (visible, same markup as posts)
8. Related reading: posts whose tags overlap `related_tags`, up to 3
9. Repeated calls to action

Styling reuses `blog.css` patterns (the article column, short-answer box, FAQ). New CSS covers only the pricing table and the CTA row. The layout must have no horizontal scroll at 320px wide.

## Hub page (`/services/`)

H1 "Software, AI and marketing services for Indian businesses", plus an intro paragraph. It shows one card per service (name, one-line description, `price_label`, link) sorted by `order`, then the contact calls to action.

## Structured data

- Service page: `Service` (`name`, `description`, `url`, `provider` = `#org`, `areaServed` = India, `serviceType` = name, `offers` = `Offer` with `priceCurrency: INR` and `priceSpecification.minPrice` = `price_from`), plus `FAQPage` and `BreadcrumbList`.
- Hub page: `ItemList` of the services, plus `BreadcrumbList`.
- Homepage Organization `hasOfferCatalog` entries gain a `url` pointing to each service page.

## Build changes (`build/build.mjs`)

- `loadServices(root)` validates and parses the services, sorted by `order`.
- Writes `_site/services/<slug>/index.html` and `_site/services/index.html`.
- Sitemap: adds the hub (lastmod = newest service `updated`) and each service page.
- llms.txt: adds a "Services" section listing each page with its `summary`.
- `content/` stays unpublished. Only the rendered HTML is output.

## Links into the pages

- Homepage service cards: add a "Details and pricing →" link to each service page, next to the existing Enquire link.
- Header nav "Services" → `/services/` on every page (homepage and blog templates).
- The homepage's in-page "See our services" buttons keep `#services`.
- The existing blog posts get one contextual link each to the matching service. "AI agents for business" links to the AI agents page. "Reduce photo to 50 KB" links to the mobile app page via the Optipixa mention.

## CMS (`admin/config.yml`)

New `services` collection mirroring the fields above. It uses list widgets for `pricing` and `faq`, `create: true`, and `preview_path: /services/{{slug}}/`. Hints explain each field. Prices are edited here.

## Copy

About 800–1,200 words per service page, written in the site's plain voice. Proof comes from our own work: Tabulo, Optipixa and the Free Invoice Generator for mobile and web, and this site's chat assistant for AI agents. No invented clients, numbers or testimonials. The user reviews all copy before it is pushed.

## README

Update README.md in the same commit: `content/services/`, the Services CMS collection, how to change prices, and the new pages in the project structure.

## Testing (`build/build.test.mjs`)

- Service fixture renders to `/services/<slug>/` with h1, pricing table, FAQ and CTA links.
- JSON-LD contains `Service` with an INR offer and minPrice, plus `FAQPage` and `BreadcrumbList`.
- The hub lists services in `order` with `ItemList`.
- The sitemap and llms.txt include the hub and service URLs.
- Missing `price_from`, missing `pricing`, or fewer than 2 FAQ items fails the build.
- Draft services are skipped.
- Manual check: pages at 320px wide and at large text zoom, and the Rich Results Test on one deployed page.

## Out of scope / follow-ups

- Chat assistant knowledge (`thecodecipher-chat/src/knowledge.js`) gets the services and prices. That is a separate repo and is deployed only after approval.
- A dedicated page for international clients, if US traffic holds.
- Industry landing pages (e.g. "AI receptionist for clinics") once the base pages are indexed.
