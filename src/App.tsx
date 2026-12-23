// Importa FormEvent como tipo por causa da regra verbatimModuleSyntax do TypeScript
import { type FormEvent, useEffect, useState } from "react";
import { AdminView } from "./components/AdminView";
import { ChatView } from "./components/ChatView";
import {
  clearAdminApiKey,
  fetchMetrics,
  fetchRetrievalConfig,
  getAdminApiKey,
  getApiBaseUrl,
  getEnvironmentTarget,
  getSavedRetrievalConfig,
  saveApiConnection,
  setAdminApiKey,
} from "./services/ragApi";
// Importa apenas tipos com `import type` por causa do verbatimModuleSyntax
import type { EnvironmentTarget, SessionCallLog } from "./types/api";

/**
 * Determina se a URL atual é a rota administrativa (/admin).
 * Assim o usuário final em "/" nunca vê botões ou links para o painel.
 */
function isAdminRoute(): boolean {
  return window.location.pathname.replace(/\/+$/, "") === "/admin";
}

/**
 * Componente raiz do Enterprise RAG Hub.
 * Separa a tela pública (/) da área administrativa (/admin) via URL do navegador.
 */
export function App() {
  const [inAdmin, setInAdmin] = useState<boolean>(() => isAdminRoute());
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() =>
    Boolean(getAdminApiKey())
  );
  const [passcodeInput, setPasscodeInput] = useState<string>(() =>
    getAdminApiKey()
  );
  const [isValidatingAuth, setIsValidatingAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [apiUrl, setApiUrl] = useState<string>(() => getApiBaseUrl());
  const [envTarget, setEnvTarget] = useState<EnvironmentTarget>(() =>
    getEnvironmentTarget()
  );
  const [sessionLogs, setSessionLogs] = useState<SessionCallLog[]>([]);

  // Escuta mudanças no histórico do navegador (botão voltar/avançar)
  useEffect(() => {
    const handlePopState = () => setInAdmin(isAdminRoute());
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  /**
   * Navega entre "/" e "/admin" sem recarregar a página.
   */
  function navigateTo(path: "/" | "/admin") {
    window.history.pushState({}, "", path);
    setInAdmin(path === "/admin");
  }

  /**
   * Valida a chave administrativa contra GET /metrics no backend ativo
   * e sincroniza os parâmetros de busca antes de liberar o painel.
   */
  async function handleAdminUnlock(e: FormEvent) {
    e.preventDefault();
    const candidateKey = passcodeInput.trim();
    if (!candidateKey) {
      setAuthError("Informe a chave administrativa (X-Admin-Key).");
      return;
    }

    setIsValidatingAuth(true);
    setAuthError(null);
    try {
      await fetchMetrics(apiUrl, candidateKey);
      setAdminApiKey(candidateKey);

      // Alinha o cache local com a configuração global salva no backend (com fallback local)
      await fetchRetrievalConfig(apiUrl, candidateKey).catch(() =>
        getSavedRetrievalConfig()
      );

      setIsUnlocked(true);
      setPasscodeInput("");
    } catch (err) {
      clearAdminApiKey();
      setIsUnlocked(false);
      setAuthError(
        err instanceof Error ? err.message : "Chave de acesso inválida."
      );
    } finally {
      setIsValidatingAuth(false);
    }
  }

  /**
   * Encerra a sessão administrativa local, limpa a X-Admin-Key e volta para "/".
   */
  function handleAdminLogout() {
    clearAdminApiKey();
    setIsUnlocked(false);
    setPasscodeInput("");
    setAuthError(null);
    navigateTo("/");
  }

  function handleSaveApiConnection(
    nextUrl: string,
    nextTarget?: EnvironmentTarget
  ) {
    const savedUrl = saveApiConnection(nextUrl, nextTarget);
    setApiUrl(savedUrl);
    setEnvTarget(getEnvironmentTarget());
  }

  function handleLogCall(entry: SessionCallLog) {
    setSessionLogs((prev) => [{ ...entry, environment: envTarget }, ...prev]);
  }

  return (
    <div className="app-frame">
      <header className="topbar">
        <div className="brand-block">
          <div className="brand-badge">ERH</div>
          <div>
            <h1 className="brand-title">Enterprise RAG Hub</h1>
            <p className="brand-subtitle">
              {inAdmin
                ? `Admin & Dashboard (${envTarget === "local" ? "Local" : "Produção"})`
                : "Perguntas & Respostas • Base de Conhecimento"}
            </p>
          </div>
        </div>

        {/* Na rota pública "/" não aparece nenhum botão de Admin */}
        {inAdmin && (
          <nav className="nav-switcher" aria-label="Ações administrativas">
            <button
              type="button"
              className="nav-pill"
              onClick={() => navigateTo("/")}
            >
              Voltar ao Chat
            </button>
            {isUnlocked && (
              <button
                type="button"
                className="nav-pill"
                onClick={handleAdminLogout}
              >
                Sair do Admin
              </button>
            )}
          </nav>
        )}
      </header>

      <main className="main-container">
        {!inAdmin ? (
          <ChatView apiUrl={apiUrl} onLogCall={handleLogCall} />
        ) : !isUnlocked ? (
          /* Gate de login validado contra o backend em /admin */
          <form
            className="card form-card"
            style={{ maxWidth: 420, margin: "40px auto", width: "100%" }}
            onSubmit={handleAdminUnlock}
          >
            <h3>Acesso Administrativo</h3>
            <p className="card-sub">
              Informe a chave de acesso para abrir o painel de gestão e métricas.
            </p>
            <label>
              Chave de acesso
              <input
                type="password"
                value={passcodeInput}
                onChange={(e) => setPasscodeInput(e.target.value)}
                placeholder="Digite a chave administrativa"
                required
              />
            </label>
            {authError && <div className="alert-error">{authError}</div>}
            <button
              type="submit"
              className="btn-primary"
              disabled={isValidatingAuth}
            >
              {isValidatingAuth ? "Validando..." : "Entrar no Admin"}
            </button>
          </form>
        ) : (
          <AdminView
            apiUrl={apiUrl}
            onSaveApiConnection={handleSaveApiConnection}
            sessionLogs={sessionLogs}
          />
        )}
      </main>
    </div>
  );
}

export default App;