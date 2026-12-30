# CLAUDE.md — Macro Monitor

Contexto para Claude Code. Leer entero antes de tocar código.

## Qué es

Dashboard macro con un panel por país (Argentina, Brasil, EE.UU., Eurozona, México, Canadá, Colombia, Chile, Perú, Japón, India), una vista
**Mundo** (cuadros tipo terminal + panel lateral "Hoy", tendencias y comparativo entre países), una solapa
**Comparar** (dos países lado a lado), una solapa **Crédito USD** (spread EMBI de América Latina y curvas de los
bonos soberanos en dólares), una solapa **Sostenibilidad** (tres brechas, deuda/PBI y primario que estabiliza la deuda),
una solapa **Noticias** (titulares RSS minuto a minuto con filtros; subsolapa **Informes**: diario y semanal armados con plantillas), una solapa **Mercado** (condiciones de mercado: crédito corporativo, volatilidad implícita, condiciones financieras y amplitud), una solapa **Valuación** (subsolapas Países y Sectores de EE.UU.: ratios, P/E contra su historia y flujos de ETF) y una **Agenda** consolidada (económica y política).
Dueño: Hermes (renta fija / mercado de capitales, Argentina). Idioma de la UI y de los comentarios: español.

Objetivo de cada panel:
1. **Nivel actual**: tasa de política, inflación, expectativas, tasas de mercado, FX, índice (proxy MSCI).
2. **Dinámica**: cómo se movió cada variable a 1/3/6/12 meses (¿sube la inflación? ¿suben las
   expectativas de tasa? ¿se deprecia la moneda?).
3. **Expectativas**: encuesta y/o mercado, hoy y su evolución.
4. **Agenda**: próximas decisiones de banco central y publicaciones de datos.

## Arquitectura

```
middleware.js               Acceso: exige sesión en todo el sitio (y 401 en /api); /login y /logout. Usuarios en AUTH_PASS_<USUARIO>
api/_lib/auth.js            Login, hash PBKDF2, cookie de sesión firmada (Web Crypto)
api/country.js              GET /api/country?c=ar|br|us|eu|mx|ca|co|cl|pe|jp|in|world|usd|sust|val|rank|news|cal|pair|pairs|bt|spair|spairs|sbt|surprise|cot|mkt|rep  (función serverless Vercel, cache edge 30 min)
api/_lib/util.js            HTTP, fechas, series, kpi(), trend(), spreadSeries(), settle()
api/_lib/yahoo.js           Yahoo Finance: precios, perf, futuros Fed funds (ZQ)
api/_lib/calendar.js        Reuniones de bancos centrales + publicaciones de IPC/PIB con fecha oficial (estático; revisar cada semestre)
api/_lib/bis.js             BIS (sin clave): tasas de política WS_CBPOL y IPC WS_LONG_CPI (Perú, India)
api/_lib/sources/<pais>.js  Un adaptador por país. Devuelve el "contrato de payload" (abajo)
api/_lib/sources/usd.js     Crédito USD: EMBI por país (BCRD) + bonos soberanos en USD (onvista) vs Tesoro (FRED). Payload propio
api/_lib/sched.js           Cronogramas (cupón escalonado + amortización) de los Globales de Argentina: TIR, duration y vida promedio propias
api/_lib/usd-bonds.json     Lista de ISINs en USD por emisor (la genera scripts/discover-usd-bonds.mjs)
api/_lib/edgar.js           10 principales tenencias de SPY y los SPDR (State Street) + ratios por empresa: EDGAR (12 meses) y consenso de Yahoo (forward)
api/_lib/sources/hold.js    ?c=hold: lee holdings/latest.json de la rama data (lo arma scripts/holdings.mjs, acción holdings.yml lun–vie 21:37 UTC)
api/_lib/sec-cik.json       Ticker → CIK de la SEC (scripts/discover-cik.mjs; correr si un ETF suma una empresa nueva)
api/_lib/sources/val.js     Valuación: worldperatio (P/E e historia con desvíos) + MSCI (P/E fwd) + iShares (flujos = Δcuotas × NAV)
api/_lib/worldpe.js         Lector de worldperatio.com (P/E diario, serie mensual detailPE_data, tabla de estadísticas por ventana)
api/_lib/msci.js            Lector del factsheet mensual de MSCI (PDF, con unpdf): Div Yld, P/E, P/E Fwd, P/BV
api/_lib/ssga.js            State Street: planilla de productos SPDR (P/E FY1, P/B, crec. EPS…) y NAV/cuotas diarias por ETF
api/_lib/sources/sust.js    Sostenibilidad: FMI WEO (API SDMX) + Banco Mundial (WDI). Payload propio: countries[].rows por año
api/_lib/xlsx.js            Lector mínimo de .xlsx sin dependencias (zlib): readFirstSheet / readSheet(buf, n)
api/_lib/sources/news.js    Noticias: ~30 feeds RSS públicos + cuentas de Bluesky (Reuters, AP, Unusual Whales); Google Noticias por país; etiquetas por palabras clave; duplicados agrupados
api/_lib/sources/cal.js     Calendario económico de la semana: consenso y anterior (Forex Factory) + dato real de EE.UU. (FRED) + licitaciones (TreasuryDirect); impacto propio (IMPACT_UP)
api/_lib/myfxbook.js        Myfxbook (RSS del día): dato real, consenso faltante, impacto y eventos de AL/India; emparejado con Forex Factory; guardado por día
api/_lib/sources/mkt.js     Condiciones de mercado (?c=mkt): spreads ICE BofA y Baa (FRED), volatilidad implícita Cboe/ICE (Yahoo), NFCI/St. Louis/prima por plazo (FRED), financiamiento de corto plazo (SOFR − IORB, repo de la Fed, reservas), RSP/IWM/QQQ vs SPY
api/_lib/report.js          Informes diario y semanal con plantillas (buildDaily, buildWeekly, toText) y endpoint ?c=rep (lee la rama `data`)
scripts/report.mjs          Arma los informes y los guarda en la rama `data`; lo corre .github/workflows/report.yml (lun–vie 11:40 UTC)
api/_lib/cot.js             CFTC Commitments of Traders: posicionamiento especulativo (monedas, Tesoro, índices, commodities) en Agenda → Posicionamiento (?c=cot)
api/_lib/surprise.js        Índice de sorpresas económicas por moneda (actividad e inflación) con la historia de la rama `data` (?c=surprise)
scripts/snapshot.mjs        Fotos diarias (calendario con dato y consenso; P/E por ETF) → rama `data`; lo corre .github/workflows/snapshot.yml
api/_lib/store.js           Guardado chico entre pedidos: Runtime Cache de Vercel (@vercel/functions); Map en memoria fuera de Vercel
api/_lib/officialActuals.js Dato oficial fuera de EE.UU. para el calendario: StatCan (CA), ONS (UK), BCE y Eurostat (EZ), BoJ (JP)
api/_lib/latamCal.js        Inflación de AR, BR, CL, CO y MX para el calendario (fecha oficial + encuesta del banco central + dato oficial)
api/_lib/sources/pair.js    Comparar: cociente de ETF MSCI (con dividendos, 10 años), velas semanales, z de 3/5/10 años, tendencia y P/E relativo (?c=pair&a=&b=); matriz de pares (?c=pairs)
api/_lib/relval.js          Valuación relativa: z por ventana, calidad del P/E de worldperatio, P/E relativo y tendencia del cociente
api/_lib/rbispf.js          India (RBI): encuesta SPF (Annex 1–4), encuesta de hogares IESH (Table 3) y última resolución del MPC
api/_lib/eme.js             Colombia: Encuesta mensual de expectativas de analistas (EME) del BanRep (planilla histórica de Suameca)
api/_lib/a3.js              A3 Mercados: dólar UST$T (stream SSE de la portada); sin operaciones, A3500 del BCRA
src/model.js                Modelos de Comparar: países v3 y sectores s1 (pesos y signos calibrados con la prueba hacia atrás); lo usan signals.js, backtest.js y sectors.js
src/signals.js              Señales y conclusión de Comparar: países (v3: P/E 30, reversión 30 si ADF, momentum 20, tasas 20, tasa real 15, dólar 15, EMBI 15 — los últimos cinco en contra) y sectores (s1)
api/_lib/sectors.js         Long/short de sectores de EE.UU. (SPDR): factores, sensibilidad macro (OLS), prueba hacia atrás (?c=sbt), par (?c=spair&a=XLK&b=XLU) y matriz (?c=spairs)
api/_lib/backtest.js        Prueba hacia atrás del modelo (55 pares, semanal, 2016–hoy; ?c=bt, caché 24 h), ratio de cobertura y prueba de reversión a la media (ADF, vida media)
api/_lib/fedprobs.js        Probabilidades de la Fed por reunión: futuros ZQ (método FedWatch, cálculo propio) y Polymarket (API Gamma)
api/_lib/treasury.js        Licitaciones del Tesoro: cronograma tentativo (PDF) + TreasuryDirect (anunciadas y resultados)
api/_lib/sources/rank.js    Ranking de emisores (8 de LatAm): 4 pilares ponderados, solo datos 2025+, vs spread justificado (fundamentos × castigo por historial)
api/_lib/sovhist.js         Defaults soberanos (lista preliminar) y carga de historial; coeficientes en rank-model.json (scripts/fit-rank.mjs)
api/_lib/debtcomp.js        Composición de la deuda pública (Banco Mundial QPSD): moneda, residencia del acreedor, vencimientos a 12 meses
api/_lib/ecdebt.js          Ecuador: composición de la deuda con el Boletín de Deuda Pública del Ministerio de Economía (no reporta a QPSD)
src/App.jsx                 Tabs, carga en paralelo de todos los países, modo ?mock=1
src/version.js              Aviso "Hay una versión nueva": compara el bundle que corre con el del index.html publicado (cada 5 min y al volver a la pestaña)
src/components/Panels.jsx   Kpi, Dynamics, CountryPanel, TrendsTable, WorldPanel (MajorIndices, QuoteCard, BondTiles,
                            MiniTiles, Watchlist), ComparePanel, AgendaList
src/components/Charts.jsx   TimeChart, PathChart, Spark, AreaSpark (Recharts)
src/components/CountryMenu.jsx  Selector "Países" de la barra superior
src/components/Flag.jsx     Banderas SVG (flagcdn; los emoji de bandera no se ven en Windows)
scripts/smoke.mjs           Prueba contra las APIs REALES (requiere .env)
scripts/test-parsers.mjs    Test offline con fetch simulado + genera src/mock-data.json
scripts/mock-fetch.mjs      fetch falso: imita el FORMATO de cada API con datos sintéticos
scripts/dev-api.mjs         Servidor local de /api (alternativa a `vercel dev`)
scripts/discover-usd-bonds.mjs  Rearma usd-bonds.json (correr cada 2-3 meses o cuando un país emite)
```

