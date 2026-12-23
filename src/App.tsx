import { useState } from "react";
import { AdminView } from "./components/AdminView";
import { ChatView } from "./components/ChatView";
import {
  getApiBaseUrl,
  getEnvironmentTarget,
  saveApiConnection,
} from "./services/ragApi";
// Importa apenas tipos com `import type` por causa da regra verbatimModuleSyntax
import type { EnvironmentTarget, SessionCallLog } from "./types/api";

// Rotas principais da aplicação: tela pública de chat ou painel administrativo
type RouteMode = "chat" | "admin";

/**
 * Componente raiz do Enterprise RAG Hub.
 * Gerencia a troca entre a área pública (Perguntas & Respostas) e a área
 * administrativa (Dashboard, ingestão e estúdios visuais), além de compartilhar
 * a URL ativa da API e o histórico de consultas da sessão.
 */
export function App() {
  const [route, setRoute] = useState<RouteMode>("chat");
  const [apiUrl, setApiUrl] = useState<string>(() => getApiBaseUrl());
  const [envTarget, setEnvTarget] = useState<EnvironmentTarget>(() =>
    getEnvironmentTarget()
  );
  const [sessionLogs, setSessionLogs] = useState<SessionCallLog[]>([]);

  /**
   * Persiste a conexão (local ou produção / URL customizada) no localStorage
   * e atualiza o estado em memória para ChatView e AdminView.
   */
  function handleSaveApiConnection(
    nextUrl: string,
    nextTarget?: EnvironmentTarget
  ) {
    const savedUrl = saveApiConnection(nextUrl, nextTarget);
    setApiUrl(savedUrl);
    setEnvTarget(getEnvironmentTarget());
  }

  /**
   * Adiciona uma nova consulta ao início do log da sessão para o Dashboard.
   */
  function handleLogCall(entry: SessionCallLog) {
    setSessionLogs((prev) => [
      { ...entry, environment: envTarget },
      ...prev,
    ]);
  }

  return (
    <div className="app-frame">
      {/* Cabeçalho fixo com identificação do ambiente ativo e alternância de tela */}
      <header className="topbar">
        <div className="brand-block">
          <div className="brand-badge">ERH</div>
          <div>
            <h1 className="brand-title">Enterprise RAG Hub</h1>
            <p className="brand-subtitle">
              {route === "chat"
                ? "Perguntas & Respostas • Base de Conhecimento"
                : "Admin & Dashboard • Controle e Estúdios"}{" "}
              ({envTarget === "local" ? "Local" : "Produção"})
            </p>
          </div>
        </div>

        <nav className="nav-switcher" aria-label="Navegação principal">
          <button
            type="button"
            className={`nav-pill ${route === "chat" ? "is-active" : ""}`}
            onClick={() => setRoute("chat")}
          >
            Perguntas & Respostas
          </button>
          <button
            type="button"
            className={`nav-pill ${route === "admin" ? "is-active" : ""}`}
            onClick={() => setRoute("admin")}
          >
            Admin & Dashboard
          </button>
        </nav>
      </header>

      {/* Conteúdo principal conforme a aba selecionada */}
      <main className="main-container">
        {route === "chat" ? (
          <ChatView apiUrl={apiUrl} onLogCall={handleLogCall} />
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