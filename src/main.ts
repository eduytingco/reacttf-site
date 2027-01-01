/* ==========================================================================
   REACT site scripts (TypeScript source)
   Edit this file, then run `npm run build` to regenerate js/main.js.

   - Messages (loads messages.properties into [data-i18n] elements)
   - Shared partials (header and footer from static/partials/)
   - Secondary page (builds page.html from static/data/pages.json)
   - Mobile menu
   - Carousel (controls, dots, keyboard, swipe sync, intro autoplay)
   - Dev: column overlay toggle
   ========================================================================== */

/* Helpers
   -------------------------------------------------------------------------- */

/** Typed querySelector scoped to a root. Returns null when the element is missing. */
function $<T extends Element>(selector: string, root: ParentNode = document): T | null {
  return root.querySelector<T>(selector);
}

/** Typed querySelectorAll that returns a real array. */
function $$<T extends Element>(selector: string, root: ParentNode = document): T[] {
  return Array.from(root.querySelectorAll<T>(selector));
}

/** Returns true when the visitor has enabled the "reduce motion" OS/browser preference. */
const prefersReducedMotion = (): boolean =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Messages (messages.properties)
   -------------------------------------------------------------------------- */

type Messages = Record<string, string>;

const MESSAGES_BASE = 'messages';

/**
 * Locales that have a messages_<locale>.properties file. Only these are
 * requested, so visitors on other languages don't trigger 404s.
 * Example: ['es', 'vi', 'zh_TW']
 */
const SUPPORTED_LOCALES: readonly string[] = [];

const MESSAGES_TIMEOUT_MS = 3000;

/**
 * Fallbacks for strings that only exist in script (not in index.html).
 * Used when messages.properties can't be loaded, e.g. opening the page
 * straight from disk. Keep these in sync with messages.properties.
 */
const SCRIPT_FALLBACKS: Messages = {
  'nav.menu.open': 'Open menu',
  'nav.menu.close': 'Close menu',
  'carousel.slide.label': '{0} of {1}',
  'carousel.dot.label': 'Go to slide {0}',
  'carousel.counter': '{0} / {1}',
  'detail.titleFormat': '{0} | REACT',
  'detail.back': 'Back to home',
  'detail.error.title': 'Content unavailable',
  'detail.error.body': 'This page needs to be served from a web server to load its content. Run npm run serve and open http://localhost:8000.',
};

let messages: Messages = {};

/** Decodes the escape sequences allowed in a .properties value or key. */
function unescapeProperty(raw: string): string {
  return raw.replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_, seq: string) => {
    if (seq.length === 5) return String.fromCharCode(parseInt(seq.slice(1), 16));
    switch (seq) {
      case 't': return '\t';
      case 'n': return '\n';
      case 'r': return '\r';
      case 'f': return '\f';
      default: return seq;
    }
  });
}

/** Parses Java .properties text: comments, continuations, =/:/space separators, escapes. */
function parseProperties(text: string): Messages {
  const result: Messages = {};
  const lines = text.split(/\r\n|\r|\n/);

  for (let i = 0; i < lines.length; i++) {
    let line = (lines[i] ?? '').replace(/^\s+/, '');
    if (line === '' || line.startsWith('#') || line.startsWith('!')) continue;

    // Join continuation lines (an odd number of trailing backslashes)
    while (/(^|[^\\])(\\\\)*\\$/.test(line) && i + 1 < lines.length) {
      i += 1;
      line = line.slice(0, -1) + (lines[i] ?? '').replace(/^\s+/, '');
    }

    // Key ends at the first unescaped '=', ':' or whitespace
    let k = 0;
    while (k < line.length) {
      const ch = line.charAt(k);
      if (ch === '\\') { k += 2; continue; }
      if (ch === '=' || ch === ':' || /\s/.test(ch)) break;
      k += 1;
    }

    const key = unescapeProperty(line.slice(0, k));
    const rest = line.slice(k).replace(/^\s*[=:]?\s*/, '');
    result[key] = unescapeProperty(rest);
  }
  return result;
}

/** Fetches and parses a .properties file. Returns null on any network/parse failure. */
async function fetchProperties(url: string, signal: AbortSignal): Promise<Messages | null> {
  try {
    const res = await fetch(url, { signal, cache: 'no-cache' });
    if (!res.ok) return null;
    return parseProperties(await res.text());
  } catch {
    return null; // offline, blocked (file://) or timed out
  }
}

/** Best supported locale for this visitor, e.g. 'es' or 'zh_TW', or null. */
function pickLocale(): string | null {
  if (SUPPORTED_LOCALES.length === 0) return null;
  for (const lang of navigator.languages) {
    const [language = '', region] = lang.split('-');
    const candidates = region ? [`${language}_${region.toUpperCase()}`, language] : [language];
    const match = candidates.find((c) => SUPPORTED_LOCALES.includes(c));
    if (match) return match;
  }
  return null;
}

