export type ColumnType =
  | 'numerical'
  | 'categorical'
  | 'datetime'
  | 'boolean'
  | 'text'
  | 'identifier';

export interface HistogramBin {
  label: string;
  min: number;
  max: number;
  count: number;
}

export interface NumericalStats {
  count: number;
  missing: number;
  missingPct: number;
  unique: number;
  mean: number;
  median: number;
  mode: number | null;
  modeMeaningful: boolean;
  min: number;
  max: number;
  stdDev: number;
  variance: number;
  q1: number;
  q3: number;
  iqr: number;
  skewness: number;
  kurtosis: number;
  outlierCount: number;
  outlierPct: number;
  outlierBounds: [number, number];
  histogramBins: HistogramBin[];
  sampleValues: number[];
}

export interface CategoryFrequency {
  value: string;
  count: number;
  percentage: number;
}

export interface CategoricalStats {
  count: number;
  missing: number;
  missingPct: number;
  unique: number;
  topCategories: CategoryFrequency[];
  highCardinalityWarning: boolean;
  isConstantOrNearConstant: boolean;
  entropy: number;
}

export interface DatetimeStats {
  count: number;
  missing: number;
  missingPct: number;
  unique: number;
  minDate: string;
  maxDate: string;
  spanDays: number;
  granularity: string;
  timeSeriesCounts: { period: string; count: number }[];
}

export interface BooleanStats {
  count: number;
  missing: number;
  missingPct: number;
  trueCount: number;
  falseCount: number;
  truePct: number;
  falsePct: number;
}

export interface ColumnProfile {
  name: string;
  index: number;
  detectedType: ColumnType;
  detectionReason: string;
  totalCount: number;
  nonNullCount: number;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  cardinalityRatio: number;
  isPotentialIdentifier: boolean;
  isConstant: boolean;
  isNearConstant: boolean;
  hasInconsistentFormatting: boolean;
  formattingNotes: string | null;
  sampleValues: string[];
  numerical?: NumericalStats;
  categorical?: CategoricalStats;
  datetime?: DatetimeStats;
  booleanStats?: BooleanStats;
}

export interface CorrelationPair {
  colA: string;
  colB: string;
  pearson: number;
  spearman: number;
  strength: 'Very Strong' | 'Strong' | 'Moderate' | 'Weak' | 'Negligible';
}

export interface PotentialTarget {
  column: string;
  suggestedProblemType: 'Binary Classification' | 'Multiclass Classification' | 'Regression' | 'Time-Series';
  reason: string;
  classImbalanceRatio?: number;
  minorityClass?: string;
  minorityPct?: number;
}

export interface MulticollinearityWarning {
  colA: string;
  colB: string;
  correlation: number;
  severity: 'High' | 'Moderate';
}

export interface LeakageWarning {
  column: string;
  reason: string;
}

export interface TimeSeriesTrend {
  dateColumn: string;
  metricColumn: string;
  points: { period: string; value: number; count: number }[];
  trendDirection: 'Upward' | 'Downward' | 'Stable' | 'Volatile';
  slopeEstimate: number;
}

export interface CategoricalRelationship {
  colA: string;
  colB: string;
  chiSquare: number;
  cramersV: number;
  note: string;
}

export type QualityIssueCategory =
  | 'missing_values'
  | 'duplicates'
  | 'invalid_types'
  | 'formatting'
  | 'outliers'
  | 'class_imbalance'
  | 'high_cardinality'
  | 'constant_columns'
  | 'irrelevant_columns'
  | 'data_leakage'
  | 'sample_size';

export interface QualityIssue {
  id: string;
  category: QualityIssueCategory;
  severity: 'critical' | 'warning' | 'info';
  column?: string;
  title: string;
  description: string;
  metricValue: string;
}

export interface PreprocessingStep {
  column: string;
  problemDetected: string;
  recommendedTechnique: string;
  whySuitable: string;
  expectedImpact: string;
  risksOrLimitations: string;
  priority: 'high' | 'medium' | 'low';
}

export interface QualityScoreFactor {
  factor: string;
  deduction: number;
  maxDeduction: number;
  reason: string;
}

export interface DataQualityReport {
  overallScore: number;
  grade: 'Excellent' | 'Good' | 'Fair' | 'Needs Attention' | 'Critical';
  scoreMethodology: string;
  factors: QualityScoreFactor[];
  issues: QualityIssue[];
  localPreprocessing: PreprocessingStep[];
}

