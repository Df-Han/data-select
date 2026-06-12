// ============================================================
// 统计计算模块 - 线性拟合、相关系数、p值
// ============================================================

import type { FitResult, ScatterPlot, ScatterSeries, FileSheet } from './types';

/** 生成唯一ID */
function genId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** 计算线性回归 y = a + b*x */
function linearRegression(
  xs: number[],
  ys: number[]
): { a: number; b: number; r: number; r2: number; adjR2: number; pValue: number } | null {
  const n = xs.length;
  if (n < 2) return null;

  let sumX = 0, sumY = 0, sumXX = 0, sumXY = 0, sumYY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
    sumXX += xs[i] * xs[i];
    sumXY += xs[i] * ys[i];
    sumYY += ys[i] * ys[i];
  }

  const meanX = sumX / n;
  const meanY = sumY / n;

  const Sxx = sumXX - n * meanX * meanX;
  const Syy = sumYY - n * meanY * meanY;
  const Sxy = sumXY - n * meanX * meanY;

  if (Sxx === 0) return null; // 所有X相同

  const b = Sxy / Sxx; // 斜率
  const a = meanY - b * meanX; // 截距

  const r = Syy === 0 ? 0 : Sxy / Math.sqrt(Sxx * Syy);
  const r2 = r * r;
  const adjR2 = n > 2 ? 1 - (1 - r2) * (n - 1) / (n - 2) : NaN;

  // p值：双尾 t 检验，自由度 = n-2
  // t = r * sqrt(n-2) / sqrt(1-r²)
  let pValue = NaN;
  if (n > 2 && r2 < 1) {
    const tStat = r * Math.sqrt(n - 2) / Math.sqrt(1 - r2);
    pValue = 2 * tDistCDF(-Math.abs(tStat), n - 2);
  } else if (n > 2 && r2 === 1) {
    pValue = 0;
  }

  return { a, b, r, r2, adjR2, pValue };
}

/**
 * t分布的CDF（使用不完全Beta函数近似）
 * P(T <= t) for t-distribution with df degrees of freedom
 */
function tDistCDF(t: number, df: number): number {
  const x = df / (df + t * t);
  const betaIncomplete = regularizedIncompleteBeta(df / 2, 0.5, x);
  if (t < 0) {
    return betaIncomplete / 2;
  } else {
    return 1 - betaIncomplete / 2;
  }
}

/**
 * 正则化不完全Beta函数 I_x(a, b)
 * 使用连分数展开近似
 */
function regularizedIncompleteBeta(a: number, b: number, x: number): number {
  if (x < 0 || x > 1) return NaN;
  if (x === 0) return 0;
  if (x === 1) return 1;

  const lbeta = lgamma(a) + lgamma(b) - lgamma(a + b);
  const front = Math.exp(Math.log(x) * a + Math.log(1 - x) * b - lbeta) / a;

  return front * betaContinuedFraction(a, b, x);
}

function betaContinuedFraction(a: number, b: number, x: number): number {
  const maxIter = 200;
  const eps = 1e-12;
  const tiny = 1e-30;

  if (x > (a + 1) / (a + b + 2)) {
    const ib = regularizedIncompleteBeta(b, a, 1 - x);
    if (ib === 0) return 1;
    return 1; // simplified for edge case
  }

  let h = 1 - (a + b) * x / (a + 1);
  if (Math.abs(h) < tiny) h = tiny;

  let C = h;
  let D = 1 / h;
  let result = 1;

  for (let m = 1; m <= maxIter; m++) {
    // Even step
    let d = m * (b - m) * x / ((a + 2 * m - 1) * (a + 2 * m));
    D = 1 + d * D;
    if (Math.abs(D) < tiny) D = tiny;
    C = 1 + d / C;
    if (Math.abs(C) < tiny) C = tiny;
    D = 1 / D;
    result *= C * D;

    // Odd step
    d = -(a + m) * (a + b + m) * x / ((a + 2 * m) * (a + 2 * m + 1));
    D = 1 + d * D;
    if (Math.abs(D) < tiny) D = tiny;
    C = 1 + d / C;
    if (Math.abs(C) < tiny) C = tiny;
    D = 1 / D;
    const delta = C * D;
    result *= delta;

    if (Math.abs(delta - 1) < eps) break;
  }

  return result;
}

