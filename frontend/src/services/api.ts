import type {
  CityParameters,
  FullSimulationResponse,
  SavedScenario,
  DatasetInfo,
  DatasetPreview,
  ReportMetadata,
  HealthWeights,
} from '../types/cityverse';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      ...(options?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...options?.headers,
    },
    ...options,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const err = await res.json();
      if (err?.detail) {
        detail = typeof err.detail === 'string' ? err.detail : JSON.stringify(err.detail);
      }
    } catch {
      // ignore json parse failure
    }
    throw new Error(detail);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<{ status: string; version: string; db_ok: boolean; datasets_count: number }>('/health'),

  runSimulation: (parameters: CityParameters) =>
    request<FullSimulationResponse>('/simulation/run', {
      method: 'POST',
      body: JSON.stringify(parameters),
    }),

  compareTrafficSignal: (parameters: CityParameters, alternative_signal_duration_sec: number) =>
    request<{
      current: {
        signal_duration_sec: number;
        congestion_probability: number;
        estimated_travel_time_min: number;
        traffic_flow_rate_vph: number;
        delay_probability: number;
      };
      alternative: {
        signal_duration_sec: number;
        congestion_probability: number;
        estimated_travel_time_min: number;
        traffic_flow_rate_vph: number;
        delay_probability: number;
      };
      deltas: {
        congestion_change_pct_pts: number;
        travel_time_change_min: number;
        flow_change_vph: number;
      };
      reasoning: string;
      proofs: FullSimulationResponse['traffic']['proofs'];
    }>('/simulation/traffic/signal-compare', {
      method: 'POST',
      body: JSON.stringify({ parameters, alternative_signal_duration_sec }),
    }),

  runCLO1: (payload: {
    values?: number[];
    dataset_id?: string;
    column?: string;
    target_value?: number;
    chebyshev_k?: number;
  }) =>
    request<Record<string, any>>('/lab/clo1', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  runCLO2: (payload: {
    mode: string;
    params: Record<string, number>;
    monte_carlo_trials?: number;
    seed?: number;
  }) =>
    request<Record<string, any>>('/lab/clo2', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  runCLO3: (payload: {
    test_type: string;
    alpha: number;
    alternative?: 'two-sided' | 'less' | 'greater';
    values?: number[];
    values2?: number[];
    dataset_id?: string;
    column?: string;
    column2?: string;
    hypothesized_mean?: number;
    pop_std?: number;
    observed_counts?: number[];
    expected_counts?: number[];
  }) =>
    request<Record<string, any>>('/lab/clo3', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  runCLT: (payload: {
    distribution: string;
    param1: number;
    param2: number;
    sample_size: number;
    num_samples: number;
    seed?: number;
  }) =>
    request<Record<string, any>>('/lab/clt', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  listScenarios: () => request<SavedScenario[]>('/scenarios'),

  createScenario: (name: string, description: string, parameters: CityParameters) =>
    request<SavedScenario>('/scenarios', {
      method: 'POST',
      body: JSON.stringify({ name, description, parameters }),
    }),

  renameScenario: (id: string, name: string, description?: string) =>
    request<SavedScenario>(`/scenarios/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ name, description }),
    }),

  deleteScenario: (id: string) =>
    request<{ deleted: boolean }>(`/scenarios/${id}`, {
      method: 'DELETE',
    }),

  compareScenarios: (scenario_ids: string[]) =>
    request<{
      scenarios: SavedScenario[];
      best_performing_id: string;
      highest_risk_id: string;
      metrics_comparison: {
        name: string;
        id: string;
        city_health: number;
        risk_score: number;
        congestion_prob: number;
        energy_shortage_prob: number;
        water_shortage_prob: number;
        avg_aqi: number;
        resource_efficiency: number;
        improvement_vs_baseline_pct: number;
        uncertainty_margin_pct: number;
      }[];
    }>('/scenarios/compare', {
      method: 'POST',
      body: JSON.stringify({ scenario_ids }),
    }),

  listDatasets: () => request<DatasetInfo[]>('/datasets'),

  getDataset: (id: string) => request<DatasetPreview>(`/datasets/${id}`),

  uploadDataset: (name: string, category: string, description: string, file: File) => {
    const form = new FormData();
    form.append('name', name);
    form.append('category', category);
    form.append('description', description);
    form.append('file', file);
    return request<DatasetInfo>('/datasets/upload', {
      method: 'POST',
      body: form,
    });
  },

  deleteDataset: (id: string) =>
    request<{ deleted: boolean }>(`/datasets/${id}`, { method: 'DELETE' }),

  datasetExportUrl: (id: string) => `${API_BASE}/datasets/${id}/export`,

  listReports: () => request<ReportMetadata[]>('/reports'),

  generateReport: (payload: {
    title: string;
    dataset_id?: string;
    research_objective: string;
    problem_statement: string;
    parameters: CityParameters;
    selected_clo_summary?: Record<string, unknown>;
  }) =>
    request<ReportMetadata>('/reports/generate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  reportDownloadUrl: (id: string) => `${API_BASE}/reports/${id}/download`,

  getPreferences: () =>
    request<{
      theme: 'dark' | 'light';
      city_time: 'night' | 'day';
      low_graphics: boolean;
      reduced_motion: boolean;
      health_weights: HealthWeights;
    }>('/preferences'),

  updatePreferences: (prefs: {
    theme: 'dark' | 'light';
    city_time: 'night' | 'day';
    low_graphics: boolean;
    reduced_motion: boolean;
    health_weights: HealthWeights;
  }) =>
    request('/preferences', {
      method: 'PUT',
      body: JSON.stringify(prefs),
    }),
};
