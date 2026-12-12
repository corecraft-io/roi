const XLSX = require('../vendor/xlsx.full.min.js');
const fs = require('node:fs');
const path = require('node:path');

const rows = [
  { Keyword: 'transformers i', Volume: 246000, 'Keyword Difficulty': 25, 'CPC (USD)': 3.11 },
  { Keyword: 'transformer rental near me', Volume: 480, 'Keyword Difficulty': 1, 'CPC (USD)': 2.93 },
  { Keyword: 'industrial transformer repair', Volume: 1300, 'Keyword Difficulty': 12, 'CPC (USD)': 4.2 },
  { Keyword: 'used transformers for sale', Volume: 8100, 'Keyword Difficulty': 34, 'CPC (USD)': 1.85 },
  { Keyword: 'transformer oil testing', Volume: 2400, 'Keyword Difficulty': 19, 'CPC (USD)': 2.4 },
  { Keyword: 'pdf compressor online', Volume: 33000, 'Keyword Difficulty': 62, 'CPC (USD)': 0.8 },
  { Keyword: 'compress pdf online free', Volume: 4400, 'Keyword Difficulty': 22, 'CPC (USD)': 1.2 },
  { Keyword: 'free invoice generator', Volume: 19800, 'Keyword Difficulty': 41, 'CPC (USD)': 2.1 },
  { Keyword: 'ai keyword research tool', Volume: 9900, 'Keyword Difficulty': 38, 'CPC (USD)': 3.4 },
  { Keyword: 'best budget microphone', Volume: 12100, 'Keyword Difficulty': 55, 'CPC (USD)': 1.1 }
];

const sheet = XLSX.utils.json_to_sheet(rows);
const book = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(book, sheet, 'Keyword Magic');
const target = path.join(__dirname, '..', 'examples', 'semrush-sample.xlsx');
const output = XLSX.write(book, { bookType: 'xlsx', type: 'buffer' });
fs.writeFileSync(target, output);
console.log(`Wrote ${target}`);
