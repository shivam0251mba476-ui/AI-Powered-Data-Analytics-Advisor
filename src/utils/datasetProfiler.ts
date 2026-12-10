import type {
  BooleanStats,
  CategoricalRelationship,
  CategoricalStats,
  ColumnProfile,
  ColumnType,
  CorrelationPair,
  DataQualityReport,
  DatasetProfile,
  DatetimeStats,
  HistogramBin,
  LeakageWarning,
  MulticollinearityWarning,
  NumericalStats,
  ParsedRow,
  PotentialTarget,
  PreprocessingStep,
  QualityIssue,
  QualityScoreFactor,
  TimeSeriesTrend,
} from '../types/analytics.ts';

const MISSING_TOKENS = new Set([
  '',
  'na',
  'n/a',
  'nan',
  'null',
  'none',
  'nil',
  '-',
  '--',
  '?',
  'undefined',
]);

const BOOLEAN_TRUE = new Set(['true', 'yes', 'y', 't']);
const BOOLEAN_FALSE = new Set(['false', 'no', 'n', 'f']);

function isMissing(val: unknown): boolean {
  if (val === null || val === undefined) return true;
  if (typeof val === 'number') return Number.isNaN(val);
  const str = String(val).trim().toLowerCase();
  return MISSING_TOKENS.has(str);
}

