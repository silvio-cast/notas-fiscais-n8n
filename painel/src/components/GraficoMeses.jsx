import { MESES_CURTOS, brl } from '../utils.js';

// 12 barras do ano: total de cada mês (compras + faturas). Clique numa barra para abrir o mês.
export default function GraficoMeses({ notasDoAno, mes, onMes }) {
  const totais = MESES_CURTOS.map((_, i) => {
    const m = String(i + 1).padStart(2, '0');
    const notas = notasDoAno[m] || [];
    return { m, total: notas.reduce((s, n) => s + n.total, 0), tem: notas.length > 0 };
  });
  const maior = Math.max(1, ...totais.map((t) => t.total));
  return (
    <section className="grafico" aria-label="Total por mês">
      {totais.map((t, i) => (
        <button key={t.m} className={`barra ${t.m === mes ? 'atual' : ''}`} disabled={!t.tem} onClick={() => onMes(t.m)} title={`${MESES_CURTOS[i]}: ${brl(t.total)}`}>
          <span className="valor">{t.tem ? brl(t.total).replace(',00', '') : ''}</span>
          <span className="coluna">{t.total > 0 && <span style={{ height: `${Math.max(4, (t.total / maior) * 100)}%` }} />}</span>
          <span className="rotulo">{MESES_CURTOS[i]}</span>
        </button>
      ))}
    </section>
  );
}
