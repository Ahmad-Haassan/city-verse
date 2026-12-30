export function formatNumber(val: number | undefined | null, decimals = 2): string {
  if (val === undefined || val === null || Number.isNaN(val)) return '—';
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatInt(val: number | undefined | null): string {
  if (val === undefined || val === null || Number.isNaN(val)) return '—';
  return Math.round(val).toLocaleString('en-US');
}

export function formatPct(val: number | undefined | null, isFraction = true, decimals = 1): string {
  if (val === undefined || val === null || Number.isNaN(val)) return '—';
  const pct = isFraction ? val * 100 : val;
  return `${pct.toFixed(decimals)}%`;
}

export function riskBadgeColor(level: string): string {
  switch (level.toLowerCase()) {
    case 'low':
    case 'optimal':
    case 'good':
      return 'text-[#00E5A0] bg-[#00E5A0]/10 border-[#00E5A0]/30';
    case 'moderate':
    case 'elevated':
      return 'text-[#FFB547] bg-[#FFB547]/10 border-[#FFB547]/30';
    case 'high':
    case 'critical':
      return 'text-[#FF4757] bg-[#FF4757]/10 border-[#FF4757]/30';
    default:
      return 'text-[#EA580C] bg-[#EA580C]/10 border-[#EA580C]/30';
  }
}

export function downloadCsvFromObjects(filename: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const csv = [
    headers.join(','),
    ...rows.map((r) =>
      headers
        .map((h) => {
          const cell = r[h] ?? '';
          const str = String(cell).replace(/"/g, '""');
          return /[",\n]/.test(str) ? `"${str}"` : str;
        })
        .join(',')
    ),
  ].join('\n');

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function exportSvgChartAsPng(containerEl: HTMLElement | null, filename: string) {
  if (!containerEl) return;
  const svg = containerEl.querySelector('svg');
  if (!svg) return;
  const serializer = new XMLSerializer();
  const svgStr = serializer.serializeToString(svg);
  const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(svgBlob);
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    const rect = svg.getBoundingClientRect();
    canvas.width = Math.max(800, rect.width * 2);
    canvas.height = Math.max(450, rect.height * 2);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#050B14';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pngUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = pngUrl;
      a.download = filename;
      a.click();
    }
    URL.revokeObjectURL(url);
  };
  img.src = url;
}
