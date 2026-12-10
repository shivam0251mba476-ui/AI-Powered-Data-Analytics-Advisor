import React, { useMemo, useState } from 'react';
import type {
  ColumnProfile,
  CorrelationPair,
  ParsedRow,
  TimeSeriesTrend,
} from '../types/analytics.ts';

function formatCompact(n: number): string {
  if (!Number.isFinite(n)) return '0';
  if (Math.abs(n) >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (Math.abs(n) >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  if (Math.abs(n) >= 100) return n.toFixed(0);
  return Number(n.toFixed(2)).toString();
}

export const HistogramChart: React.FC<{ column: ColumnProfile }> = ({ column }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const stats = column.numerical;
  if (!stats || stats.histogramBins.length === 0) return null;

  const bins = stats.histogramBins;
  const maxCount = Math.max(...bins.map((b) => b.count), 1);
  const width = 520;
  const height = 220;
  const pad = { top: 18, right: 16, bottom: 44, left: 42 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;
  const barW = plotW / bins.length;

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-2 text-xs text-slate-500">
        <span>
          Observed Distribution · Mean {formatCompact(stats.mean)} · Median {formatCompact(stats.median)}
        </span>
        <span className="font-mono tabular-nums">
          Skew {stats.skewness.toFixed(2)}
        </span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto overflow-visible">
          {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
            const y = pad.top + plotH * (1 - tick);
            const val = Math.round(maxCount * tick);
            return (
              <g key={tick}>
                <line
                  x1={pad.left}
                  y1={y}
                  x2={width - pad.right}
                  y2={y}
                  stroke="#e2e8f0"
                  strokeDasharray="3 3"
                />
                <text
                  x={pad.left - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {bins.map((bin, idx) => {
            const h = (bin.count / maxCount) * plotH;
            const x = pad.left + idx * barW + 2;
            const y = pad.top + plotH - h;
            const w = Math.max(4, barW - 4);
            const isHovered = hoveredIdx === idx;
            return (
              <g
                key={idx}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="cursor-pointer"
              >
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={Math.max(1, h)}
                  rx={3}
                  fill={isHovered ? '#6d28d9' : '#4f46e5'}
                  opacity={isHovered ? 1 : 0.88}
                />
                {idx % Math.ceil(bins.length / 5) === 0 && (
                  <text
                    x={x + w / 2}
                    y={height - pad.bottom + 15}
                    textAnchor="middle"
                    className="fill-slate-500 text-[9px] font-mono"
                  >
                    {formatCompact(bin.min)}
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        {hoveredIdx !== null && bins[hoveredIdx] && (
          <div className="mt-1 text-xs text-slate-700 font-mono tabular-nums bg-slate-50 border border-slate-200 rounded px-2.5 py-1 inline-block">
            Range [{bins[hoveredIdx].label}]: {bins[hoveredIdx].count.toLocaleString()} rows
          </div>
        )}
      </div>
    </div>
  );
};

export const BoxPlotChart: React.FC<{ column: ColumnProfile }> = ({ column }) => {
  const stats = column.numerical;
  if (!stats) return null;

  const width = 520;
  const height = 110;
  const padL = 32;
  const padR = 32;
  const plotW = width - padL - padR;

  const span = stats.max - stats.min || 1;
  const toX = (val: number) => padL + ((val - stats.min) / span) * plotW;

  const lowWhisker = Math.max(stats.min, stats.outlierBounds[0]);
  const highWhisker = Math.min(stats.max, stats.outlierBounds[1]);

  const xMin = toX(lowWhisker);
  const xQ1 = toX(stats.q1);
  const xMed = toX(stats.median);
  const xQ3 = toX(stats.q3);
  const xMax = toX(highWhisker);
  const cy = 48;

  const outlierSamples = stats.sampleValues.filter(
    (v) => v < stats.outlierBounds[0] || v > stats.outlierBounds[1]
  );

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-1.5 text-xs text-slate-500">
        <span>Tukey Box Plot (Q1–Q3 &amp; 1.5×IQR Fences)</span>
        <span className="font-mono tabular-nums">
          {stats.outlierCount.toLocaleString()} outliers ({stats.outlierPct.toFixed(1)}%)
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
        <line x1={padL} y1={cy} x2={width - padR} y2={cy} stroke="#f1f5f9" strokeWidth={2} />
        <line x1={xMin} y1={cy} x2={xQ1} y2={cy} stroke="#334155" strokeWidth={1.75} />
        <line x1={xQ3} y1={cy} x2={xMax} y2={cy} stroke="#334155" strokeWidth={1.75} />
        <line x1={xMin} y1={cy - 10} x2={xMin} y2={cy + 10} stroke="#334155" strokeWidth={1.75} />
        <line x1={xMax} y1={cy - 10} x2={xMax} y2={cy + 10} stroke="#334155" strokeWidth={1.75} />

        <rect
          x={xQ1}
          y={cy - 16}
          width={Math.max(2, xQ3 - xQ1)}
          height={32}
          rx={3}
          fill="#ede9fe"
          stroke="#7c3aed"
          strokeWidth={1.75}
        />
        <line x1={xMed} y1={cy - 16} x2={xMed} y2={cy + 16} stroke="#0f172a" strokeWidth={2.5} />

        {outlierSamples.slice(0, 30).map((ov, i) => (
          <circle
            key={i}
            cx={toX(ov)}
            cy={cy}
            r={3}
            fill="#dc2626"
            opacity={0.7}
          />
        ))}

        <text x={padL} y={92} textAnchor="start" className="fill-slate-500 text-[10px] font-mono">
          Min {formatCompact(stats.min)}
        </text>
        <text x={xMed} y={20} textAnchor="middle" className="fill-slate-900 text-[10px] font-mono font-semibold">
          Med {formatCompact(stats.median)}
        </text>
        <text x={width - padR} y={92} textAnchor="end" className="fill-slate-500 text-[10px] font-mono">
          Max {formatCompact(stats.max)}
        </text>
      </svg>
    </div>
  );
};

export const CategoryBarChart: React.FC<{ column: ColumnProfile }> = ({ column }) => {
  const cats = column.categorical?.topCategories.slice(0, 8) || [];
  if (cats.length === 0) return null;
  const maxPct = Math.max(...cats.map((c) => c.percentage), 1);

  return (
    <div className="space-y-2.5">
      {cats.map((cat) => (
        <div key={cat.value} className="space-y-1">
          <div className="flex items-center justify-between text-xs gap-3">
            <span className="text-slate-700 font-medium truncate" title={cat.value}>
              {cat.value || '(blank)'}
            </span>
            <span className="font-mono tabular-nums text-slate-500 shrink-0">
              {cat.count.toLocaleString()} ({cat.percentage.toFixed(1)}%)
            </span>
          </div>
          <div className="h-2 w-full bg-slate-100 rounded-sm overflow-hidden">
            <div
              className="h-full bg-violet-600 rounded-sm transition-all duration-200"
              style={{ width: `${Math.max(2, (cat.percentage / maxPct) * 100)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
};

const PIE_COLORS = ['#0f172a', '#7c3aed', '#2563eb', '#a855f7', '#475569', '#6366f1', '#94a3b8'];

export const PieDonutChart: React.FC<{ column: ColumnProfile }> = ({ column }) => {
  const [hovered, setHovered] = useState<number | null>(null);
  const cats = column.categorical?.topCategories.slice(0, 7) || [];
  if (cats.length === 0) return null;

  const total = cats.reduce((acc, c) => acc + c.count, 0) || 1;
  const cx = 84;
  const cy = 84;
  const r = 64;
  const innerR = 38;

  let cumulative = 0;
  const slices = cats.map((c, idx) => {
    const startAngle = (cumulative / total) * Math.PI * 2 - Math.PI / 2;
    cumulative += c.count;
    const endAngle = (cumulative / total) * Math.PI * 2 - Math.PI / 2;
    const largeArc = endAngle - startAngle > Math.PI ? 1 : 0;

    const x1 = cx + r * Math.cos(startAngle);
    const y1 = cy + r * Math.sin(startAngle);
    const x2 = cx + r * Math.cos(endAngle);
    const y2 = cy + r * Math.sin(endAngle);

    const ix1 = cx + innerR * Math.cos(endAngle);
    const iy1 = cy + innerR * Math.sin(endAngle);
    const ix2 = cx + innerR * Math.cos(startAngle);
    const iy2 = cy + innerR * Math.sin(startAngle);

    const d =
      cats.length === 1
        ? `M ${cx} ${cy - r} A ${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r} Z`
        : `M ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} L ${ix1} ${iy1} A ${innerR} ${innerR} 0 ${largeArc} 0 ${ix2} ${iy2} Z`;

    return { ...c, d, color: PIE_COLORS[idx % PIE_COLORS.length] };
  });

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <svg width={168} height={168} viewBox="0 0 168 168" className="shrink-0">
        {slices.map((s, idx) => (
          <path
            key={s.value}
            d={s.d}
            fill={s.color}
            opacity={hovered === null || hovered === idx ? 1 : 0.45}
            onMouseEnter={() => setHovered(idx)}
            onMouseLeave={() => setHovered(null)}
            className="cursor-pointer transition-opacity duration-150"
          />
        ))}
        <text x={cx} y={cy - 2} textAnchor="middle" className="fill-slate-900 text-xs font-semibold font-mono">
          {hovered !== null ? `${slices[hovered].percentage.toFixed(1)}%` : `${column.uniqueCount}`}
        </text>
        <text x={cx} y={cy + 13} textAnchor="middle" className="fill-slate-500 text-[10px]">
          {hovered !== null ? 'Share' : 'Classes'}
        </text>
      </svg>
      <div className="flex-1 w-full space-y-1.5">
        {slices.map((s, idx) => (
          <div
            key={s.value}
            onMouseEnter={() => setHovered(idx)}
            onMouseLeave={() => setHovered(null)}
            className="flex items-center justify-between text-xs py-0.5 cursor-pointer"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: s.color }} />
              <span className="text-slate-700 truncate">{s.value || '(blank)'}</span>
            </div>
            <span className="font-mono tabular-nums text-slate-500 shrink-0 ml-2">
              {s.count.toLocaleString()} ({s.percentage.toFixed(1)}%)
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};

export const CorrelationHeatmap: React.FC<{
  numericColumns: string[];
  correlations: CorrelationPair[];
}> = ({ numericColumns, correlations }) => {
  const [hoveredCell, setHoveredCell] = useState<{ a: string; b: string; r: number } | null>(null);
  const cols = numericColumns.slice(0, 10);

  const matrix = useMemo(() => {
    const lookup = new Map<string, number>();
    for (const c of correlations) {
      lookup.set(`${c.colA}::${c.colB}`, c.pearson);
      lookup.set(`${c.colB}::${c.colA}`, c.pearson);
    }
    return cols.map((rowCol) =>
      cols.map((colCol) => {
        if (rowCol === colCol) return 1;
        return lookup.get(`${rowCol}::${colCol}`) ?? 0;
      })
    );
  }, [cols, correlations]);

  if (cols.length < 2) {
    return (
      <div className="text-sm text-slate-500 py-8 text-center">
        At least 2 numerical columns are required to compute a correlation matrix.
      </div>
    );
  }

  const getCellStyle = (r: number) => {
    if (r >= 0) {
      const alpha = Math.min(0.92, Math.max(0.08, Math.abs(r)));
      return {
        backgroundColor: `rgba(109, 40, 217, ${alpha})`,
        color: Math.abs(r) > 0.45 ? '#ffffff' : '#0f172a',
      };
    }
    const alpha = Math.min(0.92, Math.max(0.08, Math.abs(r)));
    return {
      backgroundColor: `rgba(15, 23, 42, ${alpha})`,
      color: Math.abs(r) > 0.45 ? '#ffffff' : '#0f172a',
    };
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>Pearson Linear Correlation Matrix (top {cols.length} numerical features)</span>
        <div className="flex items-center gap-3 font-mono">
          <span>-1.0 Inverse (Dark Blue)</span>
          <span>0.0 Neutral</span>
          <span>+1.0 Positive (Purple)</span>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="border-collapse text-xs">
          <thead>
            <tr>
              <th className="p-1.5 text-left text-slate-500 font-medium min-w-[110px]">Feature</th>
              {cols.map((c) => (
                <th
                  key={c}
                  className="p-1.5 text-center text-slate-600 font-medium max-w-[78px] truncate"
                  title={c}
                >
                  {c.length > 10 ? `${c.slice(0, 9)}…` : c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {cols.map((rowCol, i) => (
              <tr key={rowCol}>
                <td className="p-1.5 font-medium text-slate-700 truncate max-w-[130px]" title={rowCol}>
                  {rowCol}
                </td>
                {cols.map((colCol, j) => {
                  const r = matrix[i][j];
                  return (
                    <td
                      key={colCol}
                      onMouseEnter={() => setHoveredCell({ a: rowCol, b: colCol, r })}
                      onMouseLeave={() => setHoveredCell(null)}
                      style={getCellStyle(r)}
                      className="p-2 text-center font-mono tabular-nums border border-white cursor-pointer min-w-[54px]"
                    >
                      {r.toFixed(2)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {hoveredCell && (
        <div className="text-xs text-slate-700 font-mono bg-slate-50 border border-slate-200 rounded px-3 py-1.5 inline-block">
          {hoveredCell.a} × {hoveredCell.b}: Pearson r = {hoveredCell.r.toFixed(4)}
        </div>
      )}
    </div>
  );
};

export const ScatterPlotChart: React.FC<{
  rows: ParsedRow[];
  xCol: string;
  yCol: string;
}> = ({ rows, xCol, yCol }) => {
  const points = useMemo(() => {
    const pts: { x: number; y: number }[] = [];
    const step = Math.max(1, Math.floor(rows.length / 400));
    for (let i = 0; i < rows.length; i += step) {
      const rx = Number(String(rows[i][xCol] ?? '').replace(/[$€£¥,\s%]/g, ''));
      const ry = Number(String(rows[i][yCol] ?? '').replace(/[$€£¥,\s%]/g, ''));
      if (Number.isFinite(rx) && Number.isFinite(ry)) {
        pts.push({ x: rx, y: ry });
      }
    }
    return pts;
  }, [rows, xCol, yCol]);

  if (points.length < 2) {
    return <div className="text-xs text-slate-500 py-8 text-center">Insufficient paired numeric points.</div>;
  }

  const width = 540;
  const height = 240;
  const pad = { top: 18, right: 20, bottom: 38, left: 52 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;

  const toX = (x: number) => pad.left + ((x - minX) / spanX) * plotW;
  const toY = (y: number) => pad.top + plotH - ((y - minY) / spanY) * plotH;

  // OLS trendline
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
  const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0;
  let den = 0;
  for (let i = 0; i < points.length; i++) {
    num += (xs[i] - meanX) * (ys[i] - meanY);
    den += (xs[i] - meanX) * (xs[i] - meanX);
  }
  const slope = den > 0 ? num / den : 0;
  const intercept = meanY - slope * meanX;
  const yStart = slope * minX + intercept;
  const yEnd = slope * maxX + intercept;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
      {[0, 0.5, 1].map((t) => {
        const y = pad.top + plotH * (1 - t);
        const val = minY + spanY * t;
        return (
          <g key={t}>
            <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
            <text x={pad.left - 6} y={y + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
              {formatCompact(val)}
            </text>
          </g>
        );
      })}
      <line
        x1={toX(minX)}
        y1={Math.max(pad.top, Math.min(pad.top + plotH, toY(yStart)))}
        x2={toX(maxX)}
        y2={Math.max(pad.top, Math.min(pad.top + plotH, toY(yEnd)))}
        stroke="#0f172a"
        strokeWidth={1.5}
        strokeDasharray="4 3"
      />
      {points.map((p, idx) => (
        <circle
          key={idx}
          cx={toX(p.x)}
          cy={toY(p.y)}
          r={3}
          fill="#7c3aed"
          opacity={0.55}
        />
      ))}
      <text x={pad.left + plotW / 2} y={height - 6} textAnchor="middle" className="fill-slate-600 text-[10px] font-medium">
        {xCol}
      </text>
      <text
        x={12}
        y={pad.top + plotH / 2}
        textAnchor="middle"
        transform={`rotate(-90 12 ${pad.top + plotH / 2})`}
        className="fill-slate-600 text-[10px] font-medium"
      >
        {yCol}
      </text>
    </svg>
  );
};

export const MissingValuesChart: React.FC<{ columns: ColumnProfile[] }> = ({ columns }) => {
  const missingCols = columns
    .filter((c) => c.missingCount > 0)
    .sort((a, b) => b.missingPct - a.missingPct);

  if (missingCols.length === 0) {
    return (
      <div className="py-6 text-sm text-slate-600">
        100% completeness verified across all {columns.length} columns (zero missing cells).
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {missingCols.map((col) => (
        <div key={col.name} className="space-y-1">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-800">{col.name}</span>
            <span className="font-mono tabular-nums text-slate-500">
              {col.missingCount.toLocaleString()} missing ({col.missingPct.toFixed(1)}%)
            </span>
          </div>
          <div className="h-2.5 w-full bg-slate-100 rounded-sm overflow-hidden">
            <div
              className={`h-full rounded-sm ${
                col.missingPct >= 30 ? 'bg-rose-600' : col.missingPct >= 5 ? 'bg-amber-500' : 'bg-indigo-500'
              }`}
              style={{ width: `${Math.max(2, col.missingPct)}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
};

export const TimeSeriesLineChart: React.FC<{ trend: TimeSeriesTrend }> = ({ trend }) => {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const pts = trend.points;
  if (pts.length < 2) return null;

  const width = 540;
  const height = 210;
  const pad = { top: 18, right: 16, bottom: 36, left: 52 };
  const plotW = width - pad.left - pad.right;
  const plotH = height - pad.top - pad.bottom;

  const vals = pts.map((p) => p.value);
  const minV = Math.min(...vals);
  const maxV = Math.max(...vals);
  const span = maxV - minV || 1;

  const coords = pts.map((p, i) => ({
    x: pad.left + (i / (pts.length - 1)) * plotW,
    y: pad.top + plotH - ((p.value - minV) / span) * plotH,
    ...p,
  }));

  const pathD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
  const areaD = `${pathD} L ${coords[coords.length - 1].x} ${pad.top + plotH} L ${coords[0].x} ${pad.top + plotH} Z`;

  return (
    <div>
      <div className="flex items-center justify-between text-xs text-slate-500 mb-2">
        <span>
          {trend.metricColumn} by {trend.dateColumn}
        </span>
        <span className="font-medium text-slate-700">Trend: {trend.trendDirection}</span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
        {[0, 0.5, 1].map((t) => {
          const y = pad.top + plotH * (1 - t);
          return (
            <g key={t}>
              <line x1={pad.left} y1={y} x2={width - pad.right} y2={y} stroke="#e2e8f0" strokeDasharray="3 3" />
              <text x={pad.left - 6} y={y + 3} textAnchor="end" className="fill-slate-400 text-[9px] font-mono">
                {formatCompact(minV + span * t)}
              </text>
            </g>
          );
        })}
        <path d={areaD} fill="#7c3aed" opacity={0.1} />
        <path d={pathD} fill="none" stroke="#4f46e5" strokeWidth={2} />
        {coords.map((c, idx) => (
          <circle
            key={idx}
            cx={c.x}
            cy={c.y}
            r={hoverIdx === idx ? 5 : 2.5}
            fill={hoverIdx === idx ? '#7c3aed' : '#0f172a'}
            onMouseEnter={() => setHoverIdx(idx)}
            onMouseLeave={() => setHoverIdx(null)}
            className="cursor-pointer"
          />
        ))}
        <text x={pad.left} y={height - 10} textAnchor="start" className="fill-slate-500 text-[9px] font-mono">
          {pts[0].period}
        </text>
        <text x={width - pad.right} y={height - 10} textAnchor="end" className="fill-slate-500 text-[9px] font-mono">
          {pts[pts.length - 1].period}
        </text>
      </svg>
      {hoverIdx !== null && coords[hoverIdx] && (
        <div className="mt-1 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded px-2.5 py-1 inline-block">
          {coords[hoverIdx].period}: avg {formatCompact(coords[hoverIdx].value)} ({coords[hoverIdx].count} rows)
        </div>
      )}
    </div>
  );
};
