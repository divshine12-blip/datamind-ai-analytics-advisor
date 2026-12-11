export type ColumnKind =
  | 'numerical'
  | 'categorical'
  | 'datetime'
  | 'boolean'
  | 'identifier'
  | 'text';

export type BroadGroup = 'numerical' | 'categorical' | 'other';

export interface HistogramBin {
  label: string;
  min: number;
  max: number;
  count: number;
}

export interface CategoryFrequency {
  value: string;
  count: number;
  percent: number;
}

export interface NumericStats {
  min: number;
  q1: number;
  median: number;
  mean: number;
  q3: number;
  max: number;
  stdDev: number;
  skewness: number;
  iqr: number;
  lowerFence: number;
  upperFence: number;
  outlierCount: number;
  outlierPercent: number;
  zeroCount: number;
  negativeCount: number;
  isInteger: boolean;
  histogram: HistogramBin[];
}

export interface DateStats {
  minDate: string;
  maxDate: string;
  spanDays: number;
  estimatedCadence: string;
  isMonotonic: boolean;
  validCount: number;
}

export interface ColumnProfile {
  index: number;
  name: string;
  kind: ColumnKind;
  broadGroup: BroadGroup;
  totalCount: number;
  nonNullCount: number;
  missingCount: number;
  missingPercent: number;
  uniqueCount: number;
  uniqueRatio: number;
  sampleValues: string[];
  topCategories: CategoryFrequency[];
  numericStats: NumericStats | null;
  dateStats: DateStats | null;
  mixedTypeCount: number;
  whitespaceIssueCount: number;
  casingVariantCount: number;
  casingExamples: string[];
  isConstant: boolean;
  isNearConstant: boolean;
  isPotentialId: boolean;
}

export interface CorrelationPair {
  columnA: string;
  columnB: string;
  coefficient: number;
  sampleSize: number;
}

export type IssueSeverity = 'high' | 'medium' | 'low';

export type IssueCategory =
  | 'Missing values'
  | 'Duplicate records'
  | 'Potential outliers'
  | 'Inconsistent casing'
  | 'Whitespace padding'
  | 'Mixed data types'
  | 'Constant column'
  | 'Near-constant column'
  | 'High-cardinality identifier'
  | 'Skewed distribution';

export interface QualityIssue {
  id: string;
  category: IssueCategory;
  severity: IssueSeverity;
  column: string | null;
  count: number;
  percent: number;
  description: string;
}

export interface DatasetProfile {
  fileName: string;
  fileSizeBytes: number;
  fileFormat: 'csv' | 'xlsx' | 'xls';
  sheetNames: string[];
  activeSheet: string | null;
  detectedDelimiter: string | null;
  totalRows: number;
  profiledRows: number;
  isTruncated: boolean;
  totalColumns: number;
  numericalCount: number;
  categoricalCount: number;
  datetimeCount: number;
  booleanCount: number;
  identifierCount: number;
  textCount: number;
  totalCells: number;
  missingCells: number;
  missingCellsPercent: number;
  completenessPercent: number;
  columnsWithMissing: number;
  duplicateRows: number;
  duplicateRowsPercent: number;
  totalOutlierCells: number;
  inconsistencyIssueCount: number;
  constantColumnCount: number;
  headers: string[];
  previewRows: Array<Array<string | number | boolean | null>>;
  columns: ColumnProfile[];
  correlations: CorrelationPair[];
  qualityIssues: QualityIssue[];
  parsedAt: string;
}

