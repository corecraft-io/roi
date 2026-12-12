import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CONFIG,
  toNumber,
  mapRow,
  calculateScore,
  difficultyFactor,
  processRows,
  sortRows,
  exportRows
} from '../scoring.js';

const sample = [
  { Keyword: 'transformers i', Volume: 246000, 'Keyword Difficulty': 25, 'CPC (USD)': 3.11 },
  { Keyword: 'transformer rental', Volume: 480, 'Keyword Difficulty': 1, 'CPC (USD)': 2.93 },
  { Keyword: 'low kd zero', Volume: 1000, 'Keyword Difficulty': 0, 'CPC (USD)': 1.00 }
];

test('toNumber 处理货币、千分位、百分号与脏字符串', () => {
  assert.equal(toNumber('$1,234.50'), 1234.5);
  assert.equal(toNumber(' 12% '), 12);
  assert.equal(toNumber('0.80-1.20'), 0.8);
  assert.ok(Number.isNaN(toNumber('abc')));
  assert.ok(Number.isNaN(toNumber(null)));
});

test('mapRow 兼容英文与中文表头，并生成 Google 搜索链接', () => {
  const result = mapRow({
    关键词: 'pdf compressor',
    月搜索量: '8,100',
    关键词难度: '38',
    点击成本: '$0.90'
  });
  assert.equal(result.ok, true);
  assert.equal(result.row.keyword, 'pdf compressor');
  assert.equal(result.row.volume, 8100);
  assert.equal(result.row.kd, 38);
  assert.equal(result.row.cpc, 0.9);
  assert.equal(result.row.url, 'https://www.google.com/search?q=pdf%20compressor');
});

test('classic 模型按基础反比公式计算', () => {
  const result = calculateScore({ volume: 246000, cpc: 3.11, kd: 25 }, { model: 'classic' });
  assert.equal(result.ok, true);
  assert.ok(Math.abs(result.score - 30602.4) < 0.001);
});

test('robust 模型平滑难度，KD=0 不再被丢弃', () => {
  const result = calculateScore({ volume: 1000, cpc: 1, kd: 0 }, { model: 'robust', k: 5, beta: 1 });
  assert.equal(result.ok, true);
  assert.equal(result.score, 200);

  const classic = calculateScore({ volume: 1000, cpc: 1, kd: 0 }, { model: 'classic', kdZeroAs: 1 });
  assert.equal(classic.score, 1000);
});

test('authority 模型为 S 型排名概率，站点权重越高得分越高', () => {
  const low = difficultyFactor(40, { model: 'authority', authority: 20, steepness: 10 });
  const high = difficultyFactor(40, { model: 'authority', authority: 60, steepness: 10 });
  assert.ok(high > low);
  assert.ok(Math.abs(difficultyFactor(60, { model: 'authority', authority: 60, steepness: 10 }) - 0.5) < 1e-9);
});

test('零点击折扣按比例下调有效流量', () => {
  const base = calculateScore({ volume: 10000, cpc: 2, kd: 20 }, { model: 'robust', k: 0, beta: 1 });
  const discounted = calculateScore({ volume: 10000, cpc: 2, kd: 20 }, { model: 'robust', k: 0, beta: 1, zeroClickRate: 30 });
  assert.ok(Math.abs(discounted.score / base.score - 0.7) < 1e-9);
});

test('processRows 重复调用不会累加旧数据', () => {
  const first = processRows(sample, { model: 'robust', k: 5, beta: 1 });
  const second = processRows(sample, { model: 'robust', k: 5, beta: 1 });
  assert.equal(first.rows.length, 3);
  assert.equal(second.rows.length, 3);
  assert.equal(first.total, second.total);
});

test('processRows 记录跳过原因并应用筛选', () => {
  const rows = [
    ...sample,
    { Keyword: '', Volume: 10, 'Keyword Difficulty': 5, 'CPC (USD)': 1 },
    { Keyword: 'bad cpc', Volume: 10, 'Keyword Difficulty': 5, 'CPC (USD)': 'n/a' }
  ];
  const result = processRows(rows, { model: 'robust', k: 5, beta: 1, minKd: 10 });
  assert.equal(result.total, 5);
  assert.equal(result.skipped, 2);
  assert.equal(result.skippedReasons['missing-keyword'], 1);
  assert.equal(result.skippedReasons['bad-cpc'], 1);
  assert.ok(result.rows.every((row) => row.kd >= 10));
});

test('sortRows 支持升序与降序且不修改原数组', () => {
  const rows = [
    { keyword: 'b', score: 10 },
    { keyword: 'a', score: 30 }
  ];
  const desc = sortRows(rows, 'score', 'desc');
  const asc = sortRows(rows, 'score', 'asc');
  assert.deepEqual(desc.map((r) => r.keyword), ['a', 'b']);
  assert.deepEqual(asc.map((r) => r.keyword), ['b', 'a']);
  assert.deepEqual(rows.map((r) => r.keyword), ['b', 'a']);
});

test('exportRows 输出中文列与两位小数机会分', () => {
  const rows = [{ keyword: 'test', volume: 100, kd: 5, cpc: 1.5, score: 12.345, url: 'u' }];
  const exported = exportRows(rows)[0];
  assert.equal(exported.关键词, 'test');
  assert.equal(exported.机会分, 12.35);
  assert.equal(exported['CPC(USD)'], 1.5);
});

test('默认配置是可用的', () => {
  assert.equal(DEFAULT_CONFIG.model, 'robust');
  assert.equal(DEFAULT_CONFIG.k, 5);
  assert.equal(DEFAULT_CONFIG.sortBy, 'score');
});