Por qué serverless: los navegadores bloquean (CORS) varias de estas APIs y las claves no pueden ir al
cliente. Mismo patrón que `portfolio-terminal` (Vercel functions que hacen de proxy).

### Contrato de payload (cada adaptador)

```js
{
  id, name, flag, currency,
  kpis: [{ key, group, label, value, unit, decimals, date, source, url, note,
           trend: {m1,m3,m6,m12}, trendUnit: 'pb'|'%', direction: 'up'|'down'|'flat', spark: [{d,v}] }],
  charts: [{ id, title, unit, group?: 'exp', lines: [{key,label,step?}], data: [{d, ...}] }],
  equity: { msci: {ticker,label,series,perf}, local: {...} },
  expectations: [{ title, columns, rows, asOf, source, url }],   // tablas (p.ej. Focus)
  path: { title, kind: 'survey'|'market', path: [{label,rate}], current, source, url, note } | null,
  calendar: [{ date, event, kind: 'cb'|'data', url }],
  errors: [{ source, message }],
}
```

Reglas del contrato:
- `kpi()` calcula solo la tendencia y el sparkline. Para tasas/inflación (`unit '%'`) la variación va en **pb**;
  para niveles (FX, reservas, índices) en **%**.
- Keys que usa la vista Mundo: `policy`, `cpi`, `y2`, `fx`, `exp_rate`, `exp_cpi`. Mantenerlas en todo país nuevo.
- `group` ∈ policy | inflation | expectations | market | fx | activity (ordena la tabla de Dinámica).
- Toda fuente va dentro de `settle()`: si falla, se registra en `errors` y el resto del panel sigue.
- KPI sin fuente todavía: `{ key, group, label, value: null, note, source: 'Pendiente' }`.

## Comandos

```bash
npm install
node --env-file=.env scripts/smoke.mjs            # todas las fuentes reales; o: ... smoke.mjs co br
npm test                                          # offline; debe terminar en "OK"
node --env-file=.env scripts/dev-api.mjs          # API local :3001
npm run dev                                       # Vite :5173 (proxy /api → :3001)
# UI sin red: http://localhost:5173/?mock=1   (datos sintéticos, con cartel "DATOS DE EJEMPLO")
npm run build
```

Después de cambiar un adaptador: correr `npm test` (y actualizar `scripts/mock-fetch.mjs` si cambió el
formato) y `smoke` para ese país.

## Cuentas y credenciales — CHECKLIST PARA HERMES

| # | Qué | Para qué | Dónde se crea | Variable / lugar | Estado |
|---|---|---|---|---|---|
| 1 | Repo GitHub | Historial y deploy | github.com/new | — | ☐ |
| 2 | Proyecto Vercel (cuenta existente) | Hosting + funciones | `vercel link` o importar repo | — | ☐ |
| 3 | FRED API key | EE.UU. completo; IPC Colombia fallback | https://fredaccount.stlouisfed.org/apikeys | `FRED_API_KEY` | ☐ |
| 4 | Banxico SIE token | México completo | https://www.banxico.org.mx/SieAPIRest/service/v1/token | `BANXICO_TOKEN` | ☐ |
| 4b | BCCh API Key Token (**vence ~19-nov-2027**) | Chile por la API oficial (sin token: cuadros públicos) | https://si3.bcentral.cl/Siete/es/Siete/API → Mi Cuenta → Apikey Token | `BCCH_API_TOKEN` | ☐ |
| 4c | Contraseñas del panel (una por usuario) | Acceso al sitio | Vercel → Settings → Environment Variables (marcar Sensitive) | `AUTH_PASS_HDSP`, `AUTH_PASS_JV` (opcional `AUTH_SECRET`) | ☐ |
| 5 | (opcional) Token de app datos.gov.co | Evita rate limit de la TRM | https://www.datos.gov.co/profile/edit/developer_settings | `SOCRATA_APP_TOKEN` (no implementado aún) | ☐ |
| 6 | (opcional) LSEG / Trading Economics | DI futuro, OIS, swaps, TES, encuestas | Conectores ya usados por Hermes | a definir | ☐ |

Sin cuenta: BCB (SGS/Olinda), IBGE, BCE, Bank of Canada (Valet), BanRep (SDMX), Yahoo.

Cómo cargarlas:
- Local: copiar `.env.example` → `.env` y completar. **`.env` está en .gitignore; no commitear.**
- Vercel: Project → Settings → Environment Variables (Production y Preview) → redeploy.
- Hermes completa la columna Estado. Nunca pegar claves en este archivo.

## Cómo seguimos (handoff desde claude.ai, 18-nov-2026)

El proyecto se armó en una conversación de claude.ai y se continúa acá, en Claude Code.
Repo: `hermesdesanpablo-sys/Panel-macro` (**público**: nunca commitear `.env` ni claves). Cuenta GitHub a usar: **hermesdesanpablo-sys**
(no `Hermeslatin` ni la org `Latin-Securities`).

### Conexiones que faltan

| Conexión | Para qué | Quién | Estado |
|---|---|---|---|
| GitHub `hermesdesanpablo-sys` ↔ Claude Code | Trabajar y pushear desde Claude Code | Hermes | ☐ |
| Vercel ↔ repo `hermesdesanpablo-sys/Panel-macro` | Deploy automático en cada push a `main` | Hermes | ☐ |
| `FRED_API_KEY` en `.env` y en Vercel | EE.UU. + IPC Colombia de respaldo | Hermes | ☐ |
| `BANXICO_TOKEN` en `.env` y en Vercel | México | Hermes | ☐ |
| (opcional) Conector LSEG en Claude | DI futuro, OIS, swaps, TES/Mbono | Hermes | ☐ |
| (opcional) Base de datos chica en Vercel (KV/Postgres) + cron | Fotos diarias para historia de expectativas | Claude Code, con OK de Hermes | ☐ |

### Próximos pasos, en orden

1. `npm install` y `npm test` (debe dar OK sin red).
2. Con `.env` completo: `node --env-file=.env scripts/smoke.mjs` y arreglar todo lo ⚠ de la tabla de abajo.
   Registrar en `CHANGELOG.md` qué códigos se confirmaron o cambiaron.
3. Completar los calendarios faltantes (Banxico 2027, BanRep dic-2026 y 2027).
4. Deploy en Vercel y revisar los 7 paneles con datos reales.
5. Decidir con Hermes sobre las fotos diarias (pendiente 6) y sobre LSEG (pendiente 7).

## Estado por país

Leyenda: ✅ implementado y testeado offline · ⚠ implementado, código/ID **sin verificar contra la API real** · ❌ pendiente

