// Writes studio/schemaTypes/sections.ts: one Sanity object type per section component (the page builder blocks), with
// fields inferred from every instance in src/data/{treatments,hubs,pages}/*.json. Run it again after adding a section type
// or field to the page JSON; hand-tune titles and descriptions in TITLES / FIELD_TITLES / DESCRIPTIONS below, not in the output.
// node scripts/gen-page-schemas.mjs
import fs from 'node:fs';
import path from 'node:path';
import { MEMBER, REFS } from '../src/lib/page-codec.mjs';

// Section `type` → Studio title and the component that renders it.
const TITLES = {
  hero: ['Treatment hero', 'treatment/Hero'], symptom: ['Symptoms intro', 'treatment/Symptom'],
  statement: ['Statement', 'treatment/Statement'], signs: ['Signs / causes cards', 'treatment/Signs'],
  standard: ['Cards section', 'treatment/Standard'], compare: ['Comparison table', 'treatment/Compare'],
  missions: ['Mission text + images', 'treatment/Missions'], voices: ['Patient quotes', 'treatment/Voices'],
  process: ['Process steps', 'treatment/Process'], why: ['Why RHM (stats)', 'treatment/Why'],
  reviews: ['Reviews widget', 'sections/Reviews'], reviewsBare: ['Reviews widget (bare)', 'sections/Reviews'],
  ctaBlock: ['CTA block', 'treatment/CtaBlock'], faq: ['FAQ', 'treatment/Faq'],
  insights: ['Related articles', 'sections/Insights'], hubHero: ['Hub / page hero (image)', 'treatment/HubHero'],
  hormones: ['Hormones chart', 'treatment/Hormones'], whyWork: ['Why people work with us', 'sections/WhyWork'],
  finalCta: ['Final CTA', 'sections/FinalCta'], carousel: ['Carousel', 'sections/Carousel'],
  bookHero: ['Book sign-up hero', 'sections/BookHero'], telehealth: ['Image + text CTA', 'sections/TelehealthCta'],
  bookSteps: ['Book steps', 'sections/BookSteps'], pageHero: ['Page hero (text)', 'sections/PageHero'],
  faqPage: ['FAQ page list', 'sections/FaqPage'], locations: ['Locations', 'sections/Locations'],
  preparation: ['Preparation cards', 'sections/Preparation'], legalHero: ['Legal page title', 'sections/Legal'],
  legal: ['Legal text', 'sections/Legal'], access: ['Access (telehealth)', 'sections/Access'], team: ['Team', 'sections/Team'],
  homeHero: ['Homepage hero (rotating words + video)', 'sections/HomeHero'], homeIntro: ['Homepage intro (benefits + men/women cards)', 'sections/HomeIntro'],
  solutionsCarousel: ['Carousel (Solutions collection)', 'sections/SolutionsCarousel'], contactForm: ['Contact form', 'sections/ContactForm'],
  bookingEmbed: ['Booking calendar embed', 'sections/BookingEmbed'],
};
// Section `type` → @sanity/icons icon for the block (the Studio shows it in the section list and the "Add section" menu).
const ICONS = {
  hero: 'StarIcon', hubHero: 'StarIcon', pageHero: 'StarIcon', bookHero: 'BookIcon', legalHero: 'DocumentTextIcon',
  symptom: 'WarningOutlineIcon', statement: 'BlockquoteIcon', signs: 'ThListIcon', standard: 'ComponentIcon',
  compare: 'SplitVerticalIcon', missions: 'ImagesIcon', voices: 'CommentIcon', process: 'OlistIcon', why: 'BarChartIcon',
  reviews: 'ThumbsUpIcon', reviewsBare: 'ThumbsUpIcon', ctaBlock: 'LaunchIcon', faq: 'HelpCircleIcon', faqPage: 'HelpCircleIcon',
  insights: 'DocumentsIcon', hormones: 'TrendUpwardIcon', whyWork: 'HeartIcon', finalCta: 'RocketIcon',
  carousel: 'PresentationIcon', telehealth: 'MobileDeviceIcon', bookSteps: 'OlistIcon', locations: 'PinIcon',
  preparation: 'ClipboardIcon', legal: 'TextIcon', access: 'EarthGlobeIcon', team: 'UsersIcon',
  homeHero: 'HomeIcon', homeIntro: 'SparklesIcon', solutionsCarousel: 'PresentationIcon', contactForm: 'EnvelopeIcon', bookingEmbed: 'CalendarIcon',
};
const FIELD_TITLES = {
  q: 'Question', a: 'Answer', cta: 'Button', crumb: 'Breadcrumb parent', current: 'Breadcrumb current page',
  men: "Men's theme", told: 'What patients are told', toldLabel: '"Told" label', box: 'Highlighted box', two: 'Two columns',
  cls: 'Style class', oursImage: 'RHM column image', heads: 'Column heads', rows: 'Rows', cells: 'Cells',
  infos: 'Info rows', lines: 'Lines', num: 'Number', html: 'HTML', topPad: 'Top padding', after: 'After the carousel',
  done: 'Success message', fail: 'Error message', consent: 'Consent text', submit: 'Submit button text',
  before: 'Heading before the rotating word', words: 'Rotating words', after: 'Heading after the rotating word',
  articles: 'Articles', solutions: 'Slides', mobileFocus: 'Mobile image focus',
  formHeading: 'Form heading', frameId: 'Embed id', tint: 'Hover tint', offset: 'Lowered card (desktop)', narrow: 'Narrow label (tablet)',
};
const DESCRIPTIONS = {
  heading: null, // set per-field below when it holds HTML
  headerTheme: 'Header text colour before scrolling: light = white text over a dark hero image.',
  mobileFocus: 'Phones only: a compact hero. The image sits in a strip above the card, centred on this point (CSS object-position, e.g. "72% 72%" = right and low), with less top padding and a slightly smaller heading. Empty = the standard hero.',
  frameId: 'The booking widget\'s own iframe id (its script looks it up). Leave as is.',
  articles: 'The articles shown as cards, in this order (drag to reorder). Each card shows the article\'s title, summary, first category, date and card image (or main image).',
  solutions: 'The Solutions shown as slides, in this order (drag to reorder). Edit a slide\'s text and image in Homepage carousel (Solutions).',
};
// Fields that only switch the Webflow layout variant; grouped as "Layout" and collapsed.
const LAYOUT = /^(men|slate|big|grey|compact|solid|short|row|lightCards|signsGrid|stacked|headingFull|headingInCard|currentIsH1|topPad|accent|mist|reverse|two)$|Max$|Class$|Tag$|Style$|Kind$|^(variant|cls|tag|kind|pad|extraOverlay|grid|spacers)$/;

