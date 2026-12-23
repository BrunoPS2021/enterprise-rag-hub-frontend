import { useEffect, useState, type ReactNode } from 'react';
import { Link, useRouterState } from '@tanstack/react-router';
import { Activity, ArrowUpRight, BarChart3, BookOpen, ChevronRight, CircleHelp, Database, Layers3, Menu, MessageSquare, Settings2, Sparkles, SquarePen, Wifi, WifiOff, X } from 'lucide-react';
import { useHub } from './hub-provider';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { ErrorNotice, Field, Spinner } from './hub-shared';
import { errorMessage } from '@/lib/api';

const navigation = [
  { to: '/', name: 'Chat RAG', icon: MessageSquare, description: 'Converse com sua base' },
  { to: '/base', name: 'Base & Saúde', icon: Database, description: 'Monitore seu conhecimento' },
  { to: '/graficos', name: 'Estúdio de Gráficos', icon: BarChart3, description: 'Dê forma aos seus dados' },
  { to: '/logos', name: 'Gerador de Logo', icon: Sparkles, description: 'Crie sua identidade' },
] as const;
export function HubShell({ children }: { children: ReactNode }) {
  const hub = useHub();
  const pathname = useRouterState({ select: s => s.location.pathname });
  const current = navigation.find(n => n.to === pathname) || navigation[0];
  const [menu, setMenu] = useState(false);
  const [help, setHelp] = useState(false);
  const [url, setUrl] = useState(hub.baseUrl);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { setUrl(hub.baseUrl); }, [hub.baseUrl, hub.configOpen]);
  return <div className="app-shell">
    <aside className={`sidebar ${menu ? 'sidebar-open' : ''}`}>
      <Link to="/" className="brand"><div className="brand-symbol"><Layers3 size={24}/></div><div><strong>Enterprise<span>RAG Hub</span></strong></div><span className="brand-dot"/></Link>
      <div className="workspace"><span className="workspace-icon"><Layers3 size={17}/></span><div><strong>Meu workspace</strong><small>Ambiente de conhecimento</small></div><span className="small-tag">PRO</span></div>
      <div className="nav-caption">WORKSPACE</div>
      <nav aria-label="Navegação principal">{navigation.map(({to, name, icon: Icon}) => <Link key={to} to={to} className={`nav-link ${pathname === to ? 'active' : ''}`} onClick={() => setMenu(false)}><Icon size={19}/><span>{name}</span>{pathname === to && <span className="nav-active-dot"/>}</Link>)}</nav>
      <div className="sidebar-bottom"><div className="knowledge-card"><div className="knowledge-card-icon"><BookOpen size={19}/><Sparkles size={13}/></div><h3>Conhecimento conectado.</h3><p>Suas informações, respostas<br/>mais inteligentes.</p><Link to="/base">Explorar minha base<ArrowUpRight size={14}/></Link></div><button className="sidebar-utility" onClick={() => hub.setConfigOpen(true)}><Settings2 size={18}/>Configurações da API</button><button className="sidebar-utility" onClick={() => setHelp(true)}><CircleHelp size={18}/>Ajuda e documentação<ArrowUpRight size={13}/></button><div className="sidebar-version"><span className="version-dot"/>Enterprise RAG Hub<span>v1.0</span></div></div>
    </aside>
    {menu && <button className="mobile-backdrop" aria-label="Fechar menu" onClick={() => setMenu(false)}/>}
    <div className="main-shell"><header className="topbar"><div className="breadcrumb"><button className="mobile-menu" aria-label={menu ? 'Fechar navegação' : 'Abrir navegação'} onClick={() => setMenu(!menu)}>{menu ? <X size={20}/> : <Menu size={20}/>}</button><span>Workspace</span><ChevronRight size={14}/><strong>{current.name}</strong></div><div className="topbar-actions"><span className={`connection-pill ${hub.connected ? 'online' : ''}`}>{hub.health.isFetching && !hub.health.data ? <Spinner/> : <span className="status-dot"/>}{!hub.ready ? 'Verificando API' : hub.connected ? 'API conectada' : hub.health.isFetching ? 'Conectando API' : 'API desconectada'}</span><span className="topbar-divider"/><button className="icon-button" aria-label="Configurar API" onClick={() => hub.setConfigOpen(true)}><Settings2 size={19}/></button><div className="avatar" title="Workspace pessoal">WS</div></div></header>
      <main className="main-content">{children}</main><footer className="app-footer"><span>Enterprise RAG Hub <span className="footer-separator">/</span> Inteligência que conecta.</span><span><span className="version-dot"/>Workspace privado</span></footer>
    </div>
    <Dialog open={hub.configOpen} onOpenChange={hub.setConfigOpen}><DialogContent className="rounded-xl max-w-[min(480px,calc(100%-32px))]"><div className="modal-icon"><Settings2/></div><DialogTitle>Configurações da API</DialogTitle><DialogDescription>Conecte seu workspace a um servidor FastAPI. A URL ficará salva neste navegador.</DialogDescription><form onSubmit={e => { e.preventDefault(); try { hub.saveUrl(url); setError(null); } catch (err) { setError(errorMessage(err)); } }}><Field label="URL base da API"><input type="url" required value={url} onChange={e => setUrl(e.target.value)} placeholder="https://sua-api.exemplo.com"/></Field><div className="info-box">Para acessar pela web, use uma URL HTTPS pública. O servidor deve permitir CORS para este site e expor X-Request-ID e X-Response-Time-Ms. localhost aponta para o dispositivo de quem está usando.</div><ErrorNotice message={error}/><div className="form-actions"><Button type="button" variant="outline" onClick={() => hub.setConfigOpen(false)}>Cancelar</Button><Button type="submit">Salvar conexão</Button></div></form></DialogContent></Dialog>
    <Dialog open={help} onOpenChange={setHelp}><DialogContent className="rounded-xl"><DialogTitle>Seu conhecimento, em um só lugar</DialogTitle><DialogDescription>Como usar o Enterprise RAG Hub</DialogDescription><div className="help-list">{navigation.map(n => <div key={n.name}><n.icon size={21}/><div><strong>{n.name}</strong><p>{n.description}</p></div></div>)}</div><div className="info-box">Comece configurando a URL da sua API. A base e os modelos são administrados pelo seu servidor FastAPI. Não há dados de demonstração neste workspace.</div><a className="documentation-link" href={`${hub.baseUrl}/docs`} target="_blank" rel="noreferrer">Abrir documentação da API<ArrowUpRight size={15}/></a></DialogContent></Dialog>
  </div>;
}
export function ConnectionNotice() {
  const hub = useHub();
  if (!hub.ready || hub.health.isFetching && !hub.health.isError || hub.connected) return null;
  return <div className="connection-notice"><div className="connection-notice-icon"><WifiOff size={18}/></div><div><strong>{hub.health.isError ? 'Sua API ainda não está conectada' : 'A API precisa de atenção'}</strong><p>{hub.health.isError ? 'Configure a conexão para conversar com sua base e acessar todos os recursos.' : `Status informado pelo servidor: ${hub.health.data?.status || 'desconhecido'}. Verifique a saúde da base.`}</p></div><Button variant="outline" size="sm" onClick={() => hub.setConfigOpen(true)}><Wifi size={14}/>Configurar API<ArrowUpRight size={13}/></Button></div>;
}