/** Loads messages.properties, then overlays messages_<locale>.properties if supported. */
async function loadMessages(): Promise<void> {
  // Browsers block fetch() on pages opened from disk; keep the HTML fallback text
  if (location.protocol === 'file:') {
    console.info('[messages] Opened from disk; serve over HTTP to load messages.properties.');
    return;
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), MESSAGES_TIMEOUT_MS);

  const base = await fetchProperties(`${MESSAGES_BASE}.properties`, controller.signal);
  if (!base) {
    console.info('[messages] messages.properties not loaded; using built-in text.');
    window.clearTimeout(timeout);
    return;
  }

  const locale = pickLocale();
  const localized = locale
    ? await fetchProperties(`${MESSAGES_BASE}_${locale}.properties`, controller.signal)
    : null;

  window.clearTimeout(timeout);
  messages = { ...base, ...(localized ?? {}) };
  if (locale && localized) document.documentElement.lang = locale.replace('_', '-');
}

/** Replaces {0}, {1}, ... with args. */
function format(template: string, args: ReadonlyArray<string | number>): string {
  return template.replace(/\{(\d+)\}/g, (match, n: string) => {
    const value = args[Number(n)];
    return value === undefined ? match : String(value);
  });
}

/** Looks up a message by key. Falls back to `fallback`, then to the key itself. */
function t(key: string, args: ReadonlyArray<string | number> = [], fallback?: string): string {
  const template = messages[key] ?? fallback ?? SCRIPT_FALLBACKS[key] ?? key;
  return format(template, args);
}

/** Resolves data-i18n-args, expanding tokens like $year. */
function parseArgs(el: Element): string[] {
  const raw = el.getAttribute('data-i18n-args');
  if (!raw) return [];
  return raw.split(',').map((a) => {
    const arg = a.trim();
    return arg === '$year' ? String(new Date().getFullYear()) : arg;
  });
}

/** Applies messages to every [data-i18n] and [data-i18n-attr] element under root. */
function applyMessages(root: ParentNode = document): void {
  for (const el of $$<HTMLElement>('[data-i18n]', root)) {
    const key = el.dataset['i18n'];
    if (!key) continue;
    if (messages[key] === undefined) continue; // keep the HTML fallback
    el.textContent = t(key, parseArgs(el));
  }

  for (const el of $$<HTMLElement>('[data-i18n-attr]', root)) {
    const pairs = (el.dataset['i18nAttr'] ?? '').split(',');
    for (const pair of pairs) {
      const [attr, key] = pair.split(':').map((s) => s.trim());
      if (!attr || !key || messages[key] === undefined) continue;
      el.setAttribute(attr, t(key, parseArgs(el)));
    }
  }
}

/* Shared partials (header, footer)
   -------------------------------------------------------------------------- */

const PARTIALS_PATH = 'static/partials';

/**
 * Replaces each <div data-include="name"> with static/partials/name.html.
 * Requires HTTP; on file:// the placeholder is left empty.
 */
async function loadPartials(root: ParentNode = document): Promise<void> {
  const slots = $$<HTMLElement>('[data-include]', root);
  if (slots.length === 0) return;

  if (location.protocol === 'file:') {
    console.info('[partials] Opened from disk; serve over HTTP to load the header and footer.');
    return;
  }

  await Promise.all(slots.map(async (slot) => {
    const name = slot.dataset['include'];
    if (!name) return;
    try {
      const res = await fetch(`${PARTIALS_PATH}/${name}.html`);
      if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
      const template = document.createElement('template');
      template.innerHTML = await res.text();
      slot.replaceWith(template.content);
    } catch (err: unknown) {
      console.error(`[partials] Could not load "${name}":`, err);
    }
  }));
}

/* Element builder
   -------------------------------------------------------------------------- */

/** Options accepted by the {@link el} helper. */
interface ElOptions {
  className?: string;
  text?: string;
  attrs?: Record<string, string>;
}

/** Creates an element with text set via textContent (never innerHTML). */
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  options: ElOptions = {},
  children: ReadonlyArray<Node> = [],
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (options.className) node.className = options.className;
  if (options.text !== undefined) node.textContent = options.text;
  for (const [name, value] of Object.entries(options.attrs ?? {})) node.setAttribute(name, value);
  node.append(...children);
  return node;
}

/* Secondary page (page.html?page=<slug>)
   -------------------------------------------------------------------------- */

const IS_LOCAL = location.hostname === 'localhost' || location.hostname === '127.0.0.1';
const PAGES_URL = IS_LOCAL ? 'static/data/pages.json' : 'https://api.reacttf.org/pages.php?format=json';

type Category = 'crimes' | 'resources' | 'about' | 'contacts';

/** A hyperlink inside a page section list item. */
interface PageLink {
  text: string;
  url: string;
}

/** One collapsible section within a secondary page. */
interface PageSection {
  heading: string;
  url?: string;
  paragraphs: string[];
  list?: (string | PageLink)[];
  alert?: boolean;
}

/** Full data for a single secondary page loaded from pages.json. */
interface PageData {
  category: Category;
  /** Key in messages.properties, so tiles and pages share one name. */
  titleKey: string;
  intro: string;
  sections: PageSection[];
}

/** Shape of the top-level pages.json file. */
interface PagesFile {
  pages: Record<string, PageData>;
}

