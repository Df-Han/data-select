// ============================================================
// 主应用组件 - 三栏布局 + 拖拽调整大小
// ============================================================

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { useTheme } from './useTheme';
import { THEMES } from './themes';
import type { FileSheet } from './types';
import { LeftPanel } from './components/LeftPanel';
import { DataPreview } from './components/DataPreview';
import { ScatterPanel } from './components/ScatterPanel';
import { RightPanel } from './components/RightPanel';
import { generatePlotsAndFits } from './statistics';

export default function App() {
  const { themeId, setThemeId, darkMode, toggleDarkMode, colors, allThemes } = useTheme();
  const [fileSheets, setFileSheets] = useState<FileSheet[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showThemePanel, setShowThemePanel] = useState(false);

  // 高亮行（中间表格）
  const [highlightRows, setHighlightRows] = useState<[number, number] | null>(null);

  // 布局：三栏宽度比例 (left%, right%)，中间自动
  const [leftWidth, setLeftWidth] = useState(20); // percent
  const [rightWidth, setRightWidth] = useState(30); // percent

  // 中间栏上下分割比例
  const [topRatio, setTopRatio] = useState(0.45); // 上半部分占中间栏高度的比例

  // 拖拽状态
  const isDraggingLR = useRef<'left' | 'right' | null>(null);
  const isDraggingUD = useRef(false);
  const dragStartX = useRef(0);
  const dragStartLeftWidth = useRef(leftWidth);
  const dragStartRightWidth = useRef(rightWidth);
  const dragStartY = useRef(0);
  const dragStartTopRatio = useRef(topRatio);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedSheet = fileSheets.find((f) => f.id === selectedId) || null;
  const selectedFitRowId = selectedSheet?.selectedFitRowId || null;

  /** 添加文件 */
  const handleAdd = useCallback((sheets: FileSheet[]) => {
    setFileSheets((prev) => [...prev, ...sheets]);
    if (sheets.length > 0) setSelectedId(sheets[0].id);
  }, []);

  /** 删除文件 */
  const handleDelete = useCallback((ids: string[]) => {
    setFileSheets((prev) => prev.filter((f) => !ids.includes(f.id)));
    setSelectedId((prev) => {
      if (prev && ids.includes(prev)) return null;
      return prev;
    });
    setHighlightRows(null);
  }, []);

  /** 更新单个 FileSheet */
  const updateSheet = useCallback((id: string, updates: Partial<FileSheet>) => {
    setFileSheets((prev) =>
      prev.map((f) => (f.id === id ? { ...f, ...updates } : f))
    );
  }, []);

  /** 处理"确定"按钮 - 触发散点图和拟合结果生成 */
  const handleConfirm = useCallback(async () => {
    if (!selectedSheet) return;
    const validGroups = selectedSheet.axisGroups.filter(
      (g) => g.xColIndex !== null && g.yColIndex !== null
    );
    if (validGroups.length === 0) {
      setError('请至少设置一组完整的X轴和Y轴列');
      return;
    }

    setLoading(true);

    // 使用 setTimeout 让UI先更新显示loading
    setTimeout(() => {
      const { scatterPlots, fitResults } = generatePlotsAndFits(selectedSheet);
      updateSheet(selectedSheet.id, {
        scatterPlots,
        fitResults,
        computed: true,
        selectedFitRowId: null,
        filterConfig: {},
        sortConfig: null,
      });
      setHighlightRows(null);
      setLoading(false);
    }, 50);
  }, [selectedSheet, updateSheet]);

  /** 点击右侧栏行 - rowId 是 FitResult.id */
  const handleSelectFitRow = useCallback((rowId: string | null) => {
    if (!selectedSheet) return;
    updateSheet(selectedSheet.id, { selectedFitRowId: rowId });

    if (rowId) {
      // 通过 fitResultId 找到对应的 ScatterPlot
      const plot = selectedSheet.scatterPlots.find((p) =>
        p.series.some((s) => s.fitResultId === rowId)
      );
      if (plot) {
        setHighlightRows([plot.startRow, plot.endRow]);
      }
    } else {
      setHighlightRows(null);
    }
  }, [selectedSheet, updateSheet]);

  // ======= 拖拽分隔条 =======
  const handleMouseDownLR = (side: 'left' | 'right') => (e: React.MouseEvent) => {
    isDraggingLR.current = side;
    dragStartX.current = e.clientX;
    dragStartLeftWidth.current = leftWidth;
    dragStartRightWidth.current = rightWidth;
    e.preventDefault();
  };

  const handleMouseDownUD = (e: React.MouseEvent) => {
    isDraggingUD.current = true;
    dragStartY.current = e.clientY;
    dragStartTopRatio.current = topRatio;
    e.preventDefault();
  };

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (isDraggingLR.current && containerRef.current) {
        const totalW = containerRef.current.offsetWidth;
        const dx = e.clientX - dragStartX.current;
        const dPct = (dx / totalW) * 100;

        if (isDraggingLR.current === 'left') {
          const newLeft = Math.max(10, Math.min(35, dragStartLeftWidth.current + dPct));
          setLeftWidth(newLeft);
        } else {
          const newRight = Math.max(15, Math.min(40, dragStartRightWidth.current - dPct));
          setRightWidth(newRight);
        }
      }

      if (isDraggingUD.current && containerRef.current) {
        const totalH = containerRef.current.offsetHeight - 50; // subtract header
        const dy = e.clientY - dragStartY.current;
        const dRatio = dy / totalH;
        const newRatio = Math.max(0.2, Math.min(0.8, dragStartTopRatio.current + dRatio));
        setTopRatio(newRatio);
      }
    };

    const handleMouseUp = () => {
      isDraggingLR.current = null;
      isDraggingUD.current = false;
    };

    document.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, []);

  const middleWidth = 100 - leftWidth - rightWidth;

  return (
    <div
      ref={containerRef}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        width: '100vw',
        background: colors.bg,
        color: colors.text,
        fontFamily: "'Segoe UI', system-ui, sans-serif",
        overflow: 'hidden',
      }}
    >
      {/* ===== 顶部导航栏 ===== */}
      <header style={{
        height: 48,
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        padding: '0 16px',
        borderBottom: `1px solid ${colors.border}`,
        background: colors.surface,
        gap: 12,
        zIndex: 100,
      }}>
        <span style={{ fontWeight: 700, fontSize: 15, color: colors.accent, marginRight: 8 }}>
          📊 数据分析工具
        </span>

        {/* 主题选择 */}
        <div style={{ position: 'relative' }}>
          <button
            onClick={() => setShowThemePanel(!showThemePanel)}
            style={{
              padding: '4px 12px',
              border: `1px solid ${colors.border}`,
              borderRadius: 4,
              background: colors.accent,
              color: colors.accentText,
              cursor: 'pointer',
              fontSize: 12,
              fontWeight: 600,
            }}
          >
            🎨 {allThemes.find((t) => t.id === themeId)?.name || '主题'}
          </button>
          {showThemePanel && (
            <ThemePanel
              currentThemeId={themeId}
              onSelect={(id) => { setThemeId(id); setShowThemePanel(false); }}
              onClose={() => setShowThemePanel(false)}
              colors={colors}
            />
          )}
        </div>

        {/* 明暗模式切换 */}
        <button
          onClick={toggleDarkMode}
          style={{
            padding: '4px 12px',
            border: `1px solid ${colors.border}`,
            borderRadius: 4,
            background: colors.surface,
            color: colors.text,
            cursor: 'pointer',
            fontSize: 12,
            fontWeight: 600,
          }}
        >
          {darkMode === 'light' ? '🌙 深色' : '☀️ 浅色'}
        </button>

        {/* 加载提示 */}
        {loading && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 6,
            fontSize: 12, color: colors.accent,
          }}>
            <LoadingSpinner color={colors.accent} />
            计算中…
          </div>
        )}

        {/* 错误提示 */}
        {error && (
          <div style={{
            display: 'flex', alignItems: 'center', gap: 8,
            background: '#FEE2E2', border: '1px solid #FCA5A5',
            borderRadius: 4, padding: '4px 10px', fontSize: 12, color: '#991B1B',
          }}>
            ⚠️ {error}
            <button onClick={() => setError(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 14, color: '#991B1B' }}>×</button>
          </div>
        )}
      </header>

      {/* ===== 主体三栏布局 ===== */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* 左侧栏 */}
        <div style={{ width: `${leftWidth}%`, flexShrink: 0, overflow: 'hidden' }}>
          <LeftPanel
            fileSheets={fileSheets}
            selectedId={selectedId}
            onSelect={(id) => {
              setSelectedId(id);
              setHighlightRows(null);
            }}
            onAdd={handleAdd}
            onDelete={handleDelete}
            colors={colors}
            onError={setError}
            onLoading={setLoading}
          />
        </div>

        {/* 左-中 分隔条 */}
        <div
          onMouseDown={handleMouseDownLR('left')}
          style={{
            width: 5,
            background: colors.border,
            cursor: 'col-resize',
            flexShrink: 0,
            transition: 'background 0.15s',
            zIndex: 10,
          }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = colors.accent; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = colors.border; }}
        />

        {/* 中间栏 */}
        <div style={{ width: `${middleWidth}%`, display: 'flex', flexDirection: 'column', overflow: 'hidden', flexShrink: 0 }}>
          {/* 上半：数据预览 */}
          <div style={{ height: `${topRatio * 100}%`, overflow: 'hidden', minHeight: 0 }}>
            {selectedSheet ? (
              <DataPreview
                fileSheet={selectedSheet}
                onUpdateConfig={(updates) => updateSheet(selectedSheet.id, updates)}
                onConfirm={handleConfirm}
                highlightRows={highlightRows}
                colors={colors}
              />
            ) : (
              <EmptyPlaceholder text="请从左侧导入文件并选择" colors={colors} />
            )}
          </div>

          {/* 上下分隔条 */}
          <div
            onMouseDown={handleMouseDownUD}
            style={{
              height: 5,
              background: colors.border,
              cursor: 'row-resize',
              flexShrink: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 10,
            }}
            onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = colors.accent; }}
            onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = colors.border; }}
          >
            <div style={{ width: 40, height: 3, borderRadius: 2, background: colors.surface }} />
          </div>

          {/* 下半：散点图 */}
          <div style={{ flex: 1, overflow: 'hidden', minHeight: 0 }}>
            {selectedSheet ? (
              <ScatterPanel
                fileSheet={selectedSheet}
                selectedFitRowId={selectedFitRowId}
                onHighlightRows={setHighlightRows}
                colors={colors}
              />
            ) : (
              <EmptyPlaceholder text="散点图将在此显示" colors={colors} />
            )}
          </div>
        </div>

        {/* 中-右 分隔条 */}
        <div
          onMouseDown={handleMouseDownLR('right')}
          style={{
            width: 5,
            background: colors.border,
            cursor: 'col-resize',
            flexShrink: 0,
            zIndex: 10,
          }}
          onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = colors.accent; }}
          onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = colors.border; }}
        />

        {/* 右侧栏 */}
        <div style={{ width: `${rightWidth}%`, flexShrink: 0, overflow: 'hidden' }}>
          <RightPanel
            fileSheet={selectedSheet}
            onSelectFitRow={handleSelectFitRow}
            selectedFitRowId={selectedFitRowId}
            onUpdateSheet={(updates) => selectedSheet && updateSheet(selectedSheet.id, updates)}
            colors={colors}
          />
        </div>
      </div>
    </div>
  );
}