Leyenda: ✔ = verificado contra la API real. Al 18-nov-2026 se verificaron con `smoke` BR, EZ, CA, CO y Mundo
(fuentes sin clave) y los tickers ZQ de Yahoo. EE.UU. (FRED) y México (Banxico) verificados con claves el mismo día.

| País | Tasa política | Inflación | Expectativas | Tasas mercado | FX | Índice | Agenda |
|---|---|---|---|---|---|---|---|
| 🇧🇷 | ✔ SGS 432 (cortada en hoy) | ✔ SGS 13522/433 | ✔ Focus anual, Selic por reunión, Focus IPCA 12m; ✔ breakeven 10Y (NTN-F/NTN-B) | ✔ Prefijado 2Y/10Y y real 10Y (Tesouro Direto, interpolado); ❌ DI futuro | ✔ SGS 1 | ✔ EWZ/^BVSP | ✔ Copom + IBGE |
| 🇺🇸 | ✔ FRED | ✔ FRED (a/a calculado; sin a/a de oct-26 porque falta oct-25, con nota) | ✔ ZQ en Yahoo; ✔ probabilidades por reunión (ZQ con método FedWatch + Polymarket); ✔ infl. esperada 1 año (Fed de Cleveland, EXPINF1YR); ✔ breakeven 5Y | ✔ DGS2/10 | ✔ DXY | ✔ EUSA/^GSPC | ✔ FOMC + 21 releases de FRED (por ID) + licitaciones del Tesoro |
| 🇪🇺 | ✔ DFR | ✔ HICP (dataset `HICP`, proveedor `4D0`) | ✔ forwards AAA `IF_*`; ✔ SPF año próximo (`exp_cpi`) y LT | ✔ AAA 2Y/10Y | ✔ | ✔ EZU/^STOXX50E | ✅ BCE |
| 🇲🇽 | ✔ SF61745 | ✔ SP30578 | ✔ Encuesta Banxico (trayectoria de tasa, infl. 12m, tabla) | ✔ Cetes/TIIE; ✔ Bono M 3Y/10Y (subasta) | ✔ FIX | ✔ EWW/^MXX | ✔ dic-2026; ❌ 2027 (no publicado) |
| 🇨🇦 | ✔ V39079 | ✔ V41690973; ✔ CPI-trim/median | proxy 2Y − overnight; ✔ breakeven LP (LONG − RRB) | ✔ GoC 2Y/10Y | ✔ | ✔ EWC/^GSPTSE | ✅ BoC |
| 🇨🇴 | ✔ Suameca 59 | ✔ Suameca 15270 (DANE) y meta 853 | ✔ EME (inflación, tasa por mes t…t+24, TRM); ✔ implícita 10Y (TES pesos − UVR) | ✔ IBR ON (nominal) y 3M (efectiva); ✔ TES 2Y (interp. 1Y–5Y), 10Y y UVR 10Y (curvas cero cupón, Suameca) | ✔ datos.gov.co 32sa-8pi3; respaldo Suameca 1 | ✔ COLO / ICOLCAP.CL | ✔ dic-2026; ❌ 2027 (no publicado) |

| 🇦🇷 | ✔ TAMAR (BCRA 44; sin tasa de política desde jul-25) y pases 1d (150) | ✔ INDEC vía BCRA (27 m/m, 28 a/a) | ✔ REM: 12m (BCRA 29, con historia) + planilla completa (inflación, TAMAR, TC, PIB, fiscal) | ✔ BADLAR; EMBI (BCRD); ❌ curva en pesos | ✔ A3500 + bandas | ✔ ARGT | ✔ IPC INDEC 15-dic-2026 |
| 🇨🇱 | ✔ BDE F022.TPM | ✔ BDE IPC var. 12m | ✔ EEE (inflación 11/23m, TPM por plazo, PIB) y EOF (TPM e inflación 12m); ✔ BCP−BCU 10Y | ✔ BCP 2Y/10Y, BCU 10Y | ✔ dólar observado | ✔ ECH; IPSA mensual (BDE) | ✔ dic-2026; ❌ 2027 (publicado, no accesible) |
| 🇵🇪 | ✔ BIS D.PE | ✔ INEI (Informe de Precios en gob.pe, PDF) + historia BIS M.PE.771 | ❌ encuesta BCRP (API bloqueada): `exp_cpi` n/d; FMI WEO aparte (`weo_cpi`) | ✔ EMBI; ❌ curva en soles | ✔ Yahoo PEN=X | ✔ EPU; ❌ S&P/BVL sin historia en Yahoo | ❌ BCRP e INEI (sin calendario legible) |
| 🇮🇳 | ✔ BIS D.IN + última resolución del MPC | ✔ OCDE (IPC del MOSPI) + historia BIS M.IN.771 | ✔ SPF del RBI (IPC y núcleo 12m, repo por trimestre, tabla anual); ✔ IESH hogares (percepción, 3 meses, 1 año); FMI WEO; proxy 3M − repo | ✔ OCDE vía FRED: call, 3M, 10Y (mensual); ❌ G-sec 10Y diario (CCIL, FBIL, CNBC y Stooq bloquean consultas automáticas; RBI solo fin de mes); ❌ G-sec 2Y | ✔ Yahoo INR=X | ✔ INDA/^NSEI | ✔ RBI MPC AF 26-27; MOSPI (previstas) |
| 🇯🇵 | ✔ BoJ call O/N (STRDCLUCON) | ✔ Oficina de Estadística (CSV base 2025) + historia BIS M.JP.771 | ✔ Tankan infl. 1a; proxy JGB 2Y − call | ✔ MOF JGB 2Y/10Y/30Y | ✔ Yahoo JPY=X | ✔ EWJ/^N225 | ✔ BoJ 2026–2027 |

### Notas de Crédito USD (onvista)
- `https://api.onvista.de/api/v1/bonds/ISIN:<ISIN>/snapshot` (sin clave): `bondsFigures.yieldToMaturity` (ISMA), `modifyDuration`,
  `priceForCalculation` y su fecha; `bondsBaseData.datetimeMaturity`; `bondsIssuer.isoCountry`.
- Las tasas son de precios indicativos de bolsas alemanas: bonos con precio de más de 10 días quedan fuera de las curvas.
  onvista calcula la TIR de los amortizables/step-up como bullet (rinde de menos): los Globales de Argentina usan cronograma propio (`sched.js`,
  precio por 100 de residual, spread a la vida promedio). Ecuador, Panamá y Uruguay amortizables siguen con onvista: contrastar con la fuente local. Spread = TIR − Tesoro de EE.UU. interpolado al plazo (FRED DGS*).
- La búsqueda (`/instruments/query`) devuelve como máximo 10 resultados: el script refina el prefijo del ISIN (CUSIP del emisor).
  Se excluyen los globales en moneda local pagaderos en USD ("RB/DL", "KP/DL") y se deduplica 144A/Reg S por (vencimiento, cupón).
- EMBI: planilla diaria del Banco Central de la Rep. Dominicana (`EMBI_URL` en usd.js + `?v=<timestamp>`: sin eso el CDN le sirve a Vercel la copia del día anterior; ~1 MB,
  historia desde 2007, columnas Global, LATINO, REP DOM y 16 países). Valores en puntos porcentuales → pb. Sin API: se baja
  la planilla en cada request (cache 30 min). Si cambia el encabezado, `parseEmbi` falla con un error claro.

### Notas de Argentina
- BCRA API v4 (sin clave): `https://api.bcra.gob.ar/estadisticas/v4.0/monetarias/<id>?desde=&hasta=` (la v3 devuelve 410).
  Ids en `BCRA` (ar.js). La 160 "tasa de política" está discontinuada desde jul-2025.
- REM: el link a `relevamiento-expectativas-mercado-tablas-AAAA-MM.xlsx` se toma de https://www.bcra.gob.ar/relevamiento-expectativas-mercado-rem/
  (secciones por título en la columna B; períodos mensuales como serial de Excel). También hay un `...-historico.xlsx` de URL fija.
- Fiscal: datos.gob.ar series 379.9_SUPERAVIT_017__23_94 (primario) y 379.9_RESULTADO_017__18_38 (financiero), SPN base caja,
  millones de pesos; acumulado 12 meses / PBI nominal del FMI interpolado. Verificado: 2025 = 1,38% y 0,17% del PBI.
- No hay API de la deuda oficial (Finanzas publica PDF/Excel trimestral): en Sostenibilidad queda la del FMI (gobierno general).

### Notas de Sostenibilidad (FMI WEO + Banco Mundial)
- FMI: `https://api.imf.org/external/sdmx/3.0/data/dataflow/IMF.RES/WEO/+/<PAISES>.<INDICADORES>.A` (SDMX-JSON 3.0, sin clave).
  La API "DataMapper" de imf.org responde 403 a consultas automáticas: usar esta. Eurozona = `G163`.
  Indicadores: BCA_NGDPD, GGXCNL_NGDP, GGXONLB_NGDP, GGXWDG_NGDP, NGSD_NGDP, NID_NGDP, NGDP, NGDP_RPCH. Desde el año en curso = proyección.
