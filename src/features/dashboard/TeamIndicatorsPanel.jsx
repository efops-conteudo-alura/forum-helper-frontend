import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chart } from 'chart.js';

import { fetchTeamIndicators } from '../../api/apiService';
import { getThemeColors } from './helpers';
import {
  CORES_INDICADORES,
  formatHoras,
  formatInteiro,
  formatPct,
  mesCorrente,
  mesDeReferencia,
  rotuloMes,
} from './indicadores';

// Os controladores e escalas do Chart.js são registrados em DashboardView.jsx, que importa este arquivo.

/** Muda de valor quando o tema (classe dark-mode no body) troca, para os gráficos redesenharem. */
function useTema() {
  const [escuro, setEscuro] = useState(() => document.body.classList.contains('dark-mode'));
  useEffect(() => {
    const observador = new MutationObserver(() => {
      setEscuro(document.body.classList.contains('dark-mode'));
    });
    observador.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    return () => observador.disconnect();
  }, []);
  return escuro;
}

/**
 * Um gráfico por medida (barras ou linha), todos com os mesmos meses no eixo. São três gráficos
 * pequenos em vez de um com dois eixos: percentual e horas não dividem escala.
 */
function GraficoMensal({ titulo, descricao, tipo, meses, valores, cor, formatar, linhasExtras, teto, escuro }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!canvasRef.current) return undefined;
    const tema = getThemeColors();
    const rotulos = meses.map((m) => rotuloMes(m.periodo));
    const aberto = meses.findIndex((m) => m.periodo === mesCorrente());
    const corFraca = `${cor}73`; // mês em andamento: a mesma cor a 45%

    const serie = tipo === 'bar'
      ? {
        type: 'bar',
        data: valores,
        backgroundColor: valores.map((_, i) => (i === aberto ? corFraca : cor)),
        borderRadius: { topLeft: 4, topRight: 4 },
        borderSkipped: 'bottom',
        categoryPercentage: 0.8,
        barPercentage: 0.9,
      }
      : {
        type: 'line',
        data: valores,
        borderColor: cor,
        borderWidth: 2,
        tension: 0.25,
        spanGaps: false,
        pointRadius: 4,
        pointHoverRadius: 6,
        pointBorderWidth: 2,
        pointBorderColor: cor,
        pointBackgroundColor: valores.map((_, i) => (i === aberto ? tema.isDark ? '#1a1f29' : '#f0f3f7' : cor)),
        // O trecho que chega no mês em andamento vai tracejado: o número dele ainda muda.
        segment: { borderDash: (ctx) => (ctx.p1DataIndex === aberto ? [5, 4] : undefined) },
      };

    const grafico = new Chart(canvasRef.current, {
      data: { labels: rotulos, datasets: [serie] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: {
            offset: true, // folga nas pontas: o primeiro ponto da linha não cai em cima dos rótulos do eixo
            ticks: { color: tema.text, maxRotation: 0, autoSkip: true, autoSkipPadding: 10, font: { size: 11 } },
            grid: { display: false },
            border: { display: true, color: tema.border, width: 1 },
          },
          y: {
            beginAtZero: true,
            suggestedMax: teto,
            ticks: { color: tema.text, maxTicksLimit: 5, font: { size: 11 }, callback: (v) => formatar(v, true) },
            grid: { display: true, color: tema.grid, drawTicks: false, lineWidth: 1 },
            border: { display: false },
          },
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            displayColors: false,
            callbacks: {
              title: (itens) => {
                const i = itens[0]?.dataIndex ?? -1;
                return i === aberto ? `${rotulos[i]} (mês em andamento)` : rotulos[i];
              },
              label: (c) => (c.raw === null || c.raw === undefined ? 'sem dado' : `${titulo}: ${formatar(c.raw)}`),
              afterLabel: (c) => (linhasExtras ? linhasExtras(meses[c.dataIndex]) : undefined),
            },
          },
        },
      },
    });
    return () => grafico.destroy();
  }, [titulo, tipo, meses, valores, cor, formatar, linhasExtras, teto, escuro]);

  return (
    <div className="indicator-chart">
      <h4 className="indicator-chart-title">
        <span className="indicator-swatch" style={{ background: cor }}></span>
        {titulo}
      </h4>
      <p className="indicator-chart-desc">{descricao}</p>
      <div className="chart-canvas">
        <canvas ref={canvasRef} role="img" aria-label={`${titulo}, por mês. Os números estão na tabela abaixo.`}></canvas>
      </div>
    </div>
  );
}

const eixoInteiro = (v) => formatInteiro(v);
const eixoPct = (v, noEixo) => (noEixo ? `${v}%` : formatPct(v));
const eixoHoras = (v, noEixo) => (noEixo ? `${v} h` : formatHoras(v));

const extrasRespondidos = (m) => (m.pctAte24h === null || m.pctAte24h === undefined
  ? undefined
  : `Em até 24 h: ${formatPct(m.pctAte24h)}`);
const extrasCobertura = (m) => [
  `Dúvidas: ${formatInteiro(m.duvidasAtendidas)} de ${formatInteiro(m.duvidasAbertas)}`,
  `Todos os tópicos: ${formatPct(m.coberturaPct)}`,
];
const extrasSla = (m) => [
  `SLA médio: ${formatHoras(m.slaMedioH)}`,
  `Tópicos respondidos: ${formatInteiro(m.topicosRespondidos)}`,
];

