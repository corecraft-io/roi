// Pure scoring logic. No DOM, no SheetJS dependency.

export const DEFAULT_CONFIG = Object.freeze({
  model: 'robust', // 'robust' | 'classic' | 'authority'
  k: 5,
  beta: 1,
  kdZeroAs: 1,
  zeroClickRate: 0,
  authority: 35,
  steepness: 12,
  minVolume: 0,
  maxVolume: Infinity,
  minKd: 0,
  maxKd: 100,
  minScore: 0,
  query: '',
  limit: 500,
  sortBy: 'score',
  sortDir: 'desc'
});

const FIELD_ALIASES = {
  keyword: ['keyword', '关键词', '核心词', '搜索词'],
  volume: ['volume', 'searchvolume', '搜索量', '月搜索量', '月搜索次数'],
  kd: ['keyworddifficulty', 'kd', 'difficulty', '关键词难度', '优化难度', '难度'],
  cpc: ['cpcusd', 'cpc', 'cpc美元', '点击成本', '单次点击成本'],
  url: ['url', 'link', '链接']
};

const SORTABLE = new Set(['keyword', 'volume', 'kd', 'cpc', 'score']);

const normalizeHeader = (value) =>
  String(value ?? '')
    .replace(/^\uFEFF/, '')
    .toLowerCase()
    .replace(/[\s_\-()（）:：/\\.]+/g, '');

export function toNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  if (value === null || value === undefined) return NaN;
  const cleaned = String(value)
    .replace(/^\uFEFF/, '')
    .replace(/[$¥€£,\s+]/g, '');
  if (cleaned === '' || cleaned === '-') return NaN;
  const match = cleaned.match(/^-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : NaN;
}

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function normalizeConfig(partial = {}) {
  const merged = { ...DEFAULT_CONFIG, ...partial };
  const models = ['robust', 'classic', 'authority'];
  const model = models.includes(merged.model) ? merged.model : DEFAULT_CONFIG.model;

  const num = (key, fallback, min = -Infinity, max = Infinity) => {
    const parsed = toNumber(merged[key]);
    return Number.isFinite(parsed) ? clamp(parsed, min, max) : fallback;
  };

  const sortDir = String(merged.sortDir || 'desc').toLowerCase() === 'asc' ? 'asc' : 'desc';

  return {
    ...merged,
    model,
    k: num('k', DEFAULT_CONFIG.k, 0, 100),
    beta: num('beta', DEFAULT_CONFIG.beta, 0.1, 3),
    kdZeroAs: num('kdZeroAs', DEFAULT_CONFIG.kdZeroAs, 0.01, 100),
    zeroClickRate: num('zeroClickRate', DEFAULT_CONFIG.zeroClickRate, 0, 95),
    authority: num('authority', DEFAULT_CONFIG.authority, 0, 100),
    steepness: num('steepness', DEFAULT_CONFIG.steepness, 1, 50),
    minVolume: num('minVolume', DEFAULT_CONFIG.minVolume, 0),
    maxVolume: num('maxVolume', DEFAULT_CONFIG.maxVolume, 0),
    minKd: num('minKd', DEFAULT_CONFIG.minKd, 0, 100),
    maxKd: num('maxKd', DEFAULT_CONFIG.maxKd, 0, 100),
    minScore: num('minScore', DEFAULT_CONFIG.minScore, 0),
    limit: Math.max(1, Math.round(num('limit', DEFAULT_CONFIG.limit, 1, 10000))),
    query: String(merged.query || '').trim().toLowerCase(),
    sortBy: SORTABLE.has(merged.sortBy) ? merged.sortBy : DEFAULT_CONFIG.sortBy,
    sortDir
  };
}

export function mapRow(rawRow, config = {}) {
  const cfg = normalizeConfig(config);
  if (!rawRow || typeof rawRow !== 'object') {
    return { ok: false, reason: 'empty-row' };
  }

  const keyMap = new Map();
  Object.keys(rawRow).forEach((key) => {
    const normalized = normalizeHeader(key);
    if (normalized && !keyMap.has(normalized)) keyMap.set(normalized, key);
  });

  const pick = (field) => {
    for (const alias of FIELD_ALIASES[field]) {
      const original = keyMap.get(normalizeHeader(alias));
      if (original !== undefined) return rawRow[original];
    }
    return undefined;
  };

  const keyword = String(pick('keyword') ?? '').trim();
  const volume = toNumber(pick('volume'));
  const cpc = toNumber(pick('cpc'));
  let kd = toNumber(pick('kd'));

  if (!keyword) return { ok: false, reason: 'missing-keyword' };
  if (!Number.isFinite(volume) || volume < 0) return { ok: false, reason: 'bad-volume' };
  if (!Number.isFinite(cpc) || cpc < 0) return { ok: false, reason: 'bad-cpc' };
  if (!Number.isFinite(kd)) return { ok: false, reason: 'bad-kd' };

  kd = clamp(kd, 0, 100);

  const rawUrl = String(pick('url') ?? '').trim();
  const url = rawUrl || `https://www.google.com/search?q=${encodeURIComponent(keyword)}`;

  return { ok: true, row: { keyword, volume, kd, cpc, url } };
}

