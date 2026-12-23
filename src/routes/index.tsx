import { createFileRoute } from '@tanstack/react-router';
import { useState, useEffect, useRef } from 'react';
import { ArrowUpRight, BookOpen, Bot, CheckCheck, FileText, Layers3, LockKeyhole, MessageSquare, RotateCcw, Send, Settings2, ShieldCheck, Sparkles, SquarePen, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Slider } from '@/components/ui/slider';
import { useHub, type Message } from '@/components/hub-provider';
import { PageHeading, Spinner } from '@/components/hub-shared';
import { ConnectionNotice } from '@/components/hub-shell';
import { askPayload, errorMessage, requestApi } from '@/lib/api';
import { pageHead } from '@/lib/metadata';

export const Route = createFileRoute('/')({ head: () => pageHead('Chat RAG', 'Converse com sua base de conhecimento. Respostas contextualizadas, fontes e controle de recuperação em um workspace inteligente.'), component: ChatPage });
const suggestions = [
  { icon: FileText, title: 'Resuma um documento', text: 'Encontre os pontos mais importantes', question: 'Quais são os principais pontos dos documentos da minha base?' },
  { icon: BookOpen, title: 'Explore sua base', text: 'Descubra o que seu conhecimento tem a dizer', question: 'Quais assuntos estão disponíveis na base de conhecimento?' },
  { icon: Layers3, title: 'Conecte informações', text: 'Encontre relações entre seus dados', question: 'Quais conexões existem entre os temas dos documentos da base?' },
  { icon: Sparkles, title: 'Encontre uma resposta', text: 'Vá direto ao que você precisa saber', question: 'Como posso usar as informações da base para tomar melhores decisões?' },
];
function sourceLabel(source: unknown): string {
  if (typeof source === 'string') return source;
  if (source && typeof source === 'object') { for (const key of ['source', 'file', 'filename', 'title']) { if (key in source) { const value = Reflect.get(source, key); if (typeof value === 'string') return value; } } return JSON.stringify(source); }
  return String(source);
}
function ChatPage() {
  const hub = useHub();
  const [question, setQuestion] = useState('');
  const [k, setK] = useState(4);
  const [distance, setDistance] = useState(1.2);
  const bottom = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { bottom.current?.scrollIntoView({ behavior: 'instant', block: 'nearest' }); }, [hub.messages, hub.chatBusy]);
  async function send() {
    if (hub.chatBusy || !question.trim()) return;
    let payload;
    try { payload = askPayload(question, k, distance); } catch { return; }
    const id = Date.now();
    hub.setMessages(prev => [...prev, { id, role: 'user', text: payload.question }]);
    setQuestion(''); hub.setChatBusy(true);
    try {
      const response = await requestApi(hub.baseUrl, '/ask', payload);
      const data: unknown = await response.json();
      if (!data || typeof data !== 'object' || !('answer' in data) || typeof data.answer !== 'string') throw new Error('A API retornou uma resposta sem o campo answer. Verifique o endpoint /ask.');
      const sources = 'sources' in data && Array.isArray(data.sources) ? data.sources.map(sourceLabel) : [];
      const answer: Message = { id: id + 1, role: 'assistant', text: data.answer, sources, requestId: response.headers.get('X-Request-ID'), responseTime: response.headers.get('X-Response-Time-Ms') };
      hub.setMessages(prev => [...prev, answer]);
    } catch (error) { hub.setMessages(prev => [...prev, { id: id + 1, role: 'assistant', text: errorMessage(error), error: true }]); }
    finally { hub.setChatBusy(false); composer.current?.focus(); }
  }
  const completed = hub.messages.filter(m => m.role === 'assistant' && !m.error);
  return <><PageHeading eyebrow="SEU CONHECIMENTO, EM CONVERSA" title="Chat RAG" description="Respostas inteligentes, conectadas à sua base de conhecimento." action={<Button variant="outline" disabled={hub.chatBusy || !hub.messages.length} onClick={() => { hub.setMessages([]); setQuestion(''); }}><SquarePen/>Nova conversa</Button>}/><ConnectionNotice/>
    <div className="chat-layout"><div><section className="panel chat-panel"><div className="chat-header"><div className="chat-header-symbol"><Bot size={20}/></div><div><strong>Assistente de conhecimento</strong><small>Converse. Explore. Descubra.</small></div><span><Sparkles size={11}/>Powered by RAG</span></div>
      <div className="chat-body" role="log" aria-label="Histórico da conversa" aria-live="polite">{!hub.messages.length ? <div className="chat-empty"><div className="empty-orbit"><div><MessageSquare size={23}/></div><Sparkles size={19} className="orbit-star"/></div><h2>O que vamos descobrir hoje?</h2><p>Pergunte à sua base de conhecimento e receba respostas<br/>com contexto, precisão e fontes confiáveis.</p><div className="suggestions">{suggestions.map(s => <button key={s.title} className="suggestion" onClick={() => { setQuestion(s.question); composer.current?.focus(); }}><s.icon size={15}/><div><strong>{s.title}</strong><small>{s.text}</small></div><ArrowUpRight size={12}/></button>)}</div></div> : hub.messages.map(m => <div className="message" key={m.id}><div className="message-avatar">{m.role === 'user' ? 'VC' : <Bot size={16}/>}</div><div className="message-content"><strong>{m.role === 'user' ? 'Você' : 'Assistente de conhecimento'}</strong><p className={`message-text ${m.error ? 'message-error' : ''}`} role={m.error ? 'alert' : undefined}>{m.text}</p>{!!m.sources?.length && <div className="sources">{m.sources.map((source, i) => <span className="source-chip" key={`${source}-${i}`}><FileText size={10}/>{source}</span>)}</div>}{(m.requestId || m.responseTime) && <div className="message-meta">{m.requestId && <span>Request ID: {m.requestId}</span>}{m.responseTime && <span>Tempo de resposta: {m.responseTime} ms</span>}</div>}</div></div>)}{hub.chatBusy && <div className="thinking"><Spinner/>Buscando respostas na sua base…</div>}<div ref={bottom}/></div>
      <div className="chat-composer-wrap"><form className="chat-composer" onSubmit={e => { e.preventDefault(); send(); }}><textarea ref={composer} aria-label="Sua pergunta" rows={2} placeholder="Pergunte algo sobre sua base de conhecimento…" value={question} disabled={hub.chatBusy} onChange={e => setQuestion(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}/><div className="composer-bottom"><span><Zap size={11}/>Respostas baseadas na sua base</span><Button type="submit" disabled={!hub.ready || !question.trim() || hub.chatBusy}>{hub.chatBusy ? <Spinner/> : <Send size={12}/>}Enviar</Button></div></form><div className="composer-note"><LockKeyhole size={9}/>Seus dados permanecem na sua API. <span>Enter para enviar · Shift + Enter para nova linha</span></div></div>
    </section><div className="chat-benefits"><div className="chat-benefit"><ShieldCheck size={17}/><div><strong>Respostas com contexto</strong><p>Baseadas no seu conhecimento,<br/>não em suposições.</p></div></div><div className="chat-benefit"><FileText size={17}/><div><strong>Fontes transparentes</strong><p>Saiba de onde vem cada<br/>informação.</p></div></div><div className="chat-benefit"><Settings2 size={17}/><div><strong>Você no controle</strong><p>Ajuste os parâmetros para<br/>refinar seus resultados.</p></div></div></div></div>
    <aside className="chat-side"><section className="panel side-panel"><h2><Settings2 size={15}/>Parâmetros da busca</h2><p>Ajuste como o assistente encontra<br/>informações na sua base.</p><div className="parameter"><div className="parameter-title"><label id="sources-label">Número de fontes (k)</label><output>{k}</output></div><small>Quantos trechos serão consultados.</small><Slider aria-labelledby="sources-label" value={[k]} min={1} max={10} step={1} disabled={hub.chatBusy} onValueChange={v => setK(v[0] ?? 4)}/><div className="slider-limits"><span>1 fonte</span><span>10 fontes</span></div></div><div className="parameter"><div className="parameter-title"><label id="distance-label">Distância máxima</label><output>{distance.toFixed(1)}</output></div><small>Menor distância, maior relevância.</small><Slider aria-labelledby="distance-label" value={[distance]} min={0.1} max={5} step={0.1} disabled={hub.chatBusy} onValueChange={v => setDistance(v[0] ?? 1.2)}/><div className="slider-limits"><span>0.1 · Mais preciso</span><span>5.0 · Mais amplo</span></div></div><button className="parameter-reset" disabled={hub.chatBusy} onClick={() => { setK(4); setDistance(1.2); }}><RotateCcw size={11}/>Restaurar padrões</button></section><div className="retrieval-note"><Sparkles size={15}/><div><strong>Mais contexto. Melhores respostas.</strong><p>O RAG conecta a inteligência artificial aos seus documentos para trazer respostas relevantes e fundamentadas.</p></div></div><section className="panel session-panel"><h3>NESTA SESSÃO</h3><div className="session-row"><span>Perguntas enviadas</span><strong>{hub.messages.filter(m => m.role === 'user').length}</strong></div><div className="session-row"><span>Fontes consultadas</span><strong>{completed.reduce((sum, m) => sum + (m.sources?.length ?? 0), 0)}</strong></div><div className="session-row"><span>Modelo</span><strong className="badge">{hub.health.data?.model || 'Não conectado'}</strong></div></section></aside></div>
  </>;
}
