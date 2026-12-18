#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const CSV_PATH = path.join(__dirname, '..', 'static', 'data', 'pages.csv');
const JSON_PATH = path.join(__dirname, '..', 'static', 'data', 'pages.json');

const FIELDS = ['slug', 'category', 'titleKey', 'intro', 'sectionHeading', 'paragraphs', 'list', 'alert', 'url'];

function csvEscape(value) {
  if (!value) return '';
  if (value.includes(',') || value.includes('"') || value.includes('\n') || value.includes('\r')) {
    return '"' + value.replace(/"/g, '""') + '"';
  }
  return value;
}

function serializeItem(item) {
  if (typeof item === 'object' && item !== null) {
    return '=>[' + item.text + '](' + (item.url || '') + ')';
  }
  return item;
}

function convert() {
  const data = JSON.parse(fs.readFileSync(JSON_PATH, 'utf-8'));
  const pages = data.pages;
  const rows = [FIELDS.join(',')];

  for (const [slug, page] of Object.entries(pages)) {
    for (let i = 0; i < page.sections.length; i++) {
      const section = page.sections[i];
      const isFirst = i === 0;

      const paras = (section.paragraphs || []).join('|');
      const list = (section.list || []).map(serializeItem).join('|');

      const row = [
        csvEscape(slug),
        csvEscape(isFirst ? page.category : ''),
        csvEscape(isFirst ? page.titleKey : ''),
        csvEscape(isFirst ? page.intro : ''),
        csvEscape(section.heading),
        csvEscape(paras),
        csvEscape(list),
        section.alert ? 'true' : '',
        csvEscape(section.url || '')
      ];

      rows.push(row.join(','));
    }
  }

  fs.writeFileSync(CSV_PATH, rows.join('\n') + '\n');
  const count = Object.keys(pages).length;
  console.log('Wrote ' + count + ' page(s) to ' + path.relative(process.cwd(), CSV_PATH));
}

convert();
