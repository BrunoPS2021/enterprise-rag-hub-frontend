// Importa FormEvent como tipo por causa da regra verbatimModuleSyntax do TypeScript
import { type FormEvent, useCallback, useEffect, useState } from "react";
import {
  fetchActivityLogs,
  fetchHealth,
  fetchMetrics,
  fetchRetrievalConfig,
  generateChartImage,
  generateLogoImage,
  getAdminApiKey,
  getDefaultApiUrl,
  getEnvironmentTarget,
  getProductionApiUrl,
  getSavedRetrievalConfig,
  LOCAL_API_URL,
  saveLocalRetrievalConfig,
  triggerIngest,
  updateRetrievalConfig,
} from "../services/ragApi";
// Importa apenas tipos/interfaces com `import type` para manter o bundle limpo
import type {
  AdminActivityLog,
  ChartStyleConfig,
  EnvironmentTarget,
  HealthResponse,
  MetricsResponse,
  SessionCallLog,
} from "../types/api";

interface AdminViewProps {
  apiUrl: string;
  onSaveApiConnection: (nextUrl: string, target?: EnvironmentTarget) => void;
  // Mantido como fallback local caso o backend ainda não tenha retornado logs
  sessionLogs: SessionCallLog[];
}

// Sub-abas internas da área administrativa
type AdminTab = "dashboard" | "ingest" | "visual";

// Estilo padrão compatível com ambos os payloads de gráfico
const DEFAULT_CHART_STYLE: ChartStyleConfig = {
  chart_type: "bar",
  title: "Metricas Nexus Corp Brasil",
  xlabel: "Trimestre",
  ylabel: "Volume",
  primary_color: "#38bdf8",
  bg_color: "#0f172a",
  panel_color: "#1e293b",
  text_color: "#f8fafc",
  grid_color: "#94a3b8",
  font_family: "DejaVu Sans",
  font_size: 10,
  width: 8.5,
  height: 4.5,
  dpi: 150,
  show_grid: true,
};

