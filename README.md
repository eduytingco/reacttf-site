# REACT website

Static front end for [reacttf.org](https://reacttf.org) — plain HTML + CSS, with TypeScript compiled to JavaScript. Content is served from a PHP API at `api.reacttf.org`.

```
index.html            home page (redirects to index-real.html)
index-real.html       actual home page with carousel and tiles
page.html             secondary page template (page.html?page=<slug>)
search.html           search results page
media.html            media gallery page
messages.properties   all user-facing text  ← edit copy here
static/partials/      shared header.html and footer.html
static/data/          local data files (pages.json, media.json)
scss/                 SCSS source  ← edit styles here
css/styles.css        compiled CSS ← generated, don't edit by hand
src/main.ts           TypeScript source  ← edit this
js/main.js            compiled output    ← generated, don't edit by hand
static/images/        badge exports (header WebP/PNG, favicons) and
                      react-badge-master.svg, the full-size original
server.js             local Express dev server
```

## Build

Requires Node.js 18+.

```bash
npm install          # once
npm run build        # sync data, compile scss/ → css/ and src/ → js/
npm run watch        # recompile both on every save
npm run build:css    # styles only (also watch:css)
npm run build:js     # scripts only (also watch:js)
npm run typecheck    # check types without writing files
npm run serve        # local server at http://localhost:3000
npm start            # build, then serve
```

## Deployment

Pushing to `main` automatically deploys the site to GoDaddy. The compiled `css/styles.css` and `js/main.js` are committed so no build step is needed on the server.

**Serve over HTTP.** The shared header/footer, `messages.properties` and
`pages.json` are loaded with `fetch`, which browsers block for pages opened
straight from disk. Use `npm run serve` locally.

## Data management

Page and media content can be edited as CSV and synced back to JSON:

```bash
npm run json2csv         # pages.json → pages.csv
npm run csv2json         # pages.csv → pages.json
npm run sync-pages       # round-trip both directions
npm run media-csv2json   # media CSV → media.json
npm run sync-media       # sync media data
npm run backup           # pull live data from the API
```

## Search

The search bar in the header provides autocomplete suggestions as users type (2+ characters), matching against page titles and content. Results link directly to the matching page.

The full search results page (`search.html?q=<query>`) highlights matched terms in result snippets. When no results are found, a link to Google is offered.

## Styles

`scss/styles.scss` pulls in the partials in cascade order:

```
scss/
├── styles.scss            entry point
├── abstracts/             no CSS output
│   ├── _variables.scss    breakpoints, palette, radii, z-index, sizes
│   └── _mixins.scss       up(), down(), glass, bleed, focus-ring, …
├── base/                  _root (CSS custom properties), _base
├── layout/                _grid, _header, _footer
└── components/            _carousel, _icon-tiles, _detail, _media
```

Breakpoints are named: `@include up(md)`, `@include down(nav)`. Colors are
Sass variables that also feed the CSS custom properties in `base/_root.scss`,
so components use `var(--accent)` and can still be re-themed in the browser.

## Pages

`index-real.html` and `page.html` both contain `<div data-include="header">` and
`<div data-include="footer">`, which are replaced by the files in
`static/partials/`. Edit the header or footer once there.

`page.html?page=<slug>` builds its body from `static/data/pages.json` (locally) or from `api.reacttf.org/pages.php` (in production):

```json
"pig-butchering": {
  "category": "crimes",
  "titleKey": "crimes.pigButchering",
  "intro": "…",
  "sections": [
    { "heading": "…", "paragraphs": ["…"], "list": ["optional", "bullets"] }
  ]
}
```

`titleKey` points to `messages.properties`, so the home-page tile and the
page always share a name. The page builds a breadcrumb and a "More in
<category>" list automatically. Unknown slugs show a "Page not found" state.
To add a page, add an entry to `pages.json` and link to
`page.html?page=<slug>`.

## Text and translations

All copy lives in `messages.properties`. Elements in `index.html` point to
it with `data-i18n="key"` (text) and `data-i18n-attr="aria-label:key"`
(attributes); script strings use `t("key")`. The text written in the HTML is
only a fallback.

The file is loaded with `fetch`, so it applies when the site is served over
HTTP (any host, or `npm run serve` locally). Opened straight from
disk, browsers block the request and the HTML fallback text shows instead.

To add a language, create `messages_<lang>.properties` (for example
`messages_es.properties`) containing only the translated keys, and add the
code to `SUPPORTED_LOCALES` in `src/main.ts`.
