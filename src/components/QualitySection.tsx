import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import type { CleaningStep, DatasetProfile, IssueSeverity } from '../types/analytics';
import { formatInteger, formatPercent } from '../utils/formatters';

interface QualitySectionProps {
  profile: DatasetProfile;
  narrative: string;
  cleaningSteps: CleaningStep[];
}

function severityLabel(severity: IssueSeverity) {
  if (severity === 'high') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-700 whitespace-nowrap">
        <AlertCircle className="w-3.5 h-3.5 shrink-0" />
        High
      </span>
    );
  }
  if (severity === 'medium') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 whitespace-nowrap">
        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
        Medium
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 whitespace-nowrap">
      <Info className="w-3.5 h-3.5 shrink-0" />
      Low
    </span>
  );
}

function priorityTextClass(priority: CleaningStep['priority']): string {
  if (priority === 'High') return 'text-red-700 font-medium';
  if (priority === 'Medium') return 'text-amber-700 font-medium';
  return 'text-slate-600 font-medium';
}

export function QualitySection({ profile, narrative, cleaningSteps }: QualitySectionProps) {
  const [severityFilter, setSeverityFilter] = useState<'all' | IssueSeverity>('all');

  const missingChartData = useMemo(
    () =>
      profile.columns
        .filter((col) => col.missingCount > 0)
        .sort((a, b) => b.missingPercent - a.missingPercent)
        .slice(0, 12)
        .map((col) => ({
          name: col.name,
          missingPercent: col.missingPercent,
          missingCount: col.missingCount,
        })),
    [profile.columns]
  );

  const counts = useMemo(
    () => ({
      high: profile.qualityIssues.filter((i) => i.severity === 'high').length,
      medium: profile.qualityIssues.filter((i) => i.severity === 'medium').length,
      low: profile.qualityIssues.filter((i) => i.severity === 'low').length,
    }),
    [profile.qualityIssues]
  );

  const filteredIssues = useMemo(
    () =>
      severityFilter === 'all'
        ? profile.qualityIssues
        : profile.qualityIssues.filter((issue) => issue.severity === severityFilter),
    [profile.qualityIssues, severityFilter]
  );

  return (
    <section id="quality" className="scroll-section space-y-6">
      <div>
        <p className="font-mono text-xs text-[#5642DE] tabular-nums">Section 02</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0B132B]">
          Data Quality Report
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600 max-w-3xl">{narrative}</p>
      </div>

      {/* Compact hairline-divided metrics strip */}
      <div className="bg-white border border-slate-200 rounded-xl grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
        <div className="p-5">
          <p className="text-xs text-slate-500">Missing Cells</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-[#0B132B] tabular-nums">
            {formatInteger(profile.missingCells)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {formatPercent(profile.missingCellsPercent)} of all cells
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Affected Columns</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-[#0B132B] tabular-nums">
            {formatInteger(profile.columnsWithMissing)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            of {formatInteger(profile.totalColumns)} columns
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Duplicate Rows</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-[#0B132B] tabular-nums">
            {formatInteger(profile.duplicateRows)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {formatPercent(profile.duplicateRowsPercent)} exact matches
          </p>
        </div>
        <div className="p-5">
          <p className="text-xs text-slate-500">Flagged Outliers</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-[#0B132B] tabular-nums">
            {formatInteger(profile.totalOutlierCells)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Tukey 1.5× IQR rule</p>
        </div>
        <div className="p-5 col-span-2 sm:col-span-1">
          <p className="text-xs text-slate-500">Format & Constant Flags</p>
          <p className="mt-1.5 font-mono text-xl font-semibold text-[#0B132B] tabular-nums">
            {formatInteger(profile.inconsistencyIssueCount + profile.constantColumnCount)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">Casing, space, mixed type</p>
        </div>
      </div>

      {/* Missing values chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h3 className="text-sm font-semibold text-[#0B132B]">Missing Values by Column</h3>
        {missingChartData.length === 0 ? (
          <div className="mt-4 flex items-center gap-2.5 text-sm text-green-700">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              No missing values were detected across all {formatInteger(profile.totalColumns)}{' '}
              columns.
            </span>
          </div>
        ) : (
          <>
            <p className="mt-0.5 text-xs text-slate-500">
              Percentage of missing records per column (up to 12 most affected)
            </p>
            <div
              className={`mt-4 w-full ${
                missingChartData.length <= 4
                  ? 'h-48'
                  : missingChartData.length <= 7
                    ? 'h-64'
                    : missingChartData.length <= 10
                      ? 'h-80'
                      : 'h-96'
              }`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={missingChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 28, bottom: 4, left: 10 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                  <XAxis
                    type="number"
                    domain={[0, (max: number) => Math.min(100, Math.max(10, Math.ceil(max / 5) * 5))]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fill: '#64748B', fontSize: 11 }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="name"
                    width={130}
                    tick={{ fill: '#334155', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(val: string) => (val.length > 18 ? `${val.slice(0, 17)}…` : val)}
                  />
                  <Tooltip
                    cursor={{ fill: '#F8FAFC' }}
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid #E2E8F0',
                      boxShadow: 'none',
                      fontSize: 12,
                    }}
                    formatter={(value, _name, item) => {
                      const rawCount = (item?.payload as { missingCount?: number })?.missingCount ?? 0;
                      return [
                        `${formatPercent(Number(value))} (${formatInteger(rawCount)} rows)`,
                        'Missing',
                      ];
                    }}
                  />
                  <Bar dataKey="missingPercent" fill="#0F1D40" radius={[0, 4, 4, 0]} barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </div>

      {/* Detected issues table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#0B132B]">Detected Data Issues</h3>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {profile.qualityIssues.length} automated diagnostic finding
              {profile.qualityIssues.length === 1 ? '' : 's'}
            </p>
          </div>
          {profile.qualityIssues.length > 0 && (
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              {(
                [
                  { id: 'all', label: `All (${profile.qualityIssues.length})` },
                  { id: 'high', label: `High (${counts.high})` },
                  { id: 'medium', label: `Medium (${counts.medium})` },
                  { id: 'low', label: `Low (${counts.low})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSeverityFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    severityFilter === tab.id
                      ? 'bg-white text-[#0B132B] shadow-2xs'
                      : 'text-slate-600 hover:text-[#0B132B]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {filteredIssues.length === 0 ? (
          <div className="py-10 px-6 text-center text-sm text-slate-500">
            {profile.qualityIssues.length === 0
              ? 'No missing values, duplicates, outliers, or formatting inconsistencies were detected.'
              : 'No findings match the selected severity level.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-slate-600">
                  <th className="py-3 px-5 whitespace-nowrap">Severity</th>
                  <th className="py-3 px-4 whitespace-nowrap">Category</th>
                  <th className="py-3 px-4 whitespace-nowrap">Column</th>
                  <th className="py-3 px-5">Observation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredIssues.map((issue) => (
                  <tr key={issue.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-5">{severityLabel(issue.severity)}</td>
                    <td className="py-3 px-4 font-medium text-[#0B132B] whitespace-nowrap">
                      {issue.category}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                      {issue.column ?? 'Dataset-wide'}
                    </td>
                    <td className="py-3 px-5 text-slate-600 leading-relaxed tabular-nums">
                      {issue.description}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Cleaning & preprocessing roadmap */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-[#0B132B]">
            Recommended Cleaning & Preprocessing Steps
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Ordered preparation sequence derived from your dataset&apos;s observed quality profile
          </p>
        </div>
        <ol className="divide-y divide-slate-200">
          {cleaningSteps.map((step) => (
            <li key={`${step.stepNumber}-${step.title}`} className="px-6 py-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h4 className="text-sm font-semibold text-[#0B132B]">
                  <span className="font-mono text-xs text-[#5642DE] mr-2 tabular-nums">
                    {String(step.stepNumber).padStart(2, '0')}.
                  </span>
                  {step.title}
                </h4>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className={priorityTextClass(step.priority)}>
                    {step.priority} priority
                  </span>
                  {step.affectedColumns.length > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-600">
                        {step.affectedColumns.join(', ')}
                      </span>
                    </>
                  )}
                </div>
              </div>
              <p className="mt-1.5 text-sm text-slate-700 leading-relaxed">{step.action}</p>
              <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                Why it matters: {step.rationale}
              </p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
