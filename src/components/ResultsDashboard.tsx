import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Award,
  BarChart3,
  Briefcase,
  CheckCircle2,
  ChevronDown,
  Download,
  FileCode2,
  FileText,
  Layers,
  Menu,
  RotateCcw,
  ShieldCheck,
  Sigma,
  Target,
  X,
} from 'lucide-react';
import type { AdvisoryReport, DatasetProfile, ReportSectionId } from '../types/analytics';
import {
  formatBytes,
  formatInteger,
  formatPercent,
  formatTimestamp,
} from '../utils/formatters';
import {
  downloadJsonReport,
  downloadMarkdownReport,
  downloadPdfReport,
} from '../utils/reportExporter';
import {
  AlgorithmsSection,
  BestAlgorithmSection,
  BusinessSection,
  LimitationsSection,
  ObjectivesSection,
  StatisticsSection,
} from './AdvisorySections';
import { BrandMark } from './BrandMark';
import { OverviewSection } from './OverviewSection';
import { QualitySection } from './QualitySection';

interface ResultsDashboardProps {
  profile: DatasetProfile;
  report: AdvisoryReport;
  businessGoal: string;
  onAnalyzeAnother: () => void;
  onSheetChangeAndReanalyze: (sheetName: string) => void;
}

const NAV_ITEMS: Array<{
  id: ReportSectionId;
  label: string;
  icon: typeof BarChart3;
}> = [
  { id: 'overview', label: 'Dataset Overview', icon: BarChart3 },
  { id: 'quality', label: 'Data Quality Report', icon: ShieldCheck },
  { id: 'objectives', label: 'Analytical Objectives', icon: Target },
  { id: 'algorithms', label: 'Recommended Algorithms', icon: Layers },
  { id: 'best-algorithm', label: 'Best Algorithm', icon: Award },
  { id: 'statistics', label: 'Statistical Techniques', icon: Sigma },
  { id: 'business', label: 'Business Applications', icon: Briefcase },
  { id: 'limitations', label: 'Limitations & Suggestions', icon: AlertCircle },
];

