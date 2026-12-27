#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const CSV_PATH = path.join(__dirname, '..', 'static', 'data', 'media.csv');
const JSON_PATH = path.join(__dirname, '..', 'static', 'data', 'media.json');

const FIELDS = ['publication', 'article', 'media_url', 'release_date'];

function csvEscape(value) {
  if (!value) return '';
  if (value.includes(',') || value.includes('"') || value.includes('\n') || value.includes('\r')) {
    return '"' + value.replace(/"/g, '""') + '"';
  }
  return value;
}

function convert() {
  const data = JSON.parse(fs.readFileSync(JSON_PATH, 'utf-8'));
  const entries = data.entries;
  const rows = [FIELDS.join(',')];

  for (const entry of entries) {
    const row = FIELDS.map(function (f) { return csvEscape(entry[f] || ''); });
    rows.push(row.join(','));
  }

  fs.writeFileSync(CSV_PATH, rows.join('\n') + '\n');
  console.log('Wrote ' + entries.length + ' media entry/entries to ' + path.relative(process.cwd(), CSV_PATH));
}

convert();
