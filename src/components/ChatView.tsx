// Importa FormEvent e KeyboardEvent como tipos por causa da regra verbatimModuleSyntax
import { type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { askQuestion, getSavedRetrievalConfig } from "../services/ragApi";
// Importa SessionCallLog como tipo para manter o bundle limpo
import type { SessionCallLog } from "../types/api";

/**
 * Representa uma mensagem exibida no fluxo de conversa da área pública.
 */
interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "error";
  content: string;
  sources?: string[];
  meta?: string;
}

interface ChatViewProps {
  apiUrl: string;
  onLogCall: (entry: SessionCallLog) => void;
}

/**
 * Tela pública de Perguntas & Respostas do Enterprise RAG Hub.
 * Foca apenas na conversa com a base de conhecimento e nas fontes retornadas,
 * usando os parâmetros globais (k / max_distance) salvos pelo Admin no localStorage.
 */
export function ChatView({ apiUrl, onLogCall }: ChatViewProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Olá! Faça uma pergunta sobre a base de conhecimento do Enterprise RAG Hub. As respostas são geradas com base nos documentos indexados e exibem as fontes consultadas.",
    },
  ]);
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);

  // Referência ao fim do histórico para rolar automaticamente ao chegar novas mensagens
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  /**
   * Envia a pergunta para POST /ask usando k e max_distance salvos pelo Admin,
   * exibe a resposta com fontes e registra o log da sessão para o Admin.
   */
  async function submitQuestion() {
    const trimmed = question.trim();
    if (!trimmed || loading) return;

    // Lê a configuração ativa no envio para refletir imediatamente alterações feitas no Admin
    const retrievalConfig = getSavedRetrievalConfig();

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };

    setMessages((prev) => [...prev, userMsg]);
    setQuestion("");
    setLoading(true);

    try {
      const result = await askQuestion(
        {
          question: trimmed,
          k: retrievalConfig.k,
          max_distance: retrievalConfig.max_distance,
        },
        apiUrl
      );

      const reqId = result.requestId || "—";
      const latency = result.responseTimeMs || "—";

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: "assistant",
          content: result.answer,
          sources: result.sources,
          meta: `Fontes: ${result.sources.length} • ID: ${reqId} • ${latency} ms`,
        },
      ]);

      // Registra a chamada com os parâmetros efetivos usados na consulta
      onLogCall({
        id: `log-${Date.now()}`,
        timestamp: new Date().toLocaleTimeString("pt-BR"),
        question: trimmed,
        k: retrievalConfig.k,
        maxDistance: retrievalConfig.max_distance,
        sourcesCount: result.sources.length,
        requestId: reqId,
        responseTimeMs: latency,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Falha ao consultar a API.";
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "error",
          content: msg,
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  function handleFormSubmit(e: FormEvent) {
    e.preventDefault();
    submitQuestion();
  }

  // Enter envia a pergunta; Shift + Enter insere quebra de linha
  function handleKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submitQuestion();
    }
  }

  return (
    <section className="chat-layout" aria-label="Perguntas e Respostas">
      <div className="chat-stream">
        {messages.map((m) => (
          <div key={m.id} className={`bubble bubble-${m.role}`}>
            <div className="bubble-text">{m.content}</div>

            {/* Exibe os documentos/fontes retornados pela busca vetorial */}
            {m.sources && m.sources.length > 0 && (
              <div className="sources-row" aria-label="Fontes consultadas">
                {m.sources.map((src, idx) => (
                  <span key={`${src}-${idx}`} className="source-chip">
                    {src}
                  </span>
                ))}
              </div>
            )}

            {m.meta && <div className="bubble-meta">{m.meta}</div>}
          </div>
        ))}

        {loading && (
          <div className="bubble bubble-assistant bubble-loading">
            Consultando a base de conhecimento e gerando resposta...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <form className="chat-composer" onSubmit={handleFormSubmit}>
        <div className="composer-row">
          <textarea
            rows={2}
            placeholder="Faça sua pergunta... (Enter envia, Shift+Enter quebra linha)"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={loading}
          />

          <button
            type="submit"
            className="btn-primary"
            disabled={loading || !question.trim()}
          >
            {loading ? "Gerando..." : "Perguntar"}
          </button>
        </div>
      </form>
    </section>
  );
}