/**
 * Indicadores do time por mês, com as regras do Content BI (Fórum › Atendimento): cobertura de
 * dúvidas, SLA mediano e tópicos respondidos. Os números vêm prontos do BI pelo backend; aqui só
 * se desenha. Sem dados (consulta não configurada ou BI fora), a seção não aparece.
 */
function TeamIndicatorsPanel() {
  const [meses, setMeses] = useState([]);
  const escuro = useTema();

  useEffect(() => {
    let vivo = true;
    fetchTeamIndicators().then((lista) => {
      if (vivo) setMeses(lista);
    });
    return () => { vivo = false; };
  }, []);

  const cores = escuro ? CORES_INDICADORES.dark : CORES_INDICADORES.light;
  const referencia = useMemo(() => mesDeReferencia(meses), [meses]);
  const series = useMemo(() => ({
    respondidos: meses.map((m) => m.topicosRespondidos ?? null),
    cobertura: meses.map((m) => m.coberturaDuvidasPct ?? null),
    sla: meses.map((m) => m.slaMedianoH ?? null),
  }), [meses]);

  if (meses.length === 0 || !referencia) return null;

  const atual = mesCorrente();
  const temMesAberto = meses.some((m) => m.periodo === atual);
  const cartoes = [
    { key: 'cobertura', label: 'Cobertura de dúvidas', value: formatPct(referencia.coberturaDuvidasPct), icon: 'fa-bullseye', color: cores.cobertura },
    { key: 'sla', label: 'SLA mediano', value: formatHoras(referencia.slaMedianoH), icon: 'fa-stopwatch', color: cores.sla },
    { key: 'ate24', label: 'Respondidos em até 24 h', value: formatPct(referencia.pctAte24h), icon: 'fa-bolt', color: cores.sla },
    { key: 'respondidos', label: 'Tópicos respondidos', value: formatInteiro(referencia.topicosRespondidos), icon: 'fa-reply', color: cores.respondidos },
  ];

  return (
    <section className="panel dash-section indicators-panel">
      <div className="panel-header">
        <div>
          <h3 className="panel-title">
            <i className="fas fa-chart-line" style={{ color: cores.cobertura }}></i>
            Indicadores do time
          </h3>
          <p className="panel-subtitle">
            Fórum Brasil, mês a mês, com a mesma conta do Content BI. Não segue o filtro de período acima
            e atualiza uma vez por dia, de madrugada.
          </p>
        </div>
        <span className="panel-badge">Cartões: {rotuloMes(referencia.periodo)}, último mês fechado</span>
      </div>

      <div className="kpi-grid indicators-kpis">
        {cartoes.map((c) => (
          <div key={c.key} className="kpi-card" style={{ '--accent': c.color }}>
            <div className="kpi-icon"><i className={`fas ${c.icon}`}></i></div>
            <div className="kpi-meta">
              <p className="kpi-label">{c.label}</p>
              <p className="kpi-value">{c.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="indicators-charts">
        <GraficoMensal
          titulo="Cobertura de dúvidas"
          descricao="Das dúvidas abertas no mês, quantas o time respondeu"
          tipo="line"
          meses={meses}
          valores={series.cobertura}
          cor={cores.cobertura}
          formatar={eixoPct}
          linhasExtras={extrasCobertura}
          teto={100}
          escuro={escuro}
        />
        <GraficoMensal
          titulo="SLA mediano"
          descricao="Horas da abertura até a primeira resposta do time, pelo mês da resposta"
          tipo="line"
          meses={meses}
          valores={series.sla}
          cor={cores.sla}
          formatar={eixoHoras}
          linhasExtras={extrasSla}
          escuro={escuro}
        />
        <GraficoMensal
          titulo="Tópicos respondidos"
          descricao="Tópicos que receberam a primeira resposta do time no mês"
          tipo="bar"
          meses={meses}
          valores={series.respondidos}
          cor={cores.respondidos}
          formatar={eixoInteiro}
          linhasExtras={extrasRespondidos}
          escuro={escuro}
        />
      </div>

      {temMesAberto ? (
        <p className="indicators-note">
          {rotuloMes(atual)} está em andamento (ponto vazado, barra clara). A cobertura dos meses mais
          recentes ainda sobe, porque os tópicos seguem sendo respondidos.
        </p>
      ) : null}

      <details className="indicators-table">
        <summary>Ver os números por mês</summary>
        <div className="indicators-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Mês</th>
                <th>Dúvidas abertas</th>
                <th>Cobertura de dúvidas</th>
                <th>Tópicos abertos</th>
                <th>Cobertura geral</th>
                <th>Tópicos respondidos</th>
                <th>SLA mediano</th>
                <th>SLA médio</th>
                <th>Em até 24 h</th>
              </tr>
            </thead>
            <tbody>
              {[...meses].reverse().map((m) => (
                <tr key={m.periodo}>
                  <td>{rotuloMes(m.periodo)}{m.periodo === atual ? ' (em andamento)' : ''}</td>
                  <td>{formatInteiro(m.duvidasAbertas)}</td>
                  <td>{formatPct(m.coberturaDuvidasPct)}</td>
                  <td>{formatInteiro(m.topicosAbertos)}</td>
                  <td>{formatPct(m.coberturaPct)}</td>
                  <td>{formatInteiro(m.topicosRespondidos)}</td>
                  <td>{formatHoras(m.slaMedianoH)}</td>
                  <td>{formatHoras(m.slaMedioH)}</td>
                  <td>{formatPct(m.pctAte24h)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </section>
  );
}

export default TeamIndicatorsPanel;
