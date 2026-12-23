// Importa apenas tipos/interfaces com `import type` por causa da regra verbatimModuleSyntax
import type {
  AdminActivityLog,
  AskRequest,
  AskResponse,
  ChartRequest,
  EnvironmentTarget,
  HealthResponse,
  IngestRequest,
  LogoRequest,
  MetricsResponse,
  RetrievalConfig,
} from "../types/api";

// Chaves usadas no localStorage para persistir URL e ambiente entre sessões
const STORAGE_URL_KEY = "enterprise_rag_hub_api_url";
const STORAGE_TARGET_KEY = "enterprise_rag_hub_env_target";
const STORAGE_PROD_URL_KEY = "enterprise_rag_hub_prod_url";

// Chave usada no sessionStorage para manter a chave administrativa apenas na aba/sessão atual
const SESSION_ADMIN_KEY = "enterprise_rag_hub_admin_api_key";

// URL padrão do backend rodando localmente na máquina
export const LOCAL_API_URL = "http://localhost:8000";

// Resposta bruta esperada de GET /admin/activity no backend (suporta camelCase e snake_case)
interface RawActivityItem {
  id?: string;
  timestamp?: string;
  question?: string;
  k?: number;
  maxDistance?: number;
  max_distance?: number;
  sourcesCount?: number;
  sources_count?: number;
  requestId?: string;
  request_id?: string;
  responseTimeMs?: string | number;
  response_time_ms?: string | number;
}

interface AdminActivityResponse {
  items?: RawActivityItem[];
  total?: number;
}

/**
 * Lê a chave administrativa salva na sessão atual (sessionStorage).
 */
export function getAdminApiKey(): string {
  return sessionStorage.getItem(SESSION_ADMIN_KEY)?.trim() || "";
}

/**
 * Salva ou remove a chave administrativa no sessionStorage.
 */
export function setAdminApiKey(key: string): void {
  const cleaned = key.trim();
  if (cleaned) {
    sessionStorage.setItem(SESSION_ADMIN_KEY, cleaned);
  } else {
    sessionStorage.removeItem(SESSION_ADMIN_KEY);
  }
}

/**
 * Remove a chave administrativa da sessão atual.
 */
export function clearAdminApiKey(): void {
  sessionStorage.removeItem(SESSION_ADMIN_KEY);
}

/**
 * Indica se há uma chave administrativa configurada na sessão atual.
 */
export function hasAdminApiKey(): boolean {
  return Boolean(getAdminApiKey());
}

/**
 * Monta headers padrão incluindo X-Admin-Key quando disponível ou exigido.
 */
function buildAdminHeaders(
  adminKey?: string,
  includeJsonContentType = false
): Record<string, string> {
  const headers: Record<string, string> = {};
  if (includeJsonContentType) {
    headers["Content-Type"] = "application/json";
  }

  const resolvedKey = (adminKey ?? getAdminApiKey()).trim();
  if (resolvedKey) {
    headers["X-Admin-Key"] = resolvedKey;
  }

  return headers;
}

/**
 * Retorna a URL configurada para produção (Render), priorizando:
 * 1) URL de produção salva pelo usuário no localStorage
 * 2) Variável de ambiente VITE_API_BASE_URL (se não for localhost)
 * 3) URL padrão do serviço no Render
 */
export function getProductionApiUrl(): string {
  const savedProd = localStorage.getItem(STORAGE_PROD_URL_KEY)?.trim();
  if (savedProd) return normalizeUrl(savedProd);

  const envUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  if (envUrl && !envUrl.includes("localhost") && !envUrl.includes("127.0.0.1")) {
    return normalizeUrl(envUrl);
  }

  return "https://enterprise-rag-hub.onrender.com";
}

/**
 * Retorna a URL padrão inicial conforme o alvo escolhido ("local" ou "production").
 * Se VITE_API_BASE_URL estiver definida em ambiente local, respeita como fallback.
 */
export function getDefaultApiUrl(
  target: EnvironmentTarget = getEnvironmentTarget()
): string {
  if (target === "local") {
    const envUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
    if (envUrl && (envUrl.includes("localhost") || envUrl.includes("127.0.0.1"))) {
      return normalizeUrl(envUrl);
    }
    return LOCAL_API_URL;
  }
  return getProductionApiUrl();
}

/**
 * Lê o ambiente ativo ("local" ou "production") salvo no localStorage.
 * Se nada estiver salvo, infere a partir da VITE_API_BASE_URL ou assume "production".
 */
