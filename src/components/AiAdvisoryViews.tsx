import React, { useState } from 'react';
import {
  AlertCircle,
  Award,
  Briefcase,
  Calculator,
  CheckCircle2,
  Compass,
  HelpCircle,
  RefreshCw,
  SlidersHorizontal,
  Target,
} from 'lucide-react';
import type {
  DatasetProfile,
  GeminiAnalysisResult,
  GeminiConnectionStatus,
} from '../types/analytics.ts';

interface AiAdvisoryViewsProps {
  section: 'objectives' | 'algorithms' | 'statistics' | 'insights';
  profile: DatasetProfile;
  analysis: GeminiAnalysisResult | null;
  geminiStatus: GeminiConnectionStatus;
  geminiError: string | null;
  selectedTarget: string;
  customNote: string;
  onSelectedTargetChange: (target: string) => void;
  onCustomNoteChange: (note: string) => void;
  onRegenerate: (targetOverride?: string, noteOverride?: string) => void;
  onTestConnection: () => void;
}

export const AiAdvisoryViews: React.FC<AiAdvisoryViewsProps> = ({
  section,
  profile,
  analysis,
  geminiStatus,
  geminiError,
  selectedTarget,
  customNote,
  onSelectedTargetChange,
  onCustomNoteChange,
  onRegenerate,
  onTestConnection,
}) => {
  const [activeObjIndex, setActiveObjIndex] = useState(0);

  if (geminiStatus === 'analyzing') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
        <RefreshCw className="w-7 h-7 text-violet-600 animate-spin mx-auto" />
        <h3 className="text-base font-semibold text-slate-900">
          Analyzing Dataset Profile with Gemini AI
        </h3>
        <p className="text-sm text-slate-500 max-w-lg mx-auto">
          Evaluating {profile.totalRows.toLocaleString()} rows, {profile.totalColumns} columns, statistical distributions, correlations, and quality risks to generate dataset-specific objectives and algorithm rankings.
        </p>
      </div>
    );
  }

  if (!analysis) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5 shrink-0" />
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              AI Recommendations Unavailable
            </h3>
            <p className="text-sm text-slate-600 mt-1">
              {geminiError ||
                'Gemini AI analysis has not completed for this dataset yet. Your locally calculated statistical profile, quality score, and exploratory charts remain available.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => onRegenerate()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-violet-700 hover:bg-violet-800 rounded-lg transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Run Gemini AI Analysis
          </button>
          <button
            type="button"
            onClick={onTestConnection}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
          >
            Test Gemini Connection
          </button>
        </div>
      </div>
    );
  }

  const objectives = analysis.analyticalObjectives || [];
  const safeObjIdx = Math.min(activeObjIndex, Math.max(0, objectives.length - 1));
  const activeObjective = objectives[safeObjIdx];

  if (section === 'objectives') {
    return (
      <div className="space-y-6">
        {/* Manual Target Override & Regeneration Bar */}
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-3">
            <SlidersHorizontal className="w-4 h-4 text-violet-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Target Variable &amp; Objective Configuration
            </h2>
          </div>
          <p className="text-xs text-slate-500 mb-4">
            Gemini automatically detects supervised and unsupervised objectives. You can optionally select a specific target variable or add business context and regenerate tailored recommendations.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Target Variable Override (Optional)
              </label>
              <select
                value={selectedTarget}
                onChange={(e) => onSelectedTargetChange(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-violet-600"
              >
                <option value="">Auto-detect (Recommended)</option>
                {profile.columns.map((col) => (
                  <option key={col.name} value={col.name}>
                    {col.name} ({col.detectedType})
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-5">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Business Context or Clarification (Optional)
              </label>
              <input
                type="text"
                value={customNote}
                onChange={(e) => onCustomNoteChange(e.target.value)}
                placeholder="e.g., Prioritize interpretable models for credit compliance"
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white text-slate-900 focus:outline-none focus:border-violet-600"
              />
            </div>
            <div className="md:col-span-3">
              <button
                type="button"
                onClick={() => onRegenerate(selectedTarget, customNote)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Regenerate Analysis
              </button>
            </div>
          </div>
        </div>

        {/* Data Sufficiency Warning if present */}
        {analysis.dataSufficiencyWarning && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3 text-amber-900 text-xs">
            <AlertCircle className="w-4 h-4 text-amber-600 mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold">Data Sufficiency Advisory</p>
              <p className="mt-0.5">{analysis.dataSufficiencyWarning}</p>
            </div>
          </div>
        )}

        {/* Objectives Cards */}
        <div className="space-y-4">
          {objectives.map((obj, idx) => (
            <div key={idx} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                <div>
                  <div className="text-xs text-violet-700 font-medium">
                    Objective {String(idx + 1).padStart(2, '0')} · {obj.learningParadigm} · {obj.problemType}
                  </div>
                  <h3 className="text-lg font-semibold text-slate-900 mt-1">{obj.objectiveName}</h3>
                </div>
                <div className="text-xs font-mono tabular-nums text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 shrink-0">
                  Suitability: {obj.datasetSuitability}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 text-sm">
                <div className="space-y-3">
                  <div>
                    <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                      Business Problem
                    </h4>
                    <p className="text-slate-800 mt-1">{obj.businessProblem}</p>
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                      Target Variable &amp; Selection Rationale
                    </h4>
                    <p className="text-slate-900 font-medium mt-1 font-mono text-xs">
                      {obj.suggestedTargetVariable
                        ? `Target: ${obj.suggestedTargetVariable}`
                        : 'No Target Variable (Unsupervised / Exploratory)'}
                    </p>
                    <p className="text-xs text-slate-600 mt-1">{obj.reasonForTargetSelection}</p>
                  </div>
                  <div>
                    <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                      Expected Business Outcome
                    </h4>
                    <p className="text-xs text-slate-700 mt-1">{obj.expectedBusinessOutcome}</p>
                  </div>
                </div>

                <div className="space-y-3 text-xs">
                  <div>
                    <h4 className="font-semibold text-slate-500 uppercase tracking-wide">
                      Relevant Input Variables ({obj.relevantInputVariables.length})
                    </h4>
                    <p className="font-mono text-slate-800 mt-1 leading-relaxed">
                      {obj.relevantInputVariables.length > 0
                        ? obj.relevantInputVariables.join(', ')
                        : 'None specified'}
                    </p>
                  </div>
                  {obj.variablesToExclude.length > 0 && (
                    <div>
                      <h4 className="font-semibold text-slate-500 uppercase tracking-wide">
                        Variables to Exclude
                      </h4>
                      <ul className="mt-1 space-y-1 text-slate-600">
                        {obj.variablesToExclude.map((ex, i) => (
                          <li key={i}>
                            <span className="font-mono font-semibold text-slate-800">{ex.variable}:</span>{' '}
                            {ex.reason}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <div>
                      <h4 className="font-semibold text-slate-500 uppercase tracking-wide">
                        Data Requirements
                      </h4>
                      <ul className="mt-1 space-y-1 text-slate-600">
                        {obj.dataRequirements.map((req, i) => (
                          <li key={i}>• {req}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4 className="font-semibold text-slate-500 uppercase tracking-wide">
                        Potential Limitations
                      </h4>
                      <ul className="mt-1 space-y-1 text-slate-600">
                        {obj.potentialLimitations.map((lim, i) => (
                          <li key={i}>• {lim}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>

              {(obj.uncertaintyNote || obj.clarificationPrompt) && (
                <div className="pt-3 border-t border-slate-200 flex items-start gap-2.5 text-xs text-slate-600">
                  <HelpCircle className="w-4 h-4 text-violet-600 mt-0.5 shrink-0" />
                  <div>
                    {obj.uncertaintyNote && <p>{obj.uncertaintyNote}</p>}
                    {obj.clarificationPrompt && (
                      <p className="text-violet-700 font-medium mt-0.5">
                        Optional Clarification: {obj.clarificationPrompt}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (section === 'algorithms') {
    return (
      <div className="space-y-6">
        {/* Objective Selector Tabs */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {objectives.map((obj, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveObjIndex(idx)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  safeObjIdx === idx
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {obj.objectiveName}
              </button>
            ))}
          </div>
          <span className="text-xs text-slate-500">
            Suitability scores are AI assessments, not trained model accuracy
          </span>
        </div>

        {activeObjective && (
          <>
            {/* Dedicated Best Recommended Algorithm Card */}
            <div className="bg-slate-900 text-white rounded-xl p-6 space-y-5">
              <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 text-xs text-violet-300 font-medium">
                    <Award className="w-4 h-4" />
                    <span>Best Recommended Algorithm · {activeObjective.learningParadigm}</span>
                  </div>
                  <h2 className="text-2xl font-bold text-white mt-1">
                    {activeObjective.bestAlgorithm.algorithmName}
                  </h2>
                  <p className="text-xs text-slate-300 mt-1">
                    Objective: {activeObjective.bestAlgorithm.analyticalObjective} · Target:{' '}
                    <span className="font-mono text-white">
                      {activeObjective.bestAlgorithm.targetVariable || 'Unsupervised (No Target)'}
                    </span>
                  </p>
                </div>

                <div className="bg-slate-800 border border-slate-700 rounded-lg px-4 py-3 shrink-0">
                  <p className="text-[11px] text-slate-300">AI-Estimated Suitability Score</p>
                  <p className="text-2xl font-bold font-mono tabular-nums text-violet-300">
                    {activeObjective.bestAlgorithm.estimatedSuitabilityScore} / 100
                  </p>
                  <p className="text-[10px] text-slate-400">Not trained accuracy</p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs pt-2 border-t border-slate-800">
                <div className="space-y-3">
                  <div>
                    <h4 className="font-semibold text-violet-300 uppercase tracking-wide">
                      Selection Justification
                    </h4>
                    <p className="text-slate-200 mt-1 leading-relaxed">
                      {activeObjective.bestAlgorithm.selectionJustification}
                    </p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-violet-300 uppercase tracking-wide">
                      Why Preferred Over Alternatives
                    </h4>
                    <p className="text-slate-200 mt-1 leading-relaxed">
                      {activeObjective.bestAlgorithm.whyPreferredOverAlternatives}
                    </p>
                  </div>
                  <div>
                    <h4 className="font-semibold text-violet-300 uppercase tracking-wide">
                      Validation Strategy &amp; Evaluation Metrics
                    </h4>
                    <p className="text-slate-200 mt-1">{activeObjective.bestAlgorithm.validationStrategy}</p>
                    <p className="font-mono text-violet-200 mt-1">
                      Metrics: {activeObjective.bestAlgorithm.recommendedEvaluationMetrics.join(' · ')}
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <h4 className="font-semibold text-violet-300 uppercase tracking-wide">
                      Supporting Dataset Characteristics
                    </h4>
                    <ul className="mt-1 space-y-1 text-slate-200">
                      {activeObjective.bestAlgorithm.supportingDatasetCharacteristics.map((c, i) => (
                        <li key={i}>• {c}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h4 className="font-semibold text-violet-300 uppercase tracking-wide">
                      Recommended Input Variables
                    </h4>
                    <p className="font-mono text-slate-200 mt-1">
                      {activeObjective.bestAlgorithm.recommendedInputVariables.join(', ') || 'All relevant features'}
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <h4 className="font-semibold text-violet-300 uppercase tracking-wide">
                        Required Preprocessing
                      </h4>
                      <ul className="mt-1 space-y-1 text-slate-300">
                        {activeObjective.bestAlgorithm.requiredPreprocessing.map((p, i) => (
                          <li key={i}>• {p}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4 className="font-semibold text-violet-300 uppercase tracking-wide">
                        Limitations &amp; Caveats
                      </h4>
                      <ul className="mt-1 space-y-1 text-slate-300">
                        {activeObjective.bestAlgorithm.potentialLimitations.map((l, i) => (
                          <li key={i}>• {l}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </div>

              {activeObjective.bestAlgorithm.expectedBusinessApplications.length > 0 && (
                <div className="pt-3 border-t border-slate-800 text-xs">
                  <span className="font-semibold text-violet-300">Business Applications: </span>
                  <span className="text-slate-200">
                    {activeObjective.bestAlgorithm.expectedBusinessApplications.join(' · ')}
                  </span>
                </div>
              )}
            </div>

            {/* Ranked Algorithm Comparison Table */}
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Ranked Algorithm Comparison — {activeObjective.objectiveName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Dynamically generated &amp; ranked by Gemini AI based on dataset size, types, distributions, and quality.
                  </p>
                </div>
                <span className="text-xs font-mono text-slate-500">
                  Top {activeObjective.rankedAlgorithms.length} candidates
                </span>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-700">
                      <th className="py-2.5 px-3 font-semibold">Rank</th>
                      <th className="py-2.5 px-3 font-semibold">Algorithm</th>
                      <th className="py-2.5 px-3 font-semibold text-right">AI Suitability</th>
                      <th className="py-2.5 px-3 font-semibold">Dataset Evidence &amp; Rationale</th>
                      <th className="py-2.5 px-3 font-semibold">Pros / Limitations</th>
                      <th className="py-2.5 px-3 font-semibold">Interp. / Compute</th>
                      <th className="py-2.5 px-3 font-semibold">Preprocessing &amp; Metrics</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {activeObjective.rankedAlgorithms.map((alg) => (
                      <tr key={alg.rank} className="align-top hover:bg-slate-50">
                        <td className="py-3 px-3 font-mono tabular-nums font-bold text-slate-900">
                          #{alg.rank}
                        </td>
                        <td className="py-3 px-3 min-w-[160px]">
                          <div className="font-semibold text-slate-900">{alg.algorithmName}</div>
                          <div className="text-[11px] text-violet-700 mt-0.5">{alg.category}</div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          <span className="font-bold text-slate-900">{alg.suitabilityScore}</span>
                          <span className="text-slate-400">/100</span>
                        </td>
                        <td className="py-3 px-3 min-w-[230px] text-slate-700 space-y-1">
                          <p className="font-medium text-slate-900">{alg.reasonForRecommendation}</p>
                          <p className="text-slate-500">Evidence: {alg.datasetSupportingEvidence}</p>
                        </td>
                        <td className="py-3 px-3 min-w-[200px] space-y-1">
                          <p className="text-emerald-800">+ {alg.advantages.slice(0, 2).join('; ')}</p>
                          <p className="text-rose-700">- {alg.limitations.slice(0, 2).join('; ')}</p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap text-slate-700">
                          <div>Interp: {alg.interpretability}</div>
                          <div className="text-slate-500">Compute: {alg.computationalRequirements}</div>
                        </td>
                        <td className="py-3 px-3 min-w-[180px] text-slate-600 space-y-1">
                          <div>Prep: {alg.requiredPreprocessing.join(', ')}</div>
                          <div className="font-mono text-[11px] text-violet-700">
                            Metrics: {alg.recommendedEvaluationMetrics.join(', ')}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>
    );
  }

  if (section === 'statistics') {
    return (
      <div className="space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center gap-2 mb-1">
            <Calculator className="w-4 h-4 text-violet-600" />
            <h2 className="text-base font-semibold text-slate-900">
              Recommended Statistical &amp; Analytical Techniques
            </h2>
          </div>
          <p className="text-xs text-slate-500">
            Dynamically selected by Gemini AI based on your data types and distributions. Recommended hypothesis tests are clearly distinguished from descriptive metrics already computed locally.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {analysis.statisticalTechniques.map((tech, idx) => (
            <div key={idx} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">{tech.techniqueName}</h3>
                  <p className="text-xs text-violet-700 font-medium mt-0.5">{tech.executionStatus}</p>
                </div>
              </div>
              <p className="text-sm text-slate-700">{tech.purpose}</p>
              <div className="text-xs space-y-2 pt-2 border-t border-slate-200">
                <div>
                  <span className="font-semibold text-slate-700">Relevant Columns: </span>
                  <span className="font-mono text-slate-800">{tech.relevantColumns.join(', ')}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-700">Why Appropriate: </span>
                  <span className="text-slate-600">{tech.whyAppropriate}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-700">Required Assumptions: </span>
                  <span className="text-slate-600">{tech.requiredAssumptions.join(' · ')}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-700">How to Apply: </span>
                  <span className="text-slate-600">{tech.howToApply}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-700">Expected Insights: </span>
                  <span className="text-slate-600">{tech.expectedInsights}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-700">Business Applications: </span>
                  <span className="text-slate-600">{tech.businessApplications.join(' · ')}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-700">Limitations: </span>
                  <span className="text-slate-500">{tech.limitations.join(' · ')}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Business Intelligence & Actionable Insights
  const bi = analysis.businessInsights;
  const insightBlocks = [
    { title: 'Key Observations', items: bi.keyObservations },
    { title: 'Potential Business Problems', items: bi.potentialBusinessProblems },
    { title: 'Business Opportunities', items: bi.businessOpportunities },
    { title: 'Decision-Making Recommendations', items: bi.decisionMakingRecommendations },
    { title: 'Relevant KPIs to Track', items: bi.relevantKPIs },
    { title: 'Risk Identification', items: bi.riskIdentification },
    { title: 'Cost Reduction Opportunities', items: bi.costReductionOpportunities },
    { title: 'Revenue Improvement Opportunities', items: bi.revenueImprovementOpportunities },
    { title: 'Operational Efficiency', items: bi.operationalEfficiency },
    { title: 'Expected Outcomes', items: bi.expectedOutcomes },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 text-white rounded-xl p-6">
        <div className="flex items-center gap-2 text-xs text-violet-300 font-medium">
          <Briefcase className="w-4 h-4" />
          <span>Inferred Industry Domain: {analysis.likelyBusinessDomain}</span>
        </div>
        <h2 className="text-lg font-semibold mt-1">
          Business Intelligence &amp; Actionable Insights
        </h2>
        <p className="text-xs text-slate-300 mt-1 leading-relaxed">
          {analysis.domainConfidenceRationale}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {insightBlocks.map((block) => (
          <div key={block.title} className="bg-white border border-slate-200 rounded-xl p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3 flex items-center gap-2">
              <Target className="w-4 h-4 text-violet-600 shrink-0" />
              {block.title}
            </h3>
            {block.items.length === 0 ? (
              <p className="text-xs text-slate-400">Insufficient dataset evidence for this category.</p>
            ) : (
              <ul className="space-y-2 text-xs text-slate-700 leading-relaxed">
                {block.items.map((item, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 text-violet-600 mt-0.5 shrink-0" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
        <div>
          <h4 className="font-semibold text-slate-900 mb-2 flex items-center gap-1.5">
            <Compass className="w-4 h-4 text-violet-600" />
            Actionable Next Steps
          </h4>
          <ul className="space-y-1.5 text-slate-700">
            {analysis.actionableRecommendations.map((a, i) => (
              <li key={i}>• {a}</li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="font-semibold text-slate-900 mb-2">Analytical Assumptions</h4>
          <ul className="space-y-1.5 text-slate-600">
            {analysis.assumptions.map((a, i) => (
              <li key={i}>• {a}</li>
            ))}
          </ul>
        </div>
        <div>
          <h4 className="font-semibold text-slate-900 mb-2">Limitations &amp; Uncertainties</h4>
          <ul className="space-y-1.5 text-slate-600">
            {analysis.limitations.map((l, i) => (
              <li key={i}>• {l}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
