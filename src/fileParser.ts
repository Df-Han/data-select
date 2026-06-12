// ============================================================
// 文件解析模块 - 支持 CSV/TXT/DAT/XLS/XLSX/JSON/XML
// ============================================================

import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import type { FileSheet } from './types';

/** 生成唯一ID */
export function genId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

/** 将原始列名添加序号前缀，格式：`序号. 列名` */
export function prefixColumns(columns: string[]): string[] {
  return columns.map((col, i) => `${i + 1}. ${col}`);
}

/** 从 rows 构造 FileSheet（单Sheet） */
function buildFileSheet(
  fileName: string,
  sheetName: string | undefined,
  rawColumns: string[],
  rawRows: (string | number | null)[][]
): FileSheet {
  const MAX_ROWS = 100;
  const label = sheetName ? `${fileName} - ${sheetName}` : fileName;
  const data = rawRows.slice(0, MAX_ROWS);
  return {
    id: genId(),
    label,
    fileName,
    sheetName,
    columns: prefixColumns(rawColumns),
    data,
    rawRowCount: rawRows.length,
    columnConfigs: rawColumns.map((_, i) => ({ columnIndex: i, role: null })),
    axisGroups: [],
    scatterPlots: [],
    fitResults: [],
    filterConfig: {},
    sortConfig: null,
    selectedFitRowId: null,
    computed: false,
  };
}

/** 自动检测CSV分隔符 */
function detectDelimiter(text: string): string {
  const delimiters = [',', '\t', ';', ' '];
  const firstLine = text.split('\n')[0] || '';
  let best = ',';
  let bestCount = 0;
  for (const d of delimiters) {
    const count = firstLine.split(d).length;
    if (count > bestCount) {
      bestCount = count;
      best = d;
    }
  }
  return best;
}

/** 解析 CSV/TXT/DAT 文件 */
async function parseTextFile(
  file: File
): Promise<FileSheet[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = (e.target?.result as string) || '';
      const delimiter = detectDelimiter(text);
      const result = Papa.parse<string[]>(text, {
        delimiter,
        skipEmptyLines: true,
      });
      if (result.errors.length > 0 && result.data.length === 0) {
        reject(new Error(`解析失败: ${result.errors[0].message}`));
        return;
      }
      const rows = result.data as string[][];
      if (rows.length < 1) {
        reject(new Error('文件为空'));
        return;
      }
      const [headerRow, ...dataRows] = rows;
      const columns = headerRow.map((c) => String(c).trim());
      const data: (string | number | null)[][] = dataRows.map((row) =>
        columns.map((_, ci) => {
          const val = row[ci] !== undefined ? row[ci].trim() : null;
          if (val === '' || val === null) return null;
          const num = Number(val);
          return isNaN(num) ? val : num;
        })
      );
      resolve([buildFileSheet(file.name, undefined, columns, data)]);
    };
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsText(file, 'UTF-8');
  });
}

/** 解析 XLS/XLSX 文件 */
async function parseExcelFile(file: File): Promise<FileSheet[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheets: FileSheet[] = [];
        for (const sheetName of workbook.SheetNames) {
          const ws = workbook.Sheets[sheetName];
          const rows: (string | number | null)[][] = XLSX.utils.sheet_to_json(ws, {
            header: 1,
            defval: null,
          }) as (string | number | null)[][];
          if (rows.length < 1) continue;
          const [headerRow, ...dataRows] = rows;
          const columns = (headerRow as (string | number | null)[]).map((c) =>
            c !== null && c !== undefined ? String(c).trim() : ''
          );
          const parsedData: (string | number | null)[][] = dataRows.map((row) =>
            columns.map((_, ci) => {
              const val = row[ci];
              if (val === null || val === undefined || val === '') return null;
              if (typeof val === 'number') return val;
              const num = Number(val);
              return isNaN(num) ? String(val) : num;
            })
          );
          sheets.push(buildFileSheet(file.name, sheetName, columns, parsedData));
        }
        resolve(sheets);
      } catch (err) {
        reject(new Error(`Excel解析失败: ${(err as Error).message}`));
      }
    };
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsArrayBuffer(file);
  });
}

/** 解析 JSON 文件 */
async function parseJsonFile(file: File): Promise<FileSheet[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const json = JSON.parse(text);
        let arr: Record<string, unknown>[] = [];
        if (Array.isArray(json)) {
          arr = json;
        } else if (typeof json === 'object' && json !== null) {
          // 尝试找第一个数组值
          const vals = Object.values(json as Record<string, unknown>);
          const found = vals.find((v) => Array.isArray(v));
          if (found) arr = found as Record<string, unknown>[];
          else arr = [json as Record<string, unknown>];
        }
        if (arr.length === 0) {
          reject(new Error('JSON文件无有效数据'));
          return;
        }
        const columns = Object.keys(arr[0]);
        const data: (string | number | null)[][] = arr.map((row) =>
          columns.map((col) => {
            const val = row[col];
            if (val === null || val === undefined) return null;
            if (typeof val === 'number') return val;
            const num = Number(val);
            return isNaN(num) ? String(val) : num;
          })
        );
        resolve([buildFileSheet(file.name, undefined, columns, data)]);
      } catch (err) {
        reject(new Error(`JSON解析失败: ${(err as Error).message}`));
      }
    };
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsText(file, 'UTF-8');
  });
}

/** 解析 XML 文件 */
async function parseXmlFile(file: File): Promise<FileSheet[]> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const parser = new DOMParser();
        const doc = parser.parseFromString(text, 'application/xml');
        const parseError = doc.querySelector('parsererror');
        if (parseError) {
          reject(new Error('XML解析失败：格式错误'));
          return;
        }
        const root = doc.documentElement;
        const children = Array.from(root.children);
        if (children.length === 0) {
          reject(new Error('XML文件无有效数据'));
          return;
        }
        // 收集所有列名
        const colSet = new Set<string>();
        children.forEach((el) => {
          Array.from(el.children).forEach((child) => colSet.add(child.tagName));
          // Also handle attributes
          Array.from(el.attributes).forEach((attr) => colSet.add(attr.name));
        });
        const columns = Array.from(colSet);
        const data: (string | number | null)[][] = children.map((el) => {
          return columns.map((col) => {
            const child = el.querySelector(col);
            const attr = el.getAttribute(col);
            let val: string | null = child ? child.textContent : attr;
            if (val === null || val === '') return null;
            const num = Number(val);
            return isNaN(num) ? val : num;
          });
        });
        resolve([buildFileSheet(file.name, undefined, columns, data)]);
      } catch (err) {
        reject(new Error(`XML解析失败: ${(err as Error).message}`));
      }
    };
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.readAsText(file, 'UTF-8');
  });
}

/** 根据文件扩展名分派解析器 */
export async function parseFile(file: File): Promise<FileSheet[]> {
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  switch (ext) {
    case 'csv':
    case 'txt':
    case 'dat':
      return parseTextFile(file);
    case 'xls':
    case 'xlsx':
      return parseExcelFile(file);
    case 'json':
      return parseJsonFile(file);
    case 'xml':
      return parseXmlFile(file);
    default:
      throw new Error(`不支持的文件格式: .${ext}`);
  }
}

/** 是否是支持的文件类型 */
export function isSupportedFile(filename: string): boolean {
  const ext = filename.split('.').pop()?.toLowerCase() || '';
  return ['csv', 'txt', 'dat', 'xls', 'xlsx', 'json', 'xml'].includes(ext);
}
