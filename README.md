# Corecraft ROI Calculator

本地优先的 SEO 关键词机会分计算器。导入 Semrush（或同类工具）导出的 Excel / CSV，按 **搜索量 × 商业价值 × 竞争难度** 批量计算并排序。

> 名称沿用 ROI，但输出的是 **关键词机会分（Opportunity Score）**，不是财务投资回报率。未计入内容成本、转化率、毛利、排名位置点击率与时间成本。

## 与原始项目的差异

原项目：`Kunsect/roi-calculator`（Nuxt 2 / Vue 2，`Volume × CPC ÷ KD`）。

本仓库重写为纯静态站点，主要改进：

| 原项目问题 | 本仓库处理 |
|---|---|
| 重复导入累加旧数据 | 每次处理从零构建结果 |
| KD=0 直接丢弃 | Robust 用 `(KD + k)^β`，Classic 可设 `kdZeroAs` |
| `1/KD` 过度放大低 KD | 可调 `k` / `β`，另提供 S 型 Authority 模型 |
| 无零点击调整 | 提供零点击折扣滑杆 |
| 强依赖英文表头 | 兼容英文 / 中文常见表头与 `$` / 千分位 / `%` |
| 无校验、无测试 | 跳过原因统计 + 11 个 Node 原生测试 |
| Nuxt 2 静态构建 | 零构建纯静态，直接部署 GitHub Pages |

## 评分模型

| 模型 | 公式 | 适用场景 |
|---|---|---|
| Robust（默认） | `V' × CPC ÷ (KD + k)^β` | 通用初筛；`k=5, β=1` 默认 |
| Classic | `V' × CPC ÷ max(KD, kdZeroAs)` | 复现原项目 / 哥飞 KDRoi |
| Authority | `V' × CPC × P(rank | KD, A)` | 按自己站点权重校准；P 为 logistic S 曲线 |

其中 `V' = Volume × (1 - zeroClickRate)`，有效搜索量。

参数含义：

- `k`：难度平滑项，避免 KD=1 得分爆炸。
- `β`：难度指数，`<1` 更温和，`>1` 更严厉。
- `kdZeroAs`：Classic 模型下 KD=0 的替代除数。
- `A`：站点权重；`A≈KD` 时排名概率约 50%。
- `steepness`：Authority 曲线的分界陡峭度。

## 输入列

支持以下列名（大小写、空格、下划线、`()` 差异自动忽略）：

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
cd /Users/robin/workspace/corecraft-io/roi
npm run serve
# 打开 http://localhost:8000
```

或直接双击 `index.html`（示例数据内置 fallback；部分浏览器会阻止 `fetch` 本地 xlsx，此时用上面的本地服务）。

测试：

```bash
npm test
```

重新生成示例 Excel：

```bash
npm run sample
```

## GitHub Pages 部署

仓库：`https://github.com/corecraft-io/roi`

### 方式 A：GitHub Actions（已配置）

1. 推送 `main` 分支。
2. 仓库 `Settings → Pages → Build and deployment`。
3. Source 选择 **GitHub Actions**。
4. workflow `.github/workflows/pages.yml` 会自动部署。

访问地址：<https://corecraft-io.github.io/roi/>

### 方式 B：分支直出

1. `Settings → Pages → Build and deployment`。
2. Source 选择 **Deploy from a branch**，分支 `main` / 目录 `/ (root)`。
3. 保存后等待部署。

`.nojekyll` 已包含，避免 Jekyll 处理 `vendor/` 等目录。

自定义域名：在仓库根目录添加 `CNAME`，内容为域名，例如 `roi.corecraft.io`；同时在域名 DNS 配置 CNAME 指向 `corecraft-io.github.io`。

## 目录

```text
index.html                 页面结构
styles.css                 样式
app.js                     文件上传、交互、渲染、导出
scoring.js                 纯计算逻辑（可被 Node 测试复用）
vendor/xlsx.full.min.js    SheetJS 0.20.3（本地，无 CDN）
examples/                  示例输入
tests/scoring.test.js      单元测试
scripts/make-sample.cjs    示例生成脚本
.github/workflows/pages.yml GitHub Pages 部署
```

## 许可

MIT（见 `LICENSE`）。SheetJS 见其自带许可声明。