- Banco Mundial: `api.worldbank.org/v2/country/<ISO3;...>/indicator/<código>?format=json` — NE.RSB.GNFS.ZS (balanza bys),
  DT.DOD.DECT.GN.ZS (deuda externa, solo emergentes), FI.RES.TOTL.MO (reservas en meses), DT.TDS.DECT.EX.ZS (servicio de deuda externa).
- Datos oficiales (columnas "Oficial"): AR Hacienda mensual; BR SGS 13762 (DBGG), 5793/5727 (NFSP 12m, positivo = déficit → se invierte);
  CL BCCh F051.D7.PPB.C.Z.Z.T (deuda GC) y F051.G21.PPI.C.Z.Z.T (balance trimestral en % del PBI ANUAL → se suman 4 trimestres);
  EA Eurostat gov_10q_ggdebt / gov_10q_ggnfa (B9 en % del PBI del trimestre → se promedian 4); EE.UU. FRED GFDEGDQ188S y FYFSGDA188S.
- Diferencias esperables FMI vs oficial: perímetro (gobierno general vs nacional/central), base caja vs devengado (intereses
  capitalizables), y definición de deuda (el FMI incluye en Brasil todos los títulos del Tesoro en cartera del BCB: 93% vs DBGG 83%).
- Tres brechas: CC = resultado fiscal + (S − I) privado. Intereses netos = primario − total. i = intereses·(1+g)/d₋₁;
  primario que estabiliza = d₋₁·(i − g)/(1 + g). Con inflación alta y deuda en USD (Argentina) la fórmula en moneda local
  no captura el efecto cambiario (se avisa en la UI). El test offline verifica que la identidad cierre todos los años.

### Notas de composición de la deuda y ranking de emisores
- QPSD (Banco Mundial, `api.worldbank.org/v2/country/<ISO3;…>/indicator/DP.DOD.<X>.CR.<SECTOR>.Z1?source=20&mrnev=1`): X = DECT total,
  DECF moneda extranjera, DECN moneda local, DECD acreedores residentes, DECX no residentes, DSTC corto plazo, y `DLTC.CR.L1` (largo plazo
  que vence en ≤1 año). SECTOR: GG / CG / BC. Se usa CG; Chile solo tiene BC. Un indicador inexistente para un sector responde 400.
  Solo se combinan componentes del mismo trimestre que el total. Sin datos: India (no reporta), Eurozona (sin agregado).
- Ecuador (`ecdebt.js`): página `finanzas.gob.ec/deuda-publica-nueva-metodologia/` → links `download.php?id=` ("Base de Datos Boletín de Deuda
  <Mes> <Año>" y "Perfil Vencimientos CP Externa Interna <Mes> <Año>"; redirigen a economicoproductivo.gob.ec). Base: hoja "1." (sheet2,
  miles de USD: Total Deuda Externa / Interna, DEUDA PÚBLICA TOTAL, PIB NOMINAL). Perfil CP: hoja "16." (sheet17), fila "CAPITAL DEUDA
  EXTERNA + INTERNA", se suman los 12 primeros meses. ~2 meses de atraso; ~12 s de descarga. Dolarizado → 100% "moneda extranjera".
- Otras fuentes confirmadas para el ranking (20-nov-2026): WGI `GOV_WGI_<GE|RL|CC|RQ|PV|VA>.EST?source=3` (2025); IDS
  `DT.DOD.DSTC.IR.ZS` (deuda externa de corto plazo / reservas, solo emergentes, 2024; sin Chile ni Uruguay); FMI WEO `GGR_NGDP`
  (ingresos) para intereses/recaudación; BoC-BoE Sovereign Default Database (`bankofcanada.ca/wp-content/uploads/2026/10/BoC-BoE-Database-2026.xlsx`,
  hoja 2 "Debt_2026.csv": monto en default en USD M por país, año y acreedor; usar umbral de monto: Perú arrastra montos chicos de la era Brady).
- Sin fuente gratuita: calificaciones crediticias (pagas); base de tenedores del FMI (Arslanalp-Tsuda) sin descarga actualizada.
- Ranking (`rank.js`): universo AR BR CL CO MX PE UY EC; pesos fiscal 25 / composición 25 / externo 20 / institucional 15
  (Hermes, 20-nov-2026). **Regla: solo datos con fecha ≥ 2025** (`MIN_YEAR`); sin dato reciente el indicador queda vacío. Min–max contra el
  grupo (≥3 países con dato).
- Historial de pago (11-dic-2026): ya no es pilar, es un castigo sobre el spread justificado. ln s = a + b1·puntaje + b2·h, h = Σ 0,5^((año − default)/vida media).
  b1, b2 y la vida media salen de `scripts/fit-rank.mjs` → `api/_lib/rank-model.json`: panel de 16 países del EMBI 2008–2025 (log spread menos el promedio
  del año; puntaje de pesos fijos con deuda, intereses/ingresos, resultado, cuenta corriente, reservas y WGI; sin composición por falta de historia;
  se excluyen ec-2008/09, ar-2020, ec-2020 con los bonos en default). Vida media por validación dejando un país afuera (3–50 años): 20 años, ×2,0 por un
  default reciente; R² fuera de muestra 0,24 → 0,57 (la curva es casi plana entre 10 y 50 años). `a` se ancla al grupo de hoy (`justifiedSpreads`).
  Defaults en `api/_lib/sovhist.js` (`DEFAULT_EVENTS`): **lista preliminar** (AR 2001/2014/2020, EC 1999/2008/2020, DO 2005). Uruguay 2003 no cuenta (Hermes: canje con default
  selectivo, sin impacto en la deuda). Reemplazar por la base
  BoC-BoE cuando Hermes pase la planilla (umbral ≥ USD 1.000 M, solo acreedores comerciales: BR 2022 y MX 2024 con "otros oficiales" no cuentan;
  `parseDefaults` ya la lee) y volver a correr `fit-rank.mjs`. El servidor del Banco de Canadá responde 403 a descargas automáticas (Akamai):
  no se elude, ni desde Vercel ni con la acción de GitHub; la URL cambia con cada edición (octubre).
  Fuentes lentas del ranking: `withRetry` (util.js) + `lastGood` (store.js): último dato bueno 30 días si no responden a tiempo.

### Notas de Chile (BCCh BDE)
- Fuente principal: API oficial `SieteRestWS.ashx?token=<BCCH_API_TOKEN>&function=GetSeries&timeseries=<código>&firstdate=aaaa-mm-dd`
  (el token lleva `$` y `/`: va codificado en la URL; la respuesta viene en latin-1). El token **vence al año**: con token
  vencido el panel muestra el aviso "token inválido o vencido" y sigue con los cuadros públicos.
- Respaldo sin credenciales: las páginas públicas de cuadros:
  `https://si3.bcentral.cl/Siete/ES/Siete/Cuadro/<CAP>/<MENU>/<CUADRO>` (filas con `data-serie`, fechas en los `<th>`).
  Diarios: año en curso; `?cbFechaDiaria=AAAA` trae otro año. Mensuales: varios años por defecto. Cuadros en `CUADROS` (cl.js).
- EEE (mensual, economistas) y EOF (quincenal, operadores financieros). En la tabla se usa el valor de la fecha exacta de la
  última encuesta (las preguntas por "diciembre de cada año" rotan).
- Si el BCCh cambia el HTML, `parseBdeCuadro` falla con "cuadro sin fechas/series". Alternativa: pedir credenciales de la API.

### Notas de India (RBI SPF)
- Survey of Professional Forecasters, bimestral (~45 panelistas). Lista: `www.rbi.org.in/Scripts/BimonthlyPublications.aspx?head=Survey of Professional
  Forecasters - Bi-monthly` (fecha en `<b>Mon DD, AAAA<b>`, link `PublicationsView.aspx?id=<id>`). Cada página trae las tablas: Annex 1/2 (año fiscal
  en curso y siguiente: media, **mediana**, máx, mín, q1, q3), Annex 3 (trimestrales en bloques de 4 columnas; fila "Policy Repo Rate (end-period)"),
  Annex 4 (IPC general y núcleo por trimestre). Se leen las 6 últimas rondas con página HTML: IPC, núcleo y repo "a 12 meses" = último trimestre
  del pronóstico (t+4), con historia por ronda. La ronda más nueva a veces sale solo en PDF; los PDF de rbidocs.rbi.org.in responden con un
  desafío anti-bot (no se usan). Ronda que la lista muestra solo en PDF: se busca su página en el comunicado "Forward Looking Surveys"
  (`BS_PressReleaseDisplay.aspx`, links `PublicationsView.aspx?id=`); la página puede existir vacía unas horas. Año fiscal abr–mar: Q1 = abr–jun (`fyQuarterEnd`).
