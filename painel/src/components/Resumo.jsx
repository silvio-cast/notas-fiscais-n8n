import { brl } from '../utils.js';

export default function Resumo({ r }) {
  return (
    <section className="cards">
      <div className="card"><span>Total do mês</span><b>{brl(r.total)}</b></div>
      <div className="card"><span>Compras</span><b>{brl(r.compras)}</b></div>
      <div className="card"><span>Faturas</span><b>{brl(r.faturas)}</b></div>
      <div className={`card ${r.qtdAPagar ? 'destaque' : ''}`}>
        <span>A pagar</span>
        <b>{brl(r.aPagar)}</b>
        <small>{r.qtdAPagar ? `${r.qtdAPagar} ${r.qtdAPagar === 1 ? 'fatura' : 'faturas'}${r.vencidas ? ` · ${r.vencidas} vencida${r.vencidas > 1 ? 's' : ''}` : ''}` : 'nada pendente'}</small>
      </div>
    </section>
  );
}