/** Section anchor on the home page and its title key, per category. */
const CATEGORY_INFO: Record<Category, { anchor: string; titleKey: string }> = {
  crimes: { anchor: 'index-real.html#crimes-title', titleKey: 'crimes.title' },
  resources: { anchor: 'index-real.html#resources-title', titleKey: 'resources.title' },
  about: { anchor: 'page.html?page=about', titleKey: 'nav.about' },
  contacts: { anchor: 'page.html?page=contacts', titleKey: 'nav.contacts' },
};

/** Type-guard that validates the parsed JSON has the expected `{ pages }` shape. */
function isPagesFile(value: unknown): value is PagesFile {
  return typeof value === 'object' && value !== null
    && typeof (value as { pages?: unknown }).pages === 'object';
}

/** Fetches pages.json from the API (production) or local static file (dev). */
async function fetchPages(): Promise<PagesFile> {
  if (location.protocol === 'file:') throw new Error('Opened from disk');
  const res = await fetch(PAGES_URL);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  const data: unknown = await res.json();
  if (!isPagesFile(data)) throw new Error('pages.json has an unexpected shape');
  return data;
}

/** Builds the breadcrumb trail (Home > Category > Page) for a secondary page. */
function renderBreadcrumb(page: PageData): HTMLElement {
  const category = CATEGORY_INFO[page.category];
  const crumb = (href: string | null, text: string): HTMLLIElement =>
    el('li', {}, [
      href
        ? el('a', { text, attrs: { href } })
        : el('span', { text, attrs: { 'aria-current': 'page' } }),
    ]);

  const crumbs = [crumb('index-real.html', t('detail.breadcrumb.home'))];
  if (t(category.titleKey) !== t(page.titleKey)) {
    crumbs.push(crumb(category.anchor, t(category.titleKey)));
  }
  crumbs.push(crumb(null, t(page.titleKey)));

  return el('nav', { className: 'breadcrumb', attrs: { 'aria-label': t('detail.breadcrumb.label') } }, [
    el('ol', {}, crumbs),
  ]);
}

/** Renders the coloured hero banner with the page title. */
function renderPageHero(page: PageData): HTMLElement {
  const wrapper = el('section', { className: 'page-hero bleed', attrs: { 'data-category': page.category } });
  const inner = el('div', { className: 'page-hero-inner' }, [
    el('h1', { className: 'page-hero-title', text: t(page.titleKey) }),
  ]);
  wrapper.appendChild(inner);
  return wrapper;
}

