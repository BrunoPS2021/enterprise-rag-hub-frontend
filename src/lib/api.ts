export const DEFAULT_API_URL = import.meta.env['VITE_API_BASE_URL'] || 'http://localhost:8000';

export function normalizeUrl(value: string) {
  const url = new URL(value.trim());
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('Informe uma URL HTTP ou HTTPS válida, sem credenciais, parâmetros ou fragmentos.');
  return url.toString().replace(/\/+$/, '');
}

export function askPayload(question: string, k = 4, distance = 1.2) {
  if (!question.trim()) throw new Error('Digite uma pergunta para continuar.');
  if (!Number.isInteger(k) || k < 1 || k > 10) throw new Error('O número de fontes deve estar entre 1 e 10.');
  if (!Number.isFinite(distance) || distance < 0.1 || distance > 5) throw new Error('A distância máxima deve estar entre 0,1 e 5,0.');
  return { question: question.trim(), k, max_distance: distance };
}

export function parseChartData(labels: string, values: string, optional = false) {
  if (optional && !labels.trim() && !values.trim()) return {};
  const parsedLabels = labels.split(',').map(s => s.trim());
  const parts = values.split(',').map(s => s.trim());
  const parsedValues = parts.map(Number);
  if (parsedLabels.some(s => !s) || parts.some(s => !s) || parsedValues.some(v => !Number.isFinite(v))) throw new Error('Preencha rótulos e valores numéricos separados por vírgulas. Use ponto para decimais.');
  if (parsedLabels.length !== parsedValues.length) throw new Error('A quantidade de rótulos deve ser igual à de valores.');
  return { labels: parsedLabels, values: parsedValues };
}

const httpErrors: Record<number, string> = {
  422: 'Confira os campos enviados. A API não conseguiu validar os dados.',
  502: 'O serviço de IA não respondeu corretamente. Tente novamente.',
  503: 'O serviço está temporariamente indisponível. Tente novamente em instantes.',
  504: 'O serviço demorou demais para responder. Tente novamente.',
  500: 'Ocorreu um erro no servidor. Tente novamente ou verifique a API.',
};
function detailText(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(detailText).filter(Boolean).join('; ');
  if (value && typeof value === 'object' && 'msg' in value) return detailText(value.msg);
  return value ? JSON.stringify(value) : '';
}
export async function requestApi(base: string, path: string, body?: unknown) {
  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      ...(body === undefined ? {} : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(120_000),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) throw new Error('A requisição excedeu o tempo de espera. Tente novamente.');
    throw new Error(`Não foi possível conectar à API em ${base}. Verifique a URL, se o servidor está ativo e as permissões de CORS. Para uma página HTTPS, use uma API HTTPS acessível.`);
  }
  if (!response.ok) {
    let detail = '';
    try { const data: unknown = await response.json(); if (data && typeof data === 'object' && 'detail' in data) detail = detailText(data.detail); } catch { /* The server may return a non-JSON error. */ }
    throw new Error(`${httpErrors[response.status] || `A API retornou um erro (HTTP ${response.status}).`}${detail ? ` Detalhes: ${detail}` : ''}`);
  }
  return response;
}
export function errorMessage(error: unknown) { return error instanceof Error ? error.message : 'Não foi possível concluir a operação.'; }
export async function readPng(response: Response) {
  const blob = await response.blob();
  const signature = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
  if (signature.join(',') !== '137,80,78,71,13,10,26,10') throw new Error('A API não retornou uma imagem PNG válida. Verifique o endpoint.');
  return new Blob([blob], { type: 'image/png' });
}
export async function downloadPng(blob: Blob, filename: string) {
  const name = `${filename.replace(/\.png$/i, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'imagem'}.png`;
  const file = new File([blob], name, { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; }
    catch (error) { if (error instanceof Error && error.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = name; document.body.appendChild(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