export function ResultsDashboard({
  profile,
  report,
  businessGoal,
  onAnalyzeAnother,
  onSheetChangeAndReanalyze,
}: ResultsDashboardProps) {
  const [activeSection, setActiveSection] = useState<ReportSectionId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [showSuccessBanner, setShowSuccessBanner] = useState(true);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [selectedObjectiveId, setSelectedObjectiveId] = useState<string>('all');

  const exportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setSelectedObjectiveId('all');
    setShowSuccessBanner(true);
  }, [report.generatedAt]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(event.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setExportMenuOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  useEffect(() => {
    const elements = NAV_ITEMS.map((item) => document.getElementById(item.id)).filter(
      (el): el is HTMLElement => el !== null
    );
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          setActiveSection(visible[0].target.id as ReportSectionId);
        }
      },
      { rootMargin: '-20% 0px -65% 0px', threshold: 0 }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  const jumpToSection = (id: ReportSectionId) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleInspectAlgorithms = (objectiveId: string) => {
    setSelectedObjectiveId(objectiveId);
    jumpToSection('algorithms');
  };

  const handleExport = (format: 'pdf' | 'md' | 'json') => {
    setExportMenuOpen(false);
    try {
      if (format === 'pdf') {
        downloadPdfReport(profile, report);
        setExportNotice('PDF report downloaded.');
      } else if (format === 'md') {
        downloadMarkdownReport(profile, report);
        setExportNotice('Markdown report downloaded.');
      } else {
        downloadJsonReport(profile, report);
        setExportNotice('JSON report downloaded.');
      }
      window.setTimeout(() => setExportNotice(null), 4000);
    } catch {
      setExportNotice('Unable to generate the download. Please try another format.');
    }
  };

  const columnMixSummary = [
    `${profile.numericalCount} numerical`,
    `${profile.categoricalCount} categorical`,
    profile.datetimeCount > 0 ? `${profile.datetimeCount} date` : null,
    profile.booleanCount > 0 ? `${profile.booleanCount} boolean` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const sidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-14 lg:h-16 px-5 border-b border-slate-200 flex items-center justify-between">
        <button
          type="button"
          onClick={() => jumpToSection('overview')}
          className="inline-flex items-center gap-2.5 text-[16px] font-bold tracking-tight text-[#0B132B] whitespace-nowrap shrink-0"
        >
          <BrandMark className="w-6 h-6 shrink-0" />
          <span>DataMind AI</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-slate-600 hover:text-[#0B132B] rounded-lg"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="px-5 py-4 border-b border-slate-200">
        <p className="text-xs text-slate-500">Active dataset</p>
        <p className="mt-1 text-sm font-semibold text-[#0B132B] truncate" title={profile.fileName}>
          {profile.fileName}
        </p>
        <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
          {formatInteger(profile.totalRows)} rows · {formatInteger(profile.totalColumns)} cols ·{' '}
          {formatBytes(profile.fileSizeBytes)}
        </p>
        {profile.sheetNames.length > 1 && (
          <label className="mt-3 block">
            <span className="block text-[11px] text-slate-500 mb-1">Worksheet</span>
            <select
              value={profile.activeSheet ?? profile.sheetNames[0]}
              onChange={(e) => {
                setMobileMenuOpen(false);
                onSheetChangeAndReanalyze(e.target.value);
              }}
              className="w-full h-8 px-2 text-xs text-[#0B132B] bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#5642DE]"
            >
              {profile.sheetNames.map((sheet) => (
                <option key={sheet} value={sheet}>
                  {sheet}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <nav aria-label="Report sections" className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => jumpToSection(item.id)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-[13px] font-medium rounded-lg text-left transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#F7F5FF] text-[#4330C4]'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-[#0B132B]'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${active ? 'text-[#5642DE]' : 'text-slate-400'}`}
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-slate-200">
        <button
          type="button"
          onClick={onAnalyzeAnother}
          className="w-full inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0B132B] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Analyse Another Dataset</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0B132B]">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-slate-200 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#080E21]/40"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-white h-full border-r border-slate-200">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main workspace column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Contextual top workspace bar */}
        <header className="sticky top-0 z-20 h-14 lg:h-16 bg-white border-b border-slate-200 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open report navigation"
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-[#0B132B] rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-500 whitespace-nowrap shrink-0 hidden sm:inline">
                Advisory Report
              </span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-[#0B132B] truncate">{profile.fileName}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div ref={exportRef} className="relative">
              <button
                type="button"
                onClick={() => setExportMenuOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={exportMenuOpen}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-white bg-[#0F1D40] rounded-lg hover:bg-[#1B2D5B] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5642DE]"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>Download Report</span>
                <ChevronDown className="w-3.5 h-3.5 shrink-0 opacity-80" />
              </button>

              {exportMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-1.5 w-56 bg-white border border-slate-200 rounded-lg py-1 z-30 shadow-md"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExport('pdf')}
                    className="w-full px-3.5 py-2.5 text-left text-xs hover:bg-slate-50 flex items-center gap-2.5 text-[#0B132B]"
                  >
                    <FileText className="w-4 h-4 text-[#5642DE] shrink-0" />
                    <span>
                      <strong className="block font-medium">PDF Report (.pdf)</strong>
                      <span className="text-slate-500">Formatted for printing & sharing</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExport('md')}
                    className="w-full px-3.5 py-2.5 text-left text-xs hover:bg-slate-50 flex items-center gap-2.5 text-[#0B132B]"
                  >
                    <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>
                      <strong className="block font-medium">Markdown (.md)</strong>
                      <span className="text-slate-500">Editable document tables</span>
                    </span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => handleExport('json')}
                    className="w-full px-3.5 py-2.5 text-left text-xs hover:bg-slate-50 flex items-center gap-2.5 text-[#0B132B]"
                  >
                    <FileCode2 className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>
                      <strong className="block font-medium">Structured Data (.json)</strong>
                      <span className="text-slate-500">Full profile and recommendations</span>
                    </span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onAnalyzeAnother}
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-medium text-[#0B132B] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>New Dataset</span>
            </button>
          </div>
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-8 py-8 space-y-12">
          {/* Status feedback banners */}
          {showSuccessBanner && (
            <div
              role="status"
              className="flex items-start justify-between gap-3 bg-white border border-green-200 rounded-lg px-4 py-3 text-sm text-green-800"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-green-700" />
                <p className="tabular-nums">
                  Analysis complete for <strong className="font-semibold">{profile.fileName}</strong>
                  {' — '}
                  {formatInteger(profile.profiledRows)} rows and{' '}
                  {formatInteger(profile.totalColumns)} columns evaluated across{' '}
                  {report.analyticalObjectives.length} analytical objective
                  {report.analyticalObjectives.length === 1 ? '' : 's'}.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSuccessBanner(false)}
                aria-label="Dismiss success notice"
                className="p-1 text-green-700 hover:text-green-900 rounded shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {exportNotice && (
            <div
              role="status"
              className="bg-[#F7F5FF] border border-[#CFC7FB] rounded-lg px-4 py-2.5 text-xs font-medium text-[#4330C4]"
            >
              {exportNotice}
            </div>
          )}

          {/* Executive Summary Header + Full-Width 4-Column KPI Strip */}
          <div className="space-y-6">
            <div>
              <p className="text-xs text-slate-500">
                <span className="font-medium text-[#5642DE]">{report.inferredDomain}</span>
                <span aria-hidden="true"> · </span>
                <span>{profile.fileFormat.toUpperCase()}</span>
                {profile.activeSheet && (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span>Sheet: {profile.activeSheet}</span>
                  </>
                )}
                <span aria-hidden="true"> · </span>
                <span>Generated {formatTimestamp(report.generatedAt)}</span>
              </p>
              <h1 className="mt-2 text-2xl sm:text-3xl font-bold tracking-tight text-[#0B132B] text-balance">
                {profile.fileName}
              </h1>
              <p className="mt-3 text-[15px] leading-relaxed text-slate-700 max-w-4xl">
                {report.datasetSummary}
              </p>
              <p className="mt-2 text-sm text-slate-600 max-w-4xl">
                <span className="font-medium text-[#0B132B]">Readiness: </span>
                {report.readinessAssessment}
              </p>
              {businessGoal.trim() && (
                <p className="mt-2 text-xs text-slate-500">
                  Requested focus: <span className="text-slate-700">{businessGoal.trim()}</span>
                </p>
              )}
            </div>

            {profile.isTruncated && (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-4 py-2.5 tabular-nums">
                Note: This file contains {formatInteger(profile.totalRows)} total rows. Automated
                profiling statistics cover the first {formatInteger(profile.profiledRows)} rows.
              </p>
            )}

            <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
              <div className="p-5 sm:p-6">
                <p className="text-xs text-slate-500">Total Rows</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0B132B] tabular-nums">
                  {formatInteger(profile.totalRows)}
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {profile.isTruncated
                    ? `${formatInteger(profile.profiledRows)} profiled`
                    : 'All records profiled'}
                </p>
              </div>
              <div className="p-5 sm:p-6">
                <p className="text-xs text-slate-500">Total Columns</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0B132B] tabular-nums">
                  {formatInteger(profile.totalColumns)}
                </p>
                <p className="mt-1 text-xs text-slate-500 truncate" title={columnMixSummary}>
                  {columnMixSummary}
                </p>
              </div>
              <div className="p-5 sm:p-6">
                <p className="text-xs text-slate-500">Completeness</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0B132B] tabular-nums">
                  {formatPercent(profile.completenessPercent)}
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {formatInteger(profile.missingCells)} missing cell
                  {profile.missingCells === 1 ? '' : 's'}
                </p>
              </div>
              <div className="p-5 sm:p-6">
                <p className="text-xs text-slate-500">Duplicate Records</p>
                <p className="mt-1.5 font-mono text-2xl font-semibold text-[#0B132B] tabular-nums">
                  {formatInteger(profile.duplicateRows)}
                </p>
                <p className="mt-1 text-xs text-slate-500 tabular-nums">
                  {formatPercent(profile.duplicateRowsPercent)} of profiled rows
                </p>
              </div>
            </div>
          </div>

          <hr className="border-slate-200" />
          <OverviewSection profile={profile} />

          <hr className="border-slate-200" />
          <QualitySection
            profile={profile}
            narrative={report.dataQualityNarrative}
            cleaningSteps={report.cleaningSteps}
          />

          <hr className="border-slate-200" />
          <ObjectivesSection
            objectives={report.analyticalObjectives}
            onInspectAlgorithms={handleInspectAlgorithms}
          />

          <hr className="border-slate-200" />
          <AlgorithmsSection
            objectives={report.analyticalObjectives}
            algorithms={report.recommendedAlgorithms}
            selectedObjectiveId={selectedObjectiveId}
            onSelectObjectiveId={setSelectedObjectiveId}
          />

          <hr className="border-slate-200" />
          <BestAlgorithmSection bestAlgorithms={report.bestAlgorithms} />

          <hr className="border-slate-200" />
          <StatisticsSection techniques={report.statisticalTechniques} />

          <hr className="border-slate-200" />
          <BusinessSection
            summary={report.businessStrategySummary}
            applications={report.businessApplications}
          />

          <hr className="border-slate-200" />
          <LimitationsSection
            limitations={report.limitations}
            suggestions={report.suggestions}
          />

          <footer className="pt-8 pb-6 border-t border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
            <span>DataMind AI – Intelligent Data Analytics Advisor</span>
            <div className="flex flex-wrap items-center gap-5">
              <button
                type="button"
                onClick={() => handleExport('pdf')}
                className="text-slate-700 hover:text-[#0B132B] font-medium"
              >
                Download PDF
              </button>
              <button
                type="button"
                onClick={onAnalyzeAnother}
                className="text-slate-700 hover:text-[#0B132B] font-medium"
              >
                Analyse Another Dataset
              </button>
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="text-slate-600 hover:text-[#0B132B]"
              >
                Back to top
              </button>
            </div>
          </footer>
        </main>
      </div>
    </div>
  );
}
