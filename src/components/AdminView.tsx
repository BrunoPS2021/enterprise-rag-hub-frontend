// Importa FormEvent como tipo por causa da regra verbatimModuleSyntax do TypeScript
import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  fetchHealth,
  fetchMetrics,
  generateChartImage,
  generateLogoImage,
  getDefaultApiUrl,
  getEnvironmentTarget,
  getProductionApiUrl,
  LOCAL_API_URL,
  triggerIngest,
} from "../services/ragApi";

// Importa apenas tipos/interfaces com `import type` para manter o bundle limpo
import type {
  ChartStyleConfig,
  EnvironmentTarget,
  HealthResponse,
  MetricsResponse,
  SessionCallLog,
} from "../types/api";

interface AdminViewProps {
  apiUrl: string;
  onSaveApiConnection: (nextUrl: string, target?: EnvironmentTarget) => void;
  sessionLogs: SessionCallLog[];
}

// Sub-abas internas da área administrativa
type AdminTab = "dashboard" | "ingest" | "visual";

// Estilo padrão escuro para os gráficos gerados no estúdio visual
const DEFAULT_CHART_STYLE: ChartStyleConfig = {
  chart_type: "bar",
  title: "Indicadores da Base RAG",
  xlabel: "Categoria",
  ylabel: "Valor",
  primary_color: "#8b5cf6",
  bg_color: "#111218",
  panel_color: "#181a24",
  text_color: "#f3f4f6",
  grid_color: "#2b2f40",
  show_grid: true,
};

/**
 * Área administrativa do Enterprise RAG Hub.
 * Centraliza o Dashboard de saúde/métricas/conexão, o controle de ingestão (/ingest)
 * e os estúdios visuais (/visual/*), mantendo a tela pública de chat livre de ruído.
 */