- IESH (encuesta de expectativas de inflación de los hogares, bimestral, ~6.000 hogares en 19 ciudades): lista en BimonthlyPublications.aspx?head=
  Inflation Expectations Survey of Households - Bi-monthly; la "Table 3" de la última ronda trae la historia de 7 rondas (mes de la encuesta "Sep-26";
  percepción actual, 3 meses y 1 año: media y **mediana**, con su SE). Ronda nueva sin página: se busca en "Forward Looking Surveys" como el SPF.
- Repo: BIS (D.IN) llega con ~1 mes de atraso; `rbiMpcDecision` lee la última "Resolution of the Monetary Policy Committee" de la lista de
  comunicados ("MPC voted ... policy repo rate ... to X per cent"; fecha = último día de la reunión) y la agrega a la serie.

### Notas de inflación (fuentes nacionales antes que el BIS)
- El BIS (WS_LONG_CPI) republica el IPC con 1–2 meses de atraso: queda como historia y se empalma (`splice` en util.js) con la fuente nacional.
- Perú (`inei.js`): buscador de gob.pe (`/institucion/inei/informes-publicaciones?term=indicadores de precios de la economía`) → "Informe de Precios Nº N –
  <Mes de publicación>" → PDF en cdn.www.gob.pe (se lee con unpdf: "últimos doce meses … X% Nacional … Y% Lima Metropolitana"; mes del dato del encabezado
  "Dic.25 - Nov.26"). Sale el día 1 del mes siguiente. La inflación esperada de Perú queda n/d: la proyección del FMI (dic/dic del año próximo, de abril u
  octubre) no es comparable con encuestas a 12 meses y va como `weo_cpi`.
- Japón: `stat.go.jp/data/cpi/2025/csv/zmi2025aa.csv` (Shift-JIS, índice nacional base 2025 desde ene-2025; columna 2 "All items"); link en `/data/cpi/1.htm`.
- India: OCDE `sdmx.oecd.org/.../DSD_PRICES@DF_PRICES_ALL,1.0/IND.M.N.CPI.PA._T.N.GY` (responde 500 a veces y con `Accept` SDMX: se reintenta).
  Japón ya no está en ese dataset; Perú nunca estuvo.
- EE.UU.: el BLS no relevó oct-2025 (cierre del gobierno), así que oct-2026 no tiene a/a; el KPI lo avisa (`cpiGapNote`).
- Inflación esperada comparable en Comparar: horizonte de 12 meses o del año próximo (EE.UU. Fed de Cleveland 1 año, Eurozona SPF año próximo,
  Japón Tankan 1 año, encuestas nacionales en AL e India). Canadá sigue con el breakeven de largo plazo (sin encuesta a 12 meses en Valet).

### Notas de Japón
- BoJ API (sin clave): `https://www.stat-search.boj.or.jp/api/v1/getDataCode?format=json&lang=en&db=<DB>&code=<CODE>&startDate=<AAAAMM | AAAA0T>`.
  Trimestral (Tankan, db `CO`) usa `AAAA0T` (T = trimestre); fechas de respuesta `202603` = 3er trimestre.
- El IPC de Japón ya no está en OCDE/FRED (cortado en 2022): se toma del BIS. El BoJ no publica la meta como serie: se usa la call O/N.
- Curva JGB: CSV del MOF (`historical/jgbcme_all.csv` + `jgbcme.csv` del mes en curso).

### Notas de México (Banxico SIE)
- Límite de consultas: probar IDs de a muchos dispara "Límite de consultas superado" por varios minutos (afecta también a la página).
- Encuesta a especialistas: IDs en los cuadros del SIE CR154 (inflación anual), CR155 (12 meses), CR163 (PIB), CR168 (tasa de
  fondeo por trimestre), CR171 (tipo de cambio). En cada horizonte el orden es Media, Mediana, Q1, Q3, Mín, Máx, Desvío, N.
- Bonos M: solo rendimientos de subasta primaria (SF43883 3Y, SF44071 10Y); el vector de precios diario no expone rendimientos de Bonos M.

### Notas de Brasil (Tesouro Direto)
- CSV público del Tesouro Transparente (~15 MB), ordenado de la fecha más nueva a la más vieja: se lee en streaming y se corta en 13 meses.
- 2Y: LTN interpolada; 10Y: NTN-F interpolada; real 10Y: NTN-B (con y sin cupón). No se extrapola fuera de los vencimientos.

### Notas de Colombia (BanRep Suameca)

- Todo sale de Suameca (`api/_lib/suameca.js`), la API REST pública del BanRep, sin clave:
  `https://suameca.banrep.gov.co/estadisticas-economicas-back/rest/estadisticaEconomicaRestService/consultaInformacionSerie?idSerie=<id>`
  (una serie con toda la historia; fechas en epoch ms de la medianoche de Bogotá). Ids en `SUA` (co.js), confirmados el 27-nov-2026:
  59 tasa de política (diaria, efectiva anual; la API la repite hacia fechas futuras → se corta en hoy), 241/242/243 IBR overnight/1M/3M
  **nominal** (se convierte a efectiva anual con `ibrEffective`: (1 + n·p/360)^(360/p) − 1), 15270 inflación total anual (DANE), 853 meta,
  850 UVR, 1 TRM, 15272–15274 cero cupón TES pesos 1/5/10Y y 15275–15277 TES UVR (tasa real). Ojo: el id de la página
  (`informacionSerie/640001/...`) es el del menú, no el de la serie.
- Catálogos: `consultaMenuXopcion?opcion=CATALOGO_DATOS` (menú de estadísticas) y `?opcion=ENCUESTAS` (encuestas, con sus archivos en
  `listaDocumento`). `consultaMenuXId?idMenu=` responde vacío a consultas automáticas: no se usa.
- El servidor no manda el certificado intermedio (GeoTrust EV RSA CA G2): se agrega ese intermedio público en el código (vence 2-jul-2030).
  En un entorno con proxy, probar con `NODE_USE_ENV_PROXY=1`.
- EME (`api/_lib/eme.js`): Encuesta mensual de expectativas de analistas económicos. Se lee la "Serie histórica" (`series_historicas.xlsx`,
  ~2 MB, URL tomada del catálogo de encuestas) por nombre de hoja: INFLACION_TOTAL, TRM y TASA DE INTERVENCION BR (t … t+24 meses).
  Valores en decimal; se usa la mediana. En memoria 6 h. La hoja INFLACION_SIN_ALIMENTOS pesa 8,7 MB descomprimida: no se lee
  (`readSheetsByName` solo descomprime las hojas pedidas). También usa la EME el calendario económico (consenso del IPC m/m).
- IPC a/a: serie oficial 15270. `ipcFromUvr` (IPC a/a de M = UVR(15/M+2)/UVR(15/M−10) − 1, coincide con el DANE) queda para el m/m del
  calendario: la UVR se publica con ~1 mes de adelanto, por eso el dato se muestra recién después de la hora de publicación.
- Inflación implícita 10Y = (1 + TES pesos 10Y) / (1 + TES UVR 10Y) − 1, con las curvas cero cupón.
- El SDMX (`totoro.banrep.gov.co`) responde "Sitio en Mantenimiento" desde nov-2026: se dejó de usar.

### Notas de la Fed y el Tesoro
- FedWatch (`fedWatch`): la tasa previa a cada reunión sale del contrato del mes anterior si ese mes no tiene reunión (si no, de la posterior
  de la reunión anterior; para la primera, la EFFR spot). La posterior sale del contrato del mes siguiente si no tiene reunión; si no, se despeja
  del promedio del mes. Movimientos de 25 pb, repartidos entre los dos más cercanos. Incluye prima por plazo: en reuniones lejanas exagera.
- Polymarket: `gamma-api.polymarket.com/events?closed=false&tag_slug=fed-rates`, eventos "Fed Decision in <Mes>?" (mercados 50+/25 bps
  decrease, No change, 25/50+ bps increase). Precio del "Sí" = probabilidad; se normaliza a 100%. Solo lectura, sin cuenta.
- Tesoro: `home.treasury.gov/system/files/221/Tentative-Auction-Schedule.pdf` (se lee con unpdf) y `treasurydirect.gov/TA_WS/securities/upcoming|auctioned?format=json`.
  Se emparejan por fecha + tipo (Note/Bond/TIPS/FRN) + plazo original (`originalSecurityTerm`: las reaperturas figuran como "9-Year 8-Month").

