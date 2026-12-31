import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Cpu,
  Database,
  FileSpreadsheet,
  FlaskConical,
  Play,
  RefreshCw,
  Sigma,
  Upload,
  XCircle,
} from 'lucide-react';
import { api } from '../../services/api';
import { useCityStore } from '../../store/useCityStore';
import type { DatasetInfo, DatasetPreview, MathProof } from '../../types/cityverse';
import {
  TWIN_SERIES_OPTIONS,
  deriveClo2ParamsFromTwin,
  extractTwinSeries,
  getClo3TwinPreset,
  type TwinSeriesId,
} from './twinLabBridge';
import { MathProofList } from '../../components/MathProofCard';
import { MetricTile, SliderControl } from '../../components/SimControls';
import {
  Bar,
  BarChart,
  BoxPlotSvg,
  CartesianGrid,
  ChartShell,
  ComposedChart,
  ConfidenceIntervalBar,
  HistogramChart,
  Legend,
  Line,
  ProbabilityTreeDiagram,
  RegressionScatterChart,
  ResponsiveContainer,
  ShadedDistributionChart,
  Tooltip,
  XAxis,
  YAxis,
} from '../../charts/StatCharts';
import { formatInt, formatNumber, formatPct } from '../../utils/format';

type LabTab = 'clo1' | 'clo2' | 'clo3';
type InputSourceMode = 'twin' | 'dataset' | 'manual' | 'csv';
type CLO2Mode =
  | 'basic'
  | 'conditional'
  | 'bayes'
  | 'total_prob'
  | 'perm_comb'
  | 'binomial'
  | 'uniform'
  | 'normal'
  | 'normal_approx_binomial';
type CLO3TestType =
  | 'z_test'
  | 't_test'
  | 'chi_square'
  | 'f_test'
  | 'correlation_regression'
  | 'confidence_interval';

const DEFAULT_SAMPLE_1 = '41.2, 44.8, 39.5, 47.1, 52.3, 43.0, 46.4, 38.9, 49.5, 45.2, 42.6, 50.1, 44.0, 48.3, 40.7';
const DEFAULT_SAMPLE_2 = '38.1, 40.5, 36.2, 42.8, 45.0, 39.4, 41.2, 37.5, 43.9, 40.8, 39.1, 44.4, 38.8, 42.1, 37.9';

const CLO2_MODE_OPTIONS: { id: CLO2Mode; label: string; short: string }[] = [
  { id: 'basic', label: 'Basic Probability', short: 'Basic P(A∪B)' },
  { id: 'conditional', label: 'Conditional Probability', short: 'Conditional P(A|B)' },
  { id: 'bayes', label: "Bayes' Theorem", short: "Bayes' Theorem" },
  { id: 'total_prob', label: 'Law of Total Probability', short: 'Total Prob' },
  { id: 'perm_comb', label: 'Permutations & Combinations', short: 'nPr / nCr' },
  { id: 'binomial', label: 'Binomial Distribution', short: 'Binomial' },
  { id: 'uniform', label: 'Continuous Uniform', short: 'Uniform' },
  { id: 'normal', label: 'Normal Distribution', short: 'Normal' },
  { id: 'normal_approx_binomial', label: 'Normal Approx. to Binomial', short: 'Norm ≈ Binom' },
];

const CLO3_TEST_OPTIONS: { id: CLO3TestType; label: string }[] = [
  { id: 'z_test', label: 'One-Sample Z-Test' },
  { id: 't_test', label: 'Student / Welch t-Test' },
  { id: 'chi_square', label: 'Chi-Square Goodness-of-Fit' },
  { id: 'f_test', label: 'Two-Sample F-Test (Variances)' },
  { id: 'correlation_regression', label: 'Correlation & OLS Regression' },
  { id: 'confidence_interval', label: 'Confidence Interval' },
];

const DEFAULT_CLO2_PARAMS: Record<CLO2Mode, Record<string, number>> = {
  basic: { p_a: 0.35, p_b: 0.45, p_a_and_b: 0.1575 },
  conditional: { p_a: 0.4, p_b: 0.5, p_a_and_b: 0.2 },
  bayes: { p_a: 0.15, p_b_given_a: 0.9, p_b_given_not_a: 0.08 },
  total_prob: {
    p_a1: 0.5,
    p_a2: 0.3,
    p_a3: 0.2,
    p_b_given_a1: 0.15,
    p_b_given_a2: 0.35,
    p_b_given_a3: 0.65,
  },
  perm_comb: { n: 10, r: 3 },
  binomial: { n: 12, p: 0.4, k: 5 },
  uniform: { a: 0, b: 10, x1: 2, x2: 6 },
  normal: { mu: 50, sigma: 8, lower: 42, upper: 58 },
  normal_approx_binomial: { n: 40, p: 0.5, k_low: 17, k_high: 23 },
};

