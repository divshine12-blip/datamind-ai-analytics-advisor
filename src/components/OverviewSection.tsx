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
import { ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import type { ColumnKind, DatasetProfile } from '../types/analytics';
import {
  columnKindLabel,
  formatCellValue,
  formatInteger,
  formatNumber,
  formatPercent,
} from '../utils/formatters';

interface OverviewSectionProps {
  profile: DatasetProfile;
}

type OverviewTab = 'schema' | 'preview' | 'correlations';
type SortField = 'index' | 'name' | 'missingPercent' | 'uniqueCount';

const PAGE_SIZE = 15;

export function OverviewSection({ profile }: OverviewSectionProps) {
  const [activeTab, setActiveTab] = useState<OverviewTab>('schema');
  const [schemaQuery, setSchemaQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | ColumnKind>('all');
  const [sortField, setSortField] = useState<SortField>('index');
  const [sortAsc, setSortAsc] = useState(true);

  const [previewQuery, setPreviewQuery] = useState('');
  const [previewPage, setPreviewPage] = useState(1);

  const chartableColumns = useMemo(
    () =>
      profile.columns.filter(
        (col) =>
          (col.kind === 'numerical' && col.numericStats && col.numericStats.histogram.length > 0) ||
          ((col.kind === 'categorical' || col.kind === 'boolean') && col.topCategories.length > 0)
      ),
    [profile.columns]
  );

  const [selectedColumnName, setSelectedColumnName] = useState<string>(
    () => chartableColumns[0]?.name ?? ''
  );

  const selectedColumn = useMemo(
    () =>
      chartableColumns.find((col) => col.name === selectedColumnName) ??
      chartableColumns[0] ??
      null,
    [chartableColumns, selectedColumnName]
  );

  const typeChartData = useMemo(() => {
    const entries = [
      { type: 'Numerical', count: profile.numericalCount },
      { type: 'Categorical', count: profile.categoricalCount },
      { type: 'Date / Time', count: profile.datetimeCount },
      { type: 'Boolean', count: profile.booleanCount },
      { type: 'Identifier', count: profile.identifierCount },
      { type: 'Free Text', count: profile.textCount },
    ];
    return entries.filter((entry) => entry.count > 0);
  }, [profile]);

  const filteredColumns = useMemo(() => {
    const q = schemaQuery.trim().toLowerCase();
    const list = profile.columns.filter((col) => {
      if (kindFilter !== 'all' && col.kind !== kindFilter) return false;
      if (q && !col.name.toLowerCase().includes(q)) return false;
      return true;
    });

    return [...list].sort((a, b) => {
      let diff = 0;
      if (sortField === 'index') diff = a.index - b.index;
      else if (sortField === 'name') diff = a.name.localeCompare(b.name);
      else if (sortField === 'missingPercent') diff = a.missingPercent - b.missingPercent;
      else if (sortField === 'uniqueCount') diff = a.uniqueCount - b.uniqueCount;
      return sortAsc ? diff : -diff;
    });
  }, [profile.columns, schemaQuery, kindFilter, sortField, sortAsc]);

  const filteredPreviewRows = useMemo(() => {
    const q = previewQuery.trim().toLowerCase();
    const indexed = profile.previewRows.map((row, idx) => ({ rowNumber: idx + 1, cells: row }));
    if (!q) return indexed;
    return indexed.filter(({ cells }) =>
      cells.some((cell) => cell !== null && String(cell).toLowerCase().includes(q))
    );
  }, [profile.previewRows, previewQuery]);

  const totalPreviewPages = Math.max(1, Math.ceil(filteredPreviewRows.length / PAGE_SIZE));
  const safePage = Math.min(previewPage, totalPreviewPages);
  const visiblePreviewRows = filteredPreviewRows.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((prev) => !prev);
    } else {
      setSortField(field);
      setSortAsc(field === 'index' || field === 'name');
    }
  };

  return (
    <section id="overview" className="scroll-section space-y-6">
      <div>
        <p className="font-mono text-xs text-[#5642DE] tabular-nums">Section 01</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0B132B]">Dataset Overview</h2>
        <p className="mt-1 text-sm text-slate-600">
          Verified structural profile computed directly from your uploaded file
          {profile.activeSheet ? ` (worksheet "${profile.activeSheet}")` : ''}.
        </p>
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <h3 className="text-sm font-semibold text-[#0B132B]">Column Type Composition</h3>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {formatInteger(profile.totalColumns)} total columns classified by observed values
          </p>
          <div className="mt-5 h-60 w-full flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={typeChartData}
                layout="vertical"
                margin={{ top: 4, right: 20, bottom: 4, left: 8 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="type"
                  width={84}
                  tick={{ fill: '#334155', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: '#F8FAFC' }}
                  contentStyle={{
                    borderRadius: 8,
                    border: '1px solid #E2E8F0',
                    boxShadow: 'none',
                    fontSize: 12,
                    color: '#0B132B',
                  }}
                  formatter={(value) => [`${formatInteger(Number(value))} columns`, 'Count']}
                />
                <Bar dataKey="count" fill="#0F1D40" radius={[0, 4, 4, 0]} barSize={20} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[#0B132B]">Column Distribution Explorer</h3>
              <p className="mt-0.5 text-xs text-slate-500 truncate">
                {selectedColumn
                  ? selectedColumn.kind === 'numerical'
                    ? 'Binned frequency histogram across non-missing values'
                    : `Top ${Math.min(8, selectedColumn.topCategories.length)} most frequent categories`
                  : 'No numerical or categorical columns available to plot'}
              </p>
            </div>
            {chartableColumns.length > 0 && (
              <label className="shrink-0">
                <span className="sr-only">Select column to visualize</span>
                <select
                  value={selectedColumn?.name ?? ''}
                  onChange={(e) => setSelectedColumnName(e.target.value)}
                  className="h-9 max-w-[230px] px-2.5 text-xs font-medium text-[#0B132B] bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#5642DE]"
                >
                  {chartableColumns.map((col) => (
                    <option key={col.name} value={col.name}>
                      {col.name} ({columnKindLabel(col.kind)})
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {selectedColumn?.kind === 'numerical' && selectedColumn.numericStats ? (
            <>
              <div className="mt-4 h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={selectedColumn.numericStats.histogram}
                    margin={{ top: 4, right: 12, bottom: 20, left: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E2E8F0" />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: '#64748B', fontSize: 10 }}
                      angle={-22}
                      textAnchor="end"
                      interval={0}
                      height={42}
                      axisLine={{ stroke: '#E2E8F0' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: '#64748B', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                      width={40}
                    />
                    <Tooltip
                      cursor={{ fill: '#F7F5FF' }}
                      contentStyle={{
                        borderRadius: 8,
                        border: '1px solid #E2E8F0',
                        boxShadow: 'none',
                        fontSize: 12,
                      }}
                      formatter={(value) => [`${formatInteger(Number(value))} rows`, 'Frequency']}
                    />
                    <Bar dataKey="count" fill="#5642DE" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 pt-3.5 border-t border-slate-200 grid grid-cols-3 sm:grid-cols-6 gap-3 text-xs tabular-nums">
                <div>
                  <span className="block text-slate-500">Min</span>
                  <span className="font-mono font-medium text-[#0B132B]">
                    {formatNumber(selectedColumn.numericStats.min)}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500">Median</span>
                  <span className="font-mono font-medium text-[#0B132B]">
                    {formatNumber(selectedColumn.numericStats.median)}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500">Mean</span>
                  <span className="font-mono font-medium text-[#0B132B]">
                    {formatNumber(selectedColumn.numericStats.mean)}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500">Std Dev</span>
                  <span className="font-mono font-medium text-[#0B132B]">
                    {formatNumber(selectedColumn.numericStats.stdDev)}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500">Max</span>
                  <span className="font-mono font-medium text-[#0B132B]">
                    {formatNumber(selectedColumn.numericStats.max)}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-500">Skewness</span>
                  <span className="font-mono font-medium text-[#0B132B]">
                    {selectedColumn.numericStats.skewness.toFixed(2)}
                  </span>
                </div>
              </div>
            </>
          ) : selectedColumn && selectedColumn.topCategories.length > 0 ? (
            <div className="mt-4 h-60 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={selectedColumn.topCategories.slice(0, 8)}
                  layout="vertical"
                  margin={{ top: 4, right: 20, bottom: 4, left: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fill: '#64748B', fontSize: 11 }}
                    axisLine={{ stroke: '#E2E8F0' }}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="value"
                    width={118}
                    tick={{ fill: '#334155', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(val: string) => (val.length > 16 ? `${val.slice(0, 15)}…` : val)}
                  />
                  <Tooltip
                    cursor={{ fill: '#F7F5FF' }}
                    contentStyle={{
                      borderRadius: 8,
                      border: '1px solid #E2E8F0',
                      boxShadow: 'none',
                      fontSize: 12,
                    }}
                    formatter={(value) => [`${formatInteger(Number(value))} rows`, 'Count']}
                  />
                  <Bar dataKey="count" fill="#5642DE" radius={[0, 4, 4, 0]} barSize={18} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="mt-6 py-12 text-center text-sm text-slate-500">
              No plottable columns detected in this dataset.
            </div>
          )}
        </div>
      </div>

      {/* Tabbed Data Explorer Panel */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div
            role="tablist"
            aria-label="Dataset tables"
            className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'schema'}
              onClick={() => setActiveTab('schema')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'schema'
                  ? 'bg-white text-[#0B132B] shadow-2xs'
                  : 'text-slate-600 hover:text-[#0B132B]'
              }`}
            >
              Column Schema ({profile.totalColumns})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'preview'}
              onClick={() => setActiveTab('preview')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'preview'
                  ? 'bg-white text-[#0B132B] shadow-2xs'
                  : 'text-slate-600 hover:text-[#0B132B]'
              }`}
            >
              Data Preview ({profile.previewRows.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'correlations'}
              onClick={() => setActiveTab('correlations')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === 'correlations'
                  ? 'bg-white text-[#0B132B] shadow-2xs'
                  : 'text-slate-600 hover:text-[#0B132B]'
              }`}
            >
              Correlations ({profile.correlations.length})
            </button>
          </div>

          {activeTab === 'schema' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="search"
                  value={schemaQuery}
                  onChange={(e) => setSchemaQuery(e.target.value)}
                  placeholder="Filter columns..."
                  aria-label="Filter columns by name"
                  className="h-9 pl-8 pr-3 w-48 text-xs text-[#0B132B] placeholder:text-slate-400 border border-slate-300 rounded-lg focus:outline-none focus:border-[#5642DE]"
                />
              </div>
              <select
                value={kindFilter}
                onChange={(e) => setKindFilter(e.target.value as 'all' | ColumnKind)}
                aria-label="Filter columns by data type"
                className="h-9 px-2.5 text-xs text-[#0B132B] bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#5642DE]"
              >
                <option value="all">All types</option>
                <option value="numerical">Numerical</option>
                <option value="categorical">Categorical</option>
                <option value="datetime">Date / Time</option>
                <option value="boolean">Boolean</option>
                <option value="identifier">Identifier</option>
                <option value="text">Free Text</option>
              </select>
            </div>
          )}

          {activeTab === 'preview' && (
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={previewQuery}
                onChange={(e) => {
                  setPreviewQuery(e.target.value);
                  setPreviewPage(1);
                }}
                placeholder="Search preview rows..."
                aria-label="Search data preview rows"
                className="h-9 pl-8 pr-3 w-56 text-xs text-[#0B132B] placeholder:text-slate-400 border border-slate-300 rounded-lg focus:outline-none focus:border-[#5642DE]"
              />
            </div>
          )}
        </div>

        {activeTab === 'schema' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-slate-600">
                  <th className="py-3 px-5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('name')}
                      className="inline-flex items-center gap-1 hover:text-[#0B132B]"
                    >
                      <span>Column</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 whitespace-nowrap">Detected Type</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Non-Null</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('missingPercent')}
                      className="inline-flex items-center gap-1 hover:text-[#0B132B]"
                    >
                      <span>Missing</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleSort('uniqueCount')}
                      className="inline-flex items-center gap-1 hover:text-[#0B132B]"
                    >
                      <span>Unique</span>
                      <ArrowUpDown className="w-3 h-3" />
                    </button>
                  </th>
                  <th className="py-3 px-5 whitespace-nowrap">Key Statistics / Sample Values</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {filteredColumns.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 px-5 text-center text-sm text-slate-500">
                      No columns match your current filter.
                    </td>
                  </tr>
                ) : (
                  filteredColumns.map((col) => {
                    const summary = col.numericStats
                      ? `Min ${formatNumber(col.numericStats.min)} · Median ${formatNumber(
                          col.numericStats.median
                        )} · Mean ${formatNumber(col.numericStats.mean)} · Max ${formatNumber(
                          col.numericStats.max
                        )}`
                      : col.dateStats
                        ? `${col.dateStats.minDate} to ${col.dateStats.maxDate} · ${col.dateStats.estimatedCadence}`
                        : col.sampleValues.length > 0
                          ? col.sampleValues.slice(0, 4).join(', ')
                          : 'All values missing';

                    return (
                      <tr key={col.name} className="hover:bg-slate-50/70">
                        <td className="py-3 px-5 font-medium text-[#0B132B] whitespace-nowrap">
                          {col.name}
                        </td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                          {columnKindLabel(col.kind)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {formatInteger(col.nonNullCount)}
                        </td>
                        <td
                          className={`py-3 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap ${
                            col.missingPercent >= 20
                              ? 'text-red-700 font-medium'
                              : col.missingPercent > 0
                                ? 'text-amber-700'
                                : 'text-slate-500'
                          }`}
                        >
                          {formatInteger(col.missingCount)} ({formatPercent(col.missingPercent)})
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                          {formatInteger(col.uniqueCount)}
                        </td>
                        <td
                          className="py-3 px-5 text-xs text-slate-600 max-w-md truncate tabular-nums"
                          title={summary}
                        >
                          {summary}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'preview' && (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFC] text-slate-600">
                    <th className="py-2.5 px-4 text-right font-mono font-medium w-12">#</th>
                    {profile.headers.map((header, idx) => {
                      const isNum = profile.columns[idx]?.kind === 'numerical';
                      return (
                        <th
                          key={header}
                          className={`py-2.5 px-3.5 font-semibold whitespace-nowrap ${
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
                  {visiblePreviewRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={profile.headers.length + 1}
                        className="py-10 px-5 text-center text-sm text-slate-500"
                      >
                        No preview rows match your search term.
                      </td>
                    </tr>
                  ) : (
                    visiblePreviewRows.map(({ rowNumber, cells }) => (
                      <tr key={rowNumber} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-4 text-right font-mono text-slate-400 tabular-nums">
                          {rowNumber}
                        </td>
                        {cells.map((cell, colIdx) => {
                          const isNum = profile.columns[colIdx]?.kind === 'numerical';
                          const text = formatCellValue(cell);
                          return (
                            <td
                              key={colIdx}
                              title={text || 'Missing value'}
                              className={`py-2.5 px-3.5 whitespace-nowrap max-w-[220px] truncate ${
                                isNum
                                  ? 'text-right font-mono text-slate-800 tabular-nums'
                                  : 'text-slate-700'
                              }`}
                            >
                              {text ? text : <span className="italic text-slate-400">null</span>}
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="px-5 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600 tabular-nums">
              <span>
                Showing {filteredPreviewRows.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1}–
                {Math.min(safePage * PAGE_SIZE, filteredPreviewRows.length)} of{' '}
                {filteredPreviewRows.length} preview rows (file total:{' '}
                {formatInteger(profile.totalRows)})
              </span>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPreviewPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous preview page"
                  className="p-1.5 rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 font-mono">
                  {safePage} / {totalPreviewPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPreviewPages}
                  onClick={() => setPreviewPage((p) => Math.min(totalPreviewPages, p + 1))}
                  aria-label="Next preview page"
                  className="p-1.5 rounded-md border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </>
        )}

        {activeTab === 'correlations' && (
          <div>
            {profile.correlations.length === 0 ? (
              <div className="py-12 px-6 text-center text-sm text-slate-500">
                No notable linear correlations (|r| ≥ 0.15) were found among numerical columns.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="border-b border-slate-200 bg-[#F8FAFC] text-xs font-semibold text-slate-600">
                      <th className="py-3 px-5">Feature Pair</th>
                      <th className="py-3 px-4 text-right">Pearson r</th>
                      <th className="py-3 px-4 w-52">Direction & Strength</th>
                      <th className="py-3 px-4">Relationship</th>
                      <th className="py-3 px-5 text-right">Paired Rows</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {profile.correlations.map((pair) => {
                      const abs = Math.abs(pair.coefficient);
                      const positive = pair.coefficient >= 0;
                      const strength =
                        abs >= 0.7 ? 'Strong' : abs >= 0.4 ? 'Moderate' : 'Weak';
                      const barWidth = Math.max(2, Math.round(abs * 100));

                      return (
                        <tr
                          key={`${pair.columnA}-${pair.columnB}`}
                          className="hover:bg-slate-50/70"
                        >
                          <td className="py-3 px-5 font-medium text-[#0B132B]">
                            {pair.columnA}{' '}
                            <span className="text-slate-400 font-normal">vs</span> {pair.columnB}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-[#0B132B]">
                            {positive ? '+' : ''}
                            {pair.coefficient.toFixed(3)}
                          </td>
                          <td className="py-3 px-4">
                            <svg
                              viewBox="0 0 100 8"
                              preserveAspectRatio="none"
                              className="h-2 w-full rounded-sm block"
                              aria-hidden="true"
                            >
                              <rect x="0" y="0" width="100" height="8" rx="2" fill="#F1F5F9" />
                              <rect
                                x="0"
                                y="0"
                                width={barWidth}
                                height="8"
                                rx="2"
                                fill={positive ? '#0F1D40' : '#5642DE'}
                              />
                            </svg>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {strength} {positive ? 'positive' : 'negative'}
                          </td>
                          <td className="py-3 px-5 text-right font-mono text-xs text-slate-500 tabular-nums">
                            {formatInteger(pair.sampleSize)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
