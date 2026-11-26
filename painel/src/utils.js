export const MESES = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
export const MESES_CURTOS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export const brl = (v) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const dataBR = (iso) => (iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10).split('-').reverse().join('/') : '—');
export const hojeISO = () => new Date().toLocaleDateString('sv-SE');

// Link do arquivo no Drive (o JSON guarda o link ou só o ID)
export const linkDrive = (arquivo) => {
  if (!arquivo) return null;
  return /^https?:\/\//.test(arquivo) ? arquivo : `https://drive.google.com/file/d/${arquivo}/view`;
};

// Situação de uma nota: paga, a pagar, vencida ou sem status (notas antigas)
export const situacao = (n) => {
  if (n.pago === true) return 'paga';
  if (n.pago === false) return n.vencimento && n.vencimento < hojeISO() ? 'vencida' : 'a-pagar';
  return 'sem-status';
};

// Junta as linhas (um produto por linha) em notas
export function agruparNotas(linhas = []) {
  const mapa = new Map();
  for (const l of linhas) {
    const id = l.nota || `${l.emitente}|${l.data}|${l.arquivo}`;
    if (!mapa.has(id)) {
      mapa.set(id, {
        id, emitente: l.emitente || 'Emitente não informado', data: l.data, arquivo: l.arquivo,
        categoria: l.categoria || 'compra', vencimento: l.vencimento || '', pago: l.pago, pagoEm: l.pagoEm,
        ignorada: !!l.ignorado, juntadaEm: l.juntadaEm || null,
        itens: [], total: 0,
      });
    }
    const n = mapa.get(id);
    n.itens.push({ produto: l.produto, valor: Number(l.valor) || 0 });
    n.total += Number(l.valor) || 0;
  }
  return [...mapa.values()].sort((a, b) => String(b.data).localeCompare(String(a.data)));
}

// Totais de um conjunto de notas
export function resumir(notas) {
  const r = { total: 0, compras: 0, faturas: 0, aPagar: 0, qtdAPagar: 0, vencidas: 0, pagas: 0 };
  for (const n of notas) {
    r.total += n.total;
    if (n.categoria === 'fatura') r.faturas += n.total; else r.compras += n.total;
    const s = situacao(n);
    if (s === 'a-pagar' || s === 'vencida') { r.aPagar += n.total; r.qtdAPagar++; }
    if (s === 'vencida') r.vencidas++;
    if (s === 'paga') r.pagas += n.total;
  }
  return r;
}
