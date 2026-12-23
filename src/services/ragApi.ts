// Importa apenas tipos/interfaces com `import type` por causa da regra verbatimModuleSyntax
import type {
  AskRequest,
  AskResponse,
  ChartRequest,
  EnvironmentTarget,
  HealthResponse,
  IngestRequest,
  LogoRequest,
  MetricsResponse,
} from "../types/api";

// Chaves usadas no localStorage para persistir a escolha do usuário entre sessões
const STORAGE_URL_KEY = "enterprise_rag_hub_api_url";
const STORAGE_TARGET_KEY = "enterprise_rag_hub_env_target";
const STORAGE_PROD_URL_KEY = "enterprise_rag_hub_prod_url";

// URL padrão do backend rodando localmente na máquina
export const LOCAL_API_URL = "http://localhost:8000";

/**
 * Retorna a URL configurada para produção (Render), priorizando:
 * 1) URL de produção salva pelo usuário no localStorage
 * 2) Variável de ambiente VITE_API_BASE_URL (se não for localhost)
 * 3) Placeholder padrão para substituição pela URL real do Render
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
export function getDefaultApiUrl(target: EnvironmentTarget = getEnvironmentTarget()): string {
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

  const envUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim() || "";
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
export function saveApiConnection(url: string, target?: EnvironmentTarget): string {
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
 * Consulta GET /health para verificar disponibilidade da API e modelo ativo.
 */
export async function fetchHealth(baseUrl = getApiBaseUrl()): Promise<HealthResponse> {
  const res = await fetch(`${normalizeUrl(baseUrl)}/health`);
  if (!res.ok) throw new Error(await parseErrorDetail(res));
  return res.json();
}

/**
 * Consulta GET /metrics para obter quantidade de chunks indexados e provedores.
 */
export async function fetchMetrics(baseUrl = getApiBaseUrl()): Promise<MetricsResponse> {
  const res = await fetch(`${normalizeUrl(baseUrl)}/metrics`);
  if (!res.ok) throw new Error(await parseErrorDetail(res));
  return res.json();
}

/**
 * Dispara POST /ingest para indexar ou reindexar documentos da base vetorial.
 */
export async function triggerIngest(
  payload: IngestRequest,
  baseUrl = getApiBaseUrl()
): Promise<unknown> {
  const res = await fetch(`${normalizeUrl(baseUrl)}/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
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
  baseUrl = getApiBaseUrl()
): Promise<Blob> {
  const endpoint = mode === "prompt" ? "/visual/chart/from-prompt" : "/visual/chart";
  const res = await fetch(`${normalizeUrl(baseUrl)}${endpoint}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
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
  baseUrl = getApiBaseUrl()
): Promise<Blob> {
  const res = await fetch(`${normalizeUrl(baseUrl)}/visual/logo`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseErrorDetail(res));
  return res.blob();
}