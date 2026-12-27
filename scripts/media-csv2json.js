#!/usr/bin/env node
const fs = require('fs');
const path = require('path');

const CSV_PATH = path.join(__dirname, '..', 'static', 'data', 'media.csv');
const JSON_PATH = path.join(__dirname, '..', 'static', 'data', 'media.json');

// ----------------------------------------------------------------------------
//  CSV format
// ----------------------------------------------------------------------------
//  publication, article, media_url, release_date
//
//  - publication: name of the outlet
//  - article: title of the article
//  - media_url: link to the article
//  - release_date: YYYY-MM-DD
// ----------------------------------------------------------------------------

function parseCSV(text) {
  const rows = [];
  let i = 0;

  while (i < text.length) {
    const row = [];
    while (i < text.length) {
      let value = '';
      if (text[i] === '"') {
        i++;
        while (i < text.length) {
          if (text[i] === '"' && text[i + 1] === '"') {
            value += '"';
            i += 2;
          } else if (text[i] === '"') {
            i++;
            break;
          } else {
            value += text[i];
            i++;
          }
        }
      } else {
        while (i < text.length && text[i] !== ',' && text[i] !== '\n' && text[i] !== '\r') {
          value += text[i];
          i++;
        }
      }
      row.push(value);
      if (i < text.length && text[i] === ',') {
        i++;
      } else {
        break;
      }
    }
    if (text[i] === '\r') i++;
    if (text[i] === '\n') i++;
    rows.push(row);
  }

  return rows;
}

function cleanText(str) {
  str = str.replace(/\uFFFD/g, function (m, offset, s) {
    const before = s[offset - 1] || '';
    const after = s.substring(offset + 1, offset + 3);
    if (/[a-zA-Z]/.test(before) && /^(s|t|d|m)\b/i.test(after)) return "'";
    if (/[a-zA-Z]/.test(before) && /^(re|ll|ve)\b/i.test(after)) return "'";
    return ' ';
  });
  str = str.replace(/\bNoti\?cation\b/g, 'Notification');
  return str;
}

function normalizeDate(str) {
  if (!str) return '';
  const parts = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (parts) {
    const mm = parts[1].padStart(2, '0');
    const dd = parts[2].padStart(2, '0');
    return parts[3] + '-' + mm + '-' + dd;
  }
  return str;
}

function convert() {
  const raw = fs.readFileSync(CSV_PATH, 'utf-8').trim();
  const rows = parseCSV(raw);
  const header = rows.shift();

  const colIndex = {};
  header.forEach(function (name, idx) { colIndex[name.trim()] = idx; });

  const entries = [];

  for (const row of rows) {
    const publication = cleanText((row[colIndex['publication']] || '').trim());
    const article = cleanText((row[colIndex['article']] || '').trim());
    const media_url = (row[colIndex['media_url']] || '').trim();
    const release_date = normalizeDate((row[colIndex['release_date']] || '').trim());

    if (!publication && !article) continue;

    entries.push({ publication, article, media_url, release_date });
  }

  const seen = new Set();
  const deduped = [];
  for (const e of entries) {
    const key = e.media_url
      ? e.media_url.trim().toLowerCase()
      : (e.publication + '|' + e.article + '|' + e.release_date).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(e);
  }

  if (deduped.length < entries.length) {
    console.log('Removed ' + (entries.length - deduped.length) + ' duplicate(s)');
  }

  const output = {
    _comment: 'Auto-generated from media.csv — do not edit by hand. Run: npm run media-csv2json',
    entries: deduped
  };

  fs.writeFileSync(JSON_PATH, JSON.stringify(output, null, 2) + '\n');
  console.log('Wrote ' + deduped.length + ' media entry/entries to ' + path.relative(process.cwd(), JSON_PATH));
}

convert();