### Notas del calendario económico
- Forex Factory: `nfs.faireconomy.media/ff_calendar_thisweek.json` (title, country = moneda, date con desvío ET, impact, forecast, previous; sin dato real
  ni semana siguiente). Piden no bajarla más de un par de veces cada 5 minutos: por eso el endpoint `cal` tiene caché de 3 min.
- Dato real de EE.UU.: `US_ACTUALS` en cal.js (regex del título → serie de FRED + transformación level/diff/mom/yoy + escala). Si Forex Factory
  cambia un título, ese dato queda "—" hasta actualizar el mapa. Se usa `realtime_start` de la última observación para no confundir el dato anterior.
- Fuera de EE.UU. (`OFFICIAL_ACTUALS` en officialActuals.js): StatCan `getDataFromVectorsAndLatestNPeriods` (POST; vectores 41690973 IPC,
  108785713/4/5 común/mediana/recortado, 2062811 empleo, 2062815 desempleo, 65201210 PIB, 52367097 ventas minoristas; `releaseTime`);
  ONS `www.ons.gov.uk/<ruta de la serie>/data` (D7G7, DKO8, D7OE, ECY2, IHYQ en pn2/qna, MGSX, J5EK; `releaseDate`); BCE HICP con
  `updatedAfter` (404 = sin dato nuevo); Eurostat `namq_10_gdp` y `une_rt_m` con geo EA21. El flash del HICP no está en ninguna API pública.
- Japón (BoJ API): PPI a/a `PR01/PRCG20_2200000000%`, SPPI a/a `PR02/PRCS20_5200000000%` (el "%" va codificado en la URL), Tankan grandes
  empresas `CO/TK99F1000601GCQ01000` (manufactura) y `TK99F2000601GCQ01000` (no manufactura). Frescura: `LAST_UPDATE` (AAAAMMDD, Tokio).
  IPC, desempleo, ventas, producción y PIB: e-Stat (requiere appId gratuito, `ESTAT_APP_ID`; pendiente).
- Mundo: la variación del día de todas las cotizaciones va contra `meta.previousClose` de `range=1d` (`yahooPrevClose`); las barras diarias de
  `range=1y` no sirven en monedas, futuros ni índices de Asia. Series de Yahoo ajustadas por dividendos (`adjclose`) por defecto.
- USDARS: UST$T de A3 (`a3mercados.com.ar/api/market-data/stream?streams=Dashboard`, `totals[UST$T000]`); con value 0 (sin operaciones) se usa
  `BCRACOM3500`. `/api/market-data/dollar-refs` solo trae BCRA y MATBA y limita consultas (429).
- América Latina: Focus mensual `ExpectativaMercadoMensais` (IPCA, DataReferencia MM/AAAA, última encuesta anterior a la publicación);
  el IBGE informa la hora en UTC (12:00 = 09:00 de Brasilia). Argentina usa `DATA_RELEASES.ar` (actualizar con el calendario del INDEC de 2027).
- México: SIE SP30577 (m/m) y SP30578 (a/a); la encuesta de Banxico (CR154) no releva la inflación mensual. Chile: EOF `F089.EOF.VII.MA.D`
  (mes actual, se usa la última encuesta del mes de referencia), IPC `F074.IPC.VAR.Z.Z.C.M` (m/m) y `F074.IPC.IND.Z.EP09.C.M` (a/a, pese al "IND").
  Colombia: m/m = UVR(15/M+2)/UVR(15/M+1) − 1; la UVR se conoce antes que el DANE, por eso el dato se muestra recién después de la hora de publicación.
- Semana siguiente: `US_NEXT` en cal.js (release de FRED → títulos, hora oficial ET, unidad). Sin durables (release 95 mezcla anticipo y órdenes de fábrica).
  Ventana: domingo de la semana en curso (ET) + 13 días. Monedas excluidas en `EXCLUDE` (AUD).
- Licitaciones: historia por tipo con `TA_WS/securities/auctioned?type=Note|Bond|TIPS|FRN&days=400` (el endpoint `search` responde 500).
- Myfxbook (`myfxbook.js`): `https://www.myfxbook.com/rss/forex-economic-calendar-events`, RSS público con los eventos del **día en curso (GMT)** de
  todos los países: título "<País> <Evento>", impacto como clase del ícono (`sprite-high|medium|low-impact`), anterior, consenso y dato real.
  Se empareja con Forex Factory por país (adjetivo German/French/Italian/Spanish → país; sin adjetivo = Euro Area), ±18 h, misma frecuencia
  (m/m, y/y, q/q), nombre canónico (`canon`: CPI = Inflation Rate, NFP, claims, PMI NBS…) y el anterior como desempate. Completa el dato real
  (cuando no hay fuente oficial) y el consenso faltante; el impacto final es el mayor entre Forex Factory, Myfxbook e `IMPACT_UP` (cal.js).
  Suma los eventos de impacto medio/alto de BRL, MXN, CLP, COP, ARS, PEN e INR (sin decisiones de tasa ni la inflación que ya trae latamCal).
  Como el RSS solo trae el día, cada día leído se guarda en el Runtime Cache de Vercel 16 días (`store.js`, clave `mfx:v1:<AAAA-MM-DD>`):
  es caché con desalojo, no base de datos; si se pierde, ese día queda sin el dato de Myfxbook.
- Descartados para el calendario: TradingView (403), Trading Economics (la cuenta guest se discontinuó, 410), Forex Factory semana siguiente (404).

### Notas de fotos diarias e índice de sorpresas
- Rama `data` (la crea la acción; Vercel no la despliega: `vercel.json` → `git.deploymentEnabled.data = false`). Archivos: `calendar/AAAA-MM.json`
  (eventos de Myfxbook con dato o consenso) y `pe/AAAA.json` (fecha → ETF → pe de iShares, peFwd de State Street, msciPe/msciPeFwd, wpe).
  El panel los lee de `raw.githubusercontent.com/hermesdesanpablo-sys/Panel-macro/data/...` (repo público).
- Índice de sorpresas (`surprise.js`): sorpresa = (dato − consenso) / desvío de las sorpresas previas del mismo indicador (≥ 6) o escala por unidad;
  recorte ±3; desempleo y pedidos de subsidio invertidos; sin licitaciones, tasas, reservas ni discursos. Inflación y precios en un índice aparte.
  Índice = promedio ponderado por impacto con vida media de 30 días sobre 90 días, × 33. Historia propia desde el 30-nov-2026.

### Notas de Mercado (condiciones de mercado)
- Spreads ICE BofA en FRED (BAMLH0A0HYM2, BAMLH0A3HYC, BAMLC0A0CM, BAMLC0A4CBBB, BAMLEMCBPIOAS, BAMLEMHBHYCRPIOAS): **solo 3 años de historia**
  (licencia de ICE desde 2023), así que su percentil es contra esos 3 años. Historia larga: Moody's Baa − Tesoro 10 años (BAA10Y, desde 2000).
- Volatilidad (Yahoo, 10 años): ^VIX9D, ^VIX, ^VIX3M, ^VIX6M, ^VVIX, ^SKEW, ^MOVE, ^OVX, ^GVZ. ^VXEEM dejó de publicarse (solo 12 datos): no se usa.
- Condiciones financieras (FRED, semanales): NFCI, ANFCI, STLFSI4; prima por plazo Kim-Wright THREEFYTP10; DFII10 y T10YIE.
- Índice propio "Condiciones hoy" (`stressGauge`): promedio de percentiles de Baa, VIX, MOVE, NFCI y St. Louis (todas con ≥10 años); < 33 holgadas,
  > 67 tensas. Los spreads ICE no entran (ventana de 3 años: el high yield en p98 de 3 años es p7 del Baa desde 2000, 15-dic-2026).
- Amplitud: cocientes de rendimiento total RSP/SPY, IWM/SPY y QQQ/SPY, base 100 hace 10 años.
- Financiamiento de corto plazo (FRED, desde 2018): SOFR, SOFR99 y EFFR contra el piso de la Fed (IOER hasta el 28-jul-2021, IORB desde el 29;
  `spreadOf` toma el último dato del piso a cada fecha), papel comercial financiero 3M (DCPF3M) − letra 3M (DTB3), uso del repo de la Fed (RPONTTLD:
  operaciones temporales hasta 2021, ventanilla permanente SRF después; sin percentil, se cuentan días con uso en 90), ON RRP (RRPONTSYD),
  reservas (WRESBAL) y cuenta del Tesoro (WTREGEN) en USD miles de millones. Gráficos con máximo semanal (`weeklyMax`) para no esconder picos.
  No entra en "Condiciones hoy" (historia desde 2018, no 10 años).

