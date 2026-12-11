import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Check,
  FileSpreadsheet,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import type { DatasetProfile } from '../types/analytics';
import {
  formatBytes,
  formatCellValue,
  formatInteger,
  formatPercent,
} from '../utils/formatters';
import { BrandMark } from './BrandMark';

interface UploadWorkspaceProps {
  profile: DatasetProfile | null;
  businessGoal: string;
  onBusinessGoalChange: (value: string) => void;
  onFileSelected: (file: File) => void;
  onSheetChange: (sheetName: string) => void;
  onClearFile: () => void;
  onAnalyze: () => void;
  onCancelAnalyze: () => void;
  isParsing: boolean;
  isAnalyzing: boolean;
  errorMessage: string | null;
  onDismissError: () => void;
}

const REPORT_SECTIONS = [
  {
    index: '01',
    title: 'Dataset Overview',
    summary: 'Row and column counts, inferred types, interactive distributions, preview grid, and top correlations.',
  },
  {
    index: '02',
    title: 'Data Quality Report',
    summary: 'Missing values, exact duplicate records, IQR outliers, casing and format inconsistencies, and cleaning steps.',
  },
  {
    index: '03',
    title: 'Analytical Objectives',
    summary: 'Business problems supported by your schema with candidate target variables, inputs, and metrics.',
  },
  {
    index: '04',
    title: 'Recommended Algorithms',
    summary: 'Dynamic, ranked machine learning models selected across supervised, unsupervised, and temporal paradigms.',
  },
  {
    index: '05',
    title: 'Best Algorithm',
    summary: 'Top model per objective with selection reasoning, validation strategy, advantages, and trade-offs.',
  },
  {
    index: '06',
    title: 'Statistical Techniques',
    summary: 'Hypothesis tests and exploratory methods tailored to your columns and explained in plain language.',
  },
  {
    index: '07',
    title: 'Business Applications',
    summary: 'Practical team workflows, expected directional outcomes, and grounded industry examples.',
  },
  {
    index: '08',
    title: 'Limitations and Suggestions',
    summary: 'Honest dataset constraints, bias or sample caveats, feature engineering ideas, and next steps.',
  },
];

