import { processRows, exportRows, toNumber } from './scoring.js';

const $ = (id) => document.getElementById(id);
const numberFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const decimalFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

const SAMPLE_ROWS = [
  { Keyword: 'transformers i', Volume: 246000, 'Keyword Difficulty': 25, 'CPC (USD)': 3.11 },
  { Keyword: 'transformer rental near me', Volume: 480, 'Keyword Difficulty': 1, 'CPC (USD)': 2.93 },
  { Keyword: 'industrial transformer repair', Volume: 1300, 'Keyword Difficulty': 12, 'CPC (USD)': 4.20 },
  { Keyword: 'used transformers for sale', Volume: 8100, 'Keyword Difficulty': 34, 'CPC (USD)': 1.85 },
  { Keyword: 'transformer oil testing', Volume: 2400, 'Keyword Difficulty': 19, 'CPC (USD)': 2.40 },
  { Keyword: 'pdf compressor online', Volume: 33000, 'Keyword Difficulty': 62, 'CPC (USD)': 0.80 },
  { Keyword: 'compress pdf online free', Volume: 4400, 'Keyword Difficulty': 22, 'CPC (USD)': 1.20 },
  { Keyword: 'free invoice generator', Volume: 19800, 'Keyword Difficulty': 41, 'CPC (USD)': 2.10 },
  { Keyword: 'ai keyword research tool', Volume: 9900, 'Keyword Difficulty': 38, 'CPC (USD)': 3.40 },
  { Keyword: 'best budget microphone', Volume: 12100, 'Keyword Difficulty': 55, 'CPC (USD)': 1.10 }
];

const MODEL_HINTS = {
  robust: '机会分 = 有效搜索量 × CPC ÷ (KD + k)^β',
  classic: '机会分 = 有效搜索量 × CPC ÷ max(KD, kdZeroAs)',
  authority: '机会分 = 有效搜索量 × CPC × P(排名 | KD, 站点权重)'
};

const MODEL_LABELS = {
  robust: 'Robust',
  classic: 'Classic',
  authority: 'Authority'
};

const state = {
  rawRows: [],
  fileName: '',
  result: null,
  sortBy: 'score',
  sortDir: 'desc'
};

function setStatus(message, type = '') {
  const el = $('status');
  el.textContent = message;
  el.className = `status ${type}`.trim();
}

function numValue(id, fallback) {
  const raw = $(id)?.value ?? '';
  const parsed = toNumber(raw);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function collectConfig() {
  const maxVolumeRaw = $('maxVolume').value.trim();
  return {
    model: $('model').value,
    k: numValue('k', 5),
    beta: numValue('beta', 1),
    kdZeroAs: numValue('kdZeroAs', 1),
    zeroClickRate: numValue('zeroClickRate', 0),
    authority: numValue('authority', 35),
    steepness: numValue('steepness', 12),
    minVolume: numValue('minVolume', 0),
    maxVolume: maxVolumeRaw === '' ? Infinity : numValue('maxVolume', Infinity),
    minKd: numValue('minKd', 0),
    maxKd: numValue('maxKd', 100),
    minScore: numValue('minScore', 0),
    query: $('query').value,
    limit: numValue('limit', 500),
    sortBy: state.sortBy,
    sortDir: state.sortDir
  };
}

function updateModelUI() {
  const model = $('model').value;
  document.querySelectorAll('.model-only').forEach((el) => {
    el.hidden = el.dataset.model !== model;
  });
  $('modelPill').textContent = MODEL_LABELS[model] || model;
  $('formulaHint').textContent = MODEL_HINTS[model] || '';
  $('zeroClickOut').textContent = `${numValue('zeroClickRate', 0)}%`;
}

function addTextCell(row, text, className = '') {
  const td = document.createElement('td');
  td.textContent = text;
  if (className) td.className = className;
  row.appendChild(td);
  return td;
}

function renderTable(rows) {
  const tbody = $('tbody');
  tbody.replaceChildren();

  if (!rows.length) {
    const tr = document.createElement('tr');
    tr.className = 'empty-row';
    addTextCell(tr, '没有符合条件的数据。调整筛选参数后再试。');
    tr.firstChild.colSpan = 6;
    tbody.appendChild(tr);
    return;
  }

  const frag = document.createDocumentFragment();
  rows.forEach((row, index) => {
    const tr = document.createElement('tr');

    addTextCell(tr, numberFormat.format(index + 1), 'num');

    const keywordTd = document.createElement('td');
    const link = document.createElement('a');
    link.href = row.url;
    link.target = '_blank';
    link.rel = 'noreferrer';
    link.textContent = row.keyword;
    keywordTd.appendChild(link);
    tr.appendChild(keywordTd);

    addTextCell(tr, numberFormat.format(row.volume), 'num');
    addTextCell(tr, decimalFormat.format(row.kd), 'num');
    addTextCell(tr, decimalFormat.format(row.cpc), 'num');
    addTextCell(tr, decimalFormat.format(row.score), 'num score');

    frag.appendChild(tr);
  });
  tbody.appendChild(frag);
}

function renderSortIndicators() {
  document.querySelectorAll('th button[data-sort]').forEach((button) => {
    const active = button.dataset.sort === state.sortBy;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
    const th = button.closest('th');
    if (th) th.setAttribute('aria-sort', active ? (state.sortDir === 'asc' ? 'ascending' : 'descending') : 'none');
  });
}

function render() {
  const result = state.result;
  const rows = result?.rows || [];

  $('statTotal').textContent = numberFormat.format(result?.total || 0);
  $('statShown').textContent = numberFormat.format(rows.length);
  $('statSkipped').textContent = numberFormat.format(result?.skipped || 0);
  $('statAvg').textContent = rows.length
    ? decimalFormat.format(rows.reduce((sum, row) => sum + row.score, 0) / rows.length)
    : '—';
  $('statBest').textContent = rows[0]?.keyword || '—';

  $('fileMeta').textContent = state.fileName
    ? `当前文件：${state.fileName} · ${numberFormat.format(state.rawRows.length)} 行`
    : '尚未导入文件';

  const hasRows = rows.length > 0;
  $('exportXlsxBtn').disabled = !hasRows;
  $('exportCsvBtn').disabled = !hasRows;

  renderTable(rows);
  renderSortIndicators();

  if (state.rawRows.length) {
    const reasonText = Object.entries(result?.skippedReasons || {})
      .map(([key, count]) => `${key} ${count}`)
      .join('，');
    setStatus(
      `已计算 ${numberFormat.format(result?.parsed || 0)} 行，展示 ${numberFormat.format(rows.length)} 行；跳过 ${numberFormat.format(result?.skipped || 0)} 行${reasonText ? `（${reasonText}）` : ''}。`,
      'ok'
    );
  }
}

function recompute() {
  const config = collectConfig();
  state.sortBy = config.sortBy;
  state.sortDir = config.sortDir;
  state.result = processRows(state.rawRows, config);
  render();
}

function useRows(rows, name) {
  state.rawRows = Array.isArray(rows) ? rows : [];
  state.fileName = name;
  recompute();
}

function useWorkbookData(data, name) {
  const workbook = XLSX.read(data, { type: 'array', cellDates: false });
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) throw new Error('文件中没有可读取的工作表。');
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: true });
  if (!rows.length) throw new Error('工作表为空。');
  useRows(rows, name);
}

