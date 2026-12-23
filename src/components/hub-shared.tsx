import { useEffect, useState, type ReactNode } from 'react';
import { AlertCircle, Download, ImageIcon, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { downloadPng, errorMessage } from '@/lib/api';

export function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: ReactNode }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}
export function ErrorNotice({ message }: { message: string | null }) { return message ? <div className="error-notice" role="alert"><AlertCircle size={17} className="shrink-0"/><span>{message}</span></div> : null; }
export function Spinner() { return <Loader2 size={16} className="animate-spin" aria-label="Carregando"/>; }
export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) { return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>; }
export function ImagePreview({ blob, busy, name, transparent = false }: { blob: Blob | null; busy: boolean; name: string; transparent?: boolean }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { if (!blob) { setUrl(''); return; } const next = URL.createObjectURL(blob); setUrl(next); return () => URL.revokeObjectURL(next); }, [blob]);
  return <section className="panel preview-panel"><div className="panel-header"><h2>Prévia da imagem</h2><span className="small-tag">PNG</span></div><div className={`preview-canvas ${transparent ? 'checkerboard' : ''}`}>
    {busy ? <div className="preview-empty"><Spinner/><p>Transformando suas ideias…</p><small>Aguarde a resposta da sua API.</small></div> : url ? <img src={url} alt="Imagem PNG gerada pela API"/> : <div className="preview-empty"><div className="preview-icon"><ImageIcon size={30}/></div><h3>Sua criação começa aqui</h3><p>Preencha os campos e gere uma imagem.<br/>O resultado aparecerá neste espaço.</p><span><Sparkles size={13}/> Criado com a sua API</span></div>}
  </div><div className="preview-footer"><span>{blob ? 'Imagem pronta para baixar' : 'Nenhuma imagem gerada'}</span><Button variant="outline" disabled={!blob || busy} onClick={() => { if (blob) downloadPng(blob, name).catch(e => setError(errorMessage(e))); }}><Download/>Baixar PNG</Button></div><ErrorNotice message={error}/></section>;
}
