import { describe, expect, it, vi, afterEach } from 'vitest';
import { askPayload, normalizeUrl, parseChartData, requestApi, readPng } from '@/lib/api';
afterEach(() => vi.unstubAllGlobals());
describe('Regras do Chat RAG', () => {
  it('envia os padrões exigidos', () => expect(askPayload(' pergunta ')).toEqual({ question: 'pergunta', k: 4, max_distance: 1.2 }));
  it('aceita os limites de k', () => { expect(askPayload('Q', 1).k).toBe(1); expect(askPayload('Q', 10).k).toBe(10); expect(() => askPayload('Q', 0)).toThrow(); expect(() => askPayload('Q', 11)).toThrow(); });
  it('aceita os limites de distância', () => { expect(askPayload('Q', 4, .1).max_distance).toBe(.1); expect(askPayload('Q', 4, 5).max_distance).toBe(5); expect(() => askPayload('Q', 4, .09)).toThrow(); expect(() => askPayload('Q', 4, 5.1)).toThrow(); });
});
describe('Dados e conexão', () => {
  it('normaliza a URL configurada e recusa protocolos inválidos', () => { expect(normalizeUrl(' https://api.example.com/ ')).toBe('https://api.example.com'); expect(() => normalizeUrl('javascript:alert(1)')).toThrow(); });
  it('converte rótulos e valores sem inventar dados', () => { expect(parseChartData('A, B', '1,2.5')).toEqual({ labels: ['A', 'B'], values: [1, 2.5] }); expect(() => parseChartData('A,B', '1')).toThrow(); expect(() => parseChartData('A', 'x')).toThrow(); expect(parseChartData('', '', true)).toEqual({}); });
  it('envia reset exatamente como solicitado', async () => { const fetcher = vi.fn().mockResolvedValue(new Response('{}')); vi.stubGlobal('fetch', fetcher); await requestApi('https://api.example.com', '/ingest', { reset: true }); expect(fetcher).toHaveBeenCalledWith('https://api.example.com/ingest', expect.objectContaining({ method: 'POST', body: '{"reset":true}' })); });
  it.each([422, 502, 503, 504, 500])('mostra os detalhes de erros HTTP %i', async status => { vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ detail: 'Detalhe do servidor' }), { status }))); await expect(requestApi('https://api.example.com', '/ask', {})).rejects.toThrow('Detalhe do servidor'); });
  it('recusa arquivos que não sejam PNG', async () => { await expect(readPng(new Response('não é PNG'))).rejects.toThrow('PNG válida'); });
});
