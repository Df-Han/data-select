// ============================================================
// 散点图面板组件 - 虚拟滚动渲染大量散点图
// ============================================================

import React, { useRef, useState, useEffect, useMemo } from 'react';
import type { FileSheet } from '../types';
import type { ThemeDefinition } from '../types';
import { CHART_COLORS } from '../themes';
import { SingleScatterChart } from './SingleScatterChart';

interface ScatterPanelProps {
  fileSheet: FileSheet;
  selectedFitRowId: string | null;
  onHighlightRows: (rows: [number, number] | null) => void;
  colors: ThemeDefinition['light'];
}

const CHART_HEIGHT = 320;
const CHART_WIDTH_MIN = 320;

export const ScatterPanel: React.FC<ScatterPanelProps> = ({
  fileSheet,
  selectedFitRowId,
  onHighlightRows,
  colors,
}) => {
  const { scatterPlots } = fileSheet;
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerWidth, setContainerWidth] = useState(600);
  const [scrollTop, setScrollTop] = useState(0);
  const [containerHeight, setContainerHeight] = useState(400);

  // 当选中fit行变化时，滚动到对应图表
  useEffect(() => {
    if (!selectedFitRowId || !containerRef.current) return;
    const idx = scatterPlots.findIndex((p) =>
      p.series.some((s) => s.fitResultId === selectedFitRowId)
    );
    if (idx < 0) return;
    const cols = Math.max(1, Math.floor(containerWidth / CHART_WIDTH_MIN));
    const row = Math.floor(idx / cols);
    const targetScrollTop = row * CHART_HEIGHT;
    containerRef.current.scrollTo({ top: targetScrollTop, behavior: 'smooth' });
  }, [selectedFitRowId, scatterPlots, containerWidth]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const entry = entries[0];
      setContainerWidth(entry.contentRect.width);
      setContainerHeight(entry.contentRect.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // 计算每行放几个图
  const cols = Math.max(1, Math.floor(containerWidth / CHART_WIDTH_MIN));
  const rows = Math.ceil(scatterPlots.length / cols);
  const totalHeight = rows * CHART_HEIGHT;

  // 虚拟滚动：计算可见行（加缓冲）
  const startRow = Math.max(0, Math.floor(scrollTop / CHART_HEIGHT) - 1);
  const endRow = Math.min(rows - 1, Math.ceil((scrollTop + containerHeight) / CHART_HEIGHT) + 1);

  const visiblePlots = useMemo(() => {
    const result: { plot: typeof scatterPlots[0]; index: number }[] = [];
    for (let r = startRow; r <= endRow; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (idx < scatterPlots.length) {
          result.push({ plot: scatterPlots[idx], index: idx });
        }
      }
    }
    return result;
  }, [startRow, endRow, cols, scatterPlots]);

  // 获取组颜色映射（按 groupId）
  const groupColorMap = useMemo(() => {
    const map = new Map<number, string>();
    const groupIds = Array.from(new Set(
      scatterPlots.flatMap((p) => p.series.map((s) => s.groupId))
    ));
    groupIds.forEach((gid, i) => {
      map.set(gid, CHART_COLORS[i % CHART_COLORS.length]);
    });
    return map;
  }, [scatterPlots]);

  // 图例（按组）
  const groupLegend = useMemo(() => {
    const map = new Map<number, string>();
    scatterPlots.forEach((p) => {
      p.series.forEach((s) => {
        if (!map.has(s.groupId)) {
          map.set(s.groupId, `${s.xColName} vs ${s.yColName}`);
        }
      });
    });
    return map;
  }, [scatterPlots]);

  if (!fileSheet.computed) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: '100%', color: colors.textMuted, fontSize: 13,
        flexDirection: 'column', gap: 8,
      }}>
        <span style={{ fontSize: 32 }}>📊</span>
        <span>请在上方设置 X/Y 轴后点击"确定"生成散点图</span>
      </div>
    );
  }

  if (scatterPlots.length === 0) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: '100%', color: colors.textMuted, fontSize: 13,
      }}>
        数据行数不足5行，无法生成散点图（当前 {fileSheet.data.length} 行）
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* 统计信息和图例 */}
      <div style={{
        padding: '4px 10px',
        borderBottom: `1px solid ${colors.border}`,
        fontSize: 11,
        color: colors.textMuted,
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        flexWrap: 'wrap',
        background: colors.tableStripe,
      }}>
        <span>共 <strong>{scatterPlots.length}</strong> 张散点图（虚拟滚动渲染）</span>
        {Array.from(groupLegend.entries()).map(([gid, name]) => (
          <span key={gid} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span style={{
              width: 10, height: 10, borderRadius: '50%',
              background: groupColorMap.get(gid),
              display: 'inline-block',
            }} />
            <span>组{gid}: {name}</span>
          </span>
        ))}
      </div>

      {/* 虚拟滚动容器 */}
      <div
        ref={containerRef}
        style={{ flex: 1, overflow: 'auto', position: 'relative', minHeight: 0 }}
        onScroll={(e) => setScrollTop((e.target as HTMLDivElement).scrollTop)}
      >
        {/* 占位撑开总高度 */}
        <div style={{ height: totalHeight, position: 'relative' }}>
          {visiblePlots.map(({ plot, index }) => {
            const row = Math.floor(index / cols);
            const col = index % cols;
            const chartWidth = containerWidth / cols;
            const isSelected = plot.series.some((s) => s.fitResultId === selectedFitRowId);

            return (
              <div
                key={plot.id}
                style={{
                  position: 'absolute',
                  left: col * chartWidth,
                  top: row * CHART_HEIGHT,
                  width: chartWidth,
                  height: CHART_HEIGHT,
                  padding: 4,
                  boxSizing: 'border-box',
                }}
                onClick={() => {
                  onHighlightRows([plot.startRow, plot.endRow]);
                }}
              >
                <SingleScatterChart
                  plot={plot}
                  data={fileSheet.data}
                  isSelected={isSelected}
                  selectedFitResultId={selectedFitRowId}
                  colors={colors}
                  width={chartWidth - 8}
                  height={CHART_HEIGHT - 8}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
