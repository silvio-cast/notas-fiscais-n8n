import { useEffect, useMemo, useState } from 'react';
import { buscarNotas, ignorarNota, juntarNotas, marcarPagamento } from './api.js';
import { MESES, agruparNotas, resumir, situacao } from './utils.js';
import Resumo from './components/Resumo.jsx';
import GraficoMeses from './components/GraficoMeses.jsx';
import ListaNotas from './components/ListaNotas.jsx';

const FILTROS = [
  { id: 'todas', nome: 'Todas' },
  { id: 'a-pagar', nome: 'A pagar' },
  { id: 'pagas', nome: 'Pagas' },
];

export default function App() {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [ano, setAno] = useState(null);
  const [mes, setMes] = useState(null);
  const [filtro, setFiltro] = useState('todas');
  const [busca, setBusca] = useState('');
  const [mostrarIgnoradas, setMostrarIgnoradas] = useState(false);
  const [salvando, setSalvando] = useState(null);

  const carregar = async () => {
    try {
      setErro('');
      setDados(await buscarNotas());
    } catch (e) {
      setErro(e.message);
    }
  };
  useEffect(() => { carregar(); }, []);

  const anos = useMemo(() => Object.keys(dados || {}).sort().reverse(), [dados]);

  // Abre no ano e mês mais recentes que têm notas
  useEffect(() => {
    if (!dados || ano) return;
    const a = anos[0];
    if (!a) return;
    setAno(a);
    setMes(Object.keys(dados[a]).sort().at(-1));
  }, [dados, anos, ano]);

  // Todas as notas do ano (inclusive ignoradas) e só as ativas (para totais e gráfico)
  const todasDoAno = useMemo(() => {
    const porMes = {};
    for (const [m, linhas] of Object.entries(dados?.[ano] || {})) porMes[m] = agruparNotas(linhas);
    return porMes;
  }, [dados, ano]);
  const ativasDoAno = useMemo(() => Object.fromEntries(Object.entries(todasDoAno).map(([m, ns]) => [m, ns.filter((n) => !n.ignorada)])), [todasDoAno]);

  const ativasDoMes = ativasDoAno[mes] || [];
  const ignoradasDoMes = (todasDoAno[mes] || []).filter((n) => n.ignorada);
  const visiveis = (mostrarIgnoradas ? [...ativasDoMes, ...ignoradasDoMes] : ativasDoMes).filter((n) => {
    const s = situacao(n);
    if (!n.ignorada && filtro === 'a-pagar' && !(s === 'a-pagar' || s === 'vencida')) return false;
    if (!n.ignorada && filtro === 'pagas' && s !== 'paga') return false;
    if (busca) {
      const q = busca.toLowerCase();
      return n.emitente.toLowerCase().includes(q) || n.itens.some((i) => String(i.produto).toLowerCase().includes(q));
    }
    return true;
  });

  // Executa uma ação no n8n e recarrega as notas
  const executar = async (id, acao) => {
    setSalvando(id);
    try {
      await acao();
      await carregar();
    } catch (e) {
      alert(e.message);
    } finally {
      setSalvando(null);
    }
  };
  const acoes = {
    pagamento: (n) => executar(n.id, () => marcarPagamento(n.id, situacao(n) !== 'paga')),
    ignorar: (n) => executar(n.id, () => ignorarNota(n.id, !n.ignorada)),
    juntar: (manter, remover) => executar(manter.id, () => juntarNotas(manter.id, remover.id)),
  };

  return (
    <div className="pagina">
      <header className="topo">
        <div>
          <h1>Painel de Notas</h1>
          <p className="sub">Notas fiscais e faturas que chegaram por e-mail</p>
        </div>
        <div className="topo-acoes">
          {anos.length > 0 && (
            <select value={ano || ''} onChange={(e) => { setAno(e.target.value); setMes(Object.keys(dados[e.target.value]).sort().at(-1)); }} aria-label="Ano">
              {anos.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          )}
          <button className="botao-sec" onClick={carregar}>Atualizar</button>
        </div>
      </header>

      {erro && <div className="aviso erro">{erro}</div>}
      {!erro && !dados && <div className="aviso">Carregando…</div>}
      {dados && anos.length === 0 && <div className="aviso">Nenhuma nota ainda. Assim que a automação processar a primeira, ela aparece aqui.</div>}

      {ano && (
        <>
          <GraficoMeses notasDoAno={ativasDoAno} mes={mes} onMes={setMes} />

          <section className="cabecalho-mes">
            <h2>{MESES[Number(mes) - 1]} de {ano}</h2>
            <div className="filtros">
              {FILTROS.map((f) => (
                <button key={f.id} className={`pilula ${filtro === f.id ? 'ativa' : ''}`} onClick={() => setFiltro(f.id)}>{f.nome}</button>
              ))}
              <input type="search" placeholder="Buscar emitente ou produto" value={busca} onChange={(e) => setBusca(e.target.value)} />
            </div>
          </section>

          <Resumo r={resumir(ativasDoMes)} />
          {ignoradasDoMes.length > 0 && (
            <label className="mostrar-ignoradas">
              <input type="checkbox" checked={mostrarIgnoradas} onChange={(e) => setMostrarIgnoradas(e.target.checked)} />
              Mostrar ignoradas ({ignoradasDoMes.length})
            </label>
          )}
          <ListaNotas notas={visiveis} notasDoMes={ativasDoMes} salvando={salvando} acoes={acoes} />
        </>
      )}
    </div>
  );
}