export function AdminView({
  apiUrl,
  onSaveApiConnection,
  sessionLogs,
}: AdminViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>("dashboard");
  const [targetEnv, setTargetEnv] = useState<EnvironmentTarget>(() =>
    getEnvironmentTarget()
  );
  const [urlDraft, setUrlDraft] = useState(apiUrl);

  // Estado dos diagnósticos vindos de GET /health e GET /metrics
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);

  // Estado da ingestão / reindexação (POST /ingest)
  const [resetDb, setResetDb] = useState(false);
  const [ingesting, setIngesting] = useState(false);
  const [ingestFeedback, setIngestFeedback] = useState<string | null>(null);

  // Estado do estúdio de gráficos (POST /visual/chart e /visual/chart/from-prompt)
  const [chartMode, setChartMode] = useState<"manual" | "prompt">("manual");
  const [labelsText, setLabelsText] = useState("Documentos, Chunks, Consultas");
  const [valuesText, setValuesText] = useState("3, 11, 24");
  const [chartPrompt, setChartPrompt] = useState(
    "Gráfico de barras comparando volume de chunks por documento"
  );
  const [chartOutputName, setChartOutputName] = useState("dashboard-rag");
  const [chartStyle, setChartStyle] = useState<ChartStyleConfig>(
    DEFAULT_CHART_STYLE
  );
  const [chartUrl, setChartUrl] = useState<string | null>(null);
  const [generatingChart, setGeneratingChart] = useState(false);

  // Estado do gerador de logo (POST /visual/logo)
  const [brandName, setBrandName] = useState("Enterprise RAG Hub");
  const [concept, setConcept] = useState(
    "Rede neural conectada a documentos corporativos"
  );
  const [subtitle, setSubtitle] = useState("Base de Conhecimento");
  const [primaryColor, setPrimaryColor] = useState("#8b5cf6");
  const [secondaryColor, setSecondaryColor] = useState("#22d3ee");
  const [logoBgColor, setLogoBgColor] = useState("#111218");
  const [transparentBg, setTransparentBg] = useState(false);
  const [logoOutputName, setLogoOutputName] = useState("enterprise-rag-logo");
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [generatingLogo, setGeneratingLogo] = useState(false);

  const [visualError, setVisualError] = useState<string | null>(null);

  // Mantém o campo de URL sincronizado quando a URL ativa muda externamente
  useEffect(() => {
    setUrlDraft(apiUrl);
    setTargetEnv(getEnvironmentTarget());
  }, [apiUrl]);

  /**
   * Consulta simultaneamente /health e /metrics para atualizar o Dashboard.
   */
  const refreshDiagnostics = useCallback(async (targetUrl = apiUrl) => {
    setLoadingStatus(true);
    setStatusError(null);
    try {
      const [h, m] = await Promise.all([
        fetchHealth(targetUrl),
        fetchMetrics(targetUrl),
      ]);
      setHealth(h);
      setMetrics(m);
    } catch (err) {
      setHealth(null);
      setMetrics(null);
      setStatusError(
        err instanceof Error
          ? err.message
          : "Falha ao consultar /health ou /metrics."
      );
    } finally {
      setLoadingStatus(false);
    }
  }, [apiUrl]);

  useEffect(() => {
    refreshDiagnostics(apiUrl);
  }, [apiUrl, refreshDiagnostics]);

  // Libera Object URLs de imagens quando o componente desmonta ou gera nova prévia
  useEffect(() => {
    return () => {
      if (chartUrl) URL.revokeObjectURL(chartUrl);
      if (logoUrl) URL.revokeObjectURL(logoUrl);
    };
  }, [chartUrl, logoUrl]);

  /**
   * Alterna rapidamente entre Local (http://localhost:8000) e Produção (Render),
   * salvando no localStorage e disparando o diagnóstico da nova URL.
   */
  function handleQuickSwitch(nextTarget: EnvironmentTarget) {
    setTargetEnv(nextTarget);
    const nextUrl =
      nextTarget === "local" ? LOCAL_API_URL : getProductionApiUrl();
    setUrlDraft(nextUrl);
    onSaveApiConnection(nextUrl, nextTarget);
  }

  /**
   * Salva uma URL personalizada digitada no formulário de conexão.
   */
  function handleSaveUrl(e: FormEvent) {
    e.preventDefault();
    onSaveApiConnection(urlDraft, targetEnv);
  }

  /**
   * Dispara POST /ingest e atualiza os indicadores após concluir.
   */
  async function handleIngest(e: FormEvent) {
    e.preventDefault();
    setIngesting(true);
    setIngestFeedback(null);
    try {
      const response = await triggerIngest({ reset: resetDb }, apiUrl);
      setIngestFeedback(
        typeof response === "string"
          ? response
          : JSON.stringify(response, null, 2)
      );
      await refreshDiagnostics(apiUrl);
    } catch (err) {
      setIngestFeedback(
        err instanceof Error ? err.message : "Erro ao executar /ingest."
      );
    } finally {
      setIngesting(false);
    }
  }

  /**
   * Gera imagem de gráfico em modo manual (labels/values) ou via prompt de texto.
   */
  async function handleGenerateChart(e: FormEvent) {
    e.preventDefault();
    setGeneratingChart(true);
    setVisualError(null);
    try {
      const labels = labelsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const values = valuesText
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => !Number.isNaN(n));

      const blob = await generateChartImage(
        {
          ...(chartMode === "prompt"
            ? { prompt: chartPrompt.trim() }
            : { labels, values }),
          output_name: chartOutputName.trim() || "chart",
          style: chartStyle,
        },
        chartMode,
        apiUrl
      );

      if (chartUrl) URL.revokeObjectURL(chartUrl);
      setChartUrl(URL.createObjectURL(blob));
    } catch (err) {
      setVisualError(
        err instanceof Error ? err.message : "Erro ao gerar gráfico."
      );
    } finally {
      setGeneratingChart(false);
    }
  }

  /**
   * Gera imagem de logo via POST /visual/logo e exibe prévia para download.
   */
  async function handleGenerateLogo(e: FormEvent) {
    e.preventDefault();
    setGeneratingLogo(true);
    setVisualError(null);
    try {
      const blob = await generateLogoImage(
        {
          brand_name: brandName.trim() || "Enterprise RAG Hub",
          concept: concept.trim() || "Knowledge hub",
          subtitle: subtitle.trim(),
          primary_color: primaryColor,
          secondary_color: secondaryColor,
          bg_color: logoBgColor,
          transparent_bg: transparentBg,
          output_name: logoOutputName.trim() || "logo",
        },
        apiUrl
      );

      if (logoUrl) URL.revokeObjectURL(logoUrl);
      setLogoUrl(URL.createObjectURL(blob));
    } catch (err) {
      setVisualError(
        err instanceof Error ? err.message : "Erro ao gerar logo."
      );
    } finally {
      setGeneratingLogo(false);
    }
  }

  const totalSourcesInSession = sessionLogs.reduce(
    (acc, item) => acc + item.sourcesCount,
    0
  );

  return (
    <section className="admin-shell" aria-label="Painel Administrativo">
      {/* Subnavegação entre Dashboard, Ingestão e Estúdios Visuais */}
      <div className="admin-subnav">
        <button
          type="button"
          className={`subtab-btn ${activeTab === "dashboard" ? "is-active" : ""}`}
          onClick={() => setActiveTab("dashboard")}
        >
          Dashboard & API
        </button>
        <button
          type="button"
          className={`subtab-btn ${activeTab === "ingest" ? "is-active" : ""}`}
          onClick={() => setActiveTab("ingest")}
        >
          Ingestão da Base
        </button>
        <button
          type="button"
          className={`subtab-btn ${activeTab === "visual" ? "is-active" : ""}`}
          onClick={() => setActiveTab("visual")}
        >
          Gráficos & Logo
        </button>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => refreshDiagnostics(apiUrl)}
          disabled={loadingStatus}
        >
          {loadingStatus ? "Atualizando..." : "Atualizar status"}
        </button>
      </div>

      {statusError && <div className="alert-error">{statusError}</div>}

      {/* ABA 1: DASHBOARD E CONFIGURAÇÃO LOCAL / PRODUÇÃO */}
      {activeTab === "dashboard" && (
        <div className="admin-stack">
          <div className="kpi-grid">
            <div className="card">
              <span className="card-label">Status da API (/health)</span>
              <strong className="card-value">
                {health?.status ?? "Offline / Pendente"}
              </strong>
              <span className="card-sub">Modelo: {health?.model ?? "—"}</span>
            </div>

            <div className="card">
              <span className="card-label">Chunks Indexados (/metrics)</span>
              <strong className="card-value">
                {metrics?.chunks_indexed ?? "—"}
              </strong>
              <span className="card-sub">
                DB: {metrics?.vector_db ?? "—"} • LLM:{" "}
                {metrics?.llm_provider ?? "—"}
              </span>
            </div>

            <div className="card">
              <span className="card-label">Consultas na Sessão</span>
              <strong className="card-value">{sessionLogs.length}</strong>
              <span className="card-sub">
                Fontes retornadas: {totalSourcesInSession}
              </span>
            </div>
          </div>

          <form className="card form-card" onSubmit={handleSaveUrl}>
            <h3>Ambiente e Conexão com o Backend</h3>
            <p className="card-sub">
              Alterne entre <strong>Local</strong> ({LOCAL_API_URL}) e{" "}
              <strong>Produção</strong> (Render) ou informe uma URL customizada.
              Fallback atual via <code>VITE_API_BASE_URL</code>:{" "}
              <code>{getDefaultApiUrl(targetEnv)}</code>.
            </p>

            {/* Botões rápidos para alternar Local x Produção */}
            <div className="mode-switch">
              <button
                type="button"
                className={`subtab-btn ${targetEnv === "local" ? "is-active" : ""}`}
                onClick={() => handleQuickSwitch("local")}
              >
                Local ({LOCAL_API_URL})
              </button>
              <button
                type="button"
                className={`subtab-btn ${
                  targetEnv === "production" ? "is-active" : ""
                }`}
                onClick={() => handleQuickSwitch("production")}
              >
                Produção (Render)
              </button>
            </div>

            <div className="inline-form">
              <input
                type="url"
                value={urlDraft}
                onChange={(e) => setUrlDraft(e.target.value)}
                placeholder="https://seu-servico.onrender.com ou http://localhost:8000"
                required
              />
              <button type="submit" className="btn-primary">
                Salvar URL
              </button>
            </div>
          </form>

          <div className="card">
            <h3>Atividade da Sessão</h3>
            {sessionLogs.length === 0 ? (
              <p className="card-sub">
                Nenhuma pergunta enviada nesta sessão ainda.
              </p>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Hora</th>
                      <th>Pergunta</th>
                      <th>k / Dist.</th>
                      <th>Fontes</th>
                      <th>Latência</th>
                      <th>Request ID</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessionLogs.map((log) => (
                      <tr key={log.id}>
                        <td>{log.timestamp}</td>
                        <td>{log.question}</td>
                        <td>
                          {log.k} / {log.maxDistance}
                        </td>
                        <td>{log.sourcesCount}</td>
                        <td>{log.responseTimeMs} ms</td>
                        <td className="mono">{log.requestId}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ABA 2: INGESTÃO E REINDEXAÇÃO */}
      {activeTab === "ingest" && (
        <form className="card form-card" onSubmit={handleIngest}>
          <h3>Ingestão e Reindexação (/ingest)</h3>
          <p className="card-sub">
            Processa os documentos configurados no backend e atualiza o índice
            vetorial.
          </p>

          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={resetDb}
              onChange={(e) => setResetDb(e.target.checked)}
            />
            <span>
              Limpar base vetorial existente antes de reindexar (
              <code>reset: true</code>)
            </span>
          </label>

          <div>
            <button type="submit" className="btn-primary" disabled={ingesting}>
              {ingesting ? "Executando ingestão..." : "Executar /ingest"}
            </button>
          </div>

          {ingestFeedback && (
            <pre className="code-output">{ingestFeedback}</pre>
          )}
        </form>
      )}

      {/* ABA 3: ESTÚDIOS VISUAIS (GRÁFICOS E LOGO) */}
      {activeTab === "visual" && (
        <div className="visual-grid">
          <form className="card form-card" onSubmit={handleGenerateChart}>
            <h3>Estúdio de Gráficos</h3>

            <div className="mode-switch">
              <button
                type="button"
                className={`subtab-btn ${
                  chartMode === "manual" ? "is-active" : ""
                }`}
                onClick={() => setChartMode("manual")}
              >
                Dados (/visual/chart)
              </button>
              <button
                type="button"
                className={`subtab-btn ${
                  chartMode === "prompt" ? "is-active" : ""
                }`}
                onClick={() => setChartMode("prompt")}
              >
                Prompt (/visual/chart/from-prompt)
              </button>
            </div>

            {chartMode === "manual" ? (
              <>
                <label>
                  Rótulos (separados por vírgula)
                  <input
                    type="text"
                    value={labelsText}
                    onChange={(e) => setLabelsText(e.target.value)}
                  />
                </label>
                <label>
                  Valores numéricos (separados por vírgula)
                  <input
                    type="text"
                    value={valuesText}
                    onChange={(e) => setValuesText(e.target.value)}
                  />
                </label>
              </>
            ) : (
              <label>
                Descrição do gráfico
                <textarea
                  rows={3}
                  value={chartPrompt}
                  onChange={(e) => setChartPrompt(e.target.value)}
                />
              </label>
            )}

            <div className="two-col">
              <label>
                Tipo
                <select
                  value={chartStyle.chart_type}
                  onChange={(e) =>
                    setChartStyle({
                      ...chartStyle,
                      chart_type: e
                        .target.value as ChartStyleConfig["chart_type"],
                    })
                  }
                >
                  <option value="bar">Barras (bar)</option>
                  <option value="line">Linha (line)</option>
                  <option value="pie">Pizza (pie)</option>
                </select>
              </label>
              <label>
                Nome do arquivo
                <input
                  type="text"
                  value={chartOutputName}
                  onChange={(e) => setChartOutputName(e.target.value)}
                />
              </label>
            </div>

            <label>
              Título
              <input
                type="text"
                value={chartStyle.title}
                onChange={(e) =>
                  setChartStyle({ ...chartStyle, title: e.target.value })
                }
              />
            </label>

            <button
              type="submit"
              className="btn-primary"
              disabled={generatingChart}
            >
              {generatingChart ? "Gerando..." : "Gerar Gráfico"}
            </button>

            {chartUrl && (
              <div className="preview-box">
                <img src={chartUrl} alt="Prévia do gráfico gerado" />
                <a
                  href={chartUrl}
                  download={`${chartOutputName || "chart"}.png`}
                  className="btn-secondary"
                >
                  Baixar PNG
                </a>
              </div>
            )}
          </form>

          <form className="card form-card" onSubmit={handleGenerateLogo}>
            <h3>Gerador de Logo (/visual/logo)</h3>

            <label>
              Nome da marca
              <input
                type="text"
                value={brandName}
                onChange={(e) => setBrandName(e.target.value)}
              />
            </label>

            <label>
              Conceito visual
              <input
                type="text"
                value={concept}
                onChange={(e) => setConcept(e.target.value)}
              />
            </label>

            <label>
              Subtítulo
              <input
                type="text"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
              />
            </label>

            <div className="three-col">
              <label>
                Cor 1
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                />
              </label>
              <label>
                Cor 2
                <input
                  type="color"
                  value={secondaryColor}
                  onChange={(e) => setSecondaryColor(e.target.value)}
                />
              </label>
              <label>
                Fundo
                <input
                  type="color"
                  value={logoBgColor}
                  onChange={(e) => setLogoBgColor(e.target.value)}
                />
              </label>
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={transparentBg}
                onChange={(e) => setTransparentBg(e.target.checked)}
              />
              <span>Fundo transparente</span>
            </label>

            <label>
              Nome do arquivo
              <input
                type="text"
                value={logoOutputName}
                onChange={(e) => setLogoOutputName(e.target.value)}
              />
            </label>

            <button
              type="submit"
              className="btn-primary"
              disabled={generatingLogo}
            >
              {generatingLogo ? "Gerando..." : "Gerar Logo"}
            </button>

            {logoUrl && (
              <div className="preview-box">
                <img src={logoUrl} alt="Prévia do logo gerado" />
                <a
                  href={logoUrl}
                  download={`${logoOutputName || "logo"}.png`}
                  className="btn-secondary"
                >
                  Baixar PNG
                </a>
              </div>
            )}
          </form>

          {visualError && <div className="alert-error">{visualError}</div>}
        </div>
      )}
    </section>
  );
}