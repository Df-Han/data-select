// ============================================================
// 单个散点图组件 - 使用 Canvas 绘制（支持多组系列）
// ============================================================

import React, { useRef, useEffect, useCallback } from 'react';
import type { ScatterPlot } from '../types';
import type { ThemeDefinition } from '../types';
import { CHART_COLORS } from '../themes';

interface SingleScatterChartProps {
  plot: ScatterPlot;
  data: (string | number | null)[][];
  isSelected: boolean;
  selectedFitResultId: string | null;
  colors: ThemeDefinition['light'];
  width: number;
  height: number;
}

interface Point {
  x: number;
  y: number;
  rowIdx: number;
}

export const SingleScatterChart: React.FC<SingleScatterChartProps> = ({
  plot,
  data,
  isSelected,
  selectedFitResultId,
  colors,
  width,
  height,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tooltip, setTooltip] = React.useState<{ x: number; y: number; text: string } | null>(null);

  // 为每个系列准备数据点
  const seriesData = plot.series.map((s, si) => {
    const pts: Point[] = [];
    for (let i = plot.startRow - 1; i < plot.endRow; i++) {
      const row = data[i];
      if (!row) continue;
      const xv = row[s.xColIndex];
      const yv = row[s.yColIndex];
      if (typeof xv === 'number' && typeof yv === 'number' && isFinite(xv) && isFinite(yv)) {
        pts.push({ x: xv, y: yv, rowIdx: i + 1 });
      }
    }
    return {
      series: s,
      points: pts,
      color: CHART_COLORS[si % CHART_COLORS.length],
      isHighlighted: s.fitResultId === selectedFitResultId,
    };
  });

  // 计算整体范围（所有组并集）
  const allXVals = seriesData.flatMap((sd) => sd.points.map((p) => p.x));
  const allYVals = seriesData.flatMap((sd) => sd.points.map((p) => p.y));

  const xMin = allXVals.length > 0 ? Math.min(...allXVals) : 0;
  const xMax = allXVals.length > 0 ? Math.max(...allXVals) : 1;
  const yMin = allYVals.length > 0 ? Math.min(...allYVals) : 0;
  const yMax = allYVals.length > 0 ? Math.max(...allYVals) : 1;

  const xRange = xMax - xMin || 1;
  const yRange = yMax - yMin || 1;
  const xPad = xRange * 0.08;
  const yPad = yRange * 0.08;

  const xLo = xMin - xPad;
  const xHi = xMax + xPad;
  const yLo = yMin - yPad;
  const yHi = yMax + yPad;

  // 绘图区域边距
  const marginL = 52, marginR = 12, marginT = 28, marginB = 38;
  const plotW = width - marginL - marginR;
  const plotH = height - marginT - marginB;

  const toCanvasX = (v: number) => marginL + ((v - xLo) / (xHi - xLo)) * plotW;
  const toCanvasY = (v: number) => marginT + plotH - ((v - yLo) / (yHi - yLo)) * plotH;

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || plotW <= 0 || plotH <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    // 背景
    ctx.fillStyle = colors.surface;
    ctx.fillRect(0, 0, width, height);

    // 网格线
    const tickCount = 5;
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 0.5;
    ctx.setLineDash([3, 3]);

    for (let i = 0; i <= tickCount; i++) {
      const xv = xLo + (i / tickCount) * (xHi - xLo);
      const cx = toCanvasX(xv);
      ctx.beginPath();
      ctx.moveTo(cx, marginT);
      ctx.lineTo(cx, marginT + plotH);
      ctx.stroke();
    }
    for (let i = 0; i <= tickCount; i++) {
      const yv = yLo + (i / tickCount) * (yHi - yLo);
      const cy = toCanvasY(yv);
      ctx.beginPath();
      ctx.moveTo(marginL, cy);
      ctx.lineTo(marginL + plotW, cy);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // 四边框
    ctx.strokeStyle = colors.text;
    ctx.lineWidth = 1;
    ctx.strokeRect(marginL, marginT, plotW, plotH);

    // 刻度标签字体大小
    const fontSize = Math.max(8, Math.min(11, width / 38));
    ctx.font = `${fontSize}px sans-serif`;

    // X轴刻度和标签
    ctx.textAlign = 'center';
    for (let i = 0; i <= tickCount; i++) {
      const xv = xLo + (i / tickCount) * (xHi - xLo);
      const cx = toCanvasX(xv);
      // 下轴刻度
      ctx.strokeStyle = colors.text;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx, marginT + plotH);
      ctx.lineTo(cx, marginT + plotH + 4);
      ctx.stroke();
      // 上轴刻度
      ctx.beginPath();
      ctx.moveTo(cx, marginT);
      ctx.lineTo(cx, marginT - 4);
      ctx.stroke();
      // 标签
      ctx.fillStyle = colors.textMuted;
      ctx.fillText(formatNum(xv), cx, marginT + plotH + fontSize + 4);
    }

    // Y轴刻度和标签
    ctx.textAlign = 'right';
    for (let i = 0; i <= tickCount; i++) {
      const yv = yLo + (i / tickCount) * (yHi - yLo);
      const cy = toCanvasY(yv);
      // 左轴刻度
      ctx.strokeStyle = colors.text;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(marginL, cy);
      ctx.lineTo(marginL - 4, cy);
      ctx.stroke();
      // 右轴刻度
      ctx.beginPath();
      ctx.moveTo(marginL + plotW, cy);
      ctx.lineTo(marginL + plotW + 4, cy);
      ctx.stroke();
      // 标签
      ctx.fillStyle = colors.textMuted;
      ctx.fillText(formatNum(yv), marginL - 6, cy + fontSize / 3);
    }

    // 绘制散点（按系列）
    seriesData.forEach((sd) => {
      const radius = isSelected || sd.isHighlighted ? 5 : 4;
      sd.points.forEach((p) => {
        const cx = toCanvasX(p.x);
        const cy = toCanvasY(p.y);
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = sd.color;
        ctx.fill();
        if (sd.isHighlighted) {
          ctx.strokeStyle = '#FFFFFF';
          ctx.lineWidth = 2;
          ctx.stroke();
          // 外圈
          ctx.beginPath();
          ctx.arc(cx, cy, radius + 2, 0, Math.PI * 2);
          ctx.strokeStyle = sd.color;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      });
    });

    // 图例（左上角）
    const legendY = marginT + 6;
    let legendX = marginL + 4;
    ctx.font = `${Math.max(8, fontSize - 1)}px sans-serif`;
    ctx.textAlign = 'left';

    seriesData.forEach((sd) => {
      const label = `${sd.series.xColName} vs ${sd.series.yColName}`;
      const shortLabel = label.length > 28 ? label.slice(0, 26) + '…' : label;
      ctx.fillStyle = sd.color;
      ctx.fillRect(legendX, legendY, 8, 8);
      ctx.fillStyle = colors.text;
      ctx.fillText(shortLabel, legendX + 11, legendY + 8);
      legendX += ctx.measureText(shortLabel).width + 24;
    });

    // 标题（顶部）
    ctx.textAlign = 'center';
    ctx.fillStyle = colors.textMuted;
    ctx.font = `${Math.max(8, fontSize - 1)}px sans-serif`;
    ctx.fillText(
      `行 ${plot.startRow}–${plot.endRow}（${plot.endRow - plot.startRow + 1} 点）`,
      marginL + plotW / 2,
      marginT - 8
    );

  }, [width, height, seriesData, isSelected, colors, xLo, xHi, yLo, yHi, plot, plotW, plotH, marginL, marginR, marginT, marginB]);

  useEffect(() => {
    draw();
  }, [draw]);

  // 鼠标悬停 tooltip
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    let found = false;
    for (const sd of seriesData) {
      for (const p of sd.points) {
        const cx = toCanvasX(p.x);
        const cy = toCanvasY(p.y);
        if (Math.hypot(mx - cx, my - cy) < 8) {
          setTooltip({
            x: mx,
            y: my - 10,
            text: `行: ${p.rowIdx}\n${sd.series.xColName}: ${p.x}\n${sd.series.yColName}: ${p.y}`,
          });
          found = true;
          break;
        }
      }
      if (found) break;
    }
    if (!found) setTooltip(null);
  };

  return (
    <div style={{ position: 'relative', width, height }}>
      <canvas
        ref={canvasRef}
        style={{
          display: 'block',
          borderRadius: 4,
          border: isSelected
            ? `2px solid ${colors.accent}`
            : `1px solid ${colors.border}`,
        }}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setTooltip(null)}
      />
      {tooltip && (
        <div
          style={{
            position: 'absolute',
            left: Math.min(tooltip.x + 10, width - 140),
            top: Math.max(tooltip.y - 40, 0),
            background: 'rgba(0,0,0,0.85)',
            color: '#fff',
            padding: '5px 9px',
            borderRadius: 5,
            fontSize: 11,
            pointerEvents: 'none',
            whiteSpace: 'pre',
            zIndex: 100,
            boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
          }}
        >
          {tooltip.text}
        </div>
      )}
    </div>
  );
};

function formatNum(v: number): string {
  if (Math.abs(v) >= 10000 || (Math.abs(v) < 0.001 && v !== 0)) {
    return v.toExponential(2);
  }
  const s = v.toPrecision(4);
  return parseFloat(s).toString();
}
