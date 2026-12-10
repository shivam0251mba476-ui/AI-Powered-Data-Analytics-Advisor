import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { DatasetProfile, GeminiAnalysisResult } from '../types/analytics.ts';

function sanitizeFileBase(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '_');
}

export function exportJsonReport(profile: DatasetProfile, analysis: GeminiAnalysisResult | null) {
  const payload = {
    reportGeneratedAt: new Date().toISOString(),
    datasetOverview: {
      fileName: profile.fileName,
      sheetName: profile.sheetName || null,
      fileSizeBytes: profile.fileSizeBytes,
      totalRows: profile.totalRows,
      totalColumns: profile.totalColumns,
      duplicateRowCount: profile.duplicateRowCount,
      duplicateRowPct: profile.duplicateRowPct,
      overallCompletenessPct: profile.overallCompletenessPct,
      typeCounts: profile.typeCounts,
    },
    dataQualityReport: profile.dataQualityReport,
    columnProfiles: profile.columns,
    exploratoryAnalysis: {
      correlations: profile.correlations,
      multicollinearityWarnings: profile.multicollinearityWarnings,
      leakageWarnings: profile.leakageWarnings,
      potentialTargetColumns: profile.potentialTargetColumns,
      categoricalRelationships: profile.categoricalRelationships,
      timeSeriesTrends: profile.timeSeriesTrends,
    },
    aiAdvisoryAnalysis: analysis,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${sanitizeFileBase(profile.fileName)}_analytics_report.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportExcelReport(profile: DatasetProfile, analysis: GeminiAnalysisResult | null) {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Overview & Quality
  const overviewRows = [
    ['AI-Powered Data Analytics Advisor — Summary Workbook'],
    ['Report Date', new Date().toLocaleString()],
    ['Dataset Name', profile.fileName],
    ['Worksheet', profile.sheetName || 'N/A'],
    ['Total Rows', profile.totalRows],
    ['Total Columns', profile.totalColumns],
    ['Duplicate Rows', `${profile.duplicateRowCount} (${profile.duplicateRowPct.toFixed(2)}%)`],
    ['Overall Completeness', `${profile.overallCompletenessPct.toFixed(2)}%`],
    ['Data Quality Score', `${profile.dataQualityReport.overallScore} / 100 (${profile.dataQualityReport.grade})`],
    ['Likely Business Domain', analysis?.likelyBusinessDomain || 'AI Analysis Pending / Unavailable'],
    ['Dataset Summary', analysis?.datasetSummary || 'Local statistical profile only.'],
  ];
  const wsOverview = XLSX.utils.aoa_to_sheet(overviewRows);
  XLSX.utils.book_append_sheet(wb, wsOverview, 'Overview');

  // Sheet 2: Column Profiling
  const colRows = profile.columns.map((c) => ({
    Column: c.name,
    Detected_Type: c.detectedType,
    Non_Null: c.nonNullCount,
    Missing_Count: c.missingCount,
    Missing_Pct: Number(c.missingPct.toFixed(2)),
    Unique_Values: c.uniqueCount,
    Mean: c.numerical ? Number(c.numerical.mean.toFixed(4)) : '',
    Median: c.numerical ? Number(c.numerical.median.toFixed(4)) : '',
    Std_Dev: c.numerical ? Number(c.numerical.stdDev.toFixed(4)) : '',
    Min: c.numerical ? c.numerical.min : c.datetime ? c.datetime.minDate : '',
    Max: c.numerical ? c.numerical.max : c.datetime ? c.datetime.maxDate : '',
    Skewness: c.numerical ? Number(c.numerical.skewness.toFixed(3)) : '',
    Outliers: c.numerical ? c.numerical.outlierCount : 0,
    Notes: c.detectionReason,
  }));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(colRows), 'Column Profile');

  // Sheet 3: Correlations
  if (profile.correlations.length > 0) {
    const corrRows = profile.correlations.map((c) => ({
      Column_A: c.colA,
      Column_B: c.colB,
      Pearson_r: Number(c.pearson.toFixed(4)),
      Spearman_rho: Number(c.spearman.toFixed(4)),
      Strength: c.strength,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(corrRows), 'Correlations');
  }

  // Sheet 4: Quality & Preprocessing
  const prepSource =
    analysis && analysis.preprocessingRecommendations.length > 0
      ? analysis.preprocessingRecommendations.map((p) => ({
          Source: 'Gemini AI + Profile',
          Column: p.column,
          Problem: p.problemDetected,
          Technique: p.technique,
          Rationale: p.whySuitable,
          Expected_Impact: p.expectedImpact,
          Risks_Limitations: p.risksOrLimitations,
        }))
      : profile.dataQualityReport.localPreprocessing.map((p) => ({
          Source: 'Local Rule Audit',
          Column: p.column,
          Problem: p.problemDetected,
          Technique: p.recommendedTechnique,
          Rationale: p.whySuitable,
          Expected_Impact: p.expectedImpact,
          Risks_Limitations: p.risksOrLimitations,
        }));
  if (prepSource.length > 0) {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(prepSource), 'Preprocessing');
  }

  if (analysis) {
    // Sheet 5: Analytical Objectives & Best Algorithm
    const objRows = analysis.analyticalObjectives.map((o) => ({
      Objective: o.objectiveName,
      Paradigm: o.learningParadigm,
      Problem_Type: o.problemType,
      Target_Variable: o.suggestedTargetVariable || 'None (Unsupervised)',
      Suitability: o.datasetSuitability,
      Best_Algorithm: o.bestAlgorithm.algorithmName,
      AI_Suitability_Score: o.bestAlgorithm.estimatedSuitabilityScore,
      Validation_Strategy: o.bestAlgorithm.validationStrategy,
      Metrics: o.bestAlgorithm.recommendedEvaluationMetrics.join(', '),
      Expected_Outcome: o.expectedBusinessOutcome,
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(objRows), 'Objectives & Best ML');

    // Sheet 6: Ranked Algorithms
    const algRows: Record<string, string | number>[] = [];
    for (const obj of analysis.analyticalObjectives) {
      for (const alg of obj.rankedAlgorithms) {
        algRows.push({
          Objective: obj.objectiveName,
          Rank: alg.rank,
          Algorithm: alg.algorithmName,
          Category: alg.category,
          AI_Suitability_Score: alg.suitabilityScore,
          Interpretability: alg.interpretability,
          Compute_Cost: alg.computationalRequirements,
          Evidence: alg.datasetSupportingEvidence,
          Reason: alg.reasonForRecommendation,
          Metrics: alg.recommendedEvaluationMetrics.join(', '),
        });
      }
    }
    if (algRows.length > 0) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(algRows), 'Ranked Algorithms');
    }

    // Sheet 7: Statistical Techniques
    const statRows = analysis.statisticalTechniques.map((s) => ({
      Technique: s.techniqueName,
      Status: s.executionStatus,
      Relevant_Columns: s.relevantColumns.join(', '),
      Purpose: s.purpose,
      Assumptions: s.requiredAssumptions.join('; '),
      Expected_Insights: s.expectedInsights,
      Limitations: s.limitations.join('; '),
    }));
    if (statRows.length > 0) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(statRows), 'Statistical Techniques');
    }

    // Sheet 8: Business Insights
    const bi = analysis.businessInsights;
    const insightRows = [
      ...bi.keyObservations.map((t) => ({ Category: 'Key Observation', Insight: t })),
      ...bi.potentialBusinessProblems.map((t) => ({ Category: 'Business Problem', Insight: t })),
      ...bi.businessOpportunities.map((t) => ({ Category: 'Opportunity', Insight: t })),
      ...bi.riskIdentification.map((t) => ({ Category: 'Risk', Insight: t })),
      ...bi.decisionMakingRecommendations.map((t) => ({ Category: 'Decision Recommendation', Insight: t })),
      ...bi.relevantKPIs.map((t) => ({ Category: 'Relevant KPI', Insight: t })),
      ...bi.costReductionOpportunities.map((t) => ({ Category: 'Cost Reduction', Insight: t })),
      ...bi.revenueImprovementOpportunities.map((t) => ({ Category: 'Revenue Improvement', Insight: t })),
      ...bi.operationalEfficiency.map((t) => ({ Category: 'Operational Efficiency', Insight: t })),
    ];
    if (insightRows.length > 0) {
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(insightRows), 'Business Insights');
    }
  }

  XLSX.writeFile(wb, `${sanitizeFileBase(profile.fileName)}_analytics_summary.xlsx`);
}

