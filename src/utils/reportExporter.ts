import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { AdvisoryReport, DatasetProfile } from '../types/analytics';
import {
  columnKindLabel,
  formatBytes,
  formatInteger,
  formatNumber,
  formatPercent,
  formatTimestamp,
  sanitizeDownloadStem,
} from './formatters';

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function escapeMd(text: string): string {
  return text.replace(/[<>]/g, (ch) => (ch === '<' ? '&lt;' : '&gt;'));
}

function escapeMdCell(text: string): string {
  return escapeMd(text).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

export function downloadJsonReport(profile: DatasetProfile, report: AdvisoryReport): void {
  const payload = {
    application: 'DataMind AI – Intelligent Data Analytics Advisor',
    exportedAt: new Date().toISOString(),
    dataset: {
      fileName: profile.fileName,
      fileFormat: profile.fileFormat,
      fileSizeBytes: profile.fileSizeBytes,
      activeSheet: profile.activeSheet,
      totalRows: profile.totalRows,
      profiledRows: profile.profiledRows,
      isTruncated: profile.isTruncated,
      totalColumns: profile.totalColumns,
      completenessPercent: profile.completenessPercent,
      missingCells: profile.missingCells,
      duplicateRows: profile.duplicateRows,
      totalOutlierCells: profile.totalOutlierCells,
      columns: profile.columns.map(({ numericStats, ...rest }) => ({
        ...rest,
        numericStats: numericStats
          ? {
              min: numericStats.min,
              q1: numericStats.q1,
              median: numericStats.median,
              mean: numericStats.mean,
              q3: numericStats.q3,
              max: numericStats.max,
              stdDev: numericStats.stdDev,
              skewness: numericStats.skewness,
              outlierCount: numericStats.outlierCount,
            }
          : null,
      })),
      correlations: profile.correlations,
      qualityIssues: profile.qualityIssues,
    },
    advisoryReport: report,
  };

  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  triggerBlobDownload(blob, `${sanitizeDownloadStem(profile.fileName)}_datamind_report.json`);
}

export function downloadMarkdownReport(profile: DatasetProfile, report: AdvisoryReport): void {
  const lines: string[] = [];

  lines.push(`# DataMind AI – Analytics Advisory Report`);
  lines.push('');
  lines.push(`- **Dataset:** ${escapeMd(profile.fileName)}${profile.activeSheet ? ` (Sheet: ${escapeMd(profile.activeSheet)})` : ''}`);
  lines.push(`- **Format & Size:** ${profile.fileFormat.toUpperCase()} · ${formatBytes(profile.fileSizeBytes)}`);
  lines.push(`- **Inferred Domain:** ${escapeMd(report.inferredDomain)}`);
  lines.push(`- **Generated:** ${formatTimestamp(report.generatedAt)}`);
  lines.push('');
  lines.push(`## Executive Summary`);
  lines.push(escapeMd(report.datasetSummary));
  lines.push('');
  lines.push(`**Readiness Assessment:** ${escapeMd(report.readinessAssessment)}`);
  lines.push('');

  lines.push(`## 1. Dataset Overview`);
  lines.push(`- Total rows: ${formatInteger(profile.totalRows)}${profile.isTruncated ? ` (${formatInteger(profile.profiledRows)} profiled)` : ''}`);
  lines.push(`- Total columns: ${formatInteger(profile.totalColumns)} (${profile.numericalCount} numerical, ${profile.categoricalCount} categorical, ${profile.datetimeCount} date/time, ${profile.booleanCount} boolean, ${profile.identifierCount} identifier, ${profile.textCount} free text)`);
  lines.push(`- Completeness rate: ${formatPercent(profile.completenessPercent)}`);
  lines.push(`- Duplicate rows: ${formatInteger(profile.duplicateRows)} (${formatPercent(profile.duplicateRowsPercent)})`);
  lines.push('');
  lines.push(`| Column | Type | Missing | Unique | Summary |`);
  lines.push(`| --- | --- | ---: | ---: | --- |`);
  for (const col of profile.columns) {
    const summary = col.numericStats
      ? `Min ${formatNumber(col.numericStats.min)} · Mean ${formatNumber(col.numericStats.mean)} · Max ${formatNumber(col.numericStats.max)}`
      : col.dateStats
        ? `${col.dateStats.minDate} to ${col.dateStats.maxDate} (${col.dateStats.estimatedCadence})`
        : col.topCategories[0]
          ? `Top: ${col.topCategories[0].value} (${formatPercent(col.topCategories[0].percent)})`
          : 'All missing';
    lines.push(
      `| ${escapeMdCell(col.name)} | ${columnKindLabel(col.kind)} | ${formatInteger(col.missingCount)} (${formatPercent(col.missingPercent)}) | ${formatInteger(col.uniqueCount)} | ${escapeMdCell(summary)} |`
    );
  }
  lines.push('');

  lines.push(`## 2. Data Quality Report`);
  lines.push(escapeMd(report.dataQualityNarrative));
  lines.push('');
  if (profile.qualityIssues.length === 0) {
    lines.push(`No structural data quality issues were flagged during automated scanning.`);
  } else {
    lines.push(`### Detected Issues`);
    lines.push(`| Severity | Category | Column | Details |`);
    lines.push(`| --- | --- | --- | --- |`);
    for (const issue of profile.qualityIssues) {
      lines.push(
        `| ${issue.severity.toUpperCase()} | ${escapeMdCell(issue.category)} | ${escapeMdCell(issue.column ?? 'Dataset-wide')} | ${escapeMdCell(issue.description)} |`
      );
    }
  }
  lines.push('');
  lines.push(`### Suggested Cleaning & Preprocessing Steps`);
  for (const step of report.cleaningSteps) {
    lines.push(`${step.stepNumber}. **${escapeMd(step.title)}** (Priority: ${step.priority}) — Columns: ${step.affectedColumns.length ? escapeMd(step.affectedColumns.join(', ')) : 'All relevant'}`);
    lines.push(`   - Action: ${escapeMd(step.action)}`);
    lines.push(`   - Rationale: ${escapeMd(step.rationale)}`);
  }
  lines.push('');

  lines.push(`## 3. Analytical Objectives`);
  for (const obj of report.analyticalObjectives) {
    lines.push(`### ${escapeMd(obj.title)}`);
    lines.push(`- **Problem type:** ${escapeMd(obj.problemType)} (${escapeMd(obj.learningParadigm)})`);
    lines.push(`- **Business question:** ${escapeMd(obj.businessQuestion)}`);
    lines.push(`- **Target variable:** ${obj.targetVariable ? escapeMd(obj.targetVariable) : 'None (unsupervised)'}`);
    lines.push(`- **Input variables:** ${escapeMd(obj.inputVariables.join(', ') || 'See feature engineering notes')}`);
    if (obj.excludedVariables.length > 0) {
      lines.push(`- **Excluded variables:** ${escapeMd(obj.excludedVariables.join(', '))}`);
    }
    lines.push(`- **Primary metrics:** ${escapeMd(obj.primaryMetrics.join(', '))}`);
    lines.push(`- **Feasibility note:** ${escapeMd(obj.feasibilityNote)}`);
    lines.push('');
  }

  lines.push(`## 4. Recommended Algorithms`);
  for (const obj of report.analyticalObjectives) {
    const algos = report.recommendedAlgorithms
      .filter((a) => a.objectiveId === obj.id)
      .sort((a, b) => a.rank - b.rank);
    if (algos.length === 0) continue;
    lines.push(`### ${escapeMd(obj.title)}`);
    lines.push(`| Rank | Algorithm | Family | Fit Index | Interpretability | Why Suitable |`);
    lines.push(`| ---: | --- | --- | ---: | --- | --- |`);
    for (const algo of algos) {
      lines.push(
        `| #${algo.rank} | ${escapeMdCell(algo.algorithmName)} | ${escapeMdCell(algo.family)} | ${algo.suitabilityScore}/100 | ${algo.interpretability} | ${escapeMdCell(algo.whySuitable)} |`
      );
    }
    lines.push('');
  }

  lines.push(`## 5. Best Algorithm Selection`);
  for (const best of report.bestAlgorithms) {
    lines.push(`### ${escapeMd(best.objectiveTitle)}: ${escapeMd(best.algorithmName)}`);
    lines.push(`- **Family:** ${escapeMd(best.family)} · **Runner-up:** ${escapeMd(best.runnerUp)}`);
    lines.push(`- **Recommended metric:** ${escapeMd(best.recommendedMetric)}`);
    lines.push(`- **Validation strategy:** ${escapeMd(best.validationStrategy)}`);
    lines.push('');
    lines.push(escapeMd(best.whyBestChoice));
    lines.push('');
    lines.push(`**Advantages:**`);
    best.advantages.forEach((item) => lines.push(`- ${escapeMd(item)}`));
    lines.push(`**Limitations:**`);
    best.limitations.forEach((item) => lines.push(`- ${escapeMd(item)}`));
    lines.push(`**Preparation steps:**`);
    best.preparationSteps.forEach((item) => lines.push(`- ${escapeMd(item)}`));
    lines.push('');
  }

  lines.push(`## 6. Statistical and Analytical Techniques`);
  for (const tech of report.statisticalTechniques) {
    lines.push(`- **${escapeMd(tech.name)}** (${escapeMd(tech.category)}) — *Columns:* ${escapeMd(tech.applicableColumns.join(', ') || 'Dataset-wide')}`);
    lines.push(`  - Purpose: ${escapeMd(tech.plainLanguagePurpose)}`);
    lines.push(`  - Interpretation: ${escapeMd(tech.howToInterpret)}`);
  }
  lines.push('');

  lines.push(`## 7. Business Applications`);
  lines.push(escapeMd(report.businessStrategySummary));
  lines.push('');
  for (const app of report.businessApplications) {
    lines.push(`### ${escapeMd(app.title)} (${escapeMd(app.department)})`);
    lines.push(`- **Practical application:** ${escapeMd(app.practicalApplication)}`);
    lines.push(`- **Expected outcomes:** ${escapeMd(app.expectedOutcomes.join('; '))}`);
    lines.push(`- **Real-world example:** ${escapeMd(app.realWorldExample)}`);
    lines.push(`- **Implementation effort:** ${app.implementationEffort}`);
    lines.push(`- **Key caveat:** ${escapeMd(app.keyCaveat)}`);
    lines.push('');
  }

  lines.push(`## 8. Limitations and Suggestions`);
  lines.push(`### Limitations`);
  for (const lim of report.limitations) {
    lines.push(`- **${escapeMd(lim.title)}** (Impact: ${lim.impact}) — ${escapeMd(lim.explanation)}`);
  }
  lines.push('');
  lines.push(`### Next Steps & Suggestions`);
  for (const sug of report.suggestions) {
    lines.push(`- **${escapeMd(sug.title)}** (${sug.timeframe}) — ${escapeMd(sug.recommendation)}`);
  }

  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  triggerBlobDownload(blob, `${sanitizeDownloadStem(profile.fileName)}_datamind_report.md`);
}

export function downloadPdfReport(profile: DatasetProfile, report: AdvisoryReport): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 42;
  const contentWidth = pageWidth - margin * 2;

  const NAVY: [number, number, number] = [15, 29, 64];
  const PURPLE: [number, number, number] = [86, 66, 222];
  const SLATE: [number, number, number] = [71, 85, 105];
  const MUTED: [number, number, number] = [100, 116, 139];
  const LIGHT_BG: [number, number, number] = [248, 250, 252];
  const BORDER: [number, number, number] = [226, 232, 240];

  let y = margin;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 54) {
      doc.addPage();
      y = margin;
    }
  };

  const getLastTableY = (): number => {
    const withTable = doc as jsPDF & { lastAutoTable?: { finalY?: number } };
    return withTable.lastAutoTable?.finalY ?? y;
  };

  const addSectionHeading = (num: string, title: string) => {
    ensureSpace(46);
    y += 14;
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.75);
    doc.line(margin, y, pageWidth - margin, y);
    y += 18;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...NAVY);
    doc.text(`${num}. ${title}`, margin, y);
    y += 14;
  };

  const pdfSafeText = (text: string): string =>
    text
      .replace(/≥/g, '>=')
      .replace(/≤/g, '<=')
      .replace(/≠/g, '!=')
      .replace(/→/g, '->')
      .replace(/←/g, '<-')
      .replace(/×/g, 'x')
      .replace(/≈/g, '~');

  const addBodyParagraph = (text: string, size = 9.5, color: [number, number, number] = SLATE) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(size);
    doc.setTextColor(...color);
    const wrapped = doc.splitTextToSize(pdfSafeText(text), contentWidth);
    const lineHeight = size * 1.42;
    for (let i = 0; i < wrapped.length; i++) {
      ensureSpace(lineHeight + 4);
      doc.text(wrapped[i], margin, y);
      y += lineHeight;
    }
    y += 4;
  };

  // Title banner
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 108, 'F');
  doc.setFillColor(...PURPLE);
  doc.rect(0, 108, pageWidth, 3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(19);
  doc.setTextColor(255, 255, 255);
  doc.text('DataMind AI', margin, 42);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.setTextColor(226, 232, 240);
  doc.text('Intelligent Data Analytics Advisor — Report', margin, 60);

  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  const metaLine = `${profile.fileName}${profile.activeSheet ? ` (${profile.activeSheet})` : ''}  ·  ${report.inferredDomain}  ·  ${formatTimestamp(report.generatedAt)}`;
  doc.text(doc.splitTextToSize(metaLine, contentWidth)[0], margin, 84);

  y = 132;

  // Executive KPI strip
  const boxGap = 10;
  const boxWidth = (contentWidth - boxGap * 3) / 4;
  const kpis = [
    { label: 'Total Rows', value: formatInteger(profile.totalRows) },
    { label: 'Total Columns', value: formatInteger(profile.totalColumns) },
    { label: 'Completeness', value: formatPercent(profile.completenessPercent) },
    { label: 'Duplicate Rows', value: formatInteger(profile.duplicateRows) },
  ];

  kpis.forEach((kpi, idx) => {
    const x = margin + idx * (boxWidth + boxGap);
    doc.setFillColor(...LIGHT_BG);
    doc.setDrawColor(...BORDER);
    doc.setLineWidth(0.6);
    doc.roundedRect(x, y, boxWidth, 46, 3, 3, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(kpi.label, x + 10, y + 17);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...NAVY);
    doc.text(kpi.value, x + 10, y + 35);
  });
  y += 64;

  // Executive Summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...NAVY);
  doc.text('Executive Summary', margin, y);
  y += 14;
  addBodyParagraph(report.datasetSummary);
  addBodyParagraph(`Readiness Assessment: ${report.readinessAssessment}`, 9, NAVY);

  // 1. Dataset Overview
  addSectionHeading('1', 'Dataset Overview');
  addBodyParagraph(
    `File format: ${profile.fileFormat.toUpperCase()} (${formatBytes(profile.fileSizeBytes)}). Column composition: ${profile.numericalCount} numerical, ${profile.categoricalCount} categorical, ${profile.datetimeCount} date/time, ${profile.booleanCount} boolean, ${profile.identifierCount} identifier, and ${profile.textCount} free text.${profile.isTruncated ? ` Profiled first ${formatInteger(profile.profiledRows)} rows of ${formatInteger(profile.totalRows)}.` : ''}`
  );

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Column', 'Type', 'Missing', 'Unique', 'Summary']],
    body: profile.columns.slice(0, 60).map((col) => {
      const summary = col.numericStats
        ? `Min ${formatNumber(col.numericStats.min)} | Mean ${formatNumber(col.numericStats.mean)} | Max ${formatNumber(col.numericStats.max)}`
        : col.dateStats
          ? `${col.dateStats.minDate} to ${col.dateStats.maxDate}`
          : col.topCategories[0]
            ? `Top: ${col.topCategories[0].value} (${formatPercent(col.topCategories[0].percent)})`
            : 'All missing';
      return [
        col.name,
        columnKindLabel(col.kind),
        `${formatInteger(col.missingCount)} (${formatPercent(col.missingPercent)})`,
        formatInteger(col.uniqueCount),
        summary,
      ];
    }),
    styles: { fontSize: 7.5, cellPadding: 4, textColor: [30, 41, 59], lineColor: BORDER, lineWidth: 0.4 },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: LIGHT_BG },
  });
  y = getLastTableY() + 12;

  // 2. Data Quality Report
  addSectionHeading('2', 'Data Quality Report');
  addBodyParagraph(report.dataQualityNarrative);

  if (profile.qualityIssues.length > 0) {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      head: [['Severity', 'Category', 'Column', 'Finding']],
      body: profile.qualityIssues.slice(0, 35).map((issue) => [
        issue.severity.toUpperCase(),
        issue.category,
        issue.column ?? 'Dataset-wide',
        pdfSafeText(issue.description),
      ]),
      styles: { fontSize: 7.5, cellPadding: 4, textColor: [30, 41, 59], lineColor: BORDER, lineWidth: 0.4 },
      headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: { 0: { cellWidth: 52 }, 1: { cellWidth: 105 }, 2: { cellWidth: 95 } },
    });
    y = getLastTableY() + 10;
  }

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Step', 'Priority', 'Action & Rationale', 'Columns']],
    body: report.cleaningSteps.map((step) => [
      String(step.stepNumber),
      step.priority,
      `${step.title}: ${step.action} Rationale: ${step.rationale}`,
      step.affectedColumns.join(', ') || 'All relevant',
    ]),
    styles: { fontSize: 7.5, cellPadding: 4, textColor: [30, 41, 59], lineColor: BORDER, lineWidth: 0.4 },
    headStyles: { fillColor: PURPLE, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 30 }, 1: { cellWidth: 48 }, 3: { cellWidth: 105 } },
  });
  y = getLastTableY() + 12;

  // 3. Analytical Objectives
  addSectionHeading('3', 'Analytical Objectives');
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Objective', 'Type', 'Target', 'Key Inputs & Metrics']],
    body: report.analyticalObjectives.map((obj) => [
      `${obj.title}\n${obj.businessQuestion}`,
      `${obj.problemType}\n(${obj.learningParadigm})`,
      obj.targetVariable ?? 'Unsupervised',
      `Inputs: ${obj.inputVariables.join(', ')}\nMetrics: ${obj.primaryMetrics.join(', ')}`,
    ]),
    styles: { fontSize: 7.5, cellPadding: 5, textColor: [30, 41, 59], lineColor: BORDER, lineWidth: 0.4 },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: LIGHT_BG },
  });
  y = getLastTableY() + 12;

  // 4. Recommended Algorithms
  addSectionHeading('4', 'Recommended Algorithms');
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Objective', 'Rank', 'Algorithm', 'Fit', 'Interpr.', 'Why Suitable']],
    body: report.recommendedAlgorithms.map((algo) => [
      algo.objectiveTitle,
      `#${algo.rank}`,
      `${algo.algorithmName}\n(${algo.family})`,
      `${algo.suitabilityScore}/100`,
      algo.interpretability,
      algo.whySuitable,
    ]),
    styles: { fontSize: 7.2, cellPadding: 4, textColor: [30, 41, 59], lineColor: BORDER, lineWidth: 0.4 },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 1: { cellWidth: 32 }, 3: { cellWidth: 40 }, 4: { cellWidth: 44 } },
    alternateRowStyles: { fillColor: LIGHT_BG },
  });
  y = getLastTableY() + 12;

  // 5. Best Algorithm Selection
  addSectionHeading('5', 'Best Algorithm Selection');
  for (const best of report.bestAlgorithms) {
    ensureSpace(88);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...NAVY);
    doc.text(`${best.objectiveTitle} — ${best.algorithmName}`, margin, y);
    y += 12;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...PURPLE);
    doc.text(
      `${best.family}  ·  Metric: ${best.recommendedMetric}  ·  Runner-up: ${best.runnerUp}`,
      margin,
      y
    );
    y += 12;
    addBodyParagraph(best.whyBestChoice, 8.8);
    addBodyParagraph(`Validation: ${best.validationStrategy}`, 8.2, MUTED);
    addBodyParagraph(`Advantages: ${best.advantages.join(' · ')}`, 8.2, SLATE);
    addBodyParagraph(`Limitations: ${best.limitations.join(' · ')}`, 8.2, SLATE);
    y += 4;
  }

  // 6. Statistical Techniques
  addSectionHeading('6', 'Statistical and Analytical Techniques');
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Technique', 'Category', 'Columns', 'Purpose & Interpretation']],
    body: report.statisticalTechniques.map((t) => [
      t.name,
      t.category,
      t.applicableColumns.join(', ') || 'Dataset-wide',
      `${t.plainLanguagePurpose} Interpret: ${t.howToInterpret}`,
    ]),
    styles: { fontSize: 7.5, cellPadding: 4, textColor: [30, 41, 59], lineColor: BORDER, lineWidth: 0.4 },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: LIGHT_BG },
  });
  y = getLastTableY() + 12;

  // 7. Business Applications
  addSectionHeading('7', 'Business Applications');
  addBodyParagraph(report.businessStrategySummary);
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Application', 'Team / Effort', 'Practical Use & Outcomes', 'Real-World Example']],
    body: report.businessApplications.map((app) => [
      app.title,
      `${app.department}\nEffort: ${app.implementationEffort}`,
      `${app.practicalApplication}\nOutcomes: ${app.expectedOutcomes.join('; ')}`,
      `${app.realWorldExample}\nCaveat: ${app.keyCaveat}`,
    ]),
    styles: { fontSize: 7.3, cellPadding: 4, textColor: [30, 41, 59], lineColor: BORDER, lineWidth: 0.4 },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold' },
    alternateRowStyles: { fillColor: LIGHT_BG },
  });
  y = getLastTableY() + 12;

  // 8. Limitations and Suggestions
  addSectionHeading('8', 'Limitations and Suggestions');
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Limitation', 'Impact', 'Explanation']],
    body: report.limitations.map((lim) => [lim.title, lim.impact, lim.explanation]),
    styles: { fontSize: 7.5, cellPadding: 4, textColor: [30, 41, 59], lineColor: BORDER, lineWidth: 0.4 },
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 1: { cellWidth: 48 } },
  });
  y = getLastTableY() + 10;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    head: [['Suggested Next Step', 'Timeframe', 'Recommendation']],
    body: report.suggestions.map((sug) => [sug.title, sug.timeframe, sug.recommendation]),
    styles: { fontSize: 7.5, cellPadding: 4, textColor: [30, 41, 59], lineColor: BORDER, lineWidth: 0.4 },
    headStyles: { fillColor: PURPLE, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: { 1: { cellWidth: 62 } },
  });

  // Page numbers
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text('DataMind AI – Intelligent Data Analytics Advisor', margin, pageHeight - 24);
    doc.text(`Page ${i} of ${totalPages}`, pageWidth - margin, pageHeight - 24, { align: 'right' });
  }

  doc.save(`${sanitizeDownloadStem(profile.fileName)}_datamind_report.pdf`);
}
