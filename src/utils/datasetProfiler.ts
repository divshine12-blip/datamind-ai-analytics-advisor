import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import type {
  AnalyzeRequestPayload,
  BroadGroup,
  CategoryFrequency,
  ColumnKind,
  ColumnProfile,
  CorrelationPair,
  DatasetProfile,
  DateStats,
  HistogramBin,
  IssueSeverity,
  NumericStats,
  QualityIssue,
} from '../types/analytics';
import { formatAxisTick } from './formatters';

export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB
export const MAX_PROFILE_ROWS = 100_000;
const MAX_PREVIEW_ROWS = 100;
const MAX_CORRELATION_COLUMNS = 24;
const MAX_UNIQUE_TRACK = 25_000;

const ALLOWED_EXTENSIONS = new Set(['csv', 'xlsx', 'xls']);

const MISSING_TOKENS = new Set([
  '',
  'null',
  'na',
  'n/a',
  'nan',
  'none',
  'nil',
  'undefined',
  '#n/a',
  '#null!',
  '#value!',
  '#ref!',
  '#div/0!',
  '-',
  '--',
  '?',
]);

const BOOLEAN_TRUE = new Set(['true', 'yes', 'y', 't']);
const BOOLEAN_FALSE = new Set(['false', 'no', 'n', 'f']);

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const ID_NAME_PATTERN =
  /(^|[_\s-])(id|ids|uuid|guid|code|sku|ssn|isbn|vin|iban|email|e-mail|phone|mobile|tel|account|invoice|order_?no|order_?num|customer_?no|user_?no|record_?no|serial|ticket|transaction_?ref|ref_?no|hash|token)($|[_\s-])/i;

const STRICT_NUMERIC_PATTERN =
  /^[+-]?[$€£¥₹]?\s*(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[eE][+-]?\d+)?\s*%?$/;

const ISO_DATE_PATTERN =
  /^\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[T\s]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;

const SLASH_DATE_PATTERN =
  /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}(?:\s+\d{1,2}:\d{2}(?::\d{2})?(?:\s*[APap][Mm])?)?$/;

const NAMED_MONTH_PATTERN =
  /^(?:[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{2,4}|\d{1,2}[-\s][A-Za-z]{3,9}[-\s]\d{2,4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?$/;

export type RawCell = string | number | boolean | Date | null | undefined;

export interface ParsedWorkbookSource {
  fileName: string;
  fileSizeBytes: number;
  fileFormat: 'csv' | 'xlsx' | 'xls';
  sheetNames: string[];
  workbook: XLSX.WorkBook | null;
  csvMatrix: RawCell[][] | null;
  csvTotalRows: number;
  csvDelimiter: string | null;
}

export class DatasetValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DatasetValidationError';
  }
}

export function getFileExtension(fileName: string): string {
  const parts = fileName.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

export function validateUploadFile(file: File): 'csv' | 'xlsx' | 'xls' {
  const ext = getFileExtension(file.name);
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new DatasetValidationError(
      `Unsupported file format${ext ? ` (.${ext})` : ''}. Please upload a CSV (.csv) or Excel (.xlsx, .xls) file.`
    );
  }
  if (file.size === 0) {
    throw new DatasetValidationError(
      `The file "${file.name}" is empty (0 bytes). Please upload a dataset containing headers and rows.`
    );
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new DatasetValidationError(
      `The file "${file.name}" exceeds the 50 MB upload limit. Please export a smaller slice or filter unused columns and try again.`
    );
  }
  return ext as 'csv' | 'xlsx' | 'xls';
}

export async function readDatasetSource(file: File): Promise<ParsedWorkbookSource> {
  const format = validateUploadFile(file);

  if (format === 'csv') {
    return parseCsvSource(file);
  }
  return parseExcelSource(file, format);
}

function parseCsvSource(file: File): Promise<ParsedWorkbookSource> {
  return new Promise((resolve, reject) => {
    const matrix: RawCell[][] = [];
    let totalDataRows = 0;
    let hasHeader = false;
    let detectedDelimiter: string | null = null;
    let fatalError: string | null = null;

    Papa.parse<string[]>(file, {
      header: false,
      skipEmptyLines: 'greedy',
      worker: false,
      chunkSize: 1024 * 1024, // 1 MB streaming chunks for responsive handling of large files
      chunk: (results) => {
        if (!detectedDelimiter && results.meta?.delimiter) {
          detectedDelimiter = results.meta.delimiter;
        }
        const rows = results.data;
        if (!Array.isArray(rows)) return;

        for (let i = 0; i < rows.length; i++) {
          const row = rows[i];
          if (!Array.isArray(row) || isRowCompletelyEmpty(row)) continue;

          if (matrix.length < 5 && rowContainsBinaryNulls(row)) {
            fatalError = `The file "${file.name}" appears to contain binary data rather than plain-text CSV values. If this is an Excel file, save it with a .xlsx or .xls extension.`;
            return;
          }

          if (!hasHeader) {
            hasHeader = true;
            matrix.push(row);
          } else {
            totalDataRows += 1;
            if (matrix.length <= MAX_PROFILE_ROWS) {
              matrix.push(row);
            }
          }
        }
      },
      complete: () => {
        if (fatalError) {
          reject(new DatasetValidationError(fatalError));
          return;
        }
        if (matrix.length === 0) {
          reject(
            new DatasetValidationError(
              `No readable content was found in "${file.name}". Verify that it is a plain text CSV with column headers.`
            )
          );
          return;
        }
        if (totalDataRows === 0) {
          reject(
            new DatasetValidationError(
              `"${file.name}" contains only a header row with zero data records. Upload a file with at least one row of data.`
            )
          );
          return;
        }
        resolve({
          fileName: file.name,
          fileSizeBytes: file.size,
          fileFormat: 'csv',
          sheetNames: [],
          workbook: null,
          csvMatrix: matrix,
          csvTotalRows: totalDataRows,
          csvDelimiter: detectedDelimiter,
        });
      },
      error: (err) => {
        fatalError = `Unable to read CSV file "${file.name}": ${err.message || 'malformed syntax'}.`;
        reject(new DatasetValidationError(fatalError));
      },
    });
  });
}

async function parseExcelSource(
  file: File,
  format: 'xlsx' | 'xls'
): Promise<ParsedWorkbookSource> {
  try {
    const buffer = await file.arrayBuffer();
    const workbook = XLSX.read(new Uint8Array(buffer), {
      type: 'array',
      cellDates: true,
      cellFormula: false,
      cellHTML: false,
      cellStyles: false,
      sheetRows: MAX_PROFILE_ROWS + 2,
    });

    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      throw new DatasetValidationError(
        `The workbook "${file.name}" does not contain any readable worksheets.`
      );
    }

    return {
      fileName: file.name,
      fileSizeBytes: file.size,
      fileFormat: format,
      sheetNames: [...workbook.SheetNames],
      workbook,
      csvMatrix: null,
      csvTotalRows: 0,
      csvDelimiter: null,
    };
  } catch (err) {
    if (err instanceof DatasetValidationError) throw err;
    throw new DatasetValidationError(
      `Could not parse Excel workbook "${file.name}". The file may be corrupted, password-protected, or not a valid .${format} file.`
    );
  }
}