function parseNumericSequence(raw: string, label: string): number[] {
  const tokens = raw
    .split(/[\s,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);
  if (tokens.length === 0) {
    throw new Error(`${label} cannot be empty.`);
  }
  const nums: number[] = [];
  for (const tok of tokens) {
    const n = Number(tok);
    if (!Number.isFinite(n)) {
      throw new Error(`Invalid numeric value "${tok}" in ${label}.`);
    }
    nums.push(n);
  }
  return nums;
}

function splitCsvRow(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseCsvColumns(text: string): { fileColumns: string[]; numericMap: Record<string, number[]> } {
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    throw new Error('CSV file must include a header row and at least one data row.');
  }
  const headers = splitCsvRow(lines[0]).map((h, i) => h || `col_${i + 1}`);
  const buckets: Record<string, number[]> = {};
  headers.forEach((h) => {
    buckets[h] = [];
  });

  for (let r = 1; r < lines.length; r += 1) {
    const cells = splitCsvRow(lines[r]);
    headers.forEach((h, idx) => {
      const cell = cells[idx];
      if (cell !== undefined && cell !== '') {
        const num = Number(cell);
        if (Number.isFinite(num)) {
          buckets[h].push(num);
        }
      }
    });
  }

  const numericMap: Record<string, number[]> = {};
  for (const h of headers) {
    if (buckets[h].length >= 2) {
      numericMap[h] = buckets[h];
    }
  }
  const fileColumns = Object.keys(numericMap);
  if (fileColumns.length === 0) {
    throw new Error('No numeric columns with at least 2 finite values were detected in the CSV.');
  }
  return { fileColumns, numericMap };
}

export function StatisticalLabPage() {
  const [activeTab, setActiveTab] = useState<LabTab>('clo1');

  // Live 3D Twin store connection
  const simulation = useCityStore((s) => s.simulation);
  const parameters = useCityStore((s) => s.parameters);
  const simLoading = useCityStore((s) => s.simLoading);
  const updateParameters = useCityStore((s) => s.updateParameters);
  const [twinSeries1, setTwinSeries1] = useState<TwinSeriesId>('district_aqi');
  const [twinSeries2, setTwinSeries2] = useState<TwinSeriesId>('traffic_hourly_flow');
  const [syncClo2WithTwin, setSyncClo2WithTwin] = useState<boolean>(true);
  const [syncClo3WithTwin, setSyncClo3WithTwin] = useState<boolean>(true);

  // Shared dataset / manual / CSV input state
  const [inputSource, setInputSource] = useState<InputSourceMode>('twin');
  const [datasets, setDatasets] = useState<DatasetInfo[]>([]);
  const [datasetsLoading, setDatasetsLoading] = useState(false);
  const [selectedDatasetId, setSelectedDatasetId] = useState<string>('');
  const [datasetPreview, setDatasetPreview] = useState<DatasetPreview | null>(null);
  const [selectedCol1, setSelectedCol1] = useState<string>('');
  const [selectedCol2, setSelectedCol2] = useState<string>('');

  const [manualText1, setManualText1] = useState<string>(DEFAULT_SAMPLE_1);
  const [manualText2, setManualText2] = useState<string>(DEFAULT_SAMPLE_2);

  const [csvFileName, setCsvFileName] = useState<string>('');
  const [csvColumns, setCsvColumns] = useState<string[]>([]);
  const [csvDataMap, setCsvDataMap] = useState<Record<string, number[]>>({});
  const [csvCol1, setCsvCol1] = useState<string>('');
  const [csvCol2, setCsvCol2] = useState<string>('');
  const [csvParseError, setCsvParseError] = useState<string | null>(null);

  // CLO-1 state
  const [targetValueText, setTargetValueText] = useState<string>('');
  const [chebyshevK, setChebyshevK] = useState<number>(2.0);
  const [clo1Result, setClo1Result] = useState<Record<string, any> | null>(null);
  const [clo1Loading, setClo1Loading] = useState(false);
  const [clo1Error, setClo1Error] = useState<string | null>(null);

  // CLO-2 state
  const [clo2Mode, setClo2Mode] = useState<CLO2Mode>('bayes');
  const [clo2Params, setClo2Params] = useState<Record<string, number>>(DEFAULT_CLO2_PARAMS.bayes);
  const [mcTrials, setMcTrials] = useState<number>(5000);
  const [mcSeed, setMcSeed] = useState<number>(42);
  const [clo2Result, setClo2Result] = useState<Record<string, any> | null>(null);
  const [clo2Loading, setClo2Loading] = useState(false);
  const [clo2Error, setClo2Error] = useState<string | null>(null);

  // CLO-3 state
  const [clo3Test, setClo3Test] = useState<CLO3TestType>('t_test');
  const [clo3Alpha, setClo3Alpha] = useState<number>(0.05);
  const [clo3Alt, setClo3Alt] = useState<'two-sided' | 'less' | 'greater'>('two-sided');
  const [tTestTwoSample, setTTestTwoSample] = useState<boolean>(false);
  const [hypothesizedMean, setHypothesizedMean] = useState<number>(0);
  const [popStdInput, setPopStdInput] = useState<string>('5.0');
  const [observedText, setObservedText] = useState<string>('48, 35, 29, 38');
  const [expectedText, setExpectedText] = useState<string>('37.5, 37.5, 37.5, 37.5');
  const [clo3Result, setClo3Result] = useState<Record<string, any> | null>(null);
  const [clo3Loading, setClo3Loading] = useState(false);
  const [clo3Error, setClo3Error] = useState<string | null>(null);

  // Load dataset catalog on mount
  useEffect(() => {
    let active = true;
    const loadDatasets = async () => {
      setDatasetsLoading(true);
      try {
        const list = await api.listDatasets();
        if (!active) return;
        setDatasets(list);
        if (list.length > 0) {
          setSelectedDatasetId(list[0].id);
        }
      } catch {
        // Keep current inputSource (e.g., 'twin') if dataset catalog fails to load
      } finally {
        if (active) setDatasetsLoading(false);
      }
    };
    void loadDatasets();
    return () => {
      active = false;
    };
  }, []);

  // Load preview when dataset changes
  useEffect(() => {
    if (!selectedDatasetId) {
      setDatasetPreview(null);
      return;
    }
    let active = true;
    const loadPreview = async () => {
      try {
        const preview = await api.getDataset(selectedDatasetId);
        if (!active) return;
        setDatasetPreview(preview);
        const numCols = Object.keys(preview.summary_stats ?? {});
        const fallbackCols = numCols.length > 0 ? numCols : preview.columns;
        if (fallbackCols.length > 0) {
          setSelectedCol1((prev) => (prev && fallbackCols.includes(prev) ? prev : fallbackCols[0]));
          setSelectedCol2((prev) =>
            prev && fallbackCols.includes(prev)
              ? prev
              : fallbackCols[Math.min(1, fallbackCols.length - 1)]
          );
        }
      } catch {
        if (active) setDatasetPreview(null);
      }
    };
    void loadPreview();
    return () => {
      active = false;
    };
  }, [selectedDatasetId]);

  const numericDatasetCols = useMemo(() => {
    if (!datasetPreview) return [];
    const statCols = Object.keys(datasetPreview.summary_stats ?? {});
    return statCols.length > 0 ? statCols : datasetPreview.columns;
  }, [datasetPreview]);

  const handleQuickCsvUpload = async (file: File | null) => {
    if (!file) return;
    setCsvParseError(null);
    try {
      const text = await file.text();
      const { fileColumns, numericMap } = parseCsvColumns(text);
      setCsvFileName(file.name);
      setCsvColumns(fileColumns);
      setCsvDataMap(numericMap);
      setCsvCol1(fileColumns[0]);
      setCsvCol2(fileColumns[Math.min(1, fileColumns.length - 1)]);
    } catch (err) {
      setCsvParseError(err instanceof Error ? err.message : 'Failed to parse CSV file.');
    }
  };

  const resolveSampleInputs = useCallback(
    (needSecondSample: boolean) => {
      if (inputSource === 'twin') {
        if (!simulation) {
          throw new Error('3D Twin simulation is still initializing.');
        }
        const values = extractTwinSeries(simulation, twinSeries1);
        if (values.length < 2) {
          throw new Error('Selected 3D Twin telemetry series has fewer than 2 points.');
        }
        const values2 = needSecondSample ? extractTwinSeries(simulation, twinSeries2) : undefined;
        if (needSecondSample && (!values2 || values2.length < 2)) {
          throw new Error('Secondary 3D Twin telemetry series has fewer than 2 points.');
        }
        return { values, values2 };
      }
      if (inputSource === 'dataset') {
        if (!selectedDatasetId || !selectedCol1) {
          throw new Error('Select a dataset and numeric column first.');
        }
        if (needSecondSample && !selectedCol2) {
          throw new Error('Select a second numeric column for this test.');
        }
        return {
          dataset_id: selectedDatasetId,
          column: selectedCol1,
          column2: needSecondSample ? selectedCol2 : undefined,
        };
      }
      if (inputSource === 'csv') {
        if (!csvCol1 || !csvDataMap[csvCol1]?.length) {
          throw new Error('Upload a valid CSV file and choose a numeric column.');
        }
        if (needSecondSample && (!csvCol2 || !csvDataMap[csvCol2]?.length)) {
          throw new Error('Choose a second numeric column from the uploaded CSV.');
        }
        return {
          values: csvDataMap[csvCol1],
          values2: needSecondSample ? csvDataMap[csvCol2] : undefined,
        };
      }
      const values = parseNumericSequence(manualText1, 'Sample 1');
      const values2 = needSecondSample ? parseNumericSequence(manualText2, 'Sample 2') : undefined;
      return { values, values2 };
    },
    [
      inputSource,
      simulation,
      twinSeries1,
      twinSeries2,
      selectedDatasetId,
      selectedCol1,
      selectedCol2,
      csvCol1,
      csvCol2,
      csvDataMap,
      manualText1,
      manualText2,
    ]
  );

  // Run CLO-1
  const runCLO1Analysis = useCallback(async () => {
    setClo1Loading(true);
    setClo1Error(null);
    try {
      const sample = resolveSampleInputs(false);
      let target_value: number | undefined;
      if (targetValueText.trim() !== '') {
        const parsed = Number(targetValueText.trim());
        if (!Number.isFinite(parsed)) {
          throw new Error('Target value for Z-score must be a finite number.');
        }
        target_value = parsed;
      }
      const res = await api.runCLO1({
        ...sample,
        target_value,
        chebyshev_k: chebyshevK,
      });
      setClo1Result(res);
    } catch (err) {
      setClo1Error(err instanceof Error ? err.message : 'Failed to compute CLO-1 descriptive statistics.');
    } finally {
      setClo1Loading(false);
    }
  }, [resolveSampleInputs, targetValueText, chebyshevK]);

  // Auto-run CLO-1 when data source or 3D twin simulation updates
  useEffect(() => {
    if (activeTab !== 'clo1') return;
    if (inputSource === 'twin' && !simulation) return;
    if (inputSource === 'dataset' && (!selectedDatasetId || !selectedCol1)) return;
    if (inputSource === 'csv' && !csvCol1) return;
    void runCLO1Analysis();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, inputSource, twinSeries1, simulation, selectedDatasetId, selectedCol1]);

  // Run CLO-2
  const runCLO2Analysis = useCallback(
    async (modeOverride?: CLO2Mode, paramsOverride?: Record<string, number>) => {
      const mode = modeOverride ?? clo2Mode;
      const params = paramsOverride ?? clo2Params;
      setClo2Loading(true);
      setClo2Error(null);
      try {
        const res = await api.runCLO2({
          mode,
          params,
          monte_carlo_trials: mcTrials,
          seed: mcSeed,
        });
        setClo2Result(res);
      } catch (err) {
        setClo2Error(err instanceof Error ? err.message : 'Failed to compute CLO-2 probability.');
      } finally {
        setClo2Loading(false);
      }
    },
    [clo2Mode, clo2Params, mcTrials, mcSeed]
  );

  const handleCLO2ModeChange = (nextMode: CLO2Mode) => {
    const nextParams =
      syncClo2WithTwin && simulation
        ? deriveClo2ParamsFromTwin(nextMode, simulation, parameters)
        : { ...DEFAULT_CLO2_PARAMS[nextMode] };
    setClo2Mode(nextMode);
    setClo2Params(nextParams);
    void runCLO2Analysis(nextMode, nextParams);
  };

  useEffect(() => {
    if (activeTab !== 'clo2') return;
    if (syncClo2WithTwin && simulation) {
      const synced = deriveClo2ParamsFromTwin(clo2Mode, simulation, parameters);
      setClo2Params(synced);
      void runCLO2Analysis(clo2Mode, synced);
      return;
    }
    if (!clo2Result && !clo2Loading) {
      void runCLO2Analysis();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, syncClo2WithTwin, simulation]);

  // Run CLO-3
  const runCLO3Analysis = useCallback(async () => {
    setClo3Loading(true);
    setClo3Error(null);
    try {
      if (clo3Test === 'chi_square') {
        const observed_counts = parseNumericSequence(observedText, 'Observed counts');
        const expected_counts =
          expectedText.trim() !== '' ? parseNumericSequence(expectedText, 'Expected counts') : undefined;
        const res = await api.runCLO3({
          test_type: 'chi_square',
          alpha: clo3Alpha,
          alternative: clo3Alt,
          observed_counts,
          expected_counts,
        });
        setClo3Result(res);
        return;
      }

      const needTwo =
        clo3Test === 'f_test' ||
        clo3Test === 'correlation_regression' ||
        (clo3Test === 't_test' && tTestTwoSample);

      const sample = resolveSampleInputs(needTwo);
      let pop_std: number | undefined;
      if (clo3Test === 'z_test' || (clo3Test === 'confidence_interval' && popStdInput.trim() !== '')) {
        const parsedStd = Number(popStdInput.trim());
        if (!Number.isFinite(parsedStd) || parsedStd <= 0) {
          throw new Error('Population standard deviation (σ) must be a positive number.');
        }
        pop_std = parsedStd;
      }

      const res = await api.runCLO3({
        test_type: clo3Test,
        alpha: clo3Alpha,
        alternative: clo3Alt,
        ...sample,
        hypothesized_mean: hypothesizedMean,
        pop_std,
      });
      setClo3Result(res);
    } catch (err) {
      setClo3Error(err instanceof Error ? err.message : 'Failed to run CLO-3 hypothesis test.');
    } finally {
      setClo3Loading(false);
    }
  }, [
    clo3Test,
    clo3Alpha,
    clo3Alt,
    tTestTwoSample,
    hypothesizedMean,
    popStdInput,
    observedText,
    expectedText,
    resolveSampleInputs,
  ]);

  useEffect(() => {
    if (activeTab !== 'clo3') return;
    if (inputSource === 'twin' && simulation && syncClo3WithTwin) {
      const preset = getClo3TwinPreset(clo3Test, simulation, parameters);
      setTwinSeries1(preset.series1);
      setTwinSeries2(preset.series2);
      setHypothesizedMean(preset.hypothesizedMean);
      setPopStdInput(preset.popStd);
      setObservedText(preset.observedText);
      setExpectedText(preset.expectedText);
      const needTwo =
        clo3Test === 'f_test' ||
        clo3Test === 'correlation_regression' ||
        (clo3Test === 't_test' && tTestTwoSample);
      const runSynced = async () => {
        setClo3Loading(true);
        setClo3Error(null);
        try {
          if (clo3Test === 'chi_square') {
            const observed_counts = parseNumericSequence(preset.observedText, 'Observed counts');
            const expected_counts = parseNumericSequence(preset.expectedText, 'Expected counts');
            const res = await api.runCLO3({
              test_type: 'chi_square',
              alpha: clo3Alpha,
              alternative: clo3Alt,
              observed_counts,
              expected_counts,
            });
            setClo3Result(res);
          } else {
            const values = extractTwinSeries(simulation, preset.series1);
            const values2 = needTwo ? extractTwinSeries(simulation, preset.series2) : undefined;
            const parsedStd = preset.popStd ? Number(preset.popStd) : undefined;
            const res = await api.runCLO3({
              test_type: clo3Test,
              alpha: clo3Alpha,
              alternative: clo3Alt,
              values,
              values2,
              hypothesized_mean: preset.hypothesizedMean,
              pop_std: parsedStd && Number.isFinite(parsedStd) && parsedStd > 0 ? parsedStd : undefined,
            });
            setClo3Result(res);
          }
        } catch (err) {
          setClo3Error(err instanceof Error ? err.message : 'Failed to run CLO-3 hypothesis test.');
        } finally {
          setClo3Loading(false);
        }
      };
      void runSynced();
      return;
    }
    if (!clo3Result && !clo3Loading) {
      if (inputSource === 'dataset' && (!selectedDatasetId || !selectedCol1)) return;
      void runCLO3Analysis();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, clo3Test, inputSource, syncClo3WithTwin, simulation, clo3Alpha, clo3Alt, tTestTwoSample]);

  const clo3NeedsTwoSamples =
    clo3Test === 'f_test' ||
    clo3Test === 'correlation_regression' ||
    (clo3Test === 't_test' && tTestTwoSample);

  const showDataInputBar = activeTab === 'clo1' || (activeTab === 'clo3' && clo3Test !== 'chi_square');

  return (
    <div className="space-y-5">
      {/* Header & Top CLO Tabs */}
      <div className="cv-glass rounded-2xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#EA580C]">
            <FlaskConical className="w-4 h-4" />
            CityVerse Statistical Laboratory
          </div>
          <h2 className="text-xl font-bold text-slate-100 mt-1">
            Interactive CLO-1, CLO-2 &amp; CLO-3 Computation Engine
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Backed by NumPy/SciPy verification, live urban datasets, Monte Carlo sampling, and 5-part mathematical proofs.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'clo1', label: 'CLO-1: Descriptive Statistics' },
              { id: 'clo2', label: 'CLO-2: Probability & Distributions' },
              { id: 'clo3', label: 'CLO-3: Statistical Inference' },
            ] as const
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all border ${
                  active
                    ? 'bg-[#EA580C]/15 text-[#EA580C] border-[#EA580C]/50 shadow-[0_0_20px_rgba(234,88,12,0.15)]'
                    : 'bg-[#0B1424]/70 text-slate-300 border-slate-800 hover:border-slate-700 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live 3D Twin Telemetry & Quick Parameter Controls */}
      {simulation && (
        <div className="cv-glass rounded-2xl p-4 space-y-3 border border-[#EA580C]/25">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
              <Cpu className="w-4 h-4 text-[#EA580C]" />
              <span>3D Digital Twin Live Telemetry</span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[#EA580C]/15 text-[#EA580C] border border-[#EA580C]/35 uppercase">
                {parameters.emergency_event !== 'none' ? parameters.emergency_event : 'live twin'}
              </span>
              {simLoading && (
                <span className="text-[10px] font-mono text-[#EA580C] animate-pulse">
                  Re-simulating…
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-slate-300">
              <span>
                Health: <strong className="text-[#00E5A0]">{formatNumber(simulation.city_health.overall_score, 1)}</strong>
              </span>
              <span>
                AQI μ: <strong className="text-slate-100">{formatNumber(simulation.environment.avg_aqi, 1)}</strong>
              </span>
              <span>
                P(Cong): <strong className="text-[#FFB547]">{formatPct(simulation.traffic.congestion_probability, true, 1)}</strong>
              </span>
              <span>
                Energy: <strong className="text-slate-100">{formatInt(simulation.energy.total_demand_mw)} MW</strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            <SliderControl
              label="Ambient Temp"
              value={parameters.temperature_c}
              min={5}
              max={48}
              step={0.5}
              unit="°C"
              onChange={(v) => updateParameters({ temperature_c: v })}
            />
            <SliderControl
              label="Traffic Density"
              value={parameters.traffic_density}
              min={0.1}
              max={1.5}
              step={0.02}
              onChange={(v) => updateParameters({ traffic_density: v })}
            />
            <SliderControl
              label="Green Space"
              value={parameters.green_space_pct}
              min={0}
              max={60}
              step={1}
              unit="%"
              onChange={(v) => updateParameters({ green_space_pct: v })}
            />
            <SliderControl
              label="Incident Prob"
              value={parameters.incident_probability}
              min={0.01}
              max={0.5}
              step={0.01}
              onChange={(v) => updateParameters({ incident_probability: v })}
            />
          </div>
        </div>
      )}

      {/* Shared Data Input Source Selector (CLO-1 and CLO-3 non-Chi2) */}
      {showDataInputBar && (
        <div className="cv-glass rounded-2xl p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
              <Database className="w-4 h-4 text-[#EA580C]" />
              Input Data Source
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'twin', label: '3D Twin Live', icon: Cpu },
                  { id: 'dataset', label: 'Dataset Library', icon: Database },
                  { id: 'manual', label: 'Manual Values', icon: Sigma },
                  { id: 'csv', label: 'Quick CSV Upload', icon: Upload },
                ] as const
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setInputSource(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                    inputSource === id
                      ? 'bg-[#DC2626]/20 text-[#EF4444] border-[#DC2626]/50'
                      : 'bg-[#050B14]/70 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>

          {inputSource === 'twin' && (
            <div className={`grid grid-cols-1 ${clo3NeedsTwoSamples ? 'md:grid-cols-2' : ''} gap-3`}>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  {clo3NeedsTwoSamples ? 'Primary 3D Twin Series (Sample 1 / X)' : '3D Twin Telemetry Series'}
                </label>
                <select
                  value={twinSeries1}
                  onChange={(e) => setTwinSeries1(e.target.value as TwinSeriesId)}
                  className="w-full bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#EA580C]"
                >
                  {TWIN_SERIES_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} — [{opt.cloHint}]
                    </option>
                  ))}
                </select>
              </div>
              {clo3NeedsTwoSamples && (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Secondary 3D Twin Series (Sample 2 / Y)
                  </label>
                  <select
                    value={twinSeries2}
                    onChange={(e) => setTwinSeries2(e.target.value as TwinSeriesId)}
                    className="w-full bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#EA580C]"
                  >
                    {TWIN_SERIES_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label} — [{opt.cloHint}]
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {inputSource === 'dataset' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Select Dataset</label>
                <select
                  value={selectedDatasetId}
                  onChange={(e) => setSelectedDatasetId(e.target.value)}
                  disabled={datasetsLoading || datasets.length === 0}
                  className="w-full bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#EA580C]"
                >
                  {datasets.length === 0 && <option value="">No datasets available</option>}
                  {datasets.map((ds) => (
                    <option key={ds.id} value={ds.id}>
                      {ds.name} ({ds.row_count} rows • {ds.is_synthetic ? 'Synthetic' : 'Uploaded'})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  {clo3NeedsTwoSamples ? 'Primary Column (Sample 1 / X)' : 'Numeric Column'}
                </label>
                <select
                  value={selectedCol1}
                  onChange={(e) => setSelectedCol1(e.target.value)}
                  disabled={numericDatasetCols.length === 0}
                  className="w-full bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#EA580C]"
                >
                  {numericDatasetCols.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {clo3NeedsTwoSamples && (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Secondary Column (Sample 2 / Y)
                  </label>
                  <select
                    value={selectedCol2}
                    onChange={(e) => setSelectedCol2(e.target.value)}
                    disabled={numericDatasetCols.length === 0}
                    className="w-full bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#EA580C]"
                  >
                    {numericDatasetCols.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {inputSource === 'manual' && (
            <div className={`grid grid-cols-1 ${clo3NeedsTwoSamples ? 'md:grid-cols-2' : ''} gap-3`}>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">
                  {clo3NeedsTwoSamples
                    ? 'Sample 1 / X Values (comma or space-separated)'
                    : 'Numeric Values (comma or space-separated)'}
                </label>
                <textarea
                  rows={2}
                  value={manualText1}
                  onChange={(e) => setManualText1(e.target.value)}
                  placeholder="e.g., 42, 45, 38, 51, 49, 44"
                  className="w-full font-mono text-xs bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-[#EA580C]"
                />
              </div>
              {clo3NeedsTwoSamples && (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Sample 2 / Y Values (comma or space-separated)
                  </label>
                  <textarea
                    rows={2}
                    value={manualText2}
                    onChange={(e) => setManualText2(e.target.value)}
                    placeholder="e.g., 38, 41, 36, 44, 46, 40"
                    className="w-full font-mono text-xs bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              )}
            </div>
          )}

          {inputSource === 'csv' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Quick CSV Parse (.csv)</label>
                <label className="flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-dashed border-[#EA580C]/40 bg-[#050B14]/70 hover:bg-[#EA580C]/5 cursor-pointer text-xs text-slate-200">
                  <FileSpreadsheet className="w-4 h-4 text-[#EA580C]" />
                  <span className="truncate">{csvFileName || 'Choose CSV file…'}</span>
                  <input
                    type="file"
                    accept=".csv,.txt"
                    className="hidden"
                    onChange={(e) => void handleQuickCsvUpload(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Primary Column</label>
                <select
                  value={csvCol1}
                  onChange={(e) => setCsvCol1(e.target.value)}
                  disabled={csvColumns.length === 0}
                  className="w-full bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-xs text-slate-100"
                >
                  {csvColumns.length === 0 && <option value="">Upload CSV first</option>}
                  {csvColumns.map((c) => (
                    <option key={c} value={c}>
                      {c} ({csvDataMap[c]?.length ?? 0} values)
                    </option>
                  ))}
                </select>
              </div>
              {clo3NeedsTwoSamples && (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Secondary Column</label>
                  <select
                    value={csvCol2}
                    onChange={(e) => setCsvCol2(e.target.value)}
                    disabled={csvColumns.length === 0}
                    className="w-full bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-xs text-slate-100"
                  >
                    {csvColumns.map((c) => (
                      <option key={c} value={c}>
                        {c} ({csvDataMap[c]?.length ?? 0} values)
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {csvParseError && (
                <p className="md:col-span-3 text-xs text-[#FF4757]">{csvParseError}</p>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== CLO-1 TAB ==================== */}
      {activeTab === 'clo1' && (
        <div className="space-y-4">
          <div className="cv-glass rounded-2xl p-4 grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">
                Optional Target Value x (for Z-Score)
              </label>
              <input
                type="number"
                step="any"
                value={targetValueText}
                onChange={(e) => setTargetValueText(e.target.value)}
                placeholder="Blank uses sample max"
                className="w-full font-mono text-xs bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-[#EA580C]"
              />
            </div>

            <SliderControl
              label="Chebyshev Multiplier k"
              value={chebyshevK}
              min={1.1}
              max={5.0}
              step={0.1}
              onChange={setChebyshevK}
              hint={`Theoretical minimum inside x̄ ± k·s: ${((1 - 1 / (chebyshevK * chebyshevK)) * 100).toFixed(1)}%`}
            />

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void runCLO1Analysis()}
                disabled={clo1Loading}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#DC2626] text-slate-950 font-semibold text-xs hover:opacity-95 disabled:opacity-50 transition-opacity"
              >
                <Play className="w-3.5 h-3.5" />
                {clo1Loading ? 'Computing…' : 'Run CLO-1 Analysis'}
              </button>
            </div>
          </div>

          {clo1Error && (
            <div className="rounded-xl border border-[#FF4757]/40 bg-[#FF4757]/10 px-4 py-3 text-xs text-[#FF4757]">
              {clo1Error}
            </div>
          )}

          {clo1Result && (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                <MetricTile label="Count (n)" value={formatInt(clo1Result.count)} accent="cyan" />
                <MetricTile label="Sample Mean (x̄)" value={formatNumber(clo1Result.mean, 4)} accent="cyan" />
                <MetricTile label="Median (Q₂)" value={formatNumber(clo1Result.median, 4)} accent="success" />
                <MetricTile
                  label={`Mode (${String(clo1Result.mode_type ?? '').replace(/_/g, ' ')})`}
                  value={
                    Array.isArray(clo1Result.modes) && clo1Result.modes.length > 0
                      ? clo1Result.modes.slice(0, 3).map((m: number) => formatNumber(m, 2)).join(', ')
                      : 'No unique mode'
                  }
                  accent="purple"
                />
                <MetricTile
                  label="Range (Max − Min)"
                  value={formatNumber(clo1Result.range, 4)}
                  sub={`[${formatNumber(clo1Result.min, 2)}, ${formatNumber(clo1Result.max, 2)}]`}
                  accent="warning"
                />
                <MetricTile
                  label="Sample Variance (s²)"
                  value={formatNumber(clo1Result.sample_variance, 4)}
                  sub={`Pop σ² = ${formatNumber(clo1Result.population_variance, 4)}`}
                  accent="cyan"
                />
                <MetricTile
                  label="Sample Std Dev (s)"
                  value={formatNumber(clo1Result.sample_std, 4)}
                  sub={`Pop σ = ${formatNumber(clo1Result.population_std, 4)}`}
                  accent="cyan"
                />
                <MetricTile
                  label="Coeff. of Variation (CV%)"
                  value={clo1Result.cv_pct !== null ? `${formatNumber(clo1Result.cv_pct, 2)}%` : 'Undefined'}
                  accent="purple"
                />
                <MetricTile
                  label="Skewness & Shape"
                  value={formatNumber(clo1Result.skewness, 4)}
                  sub={String(clo1Result.distribution_shape ?? '')}
                  accent="warning"
                />
                <MetricTile
                  label={clo1Result.target_value !== null ? `Z-Score (x=${clo1Result.target_value})` : 'Z-Score (Target)'}
                  value={
                    clo1Result.target_z_score !== null && clo1Result.target_z_score !== undefined
                      ? formatNumber(clo1Result.target_z_score, 4)
                      : 'Enter target x'
                  }
                  sub={
                    clo1Result.target_value !== null
                      ? 'Standard deviations from mean'
                      : 'Optional target field blank'
                  }
                  accent="success"
                />
              </div>

              {/* Chebyshev Bound Summary */}
              {clo1Result.chebyshev && (
                <div className="cv-glass rounded-2xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-100">
                      Chebyshev&apos;s Theorem Bound (k = {formatNumber(clo1Result.chebyshev.k, 2)})
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Interval [{formatNumber(clo1Result.chebyshev.lower_bound, 3)},{' '}
                      {formatNumber(clo1Result.chebyshev.upper_bound, 3)}] guarantees at least{' '}
                      <span className="text-[#EA580C] font-mono font-semibold">
                        {formatPct(clo1Result.chebyshev.min_proportion, true, 2)}
                      </span>{' '}
                      of any distribution.
                    </p>
                  </div>
                  <div className="flex items-center gap-4 text-xs font-mono">
                    <div className="px-3 py-1.5 rounded-xl bg-[#0B1424] border border-slate-800">
                      Theoretical Min:{' '}
                      <span className="text-[#EA580C] font-semibold">
                        {formatPct(clo1Result.chebyshev.min_proportion, true, 2)}
                      </span>
                    </div>
                    <div className="px-3 py-1.5 rounded-xl bg-[#0B1424] border border-slate-800">
                      Empirical Observed:{' '}
                      <span className="text-[#00E5A0] font-semibold">
                        {formatPct(clo1Result.chebyshev.empirical_proportion, true, 2)}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <HistogramChart
                  data={clo1Result.histogram ?? []}
                  xKey="bin"
                  yKey="count"
                  title="Distribution Histogram"
                  subtitle={`n = ${clo1Result.count} observations • Shape: ${clo1Result.distribution_shape}`}
                  exportName="clo1-histogram"
                />
                {clo1Result.quartiles && (
                  <div className="space-y-3">
                    <BoxPlotSvg
                      min={clo1Result.quartiles.whisker_low}
                      q1={clo1Result.quartiles.q1}
                      median={clo1Result.quartiles.q2}
                      q3={clo1Result.quartiles.q3}
                      max={clo1Result.quartiles.whisker_high}
                      mean={clo1Result.mean}
                      outliers={clo1Result.quartiles.outliers ?? []}
                    />
                    <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-3 grid grid-cols-3 sm:grid-cols-6 gap-2 text-[11px] font-mono">
                      <div>
                        <span className="text-slate-400 block">Min</span>
                        <span className="text-slate-100">{formatNumber(clo1Result.min, 2)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Q1</span>
                        <span className="text-[#EA580C]">{formatNumber(clo1Result.quartiles.q1, 2)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Median</span>
                        <span className="text-[#00E5A0]">{formatNumber(clo1Result.quartiles.q2, 2)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Q3</span>
                        <span className="text-[#EA580C]">{formatNumber(clo1Result.quartiles.q3, 2)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">IQR</span>
                        <span className="text-[#EF4444]">{formatNumber(clo1Result.quartiles.iqr, 2)}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block">Outliers</span>
                        <span className="text-[#FF4757]">
                          {Array.isArray(clo1Result.quartiles.outliers)
                            ? clo1Result.quartiles.outliers.length
                            : 0}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 5-part Mathematical Proofs */}
              <div className="cv-glass rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                  <Sigma className="w-4 h-4 text-[#EA580C]" />
                  5-Part Mathematical Derivations (CLO-1)
                </h3>
                <MathProofList proofs={(clo1Result.proofs ?? []) as MathProof[]} />
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================== CLO-2 TAB ==================== */}
      {activeTab === 'clo2' && (
        <div className="space-y-4">
          <div className="cv-glass rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {CLO2_MODE_OPTIONS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleCLO2ModeChange(m.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                      clo2Mode === m.id
                        ? 'bg-[#EA580C]/15 text-[#EA580C] border-[#EA580C]/50'
                        : 'bg-[#0B1424]/70 text-slate-300 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setSyncClo2WithTwin((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                  syncClo2WithTwin
                    ? 'bg-[#00E5A0]/15 text-[#00E5A0] border-[#00E5A0]/40'
                    : 'bg-[#050B14]/80 text-slate-400 border-slate-800 hover:text-slate-200'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncClo2WithTwin ? 'animate-none' : ''}`} />
                {syncClo2WithTwin ? 'Synced with 3D Twin' : 'Manual Params'}
              </button>
            </div>

            {/* Dynamic parameter inputs */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {Object.entries(clo2Params).map(([key, val]) => (
                <div key={key}>
                  <label className="block text-[11px] text-slate-400 font-mono mb-1">{key}</label>
                  <input
                    type="number"
                    step="any"
                    value={val}
                    onChange={(e) => {
                      const num = Number(e.target.value);
                      if (Number.isFinite(num)) {
                        setSyncClo2WithTwin(false);
                        setClo2Params((prev) => ({ ...prev, [key]: num }));
                      }
                    }}
                    className="w-full font-mono text-xs bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-[#EA580C] focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end pt-1 border-t border-slate-800/80">
              <SliderControl
                label="Monte Carlo Trials"
                value={mcTrials}
                min={500}
                max={25000}
                step={500}
                onChange={setMcTrials}
              />
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">PRNG Seed</label>
                <input
                  type="number"
                  value={mcSeed}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    if (Number.isFinite(n)) setMcSeed(Math.round(n));
                  }}
                  className="w-full font-mono text-xs bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-[#EA580C]"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void runCLO2Analysis()}
                  disabled={clo2Loading}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#DC2626] text-slate-950 font-semibold text-xs hover:opacity-95 disabled:opacity-50"
                >
                  <Play className="w-3.5 h-3.5" />
                  {clo2Loading ? 'Simulating…' : 'Compute & Run Monte Carlo'}
                </button>
              </div>
            </div>
          </div>

          {clo2Error && (
            <div className="rounded-xl border border-[#FF4757]/40 bg-[#FF4757]/10 px-4 py-3 text-xs text-[#FF4757]">
              {clo2Error}
            </div>
          )}

          {clo2Result && (
            <>
              {/* Summary Tiles */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                {clo2Result.mode === 'basic' && (
                  <>
                    <MetricTile label="P(A ∪ B)" value={formatNumber(clo2Result.p_a_or_b, 4)} sub={`MC: ${formatNumber(clo2Result.monte_carlo?.p_a_or_b, 4)}`} accent="cyan" />
                    <MetricTile label="P(A ∩ B)" value={formatNumber(clo2Result.p_a_and_b, 4)} sub={`MC: ${formatNumber(clo2Result.monte_carlo?.p_a_and_b, 4)}`} accent="purple" />
                    <MetricTile label="Independent?" value={clo2Result.are_independent ? 'Yes' : 'No'} accent={clo2Result.are_independent ? 'success' : 'warning'} />
                    <MetricTile label="Mutually Exclusive?" value={clo2Result.are_mutually_exclusive ? 'Yes' : 'No'} accent="cyan" />
                  </>
                )}
                {clo2Result.mode === 'conditional' && (
                  <>
                    <MetricTile label="P(A | B)" value={formatNumber(clo2Result.p_a_given_b, 4)} sub={`MC: ${formatNumber(clo2Result.monte_carlo?.p_a_given_b, 4)}`} accent="cyan" />
                    <MetricTile label="P(B | A)" value={formatNumber(clo2Result.p_b_given_a, 4)} sub={`MC: ${formatNumber(clo2Result.monte_carlo?.p_b_given_a, 4)}`} accent="purple" />
                    <MetricTile label="P(A ∩ B)" value={formatNumber(clo2Result.p_a_and_b, 4)} sub={`MC: ${formatNumber(clo2Result.monte_carlo?.p_a_and_b, 4)}`} accent="success" />
                    <MetricTile label="Monte Carlo Trials" value={formatInt(clo2Result.monte_carlo?.trials)} accent="warning" />
                  </>
                )}
                {clo2Result.mode === 'bayes' && (
                  <>
                    <MetricTile label="Posterior P(A | B)" value={formatNumber(clo2Result.p_a_given_b, 4)} sub={`MC: ${formatNumber(clo2Result.monte_carlo?.p_a_given_b, 4)}`} accent="cyan" />
                    <MetricTile label="Posterior P(A' | B)" value={formatNumber(clo2Result.p_not_a_given_b, 4)} accent="purple" />
                    <MetricTile label="Total Evidence P(B)" value={formatNumber(clo2Result.p_b, 4)} sub={`MC: ${formatNumber(clo2Result.monte_carlo?.p_b, 4)}`} accent="success" />
                    <MetricTile label="Prior P(A)" value={formatNumber(clo2Result.p_a, 4)} accent="warning" />
                  </>
                )}
                {clo2Result.mode === 'total_prob' && (
                  <>
                    <MetricTile label="Total P(B)" value={formatNumber(clo2Result.p_b, 4)} sub={`MC: ${formatNumber(clo2Result.monte_carlo?.p_b, 4)}`} accent="cyan" />
                    <MetricTile label="Partitions" value={formatInt(clo2Result.priors?.length)} accent="purple" />
                    <MetricTile label="Top Posterior P(Aᵢ|B)" value={formatNumber(Math.max(...(clo2Result.posteriors ?? [0])), 4)} accent="success" />
                    <MetricTile label="Monte Carlo Trials" value={formatInt(clo2Result.monte_carlo?.trials)} accent="warning" />
                  </>
                )}
                {clo2Result.mode === 'perm_comb' && (
                  <>
                    <MetricTile label={`P(${clo2Result.n}, ${clo2Result.r})`} value={formatInt(clo2Result.permutations)} accent="cyan" />
                    <MetricTile label={`C(${clo2Result.n}, ${clo2Result.r})`} value={formatInt(clo2Result.combinations)} accent="purple" />
                    <MetricTile label="1 / C(n, r)" value={formatNumber(clo2Result.probability_single_combination, 6)} accent="success" />
                    <MetricTile label="1 / P(n, r)" value={formatNumber(clo2Result.probability_single_permutation, 6)} accent="warning" />
                  </>
                )}
                {clo2Result.mode === 'binomial' && (
                  <>
                    <MetricTile label={`P(X = ${clo2Result.k})`} value={formatNumber(clo2Result.pmf_at_k, 4)} sub={`MC: ${formatNumber(clo2Result.monte_carlo?.empirical_pmf_at_k, 4)}`} accent="cyan" />
                    <MetricTile label={`P(X ≤ ${clo2Result.k})`} value={formatNumber(clo2Result.cdf_at_k, 4)} sub={`MC: ${formatNumber(clo2Result.monte_carlo?.empirical_cdf_at_k, 4)}`} accent="purple" />
                    <MetricTile label="Theoretical Mean (np)" value={formatNumber(clo2Result.theoretical_mean, 4)} sub={`MC: ${formatNumber(clo2Result.monte_carlo?.empirical_mean, 4)}`} accent="success" />
                    <MetricTile label="Theoretical SD" value={formatNumber(clo2Result.theoretical_std, 4)} sub={`MC: ${formatNumber(clo2Result.monte_carlo?.empirical_std, 4)}`} accent="warning" />
                  </>
                )}
                {(clo2Result.mode === 'uniform' || clo2Result.mode === 'normal') && (
                  <>
                    <MetricTile label="Theoretical Probability" value={formatNumber(clo2Result.theoretical_prob, 4)} sub={`MC: ${formatNumber(clo2Result.monte_carlo?.empirical_prob, 4)}`} accent="cyan" />
                    <MetricTile label="Theoretical Mean (μ)" value={formatNumber(clo2Result.theoretical_mean, 4)} sub={`MC: ${formatNumber(clo2Result.monte_carlo?.empirical_mean, 4)}`} accent="success" />
                    <MetricTile label="Theoretical SD (σ)" value={formatNumber(clo2Result.theoretical_std, 4)} sub={`MC: ${formatNumber(clo2Result.monte_carlo?.empirical_std, 4)}`} accent="purple" />
                    <MetricTile label="Monte Carlo Trials" value={formatInt(clo2Result.monte_carlo?.trials)} accent="warning" />
                  </>
                )}
                {clo2Result.mode === 'normal_approx_binomial' && (
                  <>
                    <MetricTile label="Exact Binomial Prob" value={formatNumber(clo2Result.exact_binomial_prob, 4)} sub={`MC: ${formatNumber(clo2Result.monte_carlo?.empirical_prob, 4)}`} accent="cyan" />
                    <MetricTile label="Normal Approx (w/ CC)" value={formatNumber(clo2Result.normal_approx_prob, 4)} sub={`No CC: ${formatNumber(clo2Result.normal_no_cc_prob, 4)}`} accent="purple" />
                    <MetricTile label="|Approximation Error|" value={formatNumber(clo2Result.absolute_error, 5)} accent="warning" />
                    <MetricTile
                      label="np ≥ 5 & nq ≥ 5"
                      value={clo2Result.condition_met ? 'Satisfied' : 'Not Met'}
                      sub={`np=${formatNumber(clo2Result.np, 1)}, nq=${formatNumber(clo2Result.nq, 1)}`}
                      accent={clo2Result.condition_met ? 'success' : 'danger'}
                    />
                  </>
                )}
              </div>

              {/* Probability Tree */}
              {Array.isArray(clo2Result.probability_tree) && clo2Result.probability_tree.length > 0 && (
                <ProbabilityTreeDiagram nodes={clo2Result.probability_tree} />
              )}

              {/* Binomial PMF BarChart: Theoretical vs Monte Carlo */}
              {clo2Result.mode === 'binomial' && Array.isArray(clo2Result.pmf_cdf_data) && (
                <ChartShell
                  title="Binomial PMF: Theoretical vs Monte Carlo Empirical Frequencies"
                  subtitle={`Binomial(n=${clo2Result.n}, p=${clo2Result.p}) • ${formatInt(clo2Result.monte_carlo?.trials)} MC trials`}
                  exportName="clo2-binomial-pmf"
                  height={270}
                >
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={clo2Result.pmf_cdf_data}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                      <XAxis dataKey="x" tick={{ fill: '#94A3B8', fontSize: 10 }} />
                      <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#050B14',
                          border: '1px solid rgba(234,88,12,0.35)',
                          borderRadius: '10px',
                          fontSize: '11px',
                          color: '#F1F5F9',
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="pmf" name="Theoretical PMF" fill="#EA580C" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="empirical_pmf" name="Monte Carlo Empirical" fill="#EF4444" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </ChartShell>
              )}

              {/* Normal Approx to Binomial Comparison Chart + Shaded Curve */}
              {clo2Result.mode === 'normal_approx_binomial' && Array.isArray(clo2Result.comparison_data) && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <ChartShell
                    title="Exact Binomial PMF vs Normal PDF Overlay"
                    subtitle={`Continuity correction [${clo2Result.cc_low}, ${clo2Result.cc_high}]`}
                    exportName="clo2-normal-approx-overlay"
                    height={250}
                  >
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={clo2Result.comparison_data}>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                        <XAxis dataKey="x" tick={{ fill: '#94A3B8', fontSize: 10 }} />
                        <YAxis tick={{ fill: '#94A3B8', fontSize: 10 }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#050B14',
                            border: '1px solid rgba(234,88,12,0.35)',
                            borderRadius: '10px',
                            fontSize: '11px',
                            color: '#F1F5F9',
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar dataKey="exact_pmf" name="Exact Binomial PMF" fill="#EA580C" radius={[3, 3, 0, 0]} />
                        <Line type="monotone" dataKey="normal_pdf" name="Normal PDF" stroke="#FFB547" strokeWidth={2.5} dot={false} />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </ChartShell>
                  {Array.isArray(clo2Result.curve_data) && (
                    <ShadedDistributionChart
                      data={clo2Result.curve_data}
                      title="Continuity-Corrected Normal Region"
                      subtitle={`P(${clo2Result.cc_low} ≤ X ≤ ${clo2Result.cc_high}) ≈ ${formatNumber(clo2Result.normal_approx_prob, 4)}`}
                      xKey="x"
                      yKey="pdf"
                      shadeKey="shaded"
                      shadeColor="#DC2626"
                      exportName="clo2-normal-approx-shaded"
                    />
                  )}
                </div>
              )}

              {/* Uniform / Normal Shaded Distribution Chart */}
              {(clo2Result.mode === 'uniform' || clo2Result.mode === 'normal') &&
                Array.isArray(clo2Result.curve_data) && (
                  <ShadedDistributionChart
                    data={clo2Result.curve_data}
                    title={
                      clo2Result.mode === 'uniform'
                        ? `Continuous Uniform(${clo2Result.a}, ${clo2Result.b}) Shaded Probability`
                        : `Normal(${clo2Result.mu}, ${clo2Result.sigma}²) Shaded Probability`
                    }
                    subtitle={`Shaded area = ${formatNumber(clo2Result.theoretical_prob, 4)} (${formatPct(clo2Result.theoretical_prob, true, 2)})`}
                    xKey="x"
                    yKey="pdf"
                    shadeKey="shaded"
                    shadeColor="#DC2626"
                    exportName={`clo2-${clo2Result.mode}`}
                  />
                )}

              <div className="cv-glass rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                  <Sigma className="w-4 h-4 text-[#EA580C]" />
                  5-Part Mathematical Derivations (CLO-2)
                </h3>
                <MathProofList proofs={(clo2Result.proofs ?? []) as MathProof[]} />
              </div>
            </>
          )}
        </div>
      )}

      {/* ==================== CLO-3 TAB ==================== */}
      {activeTab === 'clo3' && (
        <div className="space-y-4">
          <div className="cv-glass rounded-2xl p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {CLO3_TEST_OPTIONS.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setClo3Test(t.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                      clo3Test === t.id
                        ? 'bg-[#EA580C]/15 text-[#EA580C] border-[#EA580C]/50'
                        : 'bg-[#0B1424]/70 text-slate-300 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              {inputSource === 'twin' && (
                <button
                  type="button"
                  onClick={() => setSyncClo3WithTwin((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                    syncClo3WithTwin
                      ? 'bg-[#00E5A0]/15 text-[#00E5A0] border-[#00E5A0]/40'
                      : 'bg-[#050B14]/80 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {syncClo3WithTwin ? '3D Twin Preset Auto-Sync' : 'Custom Twin Series'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
              {/* Alpha selector */}
              <div>
                <label className="block text-[11px] text-slate-400 mb-1">Significance Level (α)</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[0.01, 0.05, 0.1].map((a) => (
                    <button
                      key={a}
                      type="button"
                      onClick={() => setClo3Alpha(a)}
                      className={`py-2 rounded-xl font-mono text-xs border transition-colors ${
                        clo3Alpha === a
                          ? 'bg-[#EA580C]/15 text-[#EA580C] border-[#EA580C]/50'
                          : 'bg-[#050B14]/80 text-slate-300 border-slate-800'
                      }`}
                    >
                      {a}
                    </button>
                  ))}
                </div>
              </div>

              {/* Alternative hypothesis */}
              {clo3Test !== 'chi_square' && clo3Test !== 'confidence_interval' && (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Alternative Hypothesis (H₁)</label>
                  <select
                    value={clo3Alt}
                    onChange={(e) => setClo3Alt(e.target.value as 'two-sided' | 'less' | 'greater')}
                    className="w-full bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#EA580C]"
                  >
                    <option value="two-sided">Two-Sided (≠)</option>
                    <option value="less">Left-Tailed (&lt;)</option>
                    <option value="greater">Right-Tailed (&gt;)</option>
                  </select>
                </div>
              )}

              {/* t-test one-sample vs two-sample toggle */}
              {clo3Test === 't_test' && (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">t-Test Variant</label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setTTestTwoSample(false)}
                      className={`py-2 rounded-xl text-xs border ${
                        !tTestTwoSample
                          ? 'bg-[#DC2626]/20 text-[#EF4444] border-[#DC2626]/50'
                          : 'bg-[#050B14]/80 text-slate-300 border-slate-800'
                      }`}
                    >
                      1-Sample
                    </button>
                    <button
                      type="button"
                      onClick={() => setTTestTwoSample(true)}
                      className={`py-2 rounded-xl text-xs border ${
                        tTestTwoSample
                          ? 'bg-[#DC2626]/20 text-[#EF4444] border-[#DC2626]/50'
                          : 'bg-[#050B14]/80 text-slate-300 border-slate-800'
                      }`}
                    >
                      2-Sample Welch
                    </button>
                  </div>
                </div>
              )}

              {/* Hypothesized mean */}
              {(clo3Test === 'z_test' || clo3Test === 't_test' || clo3Test === 'confidence_interval') && (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    {tTestTwoSample && clo3Test === 't_test'
                      ? 'Hypothesized Diff (Δ₀)'
                      : 'Hypothesized Mean (μ₀)'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={hypothesizedMean}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (Number.isFinite(n)) setHypothesizedMean(n);
                    }}
                    className="w-full font-mono text-xs bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              )}

              {/* Known Pop Std */}
              {(clo3Test === 'z_test' || clo3Test === 'confidence_interval') && (
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    {clo3Test === 'z_test'
                      ? 'Known Pop. Std Dev (σ, required)'
                      : 'Pop. Std Dev (σ, blank = t-CI)'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={popStdInput}
                    onChange={(e) => setPopStdInput(e.target.value)}
                    placeholder={clo3Test === 'confidence_interval' ? 'Optional' : 'e.g., 5.0'}
                    className="w-full font-mono text-xs bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-[#EA580C]"
                  />
                </div>
              )}
            </div>

            {clo3Test === 'chi_square' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Observed Counts (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={observedText}
                    onChange={(e) => setObservedText(e.target.value)}
                    className="w-full font-mono text-xs bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">
                    Expected Counts (blank = equal uniform proportions)
                  </label>
                  <input
                    type="text"
                    value={expectedText}
                    onChange={(e) => setExpectedText(e.target.value)}
                    className="w-full font-mono text-xs bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-slate-100"
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => void runCLO3Analysis()}
                disabled={clo3Loading}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#DC2626] text-slate-950 font-semibold text-xs hover:opacity-95 disabled:opacity-50"
              >
                <Activity className="w-3.5 h-3.5" />
                {clo3Loading ? 'Running Test…' : 'Execute Hypothesis Test'}
              </button>
            </div>
          </div>

          {clo3Error && (
            <div className="rounded-xl border border-[#FF4757]/40 bg-[#FF4757]/10 px-4 py-3 text-xs text-[#FF4757]">
              {clo3Error}
            </div>
          )}

          {clo3Result && (
            <>
              {/* Decision Header */}
              <div className="cv-glass rounded-2xl p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-slate-100">{clo3Result.test_name}</h3>
                    <div className="flex flex-wrap gap-3 text-xs font-mono text-slate-300 mt-1">
                      <span>{clo3Result.null_hypothesis}</span>
                      <span className="text-slate-500">|</span>
                      <span className="text-[#EA580C]">{clo3Result.alternative_hypothesis}</span>
                    </div>
                  </div>
                  <div
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold border self-start ${
                      clo3Result.reject_null
                        ? 'text-[#FF4757] bg-[#FF4757]/15 border-[#FF4757]/40'
                        : 'text-[#00E5A0] bg-[#00E5A0]/15 border-[#00E5A0]/40'
                    }`}
                  >
                    {clo3Result.reject_null ? (
                      <XCircle className="w-4 h-4" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    {clo3Result.decision}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <MetricTile
                    label="Test Statistic"
                    value={formatNumber(clo3Result.test_statistic, 4)}
                    accent="cyan"
                  />
                  <MetricTile
                    label="p-value"
                    value={formatNumber(clo3Result.p_value, 5)}
                    sub={`vs α = ${clo3Result.alpha}`}
                    accent={clo3Result.reject_null ? 'danger' : 'success'}
                  />
                  <MetricTile
                    label="Critical Value(s)"
                    value={
                      Array.isArray(clo3Result.critical_values)
                        ? clo3Result.critical_values.map((c: number) => formatNumber(c, 3)).join(', ')
                        : '—'
                    }
                    accent="purple"
                  />
                  <MetricTile
                    label={
                      clo3Result.r !== undefined
                        ? 'Pearson r / R²'
                        : clo3Result.margin_of_error !== undefined
                          ? 'Margin of Error'
                          : 'Significance α'
                    }
                    value={
                      clo3Result.r !== undefined
                        ? `${formatNumber(clo3Result.r, 3)} / ${formatPct(clo3Result.r_squared, true, 1)}`
                        : clo3Result.margin_of_error !== undefined
                          ? `±${formatNumber(clo3Result.margin_of_error, 4)}`
                          : String(clo3Result.alpha)
                    }
                    accent="warning"
                  />
                </div>

                <div className="rounded-xl bg-[#050B14]/75 border border-slate-800/80 p-3 text-xs text-slate-300 leading-relaxed">
                  <span className="font-semibold text-slate-100">Statistical Conclusion &amp; Assumptions: </span>
                  {clo3Result.conclusion}
                </div>
              </div>

              {/* Charts */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {Array.isArray(clo3Result.curve_data) && (
                  <ShadedDistributionChart
                    data={clo3Result.curve_data}
                    title={`${clo3Result.test_name} — Rejection Region (α = ${clo3Result.alpha})`}
                    subtitle={`Test Statistic = ${formatNumber(clo3Result.test_statistic, 4)} • p = ${formatNumber(clo3Result.p_value, 5)}`}
                    xKey="x"
                    yKey="pdf"
                    shadeKey="is_rejection"
                    shadeColor="#FF4757"
                    exportName="clo3-rejection-region"
                  />
                )}

                {clo3Result.confidence_interval && (
                  <div className="space-y-3">
                    <ConfidenceIntervalBar
                      low={clo3Result.confidence_interval.low}
                      estimate={
                        clo3Result.sample_summary?.mean ??
                        clo3Result.sample_summary?.diff ??
                        clo3Result.slope ??
                        (clo3Result.confidence_interval.low + clo3Result.confidence_interval.high) / 2
                      }
                      high={clo3Result.confidence_interval.high}
                      nullValue={
                        clo3Result.test_type === 'correlation_regression'
                          ? 0
                          : clo3Result.test_type === 'f_test'
                            ? 1
                            : hypothesizedMean
                      }
                      level={clo3Result.confidence_interval.level}
                    />
                    {clo3Result.test_type === 'correlation_regression' && (
                      <div className="rounded-xl bg-[#0B1424]/75 border border-slate-800/80 p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono">
                        <div>
                          <span className="text-slate-400 text-[10px] block">Slope (b₁)</span>
                          <span className="text-[#EA580C]">{formatNumber(clo3Result.slope, 4)}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] block">Intercept (b₀)</span>
                          <span className="text-[#00E5A0]">{formatNumber(clo3Result.intercept, 4)}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] block">Pearson r</span>
                          <span className="text-[#EF4444]">{formatNumber(clo3Result.r, 4)}</span>
                        </div>
                        <div>
                          <span className="text-slate-400 text-[10px] block">R²</span>
                          <span className="text-[#FFB547]">{formatPct(clo3Result.r_squared, true, 2)}</span>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {Array.isArray(clo3Result.scatter_points) && clo3Result.scatter_points.length > 0 && (
                <RegressionScatterChart
                  points={clo3Result.scatter_points}
                  title="OLS Linear Regression Scatter & Fitted Line"
                  xLabel={inputSource === 'dataset' ? selectedCol1 || 'X' : 'X'}
                  yLabel={inputSource === 'dataset' ? selectedCol2 || 'Y' : 'Y'}
                  exportName="clo3-regression-scatter"
                />
              )}

              <div className="cv-glass rounded-2xl p-4 space-y-3">
                <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
                  <BarChart3 className="w-4 h-4 text-[#EA580C]" />
                  5-Part Mathematical Derivations (CLO-3)
                </h3>
                <MathProofList proofs={(clo3Result.proofs ?? []) as MathProof[]} />
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
