import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Search, ShieldAlert } from 'lucide-react';
import type { ColumnProfile, ColumnType, DatasetProfile, GeminiAnalysisResult } from '../types/analytics.ts';

interface OverviewAndQualityProps {
  profile: DatasetProfile;
  analysis: GeminiAnalysisResult | null;
  mode: 'overview' | 'quality';
}

function fmtNum(val: number | null | undefined, digits = 2): string {
  if (val === null || val === undefined || !Number.isFinite(val)) return '—';
  return val.toLocaleString('en-US', { maximumFractionDigits: digits });
}

export const OverviewAndQualityView: React.FC<OverviewAndQualityProps> = ({
  profile,
  analysis,
  mode,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [typeFilter, setTypeFilter] = useState<ColumnType | 'all'>('all');
  const [selectedColumn, setSelectedColumn] = useState<ColumnProfile | null>(
    profile.columns[0] || null
  );

  const filteredColumns = useMemo(() => {
    return profile.columns.filter((col) => {
      const matchesSearch = col.name.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesType = typeFilter === 'all' || col.detectedType === typeFilter;
      return matchesSearch && matchesType;
    });
  }, [profile.columns, searchTerm, typeFilter]);

  if (mode === 'overview') {
    return (
      <div className="space-y-6">
        {/* KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500 font-medium">Total Records</p>
            <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
              {profile.totalRows.toLocaleString()}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {profile.duplicateRowCount} duplicates ({profile.duplicateRowPct.toFixed(1)}%)
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500 font-medium">Features &amp; Columns</p>
            <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
              {profile.totalColumns}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {profile.typeCounts.numerical} num · {profile.typeCounts.categorical} cat · {profile.typeCounts.datetime} date
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500 font-medium">Dataset Completeness</p>
            <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
              {profile.overallCompletenessPct.toFixed(1)}%
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {profile.totalMissingCells.toLocaleString()} missing cells total
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500 font-medium">Data Quality Score</p>
            <p className="text-2xl font-bold text-violet-700 font-mono tabular-nums mt-1">
              {profile.dataQualityReport.overallScore} / 100
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Grade: {profile.dataQualityReport.grade} · Rule-based audit
            </p>
          </div>
        </div>

        {/* Executive AI Summary if available */}
        {analysis && (
          <div className="bg-slate-900 text-white rounded-xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-violet-300 mb-2">
              <span>Gemini AI Domain Classification: {analysis.likelyBusinessDomain}</span>
              <span className="font-mono">{analysis.modelUsed}</span>
            </div>
            <h3 className="text-base font-semibold text-white mb-2">Dataset Executive Summary</h3>
            <p className="text-sm text-slate-200 leading-relaxed">{analysis.datasetSummary}</p>
            {analysis.domainConfidenceRationale && (
              <p className="text-xs text-slate-400 mt-2.5">{analysis.domainConfidenceRationale}</p>
            )}
          </div>
        )}

        {/* Column Classification Breakdown */}
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h3 className="text-base font-semibold text-slate-900 mb-3">Detected Schema Composition</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            {(
              [
                ['Numerical', profile.numericColumns],
                ['Categorical', profile.categoricalColumns],
                ['Date / Time', profile.datetimeColumns],
                ['Boolean', profile.booleanColumns],
                ['Text', profile.textColumns],
                ['Identifiers', profile.identifierColumns],
              ] as const
            ).map(([label, cols]) => (
              <div key={label} className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="text-slate-500">{label}</div>
                <div className="text-lg font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                  {cols.length}
                </div>
                <div className="text-[11px] text-slate-500 truncate mt-1" title={cols.join(', ')}>
                  {cols.length > 0 ? cols.join(', ') : 'None'}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Column Profiler Table + Inspector */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-4">
              <div>
                <h3 className="text-base font-semibold text-slate-900">Automatic Column Profile</h3>
                <p className="text-xs text-slate-500">
                  Programmatically computed from actual cell values. Click a row to inspect detailed statistics.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Filter columns..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-lg focus:outline-none focus:border-violet-600 w-40"
                  />
                </div>
                <select
                  value={typeFilter}
                  onChange={(e) => setTypeFilter(e.target.value as ColumnType | 'all')}
                  className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white"
                >
                  <option value="all">All types</option>
                  <option value="numerical">Numerical</option>
                  <option value="categorical">Categorical</option>
                  <option value="datetime">Datetime</option>
                  <option value="boolean">Boolean</option>
                  <option value="text">Text</option>
                  <option value="identifier">Identifier</option>
                </select>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2.5 px-3 font-semibold">Column</th>
                    <th className="py-2.5 px-3 font-semibold">Type</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Missing</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Unique</th>
                    <th className="py-2.5 px-3 font-semibold">Key Metric</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredColumns.map((col) => {
                    const isSelected = selectedColumn?.name === col.name;
                    let keyMetric = '—';
                    if (col.numerical) {
                      keyMetric = `Mean ${fmtNum(col.numerical.mean)} · SD ${fmtNum(col.numerical.stdDev)}`;
                    } else if (col.categorical?.topCategories[0]) {
                      const top = col.categorical.topCategories[0];
                      keyMetric = `Top: "${top.value}" (${top.percentage.toFixed(1)}%)`;
                    } else if (col.datetime) {
                      keyMetric = `${col.datetime.minDate} to ${col.datetime.maxDate}`;
                    }
                    return (
                      <tr
                        key={col.name}
                        onClick={() => setSelectedColumn(col)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-violet-50' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-2.5 px-3 font-medium text-slate-900">
                          {col.name}
                          {col.isPotentialIdentifier && (
                            <span className="ml-1.5 text-[11px] text-slate-500">(ID)</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-violet-700 font-medium capitalize">
                          {col.detectedType}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                          {col.missingCount} ({col.missingPct.toFixed(1)}%)
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                          {col.uniqueCount.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 font-mono tabular-nums truncate max-w-[200px]">
                          {keyMetric}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Selected Column Deep Inspector */}
          <div className="bg-white border border-slate-200 rounded-xl p-6">
            {selectedColumn ? (
              <div className="space-y-4">
                <div>
                  <p className="text-xs text-violet-700 font-medium capitalize">
                    {selectedColumn.detectedType} Column
                  </p>
                  <h4 className="text-base font-semibold text-slate-900 mt-0.5 break-words">
                    {selectedColumn.name}
                  </h4>
                  <p className="text-xs text-slate-500 mt-1">{selectedColumn.detectionReason}</p>
                </div>

                <div className="grid grid-cols-2 gap-2.5 text-xs pt-2 border-t border-slate-200">
                  <div>
                    <span className="text-slate-500">Non-Null</span>
                    <p className="font-mono tabular-nums font-semibold text-slate-900">
                      {selectedColumn.nonNullCount.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Cardinality Ratio</span>
                    <p className="font-mono tabular-nums font-semibold text-slate-900">
                      {(selectedColumn.cardinalityRatio * 100).toFixed(1)}%
                    </p>
                  </div>
                </div>

                {selectedColumn.numerical && (
                  <div className="pt-3 border-t border-slate-200 space-y-2 text-xs">
                    <h5 className="font-semibold text-slate-800">Numerical Moments &amp; Quartiles</h5>
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 font-mono tabular-nums">
                      <div className="flex justify-between">
                        <span className="text-slate-500 font-sans">Mean</span>
                        <span>{fmtNum(selectedColumn.numerical.mean, 3)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 font-sans">Median</span>
                        <span>{fmtNum(selectedColumn.numerical.median, 3)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 font-sans">Mode</span>
                        <span>
                          {selectedColumn.numerical.modeMeaningful
                            ? fmtNum(selectedColumn.numerical.mode, 3)
                            : 'N/A'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 font-sans">Std Dev</span>
                        <span>{fmtNum(selectedColumn.numerical.stdDev, 3)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 font-sans">Variance</span>
                        <span>{fmtNum(selectedColumn.numerical.variance, 2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 font-sans">Min / Max</span>
                        <span>
                          {fmtNum(selectedColumn.numerical.min, 1)} / {fmtNum(selectedColumn.numerical.max, 1)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 font-sans">Q1 / Q3</span>
                        <span>
                          {fmtNum(selectedColumn.numerical.q1, 1)} / {fmtNum(selectedColumn.numerical.q3, 1)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 font-sans">IQR</span>
                        <span>{fmtNum(selectedColumn.numerical.iqr, 2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 font-sans">Skewness</span>
                        <span>{selectedColumn.numerical.skewness.toFixed(3)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500 font-sans">Kurtosis</span>
                        <span>{selectedColumn.numerical.kurtosis.toFixed(3)}</span>
                      </div>
                      <div className="flex justify-between col-span-2 pt-1 border-t border-slate-100">
                        <span className="text-slate-500 font-sans">Outliers (1.5×IQR)</span>
                        <span className="text-rose-700 font-semibold">
                          {selectedColumn.numerical.outlierCount} ({selectedColumn.numerical.outlierPct.toFixed(1)}%)
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {selectedColumn.categorical && (
                  <div className="pt-3 border-t border-slate-200 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <h5 className="font-semibold text-slate-800">Top Category Frequencies</h5>
                      <span className="font-mono text-slate-500">
                        Entropy {selectedColumn.categorical.entropy.toFixed(2)}
                      </span>
                    </div>
                    {selectedColumn.categorical.highCardinalityWarning && (
                      <p className="text-amber-700 bg-amber-50 border border-amber-200 rounded p-2">
                        High-cardinality warning: {selectedColumn.uniqueCount} unique categories.
                      </p>
                    )}
                    <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
                      {selectedColumn.categorical.topCategories.map((cat) => (
                        <div key={cat.value} className="flex items-center justify-between gap-2">
                          <span className="text-slate-700 truncate" title={cat.value}>
                            {cat.value || '(blank)'}
                          </span>
                          <span className="font-mono tabular-nums text-slate-500 shrink-0">
                            {cat.count} ({cat.percentage.toFixed(1)}%)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {selectedColumn.booleanStats && (
                  <div className="pt-3 border-t border-slate-200 space-y-1.5 text-xs font-mono tabular-nums">
                    <h5 className="font-semibold text-slate-800 font-sans">Boolean Split</h5>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">True / Yes / 1</span>
                      <span>
                        {selectedColumn.booleanStats.trueCount} ({selectedColumn.booleanStats.truePct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">False / No / 0</span>
                      <span>
                        {selectedColumn.booleanStats.falseCount} ({selectedColumn.booleanStats.falsePct.toFixed(1)}%)
                      </span>
                    </div>
                  </div>
                )}

                {selectedColumn.datetime && (
                  <div className="pt-3 border-t border-slate-200 space-y-1.5 text-xs">
                    <h5 className="font-semibold text-slate-800">Temporal Span</h5>
                    <p className="font-mono text-slate-700">
                      {selectedColumn.datetime.minDate} → {selectedColumn.datetime.maxDate}
                    </p>
                    <p className="text-slate-500">
                      {selectedColumn.datetime.spanDays.toLocaleString()} days · {selectedColumn.datetime.granularity}
                    </p>
                  </div>
                )}

                <div className="pt-3 border-t border-slate-200">
                  <p className="text-xs font-medium text-slate-600 mb-1">Sample Values</p>
                  <p className="text-xs font-mono text-slate-500 break-words">
                    {selectedColumn.sampleValues.join(' · ') || 'No non-null samples'}
                  </p>
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">Select a column to inspect statistics.</p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Quality & Preprocessing Report Mode
  const qReport = profile.dataQualityReport;
  const prepItems =
    analysis && analysis.preprocessingRecommendations.length > 0
      ? analysis.preprocessingRecommendations.map((p) => ({
          source: 'Gemini AI + Profile',
          column: p.column,
          problem: p.problemDetected,
          technique: p.technique,
          why: p.whySuitable,
          impact: p.expectedImpact,
          risks: p.risksOrLimitations,
        }))
      : qReport.localPreprocessing.map((p) => ({
          source: 'Programmatic Rule Audit',
          column: p.column,
          problem: p.problemDetected,
          technique: p.recommendedTechnique,
          why: p.whySuitable,
          impact: p.expectedImpact,
          risks: p.risksOrLimitations,
        }));

  return (
    <div className="space-y-6">
      {/* Transparent Data Quality Score Card */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          <div className="bg-slate-900 text-white rounded-xl p-6">
            <p className="text-xs text-violet-300 font-medium">Reproducible Rule-Based Audit</p>
            <div className="flex items-baseline gap-2 mt-2">
              <span className="text-4xl font-bold font-mono tabular-nums">{qReport.overallScore}</span>
              <span className="text-sm text-slate-400">/ 100</span>
            </div>
            <p className="text-sm font-semibold text-white mt-1">Quality Grade: {qReport.grade}</p>
            <p className="text-xs text-slate-300 mt-3 leading-relaxed">{qReport.scoreMethodology}</p>
          </div>

          <div className="lg:col-span-2">
            <h3 className="text-base font-semibold text-slate-900 mb-3">
              Score Breakdown by Quality Dimension
            </h3>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2 px-3 font-semibold">Factor</th>
                    <th className="py-2 px-3 font-semibold text-right">Deduction</th>
                    <th className="py-2 px-3 font-semibold text-right">Max Penalty</th>
                    <th className="py-2 px-3 font-semibold">Observed Evidence</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {qReport.factors.map((f) => (
                    <tr key={f.factor}>
                      <td className="py-2.5 px-3 font-medium text-slate-900">{f.factor}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-700 font-semibold">
                        -{f.deduction}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                        -{f.maxDeduction}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{f.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* Detected Quality Issues */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Detected Data Quality Issues</h3>
            <p className="text-xs text-slate-500">
              Covers missing values, duplicates, formatting, outliers, imbalance, cardinality, leakage, and sample size.
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-slate-500">
            {qReport.issues.length} findings
          </span>
        </div>

        {qReport.issues.length === 0 ? (
          <div className="flex items-center gap-2.5 p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            No critical data quality issues detected in automated profiling checks.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {qReport.issues.map((issue) => (
              <div
                key={issue.id}
                className="p-4 rounded-lg border border-slate-200 bg-slate-50/60 flex items-start gap-3"
              >
                {issue.severity === 'critical' ? (
                  <ShieldAlert className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
                ) : issue.severity === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
                ) : (
                  <Info className="w-4 h-4 text-indigo-600 mt-0.5 shrink-0" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 truncate">{issue.title}</span>
                    <span className="text-xs font-mono tabular-nums text-slate-600 shrink-0">
                      {issue.metricValue}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1 leading-relaxed">{issue.description}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Preprocessing Recommendations */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Recommended Data Preprocessing Pipeline
            </h3>
            <p className="text-xs text-slate-500">
              Dynamic column-by-column remediation plan with rationale, expected impact, and risks.
            </p>
          </div>
          <span className="text-xs text-violet-700 font-medium">
            {analysis ? 'Combined Gemini AI + Local Audit' : 'Local Rule Audit'}
          </span>
        </div>

        {prepItems.length === 0 ? (
          <p className="text-sm text-slate-500">
            No immediate preprocessing transformations required beyond standard train/test split and scaling.
          </p>
        ) : (
          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="py-2.5 px-3 font-medium">Column</th>
                  <th className="py-2.5 px-3 font-medium">Problem Detected</th>
                  <th className="py-2.5 px-3 font-medium">Recommended Technique</th>
                  <th className="py-2.5 px-3 font-medium">Why Suitable</th>
                  <th className="py-2.5 px-3 font-medium">Expected Impact</th>
                  <th className="py-2.5 px-3 font-medium">Risks / Limitations</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {prepItems.map((item, idx) => (
                  <tr key={idx} className="align-top hover:bg-slate-50">
                    <td className="py-3 px-3 font-semibold text-slate-900 whitespace-nowrap">
                      {item.column}
                    </td>
                    <td className="py-3 px-3 text-slate-600 min-w-[160px]">{item.problem}</td>
                    <td className="py-3 px-3 font-medium text-violet-700 min-w-[170px]">{item.technique}</td>
                    <td className="py-3 px-3 text-slate-700 min-w-[200px]">{item.why}</td>
                    <td className="py-3 px-3 text-slate-700 min-w-[180px]">{item.impact}</td>
                    <td className="py-3 px-3 text-slate-500 min-w-[180px]">{item.risks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
