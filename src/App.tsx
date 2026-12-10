import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  BarChart2,
  Briefcase,
  Calculator,
  CheckCircle2,
  Cpu,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Layers,
  Menu,
  RefreshCw,
  ShieldCheck,
  Target,
  UploadCloud,
  X,
} from 'lucide-react';
import type * as XLSX from 'xlsx';
import { AiAdvisoryViews } from './components/AiAdvisoryViews.tsx';
import { DatasetUploadPanel } from './components/DatasetUploadPanel.tsx';
import { DeepAnalysisView } from './components/DeepAnalysisView.tsx';
import { OverviewAndQualityView } from './components/OverviewAndQualityView.tsx';
import type {
  DatasetProfile,
  GeminiAnalysisResult,
  GeminiConnectionStatus,
  GeminiHealthResponse,
  ParsedRow,
} from './types/analytics.ts';
import {
  extractExcelSheet,
  parseCsvString,
  parseDatasetFile,
  type ParsedWorkbookResult,
} from './utils/datasetParser.ts';
import { profileDataset } from './utils/datasetProfiler.ts';
import { exportExcelReport, exportJsonReport, exportPdfReport } from './utils/reportExporter.ts';
import type { SampleDatasetPreset } from './utils/sampleDatasets.ts';

type NavSection =
  | 'upload'
  | 'overview'
  | 'quality'
  | 'eda'
  | 'objectives'
  | 'algorithms'
  | 'statistics'
  | 'insights';

const NAV_ITEMS: {
  id: NavSection;
  label: string;
  requiresDataset: boolean;
  icon: typeof UploadCloud;
}[] = [
  { id: 'upload', label: 'Dataset Upload', requiresDataset: false, icon: UploadCloud },
  { id: 'overview', label: 'Dataset Overview', requiresDataset: true, icon: Layers },
  { id: 'quality', label: 'Data Quality Report', requiresDataset: true, icon: ShieldCheck },
  { id: 'eda', label: 'Deep Data Analysis', requiresDataset: true, icon: BarChart2 },
  { id: 'objectives', label: 'Analytical Objectives', requiresDataset: true, icon: Target },
  { id: 'algorithms', label: 'AI Algorithm Advisor', requiresDataset: true, icon: Cpu },
  { id: 'statistics', label: 'Statistical Techniques', requiresDataset: true, icon: Calculator },
  { id: 'insights', label: 'Business Insights', requiresDataset: true, icon: Briefcase },
];

