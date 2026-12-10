import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Database,
  FileSpreadsheet,
  RefreshCw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type { DatasetProfile, ParsedRow } from '../types/analytics.ts';
import { SAMPLE_DATASETS, type SampleDatasetPreset } from '../utils/sampleDatasets.ts';

interface DatasetUploadPanelProps {
  profile: DatasetProfile | null;
  rows: ParsedRow[];
  isParsing: boolean;
  parseProgress: number;
  parseStage: string;
  parseError: string | null;
  onFileSelected: (file: File) => void;
  onSheetChange: (sheetName: string) => void;
  onSampleSelect: (preset: SampleDatasetPreset) => void;
  onClearDataset: () => void;
}

export const DatasetUploadPanel: React.FC<DatasetUploadPanelProps> = ({
  profile,
  rows,
  isParsing,
  parseProgress,
  parseStage,
  parseError,
  onFileSelected,
  onSheetChange,
  onSampleSelect,
  onClearDataset,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      setPage(1);
      onFileSelected(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setPage(1);
      onFileSelected(file);
    }
    e.target.value = '';
  };

  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const visibleRows = rows.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">Upload Dataset</h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Supports CSV (.csv) and Excel (.xlsx, .xls) files up to 50 MB across any industry.
            </p>
          </div>
          {profile && (
            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Replace Dataset
              </button>
              <button
                type="button"
                onClick={onClearDataset}
                className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-rose-700 bg-white border border-rose-200 rounded-lg hover:bg-rose-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remove
              </button>
            </div>
          )}
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept=".csv,.xlsx,.xls"
          onChange={handleFileChange}
          className="hidden"
          aria-label="Upload CSV or Excel dataset"
        />

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => !isParsing && fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer ${
            isDragging
              ? 'border-violet-600 bg-violet-50/50'
              : 'border-slate-300 hover:border-violet-500 bg-slate-50/50'
          }`}
        >
          <div className="mx-auto w-11 h-11 rounded-lg bg-slate-900 text-white flex items-center justify-center mb-3">
            <UploadCloud className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-slate-900">
            Drag and drop your CSV or Excel file here, or click to browse
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Automatic type detection · Multi-sheet Excel support · Local statistical profiling before AI advisory
          </p>
        </div>

        {isParsing && (
          <div className="mt-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>{parseStage}</span>
              <span className="font-mono tabular-nums">{parseProgress}%</span>
            </div>
            <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-violet-600 transition-all duration-200"
                style={{ width: `${parseProgress}%` }}
              />
            </div>
          </div>
        )}

        {parseError && (
          <div className="mt-4 flex items-start gap-3 p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />
            <div>
              <p className="font-semibold">Unable to process file</p>
              <p className="text-xs mt-0.5 text-rose-700">{parseError}</p>
            </div>
          </div>
        )}

        <div className="mt-6 pt-5 border-t border-slate-200">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-semibold text-slate-700 uppercase tracking-wider">
              Or Load an Industry Benchmark Dataset
            </h3>
            <span className="text-xs text-slate-400">Runs full local profiling + live Gemini API analysis</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
            {SAMPLE_DATASETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setPage(1);
                  onSampleSelect(preset);
                }}
                className="text-left p-3.5 rounded-lg border border-slate-200 bg-white hover:border-violet-400 hover:bg-slate-50/70 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 truncate">{preset.label}</span>
                  <Database className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                </div>
                <p className="text-xs text-violet-700 font-medium mt-0.5">{preset.domain}</p>
                <p className="text-xs text-slate-500 mt-1.5 line-clamp-2">{preset.description}</p>
              </button>
            ))}
          </div>
        </div>
      </div>

      {profile && (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-4">
            <div>
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-violet-600" />
                <h3 className="text-base font-semibold text-slate-900">Dataset Preview</h3>
              </div>
              <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
                {profile.fileName} · {profile.totalRows.toLocaleString()} rows · {profile.totalColumns} columns ·{' '}
                {(profile.fileSizeBytes / 1024).toFixed(1)} KB
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {profile.availableSheets && profile.availableSheets.length > 1 && (
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <span className="font-medium">Worksheet:</span>
                  <select
                    value={profile.sheetName || ''}
                    onChange={(e) => {
                      setPage(1);
                      onSheetChange(e.target.value);
                    }}
                    className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-violet-600"
                  >
                    {profile.availableSheets.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              <label className="flex items-center gap-2 text-xs text-slate-600">
                <span>Rows/page:</span>
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setPage(1);
                  }}
                  className="px-2 py-1.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  {[10, 25, 50].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-900 text-white">
                  <th className="py-2.5 px-3 font-medium text-slate-300 font-mono w-12">#</th>
                  {profile.columns.map((col) => (
                    <th key={col.name} className="py-2.5 px-3 font-medium whitespace-nowrap">
                      <div className="text-white">{col.name}</div>
                      <div className="text-[10px] text-violet-300 font-normal">{col.detectedType}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {visibleRows.map((row, idx) => {
                  const rowNum = (safePage - 1) * pageSize + idx + 1;
                  return (
                    <tr key={rowNum} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono tabular-nums text-slate-400">{rowNum}</td>
                      {profile.columns.map((col) => {
                        const raw = row[col.name];
                        const display =
                          raw === null || raw === undefined || String(raw).trim() === ''
                            ? '—'
                            : String(raw);
                        return (
                          <td
                            key={col.name}
                            className={`py-2 px-3 max-w-[220px] truncate ${
                              col.detectedType === 'numerical' ? 'font-mono tabular-nums text-slate-800' : 'text-slate-700'
                            } ${display === '—' ? 'text-slate-400 italic' : ''}`}
                            title={display}
                          >
                            {display}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between mt-4 text-xs text-slate-600">
            <span className="font-mono tabular-nums">
              Showing {((safePage - 1) * pageSize + 1).toLocaleString()}–
              {Math.min(safePage * pageSize, rows.length).toLocaleString()} of {rows.length.toLocaleString()} rows
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Prev
              </button>
              <span className="font-mono tabular-nums px-2">
                Page {safePage} / {totalPages}
              </span>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-slate-300 rounded-md bg-white text-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer disabled:cursor-not-allowed"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