/** Converts arbitrary text to a URL-safe, lowercase, hyphen-separated slug. */
function slugify(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

/** Parses Markdown-style `[text](url)` links in a string into text and anchor nodes. */
function parseInlineLinks(text: string): Node[] {
  const nodes: Node[] = [];
  const re = /\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  while ((match = re.exec(text)) !== null) {
    if (match.index > last) nodes.push(document.createTextNode(text.slice(last, match.index)));
    nodes.push(el('a', { text: match[1], attrs: { href: match[2], target: '_blank', rel: 'noopener noreferrer' } }));
    last = re.lastIndex;
  }
  if (last < text.length) nodes.push(document.createTextNode(text.slice(last)));
  return nodes;
}

/** Renders the main article body with all sections, paragraphs, and lists. */
function renderArticle(page: PageData): HTMLElement {
  const sections = page.sections.map((section) =>
    el('section', { className: `detail-section${section.alert ? ' detail-alert' : ''}` }, [
      el(section.list?.length ? 'h3' : !section.paragraphs?.length ? 'h2' : 'h3', { attrs: { id: slugify(section.heading) } }, section.url
        ? [el('a', { text: section.heading, attrs: { href: section.url, target: '_blank', rel: 'noopener noreferrer' } })]
        : [document.createTextNode(section.heading)]),
      ...section.paragraphs.map((p) => el('p', {}, parseInlineLinks(p))),
      ...(section.list?.length
        ? [el('ul', {}, section.list.map((item) => {
            if (typeof item === 'string') return el('li', {}, parseInlineLinks(item));
            return el('li', {}, [el('a', { text: item.text, attrs: { href: item.url, target: '_blank', rel: 'noopener noreferrer' } })]);
          }))]
        : []),
    ]),
  );

  return el('article', { className: 'detail-article col-12 lg-8' }, [
    ...sections,
  ]);
}

/** Renders the sidebar with related pages in the same category, or quick-links for contacts. */
function renderRelated(slug: string, page: PageData, all: Record<string, PageData>): HTMLElement {
  const useQuickLinks = slug === 'contacts';

  if (useQuickLinks) {
    const links = page.sections
      .filter((s) => s.heading)
      .map((s) =>
        el('li', {}, [el('a', { text: s.heading, attrs: { href: `#${slugify(s.heading)}` } })]),
      );
    const reportLink = el('li', {}, [el('a', {
      className: 'report-crime-link',
      text: t('resources.reportCrime'),
      attrs: { href: '#' },
    })]);

    return el('aside', { className: 'detail-related col-12 lg-4', attrs: { 'aria-labelledby': 'related-title' } }, [
      el('h2', { text: 'Quick Links', attrs: { id: 'related-title' } }),
      el('ul', {}, [reportLink, ...links]),
    ]);
  }

  const SLUG_REDIRECTS: Record<string, string> = {
    'report-a-crime': '#',
    'pig-butchering-awareness': 'page.html?page=resources#pig-butchering-awareness-education',
    'victim-assistance': 'page.html?page=resources#victim-assistance-and-support-groups',
    'credit-bureaus': 'page.html?page=resources#credit-bureaus',
  };

  const categoryTitle = t(CATEGORY_INFO[page.category].titleKey);
  const links = Object.entries(all)
    .filter(([s, p]) => p.category === page.category && s !== slug)
    .map(([s, p]) =>
      el('li', {}, [el('a', {
        className: s === 'report-a-crime' ? 'report-crime-link' : '',
        text: t(p.titleKey),
        attrs: { href: SLUG_REDIRECTS[s] ?? `page.html?page=${encodeURIComponent(s)}` },
      })]),
    );

  const downloads: HTMLElement[] = [];
  if (slug === 'resources') {
    downloads.push(
      el('h3', { text: 'Downloads' }),
      el('ul', {}, [
        el('li', {}, [el('a', { text: 'IRS Tax Memo', attrs: { href: 'static/data/IRS-Tax-Memo-1.pdf', target: '_blank', rel: 'noopener noreferrer' } })]),
        el('li', {}, [el('a', { text: 'IC3 Impersonation', attrs: { href: 'static/data/IC3-Impersonation.pdf', target: '_blank', rel: 'noopener noreferrer' } })]),
      ]),
    );
  }

  return el('aside', { className: 'detail-related col-12 lg-4', attrs: { 'aria-labelledby': 'related-title' } }, [
    el('h2', { text: t('detail.related.title', [categoryTitle]), attrs: { id: 'related-title' } }),
    el('ul', {}, links),
    ...downloads,
  ]);
}

/** Renders a simple title + body + back-link message (used for errors and not-found). */
function renderMessage(titleKey: string, bodyKey: string): HTMLElement[] {
  return [
    el('div', { className: 'detail-message col-12 lg-8' }, [
      el('h1', { text: t(titleKey) }),
      el('p', { text: t(bodyKey) }),
      el('a', { className: 'detail-back', text: t('detail.back'), attrs: { href: 'index.html' } }),
    ]),
  ];
}

/** Fills [data-page-content] from pages.json, using ?page=<slug>. */
async function renderPage(): Promise<void> {
  const container = $<HTMLElement>('[data-page-content]');
  if (!container) return;

  const slug = new URLSearchParams(location.search).get('page') ?? '';
  let content: HTMLElement[];

  try {
    const { pages } = await fetchPages();
    const page = Object.prototype.hasOwnProperty.call(pages, slug) ? pages[slug] : undefined;

    if (page) {
      document.title = t('detail.titleFormat', [t(page.titleKey)]);
      content = [renderPageHero(page), renderBreadcrumb(page), renderArticle(page), renderRelated(slug, page, pages)];
    } else {
      document.title = t('detail.titleFormat', [t('detail.notFound.title')]);
      content = renderMessage('detail.notFound.title', 'detail.notFound.body');
    }
  } catch (err: unknown) {
    if (location.protocol === 'file:') console.info('[page] Opened from disk; serve over HTTP to load content.');
    else console.error('[page] Could not load content:', err);
    content = renderMessage('detail.error.title', 'detail.error.body');
  }

  container.replaceChildren(...content);
  container.setAttribute('aria-busy', 'false');

  if (location.hash) {
    const target = document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView({ behavior: 'smooth' });
  }
}

/* Search results (search.html?q=<query>)
   -------------------------------------------------------------------------- */

/** Concatenates all searchable text from a page (title, intro, sections) into one string. */
function collectPageText(page: PageData): string {
  const parts = [t(page.titleKey), page.intro];
  for (const section of page.sections) {
    parts.push(section.heading);
    parts.push(...section.paragraphs);
    if (section.list) parts.push(...section.list.map((item) => typeof item === 'string' ? item : item.text));
  }
  return parts.join(' ');
}

/** Extracts a text snippet around the first match of `query`, with `<mark>` highlights. */
function snippetAround(text: string, query: string, radius: number = 120): Node[] {
  const lower = text.toLowerCase();
  const qLower = query.toLowerCase();
  const pos = lower.indexOf(qLower);
  if (pos === -1) {
    return [document.createTextNode(text.slice(0, radius * 2) + '…')];
  }

  const start = Math.max(0, pos - radius);
  const end = Math.min(text.length, pos + query.length + radius);
  const snippet = text.slice(start, end);
  const nodes: Node[] = [];

  if (start > 0) nodes.push(document.createTextNode('…'));

  const snippetLower = snippet.toLowerCase();
  let last = 0;
  let idx = snippetLower.indexOf(qLower);
  while (idx !== -1) {
    if (idx > last) nodes.push(document.createTextNode(snippet.slice(last, idx)));
    const mark = document.createElement('mark');
    mark.textContent = snippet.slice(idx, idx + query.length);
    nodes.push(mark);
    last = idx + query.length;
    idx = snippetLower.indexOf(qLower, last);
  }
  if (last < snippet.length) nodes.push(document.createTextNode(snippet.slice(last)));

  if (end < text.length) nodes.push(document.createTextNode('…'));
  return nodes;
}

/** Computes the Levenshtein (edit) distance between two strings. */
function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    let prev = i - 1;
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const temp = dp[j];
      dp[j] = a[i - 1] === b[j - 1]
        ? prev
        : 1 + Math.min(prev, dp[j], dp[j - 1]);
      prev = temp;
    }
  }
  return dp[n];
}

