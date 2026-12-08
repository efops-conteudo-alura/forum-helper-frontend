// Funções puras da seção "Indicadores do time" (dados de GET /indicadores-time).

// Uma cor por medida, a mesma no cartão e no gráfico. Os passos do tema escuro são próprios
// (os do claro ficam claros demais sobre o fundo escuro); os dois conjuntos passaram no
// validador de paleta (faixa de luminosidade, separação para daltonismo, contraste).
export const CORES_INDICADORES = {
  light: { respondidos: '#00C86F', cobertura: '#7B71FF', sla: '#FF8C2A' },
  dark: { respondidos: '#00B865', cobertura: '#8C83FF', sla: '#EB7A1A' },
};

const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** '2026-11' vira 'nov/26'. */
export function rotuloMes(periodo) {
  const [ano, mes] = String(periodo || '').split('-');
  const nome = MESES[Number(mes) - 1];
  return nome && ano ? `${nome}/${ano.slice(2)}` : String(periodo || '');
}

/** O mês de hoje no formato do BI ('2026-12'). */
export function mesCorrente(hoje = new Date()) {
  return `${hoje.getFullYear()}-${String(hoje.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * O mês que os cartões mostram: o último mês fechado. O mês corrente fica fora porque a
 * cobertura dele ainda sobe (os tópicos seguem sendo respondidos). Sem mês fechado, o último.
 */
export function mesDeReferencia(meses, hoje = new Date()) {
  if (!Array.isArray(meses) || meses.length === 0) return null;
  const atual = mesCorrente(hoje);
  const fechados = meses.filter((m) => m.periodo < atual);
  return fechados.length > 0 ? fechados[fechados.length - 1] : meses[meses.length - 1];
}

const vazio = (v) => v === null || v === undefined || Number.isNaN(Number(v));

export function formatInteiro(v) {
  return vazio(v) ? '—' : Math.round(Number(v)).toLocaleString('pt-BR');
}

export function formatPct(v) {
  return vazio(v)
    ? '—'
    : `${Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

/** Horas com uma casa; de 48 h em diante, em dias (como no Content BI). */
export function formatHoras(v) {
  if (vazio(v)) return '—';
  const n = Number(v);
  const casas = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
  return n < 48 ? `${n.toLocaleString('pt-BR', casas)} h` : `${(n / 24).toLocaleString('pt-BR', casas)} d`;
}
