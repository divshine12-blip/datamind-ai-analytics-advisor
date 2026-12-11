import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowDownRight, ChevronDown, ChevronUp } from 'lucide-react';
import type {
  AlgorithmRecommendation,
  AnalyticalObjective,
  BestAlgorithmSelection,
  BusinessApplication,
  DatasetLimitation,
  ImprovementSuggestion,
  StatisticalTechnique,
} from '../types/analytics';

interface ObjectivesSectionProps {
  objectives: AnalyticalObjective[];
  onInspectAlgorithms: (objectiveId: string) => void;
}

export function ObjectivesSection({
  objectives,
  onInspectAlgorithms,
}: ObjectivesSectionProps) {
  return (
    <section id="objectives" className="scroll-section space-y-6">
      <div>
        <p className="font-mono text-xs text-[#5642DE] tabular-nums">Section 03</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0B132B]">
          Analytical Objectives
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Business problems inferred directly from your dataset&apos;s columns, data types, and
          target suitability.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        {objectives.map((obj, idx) => (
          <article key={obj.id} className="p-6">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">
                  <span className="font-mono text-[#5642DE] tabular-nums">
                    Objective {String(idx + 1).padStart(2, '0')}
                  </span>
                  <span aria-hidden="true"> · </span>
                  <span className="font-medium text-slate-700">{obj.problemType}</span>
                  <span aria-hidden="true"> · </span>
                  <span>{obj.learningParadigm}</span>
                </p>
                <h3 className="mt-1 text-lg font-semibold text-[#0B132B]">{obj.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-700 max-w-3xl">
                  {obj.businessQuestion}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onInspectAlgorithms(obj.id)}
                className="self-start inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0B132B] border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#5642DE]"
              >
                <span>View algorithms</span>
                <ArrowDownRight className="w-3.5 h-3.5 text-[#5642DE]" />
              </button>
            </div>

            <dl className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-3 gap-x-8 gap-y-4 text-xs">
              <div>
                <dt className="text-slate-500">Target Variable</dt>
                <dd className="mt-1 font-mono text-[13px] font-medium text-[#0B132B]">
                  {obj.targetVariable ?? 'None (unsupervised)'}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Evaluation Metrics</dt>
                <dd className="mt-1 text-slate-800 leading-relaxed">
                  {obj.primaryMetrics.join(' · ')}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Feasibility</dt>
                <dd className="mt-1 text-slate-700 leading-relaxed">{obj.feasibilityNote}</dd>
              </div>
              <div className="md:col-span-2">
                <dt className="text-slate-500">Candidate Input Variables</dt>
                <dd className="mt-1 font-mono text-slate-700 leading-relaxed">
                  {obj.inputVariables.length > 0
                    ? obj.inputVariables.join(', ')
                    : 'Derived features from dataset profiling'}
                </dd>
              </div>
              {obj.excludedVariables.length > 0 && (
                <div>
                  <dt className="text-slate-500">Excluded (ID / Constant / Leakage)</dt>
                  <dd className="mt-1 font-mono text-slate-500 leading-relaxed">
                    {obj.excludedVariables.join(', ')}
                  </dd>
                </div>
              )}
            </dl>
          </article>
        ))}
      </div>
    </section>
  );
}

interface AlgorithmsSectionProps {
  objectives: AnalyticalObjective[];
  algorithms: AlgorithmRecommendation[];
  selectedObjectiveId: string;
  onSelectObjectiveId: (id: string) => void;
}

type AlgoSort = 'rank' | 'suitability' | 'interpretability';

const INTERPRETABILITY_ORDER: Record<AlgorithmRecommendation['interpretability'], number> = {
  High: 0,
  Medium: 1,
  Low: 2,
};

