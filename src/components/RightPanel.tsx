// ============================================================
// 右侧栏组件 - 线性拟合结果表格、筛选、导出
// ============================================================

import React, { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import type { FileSheet, FitResult, FilterConfig } from '../types';
import type { ThemeDefinition } from '../types';
import { ContextMenu } from './ContextMenu';

interface RightPanelProps {
  fileSheet: FileSheet | null;
  onSelectFitRow: (id: string | null) => void;
  selectedFitRowId: string | null;
  onUpdateSheet: (updates: Partial<FileSheet>) => void;
  colors: ThemeDefinition['light'];
}

type SortDir = 'asc' | 'desc';
type SortConfig = { col: keyof FitResult; dir: SortDir } | null;

const COLUMNS: { key: keyof FitResult; label: string }[] = [
  { key: 'xColName', label: 'X列名（序号）' },
  { key: 'yColName', label: 'Y列名（序号）' },
  { key: 'startRow', label: '起始行' },
  { key: 'endRow', label: '截止行' },
  { key: 'pointCount', label: '点数' },
  { key: 'a', label: 'a（截距）' },
  { key: 'b', label: 'b（斜率）' },
  { key: 'r', label: 'r' },
  { key: 'r2', label: 'r²' },
  { key: 'adjR2', label: '调整后r²' },
  { key: 'pValue', label: 'p值' },
];

const STRING_COLS: (keyof FitResult)[] = ['xColName', 'yColName'];
const NUM_COLS: (keyof FitResult)[] = ['startRow', 'endRow', 'pointCount', 'a', 'b', 'r', 'r2', 'adjR2', 'pValue'];

export const RightPanel: React.FC<RightPanelProps> = ({
  fileSheet,
  onSelectFitRow,
  selectedFitRowId,
  onUpdateSheet,
  colors,
}) => {
  const [headerMenu, setHeaderMenu] = useState<{ x: number; y: number; col: keyof FitResult } | null>(null);
  const tableContainerRef = useRef<HTMLDivElement>(null);

  const fitResults = fileSheet?.fitResults || [];
  const isComputed = fileSheet?.computed || false;
  const filterConfig: FilterConfig = fileSheet?.filterConfig || {};
  const sortConfig: SortConfig = (fileSheet?.sortConfig as SortConfig) ?? null;

  // 当选中行变化时，滚动到对应行
  useEffect(() => {
    if (!selectedFitRowId || !tableContainerRef.current) return;
    const row = tableContainerRef.current.querySelector(`[data-row-id="${selectedFitRowId}"]`);
    if (row) {
      row.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [selectedFitRowId]);

  // 所有唯一值（字符串列用）
  const uniqueValues = useMemo(() => {
    const map: Partial<Record<keyof FitResult, string[]>> = {};
    for (const col of STRING_COLS) {
      const vals = Array.from(new Set(fitResults.map((r) => String(r[col] ?? ''))));
      map[col] = vals;
    }
    return map;
  }, [fitResults]);

  // 数值列的 min/max
  const numRanges = useMemo(() => {
    const map: Partial<Record<keyof FitResult, { min: number; max: number; step: number }>> = {};
    for (const col of NUM_COLS) {
      const vals = fitResults
        .map((r) => r[col] as number | null)
        .filter((v): v is number => v !== null && isFinite(v));
      if (vals.length === 0) continue;
      const mn = Math.min(...vals);
      const mx = Math.max(...vals);
      const step = Math.max((mx - mn) / 100, 1e-9);
      map[col] = { min: mn, max: mx, step };
    }
    return map;
  }, [fitResults]);

  // 筛选后的数据
  const filteredResults = useMemo(() => {
    return fitResults.filter((row) => {
      for (const col of COLUMNS) {
        const filter = filterConfig[col.key];
        if (!filter) continue;
        const val = row[col.key];

        if (STRING_COLS.includes(col.key)) {
          if (filter.selectedValues && filter.selectedValues.length > 0 && !filter.selectedValues.includes(String(val ?? ''))) {
            return false;
          }
        } else {
          const numVal = val as number | null;
          if (numVal === null || numVal === undefined) continue;
          if (filter.min !== '' && filter.min !== undefined && !isNaN(Number(filter.min)) && numVal < Number(filter.min)) return false;
          if (filter.max !== '' && filter.max !== undefined && !isNaN(Number(filter.max)) && numVal > Number(filter.max)) return false;
        }
      }
      return true;
    });
  }, [fitResults, filterConfig]);

  // 排序后的数据
  const sortedResults = useMemo(() => {
    if (!sortConfig?.col) return filteredResults;
    return [...filteredResults].sort((a, b) => {
      const av = a[sortConfig.col];
      const bv = b[sortConfig.col];
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortConfig.dir === 'asc' ? av - bv : bv - av;
      }
      return sortConfig.dir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [filteredResults, sortConfig]);

  /** 格式化数值，精确到6位小数 */
  const fmt = (v: unknown): string => {
    if (v === null || v === undefined) return 'N/A';
    if (typeof v === 'number') {
      if (!isFinite(v) || isNaN(v)) return 'N/A';
      return v.toFixed(6);
    }
    return String(v);
  };

  /** 导出 CSV */
  const exportCSV = useCallback(() => {
    if (!fileSheet || sortedResults.length === 0) return;
    const headers = COLUMNS.map((c) => c.label).join(',');
    const rows = sortedResults.map((row) =>
      COLUMNS.map((c) => {
        const v = row[c.key];
        if (v === null || v === undefined) return 'N/A';
        if (typeof v === 'number') {
          if (!isFinite(v) || isNaN(v)) return 'N/A';
          return v.toFixed(6);
        }
        return `"${String(v).replace(/"/g, '""')}"`;
      }).join(',')
    );
    const csv = [headers, ...rows].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    link.href = url;
    link.download = `${fileSheet.fileName}_拟合结果_${ts}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }, [fileSheet, sortedResults]);

  /** 更新筛选条件（持久到 fileSheet） */
  const updateFilter = useCallback((col: keyof FitResult, updates: Partial<{ min: string; max: string; selectedValues: string[] }>) => {
    const current = filterConfig[col] ?? { min: '', max: '', selectedValues: [] };
    const next = Object.assign({}, current, updates);
    onUpdateSheet({ filterConfig: { ...filterConfig, [col]: next } });
  }, [filterConfig, onUpdateSheet]);

  /** 筛选重置 */
  const resetFilter = useCallback(() => {
    onUpdateSheet({ filterConfig: {} });
  }, [onUpdateSheet]);

  /** 更新排序 */
  const setSort = useCallback((col: keyof FitResult, dir: SortDir) => {
    onUpdateSheet({ sortConfig: { col, dir } });
  }, [onUpdateSheet]);

  if (!fileSheet || !isComputed) {
    return (
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        height: '100%', color: colors.textMuted, fontSize: 13, padding: 16,
        textAlign: 'center', flexDirection: 'column', gap: 8,
      }}>
        <span style={{ fontSize: 32 }}>📋</span>
        <span>请选择文件并完成 X/Y 轴设置后点击"确定"生成拟合结果</span>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* 标题 */}
      <div style={{
        padding: '8px 12px',
        borderBottom: `1px solid ${colors.border}`,
        background: colors.tableStripe,
        flexShrink: 0,
      }}>
        <div style={{ fontWeight: 700, fontSize: 13, color: colors.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {fileSheet.label}
        </div>
        <div style={{ fontSize: 11, color: colors.textMuted, marginTop: 2 }}>
          显示 {sortedResults.length}/{fitResults.length} 条拟合结果
          {sortConfig && ` · 按${COLUMNS.find(c=>c.key===sortConfig.col)?.label}${sortConfig.dir==='asc'?'↑':'↓'}排序`}
        </div>
      </div>

      {/* 拟合结果表格 */}
      <div
        ref={tableContainerRef}
        style={{ flex: 1, overflow: 'auto', minHeight: 0 }}
      >
        <table style={{
          borderCollapse: 'collapse',
          fontSize: 11,
          width: '100%',
          tableLayout: 'auto',
        }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
            <tr>
              {COLUMNS.map((col) => (
                <th
                  key={col.key}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setHeaderMenu({ x: e.clientX, y: e.clientY, col: col.key });
                  }}
                  style={{
                    padding: '6px 8px',
                    background: colors.accent,
                    color: colors.accentText,
                    border: `1px solid ${colors.border}`,
                    whiteSpace: 'nowrap',
                    cursor: 'context-menu',
                    fontWeight: 600,
                    userSelect: 'none',
                    fontSize: 11,
                  }}
                  title={`右键排序 | ${col.label}`}
                >
                  {col.label}
                  {sortConfig?.col === col.key && (
                    <span style={{ marginLeft: 4 }}>{sortConfig.dir === 'asc' ? '↑' : '↓'}</span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortedResults.map((row, ri) => (
              <tr
                key={row.id}
                data-row-id={row.id}
                onClick={() => onSelectFitRow(selectedFitRowId === row.id ? null : row.id)}
                style={{
                  background: selectedFitRowId === row.id
                    ? colors.highlight
                    : ri % 2 === 0 ? colors.surface : colors.tableStripe,
                  cursor: 'pointer',
                  outline: selectedFitRowId === row.id ? `2px solid ${colors.accent}` : 'none',
                  outlineOffset: -2,
                }}
              >
                {COLUMNS.map((col) => (
                  <td
                    key={col.key}
                    style={{
                      padding: '4px 8px',
                      border: `1px solid ${colors.border}`,
                      color: colors.text,
                      whiteSpace: 'nowrap',
                      maxWidth: 180,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      textAlign: NUM_COLS.includes(col.key) ? 'right' : 'left',
                      fontSize: 11,
                    }}
                    title={fmt(row[col.key])}
                  >
                    {fmt(row[col.key])}
                  </td>
                ))}
              </tr>
            ))}
            {sortedResults.length === 0 && (
              <tr>
                <td
                  colSpan={COLUMNS.length}
                  style={{
                    padding: 20, textAlign: 'center', color: colors.textMuted, fontSize: 12,
                  }}
                >
                  暂无数据（所有结果已被筛选条件过滤）
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* 筛选面板 */}
      <div style={{
        borderTop: `2px solid ${colors.border}`,
        background: colors.tableStripe,
        flexShrink: 0,
        maxHeight: '38%',
        overflow: 'auto',
      }}>
        <div style={{
          padding: '6px 10px',
          fontWeight: 700, fontSize: 12, color: colors.text,
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          position: 'sticky', top: 0, background: colors.tableStripe, zIndex: 5,
          borderBottom: `1px solid ${colors.border}`,
        }}>
          <span>🔍 筛选面板</span>
          <div style={{ display: 'flex', gap: 6 }}>
            <button
              onClick={resetFilter}
              style={{
                padding: '3px 10px', background: 'transparent', color: colors.text,
                border: `1px solid ${colors.border}`, borderRadius: 4, cursor: 'pointer', fontSize: 11,
              }}
            >
              重置
            </button>
          </div>
        </div>

        {COLUMNS.map((col) => {
          const filter = filterConfig[col.key] ?? { min: '', max: '', selectedValues: [] };
          const isStr = STRING_COLS.includes(col.key);
          const range = numRanges[col.key as keyof typeof numRanges];

          return (
            <div key={col.key} style={{
              padding: '5px 10px',
              borderTop: `1px solid ${colors.border}`,
              display: 'grid',
              gridTemplateColumns: '80px 1fr',
              gap: 6,
              alignItems: 'start',
            }}>
              <span style={{ fontSize: 11, color: colors.text, fontWeight: 600, paddingTop: 4, wordBreak: 'break-all' }}>
                {col.label}
              </span>
              <div>
                {isStr ? (
                  <StringFilter
                    values={uniqueValues[col.key] || []}
                    selected={filter.selectedValues || []}
                    onChange={(vals) => updateFilter(col.key, { selectedValues: vals })}
                    colors={colors}
                  />
                ) : (
                  <NumFilter
                    min={filter.min || ''}
                    max={filter.max || ''}
                    range={range}
                    onChange={(min, max) => updateFilter(col.key, { min, max })}
                    colors={colors}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* 导出按钮 */}
      <div style={{
        padding: '6px 10px',
        borderTop: `1px solid ${colors.border}`,
        flexShrink: 0,
        background: colors.surface,
      }}>
        <button
          onClick={exportCSV}
          disabled={sortedResults.length === 0}
          style={{
            width: '100%', padding: '7px', background: sortedResults.length === 0 ? colors.border : colors.accent,
            color: colors.accentText,
            border: 'none', borderRadius: 6, cursor: sortedResults.length === 0 ? 'not-allowed' : 'pointer',
            fontWeight: 600, fontSize: 12,
          }}
        >
          📥 导出当前显示数据为 CSV ({sortedResults.length} 行)
        </button>
      </div>

      {/* 右键排序菜单 */}
      {headerMenu && (
        <ContextMenu
          x={headerMenu.x}
          y={headerMenu.y}
          onClose={() => setHeaderMenu(null)}
          colors={colors}
          items={[
            {
              label: '升序排列 ↑',
              onClick: () => setSort(headerMenu.col, 'asc'),
            },
            {
              label: '降序排列 ↓',
              onClick: () => setSort(headerMenu.col, 'desc'),
            },
          ]}
        />
      )}
    </div>
  );
};

/** 字符串列筛选器 */
const StringFilter: React.FC<{
  values: string[];
  selected: string[];
  onChange: (vals: string[]) => void;
  colors: ThemeDefinition['light'];
}> = ({ values, selected, onChange, colors }) => {
  const toggle = (v: string) => {
    if (selected.includes(v)) onChange(selected.filter((s) => s !== v));
    else onChange([...selected, v]);
  };
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, maxHeight: 80, overflowY: 'auto' }}>
      {values.slice(0, 50).map((v) => (
        <label key={v} style={{ display: 'flex', alignItems: 'center', gap: 2, cursor: 'pointer', fontSize: 10 }}>
          <input
            type="checkbox"
            checked={selected.includes(v)}
            onChange={() => toggle(v)}
            style={{ cursor: 'pointer' }}
          />
          <span style={{ color: colors.text, maxWidth: 100, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={v}>{v}</span>
        </label>
      ))}
    </div>
  );
};

/** 数值列筛选器 */
const NumFilter: React.FC<{
  min: string;
  max: string;
  range?: { min: number; max: number; step: number };
  onChange: (min: string, max: string) => void;
  colors: ThemeDefinition['light'];
}> = ({ min, max, range, onChange, colors }) => {
  const step = range?.step ?? 1;
  const inputStyle: React.CSSProperties = {
    width: 70,
    padding: '2px 4px',
    border: `1px solid ${colors.border}`,
    borderRadius: 3,
    background: colors.surface,
    color: colors.text,
    fontSize: 10,
  };
  const btnStyle: React.CSSProperties = {
    padding: '1px 5px',
    border: `1px solid ${colors.border}`,
    borderRadius: 3,
    background: colors.surface,
    color: colors.text,
    cursor: 'pointer',
    fontSize: 11,
    lineHeight: '16px',
  };
  const selStyle: React.CSSProperties = {
    padding: '2px 2px',
    border: `1px solid ${colors.border}`,
    borderRadius: 3,
    background: colors.surface,
    color: colors.text,
    fontSize: 10,
    width: 48,
  };

  const adjStep = (val: string, fallback: number, direction: 1 | -1): string => {
    const cur = val !== '' && !isNaN(Number(val)) ? Number(val) : fallback;
    return String(Math.round((cur + direction * step) * 1e9) / 1e9);
  };

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
      <span style={{ fontSize: 10, color: colors.textMuted }}>最小:</span>
      <input
        type="number"
        value={min}
        onChange={(e) => onChange(e.target.value, max)}
        style={inputStyle}
        placeholder={range ? range.min.toFixed(4) : 'min'}
      />
      <button style={btnStyle} onClick={() => onChange(adjStep(min, range?.min ?? 0, 1), max)} title="增大">+</button>
      <button style={btnStyle} onClick={() => onChange(adjStep(min, range?.min ?? 0, -1), max)} title="减小">−</button>
      <select
        style={selStyle}
        value=""
        onChange={(e) => {
          if (e.target.value === 'min') onChange(String(range?.min ?? ''), max);
          else if (e.target.value === 'max') onChange(String(range?.max ?? ''), max);
          e.target.value = '';
        }}
      >
        <option value="">选择</option>
        {range && <option value="min">min ({range.min.toFixed(3)})</option>}
        {range && <option value="max">max ({range.max.toFixed(3)})</option>}
      </select>

      <span style={{ fontSize: 10, color: colors.textMuted }}>最大:</span>
      <input
        type="number"
        value={max}
        onChange={(e) => onChange(min, e.target.value)}
        style={inputStyle}
        placeholder={range ? range.max.toFixed(4) : 'max'}
      />
      <button style={btnStyle} onClick={() => onChange(min, adjStep(max, range?.max ?? 1, 1))} title="增大">+</button>
      <button style={btnStyle} onClick={() => onChange(min, adjStep(max, range?.max ?? 1, -1))} title="减小">−</button>
      <select
        style={selStyle}
        value=""
        onChange={(e) => {
          if (e.target.value === 'min') onChange(min, String(range?.min ?? ''));
          else if (e.target.value === 'max') onChange(min, String(range?.max ?? ''));
          e.target.value = '';
        }}
      >
        <option value="">选择</option>
        {range && <option value="min">min ({range.min.toFixed(3)})</option>}
        {range && <option value="max">max ({range.max.toFixed(3)})</option>}
      </select>
    </div>
  );
};
