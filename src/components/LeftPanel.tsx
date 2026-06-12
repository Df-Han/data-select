// ============================================================
// 左侧栏组件 - 文件/Sheet 标签管理
// ============================================================

import React, { useRef, useState, useCallback } from 'react';
import type { FileSheet } from '../types';
import type { ThemeDefinition } from '../types';
import { parseFile, isSupportedFile } from '../fileParser';
import { ContextMenu } from './ContextMenu';

interface LeftPanelProps {
  fileSheets: FileSheet[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onAdd: (sheets: FileSheet[]) => void;
  onDelete: (ids: string[]) => void;
  colors: ThemeDefinition['light'];
  onError: (msg: string) => void;
  onLoading: (loading: boolean) => void;
}

export const LeftPanel: React.FC<LeftPanelProps> = ({
  fileSheets,
  selectedId,
  onSelect,
  onAdd,
  onDelete,
  colors,
  onError,
  onLoading,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const folderInputRef = useRef<HTMLInputElement>(null);
  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [confirmIds, setConfirmIds] = useState<string[]>([]);

  /** 解析并导入多个文件 */
  const importFiles = useCallback(
    async (files: File[]) => {
      const supported = files.filter((f) => isSupportedFile(f.name));
      if (supported.length === 0) return;
      onLoading(true);
      const allSheets: FileSheet[] = [];
      const errors: string[] = [];
      for (const file of supported) {
        try {
          const sheets = await parseFile(file);
          allSheets.push(...sheets);
        } catch (e) {
          errors.push(`${file.name}: ${(e as Error).message}`);
        }
      }
      onLoading(false);
      if (allSheets.length > 0) onAdd(allSheets);
      if (errors.length > 0) onError(errors.join('\n'));
    },
    [onAdd, onError, onLoading]
  );

  /** 文件选择 */
  const handleFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    await importFiles(files);
    e.target.value = '';
  };

  /** 文件夹选择 */
  const handleFolderInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    await importFiles(files);
    e.target.value = '';
  };

  /** 拖放处理 */
  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    const files: File[] = [];
    const items = Array.from(e.dataTransfer.items);
    
    const traverseEntry = (entry: FileSystemEntry): Promise<File[]> => {
      return new Promise((resolve) => {
        if (entry.isFile) {
          (entry as FileSystemFileEntry).file((f) => resolve([f]));
        } else if (entry.isDirectory) {
          const reader = (entry as FileSystemDirectoryEntry).createReader();
          const allFiles: File[] = [];
          const readAll = () => {
            reader.readEntries(async (entries) => {
              if (entries.length === 0) {
                resolve(allFiles);
                return;
              }
              for (const e of entries) {
                const sub = await traverseEntry(e);
                allFiles.push(...sub);
              }
              readAll();
            });
          };
          readAll();
        } else {
          resolve([]);
        }
      });
    };

