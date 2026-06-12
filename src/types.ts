// ============================================================
// 类型定义模块
// ============================================================

/** 列的轴设置类型 */
export type AxisRole = { axis: 'x' | 'y'; group: number };

/** 单个列的设置 */
export interface ColumnConfig {
  columnIndex: number; // 原始列索引
  role: AxisRole | null;
}

/** X/Y 组配对 */
export interface AxisGroup {
  groupId: number;
  xColIndex: number | null;
  yColIndex: number | null;
}

/** 单个组的散点数据 */
export interface ScatterSeries {
  groupId: number;
  xColIndex: number;
  yColIndex: number;
  xColName: string;
  yColName: string;
  fitResultId: string; // 对应 FitResult 的 id
}

/** 散点图信息（一个窗口，包含多个组） */
export interface ScatterPlot {
  id: string;
  startRow: number; // 1-indexed
  endRow: number;   // 1-indexed
  series: ScatterSeries[]; // 每组一个系列
}

/** 线性拟合结果 */
export interface FitResult {
  id: string; // plot id
  xColName: string;
  yColName: string;
  startRow: number;
  endRow: number;
  pointCount: number;
  a: number | null; // 截距
  b: number | null; // 斜率
  r: number | null;
  r2: number | null;
  adjR2: number | null;
  pValue: number | null;
}

/** 筛选条件 */
export interface FilterConfig {
  [colKey: string]: {
    min: string;
    max: string;
    selectedValues: string[]; // for string columns
  };
}

/** 文件/Sheet 的完整状态 */
export interface FileSheet {
  id: string;
  label: string;      // 显示名称
  fileName: string;
  sheetName?: string;
  columns: string[];  // 原始列名（不含序号）
  data: (string | number | null)[][]; // rows x cols，最多100行
  rawRowCount: number; // 原始行数（不含header）

  // X/Y 设置
  columnConfigs: ColumnConfig[];
  axisGroups: AxisGroup[];

  // 绘图结果
  scatterPlots: ScatterPlot[];
  fitResults: FitResult[];

  // UI 状态
  filterConfig: FilterConfig;
  sortConfig: { col: string; dir: 'asc' | 'desc' } | null; // col is keyof FitResult
  selectedFitRowId: string | null;

  // 是否已计算完成
  computed: boolean;
}

/** 主题定义 */
export interface ThemeDefinition {
  id: string;
  name: string;
  primary: string;
  light: {
    bg: string;
    surface: string;
    border: string;
    text: string;
    textMuted: string;
    accent: string;
    accentHover: string;
    accentText: string;
    tableStripe: string;
    highlight: string;
  };
  dark: {
    bg: string;
    surface: string;
    border: string;
    text: string;
    textMuted: string;
    accent: string;
    accentHover: string;
    accentText: string;
    tableStripe: string;
    highlight: string;
  };
}