/** Finds the closest page title or section heading to `query` using Levenshtein distance. Returns null if nothing is close enough. */
function findDidYouMean(query: string, pages: Record<string, PageData>): string | null {
  const q = query.toLowerCase();
  const candidates: string[] = [];
  for (const page of Object.values(pages)) {
    candidates.push(t(page.titleKey));
    for (const section of page.sections) {
      if (section.heading) candidates.push(section.heading);
    }
  }

  let best = '';
  let bestDist = Infinity;

  // Full-query match against candidate phrases
  for (const candidate of candidates) {
    const c = candidate.toLowerCase();
    if (c === q) continue;
    const dist = levenshtein(q, c);
    const threshold = Math.max(2, Math.floor(q.length * 0.4));
    if (dist < bestDist && dist > 0 && dist <= threshold) {
      best = candidate;
      bestDist = dist;
    }
  }

  // Word-level match: if one word in the query is close to a word in a candidate
  if (!best) {
    const qWords = q.split(/\s+/);
    for (const candidate of candidates) {
      const cWords = candidate.toLowerCase().split(/\s+/);
      for (const qw of qWords) {
        for (const cw of cWords) {
          if (qw === cw) continue;
          const dist = levenshtein(qw, cw);
          if (dist > 0 && dist <= 3 && dist < bestDist) {
            best = candidate;
            bestDist = dist;
          }
        }
      }
    }
  }

  return best || null;
}

/** Renders the search.html results page, reading the query from `?q=`. */
function renderSearchResults(): void {
  const container = $<HTMLElement>('[data-search-results]');
  if (!container) return;

  const query = new URLSearchParams(location.search).get('q')?.trim() ?? '';

  if (!query) {
    document.title = t('detail.titleFormat', [t('search.title')]);
    container.replaceChildren(
      el('section', { className: 'page-hero bleed', attrs: { 'data-category': 'about' } }, [
        el('div', { className: 'page-hero-inner' }, [
          el('h1', { className: 'page-hero-title', text: t('search.title') }),
        ]),
      ]),
      el('nav', { className: 'breadcrumb', attrs: { 'aria-label': t('detail.breadcrumb.label') } }, [
        el('ol', {}, [
          el('li', {}, [el('a', { text: t('detail.breadcrumb.home'), attrs: { href: 'index-real.html' } })]),
          el('li', {}, [el('span', { text: t('search.title'), attrs: { 'aria-current': 'page' } })]),
        ]),
      ]),
      el('div', { className: 'detail-message col-12 lg-8' }, [
        el('p', { text: t('search.prompt') }),
      ]),
    );
    container.setAttribute('aria-busy', 'false');
    return;
  }

  document.title = t('detail.titleFormat', [t('search.title')]);

  fetchPages().then(({ pages }) => {
    const lower = query.toLowerCase();
    const results: Array<{ slug: string; page: PageData; text: string }> = [];

    for (const [slug, page] of Object.entries(pages)) {
      const text = collectPageText(page);
      if (text.toLowerCase().includes(lower)) {
        results.push({ slug, page, text });
      }
    }

    const hero = el('section', { className: 'page-hero bleed', attrs: { 'data-category': 'about' } }, [
      el('div', { className: 'page-hero-inner' }, [
        el('h1', { className: 'page-hero-title', text: t('search.title') }),
      ]),
    ]);

    const breadcrumb = el('nav', { className: 'breadcrumb', attrs: { 'aria-label': t('detail.breadcrumb.label') } }, [
      el('ol', {}, [
        el('li', {}, [el('a', { text: t('detail.breadcrumb.home'), attrs: { href: 'index-real.html' } })]),
        el('li', {}, [el('span', { text: t('search.title'), attrs: { 'aria-current': 'page' } })]),
      ]),
    ]);

    if (results.length === 0) {
      const suggestion = findDidYouMean(query, pages);
      const messageChildren: HTMLElement[] = [
        el('h2', { text: t('search.noResults', [query]) }),
      ];
      if (suggestion) {
        const suggestionLink = el('a', {
          text: suggestion,
          className: 'did-you-mean-link',
          attrs: { href: `search.html?q=${encodeURIComponent(suggestion)}` },
        });
        const didYouMean = el('p', { className: 'did-you-mean' });
        didYouMean.append(document.createTextNode('Did you mean '), suggestionLink, document.createTextNode('?'));
        messageChildren.push(didYouMean);
      }
      messageChildren.push(
        el('p', { text: t('search.noResultsHint') }),
        el('p', {}, [
          document.createTextNode('Try searching on '),
          el('a', { text: 'Google', attrs: { href: 'https://www.google.com', target: '_blank', rel: 'noopener noreferrer' } }),
        ]),
        el('a', { className: 'detail-back', text: t('detail.back'), attrs: { href: 'index-real.html' } }),
      );
      container.replaceChildren(
        hero,
        breadcrumb,
        el('div', { className: 'detail-message col-12 lg-8' }, messageChildren),
      );
    } else {
      const list = el('div', { className: 'search-results col-12 lg-8' }, [
        el('p', { className: 'search-meta', text: t('search.resultsFor', [query]) + ' — ' + t('search.resultCount', [results.length]) }),
        ...results.map(({ slug, page, text }) =>
          el('article', { className: 'search-result' }, [
            el('h2', {}, [
              el('a', { text: t(page.titleKey), attrs: { href: `page.html?page=${encodeURIComponent(slug)}` } }),
            ]),
            el('p', { className: 'search-result-category', text: t(CATEGORY_INFO[page.category].titleKey) }),
            el('p', { className: 'search-result-snippet' }, snippetAround(text, query)),
          ]),
        ),
      ]);
      container.replaceChildren(hero, breadcrumb, list);
    }

    container.setAttribute('aria-busy', 'false');
  }).catch((err: unknown) => {
    console.error('[search] Could not load pages:', err);
    container.replaceChildren(...renderMessage('detail.error.title', 'detail.error.body'));
    container.setAttribute('aria-busy', 'false');
  });
}