function parseNumericToken(val: unknown): { ok: boolean; value: number; formatted: boolean } {
  if (typeof val === 'number') {
    return Number.isFinite(val) ? { ok: true, value: val, formatted: false } : { ok: false, value: NaN, formatted: false };
  }
  const raw = String(val).trim();
  if (!raw) return { ok: false, value: NaN, formatted: false };

  const hasDecorators = /[$€£¥%,]/.test(raw);
  let cleaned = raw.replace(/[$€£¥,\s]/g, '');
  let isPct = false;
  if (cleaned.endsWith('%')) {
    isPct = true;
    cleaned = cleaned.slice(0, -1);
  }
  if (!/^[+-]?(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?$/.test(cleaned)) {
    return { ok: false, value: NaN, formatted: false };
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return { ok: false, value: NaN, formatted: false };
  return { ok: true, value: isPct ? num / 100 : num, formatted: hasDecorators };
}

function parseDateToken(val: unknown): number | null {
  if (val instanceof Date) {
    const t = val.getTime();
    return Number.isFinite(t) ? t : null;
  }
  const raw = String(val).trim();
  if (!raw || raw.length < 6 || raw.length > 40) return null;
  // Reject pure plain numbers like "2024", "123456", "98.5"
  if (/^[+-]?\d+(\.\d+)?$/.test(raw)) return null;
  // Require at least one date separator (-, /, :, or month name)
  if (!/[-/:T\s]|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec/i.test(raw)) return null;

  const ts = Date.parse(raw);
  if (!Number.isFinite(ts)) return null;
  const year = new Date(ts).getUTCFullYear();
  if (year < 1900 || year > 2100) return null;
  return ts;
}

function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  if (sorted[base + 1] !== undefined) {
    return sorted[base] + rest * (sorted[base + 1] - sorted[base]);
  }
  return sorted[base];
}

function buildHistogram(sorted: number[], min: number, max: number): HistogramBin[] {
  if (sorted.length === 0) return [];
  if (min === max) {
    return [{ label: String(Number(min.toFixed(2))), min, max, count: sorted.length }];
  }
  const binCount = Math.min(12, Math.max(5, Math.ceil(Math.log2(sorted.length) + 1)));
  const step = (max - min) / binCount;
  const bins: HistogramBin[] = [];

  for (let i = 0; i < binCount; i++) {
    const bMin = min + i * step;
    const bMax = i === binCount - 1 ? max : min + (i + 1) * step;
    const fmt = (n: number) =>
      Math.abs(n) >= 1000 ? n.toLocaleString('en-US', { maximumFractionDigits: 0 }) : Number(n.toFixed(2)).toString();
    bins.push({
      label: `${fmt(bMin)}–${fmt(bMax)}`,
      min: bMin,
      max: bMax,
      count: 0,
    });
  }

  for (const v of sorted) {
    let idx = Math.floor((v - min) / step);
    if (idx >= binCount) idx = binCount - 1;
    if (idx < 0) idx = 0;
    bins[idx].count += 1;
  }

  return bins;
}

function computeNumericalStats(values: number[], missing: number, totalCount: number): NumericalStats {
  const n = values.length;
  const sorted = [...values].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[n - 1];
  const sum = values.reduce((acc, v) => acc + v, 0);
  const mean = sum / n;
  const median = quantile(sorted, 0.5);
  const q1 = quantile(sorted, 0.25);
  const q3 = quantile(sorted, 0.75);
  const iqr = q3 - q1;

  // Mode
  const freq = new Map<number, number>();
  for (const v of values) {
    const rounded = Number(v.toFixed(4));
    freq.set(rounded, (freq.get(rounded) || 0) + 1);
  }
  let topVal: number | null = null;
  let topFreq = 0;
  for (const [k, c] of freq.entries()) {
    if (c > topFreq) {
      topFreq = c;
      topVal = k;
    }
  }
  const unique = freq.size;
  const modeMeaningful = topFreq > 1 && unique < n * 0.85;

  // Variance, StdDev, Skewness, Kurtosis
  let m2 = 0;
  let m3 = 0;
  let m4 = 0;
  for (const v of values) {
    const d = v - mean;
    m2 += d * d;
    m3 += d * d * d;
    m4 += d * d * d * d;
  }
  const variance = n > 1 ? m2 / (n - 1) : 0;
  const stdDev = Math.sqrt(variance);
  const popVar = m2 / n;
  const popStd = Math.sqrt(popVar);

  let skewness = 0;
  let kurtosis = 0;
  if (popStd > 1e-12 && n >= 3) {
    skewness = m3 / n / Math.pow(popStd, 3);
    if (n >= 4) {
      kurtosis = m4 / n / Math.pow(popStd, 4) - 3; // excess kurtosis
    }
  }

  // Outliers via Tukey IQR fences (fallback to 3-sigma when IQR === 0)
  let lowerBound = q1 - 1.5 * iqr;
  let upperBound = q3 + 1.5 * iqr;
  if (iqr === 0 && stdDev > 0) {
    lowerBound = mean - 3 * stdDev;
    upperBound = mean + 3 * stdDev;
  }
  let outlierCount = 0;
  if (iqr > 0 || stdDev > 0) {
    for (const v of values) {
      if (v < lowerBound || v > upperBound) outlierCount++;
    }
  }

  return {
    count: n,
    missing,
    missingPct: totalCount > 0 ? (missing / totalCount) * 100 : 0,
    unique,
    mean,
    median,
    mode: modeMeaningful ? topVal : null,
    modeMeaningful,
    min,
    max,
    stdDev,
    variance,
    q1,
    q3,
    iqr,
    skewness,
    kurtosis,
    outlierCount,
    outlierPct: n > 0 ? (outlierCount / n) * 100 : 0,
    outlierBounds: [lowerBound, upperBound],
    histogramBins: buildHistogram(sorted, min, max),
    sampleValues: sorted.filter((_, idx) => idx % Math.max(1, Math.floor(n / 120)) === 0).slice(0, 120),
  };
}

function computeCategoricalStats(values: string[], missing: number, totalCount: number): CategoricalStats {
  const n = values.length;
  const freq = new Map<string, number>();
  for (const v of values) {
    freq.set(v, (freq.get(v) || 0) + 1);
  }
  const sorted = [...freq.entries()].sort((a, b) => b[1] - a[1]);
  const topCategories = sorted.slice(0, 15).map(([value, count]) => ({
    value,
    count,
    percentage: n > 0 ? (count / n) * 100 : 0,
  }));

  let entropy = 0;
  if (n > 0) {
    for (const [, count] of sorted) {
      const p = count / n;
      if (p > 0) entropy -= p * Math.log2(p);
    }
  }

  const unique = freq.size;
  const topPct = topCategories[0]?.percentage ?? 0;

  return {
    count: n,
    missing,
    missingPct: totalCount > 0 ? (missing / totalCount) * 100 : 0,
    unique,
    topCategories,
    highCardinalityWarning: unique > 25 && (unique / Math.max(1, n) > 0.25 || unique > 50),
    isConstantOrNearConstant: unique <= 1 || topPct >= 95,
    entropy,
  };
}

function computeDatetimeStats(timestamps: number[], missing: number, totalCount: number): DatetimeStats {
  const n = timestamps.length;
  const sorted = [...timestamps].sort((a, b) => a - b);
  const minTs = sorted[0];
  const maxTs = sorted[n - 1];
  const spanDays = Math.max(0, Math.round((maxTs - minTs) / (1000 * 60 * 60 * 24)));
  const unique = new Set(timestamps).size;

  const granularity =
    spanDays > 730 ? 'Monthly / Yearly' : spanDays > 60 ? 'Monthly' : spanDays > 2 ? 'Daily' : 'Hourly / Sub-day';

  const bucketMap = new Map<string, number>();
  for (const ts of sorted) {
    const d = new Date(ts);
    let key: string;
    if (spanDays > 730) {
      key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    } else if (spanDays > 60) {
      key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    } else {
      key = d.toISOString().slice(0, 10);
    }
    bucketMap.set(key, (bucketMap.get(key) || 0) + 1);
  }

  const timeSeriesCounts = [...bucketMap.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(0, 60)
    .map(([period, count]) => ({ period, count }));

  return {
    count: n,
    missing,
    missingPct: totalCount > 0 ? (missing / totalCount) * 100 : 0,
    unique,
    minDate: new Date(minTs).toISOString().slice(0, 10),
    maxDate: new Date(maxTs).toISOString().slice(0, 10),
    spanDays,
    granularity,
    timeSeriesCounts,
  };
}

function pearsonCorrelation(xs: number[], ys: number[]): number {
  const n = xs.length;
  if (n < 3) return 0;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const den = Math.sqrt(denX * denY);
  if (den < 1e-12) return 0;
  return Math.max(-1, Math.min(1, num / den));
}

function rankArray(arr: number[]): number[] {
  const indexed = arr.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = new Array<number>(arr.length);
  let i = 0;
  while (i < indexed.length) {
    let j = i;
    while (j + 1 < indexed.length && indexed[j + 1].v === indexed[i].v) {
      j++;
    }
    const avgRank = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) {
      ranks[indexed[k].i] = avgRank;
    }
    i = j + 1;
  }
  return ranks;
}

function spearmanCorrelation(xs: number[], ys: number[]): number {
  if (xs.length < 3) return 0;
  return pearsonCorrelation(rankArray(xs), rankArray(ys));
}

function correlationStrength(r: number): CorrelationPair['strength'] {
  const abs = Math.abs(r);
  if (abs >= 0.8) return 'Very Strong';
  if (abs >= 0.6) return 'Strong';
  if (abs >= 0.4) return 'Moderate';
  if (abs >= 0.2) return 'Weak';
  return 'Negligible';
}

function computeCramersV(
  rows: ParsedRow[],
  colA: string,
  colB: string
): { chiSquare: number; cramersV: number } | null {
  const table = new Map<string, Map<string, number>>();
  const rowTotals = new Map<string, number>();
  const colTotals = new Map<string, number>();
  let total = 0;

  for (const row of rows) {
    const aRaw = row[colA];
    const bRaw = row[colB];
    if (isMissing(aRaw) || isMissing(bRaw)) continue;
    const a = String(aRaw).trim();
    const b = String(bRaw).trim();
    if (!table.has(a)) table.set(a, new Map());
    const inner = table.get(a)!;
    inner.set(b, (inner.get(b) || 0) + 1);
    rowTotals.set(a, (rowTotals.get(a) || 0) + 1);
    colTotals.set(b, (colTotals.get(b) || 0) + 1);
    total++;
  }

  const r = rowTotals.size;
  const c = colTotals.size;
  if (total < 10 || r < 2 || c < 2) return null;

  let chiSquare = 0;
  for (const [rk, rTotal] of rowTotals.entries()) {
    const inner = table.get(rk)!;
    for (const [ck, cTotal] of colTotals.entries()) {
      const obs = inner.get(ck) || 0;
      const exp = (rTotal * cTotal) / total;
      if (exp > 0) {
        chiSquare += Math.pow(obs - exp, 2) / exp;
      }
    }
  }

  const minDim = Math.min(r - 1, c - 1);
  const cramersV = minDim > 0 ? Math.sqrt(chiSquare / (total * minDim)) : 0;
  return { chiSquare, cramersV: Math.min(1, cramersV) };
}

export function profileDataset(params: {
  fileName: string;
  fileSizeBytes: number;
  sheetName?: string;
  availableSheets?: string[];
  columnNames: string[];
  rows: ParsedRow[];
}): DatasetProfile {
  const { fileName, fileSizeBytes, sheetName, availableSheets, columnNames, rows } = params;
  const totalRows = rows.length;
  const totalColumns = columnNames.length;

  // Duplicate rows check
  const rowSignatures = new Set<string>();
  let duplicateRowCount = 0;
  for (const row of rows) {
    const sig = columnNames.map((c) => String(row[c] ?? '').trim()).join('\u0001');
    if (rowSignatures.has(sig)) {
      duplicateRowCount++;
    } else {
      rowSignatures.add(sig);
    }
  }
  const duplicateRowPct = totalRows > 0 ? (duplicateRowCount / totalRows) * 100 : 0;

  let totalMissingCells = 0;
  const numericValuesMap = new Map<string, (number | null)[]>();
  const datetimeMap = new Map<string, (number | null)[]>();

  const columns: ColumnProfile[] = columnNames.map((name, index) => {
    const nonNullRaw: unknown[] = [];
    let missingCount = 0;

    for (const row of rows) {
      const val = row[name];
      if (isMissing(val)) {
        missingCount++;
      } else {
        nonNullRaw.push(val);
      }
    }

    totalMissingCells += missingCount;
    const nonNullCount = nonNullRaw.length;
    const missingPct = totalRows > 0 ? (missingCount / totalRows) * 100 : 0;
    const stringValues = nonNullRaw.map((v) => String(v).trim());
    const uniqueSet = new Set(stringValues);
    const uniqueCount = uniqueSet.size;
    const cardinalityRatio = nonNullCount > 0 ? uniqueCount / nonNullCount : 0;

    // Evaluate candidate types
    let boolMatches = 0;
    let binaryNumericMatches = 0;
    let numMatches = 0;
    let formattedNumCount = 0;
    let dateMatches = 0;
    const parsedNums: (number | null)[] = [];
    const parsedDates: (number | null)[] = [];

    for (const raw of nonNullRaw) {
      const s = String(raw).trim().toLowerCase();
      if (BOOLEAN_TRUE.has(s) || BOOLEAN_FALSE.has(s)) {
        boolMatches++;
      }
      if (s === '0' || s === '1') {
        binaryNumericMatches++;
      }
      const numRes = parseNumericToken(raw);
      if (numRes.ok) {
        numMatches++;
        if (numRes.formatted) formattedNumCount++;
      }
      const dateRes = parseDateToken(raw);
      if (dateRes !== null) {
        dateMatches++;
      }
    }

    const boolRate = nonNullCount > 0 ? boolMatches / nonNullCount : 0;
    const binaryNumRate = nonNullCount > 0 ? binaryNumericMatches / nonNullCount : 0;
    const numRate = nonNullCount > 0 ? numMatches / nonNullCount : 0;
    const dateRate = nonNullCount > 0 ? dateMatches / nonNullCount : 0;

    // Case-inconsistency detection for strings
    const lowerUnique = new Set(stringValues.map((s) => s.toLowerCase()));
    const hasCaseInconsistency =
      uniqueCount > lowerUnique.size && numRate < 0.8 && dateRate < 0.8 && nonNullCount > 0;
    const hasMixedTypeFormatting =
      (numRate >= 0.7 && numRate < 1) ||
      (formattedNumCount > 0 && formattedNumCount < numMatches) ||
      (dateRate >= 0.65 && dateRate < 1);

    let formattingNotes: string | null = null;
    if (hasCaseInconsistency) {
      formattingNotes = `Inconsistent text casing (${uniqueCount} raw variants collapse to ${lowerUnique.size} case-insensitive categories).`;
    } else if (hasMixedTypeFormatting) {
      formattingNotes =
        numRate >= 0.7 && numRate < 1
          ? `Mixed numeric and non-numeric values (${numMatches}/${nonNullCount} parse as numbers).`
          : formattedNumCount > 0 && formattedNumCount < numMatches
          ? 'Inconsistent currency/percentage/comma formatting across numeric entries.'
          : 'Mixed date formatting across records.';
    }

    const avgLen =
      stringValues.length > 0
        ? stringValues.reduce((acc, s) => acc + s.length, 0) / stringValues.length
        : 0;
    const avgWords =
      stringValues.length > 0
        ? stringValues.reduce((acc, s) => acc + s.split(/\s+/).length, 0) / stringValues.length
        : 0;

    const idNameHint = /(^id$|_id$|^uuid|^guid|customer_?id|user_?id|order_?id|account_?id|transaction_?id|invoice_?no|record_?id|^code$)/i.test(
      name
    );
    const hasDecimal =
      numRate >= 0.9 &&
      nonNullRaw.some((v) => {
        const res = parseNumericToken(v);
        return res.ok && !Number.isInteger(res.value);
      });

    let detectedType: ColumnType = 'categorical';
    let detectionReason = '';

    if (nonNullCount === 0) {
      detectedType = 'categorical';
      detectionReason = 'All values are missing; defaulted to categorical.';
    } else if (boolRate >= 0.95 || (binaryNumRate === 1 && uniqueCount <= 2)) {
      detectedType = 'boolean';
      detectionReason =
        binaryNumRate === 1
          ? 'Strictly binary 0/1 values detected.'
          : 'Boolean tokens (true/false or yes/no) detected.';
    } else if (dateRate >= 0.85) {
      detectedType = 'datetime';
      detectionReason = `${(dateRate * 100).toFixed(0)}% of values parse as valid calendar dates/timestamps.`;
    } else if (
      nonNullCount >= 10 &&
      !hasDecimal &&
      (uniqueCount === nonNullCount ||
        (uniqueCount >= nonNullCount - duplicateRowCount && cardinalityRatio >= 0.9)) &&
      (idNameHint ||
        (numRate < 0.9 &&
          /^(?=[A-Za-z0-9\-_]*[A-Za-z\-_])(?=[A-Za-z0-9\-_]*\d)[A-Za-z0-9\-_]{4,}$/.test(
            stringValues[0] || ''
          )))
    ) {
      detectedType = 'identifier';
      detectionReason =
        uniqueCount === nonNullCount
          ? '100% unique discrete/alphanumeric values matching an identifier column.'
          : `Identifier values unique across deduplicated records (${uniqueCount} unique / ${nonNullCount} rows).`;
    } else if (numRate >= 0.88) {
      detectedType = 'numerical';
      detectionReason = `${(numRate * 100).toFixed(0)}% of non-null values parse numerically.`;
    } else if (avgLen > 45 || avgWords > 6 || (cardinalityRatio > 0.75 && uniqueCount > 30 && avgLen > 16)) {
      detectedType = 'text';
      detectionReason = `High free-text diversity (avg ${avgLen.toFixed(0)} chars, ${uniqueCount} unique strings).`;
    } else {
      detectedType = 'categorical';
      detectionReason = `Discrete string/label values with ${uniqueCount} unique categories.`;
    }

    const isPotentialIdentifier =
      detectedType === 'identifier' ||
      (nonNullCount >= 15 && cardinalityRatio >= 0.95 && !hasDecimal && idNameHint);

    // Build per-type stats
    let numerical: NumericalStats | undefined;
    let categorical: CategoricalStats | undefined;
    let datetime: DatetimeStats | undefined;
    let booleanStats: BooleanStats | undefined;

    if (detectedType === 'numerical') {
      const nums: number[] = [];
      for (const row of rows) {
        const val = row[name];
        if (isMissing(val)) {
          parsedNums.push(null);
        } else {
          const r = parseNumericToken(val);
          if (r.ok) {
            nums.push(r.value);
            parsedNums.push(r.value);
          } else {
            parsedNums.push(null);
          }
        }
      }
      if (nums.length > 0) {
        numerical = computeNumericalStats(nums, missingCount, totalRows);
      }
      numericValuesMap.set(name, parsedNums);
    } else if (detectedType === 'boolean') {
      let trueCount = 0;
      let falseCount = 0;
      const numericBinary: (number | null)[] = [];
      for (const row of rows) {
        const val = row[name];
        if (isMissing(val)) {
          numericBinary.push(null);
          continue;
        }
        const s = String(val).trim().toLowerCase();
        if (BOOLEAN_TRUE.has(s) || s === '1') {
          trueCount++;
          numericBinary.push(1);
        } else if (BOOLEAN_FALSE.has(s) || s === '0') {
          falseCount++;
          numericBinary.push(0);
        } else {
          numericBinary.push(null);
        }
      }
      const valid = trueCount + falseCount;
      booleanStats = {
        count: valid,
        missing: missingCount,
        missingPct,
        trueCount,
        falseCount,
        truePct: valid > 0 ? (trueCount / valid) * 100 : 0,
        falsePct: valid > 0 ? (falseCount / valid) * 100 : 0,
      };
      // Also store categorical-like breakdown for consistency
      categorical = computeCategoricalStats(
        stringValues.map((s) => s),
        missingCount,
        totalRows
      );
    } else if (detectedType === 'datetime') {
      const tsList: number[] = [];
      for (const row of rows) {
        const val = row[name];
        if (isMissing(val)) {
          parsedDates.push(null);
        } else {
          const ts = parseDateToken(val);
          if (ts !== null) {
            tsList.push(ts);
            parsedDates.push(ts);
          } else {
            parsedDates.push(null);
          }
        }
      }
      if (tsList.length > 0) {
        datetime = computeDatetimeStats(tsList, missingCount, totalRows);
      }
      datetimeMap.set(name, parsedDates);
    } else {
      categorical = computeCategoricalStats(stringValues, missingCount, totalRows);
    }

    const isConstant = uniqueCount <= 1 && nonNullCount > 0;
    const isNearConstant =
      !isConstant &&
      categorical !== undefined &&
      categorical.topCategories[0] !== undefined &&
      categorical.topCategories[0].percentage >= 95;

    return {
      name,
      index,
      detectedType,
      detectionReason,
      totalCount: totalRows,
      nonNullCount,
      missingCount,
      missingPct,
      uniqueCount,
      cardinalityRatio,
      isPotentialIdentifier,
      isConstant,
      isNearConstant,
      hasInconsistentFormatting: hasCaseInconsistency || hasMixedTypeFormatting,
      formattingNotes,
      sampleValues: stringValues.slice(0, 6),
      numerical,
      categorical,
      datetime,
      booleanStats,
    };
  });

  const typeCounts: Record<ColumnType, number> = {
    numerical: 0,
    categorical: 0,
    datetime: 0,
    boolean: 0,
    text: 0,
    identifier: 0,
  };
  for (const col of columns) {
    typeCounts[col.detectedType]++;
  }

  const numericColumns = columns.filter((c) => c.detectedType === 'numerical').map((c) => c.name);
  const categoricalColumns = columns.filter((c) => c.detectedType === 'categorical').map((c) => c.name);
  const datetimeColumns = columns.filter((c) => c.detectedType === 'datetime').map((c) => c.name);
  const booleanColumns = columns.filter((c) => c.detectedType === 'boolean').map((c) => c.name);
  const textColumns = columns.filter((c) => c.detectedType === 'text').map((c) => c.name);
  const identifierColumns = columns.filter((c) => c.isPotentialIdentifier).map((c) => c.name);

  // Pairwise correlations across numerical columns (cap at top 18 numeric columns for speed)
  const corrCols = numericColumns.slice(0, 18);
  const correlations: CorrelationPair[] = [];
  const multicollinearityWarnings: MulticollinearityWarning[] = [];

  for (let i = 0; i < corrCols.length; i++) {
    for (let j = i + 1; j < corrCols.length; j++) {
      const colA = corrCols[i];
      const colB = corrCols[j];
      const arrA = numericValuesMap.get(colA) || [];
      const arrB = numericValuesMap.get(colB) || [];
      const xs: number[] = [];
      const ys: number[] = [];
      for (let r = 0; r < totalRows; r++) {
        const va = arrA[r];
        const vb = arrB[r];
        if (va !== null && vb !== null && va !== undefined && vb !== undefined) {
          xs.push(va);
          ys.push(vb);
        }
      }
      if (xs.length >= 3) {
        const pearson = pearsonCorrelation(xs, ys);
        const spearman = spearmanCorrelation(xs, ys);
        correlations.push({
          colA,
          colB,
          pearson,
          spearman,
          strength: correlationStrength(pearson),
        });
        if (Math.abs(pearson) >= 0.85) {
          multicollinearityWarnings.push({
            colA,
            colB,
            correlation: pearson,
            severity: 'High',
          });
        } else if (Math.abs(pearson) >= 0.75) {
          multicollinearityWarnings.push({
            colA,
            colB,
            correlation: pearson,
            severity: 'Moderate',
          });
        }
      }
    }
  }
  correlations.sort((a, b) => Math.abs(b.pearson) - Math.abs(a.pearson));

  // Categorical relationships (Chi-square & Cramér's V)
  const catCandidates = columns
    .filter(
      (c) =>
        (c.detectedType === 'categorical' || c.detectedType === 'boolean') &&
        c.uniqueCount >= 2 &&
        c.uniqueCount <= 12
    )
    .slice(0, 8);
  const categoricalRelationships: CategoricalRelationship[] = [];
  for (let i = 0; i < catCandidates.length; i++) {
    for (let j = i + 1; j < catCandidates.length; j++) {
      const res = computeCramersV(rows, catCandidates[i].name, catCandidates[j].name);
      if (res && res.cramersV >= 0.15) {
        categoricalRelationships.push({
          colA: catCandidates[i].name,
          colB: catCandidates[j].name,
          chiSquare: res.chiSquare,
          cramersV: res.cramersV,
          note:
            res.cramersV >= 0.5
              ? 'Strong categorical association'
              : res.cramersV >= 0.3
              ? 'Moderate categorical association'
              : 'Mild categorical association',
        });
      }
    }
  }
  categoricalRelationships.sort((a, b) => b.cramersV - a.cramersV);

  // Time-series trends if datetime + numerical columns exist
  const timeSeriesTrends: TimeSeriesTrend[] = [];
  if (datetimeColumns.length > 0 && numericColumns.length > 0) {
    const primaryDateCol = datetimeColumns[0];
    const dateArr = datetimeMap.get(primaryDateCol) || [];
    const dtStats = columns.find((c) => c.name === primaryDateCol)?.datetime;
    if (dtStats && dtStats.count >= 6 && dtStats.spanDays >= 2) {
      for (const numCol of numericColumns.slice(0, 3)) {
        const numArr = numericValuesMap.get(numCol) || [];
        const agg = new Map<string, { sum: number; count: number }>();
        for (let r = 0; r < totalRows; r++) {
          const ts = dateArr[r];
          const val = numArr[r];
          if (ts !== null && ts !== undefined && val !== null && val !== undefined) {
            const d = new Date(ts);
            const period =
              dtStats.spanDays > 60
                ? `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
                : d.toISOString().slice(0, 10);
            const entry = agg.get(period) || { sum: 0, count: 0 };
            entry.sum += val;
            entry.count += 1;
            agg.set(period, entry);
          }
        }
        const points = [...agg.entries()]
          .sort((a, b) => a[0].localeCompare(b[0]))
          .slice(0, 60)
          .map(([period, e]) => ({
            period,
            value: e.sum / e.count,
            count: e.count,
          }));
        if (points.length >= 3) {
          // Simple linear slope on normalized index
          const n = points.length;
          const xs = points.map((_, idx) => idx);
          const ys = points.map((p) => p.value);
          const meanX = (n - 1) / 2;
          const meanY = ys.reduce((a, b) => a + b, 0) / n;
          let num = 0;
          let den = 0;
          for (let k = 0; k < n; k++) {
            num += (xs[k] - meanX) * (ys[k] - meanY);
            den += (xs[k] - meanX) * (xs[k] - meanX);
          }
          const slope = den > 0 ? num / den : 0;
          const relChange = Math.abs(meanY) > 1e-9 ? (slope * n) / Math.abs(meanY) : 0;
          const trendDirection: TimeSeriesTrend['trendDirection'] =
            relChange > 0.08 ? 'Upward' : relChange < -0.08 ? 'Downward' : 'Stable';
          timeSeriesTrends.push({
            dateColumn: primaryDateCol,
            metricColumn: numCol,
            points,
            trendDirection,
            slopeEstimate: slope,
          });
        }
      }
    }
  }

  // Potential target columns & class imbalance detection
  const potentialTargetColumns: PotentialTarget[] = [];
  const targetNameHint =
    /(target|label|class|churn|default|fraud|outcome|status|price|sales|revenue|amount|salary|income|score|rating|risk|converted|purchased|attrition|survived)/i;

  for (const col of columns) {
    if (col.isPotentialIdentifier || col.isConstant) continue;
    if (col.detectedType === 'boolean' && col.booleanStats) {
      const minPct = Math.min(col.booleanStats.truePct, col.booleanStats.falsePct);
      const maxPct = Math.max(col.booleanStats.truePct, col.booleanStats.falsePct);
      const ratio = minPct > 0 ? maxPct / minPct : 999;
      const minorityClass = col.booleanStats.truePct < col.booleanStats.falsePct ? 'True / 1' : 'False / 0';
      potentialTargetColumns.push({
        column: col.name,
        suggestedProblemType: 'Binary Classification',
        reason: targetNameHint.test(col.name)
          ? 'Column name and binary values strongly match a classification outcome.'
          : 'Binary flag suitable as a classification target.',
        classImbalanceRatio: Number(ratio.toFixed(2)),
        minorityClass,
        minorityPct: Number(minPct.toFixed(2)),
      });
    } else if (col.detectedType === 'categorical' && col.uniqueCount >= 2 && col.uniqueCount <= 10 && col.categorical) {
      const cats = col.categorical.topCategories;
      const smallest = cats[cats.length - 1];
      const largest = cats[0];
      const ratio = smallest && smallest.count > 0 ? largest.count / smallest.count : 999;
      if (targetNameHint.test(col.name) || col.uniqueCount <= 5) {
        potentialTargetColumns.push({
          column: col.name,
          suggestedProblemType: col.uniqueCount === 2 ? 'Binary Classification' : 'Multiclass Classification',
          reason: `Discrete categorical column with ${col.uniqueCount} classes.`,
          classImbalanceRatio: Number(ratio.toFixed(2)),
          minorityClass: smallest?.value,
          minorityPct: smallest ? Number(smallest.percentage.toFixed(2)) : undefined,
        });
      }
    } else if (col.detectedType === 'numerical' && targetNameHint.test(col.name)) {
      potentialTargetColumns.push({
        column: col.name,
        suggestedProblemType: datetimeColumns.length > 0 ? 'Time-Series' : 'Regression',
        reason: 'Continuous numeric column matching common outcome/KPI naming.',
      });
    }
  }

  // Leakage detection
  const leakageWarnings: LeakageWarning[] = [];
  const leakageHint = /(leak|future|post_|_after|cancellation_date|churn_reason|termination_reason|close_date|payout|actual_loss|recovery_amount)/i;
  for (const col of columns) {
    if (leakageHint.test(col.name)) {
      leakageWarnings.push({
        column: col.name,
        reason: `Column name "${col.name}" suggests post-outcome or future information that may leak target status.`,
      });
    }
  }
  for (const corr of correlations) {
    if (Math.abs(corr.pearson) >= 0.97) {
      leakageWarnings.push({
        column: `${corr.colA} ↔ ${corr.colB}`,
        reason: `Near-deterministic linear correlation (r = ${corr.pearson.toFixed(3)}), indicating duplicate calculation or potential target leakage.`,
      });
    }
  }

  // Build Data Quality Report + Transparent Score (out of 100)
  const totalCells = totalRows * totalColumns;
  const overallCompletenessPct = totalCells > 0 ? ((totalCells - totalMissingCells) / totalCells) * 100 : 100;
  const missingCellPct = 100 - overallCompletenessPct;

  const issues: QualityIssue[] = [];
  const localPreprocessing: PreprocessingStep[] = [];

  // Missing values issues
  for (const col of columns) {
    if (col.missingCount > 0) {
      const sev = col.missingPct >= 30 ? 'critical' : col.missingPct >= 5 ? 'warning' : 'info';
      issues.push({
        id: `missing-${col.name}`,
        category: 'missing_values',
        severity: sev,
        column: col.name,
        title: `Missing values in ${col.name}`,
        description: `${col.missingCount.toLocaleString()} of ${totalRows.toLocaleString()} rows (${col.missingPct.toFixed(1)}%) are missing.`,
        metricValue: `${col.missingPct.toFixed(1)}%`,
      });

      const isSkewedNum = col.numerical && Math.abs(col.numerical.skewness) > 1;
      const technique =
        col.missingPct >= 50
          ? 'Evaluate Column Drop or Missingness Indicator + Domain Imputation'
          : col.detectedType === 'numerical'
          ? isSkewedNum
            ? 'Median Imputation (+ Missing Flag)'
            : 'Mean or KNN/Iterative Imputation'
          : 'Mode Imputation or Explicit "Unknown" Category';

      localPreprocessing.push({
        column: col.name,
        problemDetected: `${col.missingCount} missing entries (${col.missingPct.toFixed(1)}%).`,
        recommendedTechnique: technique,
        whySuitable:
          col.detectedType === 'numerical'
            ? isSkewedNum
              ? `Skewness is ${col.numerical!.skewness.toFixed(2)}, so median resists distortion from extreme tails.`
              : 'Symmetric numeric distribution supports mean or multivariate imputation.'
            : 'Preserves categorical sample size without introducing invalid numeric codes.',
        expectedImpact: 'Prevents algorithm training failures and preserves statistical power across rows.',
        risksOrLimitations:
          col.missingPct >= 30
            ? 'High missingness may bias variance downward if values are not missing at random.'
            : 'Minor variance compression if imputed with a single constant.',
        priority: col.missingPct >= 20 ? 'high' : 'medium',
      });
    }
  }

  // Duplicates
  if (duplicateRowCount > 0) {
    issues.push({
      id: 'duplicates-rows',
      category: 'duplicates',
      severity: duplicateRowPct >= 5 ? 'critical' : 'warning',
      title: 'Exact duplicate records detected',
      description: `${duplicateRowCount.toLocaleString()} duplicate rows (${duplicateRowPct.toFixed(1)}%) exist in the dataset.`,
      metricValue: `${duplicateRowCount} rows`,
    });
    localPreprocessing.push({
      column: 'All Columns (Row-level)',
      problemDetected: `${duplicateRowCount} exact duplicate records (${duplicateRowPct.toFixed(1)}%).`,
      recommendedTechnique: 'Exact Deduplication (verify intentional repeat events first)',
      whySuitable: 'Prevents inflated counts, skewed correlations, and train/test leakage across identical rows.',
      expectedImpact: 'Improves generalization estimates and eliminates double-counting bias.',
      risksOrLimitations: 'If rows represent valid repeated transactions without timestamps, deduplication could drop real events.',
      priority: duplicateRowPct >= 5 ? 'high' : 'medium',
    });
  }

  // Outliers & Skewness
  for (const col of columns) {
    if (col.numerical && col.numerical.outlierCount > 0) {
      const sev = col.numerical.outlierPct >= 10 ? 'warning' : 'info';
      issues.push({
        id: `outliers-${col.name}`,
        category: 'outliers',
        severity: sev,
        column: col.name,
        title: `Statistical outliers in ${col.name}`,
        description: `${col.numerical.outlierCount} records (${col.numerical.outlierPct.toFixed(1)}%) fall outside Tukey IQR fences [${col.numerical.outlierBounds[0].toFixed(2)}, ${col.numerical.outlierBounds[1].toFixed(2)}].`,
        metricValue: `${col.numerical.outlierPct.toFixed(1)}%`,
      });
      if (col.numerical.outlierPct >= 3 || Math.abs(col.numerical.skewness) >= 1.5) {
        localPreprocessing.push({
          column: col.name,
          problemDetected: `${col.numerical.outlierCount} outliers (${col.numerical.outlierPct.toFixed(1)}%) and skewness ${col.numerical.skewness.toFixed(2)}.`,
          recommendedTechnique:
            col.numerical.min > 0 && Math.abs(col.numerical.skewness) > 1.5
              ? 'Log1p / Yeo-Johnson Transformation + Robust Scaling'
              : 'Winsorization (1st–99th percentile capping) or RobustScaler',
          whySuitable: 'Reduces leverage of extreme values on linear models, distance metrics, and variance estimates.',
          expectedImpact: 'Stabilizes gradient convergence and improves linear/distance-based algorithm fit.',
          risksOrLimitations: 'Capping may mask genuine fraud/anomaly signals if anomaly detection is the primary goal.',
          priority: 'medium',
        });
      }
    }
  }

  // Formatting inconsistencies
  for (const col of columns) {
    if (col.hasInconsistentFormatting && col.formattingNotes) {
      issues.push({
        id: `format-${col.name}`,
        category: 'formatting',
        severity: 'warning',
        column: col.name,
        title: `Formatting inconsistency in ${col.name}`,
        description: col.formattingNotes,
        metricValue: 'Mixed format',
      });
      localPreprocessing.push({
        column: col.name,
        problemDetected: col.formattingNotes,
        recommendedTechnique: 'String Standardization & Type Parsing',
        whySuitable: 'Merges artificially fragmented labels/numbers before encoding or statistical aggregation.',
        expectedImpact: 'Eliminates spurious duplicate categories and parsing errors.',
        risksOrLimitations: 'Requires manual spot-checking of ambiguous non-numeric tokens.',
        priority: 'high',
      });
    }
  }

  // High cardinality, constants, identifiers
  for (const col of columns) {
    if (col.isConstant || col.isNearConstant) {
      issues.push({
        id: `const-${col.name}`,
        category: 'constant_columns',
        severity: 'warning',
        column: col.name,
        title: col.isConstant ? `Constant column: ${col.name}` : `Near-constant column: ${col.name}`,
        description: col.isConstant
          ? 'Contains only a single unique value across all non-null rows (zero predictive variance).'
          : 'Dominated by a single value (>= 95% of non-null rows).',
        metricValue: `${col.uniqueCount} unique`,
      });
      localPreprocessing.push({
        column: col.name,
        problemDetected: col.isConstant ? 'Zero-variance constant column.' : 'Near-zero variance (>=95% single value).',
        recommendedTechnique: 'Drop Zero-Variance Feature',
        whySuitable: 'Constant features provide zero information gain and can cause singular matrix errors.',
        expectedImpact: 'Reduces dimensionality and prevents numerical instability.',
        risksOrLimitations: 'Verify the rare category is not a critical anomaly indicator before dropping.',
        priority: 'medium',
      });
    } else if (col.isPotentialIdentifier) {
      issues.push({
        id: `id-${col.name}`,
        category: 'irrelevant_columns',
        severity: 'info',
        column: col.name,
        title: `Potential identifier: ${col.name}`,
        description: `100% unique values (${col.uniqueCount} unique) likely representing a record ID rather than a generalizable feature.`,
        metricValue: '100% unique',
      });
    } else if (col.categorical?.highCardinalityWarning) {
      issues.push({
        id: `highcard-${col.name}`,
        category: 'high_cardinality',
        severity: 'warning',
        column: col.name,
        title: `High cardinality in ${col.name}`,
        description: `${col.uniqueCount} unique categories (${(col.cardinalityRatio * 100).toFixed(1)}% cardinality ratio), which can explode one-hot dimensions.`,
        metricValue: `${col.uniqueCount} cats`,
      });
      localPreprocessing.push({
        column: col.name,
        problemDetected: `High cardinality categorical feature (${col.uniqueCount} unique levels).`,
        recommendedTechnique: 'Target Encoding (out-of-fold), Frequency Encoding, or Rare-Category Grouping',
        whySuitable: 'Avoids creating sparse high-dimensional feature matrices from standard one-hot encoding.',
        expectedImpact: 'Controls overfitting and reduces model memory footprint.',
        risksOrLimitations: 'Target encoding must be fit strictly inside cross-validation folds to avoid target leakage.',
        priority: 'medium',
      });
    }
  }

  // Class imbalance issues
  for (const pt of potentialTargetColumns) {
    if (pt.minorityPct !== undefined && pt.minorityPct < 20) {
      issues.push({
        id: `imbalance-${pt.column}`,
        category: 'class_imbalance',
        severity: pt.minorityPct < 5 ? 'critical' : 'warning',
        column: pt.column,
        title: `Class imbalance in candidate target ${pt.column}`,
        description: `Minority class "${pt.minorityClass}" represents only ${pt.minorityPct.toFixed(1)}% of rows (ratio ${pt.classImbalanceRatio}:1).`,
        metricValue: `${pt.minorityPct.toFixed(1)}% min`,
      });
    }
  }

  // Leakage warnings
  for (const lw of leakageWarnings) {
    issues.push({
      id: `leak-${lw.column}`,
      category: 'data_leakage',
      severity: 'critical',
      column: lw.column,
      title: `Potential data leakage risk: ${lw.column}`,
      description: lw.reason,
      metricValue: 'Review',
    });
  }

  // Sample size check
  if (totalRows < 50) {
    issues.push({
      id: 'sample-size-small',
      category: 'sample_size',
      severity: 'critical',
      title: 'Small sample size',
      description: `Only ${totalRows} rows available; complex ML models risk severe overfitting without regularization or simple statistical baselines.`,
      metricValue: `${totalRows} rows`,
    });
  } else if (totalRows < 200) {
    issues.push({
      id: 'sample-size-moderate',
      category: 'sample_size',
      severity: 'warning',
      title: 'Limited sample size for deep/complex ML',
      description: `${totalRows} rows available; prefer simpler regularized models and repeated cross-validation.`,
      metricValue: `${totalRows} rows`,
    });
  }

  // Transparent Quality Score Calculation (100 minus itemized deductions)
  const factors: QualityScoreFactor[] = [];

  const missingDeduction = Math.min(25, Number((missingCellPct * 1.25).toFixed(1)));
  factors.push({
    factor: 'Completeness (Missing Cells)',
    deduction: missingDeduction,
    maxDeduction: 25,
    reason:
      missingDeduction === 0
        ? '100% cell completeness (no deduction).'
        : `${missingCellPct.toFixed(2)}% of total cells are missing.`,
  });

  const dupDeduction = Math.min(15, Number((duplicateRowPct * 1.0).toFixed(1)));
  factors.push({
    factor: 'Record Uniqueness (Duplicates)',
    deduction: dupDeduction,
    maxDeduction: 15,
    reason:
      dupDeduction === 0
        ? 'Zero exact duplicate records (no deduction).'
        : `${duplicateRowCount} duplicate rows (${duplicateRowPct.toFixed(2)}%).`,
  });

  const constCount = columns.filter((c) => c.isConstant || c.isNearConstant).length;
  const constDeduction = Math.min(12, constCount * 3);
  factors.push({
    factor: 'Feature Variance (Constants)',
    deduction: constDeduction,
    maxDeduction: 12,
    reason:
      constDeduction === 0
        ? 'All columns exhibit useful variance.'
        : `${constCount} constant or near-constant column(s) detected.`,
  });

  const noisyFormatCount = columns.filter((c) => c.hasInconsistentFormatting).length;
  const highOutlierCols = columns.filter((c) => c.numerical && c.numerical.outlierPct > 5).length;
  const noiseDeduction = Math.min(18, noisyFormatCount * 4 + highOutlierCols * 2);
  factors.push({
    factor: 'Formatting & Outlier Stability',
    deduction: noiseDeduction,
    maxDeduction: 18,
    reason:
      noiseDeduction === 0
        ? 'Consistent data types and controlled outlier rates.'
        : `${noisyFormatCount} formatting issue(s) and ${highOutlierCols} column(s) with >5% outliers.`,
  });

  const imbalanceCount = potentialTargetColumns.filter((p) => (p.minorityPct ?? 100) < 15).length;
  const riskDeduction = Math.min(
    15,
    leakageWarnings.length * 5 + multicollinearityWarnings.length * 2 + imbalanceCount * 3
  );
  factors.push({
    factor: 'Structural & Modeling Risks',
    deduction: riskDeduction,
    maxDeduction: 15,
    reason:
      riskDeduction === 0
        ? 'No major leakage, multicollinearity, or extreme imbalance alerts.'
        : `${leakageWarnings.length} leakage alert(s), ${multicollinearityWarnings.length} collinear pair(s), ${imbalanceCount} imbalanced candidate target(s).`,
  });

  const sizeDeduction = totalRows < 30 ? 15 : totalRows < 100 ? 8 : totalRows < 250 ? 3 : 0;
  factors.push({
    factor: 'Sample Size Adequacy',
    deduction: sizeDeduction,
    maxDeduction: 15,
    reason:
      sizeDeduction === 0
        ? `${totalRows.toLocaleString()} rows provide sufficient statistical support.`
        : `Small dataset (${totalRows} rows) constrains model complexity.`,
  });

  const totalDeduction = factors.reduce((acc, f) => acc + f.deduction, 0);
  const overallScore = Math.max(0, Math.min(100, Math.round(100 - totalDeduction)));
  const grade: DataQualityReport['grade'] =
    overallScore >= 90
      ? 'Excellent'
      : overallScore >= 75
      ? 'Good'
      : overallScore >= 60
      ? 'Fair'
      : overallScore >= 40
      ? 'Needs Attention'
      : 'Critical';

  // Representative sample rows (evenly spaced across dataset)
  const sampleRows: Record<string, string | number | boolean | null>[] = [];
  const step = Math.max(1, Math.floor(totalRows / 8));
  for (let i = 0; i < totalRows && sampleRows.length < 8; i += step) {
    const r = rows[i];
    const cleanRow: Record<string, string | number | boolean | null> = {};
    for (const col of columnNames) {
      const v = r[col];
      if (isMissing(v)) {
        cleanRow[col] = null;
      } else if (typeof v === 'number' || typeof v === 'boolean') {
        cleanRow[col] = v;
      } else {
        cleanRow[col] = String(v).slice(0, 120);
      }
    }
    sampleRows.push(cleanRow);
  }

  return {
    fileName,
    sheetName,
    availableSheets,
    fileSizeBytes,
    totalRows,
    totalColumns,
    duplicateRowCount,
    duplicateRowPct,
    totalMissingCells,
    overallCompletenessPct,
    columns,
    typeCounts,
    correlations,
    numericColumns,
    categoricalColumns,
    datetimeColumns,
    booleanColumns,
    textColumns,
    identifierColumns,
    potentialTargetColumns,
    multicollinearityWarnings,
    leakageWarnings,
    timeSeriesTrends,
    categoricalRelationships,
    dataQualityReport: {
      overallScore,
      grade,
      scoreMethodology:
        'Reproducible 100-point rule-based audit deducting for missing cells (max 25), exact duplicate rows (max 15), zero/near-zero variance columns (max 12), formatting/outlier instability (max 18), leakage/collinearity/imbalance risks (max 15), and small sample size (max 15).',
      factors,
      issues,
      localPreprocessing,
    },
    sampleRows,
    rawRowsCount: totalRows,
  };
}