export interface DatasetProfile {
  fileName: string;
  sheetName?: string;
  availableSheets?: string[];
  fileSizeBytes: number;
  totalRows: number;
  totalColumns: number;
  duplicateRowCount: number;
  duplicateRowPct: number;
  totalMissingCells: number;
  overallCompletenessPct: number;
  columns: ColumnProfile[];
  typeCounts: Record<ColumnType, number>;
  correlations: CorrelationPair[];
  numericColumns: string[];
  categoricalColumns: string[];
  datetimeColumns: string[];
  booleanColumns: string[];
  textColumns: string[];
  identifierColumns: string[];
  potentialTargetColumns: PotentialTarget[];
  multicollinearityWarnings: MulticollinearityWarning[];
  leakageWarnings: LeakageWarning[];
  timeSeriesTrends: TimeSeriesTrend[];
  categoricalRelationships: CategoricalRelationship[];
  dataQualityReport: DataQualityReport;
  sampleRows: Record<string, string | number | boolean | null>[];
  rawRowsCount: number;
}

export type ParsedRow = Record<string, unknown>;

export interface AlgorithmRecommendation {
  rank: number;
  algorithmName: string;
  category: string;
  suitabilityScore: number;
  reasonForRecommendation: string;
  datasetSupportingEvidence: string;
  advantages: string[];
  limitations: string[];
  interpretability: 'High' | 'Medium' | 'Low';
  computationalRequirements: 'Low' | 'Medium' | 'High';
  requiredPreprocessing: string[];
  recommendedEvaluationMetrics: string[];
}

export interface BestAlgorithmSelection {
  algorithmName: string;
  analyticalObjective: string;
  estimatedSuitabilityScore: number;
  targetVariable: string | null;
  recommendedInputVariables: string[];
  selectionJustification: string;
  supportingDatasetCharacteristics: string[];
  whyPreferredOverAlternatives: string;
  requiredPreprocessing: string[];
  validationStrategy: string;
  recommendedEvaluationMetrics: string[];
  expectedBusinessApplications: string[];
  potentialLimitations: string[];
}

export interface ExcludedVariable {
  variable: string;
  reason: string;
}

export interface AnalyticalObjective {
  objectiveName: string;
  businessProblem: string;
  problemType: string;
  learningParadigm: 'Supervised' | 'Unsupervised' | 'Time-Series' | 'Exploratory';
  suggestedTargetVariable: string | null;
  relevantInputVariables: string[];
  variablesToExclude: ExcludedVariable[];
  reasonForTargetSelection: string;
  datasetSuitability: 'High' | 'Moderate' | 'Low';
  dataRequirements: string[];
  expectedBusinessOutcome: string;
  potentialLimitations: string[];
  uncertaintyNote?: string | null;
  clarificationPrompt?: string | null;
  rankedAlgorithms: AlgorithmRecommendation[];
  bestAlgorithm: BestAlgorithmSelection;
}

export interface StatisticalTechnique {
  techniqueName: string;
  purpose: string;
  relevantColumns: string[];
  whyAppropriate: string;
  requiredAssumptions: string[];
  howToApply: string;
  expectedInsights: string;
  businessApplications: string[];
  limitations: string[];
  executionStatus: 'Recommended (Not Yet Executed)' | 'Metric Computed Locally';
}

export interface GeminiPreprocessingRec {
  column: string;
  problemDetected: string;
  technique: string;
  whySuitable: string;
  expectedImpact: string;
  risksOrLimitations: string;
}

export interface BusinessInsights {
  potentialBusinessProblems: string[];
  keyObservations: string[];
  businessOpportunities: string[];
  riskIdentification: string[];
  decisionMakingRecommendations: string[];
  relevantKPIs: string[];
  expectedOutcomes: string[];
  costReductionOpportunities: string[];
  revenueImprovementOpportunities: string[];
  operationalEfficiency: string[];
}

export interface GeminiAnalysisResult {
  datasetSummary: string;
  likelyBusinessDomain: string;
  domainConfidenceRationale: string;
  deepAnalysisFindings: string[];
  dataQualityFindings: string[];
  preprocessingRecommendations: GeminiPreprocessingRec[];
  analyticalObjectives: AnalyticalObjective[];
  statisticalTechniques: StatisticalTechnique[];
  businessInsights: BusinessInsights;
  assumptions: string[];
  limitations: string[];
  actionableRecommendations: string[];
  dataSufficiencyWarning?: string | null;
  generatedAt: string;
  modelUsed: string;
}

export type GeminiConnectionStatus =
  | 'not_configured'
  | 'connecting'
  | 'connected'
  | 'analyzing'
  | 'completed'
  | 'error';

export interface GeminiHealthResponse {
  ok: boolean;
  configured: boolean;
  status: 'connected' | 'not_configured' | 'error';
  model: string;
  message: string;
  latencyMs?: number;
}