/* Mobile menu
   -------------------------------------------------------------------------- */

/** Wires up the mobile hamburger menu toggle, dropdowns, and Escape-to-close. */
function initMenu(): void {
  const btn = $<HTMLButtonElement>('.menu-btn');
  const nav = document.getElementById('site-nav');
  if (!btn || !nav) return;

  const setOpen = (open: boolean): void => {
    nav.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', t(open ? 'nav.menu.close' : 'nav.menu.open'));
  };

  btn.addEventListener('click', () => setOpen(!nav.classList.contains('open')));

  nav.addEventListener('click', (e: MouseEvent) => {
    if (e.target instanceof Element && e.target.closest('a')) setOpen(false);
  });

  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape') setOpen(false);
  });

  $$<HTMLButtonElement>('.nav-dropdown-toggle', nav).forEach((toggle) => {
    toggle.addEventListener('click', () => {
      const dropdown = toggle.closest('.nav-dropdown');
      if (!dropdown) return;
      const isOpen = dropdown.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(isOpen));
    });
  });

  $$<HTMLButtonElement>('.footer-dropdown-toggle').forEach((toggle) => {
    toggle.addEventListener('click', () => {
      const dropdown = toggle.closest('.footer-dropdown');
      if (!dropdown) return;
      const isOpen = dropdown.classList.toggle('open');
      toggle.setAttribute('aria-expanded', String(isOpen));
    });
  });
}

/* Carousel
   -------------------------------------------------------------------------- */

interface CarouselOptions {
  /** Milliseconds each slide is shown during the intro pass. */
  dwell: number;
  /** Play through every slide once on page load, then return to slide 1. */
  introAutoplay: boolean;
}

const DEFAULT_CAROUSEL_OPTIONS: CarouselOptions = {
  dwell: 5000,
  introAutoplay: true,
};

/** DOM references needed to drive a single carousel instance. */
interface CarouselParts {
  track: HTMLElement;
  slides: HTMLElement[];
  prev: HTMLButtonElement;
  next: HTMLButtonElement;
  dotsEl: HTMLElement;
  counter: HTMLElement;
}

/** Finds every element the carousel needs; returns null if markup is incomplete. */
function getCarouselParts(carousel: HTMLElement): CarouselParts | null {
  const track = $<HTMLElement>('.carousel-track', carousel);
  const slides = $$<HTMLElement>('.slide', carousel);
  const prev = $<HTMLButtonElement>('.prev', carousel);
  const next = $<HTMLButtonElement>('.next', carousel);
  const dotsEl = $<HTMLElement>('.dots', carousel);
  const counter = $<HTMLElement>('.counter', carousel);

  if (!track || slides.length === 0 || !prev || !next || !dotsEl || !counter) {
    console.warn('[carousel] Missing required markup; skipping.', carousel);
    return null;
  }
  return { track, slides, prev, next, dotsEl, counter };
}