/**
 * Área administrativa do Enterprise RAG Hub.
 * Centraliza o Dashboard de saúde/métricas/conexão/parâmetros, o controle de ingestão (/ingest)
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

  // Estado dos diagnósticos vindos de GET /health, GET /metrics e GET /admin/activity
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [metrics, setMetrics] = useState<MetricsResponse | null>(null);
  const [activityLogs, setActivityLogs] = useState<AdminActivityLog[]>([]);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(false);

  // Estado dos parâmetros globais de busca (k e max_distance) salvos localmente e no backend
  const [retrievalK, setRetrievalK] = useState<number>(
    () => getSavedRetrievalConfig().k
  );
  const [maxDistance, setMaxDistance] = useState<number>(
    () => getSavedRetrievalConfig().max_distance
  );
  const [savingRetrieval, setSavingRetrieval] = useState(false);
  const [retrievalFeedback, setRetrievalFeedback] = useState<string | null>(null);

  // Estado da ingestão / reindexação (POST /ingest)
  const [resetDb, setResetDb] = useState(false);
  const [ingesting, setIngesting] = useState(false);
  const [ingestFeedback, setIngestFeedback] = useState<string | null>(null);

  // Estado do estúdio de gráficos (POST /visual/chart e /visual/chart/from-prompt)
  const [chartMode, setChartMode] = useState<"manual" | "prompt">("manual");
  const [labelsText, setLabelsText] = useState("Q1, Q2, Q3, Q4");
  const [valuesText, setValuesText] = useState("120, 185, 160, 240");
  const [chartPrompt, setChartPrompt] = useState(
    "Comparativo de consultas por trimestre na Nexus Corp Brasil"
  );
  const [chartOutputName, setChartOutputName] = useState("teste_grafico.png");
  const [chartStyle, setChartStyle] = useState<ChartStyleConfig>(
    DEFAULT_CHART_STYLE
  );
  const [chartUrl, setChartUrl] = useState<string | null>(null);
  const [generatingChart, setGeneratingChart] = useState(false);

  // Estado do gerador de logo (POST /visual/logo)
  const [brandName, setBrandName] = useState("Nexus Corp Brasil");
  const [concept, setConcept] = useState(
    "Rede neural conectada a documentos corporativos"
  );
  const [subtitle, setSubtitle] = useState("Base de Conhecimento");
  const [primaryColor, setPrimaryColor] = useState("#38bdf8");
  const [secondaryColor, setSecondaryColor] = useState("#22d3ee");
  const [logoBgColor, setLogoBgColor] = useState("#0f172a");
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
   * Alterna entre manual e prompt ajustando sugestão padrão de nome e eixo Y
   * caso ainda estejam no padrão do modo anterior.
   */
  function handleSwitchChartMode(nextMode: "manual" | "prompt") {
    setChartMode(nextMode);
    if (nextMode === "prompt") {
      setChartOutputName((prev) =>
        prev === "teste_grafico.png" ? "prompt_chart.png" : prev
      );
      setValuesText((prev) =>
        prev === "120, 185, 160, 240" ? "80, 135, 190, 260" : prev
      );
      setChartStyle((prev) => ({
        ...prev,
        ylabel: prev.ylabel === "Volume" ? "Consultas" : prev.ylabel,
      }));
    } else {
      setChartOutputName((prev) =>
        prev === "prompt_chart.png" ? "teste_grafico.png" : prev
      );
      setValuesText((prev) =>
        prev === "80, 135, 190, 260" ? "120, 185, 160, 240" : prev
      );
      setChartStyle((prev) => ({
        ...prev,
        ylabel: prev.ylabel === "Consultas" ? "Volume" : prev.ylabel,
      }));
    }
  }

  /**
   * Consulta /health, /metrics, /admin/activity e /admin/retrieval-config
   * para atualizar o Dashboard com os dados sincronizados do backend.
   */
  const refreshDiagnostics = useCallback(
    async (targetUrl = apiUrl) => {
      setLoadingStatus(true);
      setStatusError(null);
      try {
        const adminKey = getAdminApiKey();
        const [h, m, logs, cfg] = await Promise.all([
          fetchHealth(targetUrl),
          fetchMetrics(targetUrl, adminKey || undefined),
          fetchActivityLogs(targetUrl, adminKey || undefined, 50),
          adminKey
            ? fetchRetrievalConfig(targetUrl, adminKey).catch(() =>
                getSavedRetrievalConfig()
              )
            : Promise.resolve(getSavedRetrievalConfig()),
        ]);
        setHealth(h);
        setMetrics(m);
        setActivityLogs(logs);
        setRetrievalK(cfg.k);
        setMaxDistance(cfg.max_distance);
      } catch (err) {
        setHealth(null);
        setMetrics(null);
        setActivityLogs([]);
        setStatusError(
          err instanceof Error
            ? err.message
            : "Falha ao consultar /health, /metrics ou /admin/activity."
        );
      } finally {
        setLoadingStatus(false);
      }
    },
    [apiUrl]
  );

  // Atualiza diagnósticos ao montar ou trocar a URL do backend
  useEffect(() => {
    refreshDiagnostics(apiUrl);
  }, [apiUrl, refreshDiagnostics]);

  // Faz polling periódico em segundo plano quando o Dashboard está ativo
  useEffect(() => {
    if (activeTab !== "dashboard" || loadingStatus) return;

    const intervalId = window.setInterval(() => {
      const adminKey = getAdminApiKey();
      if (!adminKey) return;

      fetchActivityLogs(apiUrl, adminKey, 50)
        .then((logs) => setActivityLogs(logs))
        .catch(() => {
          // Ignora falhas transitórias de rede durante o polling automático
        });
    }, 8000);

    return () => window.clearInterval(intervalId);
  }, [activeTab, apiUrl, loadingStatus]);

  // Libera Object URLs de imagens quando o componente desmonta ou gera nova prévia
  useEffect(() => {
    return () => {
      if (chartUrl) URL.revokeObjectURL(chartUrl);
      if (logoUrl) URL.revokeObjectURL(logoUrl);
    };
  }, [chartUrl, logoUrl]);

  function handleQuickSwitch(nextTarget: EnvironmentTarget) {
    setTargetEnv(nextTarget);
    const nextUrl =
      nextTarget === "local" ? LOCAL_API_URL : getProductionApiUrl();
    setUrlDraft(nextUrl);
    onSaveApiConnection(nextUrl, nextTarget);
  }

  function handleSaveUrl(e: FormEvent) {
    e.preventDefault();
    onSaveApiConnection(urlDraft, targetEnv);
  }

  async function handleSaveRetrievalConfig(e: FormEvent) {
    e.preventDefault();
    setSavingRetrieval(true);
    setRetrievalFeedback(null);
    try {
      const payload = {
        k: Number(retrievalK),
        max_distance: Number(maxDistance),
      };

      saveLocalRetrievalConfig(payload);

      const updated = await updateRetrievalConfig(
        payload,
        apiUrl,
        getAdminApiKey() || undefined
      );
      setRetrievalK(updated.k);
      setMaxDistance(updated.max_distance);
      setRetrievalFeedback(
        `Parâmetros salvos: k=${updated.k} e max_distance=${updated.max_distance}.`
      );
    } catch (err) {
      setRetrievalFeedback(
        err instanceof Error
          ? err.message
          : "Erro ao salvar parâmetros de busca."
      );
    } finally {
      setSavingRetrieval(false);
    }
  }

  async function handleIngest(e: FormEvent) {
    e.preventDefault();
    setIngesting(true);
    setIngestFeedback(null);
    try {
      const adminKey = getAdminApiKey();
      const response = await triggerIngest(
        { reset: resetDb },
        apiUrl,
        adminKey || undefined
      );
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
   * Gera imagem de gráfico em modo manual (/visual/chart) ou prompt (/visual/chart/from-prompt).
   */
  async function handleGenerateChart(e: FormEvent) {
    e.preventDefault();
    setVisualError(null);

    const rawLabels = labelsText.trim();
    const rawValues = valuesText.trim();

    const labels = rawLabels
      ? rawLabels
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    const parsedValueTokens = rawValues
      ? rawValues.split(",").map((s) => Number(s.trim()))
      : [];

    const hasInvalidNumber = parsedValueTokens.some((n) => Number.isNaN(n));
    const values = parsedValueTokens.filter((n) => !Number.isNaN(n));

    if (hasInvalidNumber) {
      setVisualError("Todos os valores informados precisam ser números válidos.");
      return;
    }

    if (chartMode === "manual") {
      if (
        labels.length === 0 ||
        values.length === 0 ||
        labels.length !== values.length
      ) {
        setVisualError(
          "Informe a mesma quantidade de rótulos e valores numéricos válidos."
        );
        return;
      }
    } else {
      if (!chartPrompt.trim()) {
        setVisualError("Informe uma descrição para gerar o gráfico por prompt.");
        return;
      }
      if (
        (labels.length > 0 || values.length > 0) &&
        labels.length !== values.length
      ) {
        setVisualError(
          "Se informar rótulos e valores no modo prompt, eles devem ter a mesma quantidade."
        );
        return;
      }
    }

    setGeneratingChart(true);
    try {
      const normalizedName = (
        chartOutputName.trim() ||
        (chartMode === "prompt" ? "prompt_chart" : "teste_grafico")
      ).replace(/\.png$/i, "");

      const dataFields =
        chartMode === "prompt"
          ? {
              prompt: chartPrompt.trim(),
              ...(labels.length > 0 && values.length > 0
                ? { labels, values }
                : {}),
            }
          : { labels, values };

      const blob = await generateChartImage(
        {
          ...dataFields,
          output_name: `${normalizedName}.png`,
          style: chartStyle,
        },
        chartMode,
        apiUrl,
        getAdminApiKey() || undefined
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
          brand_name: brandName.trim() || "Nexus Corp Brasil",
          concept: concept.trim() || "Knowledge hub",
          subtitle: subtitle.trim(),
          primary_color: primaryColor,
          secondary_color: secondaryColor,
          bg_color: logoBgColor,
          transparent_bg: transparentBg,
          output_name: logoOutputName.trim() || "logo",
        },
        apiUrl,
        getAdminApiKey() || undefined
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

  const visibleLogs = activityLogs.length > 0 ? activityLogs : sessionLogs;

  const totalSourcesInSession = visibleLogs.reduce(
    (acc, item) => acc + item.sourcesCount,
    0
  );

  const downloadChartName = `${(
    chartOutputName.trim() ||
    (chartMode === "prompt" ? "prompt_chart" : "teste_grafico")
  ).replace(/\.png$/i, "")}.png`;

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
              <span className="card-label">Consultas Sincronizadas</span>
              <strong className="card-value">{visibleLogs.length}</strong>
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

          {/* Card para configurar e salvar globalmente k e max_distance */}
          <form className="card form-card" onSubmit={handleSaveRetrievalConfig}>
            <h3>Parâmetros Globais de Busca (/admin/retrieval-config)</h3>
            <p className="card-sub">
              Define o padrão global de <strong>k</strong> (trechos recuperados) e{" "}
              <strong>max_distance</strong> aplicado às consultas do backend e salvo
              no navegador.
            </p>

            <div className="two-col">
              <label>
                k (1 a 10)
                <input
                  type="number"
                  min={1}
                  max={10}
                  step={1}
                  value={retrievalK}
                  onChange={(e) => setRetrievalK(Number(e.target.value))}
                  required
                />
              </label>

              <label>
                max_distance (0.1 a 5.0)
                <input
                  type="number"
                  min={0.1}
                  max={5.0}
                  step={0.1}
                  value={maxDistance}
                  onChange={(e) => setMaxDistance(Number(e.target.value))}
                  required
                />
              </label>
            </div>

            <div>
              <button
                type="submit"
                className="btn-primary"
                disabled={savingRetrieval}
              >
                {savingRetrieval ? "Salvando..." : "Salvar parâmetros"}
              </button>
            </div>

            {retrievalFeedback && <p className="card-sub">{retrievalFeedback}</p>}
          </form>

          <div className="card">
            <h3>Atividade Sincronizada</h3>
            {visibleLogs.length === 0 ? (
              <p className="card-sub">
                Nenhuma pergunta registrada no backend até o momento.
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
                    {visibleLogs.map((log) => (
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
                onClick={() => handleSwitchChartMode("manual")}
              >
                Dados (/visual/chart)
              </button>
              <button
                type="button"
                className={`subtab-btn ${
                  chartMode === "prompt" ? "is-active" : ""
                }`}
                onClick={() => handleSwitchChartMode("prompt")}
              >
                Prompt (/visual/chart/from-prompt)
              </button>
            </div>

            {chartMode === "prompt" && (
              <label>
                Prompt de descrição (prompt)
                <textarea
                  rows={3}
                  value={chartPrompt}
                  onChange={(e) => setChartPrompt(e.target.value)}
                />
              </label>
            )}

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
                  <option value="barh">Barras horizontais (barh)</option>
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

            <div className="two-col">
              <label>
                Eixo X (xlabel)
                <input
                  type="text"
                  value={chartStyle.xlabel ?? ""}
                  onChange={(e) =>
                    setChartStyle({ ...chartStyle, xlabel: e.target.value })
                  }
                />
              </label>
              <label>
                Eixo Y (ylabel)
                <input
                  type="text"
                  value={chartStyle.ylabel ?? ""}
                  onChange={(e) =>
                    setChartStyle({ ...chartStyle, ylabel: e.target.value })
                  }
                />
              </label>
            </div>

            <div className="three-col">
              <label>
                Cor principal
                <input
                  type="color"
                  value={chartStyle.primary_color}
                  onChange={(e) =>
                    setChartStyle({
                      ...chartStyle,
                      primary_color: e.target.value,
                    })
                  }
                />
              </label>
              <label>
                Fundo externo
                <input
                  type="color"
                  value={chartStyle.bg_color}
                  onChange={(e) =>
                    setChartStyle({ ...chartStyle, bg_color: e.target.value })
                  }
                />
              </label>
              <label>
                Fundo do painel
                <input
                  type="color"
                  value={chartStyle.panel_color ?? "#1e293b"}
                  onChange={(e) =>
                    setChartStyle({
                      ...chartStyle,
                      panel_color: e.target.value,
                    })
                  }
                />
              </label>
            </div>

            <div className="three-col">
              <label>
                Cor do texto
                <input
                  type="color"
                  value={chartStyle.text_color ?? "#f8fafc"}
                  onChange={(e) =>
                    setChartStyle({
                      ...chartStyle,
                      text_color: e.target.value,
                    })
                  }
                />
              </label>
              <label>
                Cor da grade
                <input
                  type="color"
                  value={chartStyle.grid_color ?? "#94a3b8"}
                  onChange={(e) =>
                    setChartStyle({
                      ...chartStyle,
                      grid_color: e.target.value,
                    })
                  }
                />
              </label>
              <label>
                Tamanho da fonte
                <input
                  type="number"
                  min={6}
                  max={28}
                  value={chartStyle.font_size ?? 10}
                  onChange={(e) =>
                    setChartStyle({
                      ...chartStyle,
                      font_size: Number(e.target.value),
                    })
                  }
                />
              </label>
            </div>

            <div className="two-col">
              <label>
                Fonte
                <input
                  type="text"
                  value={chartStyle.font_family ?? "DejaVu Sans"}
                  onChange={(e) =>
                    setChartStyle({
                      ...chartStyle,
                      font_family: e.target.value,
                    })
                  }
                />
              </label>
              <label>
                DPI
                <input
                  type="number"
                  min={72}
                  max={300}
                  value={chartStyle.dpi ?? 150}
                  onChange={(e) =>
                    setChartStyle({
                      ...chartStyle,
                      dpi: Number(e.target.value),
                    })
                  }
                />
              </label>
            </div>

            <div className="two-col">
              <label>
                Largura (width)
                <input
                  type="number"
                  step={0.5}
                  min={2}
                  max={20}
                  value={chartStyle.width ?? 8.5}
                  onChange={(e) =>
                    setChartStyle({
                      ...chartStyle,
                      width: Number(e.target.value),
                    })
                  }
                />
              </label>
              <label>
                Altura (height)
                <input
                  type="number"
                  step={0.5}
                  min={2}
                  max={15}
                  value={chartStyle.height ?? 4.5}
                  onChange={(e) =>
                    setChartStyle({
                      ...chartStyle,
                      height: Number(e.target.value),
                    })
                  }
                />
              </label>
            </div>

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={Boolean(chartStyle.show_grid)}
                onChange={(e) =>
                  setChartStyle({ ...chartStyle, show_grid: e.target.checked })
                }
              />
              <span>Exibir grade (show_grid)</span>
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
                  download={downloadChartName}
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