const dirs = ['src/data/treatments', 'src/data/hubs', 'src/data/pages'];
const pages = dirs.flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(d, f), 'utf8'))));

// Merge every instance into one shape: { kind, html, values, fields (object), item (array) }.
const blank = () => ({ kinds: new Set(), html: false, values: new Set(), fields: new Map(), item: null, nullItems: false, nestedArray: false });
function add(shape, v) {
  if (v === null) { shape.kinds.add('null'); return; }
  if (Array.isArray(v)) {
    shape.kinds.add('array');
    for (const x of v) {
      if (x === null) shape.nullItems = true;
      if (Array.isArray(x)) shape.nestedArray = true;
      add((shape.item ??= blank()), x);
    }
    return;
  }
  if (typeof v === 'object') {
    shape.kinds.add('object');
    for (const [k, x] of Object.entries(v)) {
      if (!shape.fields.has(k)) shape.fields.set(k, blank());
      add(shape.fields.get(k), x);
    }
    return;
  }
  shape.kinds.add(typeof v);
  if (typeof v === 'string') {
    if (/<[a-z!]/i.test(v)) shape.html = true;
    if (shape.values.size < 20) shape.values.add(v);
  }
}

const sections = new Map();
const pageShape = blank();
for (const p of pages) {
  const { sections: ss, ...rest } = p;
  add(pageShape, rest);
  for (const { type, ...s } of ss) {
    if (!sections.has(type)) sections.set(type, blank());
    add(sections.get(type), s);
  }
}

