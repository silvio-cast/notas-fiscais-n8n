// Comunicação com os webhooks do n8n (via /api → /webhook)
const MOCK = import.meta.env.VITE_MOCK === '1';

export async function buscarNotas() {
  const url = MOCK ? '/mock-notas.json' : '/api/notas';
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error(`Não consegui ler as notas (HTTP ${r.status}). O fluxo "Painel de notas – API" está publicado no n8n?`);
  const json = await r.json();
  return json.dados ?? json; // a API devolve { dados, lidoEm }; o mock pode ser o JSON puro
}

async function enviar(caminho, corpo) {
  if (MOCK) return { ok: true };
  const r = await fetch(caminho, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(corpo),
  });
  if (!r.ok) throw new Error(`Não consegui salvar (HTTP ${r.status}). O fluxo "Painel de notas – API" está publicado no n8n?`);
  return r.json();
}

export const marcarPagamento = (nota, pago) => enviar('/api/notas/pagar', { nota, pago });
export const ignorarNota = (nota, ignorar) => enviar('/api/notas/acao', { acao: 'ignorar', nota, ignorar });
export const juntarNotas = (manter, remover) => enviar('/api/notas/acao', { acao: 'juntar', manter, remover });