/** Compact JSON payload transmitted from client to server for Gemini analysis. */
export interface AnalyzeRequestPayload {
  fileName: string;
  fileFormat: 'csv' | 'xlsx' | 'xls';
  activeSheet: string | null;
  businessGoal: string;
  totalRows: number;
  profiledRows: number;
  isTruncated: boolean;
  totalColumns: number;
  numericalCount: number;
  categoricalCount: number;
  datetimeCount: number;
  booleanCount: number;
  identifierCount: number;
  textCount: number;
  missingCells: number;
  missingCellsPercent: number;
  completenessPercent: number;
  duplicateRows: number;
  duplicateRowsPercent: number;
  totalOutlierCells: number;
  columns: Array<{
    name: string;
    kind: ColumnKind;
    missingCount: number;
    missingPercent: number;
    uniqueCount: number;
    isConstant: boolean;
    isNearConstant: boolean;
    isPotentialId: boolean;
    mixedTypeCount: number;
    whitespaceIssueCount: number;
    casingVariantCount: number;
    sampleValues: string[];
    topValues: Array<{ value: string; count: number; percent: number }>;
    numeric: {
      min: number;
      q1: number;
      median: number;
      mean: number;
      q3: number;
      max: number;
      stdDev: number;
      skewness: number;
      outlierCount: number;
      zeroCount: number;
      negativeCount: number;
      isInteger: boolean;
    } | null;
    datetime: {
      minDate: string;
      maxDate: string;
      spanDays: number;
      estimatedCadence: string;
      isMonotonic: boolean;
    } | null;
  }>;
  correlations: CorrelationPair[];
  qualityIssues: Array<{
    category: string;
    severity: IssueSeverity;
    column: string | null;
    count: number;
    percent: number;
    description: string;
  }>;
  sampleRows: Array<Record<string, string | number | boolean | null>>;
}

export interface CleaningStep {
  stepNumber: number;
  title: string;
  priority: 'High' | 'Medium' | 'Low';
  affectedColumns: string[];
  action: string;
  rationale: string;
}

export interface AnalyticalObjective {
  id: string;
  title: string;
  problemType: string;
  learningParadigm: 'Supervised' | 'Unsupervised' | 'Semi-Supervised' | 'Time-Series' | 'Statistical / Exploratory';
  businessQuestion: string;
  targetVariable: string | null;
  inputVariables: string[];
  excludedVariables: string[];
  primaryMetrics: string[];
  feasibilityNote: string;
}

export interface AlgorithmRecommendation {
  objectiveId: string;
  objectiveTitle: string;
  rank: number;
  algorithmName: string;
  family: string;
  learningParadigm: string;
  suitabilityScore: number;
  interpretability: 'High' | 'Medium' | 'Low';
  trainingComplexity: 'Low' | 'Medium' | 'High';
  whySuitable: string;
  dataRequirements: string;
  keyConsiderations: string;
}

export interface BestAlgorithmSelection {
  objectiveId: string;
  objectiveTitle: string;
  algorithmName: string;
  family: string;
  runnerUp: string;
  whyBestChoice: string;
  recommendedMetric: string;
  validationStrategy: string;
  advantages: string[];
  limitations: string[];
  preparationSteps: string[];
}

export interface StatisticalTechnique {
  name: string;
  category: string;
  applicableColumns: string[];
  plainLanguagePurpose: string;
  howToInterpret: string;
}

export interface BusinessApplication {
  title: string;
  department: string;
  practicalApplication: string;
  expectedOutcomes: string[];
  realWorldExample: string;
  implementationEffort: 'Low' | 'Medium' | 'High';
  keyCaveat: string;
}

export interface DatasetLimitation {
  title: string;
  impact: 'High' | 'Medium' | 'Low';
  explanation: string;
}

export interface ImprovementSuggestion {
  title: string;
  timeframe: 'Immediate' | 'Short-Term' | 'Long-Term';
  recommendation: string;
}

export interface AdvisoryReport {
  inferredDomain: string;
  datasetSummary: string;
  readinessAssessment: string;
  dataQualityNarrative: string;
  cleaningSteps: CleaningStep[];
  analyticalObjectives: AnalyticalObjective[];
  recommendedAlgorithms: AlgorithmRecommendation[];
  bestAlgorithms: BestAlgorithmSelection[];
  statisticalTechniques: StatisticalTechnique[];
  businessStrategySummary: string;
  businessApplications: BusinessApplication[];
  limitations: DatasetLimitation[];
  suggestions: ImprovementSuggestion[];
  generatedAt: string;
}

export type ReportSectionId =
  | 'overview'
  | 'quality'
  | 'objectives'
  | 'algorithms'
  | 'best-algorithm'
  | 'statistics'
  | 'business'
  | 'limitations';