// Optional fields no snapshot page carries (added after the import), merged into the block's shape.
const EXTRA = { hero: { mobileFocus: '' } };
for (const [type, f] of Object.entries(EXTRA)) add(sections.get(type), f);

const q = (s) => JSON.stringify(s);
const isImage = (sh) => sh.kinds.has('object') && [...sh.fields.keys()].sort().join() === 'alt,src';
const isButton = (sh) => sh.kinds.has('object') && [...sh.fields.keys()].every((k) => ['text', 'href', 'variant'].includes(k));
const title = (k) => (FIELD_TITLES[k] ? `, title: ${q(FIELD_TITLES[k])}` : '');

function fieldDef(name, sh, topLevel, indent) {
  const pad = ' '.repeat(indent);
  const fs_ = topLevel && LAYOUT.test(name) ? ", fieldset: 'layout'" : '';
  const base = `name: ${q(name)}${title(name)}${fs_}`;
  if (REFS[name]) {
    // Document references (page JSON: the ids), e.g. the articles a "Related articles" block shows.
    return `${pad}defineField({ ${base}, type: 'array', of: [{ type: 'reference', to: [{ type: ${q(REFS[name])} }] }], description: ${q(DESCRIPTIONS[name])} }),`;
  }
  if (sh.kinds.has('array')) {
    const it = sh.item;
    let of;
    if (!it) of = `[{ type: 'string' }]`;
    else if (sh.nestedArray) of = `[defineArrayMember({ type: 'object', name: 'row', title: 'Row', fields: [defineField({ name: 'cells', type: 'array', of: [{ type: 'text', rows: 2 }], description: 'HTML per cell.' })], preview: { select: { c: 'cells' }, prepare: ({ c }) => ({ title: strip(c?.[0]) || 'Row' }) } })]`;
    else if (sh.nullItems) of = `[defineArrayMember({ type: 'object', name: 'cell', title: 'Cell', fields: [defineField({ name: 'value', type: 'string' })], preview: { select: { title: 'value' } } })]`;
    else if (it.kinds.has('object')) {
      const m = MEMBER[name];
      if (m === 'button' || m === 'siteImage') of = `[{ type: ${q(m)} }]`;
      else of = `[defineArrayMember({ type: 'object', name: ${q(m)}, fields: [\n${objectFields(it, indent + 4)}\n${pad}  ], preview: itemPreview })]`;
    } else of = it.html ? `[{ type: 'text', rows: 3 }]` : `[{ type: 'string' }]`;
    const opts = topLevel && LAYOUT.test(name) && it && it.values.size && it.values.size <= 8 ? `, options: { list: ${q([...it.values])} }` : '';
    return `${pad}defineField({ ${base}, type: 'array', of: ${of}${opts} }),`;
  }
  if (sh.kinds.has('object')) {
    if (isImage(sh)) return `${pad}defineField({ ${base}, type: 'siteImage' }),`;
    if (isButton(sh)) return `${pad}defineField({ ${base}, type: 'button' }),`;
    return `${pad}defineField({ ${base}, type: 'object', fields: [\n${objectFields(sh, indent + 2)}\n${pad}] }),`;
  }
  if (sh.kinds.has('boolean')) return `${pad}defineField({ ${base}, type: 'boolean' }),`;
  if (sh.kinds.has('number')) return `${pad}defineField({ ${base}, type: 'number' }),`;
  if (sh.html) return `${pad}defineField({ ${base}, type: 'text', rows: ${name === 'heading' || name === 'title' ? 2 : 6}, description: 'HTML, rendered as-is.' }),`;
  const longest = Math.max(0, ...[...sh.values].map((v) => v.length));
  const desc = DESCRIPTIONS[name] ? `, description: ${q(DESCRIPTIONS[name])}` : '';
  if (LAYOUT.test(name) && sh.values.size && sh.values.size <= 8) return `${pad}defineField({ ${base}, type: 'string', options: { list: ${q([...sh.values])} }${desc} }),`;
  return `${pad}defineField({ ${base}, type: ${longest > 90 ? "'text', rows: 3" : "'string'"}${desc} }),`;
}
function objectFields(sh, indent) {
  return [...sh.fields].map(([k, v]) => fieldDef(k, v, false, indent)).join('\n');
}

