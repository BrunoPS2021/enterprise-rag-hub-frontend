import { createFileRoute, Link } from '@tanstack/react-router';
import { useState } from 'react';
import { BarChart3, List, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { Field, PageHeading, ImagePreview, ErrorNotice, Spinner } from '@/components/hub-shared';
import { ColorField } from '@/components/visual-fields';
import { ConnectionNotice } from '@/components/hub-shell';
import { useHub } from '@/components/hub-provider';
import { requestApi, parseChartData, readPng, errorMessage } from '@/lib/api';
import { pageHead } from '@/lib/metadata';
export const Route = createFileRoute('/graficos')({ validateSearch: (search: Record<string, unknown>): { modo?: string } => typeof search['modo'] === 'string' ? { modo: search['modo'] } : {}, head: () => pageHead('Estúdio de Gráficos', 'Transforme dados e prompts em gráficos PNG. Personalize o estilo, visualize e baixe o resultado gerado pela sua API.'), component: ChartsPage });
function ChartsPage() {
  const hub = useHub();
  const fromPrompt = Route.useSearch().modo === 'prompt';
  const [labels, setLabels] = useState('');
  const [values, setValues] = useState('');
  const [prompt, setPrompt] = useState('');
  const [name, setName] = useState('meu_grafico');
  const [generatedName, setGeneratedName] = useState('meu_grafico');
  const [type, setType] = useState('bar');
  const [title, setTitle] = useState('');
  const [xlabel, setXlabel] = useState('');
  const [ylabel, setYlabel] = useState('');
  const [primary, setPrimary] = useState('#a78bfa');
  const [bg, setBg] = useState('#15141c');
  const [panel, setPanel] = useState('#1c1b24');
  const [text, setText] = useState('#eeeef2');
  const [gridColor, setGridColor] = useState('#383642');
  const [grid, setGrid] = useState(true);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function generate() {
    setError(null);
    let data;
    try {
      data = parseChartData(labels, values, fromPrompt);
      if (fromPrompt && !prompt.trim()) throw new Error('Descreva o gráfico que deseja criar.');
      if (type === 'pie' && 'values' in data && data.values && (data.values.some(v => v < 0) || data.values.every(v => v === 0))) throw new Error('Um gráfico de pizza precisa de valores não negativos e ao menos um valor maior que zero.');
    } catch (err) { setError(errorMessage(err)); return; }
    setBusy(true);
    const style = { chart_type: type, title, xlabel, ylabel, primary_color: primary, bg_color: bg, panel_color: panel, text_color: text, grid_color: gridColor, show_grid: grid };
    try { const response = await requestApi(hub.baseUrl, fromPrompt ? '/visual/chart/from-prompt' : '/visual/chart', { ...data, ...(fromPrompt ? { prompt: prompt.trim() } : {}), output_name: name, style }); setBlob(await readPng(response)); setGeneratedName(name); }
    catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  }
  return <><PageHeading eyebrow="DADOS QUE CONTAM HISTÓRIAS" title="Estúdio de Gráficos" description="Transforme números e ideias em visualizações que fazem sentido."/><ConnectionNotice/><div className="studio-layout"><section className="panel"><div className="form-tabs" aria-label="Modo de criação"><Link to="/graficos" search={{}} className={!fromPrompt ? 'active' : ''}><List size={15}/>Dados manuais</Link><Link to="/graficos" search={{ modo: 'prompt' }} className={fromPrompt ? 'active' : ''}><Sparkles size={15}/>Por prompt</Link></div><form className="form-padding" onSubmit={e => { e.preventDefault(); generate(); }}><fieldset disabled={busy}>
    {fromPrompt && <Field label="Descreva seu gráfico" hint="Diga o que deseja visualizar e como os dados devem ser apresentados."><textarea required value={prompt} onChange={e => setPrompt(e.target.value)} placeholder="Ex.: Crie um gráfico de barras comparando as vendas por trimestre…"/></Field>}
    <div className="form-section-title">{fromPrompt ? 'DADOS DE APOIO (OPCIONAL)' : 'SEUS DADOS'}</div><Field label={`Rótulos${fromPrompt ? ' (opcional)' : ''}`} hint="Separe os rótulos por vírgula."><input value={labels} required={!fromPrompt} onChange={e => setLabels(e.target.value)} placeholder="Janeiro, Fevereiro, Março"/></Field><Field label={`Valores${fromPrompt ? ' (opcional)' : ''}`} hint="Um valor por rótulo. Separe por vírgula e use ponto para decimais."><input value={values} required={!fromPrompt} onChange={e => setValues(e.target.value)} placeholder="120, 180, 240"/></Field>
    <div className="form-section-title mt-6">ESTILO E APARÊNCIA</div><div className="form-grid"><Field label="Tipo de gráfico"><Select value={type} onValueChange={setType} disabled={busy}><SelectTrigger aria-label="Tipo de gráfico"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="bar">Barras</SelectItem><SelectItem value="line">Linhas</SelectItem><SelectItem value="pie">Pizza</SelectItem><SelectItem value="scatter">Dispersão</SelectItem><SelectItem value="area">Área</SelectItem><SelectItem value="barh">Barras horizontais</SelectItem></SelectContent></Select></Field><Field label="Título"><input value={title} onChange={e => setTitle(e.target.value)} placeholder="Título do gráfico"/></Field><Field label="Eixo X"><input value={xlabel} onChange={e => setXlabel(e.target.value)} placeholder="Ex.: Período"/></Field><Field label="Eixo Y"><input value={ylabel} onChange={e => setYlabel(e.target.value)} placeholder="Ex.: Vendas"/></Field></div>
    <div className="form-grid"><ColorField label="Cor principal" value={primary} onChange={setPrimary}/><ColorField label="Fundo" value={bg} onChange={setBg}/><ColorField label="Painel" value={panel} onChange={setPanel}/><ColorField label="Texto" value={text} onChange={setText}/><ColorField label="Grade" value={gridColor} onChange={setGridColor}/></div><label className="checkbox-row"><input type="checkbox" checked={grid} onChange={e => setGrid(e.target.checked)}/>Exibir linhas de grade</label><Field label="Nome do arquivo"><input value={name} required onChange={e => setName(e.target.value)} placeholder="meu_grafico"/></Field><ErrorNotice message={error}/><Button type="submit" className="full-button" disabled={busy || !hub.ready}>{busy ? <Spinner/> : <BarChart3/>}{busy ? 'Gerando gráfico…' : 'Gerar gráfico'}</Button></fieldset></form></section><div><ImagePreview blob={blob} busy={busy} name={generatedName}/><div className="retrieval-note"><Sparkles size={17}/><div><strong>Uma nova perspectiva para seus dados</strong><p>Personalize cores e títulos para criar gráficos alinhados à sua marca. Todas as imagens são geradas pela sua API FastAPI.</p></div></div></div></div></>;
}