    for (const item of items) {
      if (item.kind === 'file') {
        const entry = item.webkitGetAsEntry();
        if (entry) {
          const fs = await traverseEntry(entry);
          files.push(...fs);
        } else {
          const f = item.getAsFile();
          if (f) files.push(f);
        }
      }
    }
    await importFiles(files);
  };

  /** 全选/取消全选 */
  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setCheckedIds(new Set(fileSheets.map((f) => f.id)));
    } else {
      setCheckedIds(new Set());
    }
  };

  /** 单选切换 */
  const toggleCheck = (id: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  /** 删除选中 */
  const handleDeleteSelected = () => {
    const ids = Array.from(checkedIds);
    if (ids.length === 0) return;
    setConfirmIds(ids);
    setShowConfirm(true);
  };

  /** 确认删除 */
  const confirmDelete = () => {
    onDelete(confirmIds);
    setCheckedIds((prev) => {
      const next = new Set(prev);
      confirmIds.forEach((id) => next.delete(id));
      return next;
    });
    setShowConfirm(false);
    setConfirmIds([]);
  };

  const allChecked = fileSheets.length > 0 && fileSheets.every((f) => checkedIds.has(f.id));
  const someChecked = checkedIds.size > 0;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: colors.surface,
        borderRight: `1px solid ${colors.border}`,
        userSelect: 'none',
      }}
    >
      {/* 顶部按钮区 */}
      <div style={{ padding: '10px 8px 6px', borderBottom: `1px solid ${colors.border}` }}>
        <div style={{ display: 'flex', gap: 4, marginBottom: 6 }}>
          <button
            onClick={() => fileInputRef.current?.click()}
            style={{
              flex: 1,
              padding: '6px 4px',
              background: colors.accent,
              color: colors.accentText,
              border: 'none',
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: 11,
              fontWeight: 600,
            }}
            title="选择文件（支持多选）"
          >
            📄 选择文件
          </button>
          <button
            onClick={() => folderInputRef.current?.click()}
            style={{
              flex: 1,
              padding: '6px 4px',
              background: colors.accent,
              color: colors.accentText,
              border: 'none',
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: 11,
              fontWeight: 600,
            }}
            title="选择文件夹（递归导入所有支持格式文件）"
          >
            📁 选择文件夹
          </button>
        </div>
        
        {/* 全选 + 删除选中 */}
        {fileSheets.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer', fontSize: 12, color: colors.text }}>
              <input
                type="checkbox"
                checked={allChecked}
                onChange={(e) => handleSelectAll(e.target.checked)}
                style={{ cursor: 'pointer' }}
              />
              全选
            </label>
            {someChecked && (
              <button
                onClick={handleDeleteSelected}
                style={{
                  padding: '3px 8px',
                  background: '#EF4444',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 4,
                  cursor: 'pointer',
                  fontSize: 11,
                }}
              >
                删除选中({checkedIds.size})
              </button>
            )}
          </div>
        )}

        {/* 隐藏文件输入 */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".csv,.txt,.dat,.xls,.xlsx,.json,.xml"
          onChange={handleFileInput}
          style={{ display: 'none' }}
        />
        <input
          ref={folderInputRef}
          type="file"
          // @ts-ignore
          webkitdirectory="true"
          multiple
          onChange={handleFolderInput}
          style={{ display: 'none' }}
        />
      </div>

      {/* 文件列表（可滚动） */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '4px 0',
        }}
        onDrop={handleDrop}
        onDragOver={(e) => { e.preventDefault(); setIsDragOver(true); }}
        onDragLeave={() => setIsDragOver(false)}
      >
        {fileSheets.length === 0 ? (
          <div
            style={{
              margin: 16,
              padding: 20,
              border: `2px dashed ${colors.border}`,
              borderRadius: 8,
              textAlign: 'center',
              color: colors.textMuted,
              fontSize: 12,
              background: isDragOver ? colors.highlight : 'transparent',
              transition: 'background 0.2s',
            }}
          >
            拖拽文件或文件夹到此处<br />或使用上方按钮导入
          </div>
        ) : (
          <>
            {isDragOver && (
              <div style={{
                position: 'absolute',
                inset: 0,
                background: colors.highlight,
                opacity: 0.5,
                zIndex: 10,
                pointerEvents: 'none',
              }} />
            )}
            {fileSheets.map((fs) => (
              <FileLabel
                key={fs.id}
                fileSheet={fs}
                isSelected={selectedId === fs.id}
                isChecked={checkedIds.has(fs.id)}
                onSelect={() => onSelect(fs.id)}
                onToggleCheck={() => toggleCheck(fs.id)}
                onContextMenu={(x, y) => setContextMenu({ x, y, id: fs.id })}
                colors={colors}
              />
            ))}
          </>
        )}
      </div>

      {/* 支持格式提示 */}
      <div style={{ padding: '6px 8px', borderTop: `1px solid ${colors.border}`, fontSize: 10, color: colors.textMuted }}>
        支持: CSV, TXT, DAT, XLS, XLSX, JSON, XML
      </div>

      {/* 右键菜单 */}
      {contextMenu && (
        <ContextMenu
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
          colors={colors}
          items={[
            {
              label: '删除',
              danger: true,
              onClick: () => {
                setConfirmIds([contextMenu.id]);
                setShowConfirm(true);
                setContextMenu(null);
              },
            },
          ]}
        />
      )}

      {/* 确认对话框 */}
      {showConfirm && (
        <ConfirmDialog
          message={`确认删除选中的 ${confirmIds.length} 个文件/Sheet？`}
          onConfirm={confirmDelete}
          onCancel={() => { setShowConfirm(false); setConfirmIds([]); }}
          colors={colors}
        />
      )}
    </div>
  );
};

