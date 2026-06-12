// ============================================================
// 主题 Hook - 管理主题和明暗模式
// ============================================================

import { useState, useEffect, useCallback } from 'react';
import { THEMES } from './themes';
import type { ThemeDefinition } from './types';

export type DarkMode = 'light' | 'dark';

export interface ThemeState {
  themeId: string;
  darkMode: DarkMode;
  theme: ThemeDefinition;
  colors: ThemeDefinition['light'];
}

export function useTheme() {
  const [themeId, setThemeId] = useState<string>(() => {
    return localStorage.getItem('themeId') || 'default-blue';
  });
  const [darkMode, setDarkMode] = useState<DarkMode>(() => {
    return (localStorage.getItem('darkMode') as DarkMode) || 'light';
  });

  const theme = THEMES.find((t) => t.id === themeId) || THEMES[0];
  const colors = darkMode === 'dark' ? theme.dark : theme.light;

  useEffect(() => {
    localStorage.setItem('themeId', themeId);
  }, [themeId]);

  useEffect(() => {
    localStorage.setItem('darkMode', darkMode);
  }, [darkMode]);

  const toggleDarkMode = useCallback(() => {
    setDarkMode((m) => (m === 'light' ? 'dark' : 'light'));
  }, []);

  return {
    themeId,
    setThemeId,
    darkMode,
    toggleDarkMode,
    theme,
    colors,
    allThemes: THEMES,
  };
}
