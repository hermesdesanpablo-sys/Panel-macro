import React, { useEffect, useRef, useState } from 'react';
import { TimeChart, PathChart, Spark, AreaSpark, CurveChart, YearChart, PeBandChart, ScoreSpreadChart, CandleChart } from './Charts.jsx';
import { fmtNum, fmtDate, fmtMonth, daysUntil, kpiByKey, fmtChg, ARROW, DIR_WORD, GROUPS, chgDir } from '../format.js';
import { Flag } from './Flag.jsx';
import { CmdIcon } from './CmdIcon.jsx';
import { pairSignals, sectorSignals } from '../signals.js';

function Source({ source, url }) {
  if (!source) return null;
  return url ? <a className="src" href={url} target="_blank" rel="noreferrer">{source}</a> : <span className="src">{source}</span>;
}

/** Variación con flecha y fondo según dirección; el número queda en tinta primaria. */
export function Chg({ v, unit = 'pb', title }) {
  const dir = chgDir(v, unit);
  if (!dir) return <span className="chg na">—</span>;
  return (
    <span className={`chg ${dir}`} title={title}>
      <span className="arr" aria-hidden="true">{ARROW[dir]}</span>
      {fmtChg(v, unit)}
    </span>
  );
}

/** Variación porcentual (precios) o en pb (tasas), con el mismo chip. */
function PctChg({ v, unit }) {
  if (v == null || !Number.isFinite(v)) return <span className="chg na">—</span>;
  if (unit === 'pb') return <Chg v={v} unit="pb" />;
  return <Chg v={v} unit="%" />;
}

export function Kpi({ k }) {
  const empty = k.value == null;
  return (
    <div className="kpi" id={`kpi-${k.key}`}>
      <div className="kpi-label">{k.label}</div>
      <div className="kpi-value">
        {empty ? 'n/d' : fmtNum(k.value, k.decimals ?? 2)}
        {!empty && k.unit ? <span className="kpi-unit">{k.unit}</span> : null}
      </div>
      {k.spark?.length > 2 && <div className="kpi-spark"><Spark data={k.spark} height={40} /></div>}
      {/* Las variaciones a 1/3/6/12 meses están en la tabla "Dinámica", justo debajo: no se repiten en cada tarjeta. */}
      <div className="kpi-foot">
        {k.date && <span>Dato al {fmtDate(k.date)}</span>}
        {k.note && <span className="kpi-note">{k.note}</span>}
        <Source source={k.source} url={k.url} />
      </div>
    </div>
  );
}

/** Tabla "cómo se movió cada variable": Δ a 1/3/6/12 meses y tendencia a 3 meses. */
export function Dynamics({ kpis }) {
  const rows = kpis.filter((k) => k.trend);
  if (!rows.length) return null;
  const groups = GROUPS.filter((g) => rows.some((k) => (k.group || 'other') === g.id));
  return (
    <section className="card" id="dynamics">
      <h3>Dinámica: cómo se movió cada variable</h3>
      <div className="tbl-wrap">
        <table className="tbl dyn">
          <thead>
            <tr><th>Variable</th><th>Último</th><th>1 mes</th><th>3 meses</th><th>6 meses</th><th>12 meses</th><th>Tendencia 3m</th><th className="spark-col">13 meses</th></tr>
          </thead>
          <tbody>
            {groups.map((g) => [
              <tr key={`g-${g.id}`} className="grp"><td colSpan={8}>{g.label}</td></tr>,
              ...rows.filter((k) => k.group === g.id).map((k) => (
                <tr key={`k-${k.key}`}>
                  <td className="name">{k.label}</td>
                  <td className="num"><b>{fmtNum(k.value, k.decimals ?? 2)}{k.unit}</b></td>
                  {['m1', 'm3', 'm6', 'm12'].map((h) => <td key={h} className="num"><Chg v={k.trend[h]} unit={k.trendUnit} /></td>)}
                  <td className="num muted">{k.direction ? DIR_WORD[k.direction] : '—'}</td>
                  <td className="spark-col"><Spark data={k.spark} /></td>
                </tr>
              )),
            ])}
          </tbody>
        </table>
      </div>
      <div className="card-foot">
        <span>Tasas e inflación en puntos básicos; niveles (FX, reservas) en %. "Estable" = movimiento a 3 meses menor a 10 pb o 1%. Cada variación se mide desde el último dato disponible de esa serie.</span>
      </div>
    </section>
  );
}

function Card({ id, title, children, source, url, note }) {
  return (
    <section className="card" id={id}>
      <h3>{title}</h3>
      {children}
      {(note || source) && (
        <div className="card-foot">
          {note && <span>{note}</span>}
          <Source source={source} url={url} />
        </div>
      )}
    </section>
  );
}

function PerfTable({ equity }) {
  const rows = [equity?.msci, equity?.local].filter(Boolean);
  return (
    <div className="tbl-wrap"><table className="tbl">
      <thead>
        <tr><th>Índice</th><th>Último</th><th>1 día</th><th>Año</th><th>12 meses</th></tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.ticker}>
            <td className="name">{r.label}</td>
            <td className="num"><b>{fmtNum(r.perf?.last, r.perf?.last > 1000 ? 0 : 2)}</b></td>
            {['d1', 'ytd', 'y1'].map((f) => <td key={f} className="num"><PctChg v={r.perf?.[f]} /></td>)}
          </tr>
        ))}
      </tbody>
    </table></div>
  );
}