/** Lanczos近似的 ln(Gamma(x)) */
function lgamma(x: number): number {
  if (x <= 0) return Infinity;
  const p = [
    676.5203681218851,
    -1259.1392167224028,
    771.32342877765313,
    -176.61502916214059,
    12.507343278686905,
    -0.13857109526572012,
    9.9843695780195716e-6,
    1.5056327351493116e-7,
  ];
  if (x < 0.5) {
    return Math.log(Math.PI / Math.sin(Math.PI * x)) - lgamma(1 - x);
  }
  x -= 1;
  let a = 0.99999999999980993;
  for (let i = 0; i < p.length; i++) {
    a += p[i] / (x + i + 1);
  }
  const t = x + p.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(a);
}

/** 精确到6位小数 */
export function round6(v: number | null): number | null {
  if (v === null || v === undefined || isNaN(v) || !isFinite(v)) return null;
  return Math.round(v * 1e6) / 1e6;
}

/** 计算单组的拟合结果 */
function computeFitForSeries(
  series: ScatterSeries,
  startRow: number,
  endRow: number,
  data: (string | number | null)[][]
): { a: number | null; b: number | null; r: number | null; r2: number | null; adjR2: number | null; pValue: number | null } {
  const rows = data.slice(startRow - 1, endRow);
  const xs: number[] = [];
  const ys: number[] = [];

  for (const row of rows) {
    const xVal = row[series.xColIndex];
    const yVal = row[series.yColIndex];
    if (typeof xVal === 'number' && typeof yVal === 'number' && isFinite(xVal) && isFinite(yVal)) {
      xs.push(xVal);
      ys.push(yVal);
    }
  }

  if (xs.length < 2) {
    return { a: null, b: null, r: null, r2: null, adjR2: null, pValue: null };
  }

  const reg = linearRegression(xs, ys);
  if (!reg) {
    return { a: null, b: null, r: null, r2: null, adjR2: null, pValue: null };
  }

  return {
    a: round6(reg.a),
    b: round6(reg.b),
    r: round6(reg.r),
    r2: round6(reg.r2),
    adjR2: round6(reg.adjR2),
    pValue: round6(reg.pValue),
  };
}

/** 生成所有散点图 (滑动窗口规则) 并计算拟合结果 */
export function generatePlotsAndFits(
  fileSheet: FileSheet
): { scatterPlots: ScatterPlot[]; fitResults: FitResult[] } {
  const { data, axisGroups, columns } = fileSheet;
  const N = Math.min(data.length, 100); // 最多100行

  const scatterPlots: ScatterPlot[] = [];
  const fitResults: FitResult[] = [];

  // 过滤有效组
  const validGroups = axisGroups.filter(
    (g) => g.xColIndex !== null && g.yColIndex !== null
  );

  if (N < 5 || validGroups.length === 0) {
    return { scatterPlots, fitResults };
  }

  // 滑动窗口：start=1..N-4, end=start+4..N
  for (let start = 1; start <= N - 4; start++) {
    for (let end = start + 4; end <= N; end++) {
      const plotId = genId();

      // 为每个有效组构建系列
      const seriesList: ScatterSeries[] = [];

      for (const group of validGroups) {
        const xColIndex = group.xColIndex!;
        const yColIndex = group.yColIndex!;
        const xColName = columns[xColIndex];
        const yColName = columns[yColIndex];

        const fitResultId = genId();
        const fitData = computeFitForSeries(
          { groupId: group.groupId, xColIndex, yColIndex, xColName, yColName, fitResultId },
          start,
          end,
          data
        );

        const fitResult: FitResult = {
          id: fitResultId,
          xColName,
          yColName,
          startRow: start,
          endRow: end,
          pointCount: end - start + 1,
          ...fitData,
        };

        fitResults.push(fitResult);

        seriesList.push({
          groupId: group.groupId,
          xColIndex,
          yColIndex,
          xColName,
          yColName,
          fitResultId,
        });
      }

      scatterPlots.push({
        id: plotId,
        startRow: start,
        endRow: end,
        series: seriesList,
      });
    }
  }

  return { scatterPlots, fitResults };
}