export function UploadWorkspace({
  profile,
  businessGoal,
  onBusinessGoalChange,
  onFileSelected,
  onSheetChange,
  onClearFile,
  onAnalyze,
  onCancelAnalyze,
  isParsing,
  isAnalyzing,
  errorMessage,
  onDismissError,
}: UploadWorkspaceProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (!isAnalyzing) {
      setElapsedSeconds(0);
      return;
    }
    const started = Date.now();
    const timer = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - started) / 1000));
    }, 500);
    return () => window.clearInterval(timer);
  }, [isAnalyzing]);

  const openPicker = () => {
    if (isParsing || isAnalyzing) return;
    fileInputRef.current?.click();
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onFileSelected(file);
    }
    // Reset input value so selecting the same file again re-triggers onChange
    event.target.value = '';
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (!isParsing && !isAnalyzing && !isDragging) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
    setIsDragging(false);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
    setIsDragging(false);
    if (isParsing || isAnalyzing) return;
    const file = event.dataTransfer.files?.[0];
    if (file) {
      onFileSelected(file);
    }
  };

  const handleDropzoneKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openPicker();
    }
  };

  const previewSlice = profile ? profile.previewRows.slice(0, 5) : [];
  const visibleHeaderCount = profile ? Math.min(profile.headers.length, 10) : 0;

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0B132B]">
      {/* Hidden shared file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".csv,.xlsx,.xls,text/csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        onChange={handleInputChange}
        className="sr-only"
        aria-label="Upload CSV or Excel dataset"
      />

      {/* Top Navigation Bar — clean 3-zone contract */}
      <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-8">
          <a
            href="#upload"
            className="inline-flex items-center gap-2.5 text-[17px] font-bold tracking-tight text-[#0B132B] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#5642DE]"
          >
            <BrandMark className="w-6 h-6 shrink-0" />
            <span>DataMind AI</span>
          </a>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
          >
            <a
              href="#upload"
              className="hover:text-[#0B132B] transition-colors whitespace-nowrap shrink-0"
            >
              Upload
            </a>
            <a
              href="#workflow"
              className="hover:text-[#0B132B] transition-colors whitespace-nowrap shrink-0"
            >
              How It Works
            </a>
            <a
              href="#sections"
              className="hover:text-[#0B132B] transition-colors whitespace-nowrap shrink-0"
            >
              Report Sections
            </a>
          </nav>

          <button
            type="button"
            onClick={openPicker}
            disabled={isParsing || isAnalyzing}
            className="px-4 py-2 text-sm font-medium text-white bg-[#0F1D40] rounded-lg hover:bg-[#1B2D5B] disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5642DE]"
          >
            Select File
          </button>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero & Focal Upload Studio */}
        <section id="upload" className="scroll-section bg-white border-b border-slate-200">
          <div className="max-w-5xl mx-auto px-4 sm:px-8 pt-12 pb-16 lg:pt-16 lg:pb-20">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-[#5642DE]">
                Intelligent Data Analytics Advisor
              </p>
              <h1 className="mt-2.5 text-3xl sm:text-4xl lg:text-[2.65rem] font-bold tracking-[-0.025em] leading-[1.14] text-[#0B132B] text-balance">
                Upload a dataset for structured profiling and AI model guidance
              </h1>
              <p className="mt-4 text-[15px] sm:text-base leading-relaxed text-slate-600">
                Inspect column types, missing values, duplicates, and outliers directly from your
                CSV or Excel file, then generate tailored analytical objectives, ranked machine
                learning algorithms, statistical methods, and business recommendations.
              </p>
            </div>

            {/* Primary Upload Card (single elevation hairline frame) */}
            <div className="mt-9 border border-slate-200 rounded-xl bg-white p-5 sm:p-8">
              {errorMessage && (
                <div
                  role="alert"
                  className="mb-6 flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-red-700" />
                    <p className="leading-snug">{errorMessage}</p>
                  </div>
                  <button
                    type="button"
                    onClick={onDismissError}
                    aria-label="Dismiss error message"
                    className="p-1 text-red-700 hover:text-red-900 rounded focus-visible:outline-2 focus-visible:outline-red-700 shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {isAnalyzing && profile ? (
                <div className="py-6 sm:py-8">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-6 border-b border-slate-200">
                    <div>
                      <h2 className="text-lg font-semibold text-[#0B132B]">
                        Analysing {profile.fileName}
                      </h2>
                      <p className="mt-1 text-sm text-slate-600 tabular-nums">
                        {formatInteger(profile.totalRows)} rows · {formatInteger(profile.totalColumns)}{' '}
                        columns · Elapsed {elapsedSeconds}s
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={onCancelAnalyze}
                      className="self-start sm:self-auto px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                    >
                      Cancel
                    </button>
                  </div>

                  <ol className="mt-6 space-y-4 text-sm">
                    <li className="flex items-start gap-3 text-slate-800">
                      <Check className="w-4 h-4 mt-0.5 shrink-0 text-green-700" />
                      <span>
                        <strong className="font-medium text-[#0B132B]">Dataset parsed and validated</strong>
                        {' — '}
                        <span className="text-slate-600 tabular-nums">
                          {profile.fileFormat.toUpperCase()} ({formatBytes(profile.fileSizeBytes)})
                          {profile.activeSheet ? ` · Sheet: ${profile.activeSheet}` : ''}
                        </span>
                      </span>
                    </li>
                    <li className="flex items-start gap-3 text-slate-800">
                      <Check className="w-4 h-4 mt-0.5 shrink-0 text-green-700" />
                      <span>
                        <strong className="font-medium text-[#0B132B]">Automatic profiling & quality scan complete</strong>
                        {' — '}
                        <span className="text-slate-600 tabular-nums">
                          {formatPercent(profile.completenessPercent)} complete ·{' '}
                          {formatInteger(profile.qualityIssues.length)} finding
                          {profile.qualityIssues.length === 1 ? '' : 's'} ·{' '}
                          {formatInteger(profile.correlations.length)} correlation pair
                          {profile.correlations.length === 1 ? '' : 's'}
                        </span>
                      </span>
                    </li>
                    <li className="flex items-start gap-3 text-slate-800">
                      <Loader2 className="w-4 h-4 mt-0.5 shrink-0 text-[#5642DE] animate-spin" />
                      <span>
                        <strong className="font-medium text-[#0B132B]">
                          Generating AI objectives, algorithm rankings & business insights
                        </strong>
                        <span className="block mt-0.5 text-slate-600">
                          Evaluating your exact schema, distributions, and quality profile to select
                          and justify the best-fitting models and statistical tests.
                        </span>
                      </span>
                    </li>
                  </ol>
                </div>
              ) : isParsing ? (
                <div className="py-16 flex flex-col items-center justify-center text-center">
                  <Loader2 className="w-7 h-7 text-[#5642DE] animate-spin" />
                  <p className="mt-3 text-base font-semibold text-[#0B132B]">
                    Reading and profiling your file
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    Detecting column data types, duplicates, missing values, and numeric distributions.
                  </p>
                </div>
              ) : !profile ? (
                <div
                  role="button"
                  tabIndex={0}
                  onClick={openPicker}
                  onKeyDown={handleDropzoneKeyDown}
                  onDragOver={handleDragOver}
                  onDragEnter={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  aria-label="Drag and drop a CSV or Excel dataset here, or press Enter to browse files"
                  className={`cursor-pointer rounded-lg border border-dashed px-6 py-14 sm:py-16 text-center transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5642DE] ${
                    isDragging
                      ? 'border-[#5642DE] bg-[#F7F5FF]'
                      : 'border-slate-300 bg-[#F8FAFC] hover:border-[#0F1D40] hover:bg-slate-50'
                  }`}
                >
                  <div className="mx-auto w-11 h-11 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-[#0F1D40]">
                    <Upload className="w-5 h-5" />
                  </div>
                  <p className="mt-4 text-base font-semibold text-[#0B132B]">
                    {isDragging ? 'Drop your dataset to upload' : 'Drag and drop your dataset here'}
                  </p>
                  <p className="mt-1.5 text-sm text-slate-600">
                    or{' '}
                    <span className="font-medium text-[#5642DE] underline underline-offset-2">
                      browse files from your device
                    </span>
                  </p>
                  <p className="mt-4 text-xs text-slate-500">
                    Supports CSV (.csv) and Excel (.xlsx, .xls) · Maximum file size 50 MB
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Staged file metadata bar */}
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-slate-200">
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-[#F7F5FF] flex items-center justify-center text-[#5642DE] shrink-0">
                        <FileSpreadsheet className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-base font-semibold text-[#0B132B] truncate">
                          {profile.fileName}
                        </p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600 tabular-nums">
                          <span>{profile.fileFormat.toUpperCase()}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatBytes(profile.fileSizeBytes)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatInteger(profile.totalRows)} rows</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatInteger(profile.totalColumns)} columns</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatPercent(profile.completenessPercent)} complete</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      {profile.sheetNames.length > 1 && (
                        <label className="inline-flex items-center gap-2 text-xs text-slate-600">
                          <span className="whitespace-nowrap">Sheet</span>
                          <select
                            value={profile.activeSheet ?? profile.sheetNames[0]}
                            onChange={(e) => onSheetChange(e.target.value)}
                            className="h-9 px-2.5 rounded-lg border border-slate-300 bg-white text-sm text-[#0B132B] focus-visible:outline-2 focus-visible:outline-[#5642DE]"
                          >
                            {profile.sheetNames.map((sheet) => (
                              <option key={sheet} value={sheet}>
                                {sheet}
                              </option>
                            ))}
                          </select>
                        </label>
                      )}
                      <button
                        type="button"
                        onClick={openPicker}
                        className="px-3.5 py-2 text-xs font-medium text-[#0B132B] border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                      >
                        Replace file
                      </button>
                      <button
                        type="button"
                        onClick={onClearFile}
                        aria-label="Remove uploaded file"
                        className="p-2 text-slate-500 hover:text-[#0B132B] rounded-lg hover:bg-slate-100 transition-colors shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Quick type inventory strip */}
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm text-slate-700 tabular-nums">
                    <span>
                      <strong className="font-semibold text-[#0B132B]">{profile.numericalCount}</strong>{' '}
                      numerical
                    </span>
                    <span className="text-slate-300" aria-hidden="true">|</span>
                    <span>
                      <strong className="font-semibold text-[#0B132B]">{profile.categoricalCount}</strong>{' '}
                      categorical
                    </span>
                    {profile.datetimeCount > 0 && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">|</span>
                        <span>
                          <strong className="font-semibold text-[#0B132B]">{profile.datetimeCount}</strong>{' '}
                          date / time
                        </span>
                      </>
                    )}
                    {profile.booleanCount > 0 && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">|</span>
                        <span>
                          <strong className="font-semibold text-[#0B132B]">{profile.booleanCount}</strong>{' '}
                          boolean
                        </span>
                      </>
                    )}
                    {profile.identifierCount > 0 && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">|</span>
                        <span>
                          <strong className="font-semibold text-[#0B132B]">{profile.identifierCount}</strong>{' '}
                          identifier
                        </span>
                      </>
                    )}
                    {profile.textCount > 0 && (
                      <>
                        <span className="text-slate-300" aria-hidden="true">|</span>
                        <span>
                          <strong className="font-semibold text-[#0B132B]">{profile.textCount}</strong>{' '}
                          free text
                        </span>
                      </>
                    )}
                    <span className="text-slate-300" aria-hidden="true">|</span>
                    <span>
                      <strong className="font-semibold text-[#0B132B]">
                        {formatInteger(profile.duplicateRows)}
                      </strong>{' '}
                      duplicate rows
                    </span>
                  </div>

                  {profile.isTruncated && (
                    <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
                      Large file detected: showing automated statistics computed across the first{' '}
                      <span className="font-mono tabular-nums">
                        {formatInteger(profile.profiledRows)}
                      </span>{' '}
                      of{' '}
                      <span className="font-mono tabular-nums">
                        {formatInteger(profile.totalRows)}
                      </span>{' '}
                      total rows.
                    </p>
                  )}

                  {/* Compact snapshot table */}
                  <div>
                    <div className="flex items-center justify-between gap-4 mb-2">
                      <p className="text-xs font-medium text-slate-600">
                        Parsed sample (first {previewSlice.length} rows
                        {profile.headers.length > visibleHeaderCount
                          ? `, showing ${visibleHeaderCount} of ${profile.headers.length} columns`
                          : ''}
                        )
                      </p>
                    </div>
                    <div className="overflow-x-auto border-y border-slate-200">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-[#F8FAFC] text-slate-700">
                            {profile.headers.slice(0, visibleHeaderCount).map((header, idx) => {
                              const isNum = profile.columns[idx]?.kind === 'numerical';
                              return (
                                <th
                                  key={header}
                                  className={`py-2.5 px-3 font-semibold whitespace-nowrap ${
                                    isNum ? 'text-right' : 'text-left'
                                  }`}
                                >
                                  {header}
                                </th>
                              );
                            })}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {previewSlice.map((row, rowIdx) => (
                            <tr key={rowIdx} className="hover:bg-slate-50/80">
                              {row.slice(0, visibleHeaderCount).map((cell, colIdx) => {
                                const isNum = profile.columns[colIdx]?.kind === 'numerical';
                                const formatted = formatCellValue(cell);
                                return (
                                  <td
                                    key={colIdx}
                                    className={`py-2 px-3 whitespace-nowrap max-w-[200px] truncate ${
                                      isNum ? 'text-right font-mono tabular-nums' : 'text-slate-700'
                                    }`}
                                    title={formatted || 'Missing value'}
                                  >
                                    {formatted ? (
                                      formatted
                                    ) : (
                                      <span className="italic text-slate-400">null</span>
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Optional business goal field */}
                  <div>
                    <label
                      htmlFor="business-goal-input"
                      className="block text-sm font-medium text-[#0B132B]"
                    >
                      Optional business focus
                    </label>
                    <input
                      id="business-goal-input"
                      type="text"
                      value={businessGoal}
                      onChange={(e) => onBusinessGoalChange(e.target.value)}
                      maxLength={400}
                      placeholder="Leave blank for automatic discovery, or describe a goal (e.g., reduce churn, forecast quarterly revenue)"
                      className="mt-1.5 w-full h-10 px-3.5 text-sm text-[#0B132B] placeholder:text-slate-400 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#5642DE] focus:ring-2 focus:ring-[#5642DE]/15"
                    />
                  </div>
                </div>
              )}

              {/* Bottom CTA row (hidden while analyzing) */}
              {!isAnalyzing && (
                <div className="mt-6 pt-5 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <p className="text-xs text-slate-500">
                    {profile
                      ? 'File validated. Only summary statistics and up to 6 truncated sample rows are sent for AI advice.'
                      : 'Upload a CSV or Excel file to enable dataset profiling and AI analysis.'}
                  </p>
                  <button
                    type="button"
                    onClick={onAnalyze}
                    disabled={!profile || isParsing}
                    className="inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-semibold text-white bg-[#0F1D40] rounded-lg hover:bg-[#1B2D5B] disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5642DE]"
                  >
                    <span>Analyse My Dataset</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section id="workflow" className="scroll-section border-b border-slate-200 bg-[#F8FAFC]">
          <div className="max-w-5xl mx-auto px-4 sm:px-8 py-14 lg:py-16">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0B132B]">
              How it works
            </h2>
            <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-10">
              <div className="pt-4 border-t border-slate-300">
                <p className="font-mono text-xs font-medium text-[#5642DE] tabular-nums">01</p>
                <h3 className="mt-2 text-base font-semibold text-[#0B132B]">
                  Upload and validate
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Drop any CSV, XLSX, or XLS spreadsheet up to 50 MB. Multi-sheet Excel workbooks
                  let you pick the exact worksheet you want to inspect.
                </p>
              </div>
              <div className="pt-4 border-t border-slate-300">
                <p className="font-mono text-xs font-medium text-[#5642DE] tabular-nums">02</p>
                <h3 className="mt-2 text-base font-semibold text-[#0B132B]">
                  Automatic data profiling
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Real file parsing computes exact row and column counts, data types, quantiles,
                  skewness, pairwise correlations, duplicate rows, and outlier bounds.
                </p>
              </div>
              <div className="pt-4 border-t border-slate-300">
                <p className="font-mono text-xs font-medium text-[#5642DE] tabular-nums">03</p>
                <h3 className="mt-2 text-base font-semibold text-[#0B132B]">
                  Dynamic AI advisory
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">
                  Your verified profile powers dynamic algorithm rankings, best-model comparisons,
                  plain-language statistical guidance, and exportable PDF, Markdown, or JSON reports.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Report Sections Overview */}
        <section id="sections" className="scroll-section bg-white">
          <div className="max-w-5xl mx-auto px-4 sm:px-8 py-14 lg:py-16">
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0B132B]">
              Eight sections generated for every dataset
            </h2>
            <p className="mt-2 text-sm text-slate-600 max-w-2xl">
              Every recommendation adapts to the uploaded file rather than a fixed checklist of models.
            </p>
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-7">
              {REPORT_SECTIONS.map((item) => (
                <div key={item.index} className="pt-4 border-t border-slate-200">
                  <p className="font-mono text-xs text-slate-500 tabular-nums">{item.index}</p>
                  <h3 className="mt-1.5 text-[15px] font-semibold text-[#0B132B]">{item.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{item.summary}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-[#F8FAFC]">
        <div className="max-w-6xl mx-auto px-4 sm:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-slate-500">
          <span>DataMind AI – Intelligent Data Analytics Advisor</span>
          <span>Entrepreneurship and Innovation Project</span>
        </div>
      </footer>
    </div>
  );
}