### Notas de Informes (Noticias → Informes)
- Sin IA (Hermes eligió plantillas el 17-dic-2026; con IA haría falta una clave de la API de Anthropic, que se paga aparte de claude.ai).
- `scripts/report.mjs` llama a los adaptadores world, news, cal, mkt y usd + futuros de Yahoo (`FUTURES` en report.js) y escribe en la rama `data`:
  `informes/diario/AAAA-MM-DD.json`, `informes/semanal/AAAA-MM-DD.json` (viernes) e `informes/index.json`. Cada diario guarda una foto (`snap`: cotizaciones,
  índice de condiciones, spreads, VIX/MOVE, EMBI y titulares de alto impacto) que usa el semanal: titulares de la semana y cambio contra hace una semana.
- Respaldo: GitHub demora la acción programada (a veces horas). Si pasadas las 8:40 de un día hábil falta el informe del día (o el semanal del viernes),
  `rep()` lo arma en el momento (`live: true`, aviso "Versión provisoria"); cuando la acción lo guarda, se usa el guardado.
- Fechas en hora de Buenos Aires (UTC−3, `arDate`). Umbrales de "Para tener en cuenta" en `buildDaily`. Secreto opcional `FRED_API_KEY` en GitHub Actions.
- Semanal: toda variación contra el cierre del viernes anterior (`prevFriday`; campo `wtd` en Mundo y Mercado), aunque el último dato sea del jueves.
  Spreads, VIX, MOVE y NFCI con `inv: true` (suba en rojo). El índice de condiciones se compara con la foto del diario del lunes (cierre del viernes).
- El primer semanal no tiene diarios de la semana: sucesos solo de las últimas 24–48 h.

### Notas de Noticias
- Alto impacto (`highImpact` en news.js, ~5% de los titulares): decisión o señal de tasa con etiqueta de banco central, dato con sorpresa,
  movimiento extremo de mercado, escalada geopolítica, renuncia, "breaking", o la misma noticia en ≥3 medios. Se resalta en la UI con etiqueta
  "Alto impacto" (motivo en el tooltip) y hay un filtro "Solo alto impacto".

### Notas de la Agenda
- `calendar.js`: `POLICY_MEETINGS` (bancos centrales) y `DATA_RELEASES` (IPC y PIB) con la fuente de cada calendario;
  `agendaEvents(id)` une ambos. En vivo: BR (API del IBGE, nombres completos: "Índice Nacional de Preços ao Consumidor Amplo" = IPCA,
  "... Amplo 15" = IPCA-15), EE.UU. (FRED releases) y CO (vista mensual del DANE, `parseDaneMonth`).
- Fuentes de las fechas estáticas: INDEC `ftp/cuadros/publicaciones/calendario_<N>sem<AAAA>.pdf`; INEGI
  `contenidos/saladeprensa/doc/cal_<AAAA>.pdf`; BCE `press/calendars/statscal/ges/html/sthicp.en.html` (HICP flash/final);
  StatCan "Next release" de cada comunicado de The Daily; MIC `stat.go.jp/english/data/cpi/1582.htm`; Cabinet Office
  `esri.cao.go.jp/en/sna/kouhyou/kouhyou_top.html`; RBI `Scripts/Annualpolicy.aspx`; MOSPI Advance Release Calendar (PDF).
- No se cargan fechas estimadas: si un calendario no se puede leer (BCRP, INEI, BCCh), queda vacío y anotado como pendiente.
- Político: `POLITICAL_EVENTS` (kind `pol`, `tentative` → "previsto") y `POLITICAL_UNDATED` (sin fecha). `country.js` los agrega
  a cada país fuera del tope de 20 eventos. Revisar cada trimestre (PASO 2027 en discusión; decreto de Francia antes del 7-feb-2027).

### Notas de Comparar (modelo y prueba hacia atrás)
- `backtest.js`: datos de los 11 países (ETF MSCI con dividendos 10 años y monedas de Yahoo; P/E mensual de worldperatio; IPC y tasa de política del
  BIS). Cada semana se recalculan los factores con la información disponible en esa fecha (IPC con 45 días de rezago, ventanas que terminan en t) y se
  comparan con el rendimiento del cociente a 13 y 26 semanas. Métricas: IC (correlación), acierto de signo, rendimiento medio de señales fuertes/sesgos.
- Resultado (7-dic-2026, 26 semanas): el modelo v1 (todos los factores a favor) acertaba 43–44% con −3% promedio. Momentum, moneda y tasas
  funcionaban al revés (IC negativo); el P/E relativo positivo; la reversión del precio solo en pares que pasan el ADF (IC +0,10 vs −0,02).
  v2 (P/E 30, reversión 30 si ADF, momentum 20 y tasas 20 en contra): 53–56% de acierto, +1,9/+2,5% por señal fuerte en cada mitad.
  Los signos se eligieron mirando toda la historia (los que coinciden en las dos mitades): evidencia moderada, no prueba fuera de muestra pura.
  Sin Argentina los resultados son parecidos o mejores (v2 2ª mitad 58%, +3,6%).
- v3 (7-dic-2026) agrega, en contra: tasa real (política − IPC; IC −0,05/−0,11), régimen del dólar (DXY 3 meses × emergente − desarrollado; −0,11/−0,04)
  y EMBI (cambio de 3 meses, solo AL; −0,09/−0,01). Términos de intercambio (`TOT_EXPOSURE` × cobre/petróleo/soja/oro) sin señal → informativo.
  Resultado: señales fuertes 55%/63% de acierto y +2,5%/+5,4% (1ª/2ª mitad), contra 53%/56% y +1,9%/+2,5% de v2.
  En vivo, el endpoint `pair` calcula estos factores con `buildObservations(..., { latest: true })` sobre los datos de los dos países: mismo código que la prueba.
- COT de la CFTC (`cot.js`, factor `cot` en la prueba, 9-dic-2026): z de 3 años del neto de fondos apalancados en la moneda, A − B. Solo 15 pares (BR, MX,
  CA, EU, JP, US). IC en contra en las dos mitades (−0,06/−0,11 a 26 semanas), pero sumado a v3 empeora las señales fuertes de 2016–2021 → informativo.
  API: `publicreporting.cftc.gov/resource/gpe5-46if.json` (TFF: `lev_money_positions_long/short`, `asset_mgr_*`) y `72hh-3qpy.json` (Disaggregated:
  `m_money_positions_long_all/short_all`), filtro `cftc_contract_market_code in(...)`. Códigos en `COT_MARKETS`.
- Informativos sin prueba: crecimiento de ganancias implícito (P/E / P/E forward de MSCI, solo hay dato de hoy) y eventos políticos de 6 meses (Agenda).
- Reversión a la media: ADF simple sobre el logaritmo del cociente semanal de 5 años (valor crítico −2,86) y vida media −ln2/ln(1+b).
- Cobertura (`hedgeRatio`): beta y cociente de volatilidades con rendimientos semanales de 2 años.
- worldperatio (`cleanWorldPe`): descarta picos aislados (×2 contra la mediana de 3 meses antes y 3 después; últimos meses ×2,5 contra los 6 previos) y
  valores ≤ 0; si el P/E diario es anómalo usa el último mensual y recalcula el z de su tabla. El 7-dic-2026 publicó Brasil 0,26 y Perú 2,58.
  Control cruzado (`crossCheckPe` en relval.js): P/E actual de worldperatio vs iShares (`isharesPe` en val.js); con más de 30% de diferencia la
  valuación del par no entra en la conclusión (EPU: worldperatio ~8 desde sep-2026 vs iShares 13,6).
  No hay otra fuente gratuita con historia de P/E por país/sector: la propia se arma guardando fotos diarias (pendiente 6).

### Notas de Comparar – Sectores de EE.UU.
- 11 SPDR Select Sector (sin SPY). Precios de Yahoo con dividendos; P/E de worldperatio (filtrado; en la prueba hacia atrás solo meses posteriores al
  lanzamiento de cada ETF, `ETF_LAUNCH`); fundamentos de State Street (P/E forward, crecimiento esperado de ganancias, P/B, flujos) desde el endpoint `val`.
- Macro (todo Yahoo, sin claves): ^TNX (10 años), ^TNX − ^IRX (pendiente 10Y − 3M), HYG/IEF (crédito), DX-Y.NYB (dólar), CL=F (petróleo). Factor macro:
  OLS de 156 semanas de los rendimientos del cociente contra los cambios semanales de esas 5 variables × su cambio de 13 semanas (±5% → ±1).
- Prueba hacia atrás (7-dic-2026, 26 semanas): reversión del precio IC +0,14 (+0,20 con ADF), momentum de 12 meses +0,03 en las dos mitades;
  P/E relativo (−0,15 / +0,14), momentum de 13 semanas y macro cambian de signo → informativos. Modelo s1: reversión 70 + momentum 12 meses 30:
  57% de acierto y +3,1% por señal fuerte (2021–2026; la reversión necesita 5 años de historia). A 13 semanas: 62%, +3,5%.

