import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type { ParsedRow } from '../types/analytics.ts';

export interface ParsedWorkbookResult {
  fileName: string;
  fileSizeBytes: number;
  fileType: 'csv' | 'excel';
  sheetNames: string[];
  activeSheet: string;
  columns: string[];
  rows: ParsedRow[];
  workbook?: XLSX.WorkBook;
}

const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB safety limit
const MAX_ROWS_PROCESSED = 100000; // Cap memory safely for huge browser files

function sanitizeHeaders(rawHeaders: string[]): string[] {
  const seen = new Map<string, number>();
  return rawHeaders.map((raw, idx) => {
    const base = (raw || '').replace(/^\uFEFF/, '').trim() || `Column_${idx + 1}`;
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });
}

function normalizeRows(rawRows: Record<string, unknown>[], headers: string[]): ParsedRow[] {
  const capped = rawRows.slice(0, MAX_ROWS_PROCESSED);
  return capped.map((row) => {
    const clean: ParsedRow = {};
    for (const h of headers) {
      const val = row[h];
      clean[h] = val === undefined ? '' : val;
    }
    return clean;
  });
}

export function extractExcelSheet(
  workbook: XLSX.WorkBook,
  sheetName: string,
  fileName: string,
  fileSizeBytes: number
): ParsedWorkbookResult {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    throw new Error(`Sheet "${sheetName}" could not be found in the Excel workbook.`);
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
    raw: false,
  });

  if (!matrix || matrix.length === 0) {
    throw new Error(`The sheet "${sheetName}" is empty and contains no headers or records.`);
  }

  const headerRow = (matrix[0] || []).map((cell) => String(cell ?? ''));
  if (headerRow.every((h) => h.trim() === '')) {
    throw new Error(`The first row of sheet "${sheetName}" does not contain valid column headers.`);
  }

  const columns = sanitizeHeaders(headerRow);
  const dataRows = matrix.slice(1).filter((row) =>
    Array.isArray(row) && row.some((cell) => String(cell ?? '').trim() !== '')
  );

  if (dataRows.length === 0) {
    throw new Error(`Sheet "${sheetName}" contains column headers but zero data rows.`);
  }

  const rows: ParsedRow[] = dataRows.slice(0, MAX_ROWS_PROCESSED).map((row) => {
    const obj: ParsedRow = {};
    columns.forEach((col, idx) => {
      obj[col] = row[idx] !== undefined ? row[idx] : '';
    });
    return obj;
  });

  return {
    fileName,
    fileSizeBytes,
    fileType: 'excel',
    sheetNames: workbook.SheetNames,
    activeSheet: sheetName,
    columns,
    rows,
    workbook,
  };
}

export async function parseDatasetFile(
  file: File,
  onProgress?: (pct: number, stage: string) => void
): Promise<ParsedWorkbookResult> {
  if (!file) {
    throw new Error('No file was provided.');
  }
  if (file.size === 0) {
    throw new Error('The uploaded file is empty (0 bytes).');
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(
      `File size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds the 50 MB browser processing limit.`
    );
  }

  const lowerName = file.name.toLowerCase();
  const isCsv = lowerName.endsWith('.csv');
  const isExcel = lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls');

  if (!isCsv && !isExcel) {
    throw new Error(
      `Unsupported file format "${file.name}". Please upload a valid .csv, .xlsx, or .xls file.`
    );
  }

  onProgress?.(15, 'Reading file contents...');

  if (isCsv) {
    const text = await file.text();
    if (!text.trim()) {
      throw new Error('The CSV file contains no readable text.');
    }
    onProgress?.(45, 'Parsing CSV records...');

    return new Promise<ParsedWorkbookResult>((resolve, reject) => {
      Papa.parse<string[]>(text, {
        header: false,
        skipEmptyLines: 'greedy',
        complete: (results) => {
          if (results.errors && results.errors.length > 0 && results.data.length === 0) {
            reject(new Error(`CSV parsing failed: ${results.errors[0].message}`));
            return;
          }

          const allRows = results.data.filter(
            (r) => Array.isArray(r) && r.some((cell) => String(cell ?? '').trim() !== '')
          );

          if (allRows.length === 0) {
            reject(new Error('The CSV file is empty.'));
            return;
          }
          if (allRows.length === 1) {
            reject(new Error('The CSV file contains headers only and zero data rows.'));
            return;
          }

          const columns = sanitizeHeaders(allRows[0].map((c) => String(c ?? '')));
          const rawObjs: Record<string, unknown>[] = [];
          for (let i = 1; i < allRows.length && rawObjs.length < MAX_ROWS_PROCESSED; i++) {
            const row = allRows[i];
            const obj: Record<string, unknown> = {};
            columns.forEach((col, colIdx) => {
              obj[col] = row[colIdx] !== undefined ? row[colIdx] : '';
            });
            rawObjs.push(obj);
          }

          onProgress?.(75, 'Normalizing rows...');
          resolve({
            fileName: file.name,
            fileSizeBytes: file.size,
            fileType: 'csv',
            sheetNames: ['CSV Data'],
            activeSheet: 'CSV Data',
            columns,
            rows: normalizeRows(rawObjs, columns),
          });
        },
        error: (err: Error) => {
          reject(new Error(`Failed to parse CSV: ${err.message}`));
        },
      });
    });
  }

  // Excel (.xlsx / .xls)
  const buffer = await file.arrayBuffer();
  onProgress?.(45, 'Decoding Excel workbook...');
  let workbook: XLSX.WorkBook;
  try {
    workbook = XLSX.read(buffer, { type: 'array', cellDates: false });
  } catch {
    throw new Error('The Excel file appears corrupted or cannot be decoded as .xlsx/.xls.');
  }

  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('The Excel workbook contains no worksheets.');
  }

  // Pick first non-empty sheet as default
  let selectedSheet = workbook.SheetNames[0];
  for (const name of workbook.SheetNames) {
    const s = workbook.Sheets[name];
    if (s && s['!ref']) {
      selectedSheet = name;
      break;
    }
  }

  onProgress?.(75, `Extracting worksheet "${selectedSheet}"...`);
  return extractExcelSheet(workbook, selectedSheet, file.name, file.size);
}

export function parseCsvString(csvText: string, fileName: string): ParsedWorkbookResult {
  const parsed = Papa.parse<string[]>(csvText.trim(), {
    header: false,
    skipEmptyLines: 'greedy',
  });
  const allRows = parsed.data;
  const columns = sanitizeHeaders(allRows[0].map((c) => String(c ?? '')));
  const rows: ParsedRow[] = allRows.slice(1).map((row) => {
    const obj: ParsedRow = {};
    columns.forEach((col, idx) => {
      obj[col] = row[idx] !== undefined ? row[idx] : '';
    });
    return obj;
  });

  return {
    fileName,
    fileSizeBytes: new Blob([csvText]).size,
    fileType: 'csv',
    sheetNames: ['CSV Data'],
    activeSheet: 'CSV Data',
    columns,
    rows,
  };
}