export function getEnvironmentTarget(): EnvironmentTarget {
  const savedTarget = localStorage.getItem(STORAGE_TARGET_KEY);
  if (savedTarget === "local" || savedTarget === "production") {
    return savedTarget;
  }

  const envUrl =
    (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || "";
  if (envUrl.includes("localhost") || envUrl.includes("127.0.0.1")) {
    return "local";
  }
  return "production";
}

/**
 * Retorna a URL base ativa da API sem barra final, para evitar "//" nas rotas.
 */
export function getApiBaseUrl(): string {
  const savedUrl = localStorage.getItem(STORAGE_URL_KEY)?.trim();
  if (savedUrl) return normalizeUrl(savedUrl);

  const envUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  if (envUrl) return normalizeUrl(envUrl);

  return getDefaultApiUrl(getEnvironmentTarget());
}

/**
 * Salva a URL ativa e atualiza o alvo ("local" ou "production") no localStorage.
 * Se o alvo for "production", também guarda como última URL de produção conhecida.
 */
export function saveApiConnection(
  url: string,
  target?: EnvironmentTarget
): string {
  const normalized = normalizeUrl(url) || getDefaultApiUrl("production");
  const resolvedTarget: EnvironmentTarget =
    target ??
    (normalized.includes("localhost") || normalized.includes("127.0.0.1")
      ? "local"
      : "production");

  localStorage.setItem(STORAGE_URL_KEY, normalized);
  localStorage.setItem(STORAGE_TARGET_KEY, resolvedTarget);

  if (resolvedTarget === "production") {
    localStorage.setItem(STORAGE_PROD_URL_KEY, normalized);
  }

  return normalized;
}

/**
 * Remove barras finais duplicadas da URL base.
 */
function normalizeUrl(url: string): string {
  return url.trim().replace(/\/+$/, "");
}

/**
 * Extrai uma mensagem legível de erro a partir de respostas HTTP não-2xx do FastAPI.
 */
async function parseErrorDetail(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
    if (Array.isArray(data?.detail)) {
      return data.detail
        .map((item: { msg?: string }) => item.msg || JSON.stringify(item))
        .join("; ");
    }
    return JSON.stringify(data);
  } catch {
    return `Erro HTTP ${res.status} (${res.statusText})`;
  }
}

/**
 * Normaliza um item de atividade vindo do backend para o formato AdminActivityLog.
 */
function normalizeActivityItem(item: RawActivityItem, index: number): AdminActivityLog {
  const rawLatency = item.responseTimeMs ?? item.response_time_ms ?? "—";
  return {
    id: item.id ?? `act-${index}-${Date.now()}`,
    timestamp: item.timestamp ?? "—",
    question: item.question ?? "",
    k: Number(item.k ?? 4),
    maxDistance: Number(item.maxDistance ?? item.max_distance ?? 1.2),
    sourcesCount: Number(item.sourcesCount ?? item.sources_count ?? 0),
    requestId: item.requestId ?? item.request_id ?? "—",
    responseTimeMs: String(rawLatency),
  };
}

/**
 * Consulta GET /health para verificar disponibilidade da API e modelo ativo.
 */
export async function fetchHealth(
  baseUrl = getApiBaseUrl()
): Promise<HealthResponse> {
  const res = await fetch(`${normalizeUrl(baseUrl)}/health`);
  if (!res.ok) throw new Error(await parseErrorDetail(res));
  return res.json();
}

/**
 * Consulta GET /metrics para obter quantidade de chunks indexados e provedores.
 * Aceita uma chave explícita opcional (útil para validar no login antes de persistir).
 */
export async function fetchMetrics(
  baseUrl = getApiBaseUrl(),
  adminKey?: string
): Promise<MetricsResponse> {
  const res = await fetch(`${normalizeUrl(baseUrl)}/metrics`, {
    headers: buildAdminHeaders(adminKey, false),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res));
  return res.json();
}

/**
 * Consulta GET /admin/activity para obter o histórico sincronizado de consultas /ask.
 * Envia X-Admin-Key e usa parseErrorDetail para padronizar mensagens de erro.
 */
export async function fetchActivityLogs(
  baseUrl = getApiBaseUrl(),
  adminKey?: string,
  limit = 50
): Promise<AdminActivityLog[]> {
  // Garante um limite positivo antes de montar a query string
  const safeLimit = Math.max(1, Math.min(limit, 200));
  const res = await fetch(
    `${normalizeUrl(baseUrl)}/admin/activity?limit=${encodeURIComponent(safeLimit)}`,
    {
      headers: buildAdminHeaders(adminKey, false),
    }
  );
  if (!res.ok) throw new Error(await parseErrorDetail(res));

  const data = (await res.json()) as AdminActivityResponse;
  if (!Array.isArray(data.items)) return [];
  return data.items.map((item, idx) => normalizeActivityItem(item, idx));
}