/** Initialises a carousel: prev/next buttons, dots, keyboard nav, swipe sync, and optional intro autoplay. */
function initCarousel(
  carousel: HTMLElement,
  options: Partial<CarouselOptions> = {},
): void {
  const opts: CarouselOptions = { ...DEFAULT_CAROUSEL_OPTIONS, ...options };
  const parts = getCarouselParts(carousel);
  if (!parts) return;

  const { track, slides, prev, next, dotsEl, counter } = parts;
  const lastIndex = slides.length - 1;

  slides.forEach((s, i) => s.setAttribute('aria-label', t('carousel.slide.label', [i + 1, slides.length])));

  let index = 0;
  let timer: number | undefined;

  const clamp = (i: number): number => Math.max(0, Math.min(lastIndex, i));

  const goTo = (i: number): void => {
    const target = slides[clamp(i)];
    if (!target) return;
    track.scrollTo({ left: target.offsetLeft - track.offsetLeft });
  };

  // One dot per slide
  const dots: HTMLButtonElement[] = slides.map((_, i) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'dot';
    dot.setAttribute('aria-label', t('carousel.dot.label', [i + 1]));
    dot.addEventListener('click', () => goTo(i));
    dotsEl.appendChild(dot);
    return dot;
  });

  const update = (i: number): void => {
    index = i;
    prev.disabled = i === 0;
    next.disabled = i === lastIndex;
    counter.textContent = t('carousel.counter', [i + 1, slides.length]);
    dots.forEach((d, n) => d.setAttribute('aria-current', String(n === i)));
    slides.forEach((s, n) => s.setAttribute('aria-hidden', String(n !== i)));
  };

  prev.addEventListener('click', () => goTo(index - 1));
  next.addEventListener('click', () => goTo(index + 1));

  // Arrow keys when the track has focus
  track.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); goTo(index - 1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); goTo(index + 1); }
  });

  // Keep controls in sync with swipes and trackpad scrolling
  const observer = new IntersectionObserver(
    (entries: IntersectionObserverEntry[]) => {
      for (const entry of entries) {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.6) {
          update(slides.indexOf(entry.target as HTMLElement));
        }
      }
    },
    { root: track, threshold: 0.6 },
  );
  slides.forEach((s) => observer.observe(s));

  update(0);

  // Intro autoplay: each slide for `dwell` ms, back to slide 1, then stop
  const stopAutoplay = (): void => {
    window.clearTimeout(timer);
    timer = undefined;
  };

  const startAutoplay = (): void => {
    if (!opts.introAutoplay || prefersReducedMotion() || slides.length < 2) return;

    let step = 0;
    const tick = (): void => {
      step += 1;
      if (step <= lastIndex) {
        goTo(step);
        timer = window.setTimeout(tick, opts.dwell);
      } else {
        goTo(0);
        timer = undefined;
      }
    };
    timer = window.setTimeout(tick, opts.dwell);
  };

  // Any interaction ends autoplay so it never fights the visitor
  const interactionEvents: ReadonlyArray<keyof HTMLElementEventMap> =
    ['pointerdown', 'wheel', 'keydown', 'focusin'];
  interactionEvents.forEach((evt) =>
    carousel.addEventListener(evt, stopAutoplay, { passive: true }),
  );

  if (document.readyState === 'complete') startAutoplay();
  else window.addEventListener('load', startAutoplay, { once: true });
}

/* Search toggle
   -------------------------------------------------------------------------- */

/** Initialises the header search bar: toggle open/close, autocomplete dropdown, and form submission. */
function initSearch(): void {
  const header = $<HTMLElement>('.header');
  const toggle = $<HTMLButtonElement>('.search-toggle');
  const closeBtn = $<HTMLButtonElement>('.search-close');
  const input = $<HTMLInputElement>('.search-input');
  const form = $<HTMLFormElement>('.search-bar');
  if (!header || !toggle) return;

  // Autocomplete dropdown
  const dropdown = document.createElement('ul');
  dropdown.className = 'search-autocomplete';
  dropdown.setAttribute('role', 'listbox');
  dropdown.setAttribute('aria-label', 'Search suggestions');
  form?.appendChild(dropdown);
  input?.setAttribute('role', 'combobox');
  input?.setAttribute('aria-autocomplete', 'list');
  input?.setAttribute('aria-expanded', 'false');
  input?.setAttribute('aria-controls', 'search-autocomplete');
  dropdown.id = 'search-autocomplete';

  interface Suggestion { slug: string; title: string; }
  let suggestions: Suggestion[] = [];
  let activeIndex = -1;

  const closeSuggestions = (): void => {
    dropdown.innerHTML = '';
    dropdown.classList.remove('open');
    activeIndex = -1;
    input?.setAttribute('aria-expanded', 'false');
  };

  const showSuggestions = (items: Suggestion[]): void => {
    dropdown.innerHTML = '';
    if (items.length === 0) { closeSuggestions(); return; }
    suggestions = items;
    activeIndex = -1;
    for (let i = 0; i < items.length; i++) {
      const li = document.createElement('li');
      li.setAttribute('role', 'option');
      li.textContent = items[i].title;
      li.addEventListener('pointerdown', (e: PointerEvent) => {
        e.preventDefault();
        if (items[i].slug === '__didyoumean__') {
          const match = items[i].title.match(/^Did you mean "(.+)"\?$/);
          if (match && input) {
            input.value = match[1];
            input.dispatchEvent(new Event('input'));
          }
        } else {
          location.href = `page.html?page=${encodeURIComponent(items[i].slug)}`;
        }
      });
      dropdown.appendChild(li);
    }
    dropdown.classList.add('open');
    input?.setAttribute('aria-expanded', 'true');
  };

  const setActive = (i: number): void => {
    const items = $$<HTMLLIElement>('li', dropdown);
    items.forEach((li) => li.classList.remove('active'));
    activeIndex = i;
    if (i >= 0 && i < items.length) {
      items[i].classList.add('active');
      items[i].scrollIntoView({ block: 'nearest' });
    }
  };

  let debounceTimer: number | undefined;
  input?.addEventListener('input', () => {
    window.clearTimeout(debounceTimer);
    const q = input.value.trim().toLowerCase();
    if (q.length < 2) { closeSuggestions(); return; }
    debounceTimer = window.setTimeout(() => {
      fetchPages().then(({ pages }) => {
        const matches: Suggestion[] = [];
        for (const [slug, page] of Object.entries(pages)) {
          const title = t(page.titleKey);
          const text = collectPageText(page);
          if (title.toLowerCase().includes(q) || text.toLowerCase().includes(q)) {
            matches.push({ slug, title });
          }
          if (matches.length >= 6) break;
        }
        if (matches.length === 0) {
          const suggestion = findDidYouMean(input.value.trim(), pages);
          if (suggestion) {
            showSuggestions([{ slug: '__didyoumean__', title: `Did you mean "${suggestion}"?` }]);
            const firstLi = $<HTMLLIElement>('li', dropdown);
            if (firstLi) firstLi.classList.add('did-you-mean');
            return;
          }
        }
        showSuggestions(matches);
      }).catch(() => closeSuggestions());
    }, 150);
  });

  input?.addEventListener('keydown', (e: KeyboardEvent) => {
    if (!dropdown.classList.contains('open')) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(Math.min(activeIndex + 1, suggestions.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(Math.max(activeIndex - 1, -1));
    } else if (e.key === 'Enter' && activeIndex >= 0) {
      e.preventDefault();
      const sel = suggestions[activeIndex];
      if (sel.slug === '__didyoumean__') {
        const match = sel.title.match(/^Did you mean "(.+)"\?$/);
        if (match) {
          input.value = match[1];
          input.dispatchEvent(new Event('input'));
        }
      } else {
        location.href = `page.html?page=${encodeURIComponent(sel.slug)}`;
      }
    }
  });

  input?.addEventListener('blur', () => {
    window.setTimeout(closeSuggestions, 200);
  });

  const open = (): void => {
    header.classList.add('search-active');
    toggle.setAttribute('aria-expanded', 'true');
    input?.focus();
  };

  const close = (): void => {
    closeSuggestions();
    header.classList.remove('search-active');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.focus();
  };

  toggle.addEventListener('click', open);
  closeBtn?.addEventListener('click', close);
  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'Escape' && header.classList.contains('search-active')) close();
  });

  form?.addEventListener('submit', (e: SubmitEvent) => {
    e.preventDefault();
    const q = input?.value.trim();
    if (q) location.href = `search.html?q=${encodeURIComponent(q)}`;
  });
}