let out = `// GENERATED by scripts/gen-page-schemas.mjs from the page JSON. Edit the generator, not this file.
// The page builder: one block per section component in src/components (named in each block's description).
// Text marked HTML is rendered as-is (Webflow markup); images are Sanity image assets (phase 3, siteImage).
import { defineArrayMember, defineField, defineType } from 'sanity';
import { ${[...new Set(Object.values(ICONS))].sort().join(', ')} } from '@sanity/icons';

const strip = (s?: string) => (s ?? '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').trim();
const itemPreview = {
  select: { a: 'title', b: 'q', c: 'name', d: 'label', e: 'text', f: 'heading', g: 'value', h: 'big', i: 'html', j: 'quote' },
  prepare: (v: Record<string, string>) => ({ title: strip(v.a || v.b || v.c || v.d || v.e || v.f || v.g || v.h || v.i || v.j) || 'Item' }),
};
const layout = [{ name: 'layout', title: 'Layout (Webflow variant)', options: { collapsible: true, collapsed: true } }];

// Phase 3: a Sanity image asset (served from cdn.sanity.io with srcset) plus alt text. No hotspot/crop: the components
// position images with CSS (object-cover), so a crop set here would not show on the site.
export const siteImage = defineType({
  name: 'siteImage', title: 'Image', type: 'image',
  fields: [
    defineField({ name: 'alt', title: 'Alt text', type: 'string', description: 'Describe the image for screen readers; empty if it is decorative.' }),
  ],
  preview: { select: { title: 'alt', media: 'asset' } },
});

export const button = defineType({
  name: 'button', title: 'Button', type: 'object',
  fields: [
    defineField({ name: 'text', type: 'string' }),
    defineField({ name: 'href', title: 'Link', type: 'string', description: 'A site path (/scheduling) or a full URL.' }),
    defineField({ name: 'variant', type: 'string', options: { list: ['dark', 'light'] } }),
  ],
  preview: { select: { title: 'text', subtitle: 'href' } },
});

export const sectionTypes = [\n`;

for (const [type, sh] of sections) {
  const [t, comp] = TITLES[type] ?? [type, '?'];
  if (!ICONS[type]) console.warn(`no icon for ${type}: add it to ICONS`);
  const hasLayout = [...sh.fields.keys()].some((k) => LAYOUT.test(k));
  const fields = [...sh.fields].map(([k, v]) => fieldDef(k, v, true, 6)).join('\n');
  out += `  defineType({
    name: ${q(type)}, title: ${q(t)}, type: 'object', icon: ${ICONS[type] ?? 'ComponentIcon'}, description: ${q(`src/components/${comp}.astro`)},${hasLayout ? '\n    fieldsets: layout,' : ''}
    fields: [
${fields || "      defineField({ name: 'note', type: 'string', readOnly: true, description: 'No fields: the block renders the live reviews widget.' }),"}
    ],
    preview: { select: { h: 'heading', l: 'label', x: 'html' }, prepare: ({ h, l, x }) => ({ title: strip(h || l || x).slice(0, 80) || ${q(t)}, subtitle: ${q(t)} }) },
  }),\n`;
}
out += `];\n`;
fs.writeFileSync('studio/schemaTypes/sections.ts', out);
console.log(`wrote studio/schemaTypes/sections.ts: ${sections.size} section types`);