export function AlgorithmsSection({
  objectives,
  algorithms,
  selectedObjectiveId,
  onSelectObjectiveId,
}: AlgorithmsSectionProps) {
  const [sortBy, setSortBy] = useState<AlgoSort>('rank');
  const [expandedKeys, setExpandedKeys] = useState<Set<string>>(() => new Set());

  const activeObjective =
    selectedObjectiveId === 'all'
      ? null
      : objectives.find((obj) => obj.id === selectedObjectiveId) ?? null;

  const visibleAlgorithms = useMemo(() => {
    const filtered = activeObjective
      ? algorithms.filter((a) => a.objectiveId === activeObjective.id)
      : algorithms;

    return [...filtered].sort((a, b) => {
      if (sortBy === 'suitability') return b.suitabilityScore - a.suitabilityScore;
      if (sortBy === 'interpretability') {
        const diff =
          INTERPRETABILITY_ORDER[a.interpretability] -
          INTERPRETABILITY_ORDER[b.interpretability];
        return diff !== 0 ? diff : b.suitabilityScore - a.suitabilityScore;
      }
      if (a.objectiveId !== b.objectiveId && !activeObjective) {
        const idxA = objectives.findIndex((o) => o.id === a.objectiveId);
        const idxB = objectives.findIndex((o) => o.id === b.objectiveId);
        if (idxA !== idxB) return idxA - idxB;
      }
      return a.rank - b.rank;
    });
  }, [algorithms, activeObjective, objectives, sortBy]);

  const chartData = useMemo(() => {
    const source = activeObjective
      ? visibleAlgorithms
      : [...algorithms].sort((a, b) => b.suitabilityScore - a.suitabilityScore).slice(0, 10);

    return source.map((item) => ({
      key: `${item.objectiveId}-${item.algorithmName}`,
      label: activeObjective
        ? item.algorithmName
        : `${item.algorithmName}`,
      objectiveTitle: item.objectiveTitle,
      suitabilityScore: item.suitabilityScore,
      rank: item.rank,
      family: item.family,
    }));
  }, [activeObjective, visibleAlgorithms, algorithms]);

  const toggleRow = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  return (
    <section id="algorithms" className="scroll-section space-y-6">
      <div>
        <p className="font-mono text-xs text-[#5642DE] tabular-nums">Section 04</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0B132B]">
          Recommended Algorithms
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Dynamically selected and ranked for your dataset&apos;s sample size, feature types,
          distributions, and analytical objectives.
        </p>
      </div>

      {/* Controls bar */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter algorithms by analytical objective"
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg self-start"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedObjectiveId === 'all'}
            onClick={() => onSelectObjectiveId('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              selectedObjectiveId === 'all'
                ? 'bg-white text-[#0B132B] shadow-2xs'
                : 'text-slate-600 hover:text-[#0B132B]'
            }`}
          >
            All Objectives ({algorithms.length})
          </button>
          {objectives.map((obj, idx) => (
            <button
              key={obj.id}
              type="button"
              role="tab"
              aria-selected={selectedObjectiveId === obj.id}
              onClick={() => onSelectObjectiveId(obj.id)}
              title={obj.title}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 max-w-[200px] truncate ${
                selectedObjectiveId === obj.id
                  ? 'bg-white text-[#0B132B] shadow-2xs'
                  : 'text-slate-600 hover:text-[#0B132B]'
              }`}
            >
              {idx + 1}. {obj.problemType}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs text-slate-600 self-start lg:self-auto shrink-0">
          <span className="whitespace-nowrap">Sort by</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as AlgoSort)}
            className="h-9 px-2.5 text-xs font-medium text-[#0B132B] bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#5642DE]"
          >
            <option value="rank">Recommended rank</option>
            <option value="suitability">Relative fit (high to low)</option>
            <option value="interpretability">Interpretability (high to low)</option>
          </select>
        </label>
      </div>

      {/* Relative Suitability Comparison Chart */}
      {chartData.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#0B132B]">
              Relative Suitability Comparison
              {activeObjective ? ` — ${activeObjective.title}` : ' (Top Candidates)'}
            </h3>
            <p className="text-xs text-slate-500">
              AI-assessed qualitative fit index (0–100) · Purple highlights rank #1 picks
            </p>
          </div>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 28, bottom: 4, left: 10 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#E2E8F0" />
                <XAxis
                  type="number"
                  domain={[0, 100]}
                  tick={{ fill: '#64748B', fontSize: 11 }}
                  axisLine={{ stroke: '#E2E8F0' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="label"
                  width={165}
                  tick={{ fill: '#1E293B', fontSize: 11.5 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(val: string) => (val.length > 23 ? `${val.slice(0, 22)}…` : val)}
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
                  formatter={(value, _name, item) => {
                    const payload = item?.payload as {
                      family?: string;
                      objectiveTitle?: string;
                      rank?: number;
                    };
                    return [
                      `${value} / 100 (Rank #${payload?.rank ?? '-'} · ${payload?.family ?? ''})`,
                      payload?.objectiveTitle ?? 'Fit index',
                    ];
                  }}
                />
                <Bar dataKey="suitabilityScore" radius={[0, 4, 4, 0]} barSize={18}>
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.key}
                      fill={entry.rank === 1 ? '#5642DE' : '#0F1D40'}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Ranked Algorithm List */}
      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        {visibleAlgorithms.map((algo) => {
          const rowKey = `${algo.objectiveId}-${algo.rank}-${algo.algorithmName}`;
          const isExpanded = expandedKeys.has(rowKey);

          return (
            <div key={rowKey} className="px-6 py-5">
              <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 tabular-nums">
                    <span
                      className={`font-mono font-medium ${
                        algo.rank === 1 ? 'text-[#5642DE]' : 'text-[#0B132B]'
                      }`}
                    >
                      Rank #{algo.rank}
                    </span>
                    <span aria-hidden="true"> · </span>
                    <span>{algo.family}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{algo.learningParadigm}</span>
                    {!activeObjective && (
                      <>
                        <span aria-hidden="true"> · </span>
                        <span className="text-slate-700">{algo.objectiveTitle}</span>
                      </>
                    )}
                  </p>
                  <h3 className="mt-1 text-base font-semibold text-[#0B132B]">
                    {algo.algorithmName}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-600 tabular-nums shrink-0">
                  <span>
                    Fit{' '}
                    <strong className="font-mono text-sm font-semibold text-[#0B132B]">
                      {algo.suitabilityScore}/100
                    </strong>
                  </span>
                  <span className="text-slate-300" aria-hidden="true">|</span>
                  <span>
                    Interpretability{' '}
                    <strong className="font-medium text-[#0B132B]">
                      {algo.interpretability}
                    </strong>
                  </span>
                  <span className="text-slate-300" aria-hidden="true">|</span>
                  <span>
                    Compute{' '}
                    <strong className="font-medium text-[#0B132B]">
                      {algo.trainingComplexity}
                    </strong>
                  </span>
                </div>
              </div>

              <p className="mt-2.5 text-sm leading-relaxed text-slate-700 max-w-4xl">
                {algo.whySuitable}
              </p>

              <button
                type="button"
                onClick={() => toggleRow(rowKey)}
                aria-expanded={isExpanded}
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-[#5642DE] hover:text-[#4330C4] transition-colors"
              >
                <span>
                  {isExpanded
                    ? 'Hide preprocessing & modeling notes'
                    : 'Show preprocessing & modeling notes'}
                </span>
                {isExpanded ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </button>

              {isExpanded && (
                <dl className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
                  <div>
                    <dt className="font-medium text-[#0B132B]">Data & Preprocessing Needs</dt>
                    <dd className="mt-1 text-slate-600 leading-relaxed">{algo.dataRequirements}</dd>
                  </div>
                  <div>
                    <dt className="font-medium text-[#0B132B]">Key Modeling Considerations</dt>
                    <dd className="mt-1 text-slate-600 leading-relaxed">
                      {algo.keyConsiderations}
                    </dd>
                  </div>
                </dl>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

interface BestAlgorithmSectionProps {
  bestAlgorithms: BestAlgorithmSelection[];
}

export function BestAlgorithmSection({ bestAlgorithms }: BestAlgorithmSectionProps) {
  return (
    <section id="best-algorithm" className="scroll-section space-y-6">
      <div>
        <p className="font-mono text-xs text-[#5642DE] tabular-nums">Section 05</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0B132B]">Best Algorithm</h2>
        <p className="mt-1 text-sm text-slate-600">
          Primary recommended algorithm for each analytical objective, with advantages, limitations,
          and validation guidance.
        </p>
      </div>

      <div className="space-y-6">
        {bestAlgorithms.map((best) => (
          <article
            key={`${best.objectiveId}-${best.algorithmName}`}
            className="bg-white border border-[#CFC7FB] rounded-xl overflow-hidden"
          >
            <div className="px-6 py-5 bg-[#F7F5FF] border-b border-[#EAE6FF]">
              <p className="text-xs text-slate-600">
                <span className="font-medium text-[#5642DE]">Top Selection</span>
                <span aria-hidden="true"> · </span>
                <span>{best.objectiveTitle}</span>
              </p>
              <div className="mt-1 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
                <h3 className="text-xl font-bold tracking-tight text-[#0B132B]">
                  {best.algorithmName}
                </h3>
                <p className="text-xs text-slate-600">
                  {best.family}
                  <span aria-hidden="true"> · </span>
                  Runner-up: <span className="font-medium text-[#0B132B]">{best.runnerUp}</span>
                </p>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-slate-700 max-w-4xl">
                {best.whyBestChoice}
              </p>
            </div>

            <div className="px-6 py-4 border-b border-slate-200 grid grid-cols-1 md:grid-cols-2 gap-6 text-xs">
              <div>
                <p className="text-slate-500">Primary Evaluation Metric</p>
                <p className="mt-1 text-sm font-medium text-[#0B132B]">{best.recommendedMetric}</p>
              </div>
              <div>
                <p className="text-slate-500">Recommended Validation Strategy</p>
                <p className="mt-1 text-sm text-slate-700 leading-relaxed">
                  {best.validationStrategy}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200">
              <div className="p-6">
                <h4 className="text-xs font-semibold text-green-800">Advantages</h4>
                <ul className="mt-3 space-y-2 text-sm text-slate-700 leading-relaxed list-disc pl-4 marker:text-green-700">
                  {best.advantages.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
              <div className="p-6">
                <h4 className="text-xs font-semibold text-amber-800">Limitations</h4>
                <ul className="mt-3 space-y-2 text-sm text-slate-700 leading-relaxed list-disc pl-4 marker:text-amber-700">
                  {best.limitations.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            {best.preparationSteps.length > 0 && (
              <div className="px-6 py-4 border-t border-slate-200 bg-[#F8FAFC]">
                <h4 className="text-xs font-semibold text-[#0B132B]">
                  Key Preparation Before Training
                </h4>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  {best.preparationSteps.join('  ·  ')}
                </p>
              </div>
            )}
          </article>
        ))}
      </div>
    </section>
  );
}

interface StatisticsSectionProps {
  techniques: StatisticalTechnique[];
}

export function StatisticsSection({ techniques }: StatisticsSectionProps) {
  return (
    <section id="statistics" className="scroll-section space-y-6">
      <div>
        <p className="font-mono text-xs text-[#5642DE] tabular-nums">Section 06</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0B132B]">
          Statistical Techniques
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Recommended statistical tests and diagnostic methods matched to your columns, explained in
          plain language.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        {techniques.map((tech) => (
          <div
            key={tech.name}
            className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-8"
          >
            <div className="lg:col-span-4">
              <p className="text-xs text-[#5642DE] font-medium">{tech.category}</p>
              <h3 className="mt-1 text-base font-semibold text-[#0B132B]">{tech.name}</h3>
              {tech.applicableColumns.length > 0 && (
                <p className="mt-2 font-mono text-xs text-slate-500 leading-relaxed">
                  {tech.applicableColumns.join(', ')}
                </p>
              )}
            </div>
            <div className="lg:col-span-4">
              <p className="text-xs font-medium text-slate-500">Purpose in plain language</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-700">
                {tech.plainLanguagePurpose}
              </p>
            </div>
            <div className="lg:col-span-4">
              <p className="text-xs font-medium text-slate-500">How to interpret</p>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">{tech.howToInterpret}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

interface BusinessSectionProps {
  summary: string;
  applications: BusinessApplication[];
}

export function BusinessSection({ summary, applications }: BusinessSectionProps) {
  return (
    <section id="business" className="scroll-section space-y-6">
      <div>
        <p className="font-mono text-xs text-[#5642DE] tabular-nums">Section 07</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0B132B]">
          Business Applications
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600 max-w-3xl">{summary}</p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
        {applications.map((app) => (
          <article key={app.title} className="p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
              <h3 className="text-base font-semibold text-[#0B132B]">{app.title}</h3>
              <p className="text-xs text-slate-500 whitespace-nowrap shrink-0">
                <span className="font-medium text-slate-700">{app.department}</span>
                <span aria-hidden="true"> · </span>
                <span>Implementation effort: {app.implementationEffort}</span>
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 text-sm">
              <div>
                <p className="text-xs font-medium text-slate-500">Practical Application</p>
                <p className="mt-1.5 text-slate-700 leading-relaxed">{app.practicalApplication}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Expected Outcomes</p>
                <ul className="mt-1.5 space-y-1.5 text-slate-700 leading-relaxed list-disc pl-4 marker:text-[#5642DE]">
                  {app.expectedOutcomes.map((outcome, idx) => (
                    <li key={idx}>{outcome}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500">Real-World Example</p>
                <p className="mt-1.5 text-slate-700 leading-relaxed">{app.realWorldExample}</p>
                <p className="mt-2.5 text-xs text-slate-500 leading-relaxed">
                  Caveat: {app.keyCaveat}
                </p>
              </div>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

interface LimitationsSectionProps {
  limitations: DatasetLimitation[];
  suggestions: ImprovementSuggestion[];
}

export function LimitationsSection({ limitations, suggestions }: LimitationsSectionProps) {
  return (
    <section id="limitations" className="scroll-section space-y-6">
      <div>
        <p className="font-mono text-xs text-[#5642DE] tabular-nums">Section 08</p>
        <h2 className="mt-1 text-2xl font-bold tracking-tight text-[#0B132B]">
          Limitations and Suggestions
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Key boundaries to consider before acting on modeling results, paired with prioritized
          recommendations for improvement.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-[#0B132B]">Key Limitations</h3>
          </div>
          <ul className="divide-y divide-slate-200 flex-1">
            {limitations.map((item) => (
              <li key={item.title} className="px-6 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <h4 className="text-sm font-semibold text-[#0B132B]">{item.title}</h4>
                  <span
                    className={`text-xs whitespace-nowrap shrink-0 font-medium ${
                      item.impact === 'High'
                        ? 'text-red-700'
                        : item.impact === 'Medium'
                          ? 'text-amber-700'
                          : 'text-slate-600'
                    }`}
                  >
                    {item.impact} impact
                  </span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{item.explanation}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-[#0B132B]">
              Suggestions & Next Steps
            </h3>
          </div>
          <ul className="divide-y divide-slate-200 flex-1">
            {suggestions.map((item) => (
              <li key={item.title} className="px-6 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <h4 className="text-sm font-semibold text-[#0B132B]">{item.title}</h4>
                  <span className="text-xs font-medium text-[#5642DE] whitespace-nowrap shrink-0">
                    {item.timeframe}
                  </span>
                </div>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {item.recommendation}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