/* Brand letter animation
   -------------------------------------------------------------------------- */

/** Wraps each letter of the brand name in a `<span>` for staggered CSS animation. */
function initBrandLetters(): void {
  if (!document.body.hasAttribute('data-animate')) return;
  const brandName = $<HTMLElement>('.brand-name');
  if (!brandName) return;
  const text = brandName.textContent ?? '';
  brandName.innerHTML = '';
  for (let i = 0; i < text.length; i++) {
    const span = document.createElement('span');
    span.className = 'letter';
    span.textContent = text[i];
    span.style.animationDelay = `${0.3 + i * 0.08}s`;
    brandName.appendChild(span);
  }
}

/* Report-a-crime (geolocation-based Google search)
   -------------------------------------------------------------------------- */

/** Opens a Google search for "how to report a crime near me", using geolocation when available. */
function openReportCrimeSearch(): void {
  const fallback = 'https://www.google.com/search?q=how+to+report+a+crime+near+me';
  if (!navigator.geolocation) { window.open(fallback, '_blank'); return; }
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const q = encodeURIComponent(
        `how to report a crime near ${pos.coords.latitude},${pos.coords.longitude}`,
      );
      window.open(`https://www.google.com/search?q=${q}`, '_blank');
    },
    () => window.open(fallback, '_blank'),
  );
}

/** Attaches click handlers to all report-a-crime links on the page. */
function initReportCrime(): void {
  const links = [
    ...$$<HTMLElement>('#report-a-crime'),
    ...$$<HTMLElement>('.report-crime-link'),
  ];
  for (const link of links) {
    link.addEventListener('click', (e: MouseEvent) => {
      e.preventDefault();
      openReportCrimeSearch();
    });
  }
}

/* Dev: column overlay toggle (remove for production)
   -------------------------------------------------------------------------- */

/** Dev-only: toggles a CSS column-grid overlay for layout debugging. */
function initColumnToggle(): void {
  const toggle = $<HTMLButtonElement>('.toggle');
  if (!toggle) return;
  toggle.addEventListener('click', () => document.body.classList.toggle('show-cols'));
}

/* Init
   -------------------------------------------------------------------------- */

/** Application entry point: loads partials and messages, then initialises every UI component. */
async function main(): Promise<void> {
  // Partials and messages load in parallel; text is applied once both are in
  await Promise.all([loadPartials(), loadMessages()]);
  applyMessages();
  await renderPage();
  renderSearchResults();

  initBrandLetters();
  initMenu();
  initSearch();
  $$<HTMLElement>('.carousel').forEach((c) => initCarousel(c));
  initReportCrime();
  initColumnToggle();
}

main().catch((err: unknown) => console.error('[main] Startup failed:', err));