export function difficultyFactor(kd, config = {}) {
  const cfg = normalizeConfig(config);
  const safeKd = clamp(kd, 0, 100);

  if (cfg.model === 'classic') {
    return Math.max(cfg.kdZeroAs, safeKd);
  }

  if (cfg.model === 'authority') {
    const z = (safeKd - cfg.authority) / cfg.steepness;
    return 1 / (1 + Math.exp(clamp(z, -40, 40)));
  }

  return Math.pow(safeKd + cfg.k, cfg.beta);
}

export function calculateScore(input, config = {}) {
  const cfg = normalizeConfig(config);
  const volume = toNumber(input?.volume);
  const cpc = toNumber(input?.cpc);
  const kd = toNumber(input?.kd);

  if (![volume, cpc, kd].every(Number.isFinite) || volume < 0 || cpc < 0) {
    return { ok: false, reason: 'invalid-input' };
  }

  const safeKd = clamp(kd, 0, 100);
  const effectiveVolume = volume * (1 - cfg.zeroClickRate / 100);
  const trafficValue = effectiveVolume * cpc;
  const factor = difficultyFactor(safeKd, cfg);

  if (!Number.isFinite(factor) || factor <= 0) {
    return { ok: false, reason: 'invalid-factor' };
  }

  const score =
    cfg.model === 'authority'
      ? trafficValue * factor
      : trafficValue / factor;

  if (!Number.isFinite(score)) {
    return { ok: false, reason: 'invalid-score' };
  }

  return {
    ok: true,
    score,
    detail: {
      effectiveVolume,
      trafficValue,
      difficultyFactor: factor,
      model: cfg.model
    }
  };
}

export function applyFilters(rows, config = {}) {
  const cfg = normalizeConfig(config);
  return rows.filter((row) => {
    if (row.volume < cfg.minVolume || row.volume > cfg.maxVolume) return false;
    if (row.kd < cfg.minKd || row.kd > cfg.maxKd) return false;
    if (row.score < cfg.minScore) return false;
    if (cfg.query && !row.keyword.toLowerCase().includes(cfg.query)) return false;
    return true;
  });
}

export function sortRows(rows, sortBy = 'score', sortDir = 'desc') {
  const key = SORTABLE.has(sortBy) ? sortBy : 'score';
  const dir = String(sortDir).toLowerCase() === 'asc' ? 1 : -1;

  return [...rows].sort((a, b) => {
    const av = a[key];
    const bv = b[key];
    let cmp;
    if (key === 'keyword') cmp = String(av).localeCompare(String(bv));
    else cmp = toNumber(av) - toNumber(bv);
    if (!cmp && key !== 'keyword') cmp = String(a.keyword).localeCompare(String(b.keyword));
    return cmp * dir;
  });
}

export function processRows(rawRows = [], config = {}) {
  const cfg = normalizeConfig(config);
  const skippedReasons = {};
  const parsed = [];

  // 每次处理都从零开始，避免原项目重复导入累加旧数据的问题。
  for (const raw of rawRows) {
    const mapped = mapRow(raw, cfg);
    if (!mapped.ok) {
      skippedReasons[mapped.reason] = (skippedReasons[mapped.reason] || 0) + 1;
      continue;
    }

    const scored = calculateScore(mapped.row, cfg);
    if (!scored.ok) {
      skippedReasons[scored.reason] = (skippedReasons[scored.reason] || 0) + 1;
      continue;
    }

    if (scored.score <= 0) {
      skippedReasons['non-positive-score'] = (skippedReasons['non-positive-score'] || 0) + 1;
      continue;
    }

    parsed.push({ ...mapped.row, score: scored.score, detail: scored.detail });
  }

  const filtered = applyFilters(parsed, cfg);
  const sorted = sortRows(filtered, cfg.sortBy, cfg.sortDir);
  const rows = sorted.slice(0, cfg.limit);

  return {
    rows,
    total: rawRows.length,
    parsed: parsed.length,
    filtered: filtered.length,
    skipped: rawRows.length - parsed.length,
    skippedReasons,
    config: cfg
  };
}

export function exportRows(rows) {
  return rows.map((row, index) => ({
    序号: index + 1,
    关键词: row.keyword,
    搜索量: row.volume,
    KD: row.kd,
    'CPC(USD)': row.cpc,
    机会分: Number(row.score.toFixed(2)),
    URL: row.url
  }));
}
