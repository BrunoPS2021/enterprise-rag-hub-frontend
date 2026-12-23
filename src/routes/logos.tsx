import { createFileRoute } from '@tanstack/react-router';
import { useState } from 'react';
import { Sparkles, WandSparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Field, PageHeading, ImagePreview, ErrorNotice, Spinner } from '@/components/hub-shared';
import { ColorField } from '@/components/visual-fields';
import { ConnectionNotice } from '@/components/hub-shell';
import { useHub } from '@/components/hub-provider';
import { requestApi, readPng, errorMessage } from '@/lib/api';
import { pageHead } from '@/lib/metadata';
export const Route = createFileRoute('/logos')({ head: () => pageHead('Gerador de Logo', 'Dê identidade às suas ideias. Crie logos personalizados com sua API, visualize o resultado e baixe em PNG.'), component: LogosPage });
function LogosPage() {
  const hub = useHub();
  const [brand, setBrand] = useState('');
  const [concept, setConcept] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [primary, setPrimary] = useState('#a78bfa');
  const [secondary, setSecondary] = useState('#38bdf8');
  const [bg, setBg] = useState('#15141c');
  const [transparent, setTransparent] = useState(false);
  const [name, setName] = useState('minha_logo');
  const [generatedName, setGeneratedName] = useState('minha_logo');
  const [generatedTransparent, setGeneratedTransparent] = useState(false);
  const [blob, setBlob] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function generate() {
    setBusy(true); setError(null);
    try { const response = await requestApi(hub.baseUrl, '/visual/logo', { brand_name: brand.trim(), concept: concept.trim(), subtitle: subtitle.trim(), primary_color: primary, secondary_color: secondary, bg_color: bg, transparent_bg: transparent, output_name: name }); setBlob(await readPng(response)); setGeneratedName(name); setGeneratedTransparent(transparent); }
    catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  }
  return <><PageHeading eyebrow="IDEIAS COM IDENTIDADE" title="Gerador de Logo" description="Dê personalidade à sua marca. Do conceito à primeira impressão."/><ConnectionNotice/><div className="studio-layout"><section className="panel"><div className="panel-header"><WandSparkles size={18}/><h2>Conte a história da sua marca</h2><span className="small-tag">CRIATIVIDADE + IA</span></div><form className="form-padding" onSubmit={e => { e.preventDefault(); generate(); }}><fieldset disabled={busy}><Field label="Nome da marca"><input required value={brand} onChange={e => setBrand(e.target.value)} placeholder="Como sua marca se chama?"/></Field><Field label="Conceito" hint="Descreva o segmento, os valores e o estilo que você imagina."><textarea required value={concept} onChange={e => setConcept(e.target.value)} placeholder="Ex.: Uma marca de tecnologia com visual minimalista, transmitindo inovação e confiança…"/></Field><Field label="Subtítulo (opcional)"><input value={subtitle} onChange={e => setSubtitle(e.target.value)} placeholder="Um slogan ou uma mensagem curta"/></Field><div className="form-section-title mt-6">PALETA DE CORES</div><div className="form-grid"><ColorField label="Cor principal" value={primary} onChange={setPrimary}/><ColorField label="Cor secundária" value={secondary} onChange={setSecondary}/><ColorField label="Cor de fundo" value={bg} onChange={setBg}/></div><label className="checkbox-row"><input type="checkbox" checked={transparent} onChange={e => setTransparent(e.target.checked)}/>Fundo transparente</label><Field label="Nome do arquivo"><input required value={name} onChange={e => setName(e.target.value)} placeholder="minha_logo"/></Field><ErrorNotice message={error}/><Button type="submit" className="full-button" disabled={busy || !hub.ready}>{busy ? <Spinner/> : <Sparkles/>}{busy ? 'Gerando logo…' : 'Gerar logo'}</Button></fieldset></form></section><div><ImagePreview blob={blob} busy={busy} name={generatedName} transparent={blob ? generatedTransparent : transparent}/><div className="retrieval-note"><Sparkles size={17}/><div><strong>Uma identidade que é só sua</strong><p>Um bom conceito faz toda a diferença. Experimente descrições detalhadas e uma paleta que represente sua marca.</p></div></div></div></div></>;
}