/**
 * Dispara POST /ingest para indexar ou reindexar documentos da base vetorial.
 */
export async function triggerIngest(
  payload: IngestRequest,
  baseUrl = getApiBaseUrl(),
  adminKey?: string
): Promise<unknown> {
  const res = await fetch(`${normalizeUrl(baseUrl)}/ingest`, {
    method: "POST",
    headers: buildAdminHeaders(adminKey, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res));
  return res.json();
}

/**
 * Envia pergunta para POST /ask e normaliza resposta + fontes + cabeçalhos de rastreio.
 */
export async function askQuestion(
  payload: AskRequest,
  baseUrl = getApiBaseUrl()
): Promise<AskResponse> {
  const res = await fetch(`${normalizeUrl(baseUrl)}/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res));

  const data = await res.json();
  return {
    answer: data.answer ?? "",
    sources: Array.isArray(data.sources) ? data.sources : [],
    requestId: res.headers.get("X-Request-ID") || data.request_id || "—",
    responseTimeMs: res.headers.get("X-Response-Time-Ms") || "—",
  };
}

/**
 * Gera imagem de gráfico via POST /visual/chart (dados explícitos) ou
 * POST /visual/chart/from-prompt (geração a partir de descrição textual).
 */
export async function generateChartImage(
  payload: ChartRequest,
  mode: "manual" | "prompt",
  baseUrl = getApiBaseUrl(),
  adminKey?: string
): Promise<Blob> {
  const endpoint =
    mode === "prompt" ? "/visual/chart/from-prompt" : "/visual/chart";
  const res = await fetch(`${normalizeUrl(baseUrl)}${endpoint}`, {
    method: "POST",
    headers: buildAdminHeaders(adminKey, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res));
  return res.blob();
}

/**
 * Gera imagem de logo via POST /visual/logo e retorna um Blob (ex.: PNG) para prévia/download.
 */
export async function generateLogoImage(
  payload: LogoRequest,
  baseUrl = getApiBaseUrl(),
  adminKey?: string
): Promise<Blob> {
  const res = await fetch(`${normalizeUrl(baseUrl)}/visual/logo`, {
    method: "POST",
    headers: buildAdminHeaders(adminKey, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res));
  return res.blob();
}

// Chaves no localStorage para persistir k e max_distance na tela/navegador
const STORAGE_RETRIEVAL_K_KEY = "enterprise_rag_hub_retrieval_k";
const STORAGE_RETRIEVAL_MAX_DIST_KEY = "enterprise_rag_hub_retrieval_max_distance";

/**
 * Lê k e max_distance salvos localmente ou retorna os padrões iniciais.
 */
export function getSavedRetrievalConfig(): RetrievalConfig {
  const rawK = Number(localStorage.getItem(STORAGE_RETRIEVAL_K_KEY));
  const rawDist = Number(localStorage.getItem(STORAGE_RETRIEVAL_MAX_DIST_KEY));

  return {
    k: Number.isInteger(rawK) && rawK >= 1 && rawK <= 10 ? rawK : 4,
    max_distance:
      Number.isFinite(rawDist) && rawDist > 0 && rawDist <= 5 ? rawDist : 1.2,
  };
}

/**
 * Salva k e max_distance no localStorage para manter entre recarregamentos.
 */
export function saveLocalRetrievalConfig(config: RetrievalConfig): void {
  localStorage.setItem(STORAGE_RETRIEVAL_K_KEY, String(config.k));
  localStorage.setItem(
    STORAGE_RETRIEVAL_MAX_DIST_KEY,
    String(config.max_distance)
  );
}

/**
 * Busca a configuração global ativa de k e max_distance no backend.
 */
export async function fetchRetrievalConfig(
  baseUrl = getApiBaseUrl(),
  adminKey?: string
): Promise<RetrievalConfig> {
  const res = await fetch(`${normalizeUrl(baseUrl)}/admin/retrieval-config`, {
    headers: buildAdminHeaders(adminKey, false),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res));
  const data = (await res.json()) as RetrievalConfig;
  // Sincroniza o cache local com o que está ativo no servidor
  saveLocalRetrievalConfig(data);
  return data;
}

/**
 * Atualiza k e max_distance no backend (para todas as consultas) e salva localmente.
 */
export async function updateRetrievalConfig(
  payload: RetrievalConfig,
  baseUrl = getApiBaseUrl(),
  adminKey?: string
): Promise<RetrievalConfig> {
  const res = await fetch(`${normalizeUrl(baseUrl)}/admin/retrieval-config`, {
    method: "PUT",
    headers: buildAdminHeaders(adminKey, true),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res));
  const updated = (await res.json()) as RetrievalConfig;
  saveLocalRetrievalConfig(updated);
  return updated;
}