export function exportPdfReport(profile: DatasetProfile, analysis: GeminiAnalysisResult | null) {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 40;
  let y = 40;

  const addHeaderBanner = () => {
    doc.setFillColor(15, 23, 42); // Dark Blue (#0F172A)
    doc.rect(0, 0, pageWidth, 88, 'F');
    doc.setFillColor(124, 58, 237); // Purple accent bar (#7C3AED)
    doc.rect(0, 84, pageWidth, 4, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(17);
    doc.text('AI-Powered Data Analytics Advisor', margin, 36);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(203, 213, 225);
    doc.text(
      `Dataset: ${profile.fileName}${profile.sheetName ? ` (${profile.sheetName})` : ''}  |  Analysis Date: ${new Date().toLocaleDateString()}`,
      margin,
      58
    );
    if (analysis) {
      doc.text(`Domain: ${analysis.likelyBusinessDomain}  |  Model: ${analysis.modelUsed}`, margin, 74);
    }
    y = 108;
  };

  const ensureSpace = (needed: number) => {
    const pageHeight = doc.internal.pageSize.getHeight();
    if (y + needed > pageHeight - 45) {
      doc.addPage();
      y = 45;
    }
  };

  const addSectionTitle = (title: string) => {
    ensureSpace(40);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(title, margin, y);
    doc.setDrawColor(124, 58, 237);
    doc.setLineWidth(1.5);
    doc.line(margin, y + 5, margin + 120, y + 5);
    y += 22;
  };

  const addParagraph = (text: string, fontSize = 9.5) => {
    if (!text) return;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(51, 65, 85);
    const lines = doc.splitTextToSize(text, pageWidth - margin * 2);
    ensureSpace(lines.length * 13 + 8);
    doc.text(lines, margin, y);
    y += lines.length * 13 + 8;
  };

  const addBulletList = (items: string[]) => {
    for (const item of items) {
      const lines = doc.splitTextToSize(`• ${item}`, pageWidth - margin * 2 - 10);
      ensureSpace(lines.length * 12 + 4);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(51, 65, 85);
      doc.text(lines, margin + 6, y);
      y += lines.length * 12 + 4;
    }
    y += 4;
  };

  addHeaderBanner();

  // 1. Dataset Overview
  addSectionTitle('1. Dataset Overview & Executive Summary');
  if (analysis?.datasetSummary) {
    addParagraph(analysis.datasetSummary);
  }
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Metric', 'Value', 'Metric', 'Value']],
    body: [
      ['Total Rows', profile.totalRows.toLocaleString(), 'Total Columns', String(profile.totalColumns)],
      [
        'Completeness',
        `${profile.overallCompletenessPct.toFixed(2)}%`,
        'Duplicate Rows',
        `${profile.duplicateRowCount} (${profile.duplicateRowPct.toFixed(1)}%)`,
      ],
      [
        'Numerical / Categorical',
        `${profile.typeCounts.numerical} / ${profile.typeCounts.categorical}`,
        'Date / Bool / Text / ID',
        `${profile.typeCounts.datetime} / ${profile.typeCounts.boolean} / ${profile.typeCounts.text} / ${profile.typeCounts.identifier}`,
      ],
      [
        'Data Quality Score',
        `${profile.dataQualityReport.overallScore} / 100 (${profile.dataQualityReport.grade})`,
        'File Size',
        `${(profile.fileSizeBytes / 1024).toFixed(1)} KB`,
      ],
    ],
    headStyles: { fillColor: [30, 41, 59], fontSize: 9 },
    bodyStyles: { fontSize: 8.5 },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;

  // 2. Column Profiling
  addSectionTitle('2. Automatic Column Profiling');
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Column', 'Type', 'Missing', 'Unique', 'Summary Stats (Mean / Median / Min..Max or Top)']],
    body: profile.columns.map((c) => {
      let summary = '-';
      if (c.numerical) {
        summary = `Mean ${c.numerical.mean.toFixed(2)} | Med ${c.numerical.median.toFixed(2)} | [${c.numerical.min.toFixed(2)}, ${c.numerical.max.toFixed(2)}] | Skew ${c.numerical.skewness.toFixed(2)}`;
      } else if (c.categorical?.topCategories[0]) {
        summary = `Top: "${c.categorical.topCategories[0].value}" (${c.categorical.topCategories[0].percentage.toFixed(1)}%)`;
      } else if (c.datetime) {
        summary = `${c.datetime.minDate} to ${c.datetime.maxDate} (${c.datetime.spanDays}d)`;
      }
      return [
        c.name,
        c.detectedType,
        `${c.missingCount} (${c.missingPct.toFixed(1)}%)`,
        String(c.uniqueCount),
        summary,
      ];
    }),
    headStyles: { fillColor: [30, 41, 59], fontSize: 8.5 },
    bodyStyles: { fontSize: 8 },
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;

  // 3. Data Quality Report & Preprocessing
  addSectionTitle('3. Data Quality Report & Preprocessing Recommendations');
  addParagraph(profile.dataQualityReport.scoreMethodology);
  if (profile.dataQualityReport.issues.length > 0) {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Severity', 'Column', 'Issue', 'Metric']],
      body: profile.dataQualityReport.issues.slice(0, 15).map((i) => [
        i.severity.toUpperCase(),
        i.column || 'Dataset',
        i.title,
        i.metricValue,
      ]),
      headStyles: { fillColor: [91, 33, 182], fontSize: 8.5 },
      bodyStyles: { fontSize: 8 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 16;
  }

  const prepList =
    analysis && analysis.preprocessingRecommendations.length > 0
      ? analysis.preprocessingRecommendations.map((p) => [
          p.column,
          p.problemDetected,
          p.technique,
          p.expectedImpact,
        ])
      : profile.dataQualityReport.localPreprocessing.map((p) => [
          p.column,
          p.problemDetected,
          p.recommendedTechnique,
          p.expectedImpact,
        ]);

  if (prepList.length > 0) {
    ensureSpace(60);
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Column', 'Problem Detected', 'Recommended Technique', 'Expected Impact']],
      body: prepList.slice(0, 15),
      headStyles: { fillColor: [30, 41, 59], fontSize: 8.5 },
      bodyStyles: { fontSize: 8 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
  }

  // 4. Exploratory Data Analysis
  addSectionTitle('4. Exploratory Data Analysis (Programmatic Findings)');
  if (profile.correlations.length > 0) {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Feature A', 'Feature B', 'Pearson r', 'Spearman rho', 'Strength']],
      body: profile.correlations.slice(0, 12).map((c) => [
        c.colA,
        c.colB,
        c.pearson.toFixed(3),
        c.spearman.toFixed(3),
        c.strength,
      ]),
      headStyles: { fillColor: [30, 41, 59], fontSize: 8.5 },
      bodyStyles: { fontSize: 8 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 16;
  }
  if (analysis?.deepAnalysisFindings && analysis.deepAnalysisFindings.length > 0) {
    addBulletList(analysis.deepAnalysisFindings);
  }

  if (analysis) {
    // 5. Analytical Objectives, Ranked Algorithms & Best Algorithm Justification
    addSectionTitle('5. Analytical Objectives & Ranked ML Recommendations');
    addParagraph(
      'Note: Suitability scores (0-100) are AI-generated assessments based on dataset structure and characteristics, not trained-model accuracy metrics.'
    );

    for (const obj of analysis.analyticalObjectives) {
      ensureSpace(90);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(91, 33, 182);
      doc.text(`${obj.objectiveName} (${obj.learningParadigm} · ${obj.problemType})`, margin, y);
      y += 15;

      addParagraph(
        `Target: ${obj.suggestedTargetVariable || 'None (Unsupervised)'} | Suitability: ${obj.datasetSuitability} | Inputs: ${obj.relevantInputVariables.join(', ') || 'All relevant features'}`
      );
      addParagraph(`Business Problem: ${obj.businessProblem}`);
      addParagraph(
        `Best Recommended Algorithm: ${obj.bestAlgorithm.algorithmName} (AI Suitability: ${obj.bestAlgorithm.estimatedSuitabilityScore}/100) — ${obj.bestAlgorithm.selectionJustification}`
      );

      if (obj.rankedAlgorithms.length > 0) {
        autoTable(doc, {
          startY: y,
          margin: { left: margin, right: margin },
          head: [['Rank', 'Algorithm', 'Category', 'Suitability', 'Key Dataset Evidence', 'Metrics']],
          body: obj.rankedAlgorithms.map((a) => [
            String(a.rank),
            a.algorithmName,
            a.category,
            `${a.suitabilityScore}/100`,
            a.datasetSupportingEvidence,
            a.recommendedEvaluationMetrics.join(', '),
          ]),
          headStyles: { fillColor: [91, 33, 182], fontSize: 8 },
          bodyStyles: { fontSize: 7.5 },
        });
        y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 18;
      }
    }

    // 6. Statistical Techniques
    addSectionTitle('6. Recommended Statistical & Analytical Techniques');
    if (analysis.statisticalTechniques.length > 0) {
      autoTable(doc, {
        startY: y,
        margin: { left: margin, right: margin },
        head: [['Technique', 'Status', 'Columns', 'Purpose & Expected Insights']],
        body: analysis.statisticalTechniques.map((s) => [
          s.techniqueName,
          s.executionStatus,
          s.relevantColumns.join(', '),
          `${s.purpose} — ${s.expectedInsights}`,
        ]),
        headStyles: { fillColor: [30, 41, 59], fontSize: 8.5 },
        bodyStyles: { fontSize: 8 },
      });
      y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
    }

    // 7. Business Insights, Expected Outcomes & Limitations
    addSectionTitle('7. Business Intelligence, Expected Outcomes & Limitations');
    addParagraph('Key Observations & Business Opportunities:', 10);
    addBulletList([
      ...analysis.businessInsights.keyObservations,
      ...analysis.businessInsights.businessOpportunities,
    ]);
    addParagraph('Expected Outcomes & Actionable Recommendations:', 10);
    addBulletList([
      ...analysis.businessInsights.expectedOutcomes,
      ...analysis.actionableRecommendations,
    ]);
    addParagraph('Assumptions & Analytical Limitations:', 10);
    addBulletList([...analysis.assumptions, ...analysis.limitations]);
  } else {
    addSectionTitle('5. AI Advisory Status');
    addParagraph(
      'Gemini AI advisory analysis was not completed when this report was exported. Local statistical profiling, correlation analysis, and rule-based data quality diagnostics are included above.'
    );
  }

  doc.save(`${sanitizeFileBase(profile.fileName)}_analytics_report.pdf`);
}