### Notas de Valuación (iShares)
- P/E y P/B: `blackrock.com/varnish-api/.../api/v2/get-product-data?appType=PRODUCT_PAGE&appSubType=ISHARES&targetSite=us-ishares&locale=en_US&userType=individual&portfolioId=<id>&component=fundamentalsAndRisk`.
- NAV y cuotas diarias: `.../api/v1/get-fund-document?...&portfolioId=<id>&component=fundDownload` (SpreadsheetML, hojas Holdings,
  Historical, Performance, Distributions; ~3 MB, se lee solo el principio de Historical). IDs en `FUNDS` (val.js), del buscador
  `ishares.com/us/product-screener/product-screener-v3.1.jsn`.
- Algunos ETF pasan semanas sin creaciones ni rescates (p.ej. EEM): flujo 0 es dato real, no error.
- P/E forward: factsheet mensual de MSCI (`msci.com/documents/10199/255599/msci-<pais>-index-net.pdf`; México:
  `msci-mexico-index-usd-net.pdf`; EM: `msci-emerging-markets-index-usd-net.pdf`) con Div Yld, P/E, P/E Fwd y P/BV a fin de mes del
  país y de dos comparables. Se lee con `unpdf`; si cambia el formato, `parseMsciText` falla con un error claro.
- Historia del P/E: worldperatio.com (`/area/<pais>`): P/E diario sobre un ETF (EWZ, VTI, VGK, EWW…), serie mensual desde 1995 en
  `detailPE_data` (Highcharts) y tabla "Last NY" con μ, σ, desvío y lectura (Fair/Overvalued/Expensive/Undervalued/Cheap).
  No tiene Eurozona (se usa Europa) ni ACWI. Su P/E difiere del de MSCI (ETF vs índice, fecha): se muestran ambos.
- Términos de iShares: datos para uso personal y no comercial.

### Notas de tenencias de ETF (EDGAR)
- Tenencias: `ssga.com/library-content/products/fund-data/etfs/us/holdings-daily-us-en-<ticker>.xlsx` (encabezado Name, Ticker, Weight…; sin caja ni "-").
- SEC (`data.sec.gov`, sin clave): `api/xbrl/companyfacts/CIK##########.json` y `submissions/CIK##########.json` (SIC, nombre). User-Agent `MacroMonitor/1.0`:
  con URL entre paréntesis y sin mail responde 403; `www.sec.gov/files/company_tickers.json` también 403 sin mail → el mapa de CIK se arma con los
  frames `dei/EntityCommonStockSharesOutstanding` y `us-gaap/Assets` (nombres) y se confirma con los tickers de submissions. Hermes eligió no mandar mail.
- 12 meses (`ttmOf`): anual si el último período es de cierre de ejercicio; si no, acumulado del año + anual previo − acumulado del año anterior; si no, 4 trimestres.
  Varias cuentas alternativas: gana la de fecha más reciente (ingresos: a igual fecha, la mayor); si ninguna sola alcanza se combinan (Exxon igual no tiene el anual 2025).
  EBITDA = operativo + amortizaciones (o antes de impuestos + intereses + amortizaciones). Financieras (SIC 6000–6799 salvo REIT 6798): sin EV/EBITDA.
- Acciones: portada del último informe (suma de clases); si trae una sola clase o ninguna, promedio diluido del trimestre. Capitalización: Yahoo (`price.marketCap`) si responde.
- Forward: Yahoo `quoteSummary?modules=earningsTrend,price` con cookie de `fc.yahoo.com` + `getcrumb`. A veces responde "Too Many Requests" (18-dic);
  el 30-dic respondió 109 de 110. Sin respuesta: último dato guardado hasta 10 días (`stale`). No hay EBITDA forward gratuito.

### Notas de Valuación – Sectores de EE.UU.
- State Street (sin clave): `ssga.com/library-content/products/fund-data/etfs/us/spdr-product-data-us-en.xlsx` (una fila por SPDR;
  columnas por nombre de encabezado) y `.../navhist-us-en-<ticker>.xlsx` (Date, NAV, Shares Outstanding, Total Net Assets; más nuevo primero).
  Página de cada fondo: `ssga.com/us/en/intermediary/etfs/state-street-<sector>-select-sector-spdr-etf-<ticker>`.
- Descartadas: Siblis (mensual; su API gratis solo trae 9 fotos trimestrales), S&P DJI `sp-500-eps-est.xlsx` (403 "Security Controls
  Triggered" a consultas automáticas) y FactSet Earnings Insight (P/E forward por sector solo como imagen).
- Calidad de worldperatio (`wpeQuality` en val.js, `ETF_LAUNCH`): >10% de meses repetidos o ventana anterior al lanzamiento del ETF →
  "Baja calidad". Al 20-nov-2026 todas las series pasan a 5 años; a 10/20 años fallan muchas (sobre todo sectores).
- P/E forward promedio de 20 años por sector: `SECTOR_PE_FWD_20Y` en Panels.jsx, cargado a mano de una tabla de Morgan Stanley Research (4-dic-2026)
  que pasó Hermes. Sin fuente automática gratuita (etfdb.com bloquea con Cloudflare). Actualizar a mano cuando Hermes pase una tabla nueva.
- worldperatio: `/sector/sp-500-<sector>` (base XLK, XLF…) e `/index/sp-500` (SPY), mismo formato que países.

## Acceso (usuarios)
- Alta de usuario: agregar `AUTH_PASS_<USUARIO>` (mayúsculas, letras/números/_) en Vercel y redeploy. Baja: borrar la variable (sus sesiones dejan de valer).
- El valor puede ser la contraseña o un hash `pbkdf2$…` (`node scripts/hash-password.mjs <contraseña>`). Nunca en el repo ni en el chat.
- Local (`vite` + `dev-api`) no pasa por el middleware: el acceso solo rige en Vercel.
- Verificaciones automáticas: el middleware acepta `Authorization: Basic` con el mismo usuario y contraseña (sin cookie). En Claude Code la
  credencial está guardada en el entorno (secreto de red para panel-macro.vercel.app, la inyecta el proxy): no hace falta ni se debe escribir la contraseña.

## Pendientes priorizados

1. Deploy en Vercel (cargar `FRED_API_KEY` y `BANXICO_TOKEN` en Settings → Environment Variables).
2. Calendarios: fechas 2027 de Banxico, JDBR y BCCh (el de BCCh está publicado pero la página bloquea consultas automáticas). Fuentes:
   https://www.banxico.org.mx/publicaciones-y-prensa/calendario-de-publicaciones.html ·
   https://www.banrep.gov.co/es/calendario-junta-directiva (la JDBR decide al final de ene, mar, abr, jun, jul, sep, oct y dic).
3. México: Bono M de mercado secundario diario (hoy: subasta primaria).
4. Colombia: TES de mercado intradiario (hoy: curva cero cupón diaria del BanRep, con ~1 semana de atraso).
   Argentina: Merval sin historia en Yahoo/Stooq (solo ARGT en Mundo).
5. Valuación: flujos de ARGT/COLO (Global X responde 429); historia del P/E forward (solo LSEG/Datastream).
6. Fotos diarias: ✔ calendario (dato y consenso) y P/E por ETF en la rama `data` (acción programada de GitHub, 12:40 y 23:40 UTC).
   Falta sumar: strip de futuros completo, forwards por plazo, encuestas. Cuando haya ~1 año de P/E propio, usarlo en lugar de worldperatio.
7. Si se conecta LSEG: adaptador `lseg` para DI futuro, OIS (USD/EURCAD), swaps TIIE/IBR y TES/Mbono.

## Convenciones

- Español en UI, comentarios y commits. Fechas ISO internas (`yyyy-mm-dd`); en UI `fmtDate`.
- Series siempre `[{d, v}]` ordenadas asc (`clean()`).
- Gráficos: **nunca dos ejes Y**. Máximo 3 series por gráfico (paleta validada para daltonismo: `--series-1..3`).
- Colores de variación: en paneles de país, chips azul (baja) / rojo (sube) con flecha; en Mundo (precios), convención de
  mercado verde (sube) / rojo (baja), siempre con signo. Nunca color solo.
- Monedas: rótulos en formato de ticker de mercado, sin barra: USDMXN = pesos mexicanos por 1 dólar, EURUSD = dólares por
  1 euro. **No usar "USD/MXN"**: para Hermes la barra significa "moneda de adelante por 1 unidad de la de atrás".
- Cada número muestra su fuente (`source` + `url`). Los cálculos propios se rotulan "Cálculo propio".
- No inventar datos: si no hay fuente, KPI `n/d` con `source: 'Pendiente'` y nota de por qué.
- Las claves solo en variables de entorno.

## Registro

Ver `CHANGELOG.md`. Agregar una entrada por cada sesión de trabajo (qué cambió, qué se verificó y qué falta).
