import { useCallback, useRef, useState } from 'react';
import { ResultsDashboard } from './components/ResultsDashboard';
import { UploadWorkspace } from './components/UploadWorkspace';
import type { AdvisoryReport, DatasetProfile } from './types/analytics';
import {
  buildAnalyzePayload,
  DatasetValidationError,
  profileDatasetSource,
  readDatasetSource,
  type ParsedWorkbookSource,
} from './utils/datasetProfiler';

export function App() {
  const [source, setSource] = useState<ParsedWorkbookSource | null>(null);
  const [profile, setProfile] = useState<DatasetProfile | null>(null);
  const [report, setReport] = useState<AdvisoryReport | null>(null);
  const [businessGoal, setBusinessGoal] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const abortControllerRef = useRef<AbortController | null>(null);

  const runAnalysisForProfile = useCallback(
    async (targetProfile: DatasetProfile, goal: string) => {
      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setErrorMessage(null);
      setReport(null);
      setIsAnalyzing(true);

      try {
        const payload = buildAnalyzePayload(targetProfile, goal);
        const response = await fetch('/api/analyze', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });

        let data: Record<string, unknown> | null = null;
        try {
          data = (await response.json()) as Record<string, unknown>;
        } catch {
          data = null;
        }

        if (!response.ok) {
          const serverMessage =
            typeof data?.error === 'string'
              ? data.error
              : `Analysis request failed with status ${response.status}. Please try again.`;
          throw new Error(serverMessage);
        }

        if (!data || !Array.isArray(data.analyticalObjectives)) {
          throw new Error(
            'Received an unexpected response from the analytics service. Please try again.'
          );
        }

        setReport(data as unknown as AdvisoryReport);
        window.scrollTo({ top: 0, behavior: 'auto' });
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setErrorMessage('Analysis was cancelled. Your dataset is still loaded if you want to run it again.');
        } else if (err instanceof TypeError) {
          setErrorMessage(
            'Could not reach the analysis server. Check your connection and try clicking Analyse My Dataset again.'
          );
        } else {
          setErrorMessage(
            err instanceof Error
              ? err.message
              : 'An unexpected error occurred while analysing your dataset.'
          );
        }
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setIsAnalyzing(false);
      }
    },
    []
  );

  const handleFileSelected = useCallback(async (file: File) => {
    abortControllerRef.current?.abort();
    setErrorMessage(null);
    setReport(null);
    setIsParsing(true);

    // Yield one frame so the parsing indicator renders promptly on large spreadsheets
    await new Promise((resolve) => window.setTimeout(resolve, 25));

    try {
      const parsedSource = await readDatasetSource(file);
      const nextProfile = profileDatasetSource(parsedSource);
      setSource(parsedSource);
      setProfile(nextProfile);
    } catch (err) {
      setSource(null);
      setProfile(null);
      if (err instanceof DatasetValidationError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage(
          'Unable to process the selected file. Confirm it is a valid, unencrypted CSV or Excel spreadsheet.'
        );
      }
    } finally {
      setIsParsing(false);
    }
  }, []);

  const handleSheetChange = useCallback(
    (sheetName: string) => {
      if (!source) return;
      setErrorMessage(null);
      try {
        const nextProfile = profileDatasetSource(source, sheetName);
        setProfile(nextProfile);
      } catch (err) {
        setErrorMessage(
          err instanceof Error ? err.message : `Could not read worksheet "${sheetName}".`
        );
      }
    },
    [source]
  );

  const handleSheetChangeAndReanalyze = useCallback(
    (sheetName: string) => {
      if (!source) return;
      setErrorMessage(null);
      try {
        const nextProfile = profileDatasetSource(source, sheetName);
        setProfile(nextProfile);
        void runAnalysisForProfile(nextProfile, businessGoal);
      } catch (err) {
        setReport(null);
        setErrorMessage(
          err instanceof Error ? err.message : `Could not read worksheet "${sheetName}".`
        );
      }
    },
    [source, businessGoal, runAnalysisForProfile]
  );

  const handleAnalyze = useCallback(() => {
    if (!profile) {
      setErrorMessage('Please upload a CSV or Excel dataset before starting analysis.');
      return;
    }
    void runAnalysisForProfile(profile, businessGoal);
  }, [profile, businessGoal, runAnalysisForProfile]);

  const handleCancelAnalyze = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  const handleClearFile = useCallback(() => {
    abortControllerRef.current?.abort();
    setSource(null);
    setProfile(null);
    setReport(null);
    setBusinessGoal('');
    setErrorMessage(null);
  }, []);

  if (profile && report) {
    return (
      <ResultsDashboard
        profile={profile}
        report={report}
        businessGoal={businessGoal}
        onAnalyzeAnother={handleClearFile}
        onSheetChangeAndReanalyze={handleSheetChangeAndReanalyze}
      />
    );
  }

  return (
    <UploadWorkspace
      profile={profile}
      businessGoal={businessGoal}
      onBusinessGoalChange={setBusinessGoal}
      onFileSelected={handleFileSelected}
      onSheetChange={handleSheetChange}
      onClearFile={handleClearFile}
      onAnalyze={handleAnalyze}
      onCancelAnalyze={handleCancelAnalyze}
      isParsing={isParsing}
      isAnalyzing={isAnalyzing}
      errorMessage={errorMessage}
      onDismissError={() => setErrorMessage(null)}
    />
  );
}

export default App;
