# Corecraft ROI Calculator

本地运行的 SEO 关键词机会分计算器。导入 Excel / CSV，按 **搜索量 × 商业价值 × 竞争难度** 批量计算并排序。

输出为 **关键词机会分（Opportunity Score）**，不是财务投资回报率；未计入成本、转化率、毛利、排名点击率与时间成本。

## 基本原理

关键词优先级由三个量决定：

- **Volume**：搜索量，代表需求规模。
- **CPC**：单次点击成本，代表流量商业价值。
- **KD**：关键词难度（0–100），代表排名竞争成本。

```text
机会分 = 需求规模 × 流量价值 ÷ 竞争成本
```

搜索量大、CPC 高、KD 低的词得分更高；KD 越高，得分越低。

## 评分模型

| 模型 | 公式 | 参数 |
|---|---|---|
| Robust（默认） | `V' × CPC ÷ (KD + k)^β` | `k=5`, `β=1` |
| Classic | `V' × CPC ÷ max(KD, kdZeroAs)` | `kdZeroAs=1` |
| Authority | `V' × CPC × P(rank | KD, A)` | `A=35`, `steepness=12` |

```text
V' = Volume × (1 - zeroClickRate)
```

- `k`：难度平滑项，避免 KD=1 得分爆炸。
- `β`：难度指数，`<1` 更温和，`>1` 更严厉。
- `kdZeroAs`：Classic 模型下 KD=0 的替代除数。
- `A`：站点权重；`A≈KD` 时排名概率约 50%。
- `steepness`：Authority 曲线分界陡峭度。

## 实现内容

- 纯前端静态页面，无后端、无构建步骤。
- Excel / CSV 在浏览器本地解析，不上传文件。
- SheetJS 内置在 `vendor/`，不依赖 CDN。
- 支持中英文表头、`$`、千分位逗号、`%` 等格式。
- 自动跳过无法解析的行并统计原因。
- 支持 KD / Volume / 机会分筛选、关键词搜索、列排序。
- 结果可导出为 xlsx 或 csv。
- 每次导入从零构建结果，不累积旧数据。
- 11 个 Node 原生测试覆盖核心计算逻辑。

## 输入列

列名中的大小写、空格、下划线、`()` 差异自动忽略：

| 字段 | 支持示例 |
|---|---|
| Keyword | `Keyword` / `关键词` / `核心词` |
| Volume | `Volume` / `Search Volume` / `搜索量` / `月搜索量` |
| KD | `Keyword Difficulty` / `KD` / `关键词难度` / `优化难度` |
| CPC | `CPC (USD)` / `CPC` / `点击成本` / `单次点击成本` |
| URL（可选） | `URL` / `Link`；缺失时自动生成 Google 搜索链接 |

数值支持 `$3.11`、`1,234`、`12%` 等格式。

## 本地运行

```bash
npm run serve
# http://localhost:8000

npm test
npm run sample
```

## GitHub Pages 部署

仓库：<https://github.com/corecraft-io/roi>  
站点：<https://corecraft-io.github.io/roi/>

1. 推送 `main` 分支。
2. `Settings → Pages → Build and deployment`。
3. Source 选择 **GitHub Actions**。
4. `.github/workflows/pages.yml` 自动部署。

`.nojekyll` 已包含，避免 Jekyll 处理 `vendor/` 目录。

## 目录

```text
index.html                 页面结构
styles.css                 样式
app.js                     文件上传、交互、渲染、导出
scoring.js                 纯计算逻辑
vendor/xlsx.full.min.js    SheetJS（本地，无 CDN）
examples/                  示例输入
tests/scoring.test.js      单元测试
scripts/make-sample.cjs    示例生成脚本
.github/workflows/pages.yml Pages 部署
```

## 许可

MIT（见 `LICENSE`）。SheetJS 见其自带许可声明。
