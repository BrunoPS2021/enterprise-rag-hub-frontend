/**
 * Define os ambientes suportados para apontar o frontend:
 * - "local": backend rodando na máquina (ex.: http://localhost:8000)
 * - "production": backend publicado (ex.: serviço hospedado no Render)
 */
export type EnvironmentTarget = "local" | "production";

/**
 * Representa a configuração ativa da conexão com o backend.
 */
export interface ApiConfigState {
  baseUrl: string;
  target: EnvironmentTarget;
}

/**
 * Resposta esperada do endpoint GET /health.
 * Indica se o serviço está operacional e qual modelo/diretórios estão ativos.
 */
export interface HealthResponse {
  status: string;
  model?: string;
  data_dir?: string;
  chroma_persist_dir?: string;
}

/**
 * Resposta esperada do endpoint GET /metrics.
 * Usada no Dashboard administrativo para exibir o volume indexado e provedores.
 */
export interface MetricsResponse {
  status: string;
  chunks_indexed?: number;
  vector_db?: string;
  llm_provider?: string;
}

/**
 * Registro retornado por GET /admin/activity para sincronizar consultas /ask
 * entre múltiplos clientes, abas ou máquinas no Dashboard administrativo.
 */
export interface AdminActivityLog {
  id: string;
  timestamp: string;
  question: string;
  k: number;
  maxDistance: number;
  sourcesCount: number;
  requestId: string;
  responseTimeMs: string;
}

/**
 * Payload enviado para o endpoint POST /ask.
 * - question: pergunta feita pelo usuário na tela pública
 * - k: quantidade de trechos relevantes recuperados (opcional; usa padrão se omitido)
 * - max_distance: limite de distância semântica (opcional; usa padrão se omitido)
 */
export interface AskRequest {
  question: string;
  k?: number;
  max_distance?: number;
}

/**
 * Resposta normalizada do endpoint POST /ask para exibição no chat
 * e registro de metadados na sessão.
 */
export interface AskResponse {
  answer: string;
  sources: string[];
  requestId?: string;
  responseTimeMs?: string;
}

/**
 * Payload enviado para o endpoint POST /ingest.
 * Quando `reset` é true, limpa/reinicia a base vetorial antes de reindexar.
 */
export interface IngestRequest {
  reset: boolean;
}

/**
 * Configurações visuais aceitas pelos endpoints de geração de gráfico.
 */
export interface ChartStyleConfig {
  chart_type: "bar" | "barh" | "line" | "pie";
  title: string;
  xlabel?: string;
  ylabel?: string;
  primary_color: string;
  bg_color: string;
  panel_color: string;
  text_color: string;
  grid_color: string;
  font_family?: string;
  font_size?: number;
  width?: number;
  height?: number;
  dpi?: number;
  show_grid: boolean;
}

/**
 * Payload unificado para POST /visual/chart (dados explícitos)
 * e POST /visual/chart/from-prompt (geração guiada por texto).
 */
export interface ChartRequest {
  labels?: string[];
  values?: number[];
  prompt?: string;
  output_name: string;
  style: ChartStyleConfig;
}

/**
 * Payload enviado para POST /visual/logo para gerar imagem de marca.
 */
export interface LogoRequest {
  brand_name: string;
  concept: string;
  subtitle: string;
  primary_color: string;
  secondary_color: string;
  bg_color: string;
  transparent_bg: boolean;
  output_name: string;
}

/**
 * Registro de cada consulta feita na sessão atual.
 * Alimenta o Dashboard administrativo com métricas de uso e rastreio.
 */
export interface SessionCallLog {
  id: string;
  timestamp: string;
  question: string;
  k: number;
  maxDistance: number;
  sourcesCount: number;
  requestId: string;
  responseTimeMs: string;
  environment?: EnvironmentTarget;
}

/**
 * Configuração global de recuperação vetorial gerenciada pelo Admin
 * e persistida no navegador para todas as consultas.
 */
export interface RetrievalConfig {
  k: number;
  max_distance: number;
}