/** 单个文件标签 */
const FileLabel: React.FC<{
  fileSheet: FileSheet;
  isSelected: boolean;
  isChecked: boolean;
  onSelect: () => void;
  onToggleCheck: () => void;
  onContextMenu: (x: number, y: number) => void;
  colors: ThemeDefinition['light'];
}> = ({ fileSheet, isSelected, isChecked, onSelect, onToggleCheck, onContextMenu, colors }) => {
  return (
    <div
      onClick={onSelect}
      onContextMenu={(e) => {
        e.preventDefault();
        onContextMenu(e.clientX, e.clientY);
      }}
      title={fileSheet.label}
      style={{
        display: 'flex',
        alignItems: 'center',
        padding: '6px 8px',
        cursor: 'pointer',
        background: isSelected ? colors.highlight : 'transparent',
        borderLeft: isSelected ? `3px solid ${colors.accent}` : '3px solid transparent',
        transition: 'background 0.15s',
        gap: 6,
      }}
      onMouseEnter={(e) => {
        if (!isSelected) (e.currentTarget as HTMLElement).style.background = colors.tableStripe;
      }}
      onMouseLeave={(e) => {
        if (!isSelected) (e.currentTarget as HTMLElement).style.background = 'transparent';
      }}
    >
      <input
        type="checkbox"
        checked={isChecked}
        onChange={(e) => { e.stopPropagation(); onToggleCheck(); }}
        onClick={(e) => e.stopPropagation()}
        style={{ flexShrink: 0, cursor: 'pointer' }}
      />
      <span style={{
        fontSize: 12,
        color: isSelected ? colors.accent : colors.text,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        flex: 1,
        fontWeight: isSelected ? 600 : 400,
      }}>
        {fileSheet.computed ? '✓ ' : ''}{fileSheet.label}
      </span>
    </div>
  );
};

/** 确认对话框 */
const ConfirmDialog: React.FC<{
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
  colors: ThemeDefinition['light'];
}> = ({ message, onConfirm, onCancel, colors }) => (
  <div style={{
    position: 'fixed', inset: 0, zIndex: 10000,
    background: 'rgba(0,0,0,0.5)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
  }}>
    <div style={{
      background: colors.surface, border: `1px solid ${colors.border}`,
      borderRadius: 8, padding: 24, maxWidth: 360, width: '90%',
      boxShadow: '0 8px 32px rgba(0,0,0,0.3)',
    }}>
      <div style={{ color: colors.text, marginBottom: 20, fontSize: 14 }}>{message}</div>
      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
        <button onClick={onCancel} style={{
          padding: '6px 16px', border: `1px solid ${colors.border}`,
          borderRadius: 4, background: 'transparent', cursor: 'pointer', color: colors.text,
        }}>取消</button>
        <button onClick={onConfirm} style={{
          padding: '6px 16px', background: '#EF4444', color: '#fff',
          border: 'none', borderRadius: 4, cursor: 'pointer',
        }}>确认删除</button>
      </div>
    </div>
  </div>
);
