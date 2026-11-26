import { useState } from 'react';
import { brl, dataBR, linkDrive, situacao } from '../utils.js';

const SELO = {
  paga: { texto: 'Paga', cls: 'ok' },
  'a-pagar': { texto: 'A pagar', cls: 'aviso' },
  vencida: { texto: 'Vencida', cls: 'ruim' },
  'sem-status': { texto: 'Sem status', cls: 'neutro' },
};

function Nota({ n, outras, salvando, acoes }) {
  const [juntando, setJuntando] = useState(false);
  const [escolhida, setEscolhida] = useState('');
  const s = situacao(n);
  const link = linkDrive(n.arquivo);
  const ocupado = salvando === n.id;

  const confirmarJuntar = () => {
    const outra = outras.find((o) => o.id === escolhida);
    if (!outra) return;
    if (!window.confirm(`Juntar com "${outra.emitente}" (${brl(outra.total)}, emitida em ${dataBR(outra.data)})?\n\nEsta nota fica; a outra vira cópia ignorada. Se a outra estava paga, o pagamento passa para esta.`)) return;
    setJuntando(false);
    acoes.juntar(n, outra);
  };

  return (
    <article className={`nota ${n.ignorada ? 'ignorada' : s}`}>
      <div className="nota-topo">
        <div>
          <h3>{n.emitente}</h3>
          <p className="meta">
            <span className={`tag ${n.categoria}`}>{n.categoria === 'fatura' ? 'Fatura' : 'Compra'}</span>
            Emitida em {dataBR(n.data)}
            {n.vencimento && <> · vence em <b>{dataBR(n.vencimento)}</b></>}
            {n.pagoEm && <> · paga em {dataBR(n.pagoEm)}</>}
          </p>
        </div>
        <div className="nota-total">
          <b>{brl(n.total)}</b>
          {n.ignorada
            ? <span className="selo neutro">{n.juntadaEm ? 'Juntada' : 'Ignorada'}</span>
            : <span className={`selo ${SELO[s].cls}`}>{SELO[s].texto}</span>}
        </div>
      </div>
      <ul className="itens">
        {n.itens.map((i, k) => (
          <li key={k}><span>{i.produto}</span><span>{brl(i.valor)}</span></li>
        ))}
      </ul>

      {juntando && (
        <div className="juntar">
          <span>Juntar com:</span>
          <select value={escolhida} onChange={(e) => setEscolhida(e.target.value)}>
            <option value="">Escolha a nota repetida…</option>
            {outras.map((o) => (
              <option key={o.id} value={o.id}>{o.emitente} · {brl(o.total)} · emitida {dataBR(o.data)}</option>
            ))}
          </select>
          <button className="botao" disabled={!escolhida} onClick={confirmarJuntar}>Juntar</button>
          <button className="link" onClick={() => setJuntando(false)}>Cancelar</button>
        </div>
      )}

      <div className="nota-acoes">
        {link && <a href={link} target="_blank" rel="noreferrer">Abrir no Drive</a>}
        {!n.ignorada && outras.length > 0 && !juntando && (
          <button className="link" disabled={ocupado} onClick={() => setJuntando(true)}>Juntar com…</button>
        )}
        <button className="link" disabled={ocupado} onClick={() => acoes.ignorar(n)}>{n.ignorada ? 'Restaurar' : 'Ignorar'}</button>
        {!n.ignorada && (
          <button className={s === 'paga' ? 'botao-sec' : 'botao'} disabled={ocupado} onClick={() => acoes.pagamento(n)}>
            {ocupado ? 'Salvando…' : s === 'paga' ? 'Desmarcar pagamento' : 'Marcar como paga'}
          </button>
        )}
      </div>
    </article>
  );
}

export default function ListaNotas({ notas, notasDoMes, salvando, acoes }) {
  if (!notas.length) return <div className="aviso">Nenhuma nota com esse filtro neste mês.</div>;
  return (
    <section className="lista">
      {notas.map((n) => (
        <Nota key={n.id} n={n} outras={notasDoMes.filter((o) => o.id !== n.id)} salvando={salvando} acoes={acoes} />
      ))}
    </section>
  );
}
