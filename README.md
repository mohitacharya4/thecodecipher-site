# The Code Cipher website

Source for [thecodecipher.com](https://thecodecipher.com): the studio landing page (products, services, contact), the blog, and the "Ask us" chat assistant front end.

## Tech stack

- Hand-written HTML, CSS and vanilla JavaScript (no framework)
- Node.js build script (`build/build.mjs`) that renders Markdown blog posts to static HTML with [marked](https://marked.js.org/) and [gray-matter](https://github.com/jonschlinkert/gray-matter)
- [Sveltia CMS](https://github.com/sveltia/sveltia-cms) at `/admin/` for writing posts (saves Markdown to this repo through GitHub)
- GitHub Actions + GitHub Pages for build and hosting
- [Umami](https://umami.is) for analytics, [Cal.com](https://cal.com) for call booking

## Setup

Requires Node.js 24 (the version CI uses).

```sh
npm ci
```

## Run, test and build

```sh
npm test          # build tests (node --test)
npm run build     # build the site into _site/
npm run preview   # build, then serve _site/ locally
```

The build:

- copies only the files in the `PUBLIC` allowlist in `build/build.mjs` (everything else in the repo stays unpublished)
- renders each post in `content/posts/<slug>/index.md` to `blog/<slug>/index.html` with BlogPosting, BreadcrumbList and FAQPage JSON-LD
- renders each service in `content/services/<slug>/index.md` to `services/<slug>/index.html` with Service (INR price), FAQPage and BreadcrumbList JSON-LD, plus the `/services/` hub
- generates `/blog/`, the homepage "Writing" section (between `<!-- blog:start -->` and `<!-- blog:end -->` in `index.html`), `sitemap.xml`, `feed.xml`, `llms.txt` and `robots.txt`
- adds version hashes to CSS and JS links so new releases show without a hard refresh

The homepage `lastmod` in the sitemap comes from the last git commit to `index.html`. `SITE.updated` in `build/templates.mjs` is only a fallback for builds without git history.

## Release

Pushing to `main` runs `.github/workflows/deploy.yml`, which installs dependencies, runs the tests, builds and deploys `_site/` to GitHub Pages. In the repo settings, the Pages source must be set to "GitHub Actions". Posts published from `/admin/` are commits to `main`, so they deploy the same way.

## Writing blog posts

Open [thecodecipher.com/admin/](https://thecodecipher.com/admin/) and sign in with GitHub. Each post lives in `content/posts/<slug>/index.md` with its images beside it. Front matter: `title`, `description`, `summary` (shown as the "Short answer"), `date`, `updated`, `tags`, `cover` + `cover_alt`, `faq` and `draft`. A cover image without alt text fails the build.

## Service pages and prices

Each service lives in `content/services/<slug>/index.md`, and the folder name is its URL (`/services/<slug>/`). Edit services and their prices at /admin/ → **Services**. These fields are required: `name`, `title`, `h1`, `description`, `summary` (the "Short answer"), `order`, `price_from` (lowest price in ₹, number only, used by Google), `price_label`, `pricing` (at least one row of `item`, `price`, optional `note`), `faq` (at least 2 questions, including one about cost) and `updated`. The optional fields are `related_tags` (blog tags shown as related reading), `enquire_subject` and `draft`. If a required field is missing, the build fails with the file and field name.

Prices exclude GST wording because the business isn't GST-registered yet. Add a line to the pricing section in `build/service-templates.mjs` once it is.

## Project structure

```
index.html            Landing page (products, services, contact, JSON-LD)
404.html              Not-found page (noindex)
style.css, blog.css   Styles
decode.js             Cipher "decode" headline animation
chat.js               "Ask us" chat assistant front end
blog.js               Blog page motion
assets/               Logo, icons, OG image, product screenshots
content/posts/        Blog posts (Markdown + images)
content/services/     Service pages with prices and FAQs (Markdown)
admin/                Sveltia CMS (config.yml) — noindex, disallowed in robots.txt
build/                Build script and tests:
  build.mjs             entry point: copies files, writes pages, sitemap, feed, llms.txt
  markdown.mjs          Markdown, FAQ and date helpers
  templates.mjs         shared page parts, blog pages
  services.mjs          loads and validates content/services
  service-templates.mjs service pages and the /services/ hub
docs/                 Design specs and implementation plans (not published)
.github/workflows/    Build and deploy to GitHub Pages
CNAME                 Custom domain for GitHub Pages
```

## Services and secrets kept outside this repo

No secrets are stored in this repo.

- **Chat assistant backend:** a Cloudflare Worker (`thecodecipher-chat`) in a separate private repo. Its endpoint is set in `<meta name="chat-endpoint">` in `index.html`. The Anthropic API key is stored only as the Worker secret `ANTHROPIC_API_KEY` in Cloudflare.
- **CMS login:** a Cloudflare Worker (`thecodecipher-cms-auth`, from [sveltia-cms-auth](https://github.com/sveltia/sveltia-cms-auth)), set as `base_url` in `admin/config.yml`. Its GitHub OAuth app credentials are stored only as the Worker secrets `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`.
- **DNS:** managed at Hostinger. Product subdomains (Tabulo, Optipixa, Invoice Generator) are hosted from their own repos.
- **Search Console:** a Domain property for thecodecipher.com that covers all subdomains.
