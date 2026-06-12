// ============================================================
// 数据预览表格组件（中间栏上半部分）
// ============================================================

import React, { useState, useRef, useCallback } from 'react';
import type { FileSheet } from '../types';
import type { ThemeDefinition } from '../types';
import { ContextMenu } from './ContextMenu';

interface DataPreviewProps {
  fileSheet: FileSheet;
  onUpdateConfig: (updates: Partial<FileSheet>) => void;
  onConfirm: () => void;
  highlightRows?: [number, number] | null; // [startRow, endRow] 1-indexed
  colors: ThemeDefinition['light'];
}

export const DataPreview: React.FC<DataPreviewProps> = ({
  fileSheet,
  onUpdateConfig,
  onConfirm,
  highlightRows,
  colors,
}) => {
  const { columns, data, columnConfigs, axisGroups } = fileSheet;
  const [colMenu, setColMenu] = useState<{
    x: number; y: number; colIndex: number;
  } | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);



  /** 设置列为X或Y轴 */
  const setAxisRole = useCallback(
    (colIndex: number, axis: 'x' | 'y', groupId: number) => {
      const newConfigs = columnConfigs.map((c) => {
        if (c.columnIndex === colIndex) {
          return { ...c, role: { axis, group: groupId } };
        }
        // 如果同组已有此轴，清除旧的
        if (c.role?.axis === axis && c.role?.group === groupId) {
          return { ...c, role: null };
        }
        return c;
      });

      // 更新轴组
      let newGroups = [...axisGroups];
      let group = newGroups.find((g) => g.groupId === groupId);
      if (!group) {
        group = { groupId, xColIndex: null, yColIndex: null };
        newGroups.push(group);
      }
      newGroups = newGroups.map((g) => {
        if (g.groupId !== groupId) return g;
        return {
          ...g,
          xColIndex: axis === 'x' ? colIndex : g.xColIndex,
          yColIndex: axis === 'y' ? colIndex : g.yColIndex,
        };
      });

      // 清除旧的列在同组的设置
      const oldOwner = columnConfigs.find(
        (c) => c.role?.axis === axis && c.role?.group === groupId && c.columnIndex !== colIndex
      );
      if (oldOwner) {
        const colToUpdate = newGroups.find(g => g.groupId === groupId);
        if (colToUpdate && axis === 'x') colToUpdate.xColIndex = colIndex;
        if (colToUpdate && axis === 'y') colToUpdate.yColIndex = colIndex;
      }

      onUpdateConfig({ columnConfigs: newConfigs, axisGroups: newGroups });
    },
    [columnConfigs, axisGroups, onUpdateConfig]
  );

  /** 清除列的轴设置 */
  const clearAxisRole = useCallback(
    (colIndex: number) => {
      const col = columnConfigs[colIndex];
      if (!col?.role) return;
      const { axis, group: groupId } = col.role;
      const newConfigs = columnConfigs.map((c) =>
        c.columnIndex === colIndex ? { ...c, role: null } : c
      );
      const newGroups = axisGroups.map((g) => {
        if (g.groupId !== groupId) return g;
        return {
          ...g,
          xColIndex: axis === 'x' ? null : g.xColIndex,
          yColIndex: axis === 'y' ? null : g.yColIndex,
        };
      }).filter(g => g.xColIndex !== null || g.yColIndex !== null);
      onUpdateConfig({ columnConfigs: newConfigs, axisGroups: newGroups });
    },
    [columnConfigs, axisGroups, onUpdateConfig]
  );

  /** 获取现有最大组ID */
  const maxGroupId = axisGroups.length > 0 ? Math.max(...axisGroups.map((g) => g.groupId)) : 0;

  /** 构建列头右键菜单项 */
  const buildColMenuItems = (colIndex: number) => {
    const items: { label: string; onClick: () => void; danger?: boolean }[] = [];
    const groups = axisGroups.length > 0 ? axisGroups : [];

    // X轴设置
    groups.forEach((g) => {
      items.push({
        label: `设为 X 轴（组 ${g.groupId}）`,
        onClick: () => setAxisRole(colIndex, 'x', g.groupId),
      });
    });
    items.push({
      label: `设为 X 轴（新建组 ${maxGroupId + 1}）`,
      onClick: () => setAxisRole(colIndex, 'x', maxGroupId + 1),
    });

    // Y轴设置
    groups.forEach((g) => {
      items.push({
        label: `设为 Y 轴（组 ${g.groupId}）`,
        onClick: () => setAxisRole(colIndex, 'y', g.groupId),
      });
    });
    items.push({
      label: `设为 Y 轴（新建组 ${maxGroupId + 1}）`,
      onClick: () => setAxisRole(colIndex, 'y', maxGroupId + 1),
    });

    // 清除
    const col = columnConfigs[colIndex];
    if (col?.role) {
      items.push({
        label: '清除设置',
        danger: true,
        onClick: () => clearAxisRole(colIndex),
      });
    }

    return items;
  };



  /** 列头样式 */
  const getHeaderStyle = (colIndex: number): React.CSSProperties => {
    const col = columnConfigs[colIndex];
    if (!col?.role) return {};
    if (col.role.axis === 'x') {
      return { background: '#DBEAFE', color: '#1E40AF' };
    }
    return { background: '#FEE2E2', color: '#991B1B' };
  };

  /** 列头标签 */
  const getHeaderLabel = (colIndex: number): string => {
    const col = columnConfigs[colIndex];
    if (!col?.role) return columns[colIndex];
    return `${columns[colIndex]} [${col.role.axis.toUpperCase()}-组${col.role.group}]`;
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* 组配置信息 */}
      {axisGroups.length > 0 && (
        <div style={{
          padding: '6px 10px',
          background: colors.tableStripe,
          borderBottom: `1px solid ${colors.border}`,
          fontSize: 12,
          color: colors.text,
          flexShrink: 0,
        }}>
          {axisGroups.map((g) => (
            <span key={g.groupId} style={{ marginRight: 12 }}>
              <strong>组{g.groupId}:</strong>{' '}
              X={g.xColIndex !== null ? columns[g.xColIndex] : '未设置'},{' '}
              Y={g.yColIndex !== null ? columns[g.yColIndex] : '未设置'}
              {g.xColIndex !== null && g.yColIndex !== null ? ' ✓' : ' ⚠️'}
            </span>
          ))}
        </div>
      )}

      {/* 表格区域 */}
      <div
        ref={tableRef}
        style={{ flex: 1, overflow: 'auto', minHeight: 0 }}
      >
        <table style={{
          borderCollapse: 'collapse',
          fontSize: 12,
          width: '100%',
          tableLayout: 'auto',
        }}>
          <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
            <tr>
              <th style={{
                padding: '6px 8px',
                background: colors.accent,
                color: colors.accentText,
                border: `1px solid ${colors.border}`,
                minWidth: 40,
                textAlign: 'center',
                fontWeight: 600,
                fontSize: 11,
              }}>#</th>
              {columns.map((col, ci) => (
                <th
                  key={ci}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    setColMenu({ x: e.clientX, y: e.clientY, colIndex: ci });
                  }}
                  style={{
                    padding: '6px 10px',
                    background: getHeaderStyle(ci).background || colors.accent,
                    color: getHeaderStyle(ci).color || colors.accentText,
                    border: `1px solid ${colors.border}`,
                    whiteSpace: 'nowrap',
                    cursor: 'context-menu',
                    fontWeight: 600,
                    fontSize: 11,
                    userSelect: 'none',
                  }}
                  title={`右键设置 X/Y 轴：${col}`}
                >
                  {getHeaderLabel(ci)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.map((row, ri) => {
              const rowNum = ri + 1;
              const isHighlighted =
                highlightRows &&
                rowNum >= highlightRows[0] &&
                rowNum <= highlightRows[1];
              return (
                <tr
                  key={ri}
                  style={{
                    background: isHighlighted
                      ? '#FEF08A'
                      : ri % 2 === 0
                      ? colors.surface
                      : colors.tableStripe,
                  }}
                >
                  <td style={{
                    padding: '4px 8px',
                    border: `1px solid ${colors.border}`,
                    color: colors.textMuted,
                    textAlign: 'center',
                    fontSize: 11,
                  }}>{rowNum}</td>
                  {columns.map((_, ci) => (
                    <td
                      key={ci}
                      style={{
                        padding: '4px 10px',
                        border: `1px solid ${colors.border}`,
                        color: isHighlighted ? '#713F12' : colors.text,
                        whiteSpace: 'nowrap',
                        maxWidth: 200,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        fontSize: 12,
                      }}
                    >
                      {row[ci] !== null && row[ci] !== undefined ? String(row[ci]) : ''}
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* 确定按钮 */}
      <div style={{
        padding: '8px 12px',
        borderTop: `1px solid ${colors.border}`,
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        flexShrink: 0,
        background: colors.surface,
      }}>
        <button
          onClick={onConfirm}
          style={{
            padding: '7px 24px',
            background: colors.accent,
            color: colors.accentText,
            border: 'none',
            borderRadius: 6,
            cursor: 'pointer',
            fontWeight: 700,
            fontSize: 13,
            boxShadow: '0 2px 6px rgba(0,0,0,0.15)',
          }}
        >
          确定（生成散点图）
        </button>
        <span style={{ fontSize: 11, color: colors.textMuted }}>
          右键表头列名可设置 X/Y 轴 | 共 {fileSheet.rawRowCount} 行数据
          {fileSheet.rawRowCount > 100 ? '（仅使用前100行）' : ''}
        </span>
      </div>

      {/* 右键菜单 */}
      {colMenu && (
        <ContextMenu
          x={colMenu.x}
          y={colMenu.y}
          onClose={() => { setColMenu(null); }}
          colors={colors}
          items={buildColMenuItems(colMenu.colIndex)}
        />
      )}
    </div>
  );
};