/** 主题选择面板 */
const ThemePanel: React.FC<{
  currentThemeId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
  colors: ReturnType<typeof useTheme>['colors'];
}> = ({ currentThemeId, onSelect, onClose, colors }) => {
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  return (
    <div
      ref={panelRef}
      style={{
        position: 'absolute',
        top: 38,
        left: 0,
        zIndex: 9999,
        background: colors.surface,
        border: `1px solid ${colors.border}`,
        borderRadius: 8,
        padding: 12,
        boxShadow: '0 8px 32px rgba(0,0,0,0.2)',
        display: 'grid',
        gridTemplateColumns: 'repeat(4, 1fr)',
        gap: 8,
        width: 400,
      }}
    >
      {THEMES.map((t) => (
        <button
          key={t.id}
          onClick={() => onSelect(t.id)}
          title={t.name}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 8px',
            border: currentThemeId === t.id
              ? `2px solid ${colors.accent}`
              : `1px solid ${colors.border}`,
            borderRadius: 6,
            background: currentThemeId === t.id ? colors.highlight : 'transparent',
            cursor: 'pointer',
            fontSize: 10,
            color: colors.text,
            textAlign: 'left',
          }}
        >
          <div style={{
            width: 14,
            height: 14,
            borderRadius: '50%',
            background: t.primary,
            flexShrink: 0,
            border: '1px solid rgba(0,0,0,0.1)',
          }} />
          <span style={{ fontSize: 9, lineHeight: 1.2 }}>{t.name.split('（')[0]}</span>
        </button>
      ))}
    </div>
  );
};

/** 空占位组件 */
const EmptyPlaceholder: React.FC<{
  text: string;
  colors: { textMuted: string; border: string };
}> = ({ text, colors }) => (
  <div style={{
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    color: colors.textMuted,
    fontSize: 13,
    border: `1px dashed ${colors.border}`,
    borderRadius: 4,
    margin: 8,
  }}>
    {text}
  </div>
);

/** 加载动画 */
const LoadingSpinner: React.FC<{ color: string }> = ({ color }) => (
  <div style={{
    width: 14,
    height: 14,
    border: `2px solid transparent`,
    borderTop: `2px solid ${color}`,
    borderRadius: '50%',
    animation: 'spin 0.8s linear infinite',
  }} />
);
