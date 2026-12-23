import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { DEFAULT_API_URL, normalizeUrl, requestApi } from '@/lib/api';

export type Message = { id: number; role: 'user' | 'assistant'; text: string; sources?: string[]; requestId?: string | null; responseTime?: string | null; error?: boolean };
export type Health = { status?: string; model?: string; data_dir?: string; chroma_persist_dir?: string };
export type Metrics = { status?: string; chunks_indexed?: number; vector_db?: string; llm_provider?: string };
function useHubState() {
  const [baseUrl, setBaseUrl] = useState(DEFAULT_API_URL);
  const [ready, setReady] = useState(false);
  const [configOpen, setConfigOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [chatBusy, setChatBusy] = useState(false);
  useEffect(() => {
    try { const stored = localStorage.getItem('rag-hub-api-url'); if (stored) setBaseUrl(normalizeUrl(stored)); } catch { /* Fall back if local storage is unavailable. */ }
    setReady(true);
  }, []);
  const health = useQuery<Health>({ queryKey: ['health', baseUrl], queryFn: async () => (await requestApi(baseUrl, '/health')).json(), enabled: ready, retry: false, refetchInterval: 30_000 });
  const metrics = useQuery<Metrics>({ queryKey: ['metrics', baseUrl], queryFn: async () => (await requestApi(baseUrl, '/metrics')).json(), enabled: ready, retry: false, refetchInterval: 30_000 });
  function saveUrl(value: string) {
    const normalized = normalizeUrl(value);
    localStorage.setItem('rag-hub-api-url', normalized);
    setBaseUrl(normalized); setConfigOpen(false);
  }
  const connected = !!health.data && !health.isError && ['ok', 'healthy', 'up', 'online'].includes((health.data.status || '').toLowerCase());
  return { baseUrl, ready, configOpen, setConfigOpen, saveUrl, health, metrics, connected, messages, setMessages, chatBusy, setChatBusy };
}
const HubContext = createContext<ReturnType<typeof useHubState> | null>(null);
export function HubProvider({ children }: { children: ReactNode }) { const value = useHubState(); return <HubContext.Provider value={value}>{children}</HubContext.Provider>; }
export function useHub() { const context = useContext(HubContext); if (!context) throw new Error('HubProvider ausente.'); return context; }
