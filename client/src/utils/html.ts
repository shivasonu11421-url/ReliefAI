/**
 * Escapes untrusted dynamic strings before embedding them in Leaflet HTML popup templates.
 */
export function escapeHtml(value: string | number | null | undefined): string {
  const str = String(value ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Resolves the WebSocket URL for either same-origin Vite proxy or cross-origin Render backend.
 */
export function resolveWsUrl(apiBase: string | undefined, locationProtocol: string, locationHost: string): string {
  if (apiBase && /^https?:\/\//i.test(apiBase)) {
    const parsed = new URL(apiBase);
    const wsProto = parsed.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${wsProto}//${parsed.host}/ws`;
  }
  const protocol = locationProtocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${locationHost}/ws`;
}

/**
 * Returns consistent Tailwind badge classes for SOS and hazard severity levels.
 */
export function getSeverityBadgeClass(severity: string): string {
  if (severity === 'critical') return 'bg-rose-500/20 text-rose-300 border border-rose-500/40';
  if (severity === 'high') return 'bg-orange-500/20 text-orange-300 border border-orange-500/30';
  return 'bg-yellow-500/20 text-yellow-300 border border-yellow-500/30';
}