export function profileDatasetSource(
  source: ParsedWorkbookSource,
  requestedSheet?: string
): DatasetProfile {
  let rawMatrix: RawCell[][];
  let activeSheet: string | null = null;
  let totalRows = 0;

  if (source.fileFormat === 'csv') {
    rawMatrix = source.csvMatrix ?? [];
    totalRows = source.csvTotalRows;
  } else {
    if (!source.workbook) {
      throw new DatasetValidationError('Excel workbook data is unavailable. Please upload the file again.');
    }
    activeSheet =
      requestedSheet && source.sheetNames.includes(requestedSheet)
        ? requestedSheet
        : findFirstNonEmptySheet(source.workbook, source.sheetNames);

    const worksheet = source.workbook.Sheets[activeSheet];
    if (!worksheet) {
      throw new DatasetValidationError(`Worksheet "${activeSheet}" could not be read.`);
    }

    const sheetMatrix = XLSX.utils.sheet_to_json<RawCell[]>(worksheet, {
      header: 1,
      defval: null,
      raw: true,
      blankrows: false,
    });

    rawMatrix = sheetMatrix.filter((row) => Array.isArray(row) && !isRowCompletelyEmpty(row));

    const ref = worksheet['!ref'];
    let refDataRows = Math.max(0, rawMatrix.length - 1);
    if (ref) {
      try {
        const range = XLSX.utils.decode_range(ref);
        const estimated = range.e.r - range.s.r;
        if (estimated > refDataRows && rawMatrix.length - 1 >= MAX_PROFILE_ROWS) {
          refDataRows = estimated;
        }
      } catch {
        // Fallback to extracted row count when !ref cannot be decoded
      }
    }
    totalRows = Math.max(refDataRows, Math.max(0, rawMatrix.length - 1));
  }

  if (rawMatrix.length === 0) {
    throw new DatasetValidationError(
      activeSheet
        ? `Worksheet "${activeSheet}" is empty. Select a different sheet or upload another file.`
        : `No columns were detected in "${source.fileName}".`
    );
  }

  const headerRow = rawMatrix[0];
  const dataRowsAll = rawMatrix.slice(1, MAX_PROFILE_ROWS + 1);
  if (dataRowsAll.length === 0) {
    throw new DatasetValidationError(
      activeSheet
        ? `Worksheet "${activeSheet}" has column headers but zero data rows.`
        : `"${source.fileName}" has column headers but zero data rows.`
    );
  }

  const maxColCount = Math.min(
    250,
    Math.max(
      headerRow.length,
      ...dataRowsAll.slice(0, 50).map((row) => row.length)
    )
  );

  if (maxColCount === 0) {
    throw new DatasetValidationError(`No columns were found in "${source.fileName}".`);
  }

  const headers = normalizeHeaders(headerRow, maxColCount);
  const profiledRows = dataRowsAll.length;
  const isTruncated = totalRows > profiledRows;

  // Duplicate row check using unit separator across profiled rows
  const seenRowSignatures = new Set<string>();
  let duplicateRows = 0;

  const previewRows: Array<Array<string | number | boolean | null>> = [];

  for (let r = 0; r < profiledRows; r++) {
    const row = dataRowsAll[r];
    const parts = new Array<string>(headers.length);
    const previewRow = r < MAX_PREVIEW_ROWS ? new Array<string | number | boolean | null>(headers.length) : null;

    for (let c = 0; c < headers.length; c++) {
      const cell = c < row.length ? row[c] : null;
      const normalized = normalizePreviewCell(cell);
      parts[c] = normalized === null ? '\u0000' : String(normalized).trim();
      if (previewRow) {
        previewRow[c] = normalized;
      }
    }

    const signature = parts.join('\u001f');
    if (seenRowSignatures.has(signature)) {
      duplicateRows += 1;
    } else {
      seenRowSignatures.add(signature);
    }

    if (previewRow) {
      previewRows.push(previewRow);
    }
  }

  const numericVectors = new Map<number, Array<number | null>>();
  const columns: ColumnProfile[] = [];
  const qualityIssues: QualityIssue[] = [];

  if (duplicateRows > 0) {
    const dupPct = (duplicateRows / profiledRows) * 100;
    qualityIssues.push({
      id: 'duplicate-rows',
      category: 'Duplicate records',
      severity: dupPct >= 5 ? 'high' : dupPct >= 1 ? 'medium' : 'low',
      column: null,
      count: duplicateRows,
      percent: round2(dupPct),
      description: `${duplicateRows.toLocaleString()} exact duplicate row${duplicateRows === 1 ? '' : 's'} (${dupPct.toFixed(1)}% of profiled records) share identical values across every column.`,
    });
  }

  let missingCells = 0;
  let columnsWithMissing = 0;
  let totalOutlierCells = 0;
  let inconsistencyIssueCount = 0;
  let constantColumnCount = 0;

  for (let c = 0; c < headers.length; c++) {
    const colName = headers[c];
    const { profile, numericSeries, issues } = profileColumn(colName, c, dataRowsAll);
    columns.push(profile);

    missingCells += profile.missingCount;
    if (profile.missingCount > 0) columnsWithMissing += 1;
    if (profile.numericStats) totalOutlierCells += profile.numericStats.outlierCount;
    if (profile.isConstant) constantColumnCount += 1;

    for (const issue of issues) {
      qualityIssues.push(issue);
      if (
        issue.category === 'Inconsistent casing' ||
        issue.category === 'Whitespace padding' ||
        issue.category === 'Mixed data types'
      ) {
        inconsistencyIssueCount += 1;
      }
    }

    if (
      numericSeries &&
      profile.kind === 'numerical' &&
      !profile.isConstant &&
      numericVectors.size < MAX_CORRELATION_COLUMNS
    ) {
      numericVectors.set(c, numericSeries);
    }
  }

  const totalCells = profiledRows * headers.length;
  const missingCellsPercent = totalCells > 0 ? (missingCells / totalCells) * 100 : 0;
  const completenessPercent = Math.max(0, 100 - missingCellsPercent);
  const duplicateRowsPercent = profiledRows > 0 ? (duplicateRows / profiledRows) * 100 : 0;

  const correlations = computeCorrelations(headers, numericVectors, profiledRows);

  const severityOrder: Record<IssueSeverity, number> = { high: 0, medium: 1, low: 2 };
  qualityIssues.sort((a, b) => {
    const sevDiff = severityOrder[a.severity] - severityOrder[b.severity];
    if (sevDiff !== 0) return sevDiff;
    return b.count - a.count;
  });

  const numericalCount = columns.filter((col) => col.kind === 'numerical').length;
  const categoricalCount = columns.filter((col) => col.kind === 'categorical').length;
  const datetimeCount = columns.filter((col) => col.kind === 'datetime').length;
  const booleanCount = columns.filter((col) => col.kind === 'boolean').length;
  const identifierCount = columns.filter((col) => col.kind === 'identifier').length;
  const textCount = columns.filter((col) => col.kind === 'text').length;

  return {
    fileName: source.fileName,
    fileSizeBytes: source.fileSizeBytes,
    fileFormat: source.fileFormat,
    sheetNames: source.sheetNames,
    activeSheet,
    detectedDelimiter: source.csvDelimiter,
    totalRows,
    profiledRows,
    isTruncated,
    totalColumns: headers.length,
    numericalCount,
    categoricalCount,
    datetimeCount,
    booleanCount,
    identifierCount,
    textCount,
    totalCells,
    missingCells,
    missingCellsPercent: round2(missingCellsPercent),
    completenessPercent: round2(completenessPercent),
    columnsWithMissing,
    duplicateRows,
    duplicateRowsPercent: round2(duplicateRowsPercent),
    totalOutlierCells,
    inconsistencyIssueCount,
    constantColumnCount,
    headers,
    previewRows,
    columns,
    correlations,
    qualityIssues,
    parsedAt: new Date().toISOString(),
  };
}

