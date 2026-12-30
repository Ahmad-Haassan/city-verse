import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Database,
  Download,
  FileSpreadsheet,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { api } from '../../services/api';
import type { DatasetInfo, DatasetPreview } from '../../types/cityverse';
import { formatInt, formatNumber } from '../../utils/format';

export function DatasetManagerPage() {
  const [datasets, setDatasets] = useState<DatasetInfo[]>([]);
  const [loadingList, setLoadingList] = useState<boolean>(false);
  const [selectedId, setSelectedId] = useState<string>('');
  const [preview, setPreview] = useState<DatasetPreview | null>(null);
  const [loadingPreview, setLoadingPreview] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  // Upload form state
  const [name, setName] = useState<string>('');
  const [category, setCategory] = useState<string>('custom');
  const [description, setDescription] = useState<string>('');
  const [file, setFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState<boolean>(false);
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadDatasets = useCallback(async (preferId?: string) => {
    setLoadingList(true);
    setError(null);
    try {
      const list = await api.listDatasets();
      setDatasets(list);
      const nextId = preferId ?? selectedId;
      if (nextId && list.some((d) => d.id === nextId)) {
        setSelectedId(nextId);
      } else if (list.length > 0) {
        setSelectedId(list[0].id);
      } else {
        setSelectedId('');
        setPreview(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load datasets.');
    } finally {
      setLoadingList(false);
    }
  }, [selectedId]);

  useEffect(() => {
    void loadDatasets();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!selectedId) {
      setPreview(null);
      return;
    }
    let active = true;
    const fetchPreview = async () => {
      setLoadingPreview(true);
      try {
        const detail = await api.getDataset(selectedId);
        if (active) setPreview(detail);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load dataset preview.');
      } finally {
        if (active) setLoadingPreview(false);
      }
    };
    void fetchPreview();
    return () => {
      active = false;
    };
  }, [selectedId]);

  const handleFilePick = (picked: File | null) => {
    if (!picked) return;
    setFile(picked);
    if (!name.trim()) {
      setName(picked.name.replace(/\.csv$/i, ''));
    }
  };

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      setError('Please attach a .csv file to upload.');
      return;
    }
    const cleanName = name.trim() || file.name.replace(/\.csv$/i, '');
    setUploading(true);
    setError(null);
    setUploadSuccess(null);
    try {
      const created = await api.uploadDataset(cleanName, category, description.trim(), file);
      setUploadSuccess(`Uploaded "${created.name}" (${formatInt(created.row_count)} rows).`);
      setName('');
      setDescription('');
      setFile(null);
      await loadDatasets(created.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'CSV upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (ds: DatasetInfo) => {
    if (ds.is_synthetic) return;
    setDeletingId(ds.id);
    setError(null);
    try {
      await api.deleteDataset(ds.id);
      await loadDatasets();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete dataset.');
    } finally {
      setDeletingId(null);
    }
  };

  const previewRows = preview?.rows?.slice(0, 50) ?? [];
  const summaryEntries = Object.entries(preview?.summary_stats ?? {});
  const missingEntries = Object.entries(preview?.missing_values ?? {});

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="cv-glass rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-[#EA580C]">
            <Database className="w-4 h-4" />
            CityVerse Dataset Manager
          </div>
          <h2 className="text-xl font-bold text-slate-100 mt-1">
            Urban Datasets, CSV Ingestion &amp; Column Profiling
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Inspect seeded synthetic datasets or upload custom CSV tables for immediate CLO-1 / CLO-3 laboratory analysis.
          </p>
        </div>
        <div className="text-xs font-mono px-3 py-1.5 rounded-xl bg-[#0B1424] border border-slate-800 text-slate-300">
          Total Datasets: <span className="text-[#EA580C] font-bold">{datasets.length}</span>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-[#FF4757]/40 bg-[#FF4757]/10 px-4 py-3 text-xs text-[#FF4757]">
          {error}
        </div>
      )}
      {uploadSuccess && (
        <div className="rounded-xl border border-[#00E5A0]/40 bg-[#00E5A0]/10 px-4 py-3 text-xs text-[#00E5A0]">
          {uploadSuccess}
        </div>
      )}

      {/* Upload Form & Dataset Catalog */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Upload CSV Form */}
        <form onSubmit={(e) => void handleUpload(e)} className="lg:col-span-4 cv-glass rounded-2xl p-4 space-y-3">
          <h3 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
            <Upload className="w-4 h-4 text-[#EA580C]" />
            Upload Custom CSV Dataset
          </h3>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragActive(false);
              handleFilePick(e.dataTransfer.files?.[0] ?? null);
            }}
            className={`rounded-xl border-2 border-dashed p-4 text-center transition-colors ${
              dragActive
                ? 'border-[#EA580C] bg-[#EA580C]/10'
                : 'border-slate-700 bg-[#050B14]/70 hover:border-slate-600'
            }`}
          >
            <FileSpreadsheet className="w-7 h-7 text-[#EA580C] mx-auto mb-1.5" />
            <p className="text-xs text-slate-200 font-medium">
              {file ? file.name : 'Drag & drop a .csv file here'}
            </p>
            <p className="text-[11px] text-slate-400 mt-0.5">or</p>
            <label className="inline-block mt-1.5 px-3 py-1 rounded-lg bg-[#EA580C]/15 text-[#EA580C] text-xs font-medium cursor-pointer hover:bg-[#EA580C]/25">
              Browse CSV
              <input
                type="file"
                accept=".csv"
                className="hidden"
                onChange={(e) => handleFilePick(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Dataset Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Metro Sensor Readings 2026"
              className="w-full text-xs bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-[#EA580C]"
            />
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full text-xs bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-[#EA580C]"
            >
              <option value="traffic">Traffic &amp; Mobility</option>
              <option value="energy">Energy Grid</option>
              <option value="environment">Environment &amp; AQI</option>
              <option value="water">Water Resources</option>
              <option value="demographics">Demographics</option>
              <option value="custom">Custom Urban Data</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] text-slate-400 mb-1">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief notes on units, sensors, or sampling methodology…"
              className="w-full text-xs bg-[#050B14]/85 border border-slate-700/70 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-[#EA580C]"
            />
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-[#EA580C] to-[#DC2626] text-slate-950 font-semibold text-xs hover:opacity-95 disabled:opacity-50"
          >
            {uploading ? 'Uploading & Profiling…' : 'Upload Dataset'}
          </button>
        </form>

        {/* Dataset Catalog List */}
        <div className="lg:col-span-8 cv-glass rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-100">Available Datasets</h3>
            {loadingList && <span className="text-[11px] text-slate-400 font-mono">Refreshing…</span>}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
            {datasets.map((ds) => {
              const isSelected = ds.id === selectedId;
              return (
                <div
                  key={ds.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedId(ds.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedId(ds.id);
                    }
                  }}
                  className={`rounded-xl p-3.5 border text-left transition-all cursor-pointer space-y-2 ${
                    isSelected
                      ? 'bg-[#EA580C]/10 border-[#EA580C]/60 shadow-[0_0_20px_rgba(234,88,12,0.12)]'
                      : 'bg-[#0B1424]/75 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-100 truncate">{ds.name}</div>
                      <div className="text-[10px] uppercase tracking-wider font-mono text-slate-400 mt-0.5">
                        {ds.category}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        ds.is_synthetic
                          ? 'text-[#EF4444] bg-[#DC2626]/15 border-[#DC2626]/40'
                          : 'text-[#00E5A0] bg-[#00E5A0]/15 border-[#00E5A0]/40'
                      }`}
                    >
                      {ds.is_synthetic ? (
                        <>
                          <Sparkles className="w-2.5 h-2.5" />
                          Synthetic (Seeded{ds.seed !== undefined && ds.seed !== null ? `: ${ds.seed}` : ''})
                        </>
                      ) : (
                        'User Uploaded'
                      )}
                    </span>
                  </div>

                  {ds.description && (
                    <p className="text-[11px] text-slate-400 line-clamp-2">{ds.description}</p>
                  )}

                  <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 pt-1 border-t border-slate-800/80">
                    <span>
                      {formatInt(ds.row_count)} rows • {ds.columns.length} cols
                    </span>
                    <div className="flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                      <a
                        href={api.datasetExportUrl(ds.id)}
                        download
                        title="Export CSV"
                        className="p-1 rounded-lg text-slate-400 hover:text-[#EA580C] hover:bg-white/5"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </a>
                      {!ds.is_synthetic && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(ds)}
                          disabled={deletingId === ds.id}
                          title="Delete User Dataset"
                          className="p-1 rounded-lg text-slate-400 hover:text-[#FF4757] hover:bg-[#FF4757]/10 disabled:opacity-40"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Dataset Inspector */}
      {loadingPreview && (
        <div className="cv-glass rounded-2xl p-6 text-xs font-mono text-slate-400">
          Loading dataset schema, summary statistics, and preview rows…
        </div>
      )}

      {preview && !loadingPreview && (
        <div className="cv-glass rounded-2xl p-4 sm:p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b border-slate-800/80">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-slate-100">{preview.name}</h3>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                    preview.is_synthetic
                      ? 'text-[#EF4444] bg-[#DC2626]/15 border-[#DC2626]/40'
                      : 'text-[#00E5A0] bg-[#00E5A0]/15 border-[#00E5A0]/40'
                  }`}
                >
                  {preview.is_synthetic ? 'Synthetic (Seeded)' : 'User Uploaded'}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {formatInt(preview.row_count)} rows • {preview.columns.length} columns:{' '}
                <span className="font-mono text-slate-300">{preview.columns.join(', ')}</span>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <a
                href={api.datasetExportUrl(preview.id)}
                download
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#EA580C]/15 border border-[#EA580C]/40 text-[#EA580C] text-xs font-semibold hover:bg-[#EA580C]/25"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </a>
              {!preview.is_synthetic && (
                <button
                  type="button"
                  onClick={() => void handleDelete(preview)}
                  disabled={deletingId === preview.id}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FF4757]/15 border border-[#FF4757]/40 text-[#FF4757] text-xs font-semibold hover:bg-[#FF4757]/25 disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete Dataset
                </button>
              )}
            </div>
          </div>

          {/* Missing Value Report */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-[#FFB547]" />
              Missing Value Report per Column
            </h4>
            <div className="flex flex-wrap gap-2">
              {missingEntries.map(([col, missingCount]) => (
                <div
                  key={col}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-mono ${
                    missingCount > 0
                      ? 'bg-[#FFB547]/10 border-[#FFB547]/40 text-[#FFB547]'
                      : 'bg-[#0B1424]/80 border-slate-800 text-slate-300'
                  }`}
                >
                  {col}: <span className="font-semibold">{missingCount}</span> missing
                </div>
              ))}
            </div>
          </div>

          {/* Per-Column Summary Statistics */}
          {summaryEntries.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-semibold text-slate-200">
                Per-Column Numeric Summary Statistics
              </h4>
              <div className="overflow-x-auto rounded-xl border border-slate-800/80">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#050B14]/90 text-slate-400 font-mono text-[11px]">
                    <tr>
                      <th className="px-3 py-2">Column</th>
                      <th className="px-3 py-2 text-right">Mean</th>
                      <th className="px-3 py-2 text-right">Std Dev</th>
                      <th className="px-3 py-2 text-right">Min</th>
                      <th className="px-3 py-2 text-right">Median</th>
                      <th className="px-3 py-2 text-right">Max</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 font-mono">
                    {summaryEntries.map(([col, st]) => (
                      <tr key={col} className="hover:bg-white/[0.02]">
                        <td className="px-3 py-2 font-sans font-medium text-[#EA580C]">{col}</td>
                        <td className="px-3 py-2 text-right text-slate-200">{formatNumber(st.mean, 3)}</td>
                        <td className="px-3 py-2 text-right text-slate-300">{formatNumber(st.std, 3)}</td>
                        <td className="px-3 py-2 text-right text-slate-400">{formatNumber(st.min, 3)}</td>
                        <td className="px-3 py-2 text-right text-[#00E5A0]">{formatNumber(st.median, 3)}</td>
                        <td className="px-3 py-2 text-right text-slate-400">{formatNumber(st.max, 3)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Scrollable Preview Table (First 50 Rows) */}
          <div className="space-y-2">
            <h4 className="text-xs font-semibold text-slate-200">
              Data Preview (First {previewRows.length} of {formatInt(preview.row_count)} rows)
            </h4>
            <div className="max-h-80 overflow-auto rounded-xl border border-slate-800/80">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[#050B14] text-slate-400 font-mono text-[11px] z-10">
                  <tr>
                    <th className="px-3 py-2 border-b border-slate-800">#</th>
                    {preview.columns.map((col) => (
                      <th key={col} className="px-3 py-2 border-b border-slate-800 whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-mono text-[11px]">
                  {previewRows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-white/[0.02]">
                      <td className="px-3 py-1.5 text-slate-500">{rIdx + 1}</td>
                      {preview.columns.map((col) => {
                        const cell = row[col];
                        return (
                          <td key={col} className="px-3 py-1.5 text-slate-200 whitespace-nowrap">
                            {cell === null || cell === undefined || cell === '' ? (
                              <span className="text-[#FFB547] italic">null</span>
                            ) : (
                              String(cell)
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
        </div>
      )}
    </div>
  );
}
