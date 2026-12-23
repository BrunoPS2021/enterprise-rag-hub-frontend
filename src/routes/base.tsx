import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { Activity, Cpu, Database, HardDrive, RefreshCw, RotateCcw, ShieldAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { PageHeading, ErrorNotice, Spinner } from '@/components/hub-shared';
import { ConnectionNotice } from '@/components/hub-shell';
import { useHub } from '@/components/hub-provider';
import { errorMessage, requestApi } from '@/lib/api';
import { pageHead } from '@/lib/metadata';
export const Route = createFileRoute('/base')({ head: () => pageHead('Base & Saúde', 'Monitore o status da sua API, os documentos indexados e a saúde da base de conhecimento. Reindexe com segurança.'), component: BasePage });
function BasePage() {
  const hub = useHub();
  const [reset, setReset] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  async function ingest() {
    setConfirm(false); setBusy(true); setError(null); setResult(null);
    try {
      const response = await requestApi(hub.baseUrl, '/ingest', { reset });
      const data: unknown = await response.json();
      setResult(`Reindexação concluída. ${data && typeof data === 'object' && 'detail' in data && typeof data.detail === 'string' ? data.detail : JSON.stringify(data)}`);
      await Promise.all([hub.health.refetch(), hub.metrics.refetch()]);
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  }
  const health = hub.health.isError ? undefined : hub.health.data;
  const metrics = hub.metrics.isError ? undefined : hub.metrics.data;
  const refreshing = hub.health.isFetching || hub.metrics.isFetching;
  const stats = [{ label: 'Status da API', value: health?.status, icon: Activity, note: 'Saúde do serviço FastAPI' }, { label: 'Trechos indexados', value: metrics?.chunks_indexed?.toLocaleString('pt-BR'), icon: Database, note: 'Conhecimento pronto para consulta' }, { label: 'Banco vetorial', value: metrics?.vector_db, icon: HardDrive, note: 'Armazenamento dos embeddings' }, { label: 'Provedor de IA', value: metrics?.llm_provider, icon: Cpu, note: 'Inteligência por trás das respostas' }];
  return <><PageHeading eyebrow="CONHECIMENTO BEM CUIDADO" title="Base & Saúde" description="Acompanhe sua infraestrutura e mantenha sua base atualizada." action={<Button variant="outline" disabled={!hub.ready || refreshing} onClick={() => Promise.all([hub.health.refetch(), hub.metrics.refetch()])}>{refreshing ? <Spinner/> : <RefreshCw/>}Atualizar status</Button>}/><ConnectionNotice/><div className="stats-grid">{stats.map(s => <section className="panel stat-card" key={s.label}><div className="stat-top"><span>{s.label}</span><s.icon size={17}/></div><div className={`stat-value ${s.label === 'Status da API' && hub.connected ? 'text-success' : ''}`}>{refreshing && !s.value ? <Spinner/> : s.value ?? '—'}</div><small>{s.value === undefined && !refreshing ? 'Aguardando conexão' : s.note}</small></section>)}</div>
  <div className="health-layout"><section className="panel"><div className="panel-header"><Activity size={17}/><h2>Detalhes do ambiente</h2><span className="small-tag">GET /health</span></div><div className="form-padding">{[['Status', health?.status], ['Modelo', health?.model], ['Diretório de dados', health?.data_dir], ['Persistência Chroma', health?.chroma_persist_dir], ['Status das métricas', metrics?.status]].map(([label, value]) => <div className="detail-row" key={label}><span>{label}</span><code>{value || '—'}</code></div>)}<div className="info-box">Os indicadores são atualizados automaticamente a cada 30 segundos e refletem os dados retornados pela sua API.</div><ErrorNotice message={hub.health.isError ? errorMessage(hub.health.error) : hub.metrics.isError ? errorMessage(hub.metrics.error) : null}/></div></section>
  <section className="panel"><div className="panel-header"><RotateCcw size={17}/><h2>Reindexar base de conhecimento</h2></div><div className="form-padding"><p className="reindex-description">Atualize o índice para incluir alterações nos seus documentos e manter as respostas relevantes.</p><label className="checkbox-row"><input type="checkbox" checked={reset} disabled={busy} onChange={e => setReset(e.target.checked)}/>Limpar o índice antes de reindexar (reset)</label>{reset && <div className="warning-box">Atenção: o índice atual será removido e reconstruído. A operação exigirá sua confirmação.</div>}<Button className="full-button" disabled={!hub.ready || busy} onClick={() => reset ? setConfirm(true) : ingest()}>{busy ? <Spinner/> : <RotateCcw/>}{busy ? 'Reindexando base…' : 'Reindexar Base'}</Button><ErrorNotice message={error}/>{result && <div className="success-notice" role="status">{result}</div>}<p className="reindex-description mt-5 text-[10px]">A reindexação pode levar alguns minutos, dependendo do volume de documentos.</p></div></section></div>
  <Dialog open={confirm} onOpenChange={setConfirm}><DialogContent className="rounded-xl"><div className="modal-icon text-warning"><ShieldAlert/></div><DialogTitle>Limpar e reconstruir o índice?</DialogTitle><DialogDescription>Todos os trechos do índice atual serão removidos. Seus documentos originais não são alterados por este painel, mas o comportamento final depende da sua API. Confirme apenas se deseja enviar reset: true.</DialogDescription><div className="form-actions"><Button variant="outline" onClick={() => setConfirm(false)}>Cancelar</Button><Button variant="destructive" onClick={ingest}>Confirmar reindexação</Button></div></DialogContent></Dialog></>;
}