function ExpTable({ e }) {
  return (
    <Card id={`exp-${e.title}`} title={e.title} source={e.source} url={e.url} note={e.asOf ? `${e.asOfLabel || 'Encuesta del'} ${fmtDate(e.asOf)}` : null}>
      <div className="tbl-wrap"><table className="tbl">
        <thead><tr>{e.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
        <tbody>
          {e.rows.map((r) => (
            <tr key={r[0]}>
              {r.map((c, i) => <td key={i} className={i ? 'num' : 'name'}>{i ? (c == null ? '—' : fmtNum(c, 2)) : c}</td>)}
            </tr>
          ))}
        </tbody>
      </table></div>
    </Card>
  );
}

const EV_TAG = { cb: 'Decisión', data: 'Dato', pol: 'Político', auct: 'Licitación' };
const EV_CLASS = { cb: 'ev-cb', data: 'ev-data', pol: 'ev-pol', auct: 'ev-auct' };

export function AgendaList({ events, showFlag = false }) {
  if (!events?.length) return <div className="empty">Sin eventos cargados</div>;
  return (
    <ul className="agenda">
      {events.map((e, i) => {
        const n = daysUntil(e.date);
        return (
          <li key={i} className={EV_CLASS[e.kind] || 'ev-data'}>
            <span className="ev-date">{fmtDate(e.date)}</span>
            <span className="ev-in">{n <= 0 ? 'hoy' : `${n}d`}</span>
            <span className="ev-tag">{EV_TAG[e.kind] || 'Dato'}</span>
            <span className="ev-name">
              {showFlag && <Flag id={e.flag || e.cid} />}
              {e.url ? <a href={e.url} target="_blank" rel="noreferrer">{e.event}</a> : e.event}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const AGENDA_FILTERS = [
  ['all', 'Todo'],
  ['eco', 'Económico'],
  ['pol', 'Político'],
];
/** Agenda consolidada con filtro: todo, económico (decisiones de banco central y datos) o solo político. */
export function AgendaPanel({ events, undated = [] }) {
  const [f, setF] = useState(() => { try { return localStorage.getItem('agendaFilter') || 'all'; } catch { return 'all'; } });
  const pick = (v) => { setF(v); try { localStorage.setItem('agendaFilter', v); } catch { /* sin almacenamiento */ } };
  const shown = events.filter((e) => f === 'all' || (f === 'pol' ? e.kind === 'pol' : e.kind !== 'pol'));
  const count = (k) => events.filter((e) => k === 'all' || (k === 'pol' ? e.kind === 'pol' : e.kind !== 'pol')).length;
  return (
    <>
      <div className="agenda-bar">
        <div className="seg" role="group" aria-label="Filtrar agenda">
          {AGENDA_FILTERS.map(([k, label]) => (
            <button key={k} className={f === k ? 'on' : ''} aria-pressed={f === k} onClick={() => pick(k)}>
              {label} <span className="muted">{count(k)}</span>
            </button>
          ))}
        </div>
      </div>
      <AgendaList events={shown} showFlag />
      {f !== 'eco' && undated.length > 0 && (
        <div className="agenda-undated">
          <h4>Sin fecha confirmada</h4>
          <ul>{undated.map((e, i) => <li key={i}><Flag id={e.cid} /> {e.event}</li>)}</ul>
        </div>
      )}
    </>
  );
}

export function Errors({ errors }) {
  if (!errors?.length) return null;
  return (
    <details className="errors">
      <summary>⚠ {errors.length} fuente{errors.length > 1 ? 's' : ''} no respondieron</summary>
      <ul>{errors.map((e, i) => <li key={i}><b>{e.source}</b>: {e.message}</li>)}</ul>
    </details>
  );
}

/** Barra apilada baja / mantiene / sube, con el porcentaje escrito (nunca solo color). */
function ProbBar({ cut, hold, hike }) {
  const seg = [['cut', cut, 'Baja'], ['hold', hold, 'Mantiene'], ['hike', hike, 'Sube']];
  const pctTxt = (v) => `${Math.round(v * 100)}%`;
  return (
    <div className="pbar" role="img" aria-label={seg.map(([, v, l]) => `${l} ${pctTxt(v)}`).join(', ')}>
      {seg.map(([k, v, l]) => v >= 0.005 && (
        <span key={k} className={`pb-${k}`} style={{ width: `${v * 100}%` }} title={`${l} ${pctTxt(v)}`}>{v >= 0.4 ? `${l} ${pctTxt(v)}` : v >= 0.12 ? pctTxt(v) : ''}</span>
      ))}
    </div>
  );
}
const MONTHS_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const moveTxt = (m) => (m === 0 ? 'mantiene' : `${m > 0 ? '+' : '−'}${Math.abs(m)} pb`);

/** Probabilidades de decisión de la Fed por reunión: futuros (método FedWatch) y Polymarket, lado a lado. */
function FedProbsCard({ fp }) {
  const fut = fp.futures?.meetings || [];
  const pm = new Map((fp.polymarket || []).map((m) => [m.date, m]));
  const cur = fp.futures?.current;
  const rows = fut.slice(0, 6);
  return (
    <section className="card fedprobs" id="fed-probs">
      <h3>Probabilidad de la próxima decisión de la Fed, por reunión</h3>
      {cur && <div className="muted fp-cur">Rango actual {fmtNum(cur.lower, 2)}–{fmtNum(cur.upper, 2)}% · EFFR {fmtNum(cur.effr, 2)}%</div>}
      <div className="tbl-wrap">
        <table className="tbl fp-tbl">
          <thead><tr><th>Reunión</th><th>Futuros de fed funds</th><th>Polymarket</th><th>Rango más probable después</th></tr></thead>
          <tbody>
            {rows.map((m) => {
              const p = pm.get(m.date);
              const top = [...m.ranges].sort((a, b) => b.p - a.p)[0];
              const [y, mo, d] = m.date.split('-');
              return (
                <tr key={m.date}>
                  <td className="name">{Number(d)} {MONTHS_ES[Number(mo) - 1]} {y.slice(2)}</td>
                  <td>
                    <ProbBar cut={m.cut} hold={m.hold} hike={m.hike} />
                    <div className="fp-sub">{m.moves.map((o) => `${moveTxt(o.move)} ${Math.round(o.p * 100)}%`).join(' · ')} · esperado {m.moveBp > 0 ? '+' : ''}{fmtNum(m.moveBp, 1)} pb</div>
                  </td>
                  <td>
                    {p ? (
                      <>
                        <ProbBar cut={p.cut} hold={p.hold} hike={p.hike} />
                        <div className="fp-sub"><a href={p.url} target="_blank" rel="noreferrer">vol. USD {fmtNum(p.volume / 1e6, 1)} M</a></div>
                      </>
                    ) : <span className="muted">sin mercado</span>}
                  </td>
                  <td className="num">{fmtNum(top.lower, 2)}–{fmtNum(top.upper, 2)}% <span className="muted">({Math.round(top.p * 100)}%)</span></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="card-foot">
        <span>
          <b>Futuros</b>: cálculo propio con el método de CME FedWatch sobre los contratos de fed funds a 30 días (CBOT ZQ, Yahoo, con demora) al {fmtDate(fp.futuresAsOf)},
          partiendo de la EFFR del {fmtDate(fp.effrDate)}. Supone movimientos de 25 pb y reparte la probabilidad entre los dos más cercanos a lo que descuenta el mercado; incluye prima por plazo,
          así que en reuniones lejanas exagera la dirección. <b>Polymarket</b>: mercados de predicción por reunión (precio del "Sí", normalizado a 100%); en reuniones lejanas tiene poco volumen.
          Cada columna es la decisión de esa reunión respecto de la anterior.
        </span>
        <Source source="CBOT ZQ vía Yahoo · Polymarket" url="https://www.cmegroup.com/markets/interest-rates/cme-fedwatch-tool.html" />
      </div>
    </section>
  );
}

export function CountryPanel({ p }) {
  const policy = kpiByKey(p, 'policy');
  const msci = p.equity?.msci;
  const main = p.charts.filter((c) => c.group !== 'exp');
  const exp = p.charts.filter((c) => c.group === 'exp');
  return (
    <div className="panel">
      <Errors errors={p.errors} />
      <div className="kpis">{p.kpis.map((k) => <Kpi key={k.key} k={k} />)}</div>

      <Dynamics kpis={p.kpis} />

      <div className="grid">
        {main.map((c) => (
          <Card key={c.id} id={`chart-${c.id}`} title={c.title}>
            <TimeChart chart={c} />
          </Card>
        ))}
        {p.equity && (
          <Card id="equity" title="Renta variable" source="Yahoo Finance" url={msci ? `https://finance.yahoo.com/quote/${msci.ticker}` : null}
            note="ETF MSCI como proxy del índice MSCI país (en USD)">
            <PerfTable equity={p.equity} />
            {msci && <TimeChart chart={{ title: msci.label, unit: '', lines: [{ key: 'v', label: msci.ticker }], data: msci.series }} height={150} />}
          </Card>
        )}
      </div>

      <h2 className="section" id="expectativas">Expectativas: hoy y cómo se movieron</h2>
      {p.fedProbs && <FedProbsCard fp={p.fedProbs} />}
      <div className="grid">
        {exp.map((c) => (
          <Card key={c.id} id={`chart-${c.id}`} title={c.title}>
            <TimeChart chart={c} />
          </Card>
        ))}
        {p.path && (
          <Card id="path" title={p.path.title} source={p.path.source} url={p.path.url}
            note={[p.path.asOf && `Al ${fmtDate(p.path.asOf)}`, p.path.note].filter(Boolean).join(' · ')}>
            <PathChart path={p.path} current={policy?.value} />
          </Card>
        )}
        {p.expectations?.map((e) => <ExpTable key={e.title} e={e} />)}
        {!exp.length && !p.path && !p.expectations?.length && (
          <div className="card empty">Sin fuente de expectativas cargada todavía (ver pendientes en CLAUDE.md).</div>
        )}
      </div>

      <h2 className="section">Agenda</h2>
      <section className="card" id="agenda">
        <AgendaList events={p.calendar?.slice(0, 10)} />
      </section>
    </div>
  );
}

/** Tendencias comparadas entre países (variaciones a 3 y 12 meses). */
function TrendsTable({ countries }) {
  const cols = [
    { k: 'cpi', h: 'm3', label: 'Inflación 3m' },
    { k: 'cpi', h: 'm12', label: 'Inflación 12m' },
    { k: 'policy', h: 'm12', label: 'Tasa política 12m' },
    { k: 'exp_rate', h: 'm3', label: 'Expectativa de tasa 3m' },
    { k: 'exp_cpi', h: 'm3', label: 'Inflación esperada 3m' },
    { k: 'y2', h: 'm3', label: 'Bono 2Y 3m' },
    { k: 'fx', h: 'm3', label: 'FX 3m*', fx: true },
  ];
  const cell = (p, c) => {
    const k = kpiByKey(p, c.k);
    let v = k?.trend?.[c.h];
    if (v == null) return <td key={c.label} className="num"><span className="chg na">—</span></td>;
    // FX: expresar como apreciación (+) / depreciación (−) de la moneda local vs USD.
    if (c.fx && !['eu', 'us'].includes(p.id)) v = (1 / (1 + v / 100) - 1) * 100;
    const unit = c.fx ? '%' : k.trendUnit;
    return <td key={c.label} className="num"><Chg v={v} unit={unit} title={k.label} /></td>;
  };
  return (
    <section className="card" id="trends">
      <h3>Tendencias: hacia dónde se mueve cada país</h3>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>País</th>{cols.map((c) => <th key={c.label}>{c.label}</th>)}</tr></thead>
          <tbody>
            {countries.map((p) => (
              <tr key={p.id}><td className="name"><span className="cell-flag"><Flag id={p.id} />{p.name}</span></td>{cols.map((c) => cell(p, c))}</tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card-foot">
        <span>Expectativa de tasa: TAMAR esperada REM (AR), Focus (BR), futuros Fed funds (EE.UU.), forward 1Y AAA (EZ), Encuesta Banxico (MX), 2Y − overnight (CA), IBR 6M − política (CO), JGB 2Y − call (JP). Inflación esperada: REM (AR), Focus (BR), breakeven (EE.UU., CA), SPF (EZ), Encuesta Banxico (MX), Tankan (JP). Pasá el mouse sobre una celda para ver la serie usada. * FX: + = la moneda local se apreció vs USD.</span>
      </div>
    </section>
  );
}

const CMP_COLS = [
  { k: 'policy', label: 'Tasa política' },
  { k: 'cpi', label: 'Inflación a/a' },
  { k: 'real', label: 'Tasa real*' },
  { k: 'y2', label: 'Bono 2Y' },
  { k: 'slope', label: '2Y − política*' },
  { k: 'fx', label: 'FX vs USD 1a*' },
  { k: 'msci', label: 'MSCI YTD (USD)' },
  { k: 'next', label: 'Próx. decisión' },
];

/** Tabla comparativa de niveles entre países. */
function CountryCompareTable({ countries }) {
  const rows = countries.map((p) => {
    const pol = kpiByKey(p, 'policy')?.value;
    const cpi = kpiByKey(p, 'cpi')?.value;
    const y2 = kpiByKey(p, 'y2')?.value;
    const fx = kpiByKey(p, 'fx');
    // FX: variación de la moneda local vs USD (positivo = se apreció).
    // EURUSD y DXY ya cotizan la moneda local en el numerador; el resto (USD/XXX) se invierte.
    let fxChg = fx?.change ?? null;
    if (fxChg != null && !['eu', 'us'].includes(p.id)) fxChg = (1 / (1 + fxChg / 100) - 1) * 100;
    return {
      p,
      policy: pol,
      cpi,
      real: pol != null && cpi != null ? pol - cpi : null,
      y2,
      y2Label: kpiByKey(p, 'y2')?.label,
      slope: pol != null && y2 != null ? (y2 - pol) * 100 : null,
      fx: fxChg,
      msci: p.equity?.msci?.perf?.ytd,
      next: p.calendar?.find((e) => e.kind === 'cb')?.date,
    };
  });
  return (
    <section className="card" id="compare-table">
      <h3>Comparativo por país</h3>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>País</th>{CMP_COLS.map((c) => <th key={c.k}>{c.label}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.p.id}>
                <td className="name"><span className="cell-flag"><Flag id={r.p.id} />{r.p.name}</span></td>
                <td className="num"><b>{fmtNum(r.policy)}%</b></td>
                <td className="num">{fmtNum(r.cpi)}%</td>
                <td className="num">{fmtNum(r.real)}%</td>
                <td className="num" title={r.y2Label}>{r.y2 == null ? '—' : `${fmtNum(r.y2)}%`}{r.y2Label && <span className="sub">{r.y2Label}</span>}</td>
                <td className="num">{r.slope == null ? '—' : `${r.slope > 0 ? '+' : ''}${fmtNum(r.slope, 0)} pb`}</td>
                <td className="num"><Chg v={r.fx} unit="%" /></td>
                <td className="num"><Chg v={r.msci} unit="%" /></td>
                <td className="num">{r.next ? fmtDate(r.next) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="card-foot">
        <span>* Cálculos propios: real = tasa − inflación a/a (ex-post); 2Y − política &gt; 0 sugiere que el mercado descuenta subas, &lt; 0 bajas; FX positivo = moneda local se apreció vs USD (EE.UU.: DXY). Bono 2Y: nodo más cercano disponible en cada país (debajo, la serie usada).</span>
      </div>
    </section>
  );
}

// ---------- Mundo: cuadros tipo terminal + panel lateral "hoy" ----------
const decFor = (m) => (m.unit === '%' ? 2 : m.perf?.last > 1000 ? 2 : m.perf?.last < 10 ? 4 : 2);
const sign = (v, d) => {
  if (v == null || !Number.isFinite(v)) return '—';
  const r = Number(Math.abs(v).toFixed(d));
  return `${r === 0 ? '' : v > 0 ? '+' : '−'}${fmtNum(r, d)}`;
};
/** Clase de color de mercado: verde sube, rojo baja (siempre con signo, nunca color solo). */
const pn = (v) => (v == null || !Number.isFinite(v) || Math.abs(v) < 1e-9 ? 'mk-flat' : v > 0 ? 'mk-pos' : 'mk-neg');
const yahoo = (t) => `https://finance.yahoo.com/quote/${encodeURIComponent(t)}`;

/** Ícono de un activo de Mundo: dibujo para commodities, bandera redonda para el resto. */
function AssetIcon({ m, size = 18 }) {
  return m.cc === 'cmd' ? <CmdIcon ticker={m.ticker} size={size + 2} /> : <Flag id={m.cc} round size={size} />;
}

function Badge({ m }) {
  return <span className="badge-ico"><Flag id={m.cc} round size={34} /></span>;
}

/** Lista de índices principales: ícono, nombre + código, último y variación del día. */
function MajorIndices({ markets }) {
  const [all, setAll] = useState(false);
  const rows = markets.filter((m) => m.featured && m.perf);
  const shown = all ? rows : rows.slice(0, 6);
  return (
    <section className="card tv-card" id="major-indices">
      <h3>Índices principales</h3>
      <ul className="idx-list">
        {shown.map((m) => (
          <li key={m.ticker}>
            <a href={yahoo(m.ticker)} target="_blank" rel="noreferrer" className="idx-row">
              <Badge m={m} />
              <span className="idx-name">
                <span className="idx-label">{m.label}</span>
                <span className="tick">{m.code}</span>
              </span>
              <span className="idx-vals">
                <span className="idx-last">{fmtNum(m.perf.last, 2)}</span>
                <span className={`idx-chg ${pn(m.perf.d1)}`}>{sign(m.perf.d1, 2)}%</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
      {rows.length > 6 && (
        <button className="link-btn" onClick={() => setAll(!all)}>{all ? 'Ver menos' : `Ver los ${rows.length} índices`} ›</button>
      )}
    </section>
  );
}

/** Cuadro con número grande y mini gráfico de área (estilo "market cap"). */
function QuoteCard({ m, title }) {
  if (!m?.perf) return null;
  const up = (m.perf.y1 ?? 0) >= 0;
  return (
    <section className="card tv-card quote-card">
      <h3 className="qc-head"><Badge m={m} /><span>{title || m.label}</span><span className="tick">{m.code}</span></h3>
      <div className="qc-last">{fmtNum(m.perf.last, decFor(m))}{m.unit === '%' ? '%' : ''}</div>
      <div className="qc-chgs">
        <span className={pn(m.perf.d1)}>{sign(m.perf.d1, 2)}{m.perf.chgUnit === 'pb' ? ' pb' : '%'} <span className="muted">hoy</span></span>
        <span className={pn(m.perf.ytd)}>{sign(m.perf.ytd, m.perf.chgUnit === 'pb' ? 0 : 1)}{m.perf.chgUnit === 'pb' ? ' pb' : '%'} <span className="muted">en el año</span></span>
      </div>
      <AreaSpark data={m.spark} up={up} height={110} />
      <div className="card-foot"><span>12 meses · Yahoo Finance</span></div>
    </section>
  );
}

/**
 * Cuadros de bonos a 10 años (o el plazo largo disponible) de cada país del monitor.
 * Cada cuadro dice qué tipo de dato es y de qué fecha: no todos son de mercado ni del día.
 * EE.UU. 10Y y 30Y salen de Yahoo (^TNX, ^TYX: intradiario, con ~15 min de demora); el resto, del último cierre oficial,
 * de la última subasta (México) o del promedio mensual (Colombia, India).
 */
function BondTiles({ countries, markets }) {
  const live = (m, id, name) => m?.perf && ({
    id, name, label: `${m.label} (Yahoo ${m.ticker})`, v: m.perf.last, chg: m.perf.d1, per: '1 día', kind: 'Mercado', date: m.spark?.at(-1)?.d,
  });
  const tiles = countries
    .map((p) => {
      if (p.id === 'us') return live(markets.find((m) => m.ticker === '^TNX'), 'us', 'EE.UU. 10Y');
      const k = kpiByKey(p, 'y10');
      if (!k?.value) return null;
      const kind = /subasta/i.test(k.label) ? 'Subasta' : /mensual/i.test(k.label) ? 'Prom. mensual' : 'Cierre';
      const daily = kind === 'Cierre' && k.prevDate && (Date.parse(k.date) - Date.parse(k.prevDate)) / 864e5 <= 5;
      return {
        id: p.id, name: p.name, label: `${k.label} · ${k.source}`, v: k.value, kind,
        date: kind === 'Prom. mensual' ? null : k.date, month: kind === 'Prom. mensual' ? k.date : null,
        chg: daily || kind === 'Subasta' ? k.prevChange : k.trend?.m1,
        per: daily ? '1 día' : kind === 'Subasta' ? `vs subasta ${fmtDate(k.prevDate, false)}` : '1 mes',
      };
    })
    .filter(Boolean);
  const us30 = live(markets.find((m) => m.ticker === '^TYX'), 'us', 'EE.UU. 30Y');
  if (us30) tiles.push({ ...us30, key: 'us30' });
  return (
    <section className="card tv-card" id="bonds">
      <h3>Bonos a 10 años en moneda local</h3>
      <div className="bond-tiles">
        {tiles.map((t) => (
          <div key={t.key || t.id} className={`bond-tile ${t.chg > 0.5 ? 'bt-pos' : t.chg < -0.5 ? 'bt-neg' : 'bt-flat'}`} title={t.label}>
            <span className="bt-head"><Flag id={t.id} round size={20} />{t.name}</span>
            <span className="bt-val">{fmtNum(t.v, 2)}%</span>
            <span className="bt-chg">{sign(t.chg, 0)} pb <span className="bt-per">{t.per}</span></span>
            <span className="bt-kind">{t.kind} · {t.month ? fmtMonth(t.month) : fmtDate(t.date, false)}</span>
          </div>
        ))}
      </div>
      <div className="card-foot"><span>Costo de financiamiento en moneda propia de cada país (no es deuda en dólares: ver la solapa Crédito USD). Verde: la tasa subió · rojo: bajó.
        Tipo de dato: <b>Mercado</b> = intradiario (EE.UU., Yahoo ^TNX/^TYX, ~15 min de demora); <b>Cierre</b> = último cierre oficial publicado (Brasil: tasa de Tesouro Direto, NTN-F interpolada; Eurozona: curva AAA del BCE; Canadá, Chile, Japón: bancos centrales y MOF);
        <b> Subasta</b> = rendimiento de la última licitación primaria (México); <b>Prom. mensual</b> = promedio del mes (Colombia: BanRep; India: OCDE).</span></div>
    </section>
  );
}

/** Cuadritos chicos para un grupo (commodities, riesgo, sectores). `sorted`: de mayor a menor variación del día; `codes`: muestra el ticker. */
function MiniTiles({ title, items, sorted = false, codes = false, foot }) {
  const shown = items.filter((m) => m.perf);
  if (sorted) shown.sort((a, b) => (b.perf.d1 ?? -Infinity) - (a.perf.d1 ?? -Infinity));
  return (
    <section className="card tv-card">
      <h3>{title}</h3>
      <div className="mini-tiles">
        {shown.map((m) => (
          <a key={m.ticker} className="mini-tile" href={yahoo(m.ticker)} target="_blank" rel="noreferrer">
            <span className="mt-name" title={m.quoteSource}>{m.cc === 'cmd' && <CmdIcon ticker={m.ticker} size={20} />}{m.label}{codes && <span className="mt-src">{m.code}</span>}{m.quoteLabel && <span className="mt-src">{m.quoteLabel}</span>}</span>
            <span className="mt-last">{fmtNum(m.perf.last, decFor(m))}</span>
            <span className={`mt-chg ${pn(m.perf.d1)}`}>{m.perf.chgUnit === 'pb' ? `${sign(m.perf.d1, 0)} pb` : `${sign(m.perf.d1, 2)}%`}</span>
          </a>
        ))}
      </div>
      {foot && <div className="card-foot"><span>{foot}</span></div>}
    </section>
  );
}

/** Panel lateral: cómo vienen hoy todos los activos (Último y variación % del día; en tasas, en pb). */
function Watchlist({ markets }) {
  const groups = [...new Set(markets.map((m) => m.group))];
  return (
    <aside className="watch" aria-label="Mercados hoy">
      <div className="watch-head"><span>Hoy</span><span className="muted">variación del día</span></div>
      <table className="watch-tbl">
        <thead><tr><th>Símbolo</th><th>Último</th><th>Var</th></tr></thead>
        <tbody>
          {groups.map((g) => [
            <tr key={`g-${g}`} className="wgrp"><td colSpan={3}>{g}</td></tr>,
            ...markets.filter((m) => m.group === g).map((m) => {
              const p = m.perf;
              const isRate = p?.chgUnit === 'pb';
              const tip = !p ? undefined : isRate ? undefined : `${sign(p.d1abs, decFor(m))} en unidades`;
              return (
                <tr key={m.ticker} title={m.quoteSource || m.label} onClick={() => window.open(m.quoteUrl || yahoo(m.ticker), '_blank', 'noopener')}>
                  <td><span className="w-sym"><AssetIcon m={m} size={16} />{m.code}{m.quoteLabel && <span className="w-src">{m.quoteLabel}</span>}</span></td>
                  <td className="num">{p ? fmtNum(p.last, decFor(m)) : '—'}</td>
                  <td className={`num ${pn(p?.d1)}`} title={tip}>{p ? (isRate ? `${sign(p.d1, 0)} pb` : `${sign(p.d1, 2)}%`) : '—'}</td>
                </tr>
              );
            }),
          ])}
        </tbody>
      </table>
      <div className="watch-foot">Variación % contra el cierre anterior; en tasas, en puntos básicos (pb). Monedas en formato de mercado: USDMXN = pesos mexicanos por 1 dólar; EURUSD = dólares por 1 euro.</div>
    </aside>
  );
}

/** Rendimiento por activo (año y 12 meses) en una sola tarjeta con selector de grupo: el día ya está en el panel "Hoy". */
function PerfByGroup({ markets, groups }) {
  const [g, setG0] = useState(() => { try { const v = localStorage.getItem('world.perfGroup'); return groups.includes(v) ? v : groups[0]; } catch { return groups[0]; } });
  const setG = (v) => { setG0(v); try { localStorage.setItem('world.perfGroup', v); } catch { /* */ } };
  const cur = groups.includes(g) ? g : groups[0];
  return (
    <section className="card" id="mk-perf">
      <h3>Rendimiento por activo (en el año y 12 meses)</h3>
      <div className="seg seg-wrap" role="group" aria-label="Grupo">
        {groups.map((x) => <button key={x} className={cur === x ? 'on' : ''} aria-pressed={cur === x} onClick={() => setG(x)}>{x}</button>)}
      </div>
      <div className="tbl-wrap"><table className="tbl mk-tbl">
        <thead><tr><th>Activo</th><th>Último</th><th>Año</th><th>12 meses</th><th className="spark-col">12 meses</th></tr></thead>
        <tbody>
          {markets.filter((m) => m.group === cur).map((m) => (
            <tr key={m.ticker}>
              <td className="name"><a href={m.quoteUrl || yahoo(m.ticker)} title={m.quoteSource} target="_blank" rel="noreferrer" className="cell-flag"><AssetIcon m={m} size={18} />{m.label}{m.quoteLabel && <span className="w-src">{m.quoteLabel}</span>}</a></td>
              <td className="num"><b>{m.perf ? `${fmtNum(m.perf.last, decFor(m))}${m.unit === '%' ? '%' : ''}` : '—'}</b></td>
              {['ytd', 'y1'].map((f) => <td key={f} className="num"><PctChg v={m.perf?.[f]} unit={m.perf?.chgUnit} /></td>)}
              <td className="spark-col"><Spark data={m.spark} height={30} /></td>
            </tr>
          ))}
        </tbody>
      </table></div>
    </section>
  );
}

export function WorldPanel({ world, countries }) {
  const markets = world?.markets || [];
  const by = (t) => markets.find((m) => m.ticker === t);
  const perfGroups = [...new Set(markets.map((m) => m.group))];
  return (
    <div className="panel">
      <Errors errors={world?.errors} />
      <div className="world-layout">
        <div className="world-main">
          <div className="tv-grid">
            <MajorIndices markets={markets} />
            <div className="tv-col">
              <QuoteCard m={by('ACWI')} title="MSCI ACWI (mundo, USD)" />
              <QuoteCard m={by('DX-Y.NYB')} title="Índice dólar" />
            </div>
          </div>
          <div className="tv-grid">
            <BondTiles countries={countries} markets={markets} />
            <div className="tv-col">
              <MiniTiles title="Commodities" items={markets.filter((m) => m.group === 'Commodities')} />
              <MiniTiles title="Riesgo y tasas EE.UU." items={[by('^VIX'), by('^IRX'), by('^TNX')].filter(Boolean)} />
              <MiniTiles title="Sectores EE.UU. (SPDR)" items={markets.filter((m) => m.group === 'Sectores EE.UU. (SPDR)')} sorted codes
                foot={<>Variación del día de cada ETF Select Sector, de mayor a menor. Valuación de cada sector en Valuación → Sectores. Yahoo Finance.</>} />
            </div>
          </div>
          {world?.charts?.filter((c) => c.id === 'regions').map((c) => (
            <Card key={c.id} id={`chart-${c.id}`} title={c.title} source="Yahoo Finance" url={yahoo('ACWI')}>
              <TimeChart chart={c} height={260} />
            </Card>
          ))}
          <TrendsTable countries={countries} />
          <CountryCompareTable countries={countries} />
          <PerfByGroup markets={markets} groups={perfGroups} />
        </div>
        <Watchlist markets={markets} />
      </div>
    </div>
  );
}

// ---------- Comparar dos países ----------
const CMP_ROWS = [
  { k: 'policy', label: 'Tasa de política' },
  { k: 'cpi', label: 'Inflación a/a' },
  { k: 'exp_cpi', label: 'Inflación esperada' },
  { k: 'exp_rate', label: 'Expectativa de tasa' },
  { k: 'y2', label: 'Bono ~2 años' },
  { k: 'y10', label: 'Bono 10 años' },
  { k: 'fx', label: 'Tipo de cambio' },
];

// Filas con datos mensuales o de encuesta: la fecha se muestra como mes (el día 01 es convencional).
const MONTHLY_ROWS = new Set(['cpi', 'exp_cpi', 'exp_rate']);

/** Une dos series [{d,v}] en filas {d, a, b} ordenadas por fecha (huecos se conectan en el gráfico). */
function joinAB(a = [], b = []) {
  const m = new Map();
  for (const p of a) m.set(p.d, { d: p.d, a: p.v });
  for (const p of b) m.set(p.d, { ...(m.get(p.d) || { d: p.d }), b: p.v });
  return [...m.values()].sort((x, y) => (x.d < y.d ? -1 : 1));
}
/** Base 100 en la primera observación. `invert`: para USD/XXX, así sube = la moneda local se aprecia. */
function base100(s = [], invert = false) {
  if (!s.length) return [];
  const v0 = s[0].v;
  return s.map((p) => ({ d: p.d, v: invert ? (v0 / p.v) * 100 : (p.v / v0) * 100 }));
}

function CountrySelect({ value, onChange, countries, other }) {
  return (
    <label className="cmp-select">
      <Flag id={value} />
      <select value={value} onChange={(e) => onChange(e.target.value)} aria-label="Elegir país">
        {countries.map((p) => <option key={p.id} value={p.id} disabled={p.id === other}>{p.name}</option>)}
      </select>
    </label>
  );
}

// ---------- Comparar: cociente de índices y señales ----------
function PairAnalysis({ A, B }) {
  const [pair, setPair] = useState(null);
  const [err, setErr] = useState(null);
  const [range, setRange] = useState(() => { try { const r = localStorage.getItem('cmp.range2'); return ['3A', '5A', '10A'].includes(r) ? r : '5A'; } catch { return '5A'; } });
  useEffect(() => {
    let off = false;
    setPair(null); setErr(null);
    const mock = new URLSearchParams(location.search).has('mock');
    (mock ? import('../mock-data.json').then((m) => { const p = m.default.pair; if (p?.a === A.id && p?.b === B.id) return p; throw new Error('En modo de ejemplo solo está el par Brasil–México'); })
      : fetch(`/api/country?c=pair&a=${A.id}&b=${B.id}`).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText); return j; }))
      .then((p) => !off && setPair(p)).catch((e) => !off && setErr(e.message));
    return () => { off = true; };
  }, [A.id, B.id]);
  // P/E y P/E forward de MSCI (endpoint de Valuación) para el crecimiento de ganancias implícito.
  const [val, setVal] = useState(null);
  useEffect(() => {
    const mock = new URLSearchParams(location.search).has('mock');
    (mock ? import('../mock-data.json').then((m) => m.default.val) : fetch('/api/country?c=val').then((r) => (r.ok ? r.json() : null))).then(setVal).catch(() => {});
  }, []);
  const msci = (id) => val?.rows?.find((r) => r.cid === id)?.msci;
  const sig = pairSignals(A, B, pair, { msciA: msci(A.id), msciB: msci(B.id) });
  // Eventos políticos de los próximos 6 meses (Agenda): riesgo que el modelo no mide.
  const pol = [A, B].flatMap((p) => (p.calendar || []).filter((e) => e.kind === 'pol' && e.date >= new Date().toISOString().slice(0, 10)
    && e.date <= new Date(Date.now() + 182 * 864e5).toISOString().slice(0, 10)).map((e) => ({ ...e, who: p.name }))).slice(0, 4);
  const years = { '3A': 3, '5A': 5, '10A': 10 }[range];
  // La ventana elegida define el período del gráfico y la media/desvíos; si no hay historia para esa ventana, la de 5 años.
  const w = pair?.win?.[`y${years}`] || pair?.win?.y5;
  const s = pair?.stats;
  const pick = (v) => { setRange(v); try { localStorage.setItem('cmp.range2', v); } catch { /* sin almacenamiento */ } };
  const zTxt = (x) => (x == null ? '—' : `${x.z > 0 ? '+' : ''}${fmtNum(x.z, 2)}`);
  const pe = pair?.pe;
  const peW = pe && ([pe.win?.y10, pe.win?.y3].find((x) => x?.ok) || null);
  const trend = pair?.trend;
  return (
    <>
      <section className="card" id="cmp-ratio">
        <h3>Precio relativo {A.name} / {B.name}: MSCI país en USD con dividendos (velas semanales)</h3>
        {err ? <div className="empty">No se pudo calcular el cociente: {err}</div> : !pair ? <div className="empty">Cargando 10 años de precios…</div> : (
          <>
            <div className="ratio-head">
              <div className="seg" role="group" aria-label="Período y ventana de la media">
                {['3A', '5A', '10A'].map((k) => <button key={k} className={range === k ? 'on' : ''} aria-pressed={range === k} onClick={() => pick(k)} disabled={!pair.win?.[`y${parseInt(k, 10)}`]}>{k}</button>)}
              </div>
              <span className="ratio-stat"><b>{fmtNum(w.last, 3)}</b> último · media {fmtNum(w.mean, 3)} · z <b>{zTxt(w)}</b> · percentil {fmtNum(w.pctile, 0)} · 13 semanas {s.chg13 > 0 ? '+' : ''}{fmtNum(s.chg13, 1)}%</span>
            </div>
            <div className="ratio-z">z por ventana: 3 años <b>{zTxt(pair.win.y3)}</b> · 5 años <b>{zTxt(pair.win.y5)}</b> · 10 años <b>{zTxt(pair.win.y10)}</b>
              {trend && <> · tendencia de 10 años {trend.perYear > 0 ? '+' : ''}{fmtNum(trend.perYear, 1)}% anual (R² {fmtNum(trend.r2, 2)}){trend.trending && <b className="warn-txt"> · cociente con tendencia: la reversión a la media es dudosa</b>}</>}
            </div>
            <CandleChart candles={pair.candles.slice(-Math.round(years * 52.18))} mean={w.mean} sd={w.sd} />
            <div className="card-foot">
              <span>
                {pair.tickers.a} / {pair.tickers.b}, precios de Yahoo ajustados por dividendos (retorno total en USD). Sube = {A.name} rinde más que {B.name}.
                Mide <b>desempeño</b> relativo, no valuación: un cociente bajo puede estar justificado si las ganancias de {A.name} cayeron más (ver el P/E relativo).
                Velas semanales con los cierres diarios del cociente. Media y desvíos de la ventana elegida ({w.n} semanas): línea llena = media, rayas = ±1σ, puntos = ±2σ.
              </span>
              <Source source="Cálculo propio con Yahoo Finance" url={`https://finance.yahoo.com/quote/${pair.tickers.a}`} />
            </div>
          </>
        )}
      </section>
      {pair && (
        <section className="card" id="cmp-pe">
          <h3>Valuación relativa: P/E {A.name} / P/E {B.name}</h3>
          {!pe ? <div className="empty">Sin P/E de worldperatio para este par</div> : (
            <>
              <div className="ratio-head">
                <span className="ratio-stat">P/E {A.name} <b>{fmtNum(pe.peA, 1)}</b> ({pe.etfA}) · P/E {B.name} <b>{fmtNum(pe.peB, 1)}</b> ({pe.etfB}) · relativo <b>{fmtNum(pe.last, 2)}</b></span>
              </div>
              <div className="ratio-z">
                z 3 años <b>{zTxt(pe.win.y3)}</b>{pe.win.y3 && !pe.win.y3.ok && <span className="warn-txt"> (baja calidad)</span>} · z 10 años <b>{zTxt(pe.win.y10)}</b>{pe.win.y10 && !pe.win.y10.ok && <span className="warn-txt"> (baja calidad)</span>}
                {peW ? <> · la conclusión usa {peW.years} años</> : <b className="warn-txt"> · ninguna ventana pasa el control de calidad: no entra en la conclusión</b>}
              </div>
              {pe.anomalyNotes?.length > 0 && <div className="ratio-z warn-txt">{pe.anomalyNotes.join('. ')}.</div>}
              {pe.crossCheck?.issues?.length > 0 && <div className="ratio-z warn-txt">Control contra iShares: {pe.crossCheck.issues.join('; ')}. La serie de worldperatio no es confiable para este par
                {pe.crossCheck.isharesRel ? ` (P/E relativo con iShares hoy: ${fmtNum(pe.crossCheck.isharesRel, 2)})` : ''}.</div>}
              <PeBandChart data={pe.series.filter((p) => p.d >= `${Number(pe.series.at(-1).d.slice(0, 4)) - (peW?.years || 10)}${pe.series.at(-1).d.slice(4)}`).map((p) => ({ d: p.d, pe: p.v }))}
                stats={peW ? { avg: peW.mean, sd: peW.sd } : null} height={240} title="P/E relativo" decimals={2} />
              <div className="card-foot">
                <span>
                  P/E de worldperatio sobre el ETF de referencia de cada país (mensual; el último punto, diario). Cociente bajo su media = {A.name} cotiza a un múltiplo
                  más bajo que lo habitual frente a {B.name}. Control de calidad igual que en Valuación: menos de 10% de meses repetidos y ventana posterior al lanzamiento
                  de los dos ETF.{(A.id === 'eu' || B.id === 'eu') && ' Eurozona: worldperatio solo publica Europa (VGK).'}
                </span>
                <Source source="Cálculo propio con worldperatio" url="https://worldperatio.com/" />
              </div>
            </>
          )}
        </section>
      )}
      <section className="card verdict" id="cmp-verdict">
        <h3>Conclusión: ¿{A.name} o {B.name}?</h3>
        <div className={`verdict-box v-${sig.verdict.kind}`}>
          <span className="verdict-text">{sig.verdict.fav && <Flag id={sig.verdict.fav.id} />}{sig.verdict.text}</span>
          <span className="muted">Puntaje {sig.total > 0 ? '+' : ''}{fmtNum(sig.total * 100, 0)} de ±100 ({sig.total >= 0 ? `+ favorece a ${A.name}` : `− favorece a ${B.name}`}); {sig.agree} de {sig.factors.filter((x) => x.w > 0).length} señales con peso en el mismo sentido</span>
        </div>
        <div className="tbl-wrap"><table className="tbl sig-tbl">
          <thead><tr><th>Señal</th><th>Lectura</th><th>Favorece a</th><th>Peso</th></tr></thead>
          <tbody>
            {sig.factors.map((x) => (
              <tr key={x.key} className={x.w ? '' : 'sig-info'}>
                <td className={`name${x.bad ? ' warn-txt' : ''}`}>{x.label}</td>
                <td>{x.detail}</td>
                <td>{x.bad ? '—' : <ScoreBadge score={x.score} A={A} B={B} />}</td>
                <td className="num">{x.w ? `${x.w}%` : 'informativo'}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
        {pair?.hedge && <HedgeBox A={A} B={B} hedge={pair.hedge} fav={sig.verdict.fav} />}
        <ul className="verdict-notes">
          {sig.earningsDriven && <li>El precio relativo está {sig.earningsDriven === 'a' ? `bajo para ${A.name}` : `alto para ${A.name}`}, pero el P/E relativo no: la caída del cociente se explica por las ganancias, no por un abaratamiento. No es una señal de valor.</li>}
          {pol.length > 0 && <li className="warn-txt">Eventos políticos en los próximos 6 meses (no entran en el modelo): {pol.map((e) => `${fmtDate(e.date)} ${e.event}${e.tentative ? ' (previsto)' : ''}`).join(' · ')}.</li>}
          {pair?.meanReversion && !pair.meanReversion.stationary && <li>El cociente de 5 años no pasa la prueba de reversión a la media (ADF): en la prueba hacia atrás, el z del precio solo anticipó rendimientos en los pares que sí la pasan. Por eso hoy la reversión no pesa.</li>}
          {sig.verdict.kind === 'strong' && <li>Señal contundente: puntaje de al menos ±45 y casi todas las señales con peso en el mismo sentido. En la prueba hacia atrás, estas señales acertaron más de la mitad de las veces (ver abajo).</li>}
          {sig.verdict.kind !== 'strong' && <li>Para recomendar long/short hace falta un puntaje de al menos ±45 con casi todas las señales con peso en el mismo sentido; hoy no se cumple.</li>}
          <li>El puntaje de cada señal va de −100 a +100 según su propia escala (z del P/E o del precio: z ±2 = ±100; momentum: ±10% en 13 semanas = ±100; tasas: ±75 pb = ±100). ±100 quiere decir que la señal está al tope, no que el cociente esté a esa distancia de su media.</li>
          <li>Modelo calibrado con datos públicos (ver la prueba hacia atrás); no es una recomendación de inversión. No incluye riesgo político ni liquidez.</li>
        </ul>
      </section>
    </>
  );
}

/** Cómo armar el par: monto a vender del otro por cada USD 100 comprados del favorecido (beta y volatilidad, 2 años de datos semanales). */
function HedgeBox({ A, B, hedge, fav }) {
  const long = fav || A, short = long.id === A.id ? B : A;
  const vL = long.id === A.id ? hedge.volA : hedge.volB, vS = long.id === A.id ? hedge.volB : hedge.volA;
  const beta = hedge.corr * vL / vS;
  return (
    <div className="hedge-box">
      <b>Cómo armar el par{fav ? '' : ' (si se hiciera)'}:</b> por cada USD 100 comprados de {long.name}, vender
      {' '}<b>USD {fmtNum(beta * 100, 0)}</b> de {short.name} para neutralizar la beta, o <b>USD {fmtNum((vL / vS) * 100, 0)}</b> para igualar la volatilidad.
      <span className="muted"> Volatilidad anual {long.name} {fmtNum(vL, 0)}% y {short.name} {fmtNum(vS, 0)}%; correlación {fmtNum(hedge.corr, 2)} ({hedge.weeks} semanas).
      {hedge.corr < 0.5 && ' Con correlación baja la cobertura es imperfecta: el par conserva mucho riesgo propio.'}</span>
    </div>
  );
}

// ---------- 10 principales tenencias de cada ETF (EDGAR + Yahoo) ----------
const HOLD_COLS = [
  ['peFwd', 'P/E fwd', 'Precio ÷ ganancia por acción esperada de los próximos 12 meses (consenso de Yahoo: año fiscal en curso y próximo, ponderados)'],
  ['pe', 'P/E 12m', 'Capitalización ÷ resultado neto de los últimos 12 meses (EDGAR)'],
  ['evEbitda', 'EV/EBITDA 12m', 'Valor de la empresa (capitalización + deuda − caja e inversiones corrientes) ÷ EBITDA de los últimos 12 meses (EDGAR). No hay EBITDA forward gratuito. Sin dato para bancos y aseguradoras'],
  ['psFwd', 'P/S fwd', 'Capitalización ÷ ventas esperadas de los próximos 12 meses (consenso de Yahoo)'],
  ['ps', 'P/S 12m', 'Capitalización ÷ ventas de los últimos 12 meses (EDGAR)'],
];
/** Celda de ratio: en color si se aparta 15% o más de la mediana de las 10 (verde = más barata). */
const RatioCell = ({ v, med, bold }) => {
  if (v == null || !Number.isFinite(v)) return <td className="num muted">—</td>;
  const dev = med ? v / med - 1 : null;
  const cls = dev != null && Math.abs(dev) >= 0.15 ? pn(-dev) : '';
  const txt = fmtNum(v, v >= 100 ? 0 : 1);
  return <td className={`num ${cls}`} title={dev == null ? undefined : `${dev > 0 ? '+' : ''}${fmtNum(dev * 100, 0)}% contra la mediana de las 10`}>{bold ? <b>{txt}</b> : txt}</td>;
};
function HoldingsCard({ sectors }) {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  const [sel, setSelState] = useState(() => { try { return localStorage.getItem('holdEtf') || 'XLK'; } catch { return 'XLK'; } });
  const setSel = (v) => { setSelState(v); try { localStorage.setItem('holdEtf', v); } catch { /* sin almacenamiento */ } };
  const [sort, setSort] = useState({ k: 'weight', dir: -1 });
  useEffect(() => {
    const mock = new URLSearchParams(location.search).has('mock');
    (mock ? import('../mock-data.json').then((m) => m.default.hold) : fetch('/api/country?c=hold').then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText); return j; }))
      .then(setD).catch((e) => setErr(e.message));
  }, []);
  const E = d?.etfs?.find((e) => e.ticker === sel) || d?.etfs?.[0];
  const sec = sectors.find((r) => r.ticker === E?.ticker);
  const val = (r, k) => (r[k] == null || !Number.isFinite(r[k]) ? null : r[k]);
  const list = E ? [...E.top].sort((a, b) => {
    if (sort.k === 'name') return sort.dir * a.ticker.localeCompare(b.ticker);
    const x = val(a, sort.k), y = val(b, sort.k);
    if (x == null) return 1; if (y == null) return -1;
    return sort.dir * (x - y);
  }) : [];
  const th = (k, label, title, cls = 'num') => (
    <th className={`${cls} sortable`} title={title} aria-sort={sort.k === k ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}
      onClick={() => setSort((s) => ({ k, dir: s.k === k ? -s.dir : k === 'weight' || k === 'mcap' ? -1 : 1 }))} style={{ cursor: 'pointer' }}>
      {label}{sort.k === k ? (sort.dir > 0 ? ' ▲' : ' ▼') : ''}
    </th>
  );
  const stale = E?.top.filter((t) => t.fwdStale).map((t) => t.ticker) || [];
  return (
    <section className="card" id="sec-holdings">
      <h3>Las 10 principales tenencias de cada ETF: ratios por empresa</h3>
      <p className="lead small">
        Para bajar de un sector barato a las empresas que lo componen. Forward = consenso de analistas de los próximos 12 meses (Yahoo); 12m = últimos
        12 meses informados a la SEC (EDGAR, 10-K y 10-Q). En color, lo que se aparta 15% o más de la mediana de las 10: <span className="mk-pos">verde</span> más
        barata, <span className="mk-neg">rojo</span> más cara. Clic en un encabezado para ordenar.
      </p>
      {err ? <div className="empty">No se pudo leer la foto de tenencias: {err}</div> : !d ? <div className="empty">Cargando tenencias…</div> : !E ? (
        <div className="empty">{d.errors?.[0]?.message || 'Sin foto de tenencias todavía'}</div>
      ) : (
        <>
          <div className="seg" role="tablist" aria-label="ETF" style={{ flexWrap: 'wrap', marginBottom: 10 }}>
            {d.etfs.map((e) => <button key={e.ticker} role="tab" aria-selected={e.ticker === E.ticker} className={e.ticker === E.ticker ? 'on' : ''} onClick={() => setSel(e.ticker)}>{e.ticker}</button>)}
          </div>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  {th('name', 'Empresa', 'Ticker y razón social (SEC)', '')}
                  {th('weight', 'Peso', 'Peso en el ETF (State Street)')}
                  {th('mcap', 'Cap. (USD MM)', 'Capitalización bursátil en miles de millones de USD')}
                  {HOLD_COLS.map(([k, l, t]) => <React.Fragment key={k}>{th(k, l, t)}</React.Fragment>)}
                  <th className="num" title="Último período informado a la SEC">Últ. balance</th>
                </tr>
              </thead>
              <tbody>
                {list.map((t) => (
                  <tr key={t.ticker}>
                    <td>
                      <span className="tkr-badge">{t.ticker}</span>{' '}
                      {t.edgar ? <a href={t.edgar} target="_blank" rel="noreferrer" title={t.sic || undefined}>{t.name}</a> : t.name}
                    </td>
                    <td className="num">{fmtNum(t.weight, 1)}%</td>
                    <td className="num">{t.mcap == null ? '—' : fmtNum(t.mcap / 1e9, 0)}</td>
                    {HOLD_COLS.map(([k], i) => (k === 'evEbitda' && t.financial
                      ? <td key={k} className="num muted" title="Banco o aseguradora: el EV/EBITDA no aplica (la deuda es parte del negocio)">n/a</td>
                      : <RatioCell key={k} v={t[k]} med={E.median?.[k]} bold={i === 0} />))}
                    <td className="num muted">{t.fiscalEnd ? fmtDate(t.fiscalEnd) : '—'}</td>
                  </tr>
                ))}
              </tbody>
              <tbody className="ref">
                <tr>
                  <td><b>Mediana de las 10</b></td><td className="num">{fmtNum(E.top.reduce((s, t) => s + t.weight, 0), 0)}%</td><td className="num">—</td>
                  {HOLD_COLS.map(([k]) => <td key={k} className="num"><b>{num(E.median?.[k])}</b></td>)}<td />
                </tr>
                {sec?.ssga?.peFwd != null && (
                  <tr>
                    <td className="muted">ETF completo ({E.ticker}, State Street)</td><td className="num muted">{E.count ? `${E.count} acc.` : ''}</td><td />
                    <td className="num muted" title="P/E FY1 de State Street: próximo año fiscal, promedio armónico de todas las acciones del fondo">{num(sec.ssga.peFwd)}</td>
                    <td colSpan={HOLD_COLS.length} />
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="card-foot">
            <span>
              Tenencias de State Street al {fmtDate(E.asOf)}; ratios calculados el {fmtDate(d.date)} (cálculo propio, con el cierre del día). EDGAR: resultado neto,
              ventas, EBITDA (resultado operativo + amortizaciones; si no hay operativo, antes de impuestos + intereses + amortizaciones), deuda financiera y caja del
              último balance. Capitalización y consenso de Yahoo; si Yahoo no responde se usa su último dato (hasta 10 días).
              {stale.length > 0 && <> Forward de días anteriores: {stale.join(', ')}.</>}
              {' '}<b>Ojo:</b> el consenso suele ser de EPS ajustado (sin amortización de adquisiciones ni pagos en acciones) y el P/E de 12 meses es contable (GAAP):
              en empresas con muchas adquisiciones (p.ej. Broadcom) la diferencia entre las dos columnas no es solo crecimiento esperado. Para comparar empresas, usar el forward.
              {' '}Con pérdidas, el P/E queda vacío. La SEC no tiene a todas las empresas al día (p.ej. si falta un trimestre en XBRL el dato de 12 meses queda vacío).
            </span>
            <Source source="SEC EDGAR (XBRL)" url="https://www.sec.gov/search-filings/edgar-application-programming-interfaces" />
            <Source source="Yahoo Finance (consenso)" url={`https://finance.yahoo.com/quote/${E.top[0]?.ticker}/analysis`} />
            <Source source="State Street (tenencias)" url={`https://www.ssga.com/us/en/intermediary/etfs/funds/${E.ticker.toLowerCase()}`} />
          </div>
        </>
      )}
    </section>
  );
}

/** Prueba hacia atrás del modelo: cómo le fue a cada factor y al veredicto, con el modelo actual (v2) y el anterior (v1). */
function BacktestCard({ endpoint = 'bt', unit = 'países', models = [['v3', 'Actual (v3)'], ['v2', 'v2 (sin tasa real, dólar ni EMBI)'], ['v1', 'v1 (original)']], note = null }) {
  const [bt, setBt] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    setBt(null); setErr(null);
    const mock = new URLSearchParams(location.search).has('mock');
    (mock ? import('../mock-data.json').then((m) => m.default[endpoint]) : fetch(`/api/country?c=${endpoint}`).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText); return j; }))
      .then(setBt).catch((e) => setErr(e.message));
  }, [endpoint]);
  const r = bt?.h26;
  const pct = (x, d = 0) => (x == null ? '—' : `${fmtNum(x * 100, d)}%`);
  const ret = (x) => (x == null ? '—' : `${x > 0 ? '+' : ''}${fmtNum(x, 1)}%`);
  const ic = (x) => (x == null ? '—' : `${x > 0 ? '+' : ''}${fmtNum(x, 2)}`);
  return (
    <details className="card collapsible" id="cmp-backtest">
      <summary><h3>Prueba hacia atrás del modelo (55 pares de {unit}, rendimiento del cociente a 26 semanas)</h3>
        {r && <span className="muted">señales fuertes: {pct(r.models[models[0][0]].oos.strong?.hit)} de acierto, {ret(r.models[models[0][0]].oos.strong?.avg)} en promedio ({r.split.slice(0, 4)}–{r.to.slice(0, 4)}) · clic para ver el detalle</span>}
      </summary>
      {err ? <div className="empty">No se pudo calcular: {err}</div> : !r ? <div className="empty">Calculando 10 años de señales…</div> : (
        <>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Modelo</th><th>Período</th><th className="num">Señales "long/short"</th><th className="num">Acierto</th><th className="num">Rend. medio a favor</th><th className="num">Sesgos: acierto</th><th className="num">Rend. medio</th></tr></thead>
            <tbody>
              {models.flatMap(([k, l]) => [['is', `${r.from.slice(0, 4)}–${r.split.slice(0, 4)}`], ['oos', `${r.split.slice(0, 4)}–${r.to.slice(0, 4)}`]].map(([p, per]) => {
                const m = r.models[k][p];
                return (
                  <tr key={k + p} className={k !== models[0][0] ? 'sig-info' : ''}>
                    <td className="name">{l}</td><td>{per}</td><td className="num">{fmtNum(m.strong?.n, 0)}</td><td className="num"><b>{pct(m.strong?.hit)}</b></td>
                    <td className="num"><b>{ret(m.strong?.avg)}</b></td><td className="num">{pct(m.tilt?.hit)}</td><td className="num">{ret(m.tilt?.avg)}</td>
                  </tr>
                );
              }))}
            </tbody>
          </table></div>
          <div className="tbl-wrap"><table className="tbl">
            <thead><tr><th>Factor</th><th className="num">Correlación con el rendimiento futuro (IC)</th><th className="num">1ª mitad</th><th className="num">2ª mitad</th><th className="num">Acierto</th><th>En el modelo</th></tr></thead>
            <tbody>
              {r.factors.map((f) => (
                <tr key={f.key}>
                  <td className="name">{f.label}</td><td className="num"><b>{ic(f.all.ic)}</b></td><td className="num">{ic(f.is.ic)}</td><td className="num">{ic(f.oos.ic)}</td><td className="num">{pct(f.all.hit)}</td>
                  <td>{f.model?.w ? `${f.model.w}%${f.model.sign < 0 ? ', en contra' : ''}${f.model.needsMeanReversion ? ', solo si revierte' : ''}` : 'informativo'}</td>
                </tr>
              ))}
              {r.meanReversion && <tr><td className="name">Reversión, solo pares que pasan la prueba ADF</td><td className="num"><b>{ic(r.meanReversion.stationary.ic)}</b></td><td colSpan={2} className="muted">vs {ic(r.meanReversion.nonStationary.ic)} en los que no</td><td className="num">{pct(r.meanReversion.stationary.hit)}</td><td>{endpoint === 'bt' ? 'filtro del factor de reversión' : 'se muestra en la lectura'}</td></tr>}
            </tbody>
          </table></div>
          <div className="card-foot">
            <span>
              {note && <>{note} </>}Cada semana desde {r.from} se recalculan las señales con la información disponible en ese momento ({endpoint === 'bt' ? 'IPC con 45 días de rezago, ' : ''}P/E mensual,
              ventanas que terminan en esa fecha) y se comparan con el rendimiento del cociente de los ETF en las 26 semanas siguientes. IC = correlación entre
              la señal y ese rendimiento (0 = nada; con datos de mercado, 0,05–0,10 ya es útil). Acierto = la señal acertó el sentido.{endpoint === 'bt' && ' Las tasas son la de política (en vivo, igual).'}
              <b> Cuidado:</b> los pesos y signos se eligieron mirando toda la historia (se quedaron los factores que apuntan igual en las
              dos mitades); las ventanas se superponen y los pares están correlacionados, así que la evidencia es moderada.
              {endpoint === 'bt' && ' Momentum, tasas, tasa real, dólar y EMBI funcionan "en contra": los movimientos de 3 meses tendieron a revertirse. Moneda, inflación y términos de intercambio no mostraron poder estable. EMBI solo para América Latina.'}
            </span>
            <Source source={endpoint === 'bt' ? 'Cálculo propio: Yahoo, worldperatio y BIS' : 'Cálculo propio: Yahoo y worldperatio'} url={endpoint === 'bt' ? 'https://data.bis.org/' : 'https://finance.yahoo.com/'} />
          </div>
        </>
      )}
    </details>
  );
}

/** Matriz de valuación relativa: z de cada par (fila / columna). Clic = comparar ese par. */
function PairsMatrix({ countries, onPick, a, b, endpoint = 'pairs', sectors = false }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [mode, setMode] = useState(sectors ? 'price' : 'pe');
  useEffect(() => {
    setData(null); setErr(null);
    if (new URLSearchParams(location.search).has('mock')) { import('../mock-data.json').then((m) => setData(m.default[endpoint])).catch(() => {}); return; }
    fetch(`/api/country?c=${endpoint}`).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText); setData(j); }).catch((e) => setErr(e.message));
  }, [endpoint]);
  const name = (id) => (sectors ? data?.sectors?.find((x) => x.id === id)?.name : countries.find((p) => p.id === id)?.name) || id.toUpperCase();
  const ids = sectors ? (data?.sectors || []).map((x) => x.id) : (data?.countries || []).filter((id) => countries.some((p) => p.id === id));
  const cell = (x, y) => data?.cells.find((c) => c.a === x && c.b === y);
  const val = (c) => (c ? (mode === 'pe' ? c.zPe : c.zPrice) : null);
  return (
    <section className="card" id="cmp-matrix">
      <h3>Matriz de valuación relativa (z de cada par: fila / columna)</h3>
      <div className="ratio-head">
        <div className="seg" role="group" aria-label="Medida">
          {[['pe', 'P/E relativo'], ['price', 'Precio relativo (5 años)']].map(([k, l]) => <button key={k} className={mode === k ? 'on' : ''} aria-pressed={mode === k} onClick={() => setMode(k)}>{l}</button>)}
        </div>
        <span className="muted">Negativo = {sectors ? 'el sector' : 'el país'} de la fila está barato frente al de la columna, respecto de su historia. Clic en una celda para compararlos.</span>
      </div>
      {err ? <div className="empty">No se pudo armar la matriz: {err}</div> : !data ? <div className="empty">Calculando 110 pares…</div> : (
        <div className="tbl-wrap"><table className="tbl zmx">
          <thead><tr><th />{ids.map((y) => <th key={y} title={name(y)}>{sectors ? y : <Flag id={y} />}</th>)}</tr></thead>
          <tbody>
            {ids.map((x) => (
              <tr key={x}>
                <td className="name"><span className="cell-flag">{!sectors && <Flag id={x} />}{sectors ? `${x} · ${name(x)}` : name(x)}</span></td>
                {ids.map((y) => {
                  if (x === y) return <td key={y} className="zc zc-self" />;
                  const c = cell(x, y), v = val(c);
                  const tone = v == null ? '' : v <= -1 ? 'zc-cheap2' : v <= -0.5 ? 'zc-cheap' : v >= 1 ? 'zc-rich2' : v >= 0.5 ? 'zc-rich' : '';
                  const on = x === a && y === b;
                  return (
                    <td key={y} className={`zc ${tone} ${on ? 'zc-on' : ''}`}>
                      <button onClick={() => onPick(x, y)} title={`${name(x)} / ${name(y)}: z ${v == null ? 'sin dato' : fmtNum(v, 2)}${mode === 'pe' && c?.peYears ? ` (${c.peYears} años)` : ''}`}>{v == null ? '—' : `${v > 0 ? '+' : ''}${fmtNum(v, 1)}`}</button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      <div className="card-foot">
        <span>P/E relativo: worldperatio, ventana de 10 años si pasa el control de calidad de las dos series; si no, 3 años. Precio relativo: {sectors ? 'SPDR' : 'ETF MSCI'} con dividendos, 5 años.
          Color: azul = barato (z ≤ −0,5; más intenso ≤ −1), naranja = caro (≥ +0,5; más intenso ≥ +1). Cada par aparece dos veces con signo opuesto.</span>
        <Source source="Cálculo propio con Yahoo Finance y worldperatio" url="https://worldperatio.com/" />
      </div>
    </section>
  );
}
function ScoreBadge({ score, A, B }) {
  if (Math.abs(score) < 0.15) return <span className="muted">Neutral</span>;
  const p = score > 0 ? A : B;
  return <span className={`sig-badge ${score > 0 ? 'sb-a' : 'sb-b'}`}><Flag id={p.id} />{p.name} {score > 0 ? '▲' : '▼'} {fmtNum(Math.abs(score) * 100, 0)}</span>;
}

/** Sectores de EE.UU. (SPDR): par, conclusión con el modelo s1, cobertura, prueba hacia atrás y matriz. */
// Promedio de 20 años del P/E forward de 12 meses por sector del S&P 500 (Morgan Stanley & Co. Research, tabla "S&P 500 Sector Performance and
// Valuation" al 4-dic-2026; cargado a mano: no hay fuente automática gratuita). XLC = "Telecommunication Services" en la tabla. Actualizar a mano.
const SECTOR_PE_FWD_20Y = { asOf: '2026-12-04', source: 'Morgan Stanley & Co. Research', values: { SPY: 16.51, XLE: 14.05, XLB: 16.0, XLI: 17.24, XLY: 21.03, XLP: 18.12,
  XLV: 15.16, XLF: 13.06, XLK: 18.82, XLC: 16.08, XLU: 16.17, XLRE: 16.46 } };
const SECTOR_LIST = [['XLK', 'Tecnología'], ['XLC', 'Comunicaciones'], ['XLY', 'Consumo discrecional'], ['XLP', 'Consumo básico'], ['XLE', 'Energía'], ['XLF', 'Financiero'],
  ['XLV', 'Salud'], ['XLI', 'Industrial'], ['XLB', 'Materiales'], ['XLRE', 'Real estate'], ['XLU', 'Servicios públicos']].map(([id, name]) => ({ id, name }));
function SectorCompare() {
  const read = (k, d) => { try { return localStorage.getItem(k) || d; } catch { return d; } };
  const [a, setA0] = useState(() => read('cmp.sa', 'XLK'));
  const [b, setB0] = useState(() => read('cmp.sb', 'XLU'));
  const setA = (v) => { setA0(v); try { localStorage.setItem('cmp.sa', v); } catch { /* */ } };
  const setB = (v) => { setB0(v); try { localStorage.setItem('cmp.sb', v); } catch { /* */ } };
  const [pair, setPair] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    let off = false;
    setPair(null); setErr(null);
    const mock = new URLSearchParams(location.search).has('mock');
    (mock ? import('../mock-data.json').then((m) => { const p = m.default.spair; if (p?.a === a && p?.b === b) return p; throw new Error('En modo de ejemplo solo está el par XLK–XLU'); })
      : fetch(`/api/country?c=spair&a=${a}&b=${b}`).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText); return j; }))
      .then((p) => !off && setPair(p)).catch((e) => !off && setErr(e.message));
    return () => { off = true; };
  }, [a, b]);
  // Fundamentos de State Street (los mismos de Valuación): P/E forward, crecimiento esperado de ganancias, P/B y flujos.
  const [val, setVal] = useState(null);
  useEffect(() => {
    const mock = new URLSearchParams(location.search).has('mock');
    (mock ? import('../mock-data.json').then((m) => m.default.val) : fetch('/api/country?c=val').then((r) => (r.ok ? r.json() : null))).then(setVal).catch(() => {});
  }, []);
  const A = SECTOR_LIST.find((x) => x.id === a), B = SECTOR_LIST.find((x) => x.id === b);
  const sig = sectorSignals(A, B, pair);
  const row = (id) => val?.sectors?.rows?.find((r) => r.ticker === id || r.cid === id);
  const ra = row(a), rb = row(b);
  const w = pair?.win?.y5;
  const zTxt = (x) => (x == null ? '—' : `${x.z > 0 ? '+' : ''}${fmtNum(x.z, 2)}`);
  const sel = (v, on, other) => (
    <select className="cmp-sector" value={v} onChange={(e) => on(e.target.value)} aria-label="Sector">
      {SECTOR_LIST.filter((x) => x.id !== other).map((x) => <option key={x.id} value={x.id}>{x.id} · {x.name}</option>)}
    </select>
  );
  return (
    <>
      <div className="cmp-pick">
        {sel(a, setA, b)}
        <button className="btn swap" onClick={() => { setA(b); setB(a); }} aria-label="Intercambiar sectores">⇄</button>
        {sel(b, setB, a)}
      </div>
      <section className="card" id="cmp-ratio">
        <h3>Precio relativo {A.name} / {B.name} ({a}/{b}, con dividendos, velas semanales)</h3>
        {err ? <div className="empty">No se pudo calcular: {err}</div> : !pair ? <div className="empty">Cargando 10 años de precios…</div> : (
          <>
            <div className="ratio-z">z 3 años <b>{zTxt(pair.win.y3)}</b> · 5 años <b>{zTxt(pair.win.y5)}</b> · 10 años <b>{zTxt(pair.win.y10)}</b> · 13 semanas {pair.stats.chg13 > 0 ? '+' : ''}{fmtNum(pair.stats.chg13, 1)}%
              {pair.meanReversion && <> · prueba de reversión (ADF): <b>{pair.meanReversion.stationary ? `sí, vida media ~${fmtNum(pair.meanReversion.halfLife, 0)} semanas` : 'no pasa'}</b></>}</div>
            {w && <CandleChart candles={pair.candles.slice(-261)} mean={w.mean} sd={w.sd} />}
            <div className="card-foot"><span>Cociente de los SPDR con dividendos (Yahoo). Sube = {A.name} rinde más. Media y desvíos de 5 años.</span><Source source="Cálculo propio con Yahoo Finance" url={`https://finance.yahoo.com/quote/${a}`} /></div>
          </>
        )}
      </section>
      {pair && (
        <section className="card verdict" id="cmp-verdict">
          <h3>Conclusión: ¿{A.name} o {B.name}?</h3>
          <div className={`verdict-box v-${sig.verdict.kind}`}>
            <span className="verdict-text">{sig.verdict.text}</span>
            <span className="muted">Puntaje {sig.total > 0 ? '+' : ''}{fmtNum(sig.total * 100, 0)} de ±100 ({sig.total >= 0 ? `+ favorece a ${A.name}` : `− favorece a ${B.name}`})</span>
          </div>
          <div className="tbl-wrap"><table className="tbl sig-tbl">
            <thead><tr><th>Señal</th><th>Lectura</th><th>Favorece a</th><th>Peso</th></tr></thead>
            <tbody>
              {sig.factors.map((x) => (
                <tr key={x.key} className={x.w ? '' : 'sig-info'}>
                  <td className="name">{x.label}</td><td>{x.detail}</td><td><ScoreBadge score={x.score} A={A} B={B} /></td><td className="num">{x.w ? `${x.w}%` : 'informativo'}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
          {pair.macro && (
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>Variable macro (13 semanas al {fmtDate(pair.macro.asOf)})</th><th className="num">Sensibilidad del cociente</th><th className="num">Cambio</th><th className="num">Aporte al cociente</th></tr></thead>
              <tbody>{pair.macro.parts.map((p) => (
                <tr key={p.key}><td className="name">{p.label}</td><td className="num">{fmtNum(p.beta, 2)}</td>
                  <td className="num">{['y10', 'curve'].includes(p.key) ? `${p.trend > 0 ? '+' : ''}${fmtNum(p.trend * 100, 0)} pb` : `${p.trend > 0 ? '+' : ''}${fmtNum(p.trend * 100, 1)}%`}</td>
                  <td className="num">{p.contrib > 0 ? '+' : ''}{fmtNum(p.contrib, 1)}%</td></tr>
              ))}</tbody>
            </table></div>
          )}
          {(ra || rb) && (
            <div className="tbl-wrap"><table className="tbl">
              <thead><tr><th>Fundamentos (State Street)</th><th className="num">{a}</th><th className="num">{b}</th></tr></thead>
              <tbody>
                {[['P/E forward (12 meses)', (r) => fmtNum(r?.ssga?.peFwd, 1)], ['Crecimiento esperado de ganancias (%)', (r) => fmtNum(r?.ssga?.epsGrowth, 1)],
                  ['P/B', (r) => fmtNum(r?.ssga?.pb, 2)], ['Flujos del ETF, 1 mes (USD M)', (r) => fmtNum(r?.flows?.m1, 0)], ['Flujos del ETF, 3 meses (USD M)', (r) => fmtNum(r?.flows?.m3, 0)]]
                  .map(([l, f]) => <tr key={l}><td className="name">{l}</td><td className="num">{f(ra)}</td><td className="num">{f(rb)}</td></tr>)}
              </tbody>
            </table></div>
          )}
          {pair.hedge && <HedgeBox A={A} B={B} hedge={pair.hedge} fav={sig.verdict.fav} />}
          <ul className="verdict-notes">
            {pair.pe?.anomalyNotes?.length > 0 && <li className="warn-txt">{pair.pe.anomalyNotes.join('. ')}.</li>}
            <li>Modelo de sectores calibrado con la prueba hacia atrás (abajo): reversión del precio relativo 70% y momentum de 12 meses 30%. P/E relativo, momentum
              de 13 semanas y sensibilidad macro se muestran pero no pesan: cambiaron de signo entre períodos. Sensibilidad macro = regresión de 3 años de los
              rendimientos semanales del cociente contra tasa 10 años, pendiente 10Y − 3M, crédito (HYG/IEF), dólar y petróleo; aporte = sensibilidad × cambio de 13 semanas.</li>
            <li>No es una recomendación de inversión.</li>
          </ul>
        </section>
      )}
      <BacktestCard endpoint="sbt" unit="sectores" models={[['s1', 'Actual (s1)'], ['base', 'Sin calibrar']]} note="Desde 2021 (la reversión necesita 5 años de historia)." />
      <PairsMatrix endpoint="spairs" sectors a={a} b={b} onPick={(x, y) => { setA(x); setB(y); document.getElementById('cmp-ratio')?.scrollIntoView({ behavior: 'smooth' }); }} />
    </>
  );
}

export function ComparePanel(props) {
  const [mode, setMode0] = useState(() => { try { return localStorage.getItem('cmp.mode') || 'countries'; } catch { return 'countries'; } });
  const setMode = (m) => { setMode0(m); try { localStorage.setItem('cmp.mode', m); } catch { /* */ } };
  return (
    <>
      <div className="seg cmp-mode" role="group" aria-label="Comparar">
        {[['countries', 'Países'], ['sectors', 'Sectores de EE.UU.']].map(([k, l]) => <button key={k} className={mode === k ? 'on' : ''} aria-pressed={mode === k} onClick={() => setMode(k)}>{l}</button>)}
      </div>
      {mode === 'sectors' ? <div className="panel"><SectorCompare /></div> : <CountryCompare {...props} />}
    </>
  );
}

function CountryCompare({ countries, a, b, setA, setB }) {
  const A = countries.find((p) => p.id === a);
  const B = countries.find((p) => p.id === b);
  if (!A || !B) return <div className="empty big">Cargando países…</div>;
  const kA = (k) => kpiByKey(A, k);
  const kB = (k) => kpiByKey(B, k);
  const fxInvert = (p) => !['eu', 'us'].includes(p.id);
  const lines = [{ key: 'a', label: A.name }, { key: 'b', label: B.name }];
  const charts = [
    { id: 'policy', title: 'Tasa de política', unit: '%', step: true },
    { id: 'cpi', title: 'Inflación a/a', unit: '%' },
    { id: 'y2', title: 'Bono ~2 años', unit: '%' },
  ].map((c) => ({ ...c, lines: lines.map((l) => ({ ...l, step: c.step })), data: joinAB(kA(c.id)?.spark, kB(c.id)?.spark) }));
  charts.push({
    id: 'fx', title: 'Moneda local vs USD (base 100; sube = se aprecia)', unit: '', lines,
    data: joinAB(base100(kA('fx')?.spark, fxInvert(A)), base100(kB('fx')?.spark, fxInvert(B))),
  });

  const nextCb = (p) => p.calendar?.find((e) => e.kind === 'cb');
  return (
    <div className="panel">
      <div className="cmp-pick">
        <CountrySelect value={a} onChange={setA} countries={countries} other={b} />
        <button className="btn swap" onClick={() => { setA(b); setB(a); }} aria-label="Intercambiar países">⇄</button>
        <CountrySelect value={b} onChange={setB} countries={countries} other={a} />
      </div>

      <section className="card" id="cmp-table">
        <h3>Lado a lado</h3>
        <div className="tbl-wrap">
          <table className="tbl cmp-tbl">
            <thead>
              <tr>
                <th>Variable</th>
                <th><span className="th-flag"><Flag id={A.id} />{A.name}</span></th><th>3 meses</th><th>12 meses</th>
                <th><span className="th-flag"><Flag id={B.id} />{B.name}</span></th><th>3 meses</th><th>12 meses</th>
                <th>Diferencia</th>
              </tr>
            </thead>
            <tbody>
              {CMP_ROWS.map((r) => {
                const x = kA(r.k), y = kB(r.k);
                const pct = x?.unit === '%' && y?.unit === '%' && x.value != null && y.value != null;
                const diff = pct ? (x.value - y.value) * 100 : null;
                const cell = (k) => (k?.value == null ? <td className="num">—</td> : (
                  <td className="num" title={k.note || undefined}><b>{fmtNum(k.value, k.decimals ?? 2)}{k.unit}</b>
                    <span className="sub">{k.label}{k.date ? ` · ${MONTHLY_ROWS.has(r.k) && k.date.endsWith('-01') ? fmtMonth(k.date) : fmtDate(k.date)}` : ''}</span></td>
                ));
                return (
                  <tr key={r.k}>
                    <td className="name">{r.label}</td>
                    {cell(x)}
                    <td className="num"><Chg v={x?.trend?.m3} unit={x?.trendUnit} /></td>
                    <td className="num"><Chg v={x?.trend?.m12} unit={x?.trendUnit} /></td>
                    {cell(y)}
                    <td className="num"><Chg v={y?.trend?.m3} unit={y?.trendUnit} /></td>
                    <td className="num"><Chg v={y?.trend?.m12} unit={y?.trendUnit} /></td>
                    <td className="num">{diff == null ? '—' : <b>{`${diff > 0 ? '+' : ''}${fmtNum(diff, 0)} pb`}</b>}</td>
                  </tr>
                );
              })}
              <tr>
                <td className="name">MSCI país (USD, con dividendos), en el año</td>
                <td className="num" colSpan={3}><Chg v={A.equity?.msci?.perf?.ytd} unit="%" /></td>
                <td className="num" colSpan={3}><Chg v={B.equity?.msci?.perf?.ytd} unit="%" /></td>
                <td className="num">{A.equity?.msci?.perf?.ytd != null && B.equity?.msci?.perf?.ytd != null ? <b>{fmtChg(A.equity.msci.perf.ytd - B.equity.msci.perf.ytd, '%').replace('%', ' pp')}</b> : '—'}</td>
              </tr>
              <tr>
                <td className="name">Próxima decisión</td>
                <td className="num" colSpan={3}>{nextCb(A) ? fmtDate(nextCb(A).date) : '—'}</td>
                <td className="num" colSpan={3}>{nextCb(B) ? fmtDate(nextCb(B).date) : '—'}</td>
                <td className="num" />
              </tr>
            </tbody>
          </table>
        </div>
        <div className="card-foot"><span>Diferencia = {A.name} − {B.name}, en puntos básicos (solo tasas). Debajo de cada valor, la serie que usa cada país: no siempre son el mismo instrumento (ver nota en cada panel).</span></div>
      </section>

      <PairAnalysis A={A} B={B} />
      <BacktestCard />
      <PairsMatrix countries={countries} a={a} b={b} onPick={(x, y) => { setA(x); setB(y); document.getElementById('cmp-ratio')?.scrollIntoView({ behavior: 'smooth' }); }} />

      <div className="grid">
        {charts.map((c) => (
          <Card key={c.id} id={`cmp-${c.id}`} title={c.title}>
            <TimeChart chart={c} />
          </Card>
        ))}
      </div>
    </div>
  );
}


// ---------- Crédito soberano en USD ----------
const RANGES = { '1A': 365, '3A': 3 * 365, '5A': 5 * 365, Todo: 1e6 };

/** Spread EMBI por país (BCRD): ranking con variaciones y rango 12m, más historia comparada. */
function EmbiSection({ embi }) {
  const [sel, setSel] = useState(['ar', 'br', 'cl']);
  const [range, setRange] = useState('3A');
  const [sortKey, setSortKey] = useState('last');
  if (!embi) return <div className="card empty">El spread EMBI del BCRD no respondió; probá Recargar.</div>;
  const aggs = embi.countries.filter((c) => ['global', 'latam'].includes(c.id));
  const ctry = embi.countries.filter((c) => !['global', 'latam'].includes(c.id));
  const outlier = (c) => c.last > 2000; // Venezuela en default: fuera de la escala de barras
  const maxBar = Math.max(1, ...ctry.filter((c) => !outlier(c)).map((c) => c.last));
  const sortVal = (c) => (sortKey === 'last' ? c.last : c.chg[sortKey] ?? -1e9);
  // Los países en default (fuera de escala) van siempre al final.
  const ranked = [...ctry].sort((a, b) => (outlier(a) - outlier(b)) || sortVal(b) - sortVal(a));
  const toggle = (id) => setSel((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= 3 ? [...cur.slice(1), id] : [...cur, id]));
  const from = new Date(Date.parse(embi.asOf) - RANGES[range] * 864e5).toISOString().slice(0, 10);
  const idx = embi.dates.map((d, i) => [d, i]).filter(([d]) => d >= from);
  const latam = embi.countries.find((c) => c.id === 'latam');
  const chosen = sel.map((id) => embi.countries.find((c) => c.id === id)).filter(Boolean);
  const chart = {
    title: 'Spread EMBI', unit: ' pb',
    lines: chosen.map((c, i) => ({ key: `k${i}`, label: c.name })),
    data: idx.map(([d, i]) => Object.fromEntries([['d', d], ...chosen.map((c, k) => [`k${k}`, c.values[i]])])),
  };
  const chgCell = (v) => <td className="num"><Chg v={v} unit="pb" /></td>;
  const ust7 = embi.ust7;
  return (
    <>
      <section className="card" id="embi-rank">
        <div className="card-head">
          <h3>Riesgo país: spread EMBI por país</h3>
          <div className="seg" role="group" aria-label="Ordenar por">
            {[['last', 'Spread'], ['m1', '1 mes'], ['y1', '12 meses'], ['ytd', 'En el año']].map(([k, l]) => (
              <button key={k} className={sortKey === k ? 'on' : ''} onClick={() => setSortKey(k)}>{l}</button>
            ))}
          </div>
        </div>
        <div className="embi-aggs">
          {aggs.map((c) => (
            <div key={c.id} className="mini-tile">
              <span className="mt-name">{c.name}</span>
              <span className="mt-last">{fmtNum(c.last, 0)} pb</span>
              <span className="muted" style={{ fontSize: 12.5 }}><Chg v={c.chg.m1} unit="pb" /> 1 mes</span>
            </div>
          ))}
          {ust7 != null && (
            <div className="mini-tile">
              <span className="mt-name">Tesoro EE.UU. 7 años</span>
              <span className="mt-last">{fmtNum(ust7, 2)}%</span>
              <span className="muted" style={{ fontSize: 12.5 }}>base para el rendimiento implícito</span>
            </div>
          )}
        </div>
        <div className="tbl-wrap">
          <table className="tbl usd-rank">
            <thead>
              <tr><th>País</th><th>Spread</th><th className="bar-col">Nivel</th><th>1 día</th><th>1 mes</th><th>3 meses</th><th>12 meses</th><th>En el año</th><th>Rango 12 meses</th><th>Rend. USD aprox.</th></tr>
            </thead>
            <tbody>
              {ranked.map((c) => {
                const pos = c.max1y > c.min1y ? ((c.last - c.min1y) / (c.max1y - c.min1y)) * 100 : 50;
                return (
                  <tr key={c.id} className={sel.includes(c.id) ? 'sel' : ''} onClick={() => toggle(c.id)} style={{ cursor: 'pointer' }} title="Clic para sumarlo o quitarlo del gráfico">
                    <td className="name"><span className="cell-flag"><Flag id={c.cc} />{c.name}</span>{c.stale && <span className="sub">dato al {fmtDate(c.date)}</span>}</td>
                    <td className="num"><b>{fmtNum(c.last, 0)} pb</b></td>
                    <td className="bar-col">{outlier(c) ? <span className="muted" style={{ fontSize: 12 }}>fuera de escala (default)</span> : <span className="hbar" style={{ width: `${Math.max(2, (c.last / maxBar) * 100)}%` }} />}</td>
                    {chgCell(c.chg.d1)}{chgCell(c.chg.m1)}{chgCell(c.chg.m3)}{chgCell(c.chg.y1)}{chgCell(c.chg.ytd)}
                    <td className="num range-cell">
                      <span className="range"><span className="range-dot" style={{ left: `${pos}%` }} /></span>
                      <span className="sub">{fmtNum(c.min1y, 0)} – {fmtNum(c.max1y, 0)}</span>
                    </td>
                    <td className="num">{ust7 != null && !outlier(c) ? `${fmtNum(ust7 + c.last / 100, 2)}%` : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="card-foot">
          <span>Spread del índice J.P. Morgan EMBI Global Diversified de cada país contra Treasuries, en pb, al {fmtDate(embi.asOf)}. Fuente: <a className="src" href={embi.url} target="_blank" rel="noreferrer">Banco Central de la República Dominicana</a> (planilla diaria). Rojo = el spread subió (más riesgo). Rango 12 meses: el punto marca dónde está hoy entre el mínimo y el máximo del año. Rend. USD aprox. = Treasury 7 años + spread (la duration típica del índice); es una referencia, no la TIR de un bono puntual. Hacé clic en un país para sumarlo al gráfico.</span>
        </div>
      </section>

      <section className="card" id="embi-hist">
        <div className="card-head">
          <h3>Historia del spread EMBI</h3>
          <div className="seg" role="group" aria-label="Período">
            {Object.keys(RANGES).map((r) => <button key={r} className={range === r ? 'on' : ''} onClick={() => setRange(r)}>{r}</button>)}
          </div>
        </div>
        <div className="chips" role="group" aria-label="Países (hasta 3)">
          {[latam, ...ranked].filter(Boolean).map((c) => (
            <button key={c.id} className={`chip ${sel.includes(c.id) ? 'on' : ''}`} onClick={() => toggle(c.id)} aria-pressed={sel.includes(c.id)}>
              <Flag id={c.cc} round size={16} />{c.name}
            </button>
          ))}
        </div>
        {chosen.length ? <TimeChart chart={chart} height={300} /> : <div className="empty">Elegí hasta 3 países</div>}
        <div className="card-foot"><span>En pb. Hasta 3 países a la vez. Serie diaria los últimos 60 días, semanal hasta 5 años y mensual antes.</span></div>
      </section>
    </>
  );
}

const SORTS = { s10: 'Spread 10Y', sMean: 'Spread promedio', y10: 'Rendimiento 10Y' };

export function UsdPanel({ data }) {
  const issuers = data?.issuers || [];
  const withData = issuers.filter((i) => i.summary.n > 0);
  const [sel, setSel] = useState(['br', 'mx', 'co']);
  const [mode, setMode] = useState('ytm');
  const [detail, setDetail] = useState('br');
  const [sortKey, setSortKey] = useState('s10');
  const ranked = [...issuers].sort((a, b) => (b.summary[sortKey] ?? -1e9) - (a.summary[sortKey] ?? -1e9));
  const maxSpread = Math.max(1, ...issuers.map((i) => i.summary.s10 ?? i.summary.sMean ?? 0));
  const toggle = (id) => setSel((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= 3 ? [...cur.slice(1), id] : [...cur, id]));
  const series = sel
    .map((id) => issuers.find((i) => i.id === id))
    .filter(Boolean)
    .map((i) => ({
      name: i.name,
      points: i.bonds.filter((b) => !b.stale && b.years <= 40 && (mode === 'ytm' ? b.ytm != null : b.spread != null)).map((b) => ({
        x: b.years, y: mode === 'ytm' ? b.ytm : b.spread, label: `${i.name} ${fmtNum(b.coupon, 3)}% ${b.maturity.slice(0, 4)}`,
        extra: `Precio ${fmtNum(b.price, 2)} al ${fmtDate(b.priceDate)}`,
      })),
    }));
  const ref = mode === 'ytm' ? (data?.ust || []).map((p) => ({ x: p.years, y: p.v })) : [];
  const det = issuers.find((i) => i.id === detail);
  const cell = (v, unit, d = 2) => (v == null ? <span className="muted">—</span> : unit === 'pb' ? `${fmtNum(v, 0)} pb` : `${fmtNum(v, d)}%`);
  if (!issuers.length) return <div className="empty big">Sin datos de bonos</div>;
  return (
    <div className="panel">
      <Errors errors={data?.errors} />
      <p className="lead">
        Lo que el mercado le cobra a cada país por financiarse <b>en dólares</b>: el spread EMBI (riesgo país) y, debajo, las curvas
        armadas con los bonos soberanos en USD de cada emisor. No confundir con los bonos en moneda local.
      </p>
      <EmbiSection embi={data?.embi} />
      <h2 className="section">Curvas por bono (precios indicativos)</h2>

      <section className="card" id="usd-rank">
        <div className="card-head">
          <h3>Rendimiento y spread de los bonos en USD, por emisor</h3>
          <div className="seg" role="group" aria-label="Ordenar por">
            {Object.entries(SORTS).map(([k, l]) => <button key={k} className={sortKey === k ? 'on' : ''} onClick={() => setSortKey(k)}>{l}</button>)}
          </div>
        </div>
        <div className="tbl-wrap">
          <table className="tbl usd-rank">
            <thead>
              <tr><th>Emisor</th><th>Bonos</th><th>Rend. 5Y</th><th>Rend. 10Y</th><th>Spread 5Y</th><th>Spread 10Y</th><th className="bar-col">Spread 10Y vs UST</th><th>Spread prom.</th><th>Plazo máx.</th></tr>
            </thead>
            <tbody>
              {ranked.map((i) => {
                const sp = i.summary.s10 ?? i.summary.sMean;
                return (
                  <tr key={i.id} className={detail === i.id ? 'sel' : ''} onClick={() => setDetail(i.id)} style={{ cursor: 'pointer' }}>
                    <td className="name"><span className="cell-flag"><Flag id={i.cc} />{i.name}</span></td>
                    <td className="num">{i.summary.n}<span className="muted">/{i.summary.total}</span></td>
                    <td className="num">{cell(i.summary.y5)}</td>
                    <td className="num"><b>{cell(i.summary.y10)}</b></td>
                    <td className="num">{cell(i.summary.s5, 'pb')}</td>
                    <td className="num"><b>{cell(i.summary.s10, 'pb')}</b></td>
                    <td className="bar-col">{sp != null && <span className="hbar" style={{ width: `${Math.max(2, (sp / maxSpread) * 100)}%` }} />}</td>
                    <td className="num">{cell(i.summary.sMean, 'pb')}</td>
                    <td className="num">{i.summary.maxYears ? `${fmtNum(i.summary.maxYears, 0)} años` : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="card-foot">
          <span>Rendimiento y spread a 5 y 10 años: interpolados entre los bonos del emisor (sin extrapolar; "—" si no hay bonos a ambos lados del plazo). Spread = rendimiento − Tesoro de EE.UU. al mismo plazo. La barra usa el spread 10Y (o el promedio si no hay). Hacé clic en un emisor para ver sus bonos.</span>
        </div>
      </section>

      <section className="card" id="usd-curves">
        <div className="card-head">
          <h3>Curvas en USD por plazo</h3>
          <div className="seg" role="group" aria-label="Medida">
            <button className={mode === 'ytm' ? 'on' : ''} onClick={() => setMode('ytm')}>Rendimiento</button>
            <button className={mode === 'spread' ? 'on' : ''} onClick={() => setMode('spread')}>Spread vs UST</button>
          </div>
        </div>
        <div className="chips" role="group" aria-label="Emisores (hasta 3)">
          {withData.map((i) => (
            <button key={i.id} className={`chip ${sel.includes(i.id) ? 'on' : ''}`} onClick={() => toggle(i.id)} aria-pressed={sel.includes(i.id)}>
              <Flag id={i.cc} round size={16} />{i.name}
            </button>
          ))}
        </div>
        <CurveChart series={series} benchmark={ref} unit={mode === 'ytm' ? '%' : 'pb'} />
        <div className="card-foot"><span>Hasta 3 emisores a la vez (para que los colores se distingan). Cada punto es un bono con precio de los últimos días; la línea gris punteada es la curva del Tesoro (FRED). Se grafica hasta 40 años: los bonos más largos (México 2110, Perú 2121) están en la tabla.</span></div>
      </section>

      {det && (
        <section className="card" id="usd-bonds">
          <div className="card-head">
            <h3 className="cell-flag"><Flag id={det.cc} />Bonos en USD de {det.name}</h3>
            <select className="sel-sm" value={detail} onChange={(e) => setDetail(e.target.value)} aria-label="Emisor">
              {issuers.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
          </div>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Bono</th><th>Cupón</th><th>Vencimiento</th><th>Precio</th><th>Rendimiento</th><th>Duration</th><th>Spread vs UST</th><th>Precio al</th></tr></thead>
              <tbody>
                {det.bonds.map((b) => (
                  <tr key={b.isin} className={b.stale ? 'stale' : ''}>
                    <td className="name"><a href={b.url} target="_blank" rel="noreferrer">{b.isin}</a><span className="sub">{b.name}</span></td>
                    <td className="num">{fmtNum(b.coupon, 3)}%{b.couponType && b.couponType !== 'Fest' ? <span className="sub">step-up / variable</span> : null}</td>
                    <td className="num">{fmtDate(b.maturity)}<span className="sub">{fmtNum(b.years, 1)} años</span></td>
                    <td className="num">{b.price == null ? '—' : fmtNum(b.price, 2)}</td>
                    <td className="num"><b>{cell(b.ytm)}</b>{b.sched ? <span className="sub">cronograma propio · vida prom. {fmtNum(b.wal, 1)} años</span> : b.amort && <span className="sub">amortizable / step-up (onvista)</span>}</td>
                    <td className="num">{b.dur == null ? '—' : fmtNum(b.dur, 1)}</td>
                    <td className="num">{cell(b.spread, 'pb')}</td>
                    <td className="num">{b.priceDate ? fmtDate(b.priceDate) : '—'}{b.stale && <span className="sub">fuera de la curva</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card-foot">
            <span>Precios limpios indicativos de bolsas alemanas (onvista). Rendimiento en base semestral (como los Treasuries): bonos bullet, cálculo propio desde el precio; Globales de Argentina, cálculo propio con el cronograma de cupones escalonados y amortizaciones (precio por 100 de valor residual; spread contra el Tesoro al plazo de la vida promedio); otros amortizables y step-up (Ecuador y algunos de Panamá y Uruguay), TIR de onvista pasada de anual a semestral: onvista los calcula como si fueran bullet, rinden de menos (contrastar con la fuente local). Duration modificada en años. Los bonos con precio de más de 10 días, en default o sin cupón informado quedan fuera de las curvas (en gris). Lista de bonos al {data.listUpdated ? fmtDate(data.listUpdated) : '—'}.</span>
          </div>
        </section>
      )}
    </div>
  );
}


// ---------- Sostenibilidad: tres brechas y deuda/PBI ----------
const pct = (v, d = 1) => (v == null ? '—' : `${v > 0 ? '+' : ''}${fmtNum(v, d)}%`);
const lvl = (v, d = 1) => (v == null ? '—' : `${fmtNum(v, d)}%`);
/** Celda con signo y color de "holgura": verde si es favorable, rojo si no (siempre con signo). */
// `invert`: para variables donde subir es desfavorable (p.ej. la deuda).
const Signed = ({ v, d = 1, unit = '%', invert = false }) => {
  if (v == null) return <span className="muted">—</span>;
  const good = invert ? v < -0.05 : v > 0.05, bad = invert ? v > 0.05 : v < -0.05;
  return <span className={good ? 'mk-pos' : bad ? 'mk-neg' : ''}>{v > 0 ? '+' : ''}{fmtNum(v, d)}{unit}</span>;
};
const HIGH_INFL = ['ar']; // la fórmula en moneda local no captura el efecto cambiario sobre deuda en USD

const offDate = (x) => (x ? fmtDate(x.d) : '');
/** Lectura en texto de la ficha de un país (solo con los números que hay; nada inventado). */
function reading(c) {
  const s = c.summary;
  const o = c.official;
  const out = [];
  if (o && (o.pb || o.fb || o.debt)) {
    const parts = [];
    if (o.pb) parts.push(`resultado primario ${pct(o.pb.v)} del PBI`);
    if (o.fb) parts.push(`resultado total ${pct(o.fb.v)}`);
    const per = (o.pb || o.fb) ? ` (${(o.pb || o.fb).label}, al ${offDate(o.pb || o.fb)})` : '';
    out.push(`Dato oficial más reciente: ${parts.join(' y ')}${per}.` + (o.debt ? ` Deuda: ${lvl(o.debt.v, 1)} del PBI (${o.debt.label}, al ${offDate(o.debt)}).` : '') +
      ' Lo que sigue usa el FMI (gobierno general, anual) para que los países sean comparables.');
  }
  if (s.ca != null && s.fb != null) {
    out.push(`En ${s.year}, ${c.name} tuvo ${s.ca < 0 ? 'un déficit' : 'un superávit'} de cuenta corriente de ${fmtNum(Math.abs(s.ca), 1)}% del PBI: ` +
      `el sector público ${s.fb < 0 ? 'desahorró' : 'ahorró'} ${fmtNum(Math.abs(s.fb), 1)}% (resultado del gobierno general según el FMI, con intereses devengados) y el sector privado ${s.priv >= 0 ? 'ahorró' : 'desahorró'} en neto ${fmtNum(Math.abs(s.priv), 1)}%.` +
      (s.ca < 0 ? ' Esa brecha externa se financia con ahorro del resto del mundo (deuda, inversión extranjera o caída de reservas).' : ' El país es acreedor neto del resto del mundo en ese año.'));
  }
  if (s.trade != null && s.tradeYear === s.year && s.ca != null) {
    out.push(`La balanza comercial de bienes y servicios fue ${pct(s.trade)} del PBI; la diferencia con la cuenta corriente (${pct(s.ca - s.trade)}) son rentas (intereses y utilidades) y transferencias.`);
  }
  if (s.debt != null && s.debt2y != null) {
    out.push(`La deuda pública bruta (gobierno general) ${s.debtChg2y > 0 ? 'subió' : 'bajó'} ${fmtNum(Math.abs(s.debtChg2y), 0)} puntos del PBI en los últimos dos años: ` +
      `${lvl(s.debt2y, 0)} en ${s.year - 2}, ${lvl(s.debt1y, 0)} en ${s.year - 1} y ${lvl(s.debt, 0)} en ${s.year}.` +
      (s.debtEnd != null ? ` El FMI la proyecta en ${lvl(s.debtEnd, 0)} para ${s.endYear}.` : '') +
      (c.id === 'ar' ? ' Ojo con 2023: la deuda a fin de año, ya devaluada en diciembre, se mide contra un PBI a precios promedio del año; por eso el ratio salta y parte de la baja posterior es ese mismo efecto de valuación.' : ''));
  }
  if (s.pbStar != null && s.pb != null) {
    out.push(`En ${s.year} la deuda pagó una tasa implícita de ${lvl(s.iEff)} y el PBI nominal creció ${lvl(s.gNom)} (${lvl(s.growth)} real` +
      (s.cpiEop != null ? `; inflación ${lvl(s.cpiEop)} diciembre contra diciembre` : '') + `): con eso, el resultado primario que estabiliza la deuda es ${pct(s.pbStar)}; ` +
      `el efectivo fue ${pct(s.pb)} (${s.pbGap >= 0 ? 'holgura' : 'faltante'} de ${fmtNum(Math.abs(s.pbGap), 1)} puntos).` +
      (s.pbStarProj != null ? ` Con las proyecciones del FMI para ${s.year + 1}–${s.endYear}, el primario que estabiliza promedia ${pct(s.pbStarProj)} y el proyectado ${pct(s.pbProj)}.` : '') +
      (HIGH_INFL.includes(c.id) ? ' Ojo: la fórmula en moneda local no incluye el efecto del tipo de cambio sobre la deuda en dólares; en un año de desinflación, el crecimiento nominal del año (promedio) licúa más de lo que va a licuar hacia adelante.' : ''));
  }
  return out;
}

const COMP_MISSING = {
  eu: 'Sin agregado de la Eurozona en la base QPSD.',
  in: 'India no reporta a la base QPSD del Banco Mundial.',
};
/** Barra horizontal de una participación (0–100%) con el número al lado; el color no lleva información sola. */
const ShareBar = ({ v, warn }) => (v == null || !Number.isFinite(v) ? <span className="chg na">—</span> : (
  <span className="share">
    <span className="share-track"><span className={`share-fill ${warn ? 'warn' : ''}`} style={{ width: `${Math.min(100, Math.max(0, v))}%` }} /></span>
    <span className="share-num">{fmtNum(v, 0)}%</span>
  </span>
));

/**
 * Composición de la deuda pública (Banco Mundial, QPSD): moneda, residencia del acreedor y vencimientos a 12 meses.
 * Es lo que diferencia un mismo nivel de deuda/PBI entre países (deuda en moneda propia y en manos locales es más estable).
 */
function DebtComposition({ countries, url, ecUrl }) {
  const rows = countries.map((c) => ({ c, k: c.composition }));
  return (
    <section className="card" id="sust-comp">
      <h3>Composición de la deuda pública</h3>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>País</th><th>Cobertura</th><th>Dato al</th><th className="num">Deuda (% PBI)</th>
              <th>En moneda extranjera (% del total)</th><th>Con acreedores externos (% del total)</th>
              <th className="num">Vence en 12 meses (% PBI)</th><th>Vence en 12 meses (% del total)</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ c, k }) => (k ? (
              <tr key={c.id} title={k.note || undefined}>
                <td><span className="cell-flag"><Flag id={c.cc} /> {c.name}{k.note ? ' †' : ''}</span></td>
                <td className="muted">{k.sectorLabel}</td>
                <td className="muted">{k.quarter}</td>
                <td className="num"><b>{fmtNum(k.total, 1)}</b></td>
                <td>{k.dollarized ? <span className="share"><ShareBar v={k.fxShare} warn /> <span className="muted small-tag">dolarizado</span></span> : <ShareBar v={k.fxShare} warn={k.fxShare > 40} />}</td>
                <td><ShareBar v={k.extShare} warn={k.extShare > 40} /></td>
                <td className="num">{k.due12m == null ? '—' : `${fmtNum(k.due12m, 1)}${k.due12mPartial ? '*' : ''}`}</td>
                <td><ShareBar v={k.due12mShare} warn={k.due12mShare > 25} /></td>
              </tr>
            ) : (
              <tr key={c.id} className="row-pending">
                <td><span className="cell-flag"><Flag id={c.cc} /> {c.name}</span></td>
                <td colSpan={7} className="muted">Sin datos: {COMP_MISSING[c.id] || 'el país no reporta esta información.'}</td>
              </tr>
            )))}
          </tbody>
        </table>
      </div>
      <div className="card-foot">
        <span>
          Banco Mundial, Quarterly Public Sector Debt (lo cargan los ministerios de finanzas y bancos centrales de cada país), valor nominal.
          Cobertura: gobierno central, salvo Chile (presupuestario central). Ecuador no reporta a esa base: dato propio del Boletín de Deuda Pública
          mensual del Ministerio de Economía y Finanzas (indicador oficial consolidado del sector público; externa = acreedores no residentes;
          dolarizado: toda la deuda es en dólares, moneda que no emite). Por qué importa: con el mismo nivel de deuda, la que está en moneda
          extranjera sube con cada devaluación y no se puede pagar emitiendo; la que tienen acreedores externos es más volátil (pueden salir); y lo
          que vence en 12 meses es lo que hay que refinanciar pronto. Barras en ámbar: más de 40% en moneda extranjera o con externos, o más de 25%
          venciendo en 12 meses (umbrales orientativos). Vence en 12 meses = deuda de corto plazo + cuotas de largo plazo que vencen en el año;
          * sin el componente de corto plazo para ese trimestre. Colombia no informa la residencia del acreedor; Japón, la moneda.
          † {rows.filter(({ k }) => k?.note).map(({ c, k }) => `${c.name}: ${k.note}`).join(' ')}
        </span>
        <span>
          <Source source="Banco Mundial (QPSD)" url={url} />
          {ecUrl && <> · <Source source="Ministerio de Economía de Ecuador" url={ecUrl} /></>}
        </span>
      </div>
    </section>
  );
}

export function SustPanel({ data }) {
  const countries = data?.countries || [];
  const [sel, setSel] = useState('br');
  const [debtSel, setDebtSel] = useState(['ar', 'br', 'mx']);
  if (!countries.length) return <div className="empty big">Sin datos del FMI</div>;
  const c = countries.find((x) => x.id === sel) || countries[0];
  const P = data.projFrom;
  const rows = c.rows;
  const toggle = (id) => setDebtSel((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= 3 ? [...cur.slice(1), id] : [...cur, id]));
  const debtData = rows.map((r) => Object.fromEntries([['y', r.y], ...debtSel.map((id, k) => [`k${k}`, countries.find((x) => x.id === id)?.rows.find((q) => q.y === r.y)?.debt ?? null])]));
  const Y = countries[0].summary.year, E = countries[0].summary.endYear;
  return (
    <div className="panel">
      <Errors errors={data?.errors} />
      <p className="lead">
        Modelo de las <b>tres brechas</b>: la cuenta corriente (brecha externa) es igual al resultado fiscal más el ahorro neto del sector privado
        (S − I). Junto con la trayectoria de la deuda pública y el resultado primario que la estabiliza, muestra de dónde sale la capacidad de repago
        de cada país. Datos anuales en % del PBI; {P} en adelante, estimación y proyección del FMI (WEO{data.weoVintage ? ` actualizado al ${data.weoVintage}` : ''}).
      </p>

      <section className="card" id="sust-table">
        <h3>Tablero ({Y}, deuda a {E})</h3>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>País</th><th>Cuenta corriente</th><th>Resultado fiscal</th><th>Primario</th><th>Brecha privada (S−I)</th>
                <th>Deuda/PBI {Y - 2}</th><th>{Y - 1}</th><th>{Y}</th><th>Δ 2 años</th><th>Deuda/PBI {E}</th><th>Inflación {Y} (dic/dic)</th><th>Tasa implícita</th><th>Crec. PBI nominal</th><th>Primario que estabiliza</th><th>Holgura</th>
                <th>Balanza comercial</th><th>Reservas (meses imp.)</th>
                <th className="off-col">Oficial: deuda</th><th className="off-col">Oficial: primario</th><th className="off-col">Oficial: total</th>
              </tr>
            </thead>
            <tbody>
              {countries.map((x) => {
                const s = x.summary;
                return (
                  <tr key={x.id} className={x.id === sel ? 'sel' : ''} onClick={() => setSel(x.id)} style={{ cursor: 'pointer' }} title="Clic para ver la ficha">
                    <td className="name"><span className="cell-flag"><Flag id={x.cc} />{x.name}</span></td>
                    <td className="num"><Signed v={s.ca} /></td>
                    <td className="num"><Signed v={s.fb} /></td>
                    <td className="num"><Signed v={s.pb} /></td>
                    <td className="num"><Signed v={s.priv} /></td>
                    <td className="num">{lvl(s.debt2y, 0)}</td>
                    <td className="num">{lvl(s.debt1y, 0)}</td>
                    <td className="num"><b>{lvl(s.debt, 0)}</b></td>
                    <td className="num"><b><Signed v={s.debtChg2y} d={0} unit=" pts" invert /></b></td>
                    <td className="num">{lvl(s.debtEnd, 0)}{s.debtChg != null && <span className="sub"><Signed v={s.debtChg} d={0} unit=" pts" invert /></span>}</td>
                    <td className="num">{lvl(s.cpiEop)}{s.cpiEopNext != null && <span className="sub">{Y + 1}: {lvl(s.cpiEopNext)}</span>}</td>
                    <td className="num">{lvl(s.iEff)}</td>
                    <td className="num">{lvl(s.gNom)}{s.growth != null && <span className="sub">real {lvl(s.growth)}</span>}</td>
                    <td className="num">{pct(s.pbStar)}{s.pbStarProj != null && <span className="sub">prom. {String(Y + 1).slice(2)}–{String(E).slice(2)}: {pct(s.pbStarProj)}</span>}</td>
                    <td className="num"><Signed v={s.pbGap} />{HIGH_INFL.includes(x.id) && s.pbGap != null && <span className="sub">ver nota</span>}</td>
                    <td className="num"><Signed v={s.trade} />{s.tradeYear && s.tradeYear !== Y && <span className="sub">{s.tradeYear}</span>}</td>
                    <td className="num">{s.resMonths == null ? '—' : fmtNum(s.resMonths, 1)}</td>
                    {['debt', 'pb', 'fb'].map((k) => {
                      const o = x.official?.[k];
                      return (
                        <td key={k} className="num off-col" title={o?.label}>
                          {o ? (k === 'debt' ? <b>{lvl(o.v, 1)}</b> : <Signed v={o.v} d={2} />) : <span className="muted">—</span>}
                          {o && <span className="sub">{fmtDate(o.d)} · {o.freq}</span>}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="card-foot">
          <span>Cuenta corriente = resultado fiscal + brecha privada (identidad de las tres brechas). Resultado fiscal y primario: gobierno general.
            Deuda: gobierno general según el FMI (incluye provincias y estados); puede diferir de la deuda de la Administración Central que publican
            los ministerios (perímetro y PBI usado). Inflación: FMI, diciembre contra diciembre (debajo, la proyección del año siguiente).
            Crec. PBI nominal = crecimiento real + deflactor del PBI, promedio del año (no es la inflación).
            Columnas "Oficial": último dato de cada país con su perímetro y frecuencia (pasá el mouse para ver la fuente): Argentina, Sector Público Nacional
            base caja mensual (acumulado 12 meses; PBI interpolado del FMI); Brasil, DBGG y NFSP del BCB (mensual); Chile, Gobierno Central del BCCh
            (trimestral, 4 trimestres); EE.UU., gobierno federal (FRED); Eurozona, gobierno general (Eurostat, 4 trimestres). El resto, solo FMI.
            Tasa implícita = intereses netos / deuda del año anterior. Primario que estabiliza = d·(i − g)/(1 + g); holgura = primario efectivo − el que estabiliza
            (verde: la deuda tiende a bajar sin esfuerzo adicional). Argentina: con inflación alta y deuda mayormente en dólares, la fórmula en pesos no incluye el efecto
            cambiario y sobrestima la holgura. Canadá: intereses netos negativos (activos de los fondos públicos). Eurozona: el FMI no publica PBI nominal del agregado.
            Fuentes: <a className="src" href={data.sources?.weo} target="_blank" rel="noreferrer">FMI WEO</a> y <a className="src" href={data.sources?.wb} target="_blank" rel="noreferrer">Banco Mundial (WDI)</a>.</span>
        </div>
      </section>

      <DebtComposition countries={countries} url={data.sources?.qpsd} ecUrl={data.sources?.ecDebt} />

      <h2 className="section">Ficha por país</h2>
      <div className="chips" role="group" aria-label="País">
        {countries.map((x) => (
          <button key={x.id} className={`chip ${x.id === sel ? 'on' : ''}`} onClick={() => setSel(x.id)} aria-pressed={x.id === sel}>
            <Flag id={x.cc} round size={16} />{x.name}
          </button>
        ))}
      </div>
      <section className="card reading">
        <h3 className="cell-flag"><Flag id={c.cc} />{c.name}: lectura</h3>
        {reading(c).map((t, i) => <p key={i}>{t}</p>)}
        <div className="kpis mini-kpis">
          {[['Deuda externa', c.summary.extDebt, '% del ingreso nacional'], ['Servicio de deuda externa', c.summary.extService, '% de las exportaciones'], ['Reservas', c.summary.resMonths, 'meses de importaciones', 1]].map(([l, v, u, plain]) => (
            <div key={l} className="mini-tile"><span className="mt-name">{l}</span><span className="mt-last">{v == null ? '—' : plain ? fmtNum(v, 1) : `${fmtNum(v, 1)}%`}</span><span className="muted" style={{ fontSize: 12 }}>{u} · Banco Mundial</span></div>
          ))}
        </div>
      </section>
      <div className="grid">
        <Card id="gaps" title="Las tres brechas (% del PBI)" note="Cuenta corriente = resultado fiscal + brecha privada.">
          <YearChart data={rows} projFrom={P} lines={[{ key: 'ca', label: 'Cuenta corriente' }, { key: 'fb', label: 'Resultado fiscal' }, { key: 'priv', label: 'Brecha privada (S−I)' }]} />
        </Card>
        <Card id="si" title="Ahorro e inversión nacional (% del PBI)" note="Su diferencia es la cuenta corriente.">
          <YearChart data={rows} projFrom={P} zero={false} lines={[{ key: 'sav', label: 'Ahorro nacional' }, { key: 'inv', label: 'Inversión' }]} />
        </Card>
        <Card id="pbstar" title="Primario efectivo vs el que estabiliza la deuda (% del PBI)" note={HIGH_INFL.includes(c.id) ? 'Con inflación alta, el primario que estabiliza en moneda local es engañoso (ver nota del tablero).' : 'Si el efectivo está por encima, la deuda/PBI tiende a bajar.'}>
          <YearChart data={rows} projFrom={P} lines={[{ key: 'pb', label: 'Primario efectivo' }, { key: 'pbStar', label: 'Primario que estabiliza' }]} />
        </Card>
        {c.official?.series && (c.official.series.pb?.length || c.official.series.fb?.length) ? (
          <Card id="off-fiscal" title={`Resultado fiscal oficial (% del PBI, ${c.official.pb?.freq || c.official.fb?.freq})`} note={(c.official.pb || c.official.fb).label}
            source="Fuente oficial" url={c.official.url}>
            <TimeChart chart={{ title: 'Resultado fiscal oficial', unit: '%', lines: [c.official.series.pb?.length && { key: 'pb', label: 'Primario' }, c.official.series.fb?.length && { key: 'fb', label: 'Total' }].filter(Boolean),
              data: (() => { const m = new Map(); for (const [k, ser] of Object.entries({ pb: c.official.series.pb || [], fb: c.official.series.fb || [] })) for (const p of ser) m.set(p.d, { ...(m.get(p.d) || { d: p.d }), [k]: p.v }); return [...m.values()].sort((a, b) => (a.d < b.d ? -1 : 1)); })() }} />
          </Card>
        ) : null}
        {c.official?.series?.debt?.length ? (
          <Card id="off-debt" title={`Deuda oficial (% del PBI, ${c.official.debt.freq})`} note={c.official.debt.label} source="Fuente oficial" url={c.official.url}>
            <TimeChart chart={{ title: 'Deuda oficial', unit: '%', lines: [{ key: 'v', label: 'Deuda / PBI' }], data: c.official.series.debt.map((p) => ({ d: p.d, v: p.v })) }} />
          </Card>
        ) : null}
        <Card id="trade" title="Balanza comercial vs cuenta corriente (% del PBI)" note="La diferencia son rentas (intereses, utilidades) y transferencias. Balanza comercial: Banco Mundial, sin proyecciones.">
          <YearChart data={rows} projFrom={P} lines={[{ key: 'trade', label: 'Balanza comercial (bienes y servicios)' }, { key: 'ca', label: 'Cuenta corriente' }]} />
        </Card>
      </div>

      <h2 className="section">Trayectoria de la deuda pública / PBI</h2>
      <section className="card" id="debt-path">
        <div className="chips" role="group" aria-label="Países (hasta 3)">
          {countries.map((x) => (
            <button key={x.id} className={`chip ${debtSel.includes(x.id) ? 'on' : ''}`} onClick={() => toggle(x.id)} aria-pressed={debtSel.includes(x.id)}>
              <Flag id={x.cc} round size={16} />{x.name}
            </button>
          ))}
        </div>
        <YearChart data={debtData} projFrom={P} zero={false} height={320}
          lines={debtSel.map((id, k) => ({ key: `k${k}`, label: countries.find((x) => x.id === id)?.name || id }))} />
        <div className="card-foot"><span>Deuda bruta del gobierno general, % del PBI. Hasta 3 países a la vez. Zona sombreada: proyección del FMI.</span></div>
      </section>
    </div>
  );
}

// ---------- Valuación: países y sectores de EE.UU. ----------
const VAL_NAMES = { br: 'Brasil', us: 'EE.UU.', eu: 'Eurozona', mx: 'México', ca: 'Canadá', cl: 'Chile', pe: 'Perú', jp: 'Japón', in: 'India', cn: 'China', latam: 'América Latina', em: 'Emergentes', world: 'Mundo (ACWI)', ar: 'Argentina', co: 'Colombia' };
const VAL_WIN = [['w1', '1 sem'], ['m1', '1 mes'], ['m3', '3 meses'], ['ytd', 'En el año'], ['y1', '12 meses']];
const valFlag = (cid) => (['latam', 'em', 'world'].includes(cid) ? 'world' : cid);
const LECTURA = { Cheap: 'Muy barato', Undervalued: 'Barato', Fair: 'Neutral', Overvalued: 'Caro', Expensive: 'Muy caro' };
const lecturaOf = (z) => (z == null || !Number.isFinite(z) ? null : z < -2 ? 'Cheap' : z < -1 ? 'Undervalued' : z <= 1 ? 'Fair' : z <= 2 ? 'Overvalued' : 'Expensive');
const VAL_WINDOWS = [['y5', '5 años', 5], ['y10', '10 años', 10], ['y20', '20 años', 20]];
const isoDate = (d) => d.toISOString().slice(0, 10);
/** Motivo por el que una ventana de worldperatio no es confiable (null si pasa el control). */
const qualityIssue = (q) => {
  if (!q || q.ok) return null;
  const r = [];
  if (q.stale != null && q.stale > 0.1) r.push(`${Math.round(q.stale * 100)}% de los meses repiten el valor anterior (dato viejo arrastrado)`);
  if (q.preLaunch) r.push(`la ventana arranca antes del lanzamiento del ETF (${q.launch}): esa parte es una reconstrucción no documentada`);
  return r.join('; ') || 'serie incompleta';
};
const num = (v, d = 1) => (v == null || !Number.isFinite(v) ? '—' : fmtNum(v, d));
const pctCell = (v, d = 1) => (v == null || !Number.isFinite(v) ? '—' : `${fmtNum(v, d)}%`);

/** Filas agrupadas: primero las propias, después las de referencia (agg). */
function GroupBody({ list, render, cols, refLabel }) {
  return [false, true].map((agg) => {
    const items = list.filter((r) => !!r.agg === agg);
    if (!items.length) return null;
    return (
      <tbody key={String(agg)}>
        {agg && <tr className="tbl-sub"><td colSpan={cols}>{refLabel}</td></tr>}
        {items.map(render)}
      </tbody>
    );
  });
}

function WindowSeg({ win, setWin }) {
  return (
    <div className="seg" role="group" aria-label="Ventana histórica">
      {VAL_WINDOWS.map(([k, l]) => <button key={k} className={win === k ? 'on' : ''} aria-pressed={win === k} onClick={() => setWin(k)}>{l}</button>)}
    </div>
  );
}

/**
 * Contra su propia historia (worldperatio): tabla con promedio, desvío, rangos ±1/±2 y lectura, y gráfico del P/E con bandas.
 * El gráfico tiene su propia ventana (5/10/20 años) para comparar sin cambiar la tabla.
 */
function PeHistory({ rows, label, refLabel, defaultSel }) {
  const [win, setWin] = useState('y5');
  const [chartWin, setChartWin] = useState('y5');
  const [peSel, setPeSel] = useState(defaultSel);
  const withWpe = rows.filter((r) => r.wpe);
  if (!withWpe.length) return null;
  const [, winLabel] = VAL_WINDOWS.find((w) => w[0] === win);
  const [, chartLabel, chartYears] = VAL_WINDOWS.find((w) => w[0] === chartWin);
  const peRow = withWpe.find((r) => r.cid === peSel && r.wpe.history?.length) || withWpe.find((r) => r.wpe.history?.length);
  const st = peRow?.wpe.stats?.[chartWin];
  const from = peRow ? isoDate(new Date(Date.UTC(Number(peRow.wpe.date.slice(0, 4)) - chartYears, Number(peRow.wpe.date.slice(5, 7)) - 1, 1))) : '';
  const peData = peRow ? [...peRow.wpe.history.filter((p) => p.d >= from), { d: peRow.wpe.date, v: peRow.wpe.pe }].map((p) => ({ d: p.d, pe: p.v })) : [];
  const wpeDate = withWpe.find((r) => r.wpe.date)?.wpe.date;
  return (
    <>
      <section className="card" id={`val-hist-${defaultSel}`}>
        <div className="card-head">
          <h3>Contra su propia historia (worldperatio)</h3>
          <WindowSeg win={win} setWin={setWin} />
        </div>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>{label}</th><th>ETF base</th><th className="num">P/E</th><th className="num">Promedio {winLabel}</th><th className="num">Desvío est.</th>
                <th className="num">Rango ±1 desvío</th><th className="num">Rango ±2 desvíos</th><th className="num">Hoy vs promedio</th><th>Lectura</th>
              </tr>
            </thead>
            <GroupBody list={withWpe} cols={9} refLabel={refLabel} render={(r) => {
              const S = r.wpe.stats?.[win];
              const issue = qualityIssue(r.wpe.quality?.[win]);
              const lec = issue ? null : lecturaOf(S?.z);
              return (
                <tr key={r.cid} className={issue ? 'row-poor' : undefined} title={issue ? `Baja calidad: ${issue}` : undefined}>
                  <td><span className="cell-flag">{r.flag}{r.label}</span></td>
                  <td><a href={r.wpe.url} target="_blank" rel="noreferrer" title={r.wpe.note || undefined}>{r.wpe.etf}{r.wpe.note ? ' †' : ''}</a></td>
                  <td className="num" title={r.wpe.anomalyNote || undefined}><b>{num(r.wpe.pe)}</b>{r.wpe.anomalyNote && <span className="warn-txt"> *</span>}</td>
                  <td className="num">{num(S?.avg)}</td>
                  <td className="num">{num(S?.sd, 2)}</td>
                  <td className="num">{S ? `${fmtNum(S.avg - S.sd, 1)} – ${fmtNum(S.avg + S.sd, 1)}` : '—'}</td>
                  <td className="num">{S ? `${fmtNum(Math.max(0, S.avg - 2 * S.sd), 1)} – ${fmtNum(S.avg + 2 * S.sd, 1)}` : '—'}</td>
                  <td className="num">{S?.z == null ? '—' : `${sign(S.z, 2)} σ`}</td>
                  <td>{issue ? <span className="val-tag val-poor">Baja calidad</span> : lec ? <span className={`val-tag val-${lec.toLowerCase()}`}>{LECTURA[lec]}</span> : '—'}</td>
                </tr>
              );
            }} />
          </table>
        </div>
        <div className="card-foot">
          <span>
            <b>Control de calidad:</b> en cada ventana se descarta la lectura si más del 10% de los meses repiten el valor anterior o si la ventana
            arranca antes del lanzamiento del ETF base (historia reconstruida que worldperatio no documenta). Pasá el mouse sobre la fila para ver el
            motivo. A 5 años pasan todas las series; a 10 y 20 años fallan varias, sobre todo los sectores.{' '}
            P/E diario al {fmtDate(wpeDate)} calculado por worldperatio sobre el ETF base (12 meses hacia atrás). Promedio y desvío excluyen el 10% de
            valores extremos de cada lado. Lectura: dentro de ±1 desvío neutral; entre 1 y 2 barato/caro; más de 2 muy barato/muy caro.
            {rows.some((r) => r.wpe?.note) ? ' † Eurozona: worldperatio publica Europa (VGK); China: sobre FXI (FTSE China 50).' : ''} Úsese para comparar contra la propia historia.
          </span>
          <Source source="worldperatio.com" url="https://worldperatio.com/" />
        </div>
      </section>

      {peRow && (
        <section className="card" id={`val-pe-${defaultSel}`}>
          <div className="card-head">
            <h3>P/E histórico con bandas de ±1 y ±2 desvíos</h3>
            <WindowSeg win={chartWin} setWin={setChartWin} />
          </div>
          <div className="chips" role="group" aria-label={label}>
            {withWpe.filter((r) => r.wpe.history?.length).map((r) => (
              <button key={r.cid} className={`chip ${peRow.cid === r.cid ? 'on' : ''}`} aria-pressed={peRow.cid === r.cid} onClick={() => setPeSel(r.cid)}>
                {r.flag}{r.label}
              </button>
            ))}
          </div>
          <PeBandChart data={peData} stats={st} height={300} title={`P/E de ${peRow.label}`} />
          <div className="card-foot">
            <span>
              Últimos {chartLabel}: P/E mensual (línea) y su promedio (μ, punteada); banda oscura ±1 desvío, banda clara ±2 desvíos.
              {st ? ` ${peRow.label}: μ = ${fmtNum(st.avg, 1)}, desvío = ${fmtNum(st.sd, 2)}; hoy ${fmtNum(peRow.wpe.pe, 1)} (${sign(st.z, 2)} σ).` : ''}
              {peRow.wpe.note ? ` ${peRow.wpe.note}.` : ''}
              {peRow.wpe.anomalyNote ? <b className="warn-txt">{` ${peRow.wpe.anomalyNote}.`}</b> : ''}
              {qualityIssue(peRow.wpe.quality?.[chartWin]) ? <b className="warn-txt">{` Baja calidad en esta ventana: ${qualityIssue(peRow.wpe.quality[chartWin])}.`}</b> : ''}
            </span>
            <Source source={`worldperatio (${peRow.wpe.etf})`} url={peRow.wpe.url} />
          </div>
        </section>
      )}
    </>
  );
}

/** Flujos de inversores en los ETF (Δcuotas × NAV): tabla en USD o % de activos y acumulado de 12 meses (hasta 3). */
function FlowsCard({ funds, pending = [], label, refLabel, defaultSel, title, source, sourceUrl, extraCols = [] }) {
  const [unit, setUnit] = useState('usd');
  const [sel, setSel] = useState(defaultSel);
  const toggle = (id) => setSel((cur) => (cur.includes(id) ? cur.filter((x) => x !== id) : cur.length >= 3 ? [...cur.slice(1), id] : [...cur, id]));
  const chosen = sel.map((id) => funds.find((f) => f.cid === id)).filter((f) => f?.cum?.length);
  const byDate = new Map();
  chosen.forEach((f, k) => f.cum.forEach((p) => { const r = byDate.get(p.d) || { d: p.d }; r[`k${k}`] = p.v; byDate.set(p.d, r); }));
  const chart = {
    title: 'Flujo acumulado 12 meses (USD millones)', unit: '',
    lines: chosen.map((f, k) => ({ key: `k${k}`, label: `${f.label} (${f.ticker})` })),
    data: [...byDate.values()].sort((a, b) => (a.d < b.d ? -1 : 1)),
  };
  const asOf = funds.find((f) => f.asOf)?.asOf;
  const flowCell = (f, k) => {
    const v = unit === 'usd' ? f.flows?.[k] : f.pct?.[k];
    if (v == null) return <td key={k} className="num"><span className="chg na">—</span></td>;
    return <td key={k} className={`num ${pn(v)}`}>{sign(v, unit === 'usd' ? 0 : 1)}{unit === 'pct' ? '%' : ''}</td>;
  };
  const cols = 3 + extraCols.length + VAL_WIN.length;
  return (
    <section className="card" id={`val-flows-${defaultSel[0]}`}>
      <div className="card-head">
        <h3>{title}</h3>
        <div className="seg" role="group" aria-label="Unidad de los flujos">
          <button className={unit === 'usd' ? 'on' : ''} aria-pressed={unit === 'usd'} onClick={() => setUnit('usd')}>USD millones</button>
          <button className={unit === 'pct' ? 'on' : ''} aria-pressed={unit === 'pct'} onClick={() => setUnit('pct')}>% de los activos</button>
        </div>
      </div>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>{label}</th><th>ETF</th>{extraCols.map(([h]) => <th key={h} className="num">{h}</th>)}<th className="num">Activos (USD M)</th>
              {VAL_WIN.map(([k, l]) => <th key={k} className="num">Flujo {l}</th>)}
            </tr>
          </thead>
          <GroupBody list={[...funds, ...pending.map((p) => ({ ...p, pendingRow: true }))]} cols={cols} refLabel={refLabel} render={(f) => (f.pendingRow ? (
            <tr key={f.ticker} className="row-pending">
              <td><span className="cell-flag">{f.flag}{f.label}</span></td><td>{f.ticker}</td><td colSpan={cols - 2} className="muted">Pendiente: {f.note}</td>
            </tr>
          ) : (
            <tr key={f.ticker}>
              <td><span className="cell-flag">{f.flag}{f.label}</span></td>
              <td><a href={f.url} target="_blank" rel="noreferrer">{f.ticker}</a></td>
              {extraCols.map(([h, get]) => <td key={h} className="num">{get(f)}</td>)}
              <td className="num">{f.aum == null ? '—' : fmtNum(f.aum, 0)}</td>
              {VAL_WIN.map(([k]) => flowCell(f, k))}
            </tr>
          ))} />
        </table>
      </div>
      <div className="chips" role="group" aria-label={`${label} (hasta 3)`}>
        {funds.filter((f) => f.cum?.length).map((f) => (
          <button key={f.ticker} className={`chip ${sel.includes(f.cid) ? 'on' : ''}`} aria-pressed={sel.includes(f.cid)} onClick={() => toggle(f.cid)}>
            {f.flag}{f.label}
          </button>
        ))}
      </div>
      <TimeChart chart={chart} height={260} />
      <div className="card-foot">
        <span>Flujo = variación diaria de cuotas en circulación × valor cuotaparte. Al {fmtDate(asOf)}. Gráfico: USD millones acumulados en 12 meses (hasta 3).</span>
        <Source source={source} url={sourceUrl} />
      </div>
    </section>
  );
}

function CountryVal({ data }) {
  const rows = (data?.rows || data?.funds || []).map((r) => ({ ...r, label: VAL_NAMES[r.cid], flag: <Flag id={valFlag(r.cid)} /> }));
  if (!rows.length) return <div className="empty big">Sin datos de valuación</div>;
  const funds = rows.filter((f) => f.ticker);
  const msciDate = rows.find((r) => r.msci?.asOf)?.msci.asOf;
  const isharesDate = rows.find((r) => r.ishares?.pe?.d)?.ishares.pe.d;
  const isharesMonthly = rows.find((r) => r.ishares?.div12m?.d)?.ishares.div12m.d;
  const pending = (data.pending || []).map((p) => ({ ...p, label: VAL_NAMES[p.cid], flag: <Flag id={p.cid} /> }));
  return (
    <>
      <section className="card" id="val-direct">
        <h3>Valuación: datos de iShares y MSCI</h3>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>País</th><th>ETF</th>
                <th className="num">P/E ETF</th><th className="num">P/B ETF</th><th className="num">Div. 12m*</th><th className="num">SEC 30d*</th>
                <th className="num">Beta 3a*</th><th className="num">Volat. 3a*</th>
                <th className="num off-col">P/E MSCI*</th><th className="num off-col">P/E fwd MSCI*</th><th className="num off-col">P/BV MSCI*</th><th className="num off-col">Div. MSCI*</th>
              </tr>
            </thead>
            <GroupBody list={rows} cols={12} refLabel="Referencias regionales" render={(r) => {
              const I = r.ishares || {};
              return (
                <tr key={r.cid}>
                  <td><span className="cell-flag">{r.flag}{r.label}</span></td>
                  <td>{r.url ? <a href={r.url} target="_blank" rel="noreferrer">{r.ticker}</a> : <span className="muted" title="Sin ETF de iShares para este país">—</span>}</td>
                  <td className="num"><b>{num(I.pe?.v)}</b></td>
                  <td className="num">{num(I.pb?.v, 2)}</td>
                  <td className="num">{pctCell(I.div12m?.v)}</td>
                  <td className="num">{pctCell(I.sec30?.v)}</td>
                  <td className="num">{num(I.beta3y?.v, 2)}</td>
                  <td className="num">{pctCell(I.vol3y?.v)}</td>
                  <td className="num off-col">{r.msci?.url ? <a href={r.msci.url} target="_blank" rel="noreferrer">{num(r.msci.pe)}</a> : num(r.msci?.pe)}</td>
                  <td className="num off-col"><b>{num(r.msci?.peFwd)}</b></td>
                  <td className="num off-col">{num(r.msci?.pbv, 2)}</td>
                  <td className="num off-col">{pctCell(r.msci?.dy)}</td>
                </tr>
              );
            }} />
          </table>
        </div>
        <div className="card-foot">
          <span>
            iShares: P/E y P/B del ETF diarios, al {fmtDate(isharesDate)}. <b>*</b> Se publica una vez por mes (tiene atraso): rendimientos, beta y
            volatilidad de iShares al {fmtDate(isharesMonthly)}; MSCI (índice país, factsheet mensual) al {fmtDate(msciDate)}. Div. 12m = dividendo
            de los últimos 12 meses; SEC 30d = rendimiento estandarizado SEC; volatilidad = desvío estándar anual de 3 años. Argentina y Colombia:
            sin ETF de iShares (solo MSCI). China: solo valuación y flujos, sin panel macro. Emergentes y ACWI de MSCI salen de las filas de
            comparación de los factsheets.
          </span>
          <span>
            <Source source="iShares (BlackRock)" url="https://www.ishares.com/us/products/etf-investments" /> · <Source source="MSCI factsheets" url="https://www.msci.com/indexes" />
          </span>
        </div>
      </section>
      <PeHistory rows={rows} label="País" refLabel="Referencias regionales" defaultSel="br" />
      <FlowsCard funds={funds} pending={pending} label="País" refLabel="Referencias regionales" defaultSel={['br', 'mx', 'in']}
        title="Flujos de inversores (ETF iShares)" source="iShares (BlackRock)" sourceUrl="https://www.ishares.com/us/products/etf-investments"
        extraCols={[['P/E ETF', (f) => num(f.pe)], ['P/B ETF', (f) => num(f.pb, 2)]]} />
    </>
  );
}

function SectorVal({ data }) {
  const S = data?.sectors;
  const rows = (S?.rows || []).map((r) => ({ ...r, label: r.name, flag: <span className="tkr-badge">{r.ticker}</span> }));
  if (!rows.length) return <div className="empty big">Sin datos de sectores</div>;
  return (
    <>
      <section className="card" id="sec-direct">
        <h3>Sectores del S&amp;P 500: datos de State Street (Select Sector SPDR)</h3>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Sector</th><th>ETF</th>
                <th className="num">P/E fwd (FY1)</th><th className="num" title="P/E forward de 12 meses promedio de 20 años (Morgan Stanley) y diferencia del P/E fwd actual contra ese promedio">Prom. 20 años</th><th className="num">P/B</th><th className="num">Crec. EPS 3-5a</th><th className="num">PEG</th>
                <th className="num">Div. índice</th><th className="num">SEC 30d</th><th className="num">Holdings</th><th className="num">Cap. prom. (USD MM)</th>
              </tr>
            </thead>
            <GroupBody list={rows} cols={11} refLabel="Referencia" render={(r) => {
              const P = r.ssga || {};
              const avg = SECTOR_PE_FWD_20Y.values[r.ticker];
              const prem = avg && P.peFwd != null ? (P.peFwd / avg - 1) * 100 : null;
              const peg = P.peFwd != null && P.epsGrowth > 0 ? P.peFwd / P.epsGrowth : null;
              return (
                <tr key={r.cid}>
                  <td>{r.label}</td>
                  <td><a href={r.url} target="_blank" rel="noreferrer">{r.ticker}</a></td>
                  <td className="num"><b>{num(P.peFwd)}</b></td>
                  <td className="num">{avg == null ? '—' : <>{num(avg)}{prem != null && <span className={`muted${Math.abs(prem) >= 15 ? ` ${pn(-prem)}` : ''}`}> ({prem > 0 ? '+' : ''}{fmtNum(prem, 0)}%)</span>}</>}</td>
                  <td className="num">{num(P.pb, 2)}</td>
                  <td className="num">{pctCell(P.epsGrowth)}</td>
                  <td className="num">{num(peg, 2)}</td>
                  <td className="num">{pctCell(P.divIndex, 2)}</td>
                  <td className="num">{pctCell(P.sec30, 2)}</td>
                  <td className="num">{P.holdings ?? '—'}</td>
                  <td className="num">{P.mktCap == null ? '—' : fmtNum(P.mktCap / 1e9, 0)}</td>
                </tr>
              );
            }} />
          </table>
        </div>
        <div className="card-foot">
          <span>
            State Street, planilla diaria de los SPDR al {fmtDate(S.ssgaAsOf)}. P/E FY1 = precio sobre ganancias estimadas del próximo año fiscal
            (promedio armónico ponderado de las acciones del fondo); crecimiento del EPS esperado a 3-5 años; PEG = P/E FY1 ÷ crecimiento esperado
            (cálculo propio); dividendo del índice; SEC 30d; capitalización promedio ponderada en miles de millones de USD. El P/E de 12 meses hacia
            atrás está en la tabla de historia (worldperatio). <b>Prom. 20 años</b>: P/E forward de 12 meses promedio de 20 años de cada sector del S&amp;P 500
            ({SECTOR_PE_FWD_20Y.source}, al {fmtDate(SECTOR_PE_FWD_20Y.asOf)}; cargado a mano) y, entre paréntesis, cuánto está el P/E fwd actual por encima o debajo.
            No es exactamente comparable: el promedio es del índice sectorial del S&amp;P 500 con 12 meses hacia adelante; el P/E de State Street es del ETF
            (índice Select Sector, con topes por acción) y del próximo año fiscal.
          </span>
          <Source source="State Street (SPDR)" url={S.sources?.ssga} />
          <Source source={`${SECTOR_PE_FWD_20Y.source} (promedio 20 años)`} />
        </div>
      </section>
      <HoldingsCard sectors={rows} />
      <PeHistory rows={rows} label="Sector" refLabel="Referencia" defaultSel="XLK" />
      <FlowsCard funds={rows} label="Sector" refLabel="Referencia" defaultSel={['XLK', 'XLF', 'XLE']}
        title="Flujos de inversores (Select Sector SPDR)" source="State Street: NAV y cuotas diarias" sourceUrl={S.sources?.ssga}
        extraCols={[['P/E fwd', (f) => num(f.ssga?.peFwd)]]} />
    </>
  );
}

export function ValPanel({ data }) {
  const [view, setViewState] = useState(() => { try { return localStorage.getItem('valView') || 'countries'; } catch { return 'countries'; } });
  const setView = (v) => { setViewState(v); try { localStorage.setItem('valView', v); } catch { /* sin almacenamiento */ } };
  return (
    <div className="panel">
      <Errors errors={data?.errors} />
      <div className="subtabs">
        <div className="seg" role="tablist" aria-label="Valuación">
          <button role="tab" aria-selected={view === 'countries'} className={view === 'countries' ? 'on' : ''} onClick={() => setView('countries')}>Países</button>
          <button role="tab" aria-selected={view === 'sectors'} className={view === 'sectors' ? 'on' : ''} onClick={() => setView('sectors')}>Sectores de EE.UU.</button>
        </div>
      </div>
      <p className="lead">
        {view === 'countries'
          ? <>Primero, los datos de quienes arman los índices y los fondos: <b>iShares</b> (ratios del ETF de cada país) y <b>MSCI</b> (índice país, con P/E
            forward). Después, cada bolsa contra su propia historia con <b>worldperatio</b> (P/E diario e historia mensual desde 1995, con promedio y desvíos).
            Al final, los flujos de inversores en los ETF.</>
          : <>Los 11 sectores del S&amp;P 500 a través de los <b>Select Sector SPDR</b> de State Street (P/E forward, P/B, crecimiento esperado, dividendos),
            todos datos diarios del administrador de los fondos. Después, cada sector contra su propia historia con <b>worldperatio</b> (con control de
            calidad), y los flujos de inversores en los SPDR.</>}
      </p>
      {view === 'countries' ? <CountryVal data={data} /> : <SectorVal data={data} />}
    </div>
  );
}

// ---------- Ranking de emisores (Crédito USD) ----------
const RANK_FLAG = { ar: 'ar', br: 'br', cl: 'cl', co: 'co', mx: 'mx', pe: 'pe', uy: 'uy', ec: 'ec' };
/** Puntaje 0–100 como barra con el número (más es mejor). */
const ScoreBar = ({ v, strong }) => (v == null || !Number.isFinite(v) ? <span className="chg na" title="Sin datos 2025 o posteriores">n/d</span> : (
  <span className="share compact">
    <span className="share-track"><span className="share-fill" style={{ width: `${Math.max(2, v)}%`, opacity: strong ? 1 : 0.75 }} /></span>
    <span className="share-num">{fmtNum(v, 0)}</span>
  </span>
));
const fmtRaw = (I, v) => {
  if (v == null || !Number.isFinite(v)) return '—';
  if (I.key === 'fxDebtRes') return `${fmtNum(v, 2)}×`;
  if (I.key === 'wgi') return sign(v, 2);
  return `${I.key === 'fb' || I.key === 'ca' ? sign(v, 1) : fmtNum(v, 1)}`;
};

export function RankPanel({ data, state }) {
  if (!data) return <section className="card"><h3>Ranking de emisores</h3><div className="empty">{state && state !== 'loading' ? `Error: ${state}` : 'Cargando ranking…'}</div></section>;
  const C = data.countries || [];
  const P = data.pillars || [];
  // En el gráfico, el spread se divide por el castigo por historial: así se compara solo contra la recta de fundamentos.
  const pts = C.filter((c) => c.total != null && c.spread != null).map((c) => ({ name: c.name, score: c.total, spread: c.spread / (c.hist?.mult || 1), raw: c.spread, mult: c.hist?.mult }));
  const M = data.model;
  return (
    <>
      <Errors errors={data.errors} />
      <section className="card" id="rank">
        <h3>Ranking de emisores soberanos (América Latina, EMBI)</h3>
        <p className="lead small">
          Puntaje 0–100 por pilar contra el grupo (100 = el mejor de los 8, 0 = el peor) y total ponderado: {P.map((p) => `${p.label.toLowerCase()} ${p.weight}%`).join(', ')}.
          Solo datos {data.year} o posteriores: si un país no tiene dato reciente, el indicador queda vacío (no se rellena con datos viejos).
          Al lado, el spread EMBI y el que "justifican" los fundamentos y el historial de pago, con una relación estimada en panel
          ({M ? `${M.countries} países del EMBI, ${M.years[0]}–${M.years[1]}` : 'panel'}): el historial no es un pilar sino un multiplicador del spread.
        </p>
        {data.stale?.length > 0 && (
          <p className="small muted">
            Sin respuesta a tiempo de {data.stale.map((x) => `${x.source} (se usa el último dato bueno, del ${fmtDate(x.savedAt.slice(0, 10))})`).join('; ')}.
          </p>
        )}
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th className="num">#</th><th style={{ textAlign: 'left' }}>País</th><th style={{ textAlign: 'left' }}>Total</th>
                {P.map((p) => <th key={p.key} style={{ textAlign: 'left' }}>{p.label} <span className="muted">{p.weight}%</span></th>)}
                <th className="num">Castigo por historial</th>
                <th className="num">Spread EMBI (pb)</th><th className="num">Justificado (pb)</th><th className="num">Diferencia (pb)</th>
              </tr>
            </thead>
            <tbody>
              {C.map((c) => (
                <tr key={c.id}>
                  <td className="num">{c.rank ?? '—'}</td>
                  <td><span className="cell-flag"><Flag id={RANK_FLAG[c.id]} /> {c.name}{c.coverage < 100 ? ' ‡' : ''}</span></td>
                  <td><ScoreBar v={c.total} strong /></td>
                  {P.map((p) => <td key={p.key}><ScoreBar v={c.pillars[p.key]} /></td>)}
                  <td className="num" title={c.hist?.events?.length ? `Defaults con acreedores comerciales: ${c.hist.events.join(', ')}` : 'Sin defaults con acreedores comerciales desde 1990'}>
                    {c.hist?.mult == null ? '—' : c.hist.mult < 1.005 ? <span className="muted">×1,00</span> : `×${fmtNum(c.hist.mult, 2)}`}
                    {c.hist?.events?.length > 0 && <span className="sub"> {c.hist.events.map((y) => `'${String(y).slice(2)}`).join(' ')}</span>}
                  </td>
                  <td className="num">{c.spread == null ? '—' : fmtNum(c.spread, 0)}</td>
                  <td className="num muted">{c.spreadFit == null ? '—' : fmtNum(c.spreadFit, 0)}</td>
                  <td className={`num ${c.spreadGap == null ? '' : c.spreadGap > 0 ? 'mk-pos' : 'mk-neg'}`}>
                    {c.spreadGap == null ? '—' : `${sign(c.spreadGap, 0)}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card-foot">
          <span>
            Justificado = exp(a + b₁·puntaje + b₂·h): b₁ y b₂ salen de un ajuste en panel del log del spread EMBI (menos el promedio de cada año)
            contra el puntaje de fundamentos y la carga de historial h = Σ 0,5^((año − año del default)/{M?.halfLife ?? '—'}), con vida media de {M?.halfLife ?? '—'} años
            elegida por validación cruzada. Castigo = exp(b₂·h): un default reciente multiplica el spread por {M ? fmtNum(Math.exp(M.b2), 1) : '—'} y el efecto
            se reduce a la mitad cada {M?.halfLife ?? '—'} años. Validación (R² fuera de muestra, dejando un país afuera / 2008–16 → 2017–25):
            {M ? ` ${fmtNum(M.r2.loco, 2)} / ${fmtNum(M.r2.timeSplit, 2)} con historial, contra ${fmtNum(M.r2.locoNoHistory, 2)} / ${fmtNum(M.r2.timeSplitNoHistory, 2)} solo con fundamentos` : ' n/d'}.
            El nivel a se ancla al grupo de hoy (R² de los 8 países: {data.fit?.r2 != null ? fmtNum(data.fit.r2, 2) : 'n/d'}).
            Diferencia positiva (verde): paga más de lo que justifican fundamentos e historial (relativamente barato); negativa (rojo): paga menos (caro).
            Lista de defaults {M?.defaultsSource ?? 'preliminar'}. Orientativo: no incluye calificaciones, liquidez ni factores políticos; en el panel
            no entra la composición de la deuda (sin historia suficiente).
            {C.some((c) => c.coverage < 100) ? ` ‡ ${C.filter((c) => c.coverage < 100).map((c) => `${c.name}: total sobre ${c.coverage}% de los pesos (falta ${P.filter((p) => c.pillars[p.key] == null).map((p) => p.label.toLowerCase()).join(', ')})`).join('; ')}.` : ''}
          </span>
          <Source source="Cálculo propio" url={data.sources?.embi} />
        </div>
      </section>

      <section className="card" id="rank-scatter">
        <h3>Fundamentos vs spread</h3>
        <ScoreSpreadChart points={pts} fit={data.fit} height={340} />
        <div className="card-foot">
          <span>Spread dividido por el castigo por historial (Argentina y Ecuador quedan más abajo que su spread de mercado). Puntos por encima de la línea punteada:
            pagan más spread del que justifican fundamentos e historial. Escala logarítmica. EMBI al {fmtDate(C.find((c) => c.spreadDate)?.spreadDate)}.</span>
          <Source source="J.P. Morgan EMBI vía BCRD" url={data.sources?.embi} />
        </div>
      </section>

      <details className="card collapsible" id="rank-detail">
        <summary><h3>Indicadores de cada pilar</h3><span className="muted">el dato de cada país detrás del ranking · clic para ver</span></summary>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Indicador</th><th>Unidad</th>
                {C.map((c) => <th key={c.id} className="num"><span className="cell-flag"><Flag id={RANK_FLAG[c.id]} /> {c.name}</span></th>)}
              </tr>
            </thead>
            {P.map((p) => (
              <tbody key={p.key}>
                <tr className="tbl-sub"><td colSpan={2 + C.length}>{p.label} ({p.weight}%)</td></tr>
                {data.indicators.filter((I) => I.pillar === p.key).map((I) => (
                  <tr key={I.key} title={`${I.src}. ${I.better === 'low' ? 'Menos es mejor' : 'Más es mejor'}.`}>
                    <td>{I.label} <span className="muted">({I.better === 'low' ? '↓ mejor' : '↑ mejor'})</span></td>
                    <td className="muted">{I.unit}</td>
                    {C.map((c) => (
                      <td key={c.id} className="num">
                        {fmtRaw(I, c.raw[I.key])}
                        {c.scores[I.key] != null && <span className="sub"> {fmtNum(c.scores[I.key], 0)}</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
        <div className="card-foot">
          <span>
            Valor del indicador y, en chico, su puntaje 0–100 dentro del grupo. Fuentes: FMI WEO {data.year} (deuda, intereses = primario − resultado
            total, sobre ingresos; resultado fiscal; cuenta corriente); Banco Mundial QPSD (composición, último trimestre {data.year}+, gobierno
            central; Chile: presupuestario central y sin residencia del acreedor por dato no creíble; Ecuador: Boletín de Deuda Pública del
            Ministerio de Economía, dolarizado = 100% en una moneda que no emite); Banco Mundial
            (reservas {data.year}); WGI {data.year} (promedio de efectividad del gobierno, Estado de derecho, control de la corrupción, calidad
            regulatoria, estabilidad política y voz). El historial de pago va aparte, como castigo sobre el spread. No se usa la deuda externa de corto plazo / reservas porque el último dato es 2024.
          </span>
          <span>
            <Source source="FMI WEO" url={data.sources?.weo} /> · <Source source="Banco Mundial QPSD" url={data.sources?.qpsd} /> ·{' '}
            <Source source="WGI" url={data.sources?.wgi} />
          </span>
        </div>
      </details>
    </>
  );
}

// ---------- Noticias ----------
const NEWS_TOPICS = [['all', 'Todo'], ['cb', 'Bancos centrales'], ['data', 'Datos'], ['mkts', 'Mercados'], ['pol', 'Política'], ['rep', 'Informes']];
const NEWS_REGIONS = [
  ['all', 'Todos los países'], ['latam', 'América Latina'], ['ar', 'Argentina'], ['br', 'Brasil'], ['mx', 'México'], ['cl', 'Chile'], ['co', 'Colombia'],
  ['pe', 'Perú'], ['uy', 'Uruguay'], ['ec', 'Ecuador'], ['us', 'EE.UU.'], ['eu', 'Eurozona'], ['gb', 'Reino Unido'], ['ca', 'Canadá'], ['jp', 'Japón'], ['cn', 'China'], ['in', 'India'],
];
const LATAM = ['ar', 'br', 'mx', 'cl', 'co', 'pe', 'uy', 'ec'];
const TOPIC_LABEL = { cb: 'Banco central', data: 'Dato', mkts: 'Mercados', pol: 'Política' };
const storedNews = (k, d) => { try { return localStorage.getItem(`news.${k}`) ?? d; } catch { return d; } };
const keepNews = (k, v) => { try { localStorage.setItem(`news.${k}`, v); } catch { /* sin almacenamiento */ } };
const hhmm = (iso) => new Date(iso).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const ago = (iso, now) => {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  return m < 1 ? 'recién' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.floor(m / 60)} h` : `hace ${Math.floor(m / 1440)} d`;
};
const dayLabel = (iso) => {
  const d = new Date(iso), t = new Date();
  const same = (a, b) => a.toDateString() === b.toDateString();
  if (same(d, t)) return 'Hoy';
  if (same(d, new Date(t.getTime() - 864e5))) return 'Ayer';
  return d.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
};

export function NewsPanel({ data }) {
  const items = data?.items || [];
  const sources = data?.sources || [];
  const labels = [...new Set(sources.map((s) => s.label))];
  const [topic, setTopicS] = useState(() => storedNews('topic', 'all'));
  const [region, setRegionS] = useState(() => storedNews('region', 'all'));
  const [off, setOffS] = useState(() => { try { return JSON.parse(storedNews('off', '[]')); } catch { return []; } });
  const [q, setQ] = useState('');
  const [onlyHigh, setOnlyHighS] = useState(() => storedNews('high', '0') === '1');
  const setOnlyHigh = (v) => { setOnlyHighS(v); keepNews('high', v ? '1' : '0'); };
  const setTopic = (v) => { setTopicS(v); keepNews('topic', v); };
  const setRegion = (v) => { setRegionS(v); keepNews('region', v); };
  const toggleSrc = (l) => setOffS((cur) => { const n = cur.includes(l) ? cur.filter((x) => x !== l) : [...cur, l]; keepNews('off', JSON.stringify(n)); return n; });
  // Titulares nuevos desde la carga anterior (se resaltan hasta la siguiente actualización).
  const seen = useRef(null);
  const [fresh, setFresh] = useState(new Set());
  useEffect(() => {
    const ids = new Set(items.map((i) => i.id));
    if (seen.current) setFresh(new Set([...ids].filter((id) => !seen.current.has(id))));
    seen.current = ids;
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps
  const now = Date.now();
  const srcLabel = (i) => sources.find((s) => s.key === i.feed)?.label || i.source;
  const ql = q.trim().toLowerCase();
  const shown = items.filter((i) => (topic === 'all' || i.tags.includes(topic))
    && (region === 'all' || (region === 'latam' ? i.countries.some((c) => LATAM.includes(c)) : i.countries.includes(region)))
    && !off.includes(srcLabel(i))
    && (!onlyHigh || i.impact === 'high')
    && (!ql || `${i.title} ${i.summary || ''} ${i.source}`.toLowerCase().includes(ql)));
  let lastDay = null;
  const topicSeg = (
    <div className="seg" role="group" aria-label="Tema">
      {NEWS_TOPICS.map(([k, l]) => <button key={k} className={topic === k ? 'on' : ''} aria-pressed={topic === k} onClick={() => setTopic(k)}>{l}</button>)}
    </div>
  );
  if (topic === 'rep') return (
    <div className="panel">
      <section className="card news" id="news">
        <div className="news-bar">{topicSeg}</div>
        <ReportsPanel />
      </section>
    </div>
  );
  return (
    <div className="panel">
      <section className="card news" id="news">
        <div className="news-bar">
          {topicSeg}
          <select className="news-select" value={region} onChange={(e) => setRegion(e.target.value)} aria-label="País o región">
            {NEWS_REGIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
          <button className={`chip hi-toggle ${onlyHigh ? 'on' : ''}`} aria-pressed={onlyHigh} onClick={() => setOnlyHigh(!onlyHigh)}
            title="Decisiones o señales de tasa, datos con sorpresa, movimientos fuertes de mercado, geopolítica, renuncias, última hora o la misma noticia en 3 medios o más">
            <span className="hi-mark" aria-hidden="true">!</span>Solo alto impacto ({items.filter((i) => i.impact === 'high').length})
          </button>
          <input className="news-search" type="search" placeholder="Buscar en titulares…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar en titulares" />
          <span className="muted news-count">{shown.length} titulares · se actualiza cada minuto</span>
        </div>
        <div className="chips news-src" role="group" aria-label="Fuentes">
          {labels.map((l) => {
            const st = sources.filter((s) => s.label === l);
            const ok = st.some((s) => s.ok);
            return (
              <button key={l} className={`chip ${off.includes(l) ? '' : 'on'}`} aria-pressed={!off.includes(l)} onClick={() => toggleSrc(l)}
                title={st.map((s) => `${s.topic}: ${s.ok ? `${s.count} titulares` : `no disponible (${s.error})`}`).join(' · ')}>
                {l}{!ok && <span className="muted"> · no disponible</span>}
              </button>
            );
          })}
        </div>
        {!shown.length ? <div className="empty">Sin titulares con estos filtros</div> : (
          <ul className="news-list">
            {shown.map((i) => {
              const day = dayLabel(i.time);
              const sep = day !== lastDay ? <li key={`d-${day}`} className="news-day">{day}</li> : null;
              lastDay = day;
              return [sep, (
                <li key={i.id} className={`news-item ${fresh.has(i.id) ? 'is-new' : ''} ${i.impact === 'high' ? 'is-high' : ''}`}>
                  <span className="news-time" title={new Date(i.time).toLocaleString('es-AR')}>{hhmm(i.time)}<span className="muted">{ago(i.time, now)}</span></span>
                  <span className="news-src-tag" title={i.via ? `vía ${i.via}` : undefined}>{i.source}</span>
                  <span className="news-body">
                    {i.impact === 'high' && <span className="hi-badge" title={`Alto impacto: ${(i.impactWhy || []).join(' · ')}`}><span className="hi-mark" aria-hidden="true">!</span>Alto impacto</span>}
                    {i.link ? <a href={i.link} target="_blank" rel="noreferrer">{i.title}</a> : i.title}
                    {fresh.has(i.id) && <span className="news-new">nuevo</span>}
                    {i.also?.length > 0 && (
                      <span className="news-also" title={`También en: ${[...new Set(i.also.map((a) => a.source))].join(', ')}`}>
                        +{new Set(i.also.map((a) => a.source)).size} {new Set(i.also.map((a) => a.source)).size === 1 ? 'fuente' : 'fuentes'}
                      </span>
                    )}
                    <span className="news-meta">
                      {i.countries.filter((c) => c !== 'us' || i.countries.length === 1).slice(0, 4).map((c) => <Flag key={c} id={c} />)}
                      {i.tags.map((t) => <span key={t} className={`news-tag t-${t}`}>{TOPIC_LABEL[t]}</span>)}
                    </span>
                    {i.summary && <span className="news-sum">{i.summary}</span>}
                  </span>
                </li>
              )];
            })}
          </ul>
        )}
        <div className="card-foot">
          <span>
            Titulares de fuentes públicas, unificados y ordenados por hora. Mercados globales: Bloomberg, WSJ, MarketWatch, Financial Times, Investing.com,
            Seeking Alpha y FinancialJuice; Reuters, AP y Unusual Whales vía sus cuentas públicas de Bluesky (X no tiene acceso gratuito). Bancos centrales: Fed, BCE,
            BoJ y BoE. Regionales: Valor e InfoMoney (Brasil), Diario Financiero (Chile), Euronews, Japan Times y Google Noticias por país (Argentina, Brasil,
            México, Chile, Colombia, Europa, Japón, China), con el medio de origen. Las fuentes generalistas solo aportan titulares de mercado.
            <b> Alto impacto</b> (resaltado): decisión o señal de tasa de un banco central, dato con sorpresa, movimiento extremo de mercado (desplome, récord,
            default, rebaja de calificación, devaluación), escalada geopolítica, renuncia de un funcionario, "última hora", o la misma noticia en 3 medios o más.
            Pasá el mouse sobre la etiqueta para ver el motivo.
            La misma noticia en varios medios se muestra una vez ("+N fuentes"). Las etiquetas de tema y país son automáticas por palabras clave (pueden fallar).
          </span>
          <span>{sources.filter((s) => !s.ok).length ? `No disponibles ahora: ${[...new Set(sources.filter((s) => !s.ok).map((s) => s.label))].join(', ')}` : 'Todas las fuentes respondieron'}</span>
        </div>
      </section>
    </div>
  );
}

// ---------- Informes diario y semanal (Noticias → Informes) ----------
const rNum = (v, d = 2) => (v == null || !Number.isFinite(v) ? '—' : `${Math.round(v * 10 ** d) < 0 ? '−' : ''}${Math.abs(v).toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d })}`);
function rChg(v, unit) {
  if (v == null || !Number.isFinite(v)) return '—';
  const d = unit === 'pb' ? 0 : 1, r = Math.round(v * 10 ** d) / 10 ** d;
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r).toLocaleString('es-AR', { minimumFractionDigits: d, maximumFractionDigits: d })}${unit === 'pb' ? ' pb' : unit === '%' ? '%' : unit === 'σ' ? ' σ' : ''}`;
}
const rDay = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'numeric', timeZone: 'UTC' });
const REP_KIND = [['daily', 'Diario'], ['weekly', 'Semanal']];

function ReportSection({ s }) {
  return (
    <section className="rep-sec">
      <h3>{s.title}</h3>
      {s.lead?.length > 0 && <ul className="rep-list">{s.lead.map((l, i) => <li key={i} className={l.tone ? `t-${l.tone}` : ''}>{l.text}</li>)}</ul>}
      {s.kind === 'quotes' && (
        <div className="rep-groups">
          {s.groups.map((g) => (
            <div key={g.title} className="rep-group">
              <div className="rep-gt">{g.title}</div>
              <table className="tbl rep-tbl"><tbody>
                {g.rows.map((r) => (
                  <tr key={r.code || r.label}>
                    <td className="name">{r.label}</td>
                    <td className="num">{rNum(r.last, r.dec)}{r.lvl}</td>
                    <td className={`num ${r.chg == null ? 'muted' : pn(r.inv ? -r.chg : r.chg)}`}>{r.chg == null && r.pct != null ? `p${rNum(r.pct, 0)}` : rChg(r.chg, r.unit)}</td>
                  </tr>
                ))}
              </tbody></table>
            </div>
          ))}
        </div>
      )}
      {s.kind === 'list' && (
        <ul className="rep-list">
          {s.items.map((i, k) => (
            <li key={k} className={i.tone ? `t-${i.tone}` : ''}>
              {i.link ? <a href={i.link} target="_blank" rel="noreferrer">{i.text}</a> : i.text}
              {i.sub && <span className="muted"> · {i.sub}</span>}
            </li>
          ))}
        </ul>
      )}
      {s.kind === 'events' && (!s.items.length ? <div className="muted">{s.empty || 'Sin eventos'}</div> : (
        <div className="tbl-wrap"><table className="tbl rep-ev">
          <thead><tr><th className="name">{s.withDate ? 'Día y hora' : 'Hora'}</th><th className="name">Evento</th><th className="num">Dato</th><th className="num">Consenso</th><th className="num">{s.id === 'data' ? 'Sorpresa' : 'Anterior'}</th></tr></thead>
          <tbody>
            {s.items.map((e, k) => (
              <tr key={k}>
                <td className="muted nowrap">{s.withDate ? `${rDay(e.date)} ` : ''}{e.time || (e.kind === 'pol' ? '' : 's/h')}</td>
                <td className="name"><span className="cell-flag">{(e.flag || CCY_FLAG_ID[e.ccy]) && <Flag id={e.flag || CCY_FLAG_ID[e.ccy]} />}{e.ccy && e.kind !== 'pol' ? <b>{e.ccy} </b> : null}{e.title}</span></td>
                <td className={`num ${e.surprise === 'up' ? 'mk-pos' : e.surprise === 'down' ? 'mk-neg' : ''}`}>{e.actual ?? '—'}</td>
                <td className="num">{e.forecast ?? '—'}</td>
                <td className="num">{s.id === 'data' ? <span className={pn(e.s)}>{rChg(e.s, 'σ')}</span> : e.previous ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      ))}
      {s.index?.length > 0 && (
        <div className="chips rep-idx">
          <span className="muted">Índice de sorpresas (actividad):</span>
          {s.index.map((x) => <span key={x.ccy} className="chip"><b>{x.ccy}</b> <span className={pn(x.last)}>{rNum(x.last, 0)}</span>{x.chg != null && <span className="muted"> ({rChg(x.chg, '')} en la semana)</span>}</span>)}
        </div>
      )}
      {s.note && <div className="rep-note muted">{s.note}</div>}
    </section>
  );
}

export function ReportsPanel() {
  const [kind, setKindS] = useState(() => storedNews('repKind', 'daily'));
  const setKind = (v) => { setKindS(v); keepNews('repKind', v); };
  const [data, setData] = useState(null);
  const [sel, setSel] = useState({});
  const [err, setErr] = useState(null);
  const [copied, setCopied] = useState(false);
  const mock = new URLSearchParams(location.search).has('mock');
  const load = (k, d) => {
    setErr(null);
    const q = k && d ? `&k=${k}&d=${d}` : '';
    (mock ? import('../mock-data.json').then((m) => m.default.rep) : fetch(`/api/country?c=rep${q}`).then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText); return j; }))
      .then((j) => { setData((cur) => (cur && k ? { ...cur, [k]: j[k] } : j)); })
      .catch((e) => setErr(e.message));
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const list = (data?.index || []).filter((x) => x.kind === kind);
  const r = data?.[kind];
  const pick = (d) => { setSel((s) => ({ ...s, [kind]: d })); load(kind, d); };
  const copy = () => navigator.clipboard?.writeText(r.text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  return (
    <div className="reports">
      <div className="news-bar">
        <div className="seg" role="group" aria-label="Tipo de informe">
          {REP_KIND.map(([k, l]) => <button key={k} className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}
        </div>
        {list.length > 0 && (
          <select className="news-select" value={sel[kind] || r?.date || ''} onChange={(e) => pick(e.target.value)} aria-label="Fecha del informe">
            {list.map((x) => <option key={x.date} value={x.date}>{rDay(x.date)} {x.date.slice(0, 4)}</option>)}
          </select>
        )}
        {r?.text && <button className="chip" onClick={copy} title="Copia el informe como texto para pegar en un chat o un correo">{copied ? 'Copiado' : 'Copiar texto'}</button>}
        <span className="muted news-count">El diario sale de lunes a viernes cerca de las 9; el semanal, los viernes.</span>
      </div>
      {err ? <div className="empty">No se pudieron leer los informes: {err}</div> : !data ? <div className="empty">Cargando…</div> : !r ? (
        <div className="empty">Todavía no hay informes {kind === 'daily' ? 'diarios' : 'semanales'}. El primero sale {kind === 'daily' ? 'el próximo día hábil a las 9' : 'el viernes a las 9'}.</div>
      ) : (
        <article className="report">
          <h2 className="title">{r.title}</h2>
          {r.headline && <p className="rep-head">{r.headline}</p>}
          {r.live && <p className="muted">Versión provisoria armada al abrir la página: la tarea programada de las 8:40 todavía no corrió (GitHub suele demorarla). Se actualiza con los datos del momento hasta que se guarde.</p>}
          {r.sections.map((s) => <ReportSection key={s.id} s={s} />)}
          <div className="card-foot">
            <span>
              Armado automáticamente con reglas fijas (sin IA) sobre los datos del panel a las {new Date(r.generatedAt).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}.
              Noticias: titulares de alto impacto, los que salieron en más medios primero. "Para tener en cuenta" solo aparece si algo se sale de lo normal
              (futuros ±1%, índices ±3%, monedas ±1,5%, commodities ±4%, tasas ±12 pb, VIX ≥ 25, spreads en percentiles extremos, uso del repo de la Fed, EMBI ±25 pb en el día).
            </span>
            {r.missing?.length > 0 && <span>Sin datos de: {r.missing.join(', ')}</span>}
          </div>
        </article>
      )}
    </div>
  );
}

// ---------- Calendario económico (dato vs consenso) ----------
const IMPACT = { high: ['Alto', 'imp-high'], medium: ['Medio', 'imp-med'], low: ['Bajo', 'imp-low'], holiday: ['Feriado', 'imp-hol'] };
const IMPACT_FILTERS = [['high', 'Alto'], ['medium', 'Alto y medio'], ['all', 'Todos']];
const CAL_CCY = ['USD', 'EUR', 'GBP', 'JPY', 'CAD', 'CNY', 'NZD', 'CHF', 'BRL', 'MXN', 'ARS', 'CLP', 'COP', 'PEN', 'INR'];
const keepCal = (k, v) => { try { localStorage.setItem(`cal.${k}`, v); } catch { /* sin almacenamiento */ } };
const readCal = (k, d) => { try { return localStorage.getItem(`cal.${k}`) ?? d; } catch { return d; } };
const calDay = (iso) => {
  const d = new Date(iso), t = new Date();
  const key = (x) => x.toDateString();
  const lbl = d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' }).replace('.', '').toUpperCase();
  if (key(d) === key(t)) return `HOY · ${lbl}`;
  if (key(d) === key(new Date(t.getTime() + 864e5))) return `MAÑANA · ${lbl}`;
  if (key(d) === key(new Date(t.getTime() - 864e5))) return `AYER · ${lbl}`;
  return lbl;
};

export function EconCalendar({ data }) {
  const events = data?.events || [];
  const [imp, setImpS] = useState(() => readCal('imp', 'medium'));
  const [off, setOffS] = useState(() => { try { return JSON.parse(readCal('off', '[]')); } catch { return []; } });
  const setImp = (v) => { setImpS(v); keepCal('imp', v); };
  const toggle = (c) => setOffS((cur) => { const n = cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]; keepCal('off', JSON.stringify(n)); return n; });
  const rank = { high: 3, medium: 2, low: 1, holiday: 0 };
  const [showPast, setShowPast] = useState(false);
  const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0);
  const matches = events.filter((e) => (imp === 'all' || rank[e.impact] >= rank[imp]) && !off.includes(e.ccy));
  const pastN = matches.filter((e) => Date.parse(e.time) < todayStart.getTime()).length;
  const shown = showPast ? matches : matches.filter((e) => Date.parse(e.time) >= todayStart.getTime());
  const now = Date.now();
  const nextId = shown.find((e) => Date.parse(e.time) > now)?.id;
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const present = [...new Set(events.map((e) => e.ccy))];
  let lastDay = null;
  return (
    <section className="card ecal" id="ecal">
      <h3>Calendario económico: esta semana y la siguiente (dato, consenso y anterior)</h3>
      <div className="news-bar">
        <div className="seg" role="group" aria-label="Impacto">
          {IMPACT_FILTERS.map(([k, l]) => <button key={k} className={imp === k ? 'on' : ''} aria-pressed={imp === k} onClick={() => setImp(k)}>{l}</button>)}
        </div>
        <div className="chips" role="group" aria-label="Monedas">
          {CAL_CCY.filter((c) => present.includes(c)).map((c) => {
            const ev = events.find((e) => e.ccy === c);
            return (
              <button key={c} className={`chip ${off.includes(c) ? '' : 'on'}`} aria-pressed={!off.includes(c)} onClick={() => toggle(c)}>
                {ev?.flag && <Flag id={ev.flag} />}{c}
              </button>
            );
          })}
        </div>
      </div>
      {pastN > 0 && (
        <button className="btn ecal-past" onClick={() => setShowPast((v) => !v)} aria-expanded={showPast}>
          {showPast ? 'Ocultar días anteriores' : `Ver días anteriores de la semana (${pastN})`}
        </button>
      )}
      <div className="ecal-head" aria-hidden="true"><span>Hora</span><span>Evento</span><span>Dato</span><span>Esperado</span><span>Anterior</span></div>
      {!shown.length ? <div className="empty">Sin eventos con estos filtros</div> : (
        <ul className="ecal-list">
          {shown.map((e) => {
            const day = calDay(e.time) + (data?.window?.ffLast && e.time.slice(0, 10) > data.window.ffLast && Date.parse(e.time) > Date.parse(`${data.window.ffLast}T23:59:59-05:00`) ? ' · SEMANA PRÓXIMA' : '');
            const sep = day !== lastDay ? <li key={`d-${e.time}`} className="ecal-day">{day}</li> : null;
            lastDay = day;
            const [impLbl, impCls] = IMPACT[e.impact] || IMPACT.low;
            const s = e.surprise;
            const sTxt = s ? `${s.diff > 0 ? '+' : s.diff < 0 ? '−' : ''}${fmtNum(Math.abs(s.diff), String(s.diff).split('.')[1]?.length || 1)}${s.unit === '%' ? ' pp' : s.unit}` : null;
            return [sep, (
              <li key={e.id} className={`ecal-row ${impCls} ${e.id === nextId ? 'is-next' : ''}`}>
                <span className="ecal-time">{e.timeKnown === false ? '—' : new Date(e.time).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}</span>
                <span className="ecal-ev">
                  <span className={`imp-dot ${impCls}`} title={`Impacto ${impLbl.toLowerCase()}`} aria-label={`Impacto ${impLbl.toLowerCase()}`} />
                  {e.flag && <Flag id={e.flag} />}
                  {e.url ? <a href={e.url} target="_blank" rel="noreferrer">{e.title}</a> : e.title}
                  {e.kind === 'auct' && e.offering && <span className="muted"> · USD {fmtNum(e.offering / 1e6, 0)} M</span>}
                  {e.id === nextId && <span className="news-new">próximo</span>}
                </span>
                <span className={`ecal-val ecal-act ${s ? `s-${s.dir}` : ''}`} title={e.actualSrc ? `Dato: ${e.actualSrc}` : e.actual ? undefined : e.ccy !== 'USD' && Date.parse(e.time) < now ? 'Sin fuente del dato real para esta moneda' : undefined}>
                  {e.actual ? <>{s && s.dir !== 'flat' ? (s.dir === 'up' ? '▲ ' : '▼ ') : ''}{e.actual}{sTxt && <small title={s.label || 'Dato − esperado'}>{sTxt} vs esperado</small>}</> : <span className="muted">—</span>}
                </span>
                <span className="ecal-val" title={e.forecastNote}>{e.forecast || <span className="muted">—</span>}</span>
                <span className="ecal-val muted">{e.previous || '—'}</span>
              </li>
            )];
          })}
        </ul>
      )}
      <div className="card-foot">
        <span>
          Horario de {tz.replace('_', ' ')}. <b>Impacto</b>: el mayor entre Forex Factory, Myfxbook y una lista propia de indicadores clave (por ejemplo, pedidos de
          desempleo, ADP, precios del ISM y PMI oficial de China quedan en medio o alto aunque Forex Factory los califique bajo).
          <b> Esperado</b>: consenso de Forex Factory; si no lo tiene, el de Myfxbook. En Brasil, mediana Focus del BCB; en Argentina, mediana REM del BCRA;
          en Chile, mediana de la EOF del BCCh; en Colombia, mediana de la EME del BanRep. México: la encuesta de Banxico no releva la inflación mensual.
          <b> Dato</b>: de la fuente oficial apenas se publica (EE.UU. FRED; Canadá StatCan; Reino Unido ONS; Eurozona BCE y Eurostat; Japón BoJ; Brasil IBGE vía BCB;
          Argentina INDEC vía BCRA; México INEGI vía Banxico; Chile INE vía BCCh; Colombia DANE vía BanRep). Donde no hay fuente oficial abierta (PMI, encuestas
          privadas, flash del HICP, IPC regionales, China, Suiza), el dato lo publica Myfxbook minutos después del anuncio. América Latina e India suman además
          los eventos de impacto medio y alto de Myfxbook.
          <b> Semana próxima</b>: Forex Factory publica su planilla semana por semana; hasta entonces se muestran EE.UU. (fecha del calendario de FRED, hora oficial y anterior),
          América Latina, licitaciones y decisiones de bancos centrales, y el consenso aparece al empezar la semana. Pasá el mouse sobre el dato o el esperado para ver la fuente. ▲/▼ y color: dato por encima / por debajo del esperado, con la diferencia (pp = puntos porcentuales). <b>Licitaciones</b>: tasa de corte (en FRN, margen de descuento) y bid-to-cover de TreasuryDirect;
          esperado = bid-to-cover promedio de las últimas 6 del mismo plazo; anterior = la licitación previa del mismo plazo.
        </span>
        <Source source="Forex Factory · Myfxbook · FRED · StatCan · ONS · BCE · Eurostat · BoJ · BCB · BCRA · BanRep · TreasuryDirect" url={data?.sources?.consensus?.url} />
      </div>
    </section>
  );
}

/** Posicionamiento especulativo de la CFTC (COT): neto de fondos apalancados / managed money en % del interés abierto, contra 3 años. */
const COT_GROUPS = [['fx', 'Monedas (largo = moneda contra el USD; índice dólar = largo de USD)'], ['rates', 'Bonos del Tesoro'], ['equity', 'Acciones'], ['cmd', 'Commodities']];
export function CotPanel() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    const mock = new URLSearchParams(location.search).has('mock');
    (mock ? import('../mock-data.json').then((m) => m.default.cot) : fetch('/api/country?c=cot').then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText); return j; }))
      .then(setData).catch((e) => setErr(e.message));
  }, []);
  const sgn = (v, d = 1) => (v == null ? <span className="muted">—</span> : <span className={pn(v)}>{v > 0 ? '▲ +' : v < 0 ? '▼ ' : ''}{fmtNum(v, d)}</span>);
  const zCell = (z) => (z == null ? <span className="muted">—</span> : <b className={Math.abs(z) >= 1.5 ? pn(z) : ''} title={Math.abs(z) >= 1.5 ? 'Posición extrema contra los últimos 3 años' : undefined}>{z > 0 ? '+' : ''}{fmtNum(z, 2)}{Math.abs(z) >= 1.5 ? ' ⚑' : ''}</b>);
  return (
    <section className="card" id="cot">
      <h3>Posicionamiento especulativo en futuros (CFTC, Commitments of Traders){data?.asOf ? ` · posiciones al ${fmtDate(data.asOf)}` : ''}</h3>
      {err ? <div className="empty">No se pudo leer la CFTC: {err}</div> : !data ? <div className="empty">Cargando…</div> : (
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Mercado</th><th className="num">Neto (% del interés abierto)</th><th className="num">Δ 1 sem.</th><th className="num">Δ 13 sem.</th>
            <th className="num">z 3 años</th><th className="num">Percentil</th><th>Últimos 2 años</th><th className="num">Asset managers</th></tr></thead>
          <tbody>
            {COT_GROUPS.map(([g, title]) => [
              <tr key={g} className="grp"><td colSpan={8}>{title}</td></tr>,
              ...data.rows.filter((r) => r.group === g).map((r) => (
                <tr key={r.key}>
                  <td className="name"><span className="cell-flag">{r.cid && <Flag id={r.cid} />}{r.label}</span> <span className="muted">· {r.who}</span></td>
                  {r.error ? <td colSpan={7} className="muted">{r.error}</td> : <>
                    <td className="num">{sgn(r.pct)}</td>
                    <td className="num">{sgn(r.chg1w)}</td>
                    <td className="num">{sgn(r.chg13w)}</td>
                    <td className="num">{zCell(r.z)}</td>
                    <td className="num">{r.pctile == null ? '—' : fmtNum(r.pctile, 0)}</td>
                    <td style={{ width: 120 }}>{r.spark?.length > 2 && <Spark data={r.spark} height={28} />}</td>
                    <td className="num">{r.am == null ? <span className="muted">—</span> : sgn(r.am)}</td>
                  </>}
                </tr>
              )),
            ])}
          </tbody>
        </table></div>
      )}
      <div className="card-foot">
        <span>
          Posición neta (largos − cortos) de los especuladores en % del interés abierto: <b>fondos apalancados</b> (fondos de cobertura y CTA) en financieros y
          <b> managed money</b> en commodities; los <b>asset managers</b> (fondos de inversión, posiciones más estructurales) van aparte. Posiciones del martes,
          publicadas el viernes. z contra 3 años; ⚑ = |z| ≥ 1,5 (mercado muy cargado de un lado). En monedas, la prueba hacia atrás muestra que la moneda más cargada a
          la compra tendió a rendir menos en los pares de Comparar, pero no mejora el modelo en todo el período: en Comparar figura como informativo.
        </span>
        <Source source="CFTC, Commitments of Traders" url={data?.url || 'https://www.cftc.gov/MarketReports/CommitmentsofTraders/index.htm'} />
      </div>
    </section>
  );
}

/** Índice de sorpresas económicas por moneda: actividad (dato mejor o peor que el consenso) e inflación (por encima o por debajo). */
const CCY_FLAG_ID = { USD: 'us', EUR: 'eu', GBP: 'gb', JPY: 'jp', CAD: 'ca', CNY: 'cn', BRL: 'br', MXN: 'mx', CLP: 'cl', COP: 'co', ARS: 'ar', PEN: 'pe', INR: 'in' };
export function SurprisePanel() {
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => {
    const mock = new URLSearchParams(location.search).has('mock');
    (mock ? import('../mock-data.json').then((m) => m.default.surprise) : fetch('/api/country?c=surprise').then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error || r.statusText); return j; }))
      .then(setData).catch((e) => setErr(e.message));
  }, []);
  const val = (v) => (v == null ? <span className="muted">—</span> : <b className={pn(v)}>{v > 0 ? '▲ +' : v < 0 ? '▼ ' : ''}{fmtNum(v, 0)}</b>);
  return (
    <section className="card" id="surprise">
      <h3>Índice de sorpresas económicas (últimos 90 días)</h3>
      {err ? <div className="empty">No se pudo calcular: {err}</div> : !data ? <div className="empty">Cargando…</div> : !data.currencies.length ? <div className="empty">Todavía no hay datos guardados</div> : (
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Moneda</th><th className="num">Actividad</th><th>Evolución</th><th className="num">Inflación</th><th className="num">Datos</th><th>Sorpresas más grandes</th></tr></thead>
          <tbody>
            {data.currencies.map((c) => (
              <tr key={c.ccy}>
                <td className="name"><span className="cell-flag">{CCY_FLAG_ID[c.ccy] && <Flag id={CCY_FLAG_ID[c.ccy]} />}{c.ccy}</span></td>
                <td className="num">{val(c.last)}</td>
                <td style={{ width: 120 }}>{c.series?.length > 2 && <Spark data={c.series.slice(-90)} height={28} />}</td>
                <td className="num">{val(c.inflation?.last)}</td>
                <td className="num">{c.n + (c.inflation?.n || 0)}</td>
                <td className="muted">{[...(c.top || []), ...(c.inflation?.top || [])].sort((x, y) => Math.abs(y.s) - Math.abs(x.s)).slice(0, 2)
                  .map((t) => `${t.title}: ${t.actual} vs ${t.consensus}`).join(' · ')}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      )}
      <div className="card-foot">
        <span>
          Cuánto vienen saliendo los datos contra el consenso. <b>Actividad</b>: positivo = mejor que lo esperado (en desempleo y pedidos de subsidio, menos es mejor).
          <b> Inflación</b>: positivo = por encima del consenso (presión para subir tasas). Cada sorpresa se mide en desvíos de las sorpresas previas del mismo
          indicador (o con una escala por unidad mientras no hay historia), se pondera por impacto y pierde la mitad de su peso cada 30 días; ±100 ≈ sorpresas de
          3 desvíos. Sin licitaciones, tasas de mercado ni reservas. La historia propia empieza el {data?.since ? fmtDate(data.since) : '30-nov-2026'} (los datos se
          guardan a diario en el repo): el índice se vuelve más estable con las semanas.
        </span>
        <Source source="Cálculo propio con datos de Myfxbook" url="https://www.myfxbook.com/forex-economic-calendar" />
      </div>
    </section>
  );
}

// ---------- Condiciones de mercado ----------
/** Nivel de un percentil de estrés en palabras (nunca solo color). */
const pctWord = (p) => (p == null ? '' : p >= 80 ? 'muy alto' : p >= 60 ? 'alto' : p > 40 ? 'medio' : p > 20 ? 'bajo' : 'muy bajo');
/** Variación con signo y unidad; en series de estrés, rojo = más tensión, verde = menos. */
function MkChg({ v, unit, stress, d = 0 }) {
  if (v == null || !Number.isFinite(v)) return <span className="muted">—</span>;
  const u = unit === 'pb' || unit === '%' ? ' pb' : unit === 'ratio' ? '%' : '';
  const x = unit === '%' ? v * 100 : v;
  const dd = unit === 'pb' || unit === '%' || unit === 'bn' ? 0 : unit === 'ratio' ? 1 : d;
  const r = Number(x.toFixed(dd)); // el color sigue al número que se ve: "0 pb" sin color
  const cls = !stress || r === 0 ? '' : r > 0 ? 'mk-neg' : 'mk-pos';
  return <span className={cls}>{sign(x, dd)}{u}</span>;
}
function PctBar({ v, stress }) {
  if (v == null) return <span className="muted">—</span>;
  return (
    <span className="share compact" title={`Percentil ${fmtNum(v, 0)}: el dato de hoy es mayor que el ${fmtNum(v, 0)}% de la historia de la ventana`}>
      <span className="share-track"><span className={`share-fill${stress && v >= 80 ? ' warn' : ''}`} style={{ width: `${Math.max(2, v)}%` }} /></span>
      <span className="share-num">{fmtNum(v, 0)}</span>
    </span>
  );
}
const lastFmt = (r) => (r.unit === 'pb' ? sign(r.last, 0) : r.unit === 'bn' ? fmtNum(r.last, r.last < 10 ? 1 : 0) : r.unit === '%' ? `${fmtNum(r.last, 2)}%` : r.unit === 'idx' ? sign(r.last, 2) : fmtNum(r.last, 2));
const sinceLbl = (r) => (r.from ? `desde ${r.from.slice(0, 4)}` : '');

function MktTable({ rows, cols = ['d1', 'm1', 'm3', 'y1'], extra }) {
  const H = { d1: '1 día', m1: '1 mes', m3: '3 meses', y1: '1 año', y3: '3 años' };
  return (
    <div className="tbl-wrap">
      <table className="tbl">
        <thead>
          <tr>
            <th style={{ textAlign: 'left' }}>Serie</th><th className="num">Último</th>
            {cols.map((c) => <th key={c} className="num">{H[c]}</th>)}
            <th style={{ textAlign: 'left' }}>Percentil</th><th style={{ minWidth: 110, textAlign: 'left' }}>12 meses</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key} title={r.note}>
              <td>
                <a href={r.url} target="_blank" rel="noreferrer">{r.label}</a>
                <span className="sub"> {fmtDate(r.date, false)}</span>
              </td>
              <td className="num">{lastFmt(r)}</td>
              {cols.map((c) => <td key={c} className="num"><MkChg v={r[c]} unit={r.unit} stress={r.stress} d={r.unit === 'idx' ? 2 : 1} /></td>)}
              <td><PctBar v={r.pct} stress={r.stress} /> <span className="sub">{r.stress && pctWord(r.pct)} {sinceLbl(r)}</span></td>
              <td><Spark data={r.spark} height={28} /></td>
            </tr>
          ))}
        </tbody>
      </table>
      {extra}
    </div>
  );
}

export function MktPanel({ data, state }) {
  if (!data) return <section className="card"><h3>Condiciones de mercado</h3><div className="empty">{state && state !== 'loading' ? `Error: ${state}` : 'Cargando…'}</div></section>;
  const ch = (id) => data.charts.find((c) => c.id === id);
  const G = data.gauge;
  const chart = (id, note, source, url) => ch(id)?.data.length > 0 && (
    <Card id={`mkt-${id}`} title={ch(id).title} note={note} source={source} url={url}><TimeChart chart={ch(id)} height={240} /></Card>
  );
  return (
    <div className="panel">
      <Errors errors={data.errors} />
      <p className="lead">
        Termómetro del mercado: crédito corporativo, volatilidad implícita, condiciones financieras y amplitud de la bolsa de EE.UU.
        El percentil dice dónde está el dato de hoy dentro de su historia (100 = el máximo de la ventana). En las series de estrés,
        rojo = la tensión sube y verde = baja, siempre con signo.
      </p>

      {G && (
        <section className="card" id="mkt-gauge">
          <h3>Condiciones hoy: <span className={G.value >= 67 ? 'mk-neg' : G.value < 33 ? 'mk-pos' : ''}>{G.label}</span> <span className="muted">({fmtNum(G.value, 0)}/100)</span></h3>
          <div className="gauge-parts">
            {G.parts.map((p) => (
              <div key={p.label} className="gauge-part"><span>{p.label}</span><PctBar v={p.pct} stress /><span className="sub">{pctWord(p.pct)}</span></div>
            ))}
          </div>
          <div className="card-foot">
            <span>Cálculo propio: promedio de los percentiles de estrés con historia larga (menos de 33 = holgadas, 33–67 = normales, más de 67 = tensas).
              Los spreads ICE de la tabla de crédito no entran: FRED solo tiene 3 años y su percentil no es comparable.</span>
            <Source source="Cálculo propio" />
          </div>
        </section>
      )}

      <section className="card" id="mkt-credit">
        <h3>Crédito corporativo (spread sobre el Tesoro, pb)</h3>
        <MktTable rows={data.credit} />
        <div className="card-foot">
          <span>OAS = spread ajustado por opciones de los índices ICE BofA. FRED publica solo los últimos 3 años de ICE (licencia), así que su percentil es contra
            ese período; para comparar con crisis anteriores, Moody's Baa − Tesoro 10 años desde 2000 (rendimiento de bonos Baa con 20 años o más).</span>
          <Source source="ICE BofA y Moody's vía FRED" url="https://fred.stlouisfed.org/series/BAMLH0A0HYM2" />
        </div>
      </section>
      <div className="grid">
        {chart('credit', 'Últimos 3 años (lo que publica FRED). Semanal.', 'ICE BofA vía FRED', 'https://fred.stlouisfed.org/series/BAMLH0A0HYM2')}
        {chart('baa', 'Referencias: 2008 ~600 pb, 2020 ~430 pb. Semanal.', "Moody's vía FRED", 'https://fred.stlouisfed.org/series/BAA10Y')}
      </div>

      <section className="card" id="mkt-vol">
        <h3>Volatilidad implícita</h3>
        <MktTable rows={data.vol} extra={data.vixCurve?.length > 0 && (
          <>
            <h4 className="sub-h">Curva del VIX</h4>
            <table className="tbl" style={{ width: 'auto', minWidth: 420 }}>
              <thead><tr><th style={{ textAlign: 'left' }}>Plazo</th>{data.vixCurve.map((x) => <th key={x.label} className="num">{x.label}</th>)}</tr></thead>
              <tbody>
                <tr><td>Hoy</td>{data.vixCurve.map((x) => <td key={x.label} className="num">{fmtNum(x.now, 2)}</td>)}</tr>
                <tr><td className="muted">Hace un mes</td>{data.vixCurve.map((x) => <td key={x.label} className="num muted">{fmtNum(x.m1, 2)}</td>)}</tr>
              </tbody>
            </table>
          </>
        )} />
        <div className="card-foot">
          <span>
            {data.vixTerm && <>VIX 3 meses / VIX = {fmtNum(data.vixTerm.last, 3)} ({data.vixTerm.last >= 1 ? 'curva con pendiente positiva: lo normal' : 'curva invertida: el mercado paga más por cobertura inmediata, señal de estrés de corto plazo'};
              percentil {fmtNum(data.vixTerm.pct, 0)} de 10 años). </>}
            Volatilidad implícita anualizada en puntos. SKEW mide cuánto se paga por cobertura contra caídas extremas (100 = sin prima). Percentil de 10 años.
          </span>
          <Source source="Cboe e ICE (MOVE) vía Yahoo" url="https://finance.yahoo.com/quote/%5EVIX" />
        </div>
      </section>
      <div className="grid">
        {chart('vix', null, 'Cboe vía Yahoo', 'https://finance.yahoo.com/quote/%5EVIX')}
        {chart('term', 'Por debajo de 1: curva invertida (estrés de corto plazo).', 'Cálculo propio con Cboe vía Yahoo', 'https://finance.yahoo.com/quote/%5EVIX3M')}
      </div>
      {chart('move', 'Semanal.', 'ICE vía Yahoo', 'https://finance.yahoo.com/quote/%5EMOVE')}

      <section className="card" id="mkt-fci">
        <h3>Condiciones financieras y tasas largas</h3>
        <MktTable rows={data.fci} />
        <div className="card-foot">
          <span>NFCI y ANFCI (Fed de Chicago) y el índice de estrés de la Fed de St. Louis son semanales y están medidos en desvíos: 0 = promedio histórico,
            positivo = más ajustadas o con más estrés. Variaciones en desvíos; en tasas, en pb. Percentil desde 2000 (TIPS e implícita, desde 2003).</span>
          <Source source="FRED" url="https://fred.stlouisfed.org/series/NFCI" />
        </div>
      </section>
      <div className="grid">
        {chart('fci', 'Semanal.', 'Fed de Chicago y Fed de St. Louis vía FRED', 'https://fred.stlouisfed.org/series/NFCI')}
        {chart('rates', 'Prima por plazo: modelo Kim-Wright de la Fed. Semanal, 10 años.', 'FRED', 'https://fred.stlouisfed.org/series/THREEFYTP10')}
      </div>

      {data.funding?.length > 0 && (
        <>
          <section className="card" id="mkt-funding">
            <h3>Financiamiento de corto plazo en dólares</h3>
            <MktTable rows={data.funding} />
            <div className="card-foot">
              <span>Spreads en pb contra la tasa que paga la Fed por las reservas (IOER hasta jul-2021, IORB desde entonces): el piso del sistema. Si el repo
                (SOFR) se pone por encima de ese piso, las reservas empiezan a escasear y los bancos pagan más por fondearse: así arrancó la crisis del repo
                de sep-2019. Saldos en USD miles de millones. Percentil desde 2018 (comienzo del SOFR). Pasá el mouse sobre cada serie para la explicación.</span>
              <Source source="Fed de Nueva York y Fed vía FRED" url="https://fred.stlouisfed.org/series/SOFR" />
            </div>
          </section>
          <div className="grid">
            {chart('funding', `Picos de fin de mes y de trimestre son normales; tensión = picos que se repiten o que no vuelven. Referencia: máximo desde 2018 ${data.sofrPeak ? `${sign(data.sofrPeak.v, 0)} pb el ${fmtDate(data.sofrPeak.d)}` : 'n/d'} (crisis del repo).`, 'Fed de Nueva York vía FRED', 'https://fred.stlouisfed.org/series/SOFR')}
            {chart('liq', 'Semanal (miércoles).', 'Fed vía FRED', 'https://fred.stlouisfed.org/series/WRESBAL')}
          </div>
          {chart('srf', 'Hasta 2021, operaciones temporales de repo de la Fed; desde jul-2021, ventanilla permanente (SRF).', 'Fed de Nueva York vía FRED', 'https://fred.stlouisfed.org/series/RPONTTLD')}
        </>
      )}

      <section className="card" id="mkt-conc">
        <h3>Amplitud y concentración de la bolsa de EE.UU.</h3>
        <MktTable rows={data.conc} cols={['d1', 'm1', 'm3', 'y1', 'y3']} />
        <div className="card-foot">
          <span>Cociente de rendimiento total (con dividendos) contra el S&P 500, base 100 hace 10 años. Si RSP/SPY e IWM/SPY bajan, la suba depende de
            pocas empresas grandes (mercado concentrado); si suben, la suba es más amplia. Variaciones en %; percentil de 10 años.</span>
          <Source source="Yahoo Finance" url="https://finance.yahoo.com/quote/RSP" />
        </div>
      </section>
      {chart('conc', null, 'Cálculo propio con Yahoo Finance', 'https://finance.yahoo.com/quote/RSP')}
    </div>
  );
}
