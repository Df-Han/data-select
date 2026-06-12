// ============================================================
// 右键上下文菜单组件
// ============================================================

import React, { useEffect, useRef } from 'react';

interface MenuItem {
  label: string;
  onClick: () => void;
  danger?: boolean;
  disabled?: boolean;
}

interface ContextMenuProps {
  x: number;
  y: number;
  items: MenuItem[];
  onClose: () => void;
  colors: {
    surface: string;
    border: string;
    text: string;
    accent: string;
    tableStripe: string;
  };
}

export const ContextMenu: React.FC<ContextMenuProps> = ({ x, y, items, onClose, colors }) => {
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  // 确保菜单不超出视口
  const [adjustedX, setAdjustedX] = React.useState(x);
  const [adjustedY, setAdjustedY] = React.useState(y);

  useEffect(() => {
    if (menuRef.current) {
      const rect = menuRef.current.getBoundingClientRect();
      let nx = x;
      let ny = y;
      if (x + rect.width > window.innerWidth) nx = x - rect.width;
      if (y + rect.height > window.innerHeight) ny = y - rect.height;
      setAdjustedX(nx);
      setAdjustedY(ny);
    }
  }, [x, y]);

  return (
    <div
      ref={menuRef}
      style={{
        position: 'fixed',
        left: adjustedX,
        top: adjustedY,
        zIndex: 9999,
        background: colors.surface,
        border: `1px solid ${colors.border}`,
        borderRadius: 6,
        boxShadow: '0 4px 20px rgba(0,0,0,0.2)',
        minWidth: 160,
        overflow: 'hidden',
      }}
    >
      {items.map((item, i) => (
        <button
          key={i}
          onClick={() => {
            if (!item.disabled) {
              item.onClick();
              onClose();
            }
          }}
          disabled={item.disabled}
          style={{
            display: 'block',
            width: '100%',
            padding: '8px 16px',
            textAlign: 'left',
            background: 'transparent',
            border: 'none',
            cursor: item.disabled ? 'not-allowed' : 'pointer',
            color: item.danger ? '#EF4444' : item.disabled ? '#9CA3AF' : colors.text,
            fontSize: 13,
            transition: 'background 0.15s',
          }}
          onMouseEnter={(e) => {
            if (!item.disabled)
              (e.target as HTMLElement).style.background = colors.tableStripe;
          }}
          onMouseLeave={(e) => {
            (e.target as HTMLElement).style.background = 'transparent';
          }}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
};
