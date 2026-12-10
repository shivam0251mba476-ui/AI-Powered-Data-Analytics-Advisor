import React, { useState } from 'react';
import { AlertCircle, BarChart3, GitCompare, LineChart, ShieldAlert } from 'lucide-react';
import type { DatasetProfile, GeminiAnalysisResult, ParsedRow } from '../types/analytics.ts';
import {
  BoxPlotChart,
  CategoryBarChart,
  CorrelationHeatmap,
  HistogramChart,
  MissingValuesChart,
  PieDonutChart,
  ScatterPlotChart,
  TimeSeriesLineChart,
} from './AnalyticsCharts.tsx';

interface DeepAnalysisViewProps {
  profile: DatasetProfile;
  rows: ParsedRow[];
  analysis: GeminiAnalysisResult | null;
}

export const DeepAnalysisView: React.FC<DeepAnalysisViewProps> = ({
  profile,
  rows,
  analysis,
}) => {
  const numCols = profile.numericColumns;
  const catCols = profile.columns
    .filter((c) => c.detectedType === 'categorical' || c.detectedType === 'boolean')
    .map((c) => c.name);

  const [selectedNumCol, setSelectedNumCol] = useState<string>(numCols[0] || '');
  const [selectedCatCol, setSelectedCatCol] = useState<string>(catCols[0] || '');
  const [scatterX, setScatterX] = useState<string>(numCols[0] || '');
  const [scatterY, setScatterY] = useState<string>(numCols[1] || numCols[0] || '');

  const activeNumCol = profile.columns.find((c) => c.name === selectedNumCol) ||
    profile.columns.find((c) => c.detectedType === 'numerical');
  const activeCatCol = profile.columns.find((c) => c.name === selectedCatCol) ||
    profile.columns.find((c) => c.detectedType === 'categorical' || c.detectedType === 'boolean');

  return (
    <div className="space-y-6">
      {/* Epistemic clarity banner */}
      <div className="bg-slate-900 text-white rounded-xl p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold">Exploratory Data Analysis</h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Charts and tables below are computed directly from the uploaded records. AI-generated interpretations are labeled separately.
          </p>
        </div>
        <span className="text-xs font-mono text-violet-300 shrink-0">
          {profile.totalRows.toLocaleString()} rows analyzed locally
        </span>
      </div>

      {/* Observed Structural Findings: Multicollinearity, Imbalance, Leakage */}
      {(profile.multicollinearityWarnings.length > 0 ||
        profile.leakageWarnings.length > 0 ||
        profile.potentialTargetColumns.some((p) => (p.minorityPct ?? 100) < 20)) && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm mb-2">
              <GitCompare className="w-4 h-4 text-violet-600" />
              Multicollinearity Check
            </div>
            {profile.multicollinearityWarnings.length === 0 ? (
              <p className="text-xs text-slate-500">No high collinearity pairs (|r| &ge; 0.75) observed.</p>
            ) : (
              <ul className="space-y-1.5 text-xs text-slate-700">
                {profile.multicollinearityWarnings.slice(0, 5).map((m, idx) => (
                  <li key={idx} className="font-mono tabular-nums">
                    {m.colA} ↔ {m.colB}: r = {m.correlation.toFixed(3)} ({m.severity})
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm mb-2">
              <BarChart3 className="w-4 h-4 text-violet-600" />
              Class Imbalance Check
            </div>
            {profile.potentialTargetColumns.filter((p) => (p.minorityPct ?? 100) < 25).length === 0 ? (
              <p className="text-xs text-slate-500">No severe class imbalance detected in discrete targets.</p>
            ) : (
              <ul className="space-y-1.5 text-xs text-slate-700">
                {profile.potentialTargetColumns
                  .filter((p) => (p.minorityPct ?? 100) < 25)
                  .slice(0, 4)
                  .map((p) => (
                    <li key={p.column}>
                      <span className="font-semibold">{p.column}</span>: minority &ldquo;{p.minorityClass}&rdquo; at{' '}
                      <span className="font-mono tabular-nums">{p.minorityPct?.toFixed(1)}%</span> ({p.classImbalanceRatio}:1)
                    </li>
                  ))}
              </ul>
            )}
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm mb-2">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              Data Leakage &amp; Anomaly Signals
            </div>
            {profile.leakageWarnings.length === 0 ? (
              <p className="text-xs text-slate-500">No suspicious leakage column names or near-1.0 correlations found.</p>
            ) : (
              <ul className="space-y-1.5 text-xs text-rose-700">
                {profile.leakageWarnings.slice(0, 4).map((l, idx) => (
                  <li key={idx}>
                    <span className="font-semibold">{l.column}:</span> {l.reason}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Numerical Distribution (Histogram + Box Plot) & Categorical Breakdown */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {activeNumCol && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Numerical Distribution &amp; Outliers
                </h3>
                <p className="text-xs text-slate-500">
                  Observed histogram &amp; Tukey box plot
                </p>
              </div>
              <select
                value={activeNumCol.name}
                onChange={(e) => setSelectedNumCol(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-violet-600"
              >
                {numCols.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <HistogramChart column={activeNumCol} />
            <div className="pt-4 border-t border-slate-200">
              <BoxPlotChart column={activeNumCol} />
            </div>
          </div>
        )}

        {activeCatCol && (
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Categorical &amp; Boolean Proportions
                </h3>
                <p className="text-xs text-slate-500">
                  {activeCatCol.uniqueCount} unique values · Observed frequency share
                </p>
              </div>
              <select
                value={activeCatCol.name}
                onChange={(e) => setSelectedCatCol(e.target.value)}
                className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-violet-600"
              >
                {catCols.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            {activeCatCol.uniqueCount >= 2 && activeCatCol.uniqueCount <= 7 && (
              <div className="pb-4 border-b border-slate-200">
                <PieDonutChart column={activeCatCol} />
              </div>
            )}
            <CategoryBarChart column={activeCatCol} />
          </div>
        )}
      </div>

      {/* Correlation Heatmap + Interactive Scatter Plot */}
      {numCols.length >= 2 && (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-3">Correlation Heatmap</h3>
            <CorrelationHeatmap numericColumns={numCols} correlations={profile.correlations} />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Bivariate Scatter Plot</h3>
                <p className="text-xs text-slate-500">Observed relationship with OLS trendline</p>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <select
                  value={scatterX}
                  onChange={(e) => setScatterX(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                  aria-label="Scatter plot X axis"
                >
                  {numCols.map((c) => (
                    <option key={c} value={c}>
                      X: {c}
                    </option>
                  ))}
                </select>
                <select
                  value={scatterY}
                  onChange={(e) => setScatterY(e.target.value)}
                  className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                  aria-label="Scatter plot Y axis"
                >
                  {numCols.map((c) => (
                    <option key={c} value={c}>
                      Y: {c}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <ScatterPlotChart rows={rows} xCol={scatterX} yCol={scatterY} />
          </div>
        </div>
      )}

      {/* Time-Series Trends (when dated observations exist) */}
      {profile.timeSeriesTrends.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-4">
            <LineChart className="w-4 h-4 text-violet-600" />
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Time-Series Trend Analysis
              </h3>
              <p className="text-xs text-slate-500">
                Automatically aggregated along detected date column ({profile.timeSeriesTrends[0].dateColumn})
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {profile.timeSeriesTrends.map((trend) => (
              <div key={`${trend.dateColumn}-${trend.metricColumn}`} className="p-4 border border-slate-200 rounded-lg">
                <TimeSeriesLineChart trend={trend} />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Missing Value Pattern + Categorical Associations + Top Correlations Table */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-base font-semibold text-slate-900 mb-1">Missing Value Pattern Analysis</h3>
          <p className="text-xs text-slate-500 mb-4">
            Per-column missingness share across {profile.totalRows.toLocaleString()} records
          </p>
          <MissingValuesChart columns={profile.columns} />
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Strongest Observed Feature Relationships</h3>
            <p className="text-xs text-slate-500">
              Pearson &amp; Spearman numeric correlations and Cramér&apos;s V categorical associations
            </p>
          </div>
          {profile.correlations.length > 0 && (
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2 px-3 font-semibold">Feature Pair</th>
                    <th className="py-2 px-3 font-semibold text-right">Pearson r</th>
                    <th className="py-2 px-3 font-semibold text-right">Spearman ρ</th>
                    <th className="py-2 px-3 font-semibold">Strength</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {profile.correlations.slice(0, 8).map((c) => (
                    <tr key={`${c.colA}-${c.colB}`}>
                      <td className="py-2 px-3 font-medium text-slate-800">
                        {c.colA} × {c.colB}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {c.pearson.toFixed(3)}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">
                        {c.spearman.toFixed(3)}
                      </td>
                      <td className="py-2 px-3 text-slate-600">{c.strength}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {profile.categoricalRelationships.length > 0 && (
            <div className="pt-2">
              <h4 className="text-xs font-semibold text-slate-700 mb-2">
                Categorical Associations (Chi-Square / Cramér&apos;s V)
              </h4>
              <div className="space-y-1.5 text-xs">
                {profile.categoricalRelationships.slice(0, 5).map((rel, i) => (
                  <div key={i} className="flex items-center justify-between text-slate-700">
                    <span>
                      {rel.colA} ↔ {rel.colB}
                    </span>
                    <span className="font-mono tabular-nums text-slate-500">
                      V = {rel.cramersV.toFixed(3)} · {rel.note}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* AI-Generated Exploratory Interpretations (clearly distinguished) */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h3 className="text-base font-semibold text-slate-900">
            AI-Generated Exploratory Interpretations
          </h3>
          <span className="text-xs text-violet-700 font-medium">
            Gemini AI Hypothesis &amp; Synthesis
          </span>
        </div>
        {analysis && analysis.deepAnalysisFindings.length > 0 ? (
          <ul className="space-y-2 text-sm text-slate-700">
            {analysis.deepAnalysisFindings.map((finding, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="font-mono text-xs text-violet-700 font-semibold mt-0.5">
                  {String(idx + 1).padStart(2, '0')}.
                </span>
                <span>{finding}</span>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <AlertCircle className="w-4 h-4 text-slate-400" />
            AI interpretations will appear here once Gemini completes dataset analysis. All observed charts above remain live.
          </div>
        )}
      </div>
    </div>
  );
};