const STATUS_LABEL: Record<GeminiConnectionStatus, string> = {
  not_configured: 'Not configured',
  connecting: 'Connecting',
  connected: 'Connected',
  analyzing: 'Analysing dataset',
  completed: 'Analysis completed',
  error: 'API error',
};

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('upload');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Dataset & Parsing state
  const [parsedWorkbook, setParsedWorkbook] = useState<ParsedWorkbookResult | null>(null);
  const [profile, setProfile] = useState<DatasetProfile | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [parseProgress, setParseProgress] = useState(0);
  const [parseStage, setParseStage] = useState('');
  const [parseError, setParseError] = useState<string | null>(null);

  // Gemini API state
  const [geminiStatus, setGeminiStatus] = useState<GeminiConnectionStatus>('connecting');
  const [geminiMessage, setGeminiMessage] = useState('Checking Gemini API availability...');
  const [geminiError, setGeminiError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<GeminiAnalysisResult | null>(null);

  // User customization for objective regeneration
  const [selectedTarget, setSelectedTarget] = useState('');
  const [customNote, setCustomNote] = useState('');
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const testGeminiConnection = useCallback(async () => {
    setGeminiStatus('connecting');
    setGeminiError(null);
    setGeminiMessage('Testing live Gemini API connection...');
    try {
      const res = await fetch('/api/gemini/test', { method: 'POST' });
      const data = (await res.json()) as GeminiHealthResponse;
      if (!data.configured) {
        setGeminiStatus('not_configured');
        setGeminiMessage(data.message);
        setGeminiError(data.message);
        return false;
      }
      if (data.ok) {
        setGeminiStatus('connected');
        setGeminiMessage(data.message);
        setGeminiError(null);
        return true;
      }
      setGeminiStatus('error');
      setGeminiMessage(data.message);
      setGeminiError(data.message);
      return false;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Network error reaching backend.';
      setGeminiStatus('error');
      setGeminiMessage(msg);
      setGeminiError(msg);
      return false;
    }
  }, []);

  useEffect(() => {
    void testGeminiConnection();
  }, [testGeminiConnection]);

  const runGeminiAnalysis = useCallback(
    async (
      datasetProfile: DatasetProfile,
      targetOverride?: string,
      noteOverride?: string
    ) => {
      setGeminiStatus('analyzing');
      setGeminiError(null);
      setGeminiMessage('Analysing dataset profile with Gemini AI...');

      try {
        const res = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            profile: datasetProfile,
            selectedTargetVariable: targetOverride || null,
            customObjectiveNote: noteOverride || null,
          }),
        });

        const payload = (await res.json()) as {
          analysis?: GeminiAnalysisResult;
          error?: string;
          code?: string;
        };

        if (!res.ok || !payload.analysis) {
          const errMsg = payload.error || `API request failed with status ${res.status}.`;
          if (payload.code === 'NOT_CONFIGURED') {
            setGeminiStatus('not_configured');
          } else {
            setGeminiStatus('error');
          }
          setGeminiError(errMsg);
          setGeminiMessage(errMsg);
          return;
        }

        setAnalysis(payload.analysis);
        setGeminiStatus('completed');
        setGeminiError(null);
        setGeminiMessage(
          `Analysis completed (${payload.analysis.analyticalObjectives.length} objectives identified)`
        );
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to reach the analysis server. Local statistics remain available.';
        setGeminiStatus('error');
        setGeminiError(msg);
        setGeminiMessage(msg);
      }
    },
    []
  );

  const finalizeParsedDataset = useCallback(
    (parsed: ParsedWorkbookResult) => {
      setParseProgress(90);
      setParseStage('Computing statistical profile and quality score...');

      const computedProfile = profileDataset({
        fileName: parsed.fileName,
        fileSizeBytes: parsed.fileSizeBytes,
        sheetName: parsed.fileType === 'excel' ? parsed.activeSheet : undefined,
        availableSheets: parsed.fileType === 'excel' ? parsed.sheetNames : undefined,
        columnNames: parsed.columns,
        rows: parsed.rows,
      });

      setParsedWorkbook(parsed);
      setProfile(computedProfile);
      setAnalysis(null);
      setSelectedTarget('');
      setCustomNote('');
      setParseProgress(100);
      setParseStage('Profiling complete');
      setIsParsing(false);
      setActiveSection('overview');

      void runGeminiAnalysis(computedProfile, '', '');
    },
    [runGeminiAnalysis]
  );

  const handleFileSelected = async (file: File) => {
    setIsParsing(true);
    setParseError(null);
    setParseProgress(5);
    setParseStage('Validating file...');

    try {
      const parsed = await parseDatasetFile(file, (pct, stage) => {
        setParseProgress(pct);
        setParseStage(stage);
      });
      finalizeParsedDataset(parsed);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process the uploaded file.';
      setParseError(msg);
      setIsParsing(false);
      setParseProgress(0);
      setParseStage('');
    }
  };

  const handleSheetChange = (sheetName: string) => {
    if (!parsedWorkbook?.workbook) return;
    setIsParsing(true);
    setParseError(null);
    setParseProgress(50);
    setParseStage(`Loading sheet "${sheetName}"...`);
    try {
      const updated = extractExcelSheet(
        parsedWorkbook.workbook as XLSX.WorkBook,
        sheetName,
        parsedWorkbook.fileName,
        parsedWorkbook.fileSizeBytes
      );
      finalizeParsedDataset(updated);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to extract worksheet.';
      setParseError(msg);
      setIsParsing(false);
    }
  };

  const handleSampleSelect = (preset: SampleDatasetPreset) => {
    setIsParsing(true);
    setParseError(null);
    setParseProgress(35);
    setParseStage(`Loading "${preset.label}" dataset...`);
    try {
      const csv = preset.csvGenerator();
      const parsed = parseCsvString(csv, preset.fileName);
      finalizeParsedDataset(parsed);
    } catch (err) {
      setParseError(err instanceof Error ? err.message : 'Failed to load sample dataset.');
      setIsParsing(false);
    }
  };

  const handleClearDataset = () => {
    setParsedWorkbook(null);
    setProfile(null);
    setAnalysis(null);
    setParseError(null);
    setSelectedTarget('');
    setCustomNote('');
    setActiveSection('upload');
    if (geminiStatus === 'completed' || geminiStatus === 'analyzing') {
      setGeminiStatus('connected');
      setGeminiMessage('Connected and ready for next dataset.');
    }
  };

  const activeNavMeta = NAV_ITEMS.find((n) => n.id === activeSection) || NAV_ITEMS[0];
  const rows: ParsedRow[] = parsedWorkbook?.rows || [];

  const statusTone =
    geminiStatus === 'connected' || geminiStatus === 'completed'
      ? 'text-emerald-300'
      : geminiStatus === 'connecting' || geminiStatus === 'analyzing'
      ? 'text-violet-300'
      : 'text-amber-300';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex">
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-slate-950/60 z-30 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar Navigation (Dark Blue + Purple Accent) */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-950 text-slate-100 flex flex-col border-r border-slate-800 transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800 shrink-0">
          <span className="font-display font-bold text-sm tracking-tight text-white truncate">
            Data Analytics Advisor
          </span>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden text-slate-400 hover:text-white p-1"
            aria-label="Close menu"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const disabled = item.requiresDataset && !profile;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={disabled}
                onClick={() => {
                  setActiveSection(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-violet-700 text-white'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Genuine Gemini Connection Telemetry Box */}
        <div className="p-4 border-t border-slate-800 space-y-3 bg-slate-900/60">
          <div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
              <span>Gemini API Status</span>
              <Activity className={`w-3.5 h-3.5 ${statusTone}`} />
            </div>
            <p className={`text-xs font-semibold ${statusTone}`}>
              {STATUS_LABEL[geminiStatus]}
            </p>
            <p className="text-[11px] text-slate-400 mt-1 leading-snug line-clamp-2" title={geminiMessage}>
              {geminiMessage}
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              onClick={() => void testGeminiConnection()}
              disabled={geminiStatus === 'connecting' || geminiStatus === 'analyzing'}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${geminiStatus === 'connecting' ? 'animate-spin' : ''}`}
              />
              Test Gemini Connection
            </button>
            {profile && (
              <button
                type="button"
                onClick={() => void runGeminiAnalysis(profile, selectedTarget, customNote)}
                disabled={geminiStatus === 'analyzing'}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-600 rounded-lg transition-colors disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${geminiStatus === 'analyzing' ? 'animate-spin' : ''}`}
                />
                Regenerate Analysis
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1-2 primary actions on right */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-1 text-slate-600 hover:text-slate-900"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-xs sm:text-sm min-w-0 truncate">
              <span className="font-semibold text-slate-900 hidden sm:inline whitespace-nowrap">
                AI-Powered Data Analytics Advisor
              </span>
              {profile && (
                <>
                  <span className="text-slate-300 hidden sm:inline">/</span>
                  <span className="text-slate-500 truncate max-w-[160px] md:max-w-[240px]">
                    {profile.fileName}
                  </span>
                </>
              )}
              <span className="text-slate-300">/</span>
              <span className="font-medium text-violet-700 whitespace-nowrap truncate">
                {activeNavMeta.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0 relative">
            {profile && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setExportMenuOpen((v) => !v)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export Report
                </button>
                {exportMenuOpen && (
                  <div
                    onMouseLeave={() => setExportMenuOpen(false)}
                    className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-lg py-1.5 z-30"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        exportPdfReport(profile, analysis);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <FileText className="w-4 h-4 text-violet-700" />
                      <span>Complete PDF Report (.pdf)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        exportExcelReport(profile, analysis);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                      <span>Excel Summary (.xlsx)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setExportMenuOpen(false);
                        exportJsonReport(profile, analysis);
                      }}
                      className="w-full px-3.5 py-2 text-left text-xs text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                    >
                      <FileJson className="w-4 h-4 text-slate-700" />
                      <span>Structured JSON (.json)</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </header>

        {/* Live API Error / Progress Banner */}
        {profile && (geminiStatus === 'error' || geminiStatus === 'not_configured') && geminiError && (
          <div className="mx-4 sm:mx-6 mt-4 p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-amber-900">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
              <div>
                <span className="font-semibold">Gemini AI Advisory Unavailable: </span>
                <span>{geminiError} Local profiling, quality checks, and EDA charts remain active.</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void runGeminiAnalysis(profile, selectedTarget, customNote)}
              className="px-3 py-1.5 bg-amber-900 text-white rounded-lg font-medium hover:bg-amber-800 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Retry AI Analysis
            </button>
          </div>
        )}

        {profile && geminiStatus === 'analyzing' && (
          <div className="mx-4 sm:mx-6 mt-4 p-3.5 rounded-xl bg-violet-50 border border-violet-200 flex items-center gap-3 text-xs text-violet-900">
            <RefreshCw className="w-4 h-4 text-violet-700 animate-spin shrink-0" />
            <span>
              Generating dynamic objectives, algorithm rankings, statistical tests, and business insights via Gemini API...
            </span>
          </div>
        )}

        {profile && geminiStatus === 'completed' && activeSection === 'overview' && (
          <div className="mx-4 sm:mx-6 mt-4 p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3 text-xs text-emerald-900">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                Gemini AI analysis completed — explore Analytical Objectives, AI Algorithm Advisor, Statistical Techniques, and Business Insights in the sidebar.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveSection('algorithms')}
              className="font-semibold text-emerald-800 underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View Top Algorithm
            </button>
          </div>
        )}

        {/* Viewport Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {activeSection === 'upload' && (
            <DatasetUploadPanel
              profile={profile}
              rows={rows}
              isParsing={isParsing}
              parseProgress={parseProgress}
              parseStage={parseStage}
              parseError={parseError}
              onFileSelected={handleFileSelected}
              onSheetChange={handleSheetChange}
              onSampleSelect={handleSampleSelect}
              onClearDataset={handleClearDataset}
            />
          )}

          {profile && (activeSection === 'overview' || activeSection === 'quality') && (
            <OverviewAndQualityView profile={profile} analysis={analysis} mode={activeSection} />
          )}

          {profile && activeSection === 'eda' && (
            <DeepAnalysisView profile={profile} rows={rows} analysis={analysis} />
          )}

          {profile &&
            (activeSection === 'objectives' ||
              activeSection === 'algorithms' ||
              activeSection === 'statistics' ||
              activeSection === 'insights') && (
              <AiAdvisoryViews
                section={activeSection}
                profile={profile}
                analysis={analysis}
                geminiStatus={geminiStatus}
                geminiError={geminiError}
                selectedTarget={selectedTarget}
                customNote={customNote}
                onSelectedTargetChange={setSelectedTarget}
                onCustomNoteChange={setCustomNote}
                onRegenerate={(t, n) =>
                  void runGeminiAnalysis(
                    profile,
                    t !== undefined ? t : selectedTarget,
                    n !== undefined ? n : customNote
                  )
                }
                onTestConnection={() => void testGeminiConnection()}
              />
            )}
        </main>
      </div>
    </div>
  );
}