function findFirstNonEmptySheet(workbook: XLSX.WorkBook, sheetNames: string[]): string {
  for (const name of sheetNames) {
    const ws = workbook.Sheets[name];
    if (ws && ws['!ref']) {
      const sample = XLSX.utils.sheet_to_json<RawCell[]>(ws, {
        header: 1,
        range: 0,
        blankrows: false,
      });
      if (sample.length >= 2) return name;
    }
  }
  return sheetNames[0];
}

function rowContainsBinaryNulls(row: RawCell[]): boolean {
  for (let i = 0; i < row.length; i++) {
    const cell = row[i];
    if (typeof cell === 'string' && cell.includes('\u0000')) {
      return true;
    }
  }
  return false;
}

function isRowCompletelyEmpty(row: RawCell[]): boolean {
  for (let i = 0; i < row.length; i++) {
    const cell = row[i];
    if (cell === null || cell === undefined) continue;
    if (typeof cell === 'string') {
      if (cell.trim() !== '') return false;
    } else if (typeof cell === 'number') {
      if (!Number.isNaN(cell)) return false;
    } else if (cell instanceof Date) {
      if (!Number.isNaN(cell.getTime())) return false;
    } else {
      return false;
    }
  }
  return true;
}

function normalizeHeaders(headerRow: RawCell[], colCount: number): string[] {
  const seen = new Map<string, number>();
  const result: string[] = [];

  for (let i = 0; i < colCount; i++) {
    const raw = i < headerRow.length ? headerRow[i] : null;
    let label =
      raw === null || raw === undefined
        ? ''
        : raw instanceof Date
          ? formatIsoDate(raw)
          : String(raw).replace(/^\uFEFF/, '').replace(/\s+/g, ' ').trim();

    if (!label) {
      label = `Column_${i + 1}`;
    }
    if (UNSAFE_KEYS.has(label)) {
      label = `col_${label}`;
    }

    const baseKey = label.toLowerCase();
    const existingCount = seen.get(baseKey) ?? 0;
    seen.set(baseKey, existingCount + 1);
    result.push(existingCount === 0 ? label : `${label}_${existingCount + 1}`);
  }

  return result;
}