async function handleFile(file) {
  if (!file) return;
  setStatus('正在解析文件…');
  try {
    const buffer = await file.arrayBuffer();
    useWorkbookData(buffer, file.name);
  } catch (error) {
    setStatus(`解析失败：${error.message}`, 'error');
  }
}

async function loadSample() {
  setStatus('正在载入示例…');
  try {
    const response = await fetch('./examples/semrush-sample.xlsx');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const buffer = await response.arrayBuffer();
    useWorkbookData(buffer, 'semrush-sample.xlsx');
  } catch {
    // 本地 file:// 打开时 fetch 可能被浏览器拦截，退回到内置数据。
    useRows(SAMPLE_ROWS, '内置示例数据');
  }
}

function resetAll() {
  state.rawRows = [];
  state.fileName = '';
  state.result = processRows([], collectConfig());
  $('fileInput').value = '';
  render();
  setStatus('已清空。');
}

function downloadBlob(filename, data, mime) {
  const blob = new Blob([data], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportWorkbook() {
  const rows = state.result?.rows || [];
  if (!rows.length) return;
  const worksheet = XLSX.utils.json_to_sheet(exportRows(rows));
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Opportunity');
  const output = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
  downloadBlob('keyword-opportunity.xlsx', output, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}

function exportCsv() {
  const rows = state.result?.rows || [];
  if (!rows.length) return;
  const csv = XLSX.utils.sheet_to_csv(XLSX.utils.json_to_sheet(exportRows(rows)));
  downloadBlob('keyword-opportunity.csv', `\uFEFF${csv}`, 'text/csv;charset=utf-8');
}

function bindEvents() {
  const dropzone = $('dropzone');
  const fileInput = $('fileInput');

  dropzone.addEventListener('click', () => fileInput.click());
  dropzone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      fileInput.click();
    }
  });
  fileInput.addEventListener('change', (event) => handleFile(event.target.files?.[0]));

  ['dragenter', 'dragover'].forEach((type) => {
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.add('dragover');
    });
  });
  ['dragleave', 'drop'].forEach((type) => {
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      dropzone.classList.remove('dragover');
    });
  });
  dropzone.addEventListener('drop', (event) => handleFile(event.dataTransfer?.files?.[0]));

  const controlIds = [
    'model', 'k', 'beta', 'kdZeroAs', 'zeroClickRate', 'authority', 'steepness',
    'minVolume', 'maxVolume', 'minKd', 'maxKd', 'minScore', 'limit', 'query'
  ];
  controlIds.forEach((id) => {
    const el = $(id);
    el.addEventListener('input', () => {
      updateModelUI();
      recompute();
    });
    el.addEventListener('change', () => {
      updateModelUI();
      recompute();
    });
  });

  document.querySelectorAll('th button[data-sort]').forEach((button) => {
    button.addEventListener('click', () => {
      const key = button.dataset.sort;
      if (state.sortBy === key) state.sortDir = state.sortDir === 'desc' ? 'asc' : 'desc';
      else {
        state.sortBy = key;
        state.sortDir = key === 'keyword' ? 'asc' : 'desc';
      }
      recompute();
    });
  });

  $('sampleBtn').addEventListener('click', loadSample);
  $('resetBtn').addEventListener('click', resetAll);
  $('exportXlsxBtn').addEventListener('click', exportWorkbook);
  $('exportCsvBtn').addEventListener('click', exportCsv);
}

updateModelUI();
bindEvents();
state.result = processRows([], collectConfig());
render();