function normalizePreviewCell(cell: RawCell): string | number | boolean | null {
  if (cell === null || cell === undefined) return null;
  if (cell instanceof Date) {
    return Number.isNaN(cell.getTime()) ? null : formatIsoDate(cell);
  }
  if (typeof cell === 'number') {
    return Number.isFinite(cell) ? cell : null;
  }
  if (typeof cell === 'boolean') return cell;
  const trimmed = cell.trim();
  if (MISSING_TOKENS.has(trimmed.toLowerCase())) return null;
  return trimmed;
}

function parseStrictNumber(cell: RawCell): number | null {
  if (typeof cell === 'number') {
    return Number.isFinite(cell) ? cell : null;
  }
  if (typeof cell !== 'string') return null;
  const trimmed = cell.trim();
  if (!trimmed || !STRICT_NUMERIC_PATTERN.test(trimmed)) return null;
  const cleaned = trimmed.replace(/[$€£¥₹,%\s]/g, '');
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function parseStrictDate(cell: RawCell): number | null {
  if (cell instanceof Date) {
    const ms = cell.getTime();
    return Number.isNaN(ms) ? null : ms;
  }
  if (typeof cell !== 'string') return null;
  const trimmed = cell.trim();
  if (trimmed.length < 6 || trimmed.length > 40) return null;
  if (
    !ISO_DATE_PATTERN.test(trimmed) &&
    !SLASH_DATE_PATTERN.test(trimmed) &&
    !NAMED_MONTH_PATTERN.test(trimmed)
  ) {
    return null;
  }

  const parsed = Date.parse(trimmed);
  if (Number.isNaN(parsed)) {
    // Handle DD/MM/YYYY or DD-MM-YYYY cleanly when first token > 12
    const match = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (match) {
      const first = Number(match[1]);
      const second = Number(match[2]);
      const year = Number(match[3]);
      if (first > 12 && first <= 31 && second >= 1 && second <= 12) {
        const utc = Date.UTC(year, second - 1, first);
        return Number.isNaN(utc) ? null : utc;
      }
    }
    return null;
  }

  const year = new Date(parsed).getUTCFullYear();
  if (year < 1800 || year > 2200) return null;
  return parsed;
}

function parseStrictBoolean(cell: RawCell): boolean | null {
  if (typeof cell === 'boolean') return cell;
  if (typeof cell !== 'string') return null;
  const lower = cell.trim().toLowerCase();
  if (BOOLEAN_TRUE.has(lower)) return true;
  if (BOOLEAN_FALSE.has(lower)) return false;
  return null;
}

function formatIsoDate(date: Date): string {
  const hasTime =
    date.getUTCHours() !== 0 ||
    date.getUTCMinutes() !== 0 ||
    date.getUTCSeconds() !== 0;
  return hasTime ? date.toISOString().slice(0, 19).replace('T', ' ') : date.toISOString().slice(0, 10);
}

function profileColumn(
  name: string,
  index: number,
  rows: RawCell[][]
): {
  profile: ColumnProfile;
  numericSeries: Array<number | null> | null;
  issues: QualityIssue[];
} {
  const totalCount = rows.length;
  let missingCount = 0;
  let numericCount = 0;
  let dateCount = 0;
  let booleanCount = 0;
  let integerCount = 0;
  let whitespaceIssueCount = 0;
  let stringLengthSum = 0;

  const freqMap = new Map<string, number>();
  const casingMap = new Map<string, Set<string>>();
  const numericValues: number[] = [];
  const numericSeries = new Array<number | null>(totalCount).fill(null);
  const dateValues: number[] = [];
  const sampleValues: string[] = [];
  const sampleSeen = new Set<string>();

  for (let r = 0; r < totalCount; r++) {
    const raw = index < rows[r].length ? rows[r][index] : null;
    if (raw === null || raw === undefined) {
      missingCount += 1;
      continue;
    }

    if (typeof raw === 'string') {
      const trimmed = raw.trim();
      if (MISSING_TOKENS.has(trimmed.toLowerCase())) {
        missingCount += 1;
        continue;
      }
      if (raw !== trimmed || /\s{2,}/.test(trimmed)) {
        whitespaceIssueCount += 1;
      }

      stringLengthSum += trimmed.length;
      if (freqMap.size < MAX_UNIQUE_TRACK || freqMap.has(trimmed)) {
        freqMap.set(trimmed, (freqMap.get(trimmed) ?? 0) + 1);
      }

      if (/[a-zA-Z]/.test(trimmed) && casingMap.size < 4000) {
        const lower = trimmed.toLowerCase();
        let variants = casingMap.get(lower);
        if (!variants) {
          variants = new Set<string>();
          casingMap.set(lower, variants);
        }
        if (variants.size < 4) variants.add(trimmed);
      }

      if (sampleValues.length < 6 && !sampleSeen.has(trimmed)) {
        sampleSeen.add(trimmed);
        sampleValues.push(trimmed.slice(0, 80));
      }

      const boolVal = parseStrictBoolean(trimmed);
      if (boolVal !== null) {
        booleanCount += 1;
      }

      const numVal = parseStrictNumber(trimmed);
      if (numVal !== null) {
        numericCount += 1;
        numericValues.push(numVal);
        numericSeries[r] = numVal;
        if (Number.isInteger(numVal)) integerCount += 1;
      } else {
        const dateVal = parseStrictDate(trimmed);
        if (dateVal !== null) {
          dateCount += 1;
          dateValues.push(dateVal);
        }
      }
      continue;
    }

    if (typeof raw === 'number') {
      if (!Number.isFinite(raw)) {
        missingCount += 1;
        continue;
      }
      const key = String(raw);
      stringLengthSum += key.length;
      if (freqMap.size < MAX_UNIQUE_TRACK || freqMap.has(key)) {
        freqMap.set(key, (freqMap.get(key) ?? 0) + 1);
      }
      if (sampleValues.length < 6 && !sampleSeen.has(key)) {
        sampleSeen.add(key);
        sampleValues.push(key);
      }
      numericCount += 1;
      numericValues.push(raw);
      numericSeries[r] = raw;
      if (Number.isInteger(raw)) integerCount += 1;
      continue;
    }

    if (typeof raw === 'boolean') {
      const key = raw ? 'True' : 'False';
      stringLengthSum += key.length;
      if (freqMap.size < MAX_UNIQUE_TRACK || freqMap.has(key)) {
        freqMap.set(key, (freqMap.get(key) ?? 0) + 1);
      }
      if (sampleValues.length < 6 && !sampleSeen.has(key)) {
        sampleSeen.add(key);
        sampleValues.push(key);
      }
      booleanCount += 1;
      continue;
    }

    if (raw instanceof Date) {
      const ms = raw.getTime();
      if (Number.isNaN(ms)) {
        missingCount += 1;
        continue;
      }
      const key = formatIsoDate(raw);
      stringLengthSum += key.length;
      if (freqMap.size < MAX_UNIQUE_TRACK || freqMap.has(key)) {
        freqMap.set(key, (freqMap.get(key) ?? 0) + 1);
      }
      if (sampleValues.length < 6 && !sampleSeen.has(key)) {
        sampleSeen.add(key);
        sampleValues.push(key);
      }
      dateCount += 1;
      dateValues.push(ms);
    }
  }

  const nonNullCount = totalCount - missingCount;
  const missingPercent = totalCount > 0 ? (missingCount / totalCount) * 100 : 0;
  const uniqueCount = freqMap.size;
  const uniqueRatio = nonNullCount > 0 ? uniqueCount / nonNullCount : 0;
  const avgLength = nonNullCount > 0 ? stringLengthSum / nonNullCount : 0;

  const numericRatio = nonNullCount > 0 ? numericCount / nonNullCount : 0;
  const dateRatio = nonNullCount > 0 ? dateCount / nonNullCount : 0;
  const booleanRatio = nonNullCount > 0 ? booleanCount / nonNullCount : 0;
  const allIntegers = numericCount > 0 && integerCount === numericCount;

  const matchesIdName = ID_NAME_PATTERN.test(name);
  let kind: ColumnKind = 'categorical';
  let mixedTypeCount = 0;

  if (nonNullCount === 0) {
    kind = 'categorical';
  } else if (booleanRatio >= 0.95 && uniqueCount <= 2) {
    kind = 'boolean';
    mixedTypeCount = nonNullCount - booleanCount;
  } else if (dateRatio >= 0.85) {
    kind = 'datetime';
    mixedTypeCount = nonNullCount - dateCount;
  } else if (numericRatio >= 0.85) {
    const looksLikeId = matchesIdName && allIntegers && uniqueRatio >= 0.92 && nonNullCount >= 10;
    kind = looksLikeId ? 'identifier' : 'numerical';
    mixedTypeCount = nonNullCount - numericCount;
  } else if (matchesIdName && uniqueRatio >= 0.9 && nonNullCount >= 10) {
    kind = 'identifier';
  } else if (uniqueRatio >= 0.65 && avgLength >= 34 && nonNullCount >= 12) {
    kind = 'text';
  } else if (uniqueRatio >= 0.96 && uniqueCount >= 30 && !avgHasSpaces(sampleValues)) {
    kind = 'identifier';
  } else {
    kind = 'categorical';
    if (numericRatio >= 0.25 && numericRatio < 0.85) {
      mixedTypeCount = Math.min(numericCount, nonNullCount - numericCount);
    }
  }

  const broadGroup: BroadGroup =
    kind === 'numerical'
      ? 'numerical'
      : kind === 'categorical' || kind === 'boolean'
        ? 'categorical'
        : 'other';

  const isConstant = nonNullCount > 0 && uniqueCount <= 1;

  const sortedFreqs = Array.from(freqMap.entries()).sort((a, b) => b[1] - a[1]);
  const topCategories: CategoryFrequency[] = sortedFreqs.slice(0, 12).map(([value, count]) => ({
    value: value.length > 60 ? `${value.slice(0, 57)}...` : value,
    count,
    percent: nonNullCount > 0 ? round2((count / nonNullCount) * 100) : 0,
  }));

  const isNearConstant =
    !isConstant &&
    nonNullCount >= 20 &&
    sortedFreqs.length > 0 &&
    sortedFreqs[0][1] / nonNullCount >= 0.98;

  const isPotentialId =
    kind === 'identifier' ||
    (matchesIdName && uniqueRatio >= 0.9 && nonNullCount >= 10);

  let casingVariantCount = 0;
  const casingExamples: string[] = [];
  if (kind === 'categorical') {
    for (const variants of casingMap.values()) {
      if (variants.size > 1) {
        casingVariantCount += 1;
        if (casingExamples.length < 3) {
          casingExamples.push(Array.from(variants).slice(0, 3).join(' / '));
        }
      }
    }
  }

  const numericStats =
    kind === 'numerical' && numericValues.length > 0
      ? computeNumericStats(numericValues, allIntegers)
      : null;

  const dateStats =
    kind === 'datetime' && dateValues.length > 0
      ? computeDateStats(dateValues)
      : null;

  const issues: QualityIssue[] = [];

  if (missingCount > 0) {
    issues.push({
      id: `missing-${index}`,
      category: 'Missing values',
      severity: missingPercent >= 20 ? 'high' : missingPercent >= 5 ? 'medium' : 'low',
      column: name,
      count: missingCount,
      percent: round2(missingPercent),
      description: `${missingCount.toLocaleString()} missing value${missingCount === 1 ? '' : 's'} (${missingPercent.toFixed(1)}% of rows).`,
    });
  }

  if (mixedTypeCount > 0) {
    const pct = nonNullCount > 0 ? (mixedTypeCount / nonNullCount) * 100 : 0;
    issues.push({
      id: `mixed-${index}`,
      category: 'Mixed data types',
      severity: pct >= 5 ? 'high' : 'medium',
      column: name,
      count: mixedTypeCount,
      percent: round2(pct),
      description: `${mixedTypeCount.toLocaleString()} value${mixedTypeCount === 1 ? '' : 's'} (${pct.toFixed(1)}%) do not match the column's primary ${kind} format.`,
    });
  }

  if (numericStats && numericStats.outlierCount > 0 && uniqueCount > 4) {
    issues.push({
      id: `outlier-${index}`,
      category: 'Potential outliers',
      severity:
        numericStats.outlierPercent >= 8
          ? 'high'
          : numericStats.outlierPercent >= 2
            ? 'medium'
            : 'low',
      column: name,
      count: numericStats.outlierCount,
      percent: numericStats.outlierPercent,
      description: `${numericStats.outlierCount.toLocaleString()} value${numericStats.outlierCount === 1 ? '' : 's'} (${numericStats.outlierPercent.toFixed(1)}%) fall outside Tukey IQR bounds [${formatAxisTick(numericStats.lowerFence)}, ${formatAxisTick(numericStats.upperFence)}].`,
    });
  }

  if (casingVariantCount > 0) {
    issues.push({
      id: `casing-${index}`,
      category: 'Inconsistent casing',
      severity: casingVariantCount >= 3 ? 'medium' : 'low',
      column: name,
      count: casingVariantCount,
      percent: uniqueCount > 0 ? round2((casingVariantCount / uniqueCount) * 100) : 0,
      description: `${casingVariantCount} category label group${casingVariantCount === 1 ? '' : 's'} vary only by capitalization (e.g., ${casingExamples.join('; ')}).`,
    });
  }

  if (whitespaceIssueCount > 0) {
    const pct = nonNullCount > 0 ? (whitespaceIssueCount / nonNullCount) * 100 : 0;
    issues.push({
      id: `whitespace-${index}`,
      category: 'Whitespace padding',
      severity: pct >= 10 ? 'medium' : 'low',
      column: name,
      count: whitespaceIssueCount,
      percent: round2(pct),
      description: `${whitespaceIssueCount.toLocaleString()} cell${whitespaceIssueCount === 1 ? '' : 's'} contain extra leading, trailing, or consecutive spaces.`,
    });
  }

  if (isConstant && nonNullCount > 0) {
    issues.push({
      id: `constant-${index}`,
      category: 'Constant column',
      severity: 'medium',
      column: name,
      count: nonNullCount,
      percent: 100,
      description: `Every populated record holds the same single value ("${sampleValues[0] ?? ''}"), providing zero predictive variance.`,
    });
  } else if (isNearConstant && sortedFreqs.length > 0) {
    const domPct = (sortedFreqs[0][1] / nonNullCount) * 100;
    issues.push({
      id: `near-constant-${index}`,
      category: 'Near-constant column',
      severity: 'low',
      column: name,
      count: sortedFreqs[0][1],
      percent: round2(domPct),
      description: `A single value ("${sortedFreqs[0][0].slice(0, 32)}") accounts for ${domPct.toFixed(1)}% of populated entries.`,
    });
  }

  if (isPotentialId) {
    issues.push({
      id: `id-${index}`,
      category: 'High-cardinality identifier',
      severity: 'low',
      column: name,
      count: uniqueCount,
      percent: round2(uniqueRatio * 100),
      description: `Appears to be a unique identifier (${uniqueCount.toLocaleString()} distinct values); exclude from modeling features to prevent overfitting.`,
    });
  }

  if (numericStats && nonNullCount >= 20 && Math.abs(numericStats.skewness) >= 2 && uniqueCount > 4) {
    const direction = numericStats.skewness > 0 ? 'right-skewed' : 'left-skewed';
    issues.push({
      id: `skew-${index}`,
      category: 'Skewed distribution',
      severity: Math.abs(numericStats.skewness) >= 4 ? 'medium' : 'low',
      column: name,
      count: nonNullCount,
      percent: 100,
      description: `Strongly ${direction} (skewness ${numericStats.skewness.toFixed(2)}); consider log or power transformation for linear and distance-based models.`,
    });
  }

  return {
    profile: {
      index,
      name,
      kind,
      broadGroup,
      totalCount,
      nonNullCount,
      missingCount,
      missingPercent: round2(missingPercent),
      uniqueCount,
      uniqueRatio: round4(uniqueRatio),
      sampleValues,
      topCategories,
      numericStats,
      dateStats,
      mixedTypeCount,
      whitespaceIssueCount,
      casingVariantCount,
      casingExamples,
      isConstant,
      isNearConstant,
      isPotentialId,
    },
    numericSeries: kind === 'numerical' ? numericSeries : null,
    issues,
  };
}

function avgHasSpaces(samples: string[]): boolean {
  if (samples.length === 0) return false;
  const withSpaces = samples.filter((s) => /\s/.test(s)).length;
  return withSpaces / samples.length >= 0.5;
}

function computeNumericStats(values: number[], isInteger: boolean): NumericStats {
  const n = values.length;
  const sorted = [...values].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[n - 1];
  const q1 = quantile(sorted, 0.25);
  const median = quantile(sorted, 0.5);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;

  let sum = 0;
  let zeroCount = 0;
  let negativeCount = 0;
  for (let i = 0; i < n; i++) {
    const v = values[i];
    sum += v;
    if (v === 0) zeroCount += 1;
    if (v < 0) negativeCount += 1;
  }
  const mean = sum / n;

  let m2 = 0;
  let m3 = 0;
  for (let i = 0; i < n; i++) {
    const diff = values[i] - mean;
    const sq = diff * diff;
    m2 += sq;
    m3 += sq * diff;
  }

  const variance = n > 1 ? m2 / (n - 1) : 0;
  const rawStdDev = Math.sqrt(variance);
  const stdDev = Number.isFinite(rawStdDev) ? rawStdDev : 0;
  const rawSkewness =
    n > 2 && stdDev > 0
      ? (n / ((n - 1) * (n - 2))) * (m3 / Math.pow(stdDev, 3))
      : 0;
  const skewness = Number.isFinite(rawSkewness) ? rawSkewness : 0;

  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;
  let outlierCount = 0;
  if (iqr > 0 && Number.isFinite(lowerFence) && Number.isFinite(upperFence)) {
    for (let i = 0; i < n; i++) {
      if (sorted[i] < lowerFence || sorted[i] > upperFence) {
        outlierCount += 1;
      }
    }
  }

  const histogram = buildHistogram(sorted, min, max, isInteger);

  return {
    min: round4(safeFinite(min)),
    q1: round4(safeFinite(q1)),
    median: round4(safeFinite(median)),
    mean: round4(safeFinite(mean)),
    q3: round4(safeFinite(q3)),
    max: round4(safeFinite(max)),
    stdDev: round4(safeFinite(stdDev)),
    skewness: round2(safeFinite(skewness)),
    iqr: round4(safeFinite(iqr)),
    lowerFence: round4(safeFinite(lowerFence)),
    upperFence: round4(safeFinite(upperFence)),
    outlierCount,
    outlierPercent: round2(safeFinite((outlierCount / n) * 100)),
    zeroCount,
    negativeCount,
    isInteger,
    histogram,
  };
}

function quantile(sorted: number[], p: number): number {
  const n = sorted.length;
  if (n === 0) return 0;
  if (n === 1) return sorted[0];
  const pos = (n - 1) * p;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function buildHistogram(
  sorted: number[],
  min: number,
  max: number,
  isInteger: boolean
): HistogramBin[] {
  if (min === max) {
    return [
      {
        label: formatAxisTick(min),
        min,
        max,
        count: sorted.length,
      },
    ];
  }

  const distinctSmall = new Set<number>();
  if (isInteger) {
    for (let i = 0; i < sorted.length && distinctSmall.size <= 12; i++) {
      distinctSmall.add(sorted[i]);
    }
  }

  if (isInteger && distinctSmall.size <= 12) {
    const counts = new Map<number, number>();
    for (const v of sorted) {
      counts.set(v, (counts.get(v) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => a[0] - b[0])
      .map(([value, count]) => ({
        label: String(value),
        min: value,
        max: value,
        count,
      }));
  }

  const binCount = Math.max(6, Math.min(12, Math.ceil(Math.sqrt(sorted.length))));
  const width = (max - min) / binCount;
  const bins: HistogramBin[] = Array.from({ length: binCount }, (_, idx) => {
    const start = min + idx * width;
    const end = idx === binCount - 1 ? max : start + width;
    return {
      label: `${formatAxisTick(start)}–${formatAxisTick(end)}`,
      min: round4(start),
      max: round4(end),
      count: 0,
    };
  });

  for (let i = 0; i < sorted.length; i++) {
    const idx = Math.min(binCount - 1, Math.floor((sorted[i] - min) / width));
    bins[idx].count += 1;
  }

  return bins;
}

function computeDateStats(timestamps: number[]): DateStats {
  let nonDecreasing = true;
  let nonIncreasing = true;
  for (let i = 1; i < timestamps.length; i++) {
    if (timestamps[i] < timestamps[i - 1]) nonDecreasing = false;
    if (timestamps[i] > timestamps[i - 1]) nonIncreasing = false;
  }

  const sorted = [...timestamps].sort((a, b) => a - b);
  const minMs = sorted[0];
  const maxMs = sorted[sorted.length - 1];
  const spanDays = Math.max(0, Math.round((maxMs - minMs) / 86_400_000));

  const diffs: number[] = [];
  for (let i = 1; i < sorted.length; i++) {
    const d = sorted[i] - sorted[i - 1];
    if (d > 0) diffs.push(d);
  }

  let estimatedCadence = 'Single timestamp';
  if (diffs.length > 0) {
    diffs.sort((a, b) => a - b);
    const medianHours = diffs[Math.floor(diffs.length / 2)] / 3_600_000;
    if (medianHours < 0.9) estimatedCadence = 'Sub-hourly';
    else if (medianHours <= 2) estimatedCadence = 'Hourly';
    else if (medianHours >= 20 && medianHours <= 28) estimatedCadence = 'Daily';
    else if (medianHours >= 144 && medianHours <= 192) estimatedCadence = 'Weekly';
    else if (medianHours >= 640 && medianHours <= 792) estimatedCadence = 'Monthly';
    else if (medianHours >= 2000 && medianHours <= 2300) estimatedCadence = 'Quarterly';
    else if (medianHours >= 8400 && medianHours <= 9000) estimatedCadence = 'Yearly';
    else estimatedCadence = 'Irregular intervals';
  }

  return {
    minDate: formatIsoDate(new Date(minMs)),
    maxDate: formatIsoDate(new Date(maxMs)),
    spanDays,
    estimatedCadence,
    isMonotonic: nonDecreasing || nonIncreasing,
    validCount: timestamps.length,
  };
}

function computeCorrelations(
  headers: string[],
  numericVectors: Map<number, Array<number | null>>,
  rowCount: number
): CorrelationPair[] {
  const colIndices = Array.from(numericVectors.keys());
  if (colIndices.length < 2) return [];

  const pairs: CorrelationPair[] = [];
  for (let i = 0; i < colIndices.length; i++) {
    const idxA = colIndices[i];
    const vecA = numericVectors.get(idxA)!;
    for (let j = i + 1; j < colIndices.length; j++) {
      const idxB = colIndices[j];
      const vecB = numericVectors.get(idxB)!;

      let n = 0;
      let sumA = 0;
      let sumB = 0;
      for (let r = 0; r < rowCount; r++) {
        const a = vecA[r];
        const b = vecB[r];
        if (a !== null && b !== null) {
          n += 1;
          sumA += a;
          sumB += b;
        }
      }
      if (n < 5) continue;

      const meanA = sumA / n;
      const meanB = sumB / n;
      let cov = 0;
      let varA = 0;
      let varB = 0;
      for (let r = 0; r < rowCount; r++) {
        const a = vecA[r];
        const b = vecB[r];
        if (a !== null && b !== null) {
          const da = a - meanA;
          const db = b - meanB;
          cov += da * db;
          varA += da * da;
          varB += db * db;
        }
      }

      if (varA <= 0 || varB <= 0) continue;
      const denom = Math.sqrt(varA * varB);
      if (!Number.isFinite(denom) || denom <= 0) continue;
      const rVal = Math.max(-1, Math.min(1, cov / denom));
      if (Number.isFinite(rVal) && Math.abs(rVal) >= 0.15) {
        pairs.push({
          columnA: headers[idxA],
          columnB: headers[idxB],
          coefficient: Math.max(-1, Math.min(1, round3(rVal))),
          sampleSize: n,
        });
      }
    }
  }

  pairs.sort((a, b) => Math.abs(b.coefficient) - Math.abs(a.coefficient));
  return pairs.slice(0, 30);
}

export function buildAnalyzePayload(
  profile: DatasetProfile,
  businessGoal: string
): AnalyzeRequestPayload {
  const columns = profile.columns.slice(0, 120).map((col) => ({
    name: col.name.slice(0, 100),
    kind: col.kind,
    missingCount: col.missingCount,
    missingPercent: col.missingPercent,
    uniqueCount: col.uniqueCount,
    isConstant: col.isConstant,
    isNearConstant: col.isNearConstant,
    isPotentialId: col.isPotentialId,
    mixedTypeCount: col.mixedTypeCount,
    whitespaceIssueCount: col.whitespaceIssueCount,
    casingVariantCount: col.casingVariantCount,
    sampleValues: col.sampleValues.slice(0, 5).map((v) => v.slice(0, 80)),
    topValues: col.topCategories.slice(0, 6).map((cat) => ({
      value: cat.value.slice(0, 60),
      count: cat.count,
      percent: cat.percent,
    })),
    numeric: col.numericStats
      ? {
          min: col.numericStats.min,
          q1: col.numericStats.q1,
          median: col.numericStats.median,
          mean: col.numericStats.mean,
          q3: col.numericStats.q3,
          max: col.numericStats.max,
          stdDev: col.numericStats.stdDev,
          skewness: col.numericStats.skewness,
          outlierCount: col.numericStats.outlierCount,
          zeroCount: col.numericStats.zeroCount,
          negativeCount: col.numericStats.negativeCount,
          isInteger: col.numericStats.isInteger,
        }
      : null,
    datetime: col.dateStats
      ? {
          minDate: col.dateStats.minDate,
          maxDate: col.dateStats.maxDate,
          spanDays: col.dateStats.spanDays,
          estimatedCadence: col.dateStats.estimatedCadence,
          isMonotonic: col.dateStats.isMonotonic,
        }
      : null,
  }));

  const cappedHeaders = profile.headers.slice(0, 40);
  const sampleRows = profile.previewRows.slice(0, 6).map((row) => {
    const obj: Record<string, string | number | boolean | null> = {};
    for (let i = 0; i < cappedHeaders.length; i++) {
      const key = UNSAFE_KEYS.has(cappedHeaders[i])
        ? `col_${i + 1}`
        : cappedHeaders[i].slice(0, 80);
      const val = row[i];
      obj[key] = typeof val === 'string' ? val.slice(0, 100) : (val ?? null);
    }
    return obj;
  });

  return {
    fileName: profile.fileName.slice(0, 140),
    fileFormat: profile.fileFormat,
    activeSheet: profile.activeSheet ? profile.activeSheet.slice(0, 80) : null,
    businessGoal: businessGoal.trim().slice(0, 400),
    totalRows: profile.totalRows,
    profiledRows: profile.profiledRows,
    isTruncated: profile.isTruncated,
    totalColumns: profile.totalColumns,
    numericalCount: profile.numericalCount,
    categoricalCount: profile.categoricalCount,
    datetimeCount: profile.datetimeCount,
    booleanCount: profile.booleanCount,
    identifierCount: profile.identifierCount,
    textCount: profile.textCount,
    missingCells: profile.missingCells,
    missingCellsPercent: profile.missingCellsPercent,
    completenessPercent: profile.completenessPercent,
    duplicateRows: profile.duplicateRows,
    duplicateRowsPercent: profile.duplicateRowsPercent,
    totalOutlierCells: profile.totalOutlierCells,
    columns,
    correlations: profile.correlations.slice(0, 20),
    qualityIssues: profile.qualityIssues.slice(0, 60).map((issue) => ({
      category: issue.category,
      severity: issue.severity,
      column: issue.column ? issue.column.slice(0, 100) : null,
      count: issue.count,
      percent: issue.percent,
      description: issue.description.slice(0, 220),
    })),
    sampleRows,
  };
}

function safeFinite(n: number): number {
  return Number.isFinite(n) ? n : 0;
}

function round2(n: number): number {
  return Math.round(safeFinite(n) * 100) / 100;
}

function round3(n: number): number {
  return Math.round(safeFinite(n) * 1000) / 1000;
}

function round4(n: number): number {
  return Math.round(safeFinite(n) * 10000) / 10000;
}
