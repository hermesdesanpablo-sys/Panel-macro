# Changelog

## 0.36.0 — 2026-12-30 (Valuación: 10 principales tenencias de cada ETF)
- Valuación → Sectores de EE.UU.: tabla nueva con las 10 principales tenencias de SPY y de los 11 SPDR (State Street, planilla diaria) y sus ratios:
  P/E y P/S forward (consenso de Yahoo de los próximos 12 meses: año fiscal en curso y próximo ponderados por lo que falta del año), P/E, P/S y EV/EBITDA
  de los últimos 12 meses (SEC EDGAR, companyfacts XBRL). Color si se aparta ±15% de la mediana de las 10; orden por columna; P/E FY1 del ETF de referencia.
- `api/_lib/edgar.js` (tenencias, 12 meses = anual o acumulado del año + anual − acumulado previo o 4 trimestres, acciones por clase, EBITDA, deuda/caja,
  ratios, consenso de Yahoo con cookie + crumb), `scripts/holdings.mjs` + `.github/workflows/holdings.yml` (lun–vie 21:37 UTC → rama data
  `holdings/latest.json` y `holdings/AAAA.json`), endpoint `?c=hold`. Mapa ticker → CIK en `api/_lib/sec-cik.json` (`scripts/discover-cik.mjs`,
  499/501 confirmados contra submissions; la lista de tickers de www.sec.gov responde 403 sin mail de contacto).
- La SEC rechaza un User-Agent con URL o paréntesis sin mail (403): se usa `MacroMonitor/1.0` (Hermes eligió no mandar mail).
- Verificado con datos reales (30-dic): 110 empresas, 109 con forward. Casos: Alphabet y Berkshire (acciones por clase; capitalización de Yahoo), Lilly
  (sin resultado operativo → antes de impuestos + intereses), AMD (depreciación + amortización de intangibles), American Tower (ingresos de la cuenta mayor).
  Sin dato de 12 meses: Exxon (sin anual 2025 ni 1T-2026 en XBRL), Intel y Gilead (pérdidas o sin cuenta). Bancos y aseguradoras sin EV/EBITDA.

## 0.35.2 — 2026-12-18 (Informes: respaldo en vivo)
- La acción programada de las 8:40 no corrió a tiempo el 18-dic (GitHub demora los horarios programados, a veces horas: la de fotos llegó a 5 h).
  Respaldo: el endpoint `?c=rep` arma el informe en el momento si en un día hábil, pasadas las 8:40 de Buenos Aires, todavía no está guardado el
  del día (o el semanal del viernes), con el aviso "Versión provisoria". `gatherInputs` (report.js) lo comparten el endpoint y `scripts/report.mjs`.
- Verificado: `npm test` OK, build OK; respaldo probado con datos reales simulando el índice sin el informe del día.

## 0.35.1 — 2026-12-17 (Informe semanal: base en el viernes anterior)
- Todas las variaciones del semanal (índices, MSCI, tasas, monedas, commodities, sectores, EMBI y condiciones de mercado) van contra el **cierre del
  viernes anterior** (`prevFriday` en util.js), aunque el último dato sea del jueves. Nuevo campo `wtd` en Mundo (reemplaza a `w1`, 7 días corridos) y en Mercado.
  Sucesos, sorpresas y cambio del índice de sorpresas también arrancan el viernes anterior; el índice de condiciones se compara con la foto del diario del lunes.
- EMBI y condiciones de mercado con colores invertidos: suba del spread (o del VIX/MOVE/NFCI) en rojo, baja en verde (`inv` en la fila).
- Verificado: `npm test` OK, build OK, semanal armado con datos reales (base viernes 11-12).

## 0.35.0 — 2026-12-17 (Informes diario y semanal, con plantillas)
- **Noticias → Informes** (después de Política): informe **diario** (lunes a viernes, ~9 de Buenos Aires) e informe **semanal** (viernes, aparte), armados
  con reglas fijas sobre los datos del panel (sin IA). Archivo de informes anteriores por fecha y botón "Copiar texto" (formato para chat o correo).
  - Diario: cómo abre la rueda (futuros ES/NQ/YM/RTY y T-Note de Yahoo contra el ajuste previo, tasas del Tesoro, Europa en curso, cierre de Asia, monedas,
    commodities, VIX y bitcoin), titulares de alto impacto de 24 h (los que salieron en más medios primero; sin repetir la misma decisión de tasa ni
    cotizaciones de rutina), agenda del día (alto impacto, bancos centrales, licitaciones de bonos del Tesoro y política), dato contra consenso de la rueda
    anterior y "Para tener en cuenta" solo si algo se sale de lo normal (futuros ±1%, índices ±3%, monedas ±1,5%, commodities ±4%, tasas ±12 pb, VIX ≥ 25,
    spreads en percentiles extremos, SOFR sobre IORB, uso del repo de la Fed, EMBI ±25 pb).
  - Semanal: variación de 7 días de índices, MSCI, tasas, monedas, commodities, sectores (de mejor a peor) y EMBI; mejores y peores; principales sucesos de la
    semana (titulares guardados en cada diario); datos contra consenso con sorpresa en desvíos e índice de sorpresas por moneda; condiciones de mercado contra el
    diario de hace una semana; agenda de la semana próxima.
- Generación: `scripts/report.mjs` + acción `.github/workflows/report.yml` (11:40 UTC = 8:40 de Buenos Aires, lunes a viernes; también a mano con
  "Run workflow"). Guarda en la rama `data` (`informes/diario|semanal/AAAA-MM-DD.json`, `informes/index.json`); el panel lee con `?c=rep`.
  `FRED_API_KEY` como secreto de GitHub Actions es opcional: sin él faltan spreads de crédito y condiciones financieras.
- Mundo: cada cotización trae la variación de 7 días (`w1`). Las acciones que escriben en la rama `data` comparten grupo de concurrencia.
- Test: la agenda de Chile puede quedar vacía (calendario 2027 del BCCh sin cargar), como México y Perú.
- Verificado: `npm test` OK (formato, día hábil, hora de Buenos Aires, titulares repetidos, comparación semanal); `npm run build` OK; los dos informes
  generados con datos reales el 17-dic-2026 sin fuentes caídas.

## 0.34.1 — 2026-12-15 (Mercado: financiamiento de corto plazo en dólares)
- **Mercado → Financiamiento de corto plazo**: SOFR, SOFR percentil 99 y Fed funds efectiva contra la tasa sobre reservas de la Fed (IOER/IORB, en pb);
  papel comercial financiero 3 meses − letra 3 meses; uso del repo de la Fed (ventanilla permanente) con días de uso en los últimos 90; saldo del repo
  inverso (ON RRP), reservas bancarias y cuenta del Tesoro en USD miles de millones. Gráficos: SOFR − IORB (máximo semanal, 3 años; referencia: +315 pb el
  17-sep-2019), reservas / ON RRP / cuenta del Tesoro desde 2018 y uso del repo de la Fed.
- Al 15-dic-2026: SOFR −1 pb contra IORB (sin tensión), ON RRP casi vacío (USD 0,3 mil M: no queda colchón de liquidez sobrante), reservas USD 2,99 billones.
- Verificado: `npm test` OK (spreadOf, weeklyMax, filas y unidades); `npm run build` OK; todas las series con datos reales.

## 0.34.0 — 2026-12-15 (Solapa Mercado: condiciones de mercado)
- **Nueva solapa "Mercado"** (después de Noticias; endpoint `?c=mkt`, caché 15 min), todo con FRED y Yahoo:
  - **Crédito corporativo**: OAS ICE BofA de high yield, CCC, grado de inversión, BBB, corporativos emergentes y emergentes HY (pb) + Moody's Baa − Tesoro 10 años
    desde 2000. FRED solo publica 3 años de ICE: el percentil de esos spreads es de 3 años; la historia larga la da el Baa.
  - **Volatilidad implícita**: VIX 9 días/30 días/3 y 6 meses, VVIX, SKEW, MOVE, OVX y GVZ; curva del VIX hoy y hace un mes; VIX 3M / VIX (invertida = estrés de corto plazo).
  - **Condiciones financieras**: NFCI y ANFCI (Fed de Chicago), estrés de la Fed de St. Louis, prima por plazo a 10 años (Kim-Wright), tasa real e implícita a 10 años.
  - **Amplitud**: S&P equiponderado / ponderado (RSP/SPY), Russell 2000 / S&P (IWM/SPY), Nasdaq 100 / S&P (QQQ/SPY).
  - Cada serie: último, variación a 1 día, 1 y 3 meses y 1 año, percentil en su historia y gráfico de 12 meses. En series de estrés, rojo = más tensión.
  - **Condiciones hoy** (cálculo propio): promedio de percentiles de Baa, VIX, MOVE, NFCI y St. Louis. Al 15-dic-2026: 59/100, "normales"
    (VIX p85 y MOVE p66 contra Baa p7: el crédito está tranquilo aunque la volatilidad subió).
- Verificado: `npm test` OK (percentil, semanas, variaciones, payload); `npm run build` OK; todas las series con datos reales.

## 0.33.1 — 2026-12-15 (Mundo: sectores de EE.UU.)
- **Mundo**: cuadro "Sectores EE.UU. (SPDR)" debajo de Commodities y Riesgo y tasas, con la variación del día de los 11 ETF Select Sector
  (los de Valuación → Sectores), ordenados de mayor a menor. También aparecen en el panel "Hoy" y en el rendimiento por grupo. Yahoo Finance.
- Verificado: `npm test` OK; `npm run build` OK; los 11 con datos reales.

## 0.33.0 — 2026-12-11 (Ranking: historial de pago como castigo estimado en panel)
- **El historial de pago deja de ser un pilar (15%)** y pasa a ser un multiplicador del spread justificado: ln s = a + b₁·puntaje + b₂·h, con
  h = Σ 0,5^((año − año del default)/vida media). Pilares: fiscal 25 / composición 25 / externo 20 / institucional 15 (re-ponderados).
- Coeficientes estimados en panel (`scripts/fit-rank.mjs` → `api/_lib/rank-model.json`): 16 países del EMBI, 2008–2025, 256 observaciones,
  log del spread menos el promedio de cada año. Vida media elegida por validación dejando un país afuera: **20 años** (de 10 a 50 años el ajuste es casi
  igual); un default reciente multiplica el spread por 2,0. R² fuera de muestra: 0,24 → 0,57 (dejando un país afuera) y 0,25 → 0,54 (2008–16 → 2017–25).
- Castigo hoy: Argentina ×3,85, Ecuador ×3,46; el resto ×1. Uruguay 2003 no se castiga (Hermes: canje con default selectivo, sin impacto en la deuda);
  con Uruguay en la lista la vida media elegida era 7 años. Nueva columna "Castigo por historial" con los años de default; el gráfico
  divide el spread por el castigo para compararlo con la recta de fundamentos.
- Defaults: **lista preliminar** (registro público, acreedores comerciales, desde 1990) en `api/_lib/sovhist.js`, a reemplazar por la base BoC-BoE
  cuando llegue la planilla. Se dejó de intentar bajarla en cada consulta (el Banco de Canadá responde 403).
- Verificado: `npm test` OK (historyLoad, justifiedSpreads, castigo y pesos); `npm run build` OK; ranking con datos reales.

## 0.32.3 — 2026-12-11 (Ranking: fuentes lentas con reintento y último dato bueno)
- Composición de la deuda (QPSD, 14 consultas secuenciales al Banco Mundial), WGI, reservas, FMI y Ecuador fallaban de a ratos por timeout.
  Ahora: un reintento por consulta (timeout 20–25 s) y, si igual no responde, se usa el último dato bueno guardado (`lastGood` en store.js,
  Runtime Cache, 30 días), con aviso de cuál y de cuándo. Son datos trimestrales/anuales.
- El error del Banco de Canadá (403, bloquea descargas automáticas) ya no acorta la caché de todo el ranking a 60 s (antes casi cada visita
  volvía a bajar todo, 23 s). El historial de pago sigue n/d hasta cargar la base a mano.

## 0.32.2 — 2026-12-10 (Crédito USD: TIR de los Globales de Argentina con su cronograma; encabezados del ranking)
- **Globales de Argentina 2020** (GD29, GD30, GD35, GD38, GD41, GD46): onvista calculaba la TIR como si fueran bullet (8,7–11,8%, duration
  de más). Ahora es cálculo propio (`api/_lib/sched.js`) con el cronograma del prospecto: cupón escalonado y amortizaciones semestrales, precio limpio
  por 100 de valor residual, base 30/360, TIR semestral. Con los precios del 9-dic: GD35/38/41 ~13,7–13,9%, GD46 12,7%. El spread se mide contra
  el Tesoro a la vida promedio (no al vencimiento final) y la curva se grafica por vida promedio.
- GD29 y GD30 dan ~16,6–16,8%: probablemente precio de las bolsas alemanas atrasado contra el mercado (bonos cortos, poco negociados afuera).
- Ecuador y los amortizables de Panamá y Uruguay siguen con la TIR de onvista (avisado en la tabla).
- Ranking de emisores: encabezados de las columnas de puntaje alineados con las barras.
- Verificado: `npm test` OK (GD29 a la par rinde el cupón; GD46 amortiza el 100%); `npm run build` OK.

## 0.32.1 — 2026-12-09 (Sectores: P/E forward promedio de 20 años)
- **Valuación → Sectores**, tabla de State Street: columna "Prom. 20 años" con el P/E forward de 12 meses promedio de 20 años de cada sector del
  S&P 500 (Morgan Stanley & Co. Research, al 4-dic-2026; cargado a mano en `SECTOR_PE_FWD_20Y`, Panels.jsx) y, entre paréntesis, la diferencia del
  P/E fwd actual contra ese promedio (rojo = más de 15% por encima, verde = más de 15% por debajo). XLC usa "Telecommunication Services".
- Buscado sin éxito una historia automática del P/E forward por sector: etfdb.com (Cloudflare, 403), copias de la planilla de State Street en el
  Internet Archive (esporádicas y el archivo no responde). La historia propia se arma con las fotos diarias de la rama `data`.

## 0.32.0 — 2026-12-09 (Posicionamiento especulativo de la CFTC, COT)
- **Nuevo endpoint `?c=cot`** (`api/_lib/cot.js`, caché 6 h): API pública de la CFTC (publicreporting.cftc.gov, sin clave). 14 mercados: monedas de
  BR, MX, CA, EU, JP e índice dólar; Tesoro 2 y 10 años; S&P 500 y MSCI Emergentes (fondos apalancados, informe TFF) y petróleo, oro, cobre y soja
  (managed money, informe Disaggregated). Neto en % del interés abierto, Δ 1 y 13 semanas, z y percentil de 3 años, 2 años de historia y asset managers.
- **Agenda → "Posicionamiento (CFTC)"**: tabla por grupo, ⚑ cuando |z| ≥ 1,5.
- **Prueba hacia atrás** (factor `cot` = z de la moneda de A − z de la de B; posiciones con fecha de publicación, 3 días después del martes):
  - Solo 15 pares (los de BR, MX, CA, EU, JP, US). IC a 26 semanas −0,056 (2016–2021) / −0,114 (2021–2026): funciona **en contra**
    (la moneda más cargada a la compra rindió menos) con el mismo signo en las dos mitades. A 13 semanas −0,009 / −0,083.
  - Sobre la propia moneda (no el par) no hay señal: IC 0,00 a 26 semanas, cambia de signo entre mitades.
  - Sumado a v3 (peso 10/15/20, en contra), en los 15 pares: IC sube en las dos mitades (0,195 → 0,205; 0,236 → 0,264 con peso 10) y los sesgos mejoran,
    pero las señales fuertes de 2016–2021 empeoran (54% y +3,7% → 53% y +2,8%) mientras las de 2021–2026 mejoran mucho (67% y +8,0% → 74% y +9,8%).
    No cumple la regla de mejorar en las dos mitades: queda **informativo** (peso 0) en Comparar, con el z de cada moneda.
- Verificado: endpoint contra la API real (14 mercados, posiciones al 1-dic-2026, ~5 s); `npm test` OK (mock de la CFTC); `npm run build` OK.

## 0.31.2 — 2026-12-09 (Comparar: P/E de worldperatio controlado contra iShares; momentum con contexto de largo plazo)
- **Control cruzado del P/E**: si el P/E actual de worldperatio difiere más de 30% del de iShares del mismo país, la valuación relativa del par
  no entra en la conclusión (se muestra como "datos no confiables", con el P/E relativo de iShares de hoy). Caso: EPU (Perú) en worldperatio
  cae a ~8 desde sep-2026 contra 13,6 de iShares y 13,2 de MSCI; India/Perú daba "+100 a Perú" por un z de 2,6 que no era real
  (con iShares el P/E relativo es 1,76, en su media histórica). Mismo control en la matriz de pares.
- **Momentum**: el detalle aclara quién le ganó a quién en 13 semanas y, si el largo plazo (z del cociente a 5 años) va al revés, lo dice.
- **Escala de los puntajes**: nota que explica que ±100 es el tope de la escala de cada señal, no la distancia a la media.

## 0.31.1 — 2026-12-09 (Inflación y expectativas al día y comparables)
- **Perú**: IPC de noviembre del INEI (Lima 6,27%; antes mostraba 5,25% de octubre, por el atraso del BIS). La "inflación esperada" ya no usa la
  proyección del FMI para dic-2027 (2,2%, de octubre): no es una encuesta a 12 meses y no tenía sentido contra una inflación de 6,3%. Queda n/d hasta
  tener la encuesta del BCRP; el FMI se muestra aparte.
- **Japón**: IPC oficial de la Oficina de Estadística (oct-26: 2,3%; antes sep-26 del BIS). **India**: IPC de la OCDE con el dato del MOSPI (oct-26: 6,09%; antes sep-26).
- **EE.UU.**: inflación esperada a 1 año de la Fed de Cleveland en lugar del breakeven a 5 años (que queda como dato aparte). Nota en el IPC: oct-26 no tiene
  variación a 12 meses porque el BLS no relevó oct-25.
- **Eurozona**: inflación esperada del SPF para el año próximo (2027: 2,63%) en lugar de la de largo plazo (2,02%, que queda aparte).
- **Comparar**: cada valor muestra su fecha (mes en inflación y expectativas) y la nota de la fuente al pasar el mouse.
- Verificado: con datos reales (EE.UU., Eurozona, Perú, Japón, India); `npm test` OK (lectores nuevos con pruebas propias); `npm run build` OK.

## 0.31.0 — 2026-12-07 (Solapas más livianas)
- **Mundo**: las 9 tablas de rendimiento pasan a una sola tarjeta con selector de grupo (alto de la página 7.678 → 4.147 px).
- **Países**: se sacan los chips de variación de las tarjetas KPI (repetían la tabla de Dinámica).
- **Comparar**: fuera los gráficos de tasa a 10 años y MSCI base 100 (los cubren el cociente y la tabla de factores); la prueba hacia atrás queda
  plegada con una línea de resumen.
- **Crédito USD**: "Indicadores de cada pilar" plegable; el ranking de bonos pasa a llamarse "Rendimiento y spread de los bonos en USD, por emisor".
- Verificado: `npm test` OK; `npm run build` OK; capturas en modo ejemplo sin errores.

## 0.30.0 — 2026-12-07 (Fotos diarias e índice de sorpresas económicas)
- **Fotos diarias** (`scripts/snapshot.mjs` + `.github/workflows/snapshot.yml`, 12:40 y 23:40 UTC): guardan en la rama `data` del repo los eventos del
  calendario con dato real y consenso, y el P/E de cada ETF (iShares, State Street, MSCI, worldperatio). Así se arma historia propia, incluida la del P/E,
  sin depender de worldperatio. Sin claves ni base de datos; Vercel no despliega esa rama.
- **Agenda → Sorpresas**: índice de sorpresas económicas por moneda (actividad e inflación por separado), con evolución y las sorpresas más grandes.
  La historia empieza el 30-nov-2026 y se completa con el tiempo.
- Verificado: fotos con datos reales (55 eventos, 25 ETF); `npm test` OK (escala, signos, exclusiones, separación); `npm run build` OK.

## 0.29.0 — 2026-12-07 (Comparar países: modelo v3 con tasa real, dólar y EMBI)
- **Factores nuevos probados en la prueba hacia atrás**: tasa real, régimen del dólar, riesgo soberano (EMBI) y términos de intercambio.
  Los tres primeros funcionan en contra (los movimientos de 3 meses tienden a revertirse) en las dos mitades; términos de intercambio sin señal.
- **Modelo v3** = v2 + tasa real 15 + dólar 15 + EMBI 15 (en contra): señales fuertes 55%/63% de acierto y +2,5%/+5,4% por señal a 26 semanas.
  La tarjeta de la prueba compara v3, v2 y v1.
- **Informativos**: crecimiento de ganancias implícito (MSCI) y eventos políticos de los próximos 6 meses (Agenda) en la conclusión.
- Verificado: prueba con datos reales; `npm test` OK; `npm run build` OK.

## 0.28.0 — 2026-12-07 (Comparar: long/short de sectores de EE.UU.)
- **Comparar → Sectores de EE.UU.**: cualquier par de los 11 SPDR (XLK, XLF, XLE…): cociente con velas y z de 3/5/10 años, prueba de reversión,
  conclusión, sensibilidad macro (tasa 10 años, pendiente, crédito, dólar, petróleo) con el aporte de cada una, fundamentos de State Street (P/E forward,
  crecimiento esperado de ganancias, P/B, flujos), cobertura del par, prueba hacia atrás y matriz de los 110 pares.
- **Modelo de sectores calibrado** (s1): reversión del precio relativo 70 + momentum de 12 meses 30; P/E, momentum de 13 semanas y macro informativos
  (cambian de signo entre períodos). Prueba: 57% de acierto y +3,1% por señal fuerte a 26 semanas (2021–2026).
- P/E de sectores: no hay fuente gratuita con historia más confiable que worldperatio; se filtra (ver 0.27.0) y se muestran los ratios actuales de State Street.
- Verificado: con datos reales (XLK/XLU, prueba de 55 pares); `npm test` OK; `npm run build` OK; capturas.

## 0.27.0 — 2026-12-07 (Comparar: prueba hacia atrás, modelo v2, cobertura y reversión a la media)
- **Prueba hacia atrás** (`api/_lib/backtest.js`, endpoint `bt`, caché 24 h): 55 pares, semanal desde 2016, rendimiento del cociente a 13 y 26 semanas,
  con la información disponible en cada fecha. Tarjeta nueva en Comparar con el resultado por factor y por modelo.
- **El modelo anterior no anticipaba**: sus señales "long/short" acertaban 43–44% con −3% promedio a 26 semanas. Momentum, moneda y tasas iban al revés.
- **Modelo v2** (`src/model.js`): P/E relativo 30; reversión del precio 30 solo si el cociente pasa la prueba de reversión a la media (ADF);
  momentum 20 y tasas 20 en contra; moneda e inflación quedan como informativos. En la prueba: 53–56% de acierto y +1,9/+2,5% por señal fuerte.
- **Cómo armar el par**: monto a vender del otro país por cada USD 100 (neutral a la beta y a la volatilidad) y correlación.
- **worldperatio con datos anómalos**: el 7-dic publicó Brasil 0,26 y Perú 2,58. Filtro de picos aislados (conserva cambios de nivel reales), P/E diario
  y z corregidos, y aviso en Comparar y Valuación.
- Verificado: prueba hacia atrás con datos reales (55 pares, 28.050 observaciones); `npm test` OK; `npm run build` OK; capturas.

## 0.26.1 — 2026-12-04 (India: encuesta de hogares del RBI)
- **Expectativas de inflación de los hogares (IESH)**, bimestral (~6.000 hogares en 19 ciudades): KPI de inflación esperada a 1 año
  (10,0% en la encuesta de septiembre), a 3 meses (9,9%) y percibida hoy (8,4%), con historia de 7 rondas, y un gráfico de las tres.
  Suelen quedar varios puntos por encima del IPC (se aclara en la nota).
- La ronda de noviembre (publicada el 4-dic) tiene la página vacía: se avisa y se toma sola cuando el RBI cargue las tablas.
- Verificado: contra la página real del RBI; `npm test` OK; `npm run build` OK.

## 0.26.0 — 2026-12-04 (India: encuesta SPF del RBI)
- **Expectativas de India con la encuesta de pronosticadores profesionales (SPF) del RBI**, leída de las páginas HTML de cada ronda
  (no hay API; los PDF tienen desafío anti-bot). Mediana de ~45 economistas:
  - KPI: IPC esperado a 12 meses (4,7%), IPC núcleo (4,3%) y repo esperada a 12 meses (5,75% vs 5,50% actual), con historia por ronda.
  - Tabla anual (AF 2026-27 y 2027-28): PIB, IPC, núcleo, G-sec 10Y y letra 91 días a fin de período, déficit fiscal, cuenta corriente.
  - Trayectoria trimestral (IPC, núcleo y repo) y gráfico de la repo esperada por trimestre.
  - `exp_cpi` y `exp_rate` ahora son de la encuesta (antes FMI y proxy 3M − repo): India se compara igual que el resto en Mundo y Comparar.
- Ronda nueva: si la lista la muestra solo en PDF, se busca su página en el comunicado "Forward Looking Surveys" del RBI. La 103 (4-dic-2026)
  tiene la página creada pero todavía vacía: se muestra la 102 (7-oct) con un aviso, y la 103 entra sola cuando el RBI cargue las tablas.
- **Repo al día:** el BIS publica la repo con ~1 mes de atraso; ahora se suma la última resolución del MPC (comunicados del RBI). Hoy:
  suba de 50 pb a 6,00% (el panel mostraba 5,50%).
- Verificado: contra las páginas reales del RBI; `npm test` OK; `npm run build` OK; captura del panel.

## 0.25.3 — 2026-12-01 (Aviso de versión nueva)
- La página se carga una vez y "Recargar" solo trae datos: después de un deploy el navegador seguía con el código viejo (p.ej. el panel
  "Hoy" en unidades). Ahora cada 5 minutos, al volver a la pestaña y al tocar "Recargar" se compara el bundle que corre con el del
  index.html publicado; si cambió, aparece "Hay una versión nueva del panel" con el botón "Recargar página", y "Recargar" recarga la página entera.
- Verificado: con el mismo bundle no aparece; simulando un deploy (otro bundle en el index publicado) aparece. `npm test` y `npm run build` OK.

## 0.25.2 — 2026-11-30 (Mundo: panel "Hoy" en porcentaje)
- El panel lateral "Hoy" muestra solo la variación % del día (se quitó la columna de variación en unidades). En tasas (US3M, 5Y, 10Y, 30Y)
  la variación va en puntos básicos.

## 0.25.1 — 2026-11-30 (Arreglo: Mundo no cargaba; Sostenibilidad lenta)
- **Mundo** respondía 500 "Invalid time value": durante la rueda A3 manda el UST$T con `date: null` y se usaba "null" como fecha. Ahora la
  fecha es la de hoy en Buenos Aires, y un dato raro de A3 ya no puede tirar la vista (queda el USDARS de Yahoo y se avisa en errores).
- **Sostenibilidad** tardaba ~30 s: la composición de la deuda de Ecuador (dos planillas del Ministerio) tarda ~20 s. Se guarda 24 h en el
  Runtime Cache; si está vieja se responde con la guardada y se actualiza en segundo plano; sin nada guardado se espera hasta 8 s. Primera
  carga ~9 s, siguientes ~2 s. También acelera el Ranking.
- `settle()`: con `SETTLE_TIMING=1` imprime cuánto tarda cada fuente.

## 0.25.0 — 2026-11-30 (Noticias de alto impacto; calendario con dato real y consenso de Myfxbook)
- **Noticias:** los titulares de alto impacto se resaltan (fondo, borde, título en negrita y etiqueta "Alto impacto" con el motivo) y hay un filtro
  "Solo alto impacto". Criterio: decisión o señal de tasa, dato con sorpresa, movimiento extremo de mercado, geopolítica, renuncias, última
  hora o la misma noticia en 3 medios o más (~5% de los titulares).
- **Calendario: dato real.** Myfxbook (RSS público del día) completa el dato donde no hay fuente oficial: PMI (China, Chicago), IPC preliminar
  de Alemania e Italia, ventas minoristas, construcción en Japón, confianza, etc. Cada día leído se guarda en el Runtime Cache de Vercel
  para que el dato no se pierda al cambiar el día.
- **Calendario: esperado.** Si Forex Factory no trae consenso, se usa el de Myfxbook.
- **Calendario: más indicadores de impacto alto y medio.** Impacto = el mayor entre Forex Factory, Myfxbook y una lista propia de indicadores
  clave (pedidos de desempleo, ADP, JOLTS, PPI, precios del ISM, Chicago PMI, PMI oficial de China, IPC flash de la Eurozona, Tankan…).
  Se suman los eventos de impacto medio/alto de América Latina e India (desempleo, PIB, producción industrial, Focus…).
- Verificado: calendario contra las fuentes reales (China PMI 49,4, IPC Alemania −0,5% m/m, Chicago PMI 57,4, PIB de India 7,9%);
  `npm test` OK (emparejado Myfxbook ↔ Forex Factory, guardado por día, impacto, noticias de alto impacto); `npm run build` OK; capturas.

## 0.24.0 — 2026-11-27 (Colombia: todo desde Suameca + Encuesta de expectativas del BanRep)
- **Tasa de política, IBR e inflación de vuelta:** el SDMX del BanRep (totoro) responde "Sitio en Mantenimiento" y el panel había quedado
  sin esos datos. Ahora todo sale de Suameca: tasa de política (serie 59, 12,25%), IPC a/a (15270, 6,30% oct-26), meta (853), IBR overnight
  nominal (241) y 3M convertida a efectiva anual (243), TRM de respaldo (1).
- **Expectativas (EME del BanRep)**, desde la serie histórica de Suameca: inflación esperada a 12 meses y a dic. del año próximo, tasa de
  política esperada en 12 meses, TRM esperada, tabla de medianas por horizonte y trayectoria de la tasa mes a mes (t … t+24).
  Encuesta del 18-nov-26: inflación 12m 5,38%, tasa en 12 meses 11,25%, TRM 12m 3.415,5.
- **Curvas de TES:** gráficos de la curva cero cupón en pesos y en UVR (1, 5 y 10 años), TES UVR 10Y e inflación implícita 10Y (5,70%).
- **Calendario económico:** IPC de Colombia con consenso (mediana EME de la inflación mensual) y dato a/a oficial (15270).
- `xlsx.js`: `readSheetsByName` (hojas por nombre, descomprime solo las pedidas).
- Verificado: adaptador contra las fuentes reales sin errores; `npm test` OK (Suameca, EME, horizontes, implícita, sin fechas futuras);
  `npm run build` OK; captura del panel con datos reales.

## 0.23.0 — 2026-11-26 (Comparar: valuación relativa por P/E, ventanas y matriz de pares)
- **P/E relativo** (`api/_lib/relval.js`): cociente P/E_A / P/E_B de worldperatio con z de 3 y 10 años y control de calidad en las dos series
  (≤10% de meses repetidos y ventana posterior al lanzamiento de los ETF). Mide valuación; el cociente de precios mide desempeño.
  Brasil/México al 26-nov: precio z −1,79 (5 años) pero P/E relativo z +0,56 (10 años): la caída es por ganancias, no un abaratamiento.
- **Precio relativo** con 10 años de historia: z de 3, 5 y 10 años; los botones 3A/5A/10A cambian el período y la ventana de la media y los desvíos.
  Tendencia de 10 años (regresión del logaritmo): con R² ≥ 0,6 y ≥ 4% anual se avisa que la reversión a la media es dudosa.
- **Conclusión:** nuevas ponderaciones. Valuación relativa por P/E 25, reversión del precio relativo 10 (5 con tendencia), momentum 15, moneda 20,
  inflación 15, tasas 15. Avisa cuando el precio está bajo pero el P/E no (caída por ganancias).
- **Matriz de los 110 pares** (endpoint `pairs`, caché 1 h): z del P/E relativo o del precio relativo, con colores y clic para comparar el par.
- Verificado: `npm test` OK (z por ventana, calidad, P/E relativo, tendencia, caída por ganancias, matriz); `npm run build` OK; capturas con datos reales.

## 0.22.0 — 2026-11-26 (Cotizaciones verificadas, USDARS de A3, Comparar con cociente y conclusión)
- **Mundo:** la variación del día de TODAS las cotizaciones usa el cierre anterior de Yahoo (`yahooPrevClose`). Además de las monedas, estaban
  mal los futuros (Brent −3,04% vs +1,20%; oro, plata, cobre, soja) y los índices de Asia (Hang Seng, Shanghai, Nifty). Verificado contra
  Yahoo: 59 de 59 coinciden.
- **USDARS:** dólar UST$T de A3 Mercados (stream público de su portada, primer snapshot; `api/_lib/a3.js`). Sin operaciones en el día
  (antes de la apertura) se muestra el A3500 del BCRA del mismo snapshot, rotulado. Historia, año y 12 meses: serie A3500 del BCRA.
- **Índices ajustados por dividendos:** `yahooSeries` usa `adjclose` por defecto (ETF = retorno total). EWZ a 12 meses: −5,8% con dividendos
  vs −9,9% de precio. En índices de precio, monedas y futuros no cambia nada.
- **Comparar:**
  - Cociente entre los ETF MSCI de los dos países (USD, con dividendos) en velas semanales, con media y ±1σ/±2σ de 5 años.
    Endpoint `pair` (`api/_lib/sources/pair.js`).
  - Conclusión con cinco señales (`src/signals.js`), cada una de −1 a +1: valuación relativa (z del cociente) 25%, momentum del cociente
    (13 semanas) 20%, moneda contra el USD (3 meses) 20%, tendencia de la inflación 15% y tendencia de tasas (bono ~2 años) 20%.
    "Long/short" solo con puntaje ≥ ±45 y casi todas las señales en el mismo sentido; si no, "sesgo a favor" o "sin ventaja clara".
    Avisa cuando valuación y momentum se contradicen.
- Verificado: `npm test` OK (cociente, velas, z, señales, A3, variaciones); `npm run build` OK; captura de Brasil vs México con datos reales.

## 0.21.1 — 2026-11-25 (Mundo: variación de monedas; calendario: Japón)
- **Mundo, monedas.** La variación del día estaba mal: se calculaba contra la barra diaria anterior de Yahoo, que en monedas no es el cierre
  anterior que usa Yahoo. USDMXN mostraba +2,17% cuando Yahoo daba +0,95%; USDCLP +2,15% contra +0,52%. Ahora se usa `meta.previousClose`
  de `range=1d` (`yahooPrevClose`), igual que Yahoo. Test agregado.
- **Calendario, Japón** (API del BoJ, sin clave): PPI y SPPI a/a (las variaciones que publica la BoJ) y Tankan manufacturero y no
  manufacturero de grandes empresas. El dato se toma si la serie se actualizó (`LAST_UPDATE`, hora de Tokio) el día del evento o después.
  Verificado: SPPI oct 4,2% (esp. 3,6%), PPI oct 7,1%, Tankan 3T 24 y 35.
- Pendiente: IPC nacional y de Tokio, desempleo, ventas minoristas, producción industrial y PIB de Japón están en e-Stat, que pide un appId gratuito.

## 0.21.0 — 2026-11-25 (Noticias: más regiones, mercado global, Bluesky y duplicados)
- Fuentes nuevas:
  - Mercado global: Financial Times, Investing.com y Seeking Alpha; Reuters, AP y Unusual Whales vía sus cuentas públicas de Bluesky (API abierta).
  - Bancos centrales: BoJ y BoE.
  - Brasil: Valor e InfoMoney; Chile: Diario Financiero; Europa: Euronews; Japón: Japan Times.
  - Google Noticias por país (AR, BR en portugués, MX, CL, CO, Europa, Japón, China), cada búsqueda con su país, para no sesgar hacia Argentina.
- Las fuentes generalistas (Google Noticias, Bluesky, Euronews, Japan Times) solo aportan titulares con tema de mercado. Se descartan "medios"
  que no son noticias (Facebook, Britannica, YouTube…). DAX/STOXX/FTSE solo cuentan en mayúsculas ("Dax Shepard" no es el DAX).
- La misma noticia en varios medios (parecido de palabras ≥ 50% en 12 h) se muestra una vez, con "+N fuentes" y la lista al pasar el mouse.
- Filtro nuevo: Reino Unido. Las descripciones con HTML dentro de atributos (InfoMoney) se limpian bien.
- Descartadas: X (API paga; el scraping va contra sus términos), Yahoo Finance (solo queda el feed por ticker, con notas de baja calidad),
  CNBC (403). FT y Valor responden 403 de forma intermitente: quedan como opcionales.
- Con datos reales: 500 titulares; Brasil 50, Japón 42, China 43, Europa 37, Reino Unido 40, Chile 30, México 22. `npm test` y `npm run build` OK.

## 0.20.1 — 2026-11-25 (Acceso: verificación automática)
- El middleware acepta también `Authorization: Basic` (mismo usuario y contraseña, sin crear sesión) para que Claude Code verifique el sitio
  con la credencial guardada como secreto del entorno, sin escribir la contraseña en el repo ni en las notas. Test agregado.

## 0.20.0 — 2026-11-25 (Acceso con usuario y contraseña)
- `middleware.js` (Routing Middleware de Vercel, corre antes de la caché) exige sesión en todo el sitio, incluidas las APIs (401).
  - `/login` es un formulario propio y `/logout` cierra la sesión.
  - Usuarios: una variable de entorno por usuario, `AUTH_PASS_<USUARIO>`. Iniciales: HDSP y JV.
  - El valor puede ser la contraseña (marcada "Sensitive") o un hash PBKDF2 (`node scripts/hash-password.mjs <contraseña>`).
  - Sesión: cookie HttpOnly firmada con HMAC-SHA256, 30 días. Al cambiar una contraseña se cierran todas las sesiones.
  - Sin usuarios configurados, el sitio responde 503: nunca queda abierto por error.
  - En el panel: usuario y "Salir" arriba a la derecha; con la sesión vencida vuelve al ingreso.
- Verificado: `npm test` OK (bloqueo sin usuarios, redirección, API 401, contraseña mala, usuario inexistente, redirección externa bloqueada,
  cookie adulterada o vencida, hash PBKDF2, cierre de sesiones al cambiar la contraseña); `npm run build` OK.

## 0.19.0 — 2026-11-24 (Calendario: México, Chile, Colombia y semana siguiente)
- Calendario económico: inflación de **México** (INEGI; dato de Banxico SIE SP30577/SP30578), **Chile** (INE; consenso = mediana de la EOF
  del BCCh "mes actual"; dato de la BDE F074.IPC.VAR.Z.Z.C.M y EP09) y **Colombia** (DANE; dato calculado con la UVR del BanRep, igual al DANE,
  que se muestra recién a la hora de publicación). Cada publicación tiene dos filas: m/m y a/a. México y Colombia, sin consenso público.
- **Esta semana y la siguiente.** Forex Factory solo publica la semana en curso, así que la siguiente se arma con:
  - EE.UU.: fecha del calendario de FRED, hora oficial de cada organismo y el anterior calculado desde FRED. El consenso aparece cuando Forex
    Factory publica la semana.
  - Licitaciones del Tesoro, América Latina y decisiones de bancos centrales (`POLICY_MEETINGS`).
- Sin Australia (AUD), a pedido de Hermes.
- Verificado con datos reales: Chile IPC oct 0,5% m/m (EOF 0,5%), México INPC oct 0,65% m/m y 3,75% a/a, Colombia IPC oct 0,20% m/m y 6,32% a/a.
  `npm test` OK; `npm run build` OK.

## 0.18.0 — 2026-11-24 (Calendario: dato oficial fuera de EE.UU. y América Latina)
- Calendario económico: dato real desde la fuente oficial para Canadá, Reino Unido y Eurozona (`api/_lib/officialActuals.js`).
  - Canadá (StatCan WDS): IPC m/m y a/a, IPC común/mediana/recortado, empleo, desempleo, PIB m/m y ventas minoristas.
  - Reino Unido (ONS): IPC a/a, núcleo y m/m, PIB m/m y trimestral (1.ª estimación en PN2, revisada en QNA), desempleo y ventas minoristas.
  - Eurozona: HICP final y núcleo (BCE, `updatedAfter`), PIB y desempleo (Eurostat, EA21).
  - Cada dato se toma solo si la fuente lo publicó el día del evento o después: StatCan `releaseTime`, ONS `releaseDate`, BCE `updatedAfter`;
    en Eurostat, el último período con dato tiene que ser el esperado.
  - Verificado contra lo publicado en noviembre: CA IPC 0,2% m/m, mediana 2,0%, desempleo 6,7%; UK IPC 3,6%, núcleo 2,8%, PIB 3T 0,7%;
    EZ HICP final 4,0%, núcleo 2,6%, PIB 3T 0,4%.
- América Latina, que Forex Factory no cubre (`api/_lib/latamCal.js`):
  - Brasil: IPCA e IPCA-15 con fecha del IBGE, consenso = mediana Focus mensual del BCB (Focus no releva el IPCA-15) y dato del SGS 433/7478.
  - Argentina: IPC con fecha del INDEC, consenso = mediana REM del BCRA y dato de la serie 27 del BCRA.
- Sin fuente oficial abierta, quedan "—": flash del HICP (BCE y Eurostat solo tienen el definitivo), PMI y encuestas privadas;
  Japón (e-Stat pide registro); Australia (ABS: falta identificar los datasets); Suiza y China.
- Verificado: `npm test` OK (StatCan, ONS, PMI sin dato, Brasil con Focus); datos reales sin errores; `npm run build` OK.

## 0.17.0 — 2026-11-24 (Calendario económico: dato, consenso y anterior)
- Agenda: nueva subsolapa **Calendario económico** (semana en curso, estilo terminal). La agenda de meses pasa a "Agenda (próximos meses)".
  - Esperado y anterior: planilla semanal pública de Forex Factory, todas las monedas (`api/_lib/sources/cal.js`, endpoint `cal`, caché de 3 min).
  - Dato real de EE.UU.: FRED, con la misma transformación que el titular (35 títulos mapeados). Solo se toma si FRED lo publicó el día del
    evento o después. Michigan queda afuera porque FRED la publica con un mes de atraso. Para el resto de las monedas no hay fuente gratuita
    del dato real: queda "—".
  - Licitaciones del Tesoro de la semana: corte (en FRN, margen de descuento) y bid-to-cover de TreasuryDirect. Esperado = bid-to-cover
    promedio de las 6 anteriores del mismo plazo; anterior = la licitación previa.
  - Filtros por impacto y moneda. Los días anteriores van plegados.
  - Verificado con el 24-nov: Case-Shiller 20 2,6% (esp. 2,7%), FHFA 0,0% (esp. 0,2%) y 5 años con bid-to-cover 2,37 (prom. 2,31).
- Descartadas como fuente del consenso: Bloomberg (Terminal), FinancialJuice (Cloudflare Turnstile), Investing/MarketWatch/Nasdaq (bloquean
  consultas automáticas) y Trading Economics (pago).
- Verificado: `npm test` OK (formato, transformaciones, hora ET, dato viejo de FRED, licitación); `npm run build` OK; capturas en escritorio y celular.

## 0.16.1 — 2026-11-24 (FRED: reintentos)
- En producción, apenas desplegado 0.16.0, una carga del panel de EE.UU. falló en todas las series de FRED: las 21 consultas de la agenda
  salían juntas con las 10 series. Ahora la agenda pide de a 4 y `fredGet` reintenta ante 429/5xx. La siguiente carga había salido bien.

## 0.16.0 — 2026-11-24 (Fed: probabilidades por reunión; agenda de EE.UU. ampliada y licitaciones del Tesoro)
- EE.UU., Expectativas: **probabilidad de la decisión de la Fed en cada reunión**, de dos fuentes lado a lado.
  - Futuros de fed funds (CBOT ZQ vía Yahoo): cálculo propio con el método de CME FedWatch (`api/_lib/fedprobs.js`).
  - Polymarket: mercados "Fed Decision in <mes>?" de la API pública Gamma (sin cuenta ni clave).
  - Al 24-nov: diciembre +25 pb 96% (futuros) y 95% (Polymarket); enero, suba 66% y 54%.
- Agenda de EE.UU.: de 7 a 21 publicaciones de FRED: ADP, subsidios por desempleo, ECI, productividad, Michigan, producción industrial,
  bienes durables, balanza comercial, viviendas, Empire State, Filadelfia y resultado fiscal. Tope de 45 eventos para EE.UU.
- **Licitaciones del Tesoro** (`api/_lib/treasury.js`): notas, bonos, TIPS y FRN, sin letras.
  - Cronograma tentativo del Tesoro (PDF, ~3 meses).
  - TreasuryDirect: monto y hora de cierre de las anunciadas, y corte y bid-to-cover de las ya licitadas.
  - En la Agenda aparecen con la etiqueta "Licitación".
- Verificado: `npm test` OK (FedWatch con una tira sintética, Polymarket, cronograma, anunciadas y resultados); datos reales sin errores; `npm run build` OK.

## 0.15.2 — 2026-11-20 (Colombia: TES diario)
- Colombia: TES 10Y y 2Y pasan del promedio mensual (SDMX) a la curva cero cupón **diaria** del BanRep, leída de Suameca, su API de estadísticas
  (`api/_lib/suameca.js`). BanRep la carga una vez por semana: al 20-nov, el último dato es del 13-nov (12,94%). El promedio mensual queda de respaldo.
  - El servidor de Suameca no envía el certificado intermedio: se agrega el intermedio público de DigiCert y la cadena se verifica completa.
- India: sin fuente diaria utilizable para el G-sec 10Y. CCIL (Akamai), FBIL (reCAPTCHA), CNBC (403) y Stooq (verificación con JavaScript)
  bloquean consultas automáticas, y el RBI publica solo datos de fin de mes. Sigue el promedio mensual de la OCDE.
- Verificado: `npm test` OK (mock de Suameca y test de fecha diaria); datos reales sin errores; `npm run build` OK.

## 0.15.1 — 2026-11-20 (Bonos a 10 años: tipo de dato y fecha)
- Mundo, "Bonos a 10 años": cada cuadro muestra qué tipo de dato es y de qué fecha (Mercado / Cierre / Subasta / Prom. mensual).
  Antes no se veía y se mezclaban cierres oficiales del día anterior, una subasta y promedios mensuales.
- EE.UU. 10Y pasa de FRED DGS10 (cierre H.15 del día hábil anterior: mostraba 5,04% el 20-nov con el mercado en 4,91%)
  a Yahoo ^TNX intradiario, la misma fuente que el 30Y.
- México: la variación es contra la subasta anterior (antes decía "1 mes").

## 0.15.0 — 2026-11-20 (Noticias y selector de países)
- Nueva solapa **Noticias**: titulares minuto a minuto de feeds RSS públicos, unificados y ordenados por hora (`api/_lib/sources/news.js`).
  - Fuentes: Bloomberg (mercados, economía, política), WSJ (mercados, mundo), MarketWatch, comunicados de la Fed y del BCE,
    Google Noticias (búsquedas de finanzas de América Latina en español e inglés, con el medio de origen) y FinancialJuice.
  - Filtros por tema (bancos centrales, datos, mercados, política), por país o América Latina, por fuente y búsqueda de texto.
    Etiquetas automáticas por palabras clave. Se resaltan los titulares nuevos desde la actualización anterior.
  - Se actualiza cada minuto con la solapa abierta (caché de 60 s). Una fuente caída queda "no disponible" sin cortar el resto.
  - Sin Reuters: no tiene feed público (solo con LSEG).
- Los países pasan a un selector **Países** en la barra superior (menú desplegable con teclado), para liberar espacio.
- Verificado: `npm test` OK (mocks de los 11 feeds, deduplicación, medio de Google, prefijo de FinancialJuice, fuente caída);
  datos reales: 11/11 fuentes, ~380 titulares; `npm run build` OK; capturas en escritorio y celular.

## 0.14.2 — 2026-11-20 (Curva del Tesoro robusta)
- Crédito USD: la curva del Tesoro (FRED, 11 series en paralelo) a veces llegaba con menos de 5 plazos por límite de consultas y el
  adaptador la descartaba entera → sin spreads de bonos ni "Rend. USD aprox." (visto en producción el 20-nov: "FRED: curva del Tesoro
  incompleta", respuesta guardada 15 min en el CDN). Ahora: reintento de a una con espera de las series que fallan y respaldo con Yahoo
  (^IRX, ^FVX, ^TNX, ^TYX) para los plazos que sigan faltando.
- `country.js`: si alguna fuente falló, la respuesta se cachea 60 s como máximo (antes, el TTL normal de la solapa).
- Uruguay y Ecuador ya estaban en Crédito USD (EMBI, curvas, ranking): verificado en producción.

## 0.14.1 — 2026-11-20 (EMBI al día; Ecuador con composición propia)
- **EMBI desactualizado en producción**: el CDN del BCRD le servía a Vercel la planilla del día anterior (producción al 18-nov con el
  origen ya al 19-nov, `x-vercel-cache: MISS`). Se agrega `?v=<timestamp>` y `cache: no-store` a la descarga (el sitio del BCRD usa
  `?v=` en sus propios links). Verificado localmente: 19-nov.
- **Ecuador** en Sostenibilidad (todo el tablero) y en la composición de la deuda con **dato propio**: Boletín de Deuda Pública del
  Ministerio de Economía y Finanzas (`ecdebt.js`): base del boletín (hoja "1.", indicador deuda/PIB consolidado) y perfil de vencimientos
  de corto plazo (hoja "16.", capital de los próximos 12 meses). Último mes publicado elegido por el rótulo (los ids no son correlativos).
  Agosto 2026: deuda 50,0% del PIB, 76,8% con acreedores externos, vencimientos a 12 meses 6,9% del PIB (13,8% del total); dolarizado →
  100% en una moneda que no emite.
- Ranking: Ecuador pasa a tener el pilar de composición (antes re-ponderado al 75%). Al 20-nov: 1 Chile 75, 2 Perú 73, 3 Uruguay 70,
  4 Colombia 57, 5 México 51, 6 Brasil 45, 7 Argentina 36, 8 Ecuador 35. Con el min–max, el 100% de Ecuador en moneda extranjera pasa a
  ser el peor valor del grupo y sube el puntaje de composición del resto (p.ej. Argentina 12 → 41).

## 0.14.0 — 2026-11-20 (Ranking de emisores soberanos)
- Crédito USD: **Ranking de emisores** (AR, BR, CL, CO, MX, PE, UY, EC; `c=rank`, caché 1 h). Pilares y pesos acordados con Hermes:
  fiscal 25% (deuda bruta, intereses/ingresos, resultado fiscal), composición 25% (% en moneda extranjera, % con acreedores externos,
  vencimientos a 12 meses), externo 20% (cuenta corriente, reservas/PBI, deuda pública en ME/reservas), institucional 15% (promedio de
  los 6 WGI) e historial 15% (años desde el último default comercial ≥ USD 1.000 M, tope 30; base BoC-BoE 2026; se excluyen atrasos con
  acreedores oficiales). Cada indicador 0–100 contra el grupo (min–max); pilar = promedio; total ponderado (re-ponderado si falta un pilar).
- **Solo datos 2025 o posteriores**: no se usa deuda externa de corto plazo/reservas (último dato 2024). Chile sin residencia del acreedor
  (dato QPSD no creíble); Ecuador sin composición (no reporta a QPSD) → total sobre 75% de los pesos.
- Comparación con el EMBI: ajuste log-lineal del spread contra el puntaje (R² 0,84 al 20-nov) → spread "justificado" y diferencia.
  Gráfico de fundamentos vs spread (escala log) y tabla con el valor y el puntaje de cada indicador.
- Resultado al 20-nov-2026: 1 Chile 71, 2 Perú 65, 3 Uruguay 63, 4 Colombia 55, 5 México 48, 6 Brasil 45, 7 Ecuador 43, 8 Argentina 28.
  Brasil paga 123 pb menos que lo que justifican sus fundamentos; Ecuador 181 pb más; Argentina 81 pb más.
- Tests: puntaje min–max, ajuste del spread, años sin default (umbral, acreedores oficiales), re-ponderación de Ecuador. `mockXlsx` acepta varias hojas.

## 0.13.0 — 2026-11-20 (Composición de la deuda pública)
- Sostenibilidad: tabla **Composición de la deuda pública** (Banco Mundial, Quarterly Public Sector Debt, API fuente 20, trimestral):
  deuda en % del PBI, % en moneda extranjera, % con acreedores no residentes y lo que vence en 12 meses (corto plazo + cuotas de largo
  plazo que vencen en el año), en % del PBI y del total. Gobierno central para todos salvo Chile (solo publica el presupuestario central).
  Verificado en vivo (2026Q2): AR 52% en ME, 34% externos, 29% vence en 12 meses; BR 3% / 12% / 27%; UY 41% / 41% / 6%.
- Advertencias: Chile reporta 2% de acreedores externos con 33% en moneda extranjera (no creíble; se marca); India no reporta a QPSD;
  Eurozona sin agregado; Colombia sin residencia del acreedor; Japón sin moneda.
- `xlsx.js`: `readSheet(buf, n)` para leer cualquier hoja (lo necesita la base de defaults del Banco de Canadá).
- Datos confirmados para el ranking de emisores (sin construirlo todavía): FMI WEO (ingresos → intereses/recaudación), QPSD (composición),
  Banco Mundial IDS (deuda externa de corto plazo / reservas, emergentes), WGI (gobernanza, 6 indicadores, 2025) y BoC-BoE Sovereign
  Default Database 2026 (monto en default por país y año desde 1960, por tipo de acreedor).

## 0.12.2 — 2026-11-20 (China en Valuación; monedas en Mundo)
- Valuación – Países: China (sin panel macro) con iShares MCHI (ratios y flujos), MSCI China (factsheet en USD: P/E 11,96,
  forward 9,32 al 30-oct) y worldperatio (P/E sobre FXI, FTSE China 50; pasa el control de calidad a 5 y 10 años).
- Mundo: USDPEN y USDINR (faltaban desde que se sumaron Perú e India). USDCNY, MCHI y Shanghai ya estaban.
  No se suman CSI 300 ni USDCNH: Yahoo solo devuelve el último dato, sin historia.

## 0.12.1 — 2026-11-20 (Sectores sin Siblis; control de calidad de la historia)
- Sectores: se saca Siblis (mensual) y quedan solo datos directos y diarios de State Street; se suma el PEG (P/E FY1 ÷ crecimiento
  esperado, cálculo propio).
- **Control de calidad de worldperatio** (`wpeQuality`): por serie y ventana se mide el % de meses que repiten el valor anterior y si la
  ventana arranca antes del lanzamiento del ETF base (historia reconstruida que el sitio no documenta). Si falla (>10% repetidos o
  pre-lanzamiento) la lectura pasa a "Baja calidad" con el motivo. Resultado: a 5 años pasan las 25 series; a 10 años fallan AR, CO,
  PE, JP, América Latina y 9 de 12 series de sectores (p.ej. XLP 28% de meses repetidos). La tabla arranca en 5 años.
- **S&P Dow Jones Indices** (`sp-500-eps-est.xlsx`): no se pudo sumar, el sitio responde 403 "Security Controls Triggered" a toda
  consulta automática. **FactSet Earnings Insight**: los P/E forward por sector vienen solo como imagen; no se usa (OCR = datos sucios).
- Dev: el proxy de Vite pasa a `/api/country` (antes `/api` interceptaba el import de `api/_lib/calendar.js` y la UI no cargaba en `npm run dev`).

## 0.12.0 — 2026-11-20 (Valuación: países y sectores de EE.UU.)
- Valuación con dos subsolapas: **Países** (lo anterior) y **Sectores de EE.UU.** (11 sectores del S&P 500 + S&P 500 de referencia).
- Sectores, datos directos: planilla diaria de productos de State Street (`spdr-product-data-us-en.xlsx`): P/E FY1 (forward),
  P/B, crecimiento esperado del EPS 3-5 años, dividendo del índice, SEC 30d, holdings y capitalización promedio. Siblis Research
  (mensual, con *): P/E trailing y forward, crecimiento implícito y crecimiento de las ganancias a 1/3/5 años.
- Sectores, historia: worldperatio (`/sector/sp-500-<sector>` e `/index/sp-500`), misma tabla y gráfico con bandas que países.
- Sectores, flujos: histórico de NAV y cuotas de cada SPDR (`navhist-us-en-<ticker>.xlsx`).
- El gráfico de P/E histórico tiene su propio selector de ventana (5/10/20 años, arranca en 5) independiente de la tabla.
- Verificado en vivo: 12 ETF de sectores con SSGA, worldperatio y flujos; 11 sectores en Siblis; sin errores (solapa en ~6 s, caché 1 h).

## 0.11.1 — 2026-11-20 (Valuación: datos directos primero)
- Primera tabla con los datos de quienes arman índices y fondos: iShares (P/E y P/B del ETF diarios; dividendo 12m, SEC 30d,
  beta y volatilidad 3 años mensuales) y MSCI (P/E, P/E forward, P/BV y dividendo del índice país, mensual). Asterisco en todo
  lo que se publica una vez por mes, con la fecha de cada fuente.
- Segunda tabla: worldperatio contra la propia historia (rangos ±1 y ±2 desvíos). Gráfico del P/E con bandas sombreadas de
  ±1 y ±2 desvíos y el promedio punteado (las bandas son áreas, no series: una sola línea de datos).

## 0.11.0 — 2026-11-20 (P/E histórico con desvíos y P/E forward)
- **Valuación contra la historia** (worldperatio.com, sin clave): P/E diario por país (calculado sobre el ETF), historia mensual
  desde 1995 y, por ventana de 5/10/20 años, promedio, desvío estándar (excluyendo el 10% extremo de cada lado), rango ±1 desvío,
  cuántos desvíos está hoy del promedio y lectura (muy barato / barato / neutral / caro / muy caro). Gráfico del P/E con la banda
  ±1 desvío. Eurozona: worldperatio solo publica Europa (VGK), se avisa. Argentina y Colombia incluidos (ARGT, COLO).
- **P/E forward MSCI**: factsheet mensual en PDF leído con `unpdf` (nueva dependencia, pdf.js empaquetado para serverless):
  dividend yield, P/E, P/E forward y P/BV del índice país; EM y ACWI salen de las filas de comparación. Verificado contra el
  factsheet propio de MSCI EM (P/E 13,68, forward 8,70 al 30-oct-2026: es lo que publica MSCI).
- Solapa reorganizada en tres bloques: valuación, P/E histórico y flujos (iShares). Verificado en vivo: 13 países con worldperatio,
  13 con MSCI, 12 ETF con flujos, sin errores. Test offline con página simulada de worldperatio y un PDF mínimo real.

## 0.10.0 — 2026-11-20 (Valuación y flujos + agenda política)
- **Valuación** (solapa nueva, `c=val`, caché 1 h): por país, el ETF de iShares de referencia con P/E (12 meses), P/B y dividendo
  12m (API de producto de BlackRock, diarios) y **flujos netos** 1 sem / 1 mes / 3 meses / año / 12 meses en USD millones o % de
  los activos, más el flujo acumulado de 12 meses (hasta 3 países). Flujo diario = Δ cuotas en circulación × NAV, de la hoja
  "Historical" de la planilla del fondo (se lee en streaming y se corta en ~300 días). Verificado: 12 ETF sin errores;
  ej. EWZ −54 M de cuotas desde el 22-oct (≈ −USD 1.600 M en el mes).
  - Pendiente: ARGT y COLO (Global X responde 429); P/E forward del índice MSCI (factsheet mensual en PDF: falta OK para
    sumar un lector de PDF); historia del P/E (ver CLAUDE.md).
- **Agenda política** (`POLITICAL_EVENTS`, kind `pol`): AR (PASO 8-ago, generales 24-oct, eventual balotaje 21-nov-2027),
  BR (asunción 5-ene, Congreso 1-feb), MX (intermedia 6-jun), CO (territoriales 31-oct), Francia (presidencial 18-abr y 2-may,
  previsto), Japón (locales unificadas 11 y 25-abr, previsto). Sin fecha: España, Italia, estaduales de India.
  Botones **Todo / Económico / Político** en la Agenda (se recuerda la elección); etiqueta "Político" en color propio.

## 0.9.0 — 2026-11-19 (Perú, India, agenda completa y orden de solapas)
- **Orden de solapas**: Mundo, Crédito USD, Sostenibilidad, Comparar, Agenda y después los países (AR, BR, EE.UU., EZ, MX,
  CA, CO, CL, PE, JP, IN). La barra pasa a dos filas en pantallas anchas (scroll horizontal en celular).
- **Perú** (nuevo panel): tasa de referencia BCRP e IPC (BIS), EMBI (BCRD), USDPEN, EPU, proyecciones del FMI (WEO).
  La API del BCRP responde con un desafío anti-bots a consultas automáticas (19-nov-2026): sin curva en soles ni encuesta.
- **India** (nuevo panel): repo del RBI e IPC (BIS), call, interbancaria 3M y G-sec 10Y (OCDE vía FRED, mensuales),
  proxy 3M − repo, USDINR, INDA/Nifty 50 y proyecciones del FMI (años fiscales abr–mar). India entra en Sostenibilidad.
- **Agenda**: inflación, PIB y decisiones de banco central en todos los países, con fecha oficial:
  - AR: INDEC (PDF 2.º sem. 2026): EMAE, IPC, PIB 3T. EZ: HICP flash y final hasta jun-27 (calendario estadístico del BCE)
    y PIB 3T (Eurostat). MX: INPC quincenal y mensual, PIB oportuno y revisado, IGAE hasta jun-27 (PDF INEGI 2026 y 2027).
  - CA: IPC y PIB (último "Next release" de The Daily). CO: DANE **en vivo** (vista mensual, IPC/PIB/ISE). CL: IPC del INE.
  - JP: IPC nacional y de Tokio (MIC) y PIB (Cabinet Office). IN: decisiones del MPC (RBI) e IPC/PIB previstos (MOSPI).
  - BR: **corregido** — el calendario del IBGE usa nombres completos y el filtro nunca captaba IPCA ni IPCA-15; ahora sí
    (IPCA-15 rotulado "mitad de mes") y ventana de 90 días. EE.UU.: nombres de publicaciones en español.
- Pendiente: Perú (BCRP e INEI sin calendario legible), BCCh (RPM 2027, PIB, Imacec), StatCan 2027, Banxico y BanRep 2027,
  INDEC 1.er sem. 2027.
- Tests: parser del BIS (campos con comas, NaN), parser del DANE, agenda de BR con IPCA/IPCA-15/PIB.

## 0.8.2 — 2026-11-19 (convención de monedas)
- Rótulos de tipo de cambio en formato de ticker sin barra (USDMXN, USDBRL, EURUSD, USDJPY…), coherente con los valores
  (moneda cotizada por 1 unidad de la base). Nota de convención en el panel "Hoy" y en CLAUDE.md.

## 0.8.1 — 2026-11-19 (Recargar)
- Antes el CDN guardaba cada respuesta 30 min (+1 h stale): "Recargar" devolvía la copia. Ahora la caché depende del dato:
  Mundo 60 s sin stale, países 5 min, Crédito USD 15 min, Sostenibilidad 6 h; "Recargar" agrega ?fresh=<ts> (siempre MISS).
- Auto-actualización con la pestaña visible: Mundo cada minuto y la solapa abierta cada 5 minutos.
- La hora de actualización vuelve a verse en el encabezado (hora local).
- Verificado en vista previa: repetido → HIT; con ?fresh → MISS.

## 0.8.0 — 2026-11-19 (Argentina + auditoría de Sostenibilidad)
- **Argentina** (nuevo panel): TAMAR (sin tasa de política del BCRA desde jul-25), pases 1 día, BADLAR, inflación INDEC
  mensual e interanual, REM (inflación 12m con historia, trayectoria mensual esperada, tabla con inflación/núcleo/TAMAR/TC/PIB/
  resultado primario/desempleo), EMBI, A3500 con bandas, reservas, resultado fiscal SPN 12 meses (% PBI) y ARGT. Agenda: IPC 15-dic.
- **Sostenibilidad – auditoría**: columnas de **dato oficial** con fecha y frecuencia (AR mensual, BR mensual, CL/EA/EE.UU.
  trimestral o anual) junto al FMI, lectura con el dato oficial y gráficos mensuales/trimestrales. Hallazgos documentados:
  AR resultado oficial 2025 +1,38% primario / +0,17% financiero (SPN base caja) vs −0,2% FMI (gobierno general, devengado);
  BR deuda 83% (DBGG, BCB) vs 93% FMI (incluye títulos en cartera del BCB); el 105% era la proyección 2031 del FMI.

## 0.7.1 — 2026-11-19 (Sostenibilidad: rechequeo de datos)
- Inflación del FMI (dic/dic y proyección del año siguiente) en el tablero, separada del **crecimiento del PBI nominal**
  (real + deflactor, promedio del año). En el mensaje anterior se rotuló mal como "inflación" el 45,5% de Argentina 2025:
  es crecimiento nominal; la inflación del FMI es 31,5% dic/dic 2025 y 29,5% proyectada 2026.
- Deuda/PBI de los últimos dos años (2023, 2024, 2025) y variación en 2 años; lectura por país con esa evolución.
- Primario que estabiliza la deuda también como promedio de las proyecciones 2026–2031.
- Notas: deuda del FMI = gobierno general (no Administración Central; contrastado con Finanzas: AR 78,1% a dic-25 AC vs
  80,1% GG FMI). Argentina 2023: el ratio salta por la devaluación de diciembre medida contra PBI a precios promedio.

## 0.7.0 — 2026-11-19 (Sostenibilidad)
- **Sostenibilidad** (solapa nueva): modelo de las tres brechas para 11 economías (AR, BR, CL, CO, MX, PE, UY, EE.UU., CA,
  Eurozona, JP). Tablero con cuenta corriente, resultado fiscal y primario, brecha privada (S−I), deuda/PBI actual y a 5 años,
  tasa implícita, crecimiento nominal, primario que estabiliza la deuda y holgura, balanza comercial y reservas.
  Ficha por país con lectura en texto (solo con los números disponibles) y 4 gráficos (tres brechas, ahorro e inversión,
  primario efectivo vs estabilizador, balanza comercial vs cuenta corriente). Trayectoria de deuda/PBI comparada (hasta 3 países).
- Fuentes: FMI WEO por la API SDMX oficial (historia desde 2005 y proyecciones a 2031) y Banco Mundial (WDI).
- Ajustes: el BCCh pasó a la API oficial con token (#5). Menú en una fila.

## 0.6.0 — 2026-11-19 (Crédito USD con EMBI + Chile)
- **Chile** (nuevo panel): TPM, IPC, BCP 2Y/10Y, BCU 10Y, compensación inflacionaria 10Y, dólar observado, Imacec, IPSA,
  ECH; expectativas de la EEE (inflación 11/23 meses, TPM por plazo, PIB) y de la EOF (TPM e inflación 12m), con trayectoria
  de TPM esperada y tabla. Fuente: cuadros públicos de la BDE del Banco Central de Chile (sin credenciales). Agenda: RPM 15-dic-2026.
- **Crédito USD** (solapa nueva): spread **EMBI** de la planilla diaria del Banco Central de la Rep. Dominicana (Global,
  América Latina y 16 países): ranking con variaciones a 1d/1m/3m/12m/en el año, rango de 12 meses, rendimiento en USD
  aproximado (UST 7Y + spread) e historia comparada desde 2007. Debajo, curvas de los bonos soberanos en USD (onvista)
  con TIR propia en base semestral para bullets y TIR de onvista convertida para amortizables/step-up.
- `api/_lib/xlsx.js`: lector de .xlsx sin dependencias. Tests de TIR, duration y del parser del EMBI (planilla simulada).
- Menú en una sola fila (con scroll horizontal si no entra).

## 0.5.1 — 2026-11-19
- Mundo: íconos para cada commodity (en cuadros, panel "Hoy" y desempeño); "Bonos a 10 años **en moneda local**" con nota
  (es el costo de financiarse en moneda propia, no deuda en USD).
- Menú más compacto (entra en una línea a 1440 px).

## 0.5.0 — 2026-11-18 (Mundo tipo terminal + Comparar)
- **Mundo** reorganizado en cuadros: índices principales (bandera, código, último y variación del día; "ver los 12"),
  MSCI ACWI e índice dólar con número grande y área de 12 meses, cuadros de bonos a 10 años de los 7 países + UST 30Y
  (color según la tasa sube/baja), commodities y riesgo. **Panel lateral "Hoy"** fijo con los 56 activos (Último, Var, Var %).
  Debajo: World vs EM vs LatAm, Tendencias, Comparativo y Desempeño por grupo (año y 12 meses).
- **Comparar** (solapa nueva): elegir dos países (se recuerdan en el navegador), tabla lado a lado con variaciones a 3 y
  12 meses y diferencia en pb, y 6 gráficos superpuestos (política, inflación, bono 2Y y 10Y, moneda y MSCI en base 100).
- API: cada KPI trae `prevChange`/`prevDate` (variación contra la observación anterior); Mundo trae `cc`, `code`,
  `featured` y `d1abs` por activo.
- Verificado: `npm test`, build, capturas de escritorio y móvil sin errores ni scroll horizontal.

## 0.4.0 — 2026-11-18 (rediseño + Japón + datos faltantes)
- **UI**: tema negro, tipografía Inter (sin monoespaciada), KPIs con valor grande, sparkline y chips de variación a 1/3/12 meses
  (flecha y fondo por dirección, par divergente azul↔rojo validado contra la superficie #111). Tablas con encabezados,
  alineación y espaciado uniformes; banderas SVG (los emoji no se veían en Windows); pestañas con scroll en móvil.
- **Japón** (nuevo): BoJ API (call O/N, Tankan), BIS (IPC), MOF (curva JGB), Yahoo (USD/JPY, EWJ/^N225), agenda BoJ 2026–27.
- **Mundo**: de 21 a 56 activos (MSCI por país, Nasdaq/Dow/Russell, DAX/CAC/FTSE/Hang Seng/Shanghai/KOSPI/Nifty, Ibovespa/IPC/TSX/COLCAP,
  Treasuries 5Y/30Y, GBP/JPY/CNY/CLP/ARS, WTI, plata). Tasas con variación en pb. Gráfico World vs EM vs LatAm (base 100).
  Consultas a Yahoo limitadas a 8 en paralelo.
- **Sin "n/d"**: Brasil prefijado 2Y/10Y, real 10Y y breakeven (Tesouro Direto); México encuesta Banxico (trayectoria de tasa,
  inflación 12m, tabla) y Bonos M 3Y/10Y; Canadá breakeven LP; Colombia TES 2Y. Se quitaron las tarjetas sin fuente posible
  (encuesta BanRep: captcha; Merval: sin historia).
- Verificado: `smoke` de los 8 paneles sin errores ni KPIs vacíos; `npm test` OK; capturas en escritorio y móvil sin errores de consola.

## 0.3.0 — 2026-11-18 (primera sesión en Claude Code)
Primera corrida de `smoke` contra las APIs reales (fuentes sin clave: BR, EZ, CA, CO, Mundo).
- **Eurozona – HICP**: el dataset `ICP` del BCE quedó congelado en dic-2025 (el panel mostraba inflación de hace 11 meses).
  Pasado al dataset `HICP` con proveedor `4D0`: `HICP.M.U2.N.000000.4D0.ANR` y `HICP.M.U2.N.XEF000.4D0.ANR` (oct-2026: 4,0% / 2,6%).
- **Colombia**:
  - Tasa de política: flujo fijado en `DF_CBR_DAILY_HIST` (antes se descubría por nombre).
  - IPC: BanRep SDMX no tiene IPC. Ahora se deriva de la UVR (`DF_UVR_DAILY_HIST`), contrastado con el DANE ene–oct 2025
    (coincide al centésimo). FRED/OCDE queda de respaldo. Test unitario de `ipcFromUvr`.
  - IBR: claves reales `CO.IRIBRM{00,06}._Z._Z._Z.ER.D` (efectiva anual, comparable con la tasa de política).
  - Nuevo KPI TES 10Y (`DF_TES_MONTHLY_HIST`, `IRGBRY10`, promedio mensual) en lugar de "Pendiente".
  - MSCI Colombia: `GXG` fue renombrado `COLO` (también en Mundo). `ICOLCAP.CL` confirmado (BVC).
  - Agenda: JDBR 18-dic-2026.
- **Brasil**: SGS 432 trae la Selic meta cargada hasta la próxima reunión (fecha futura); `sgs()` ahora corta en hoy.
- Mock de BanRep actualizado al formato real de claves; `npm test` exige agenda para Colombia.
- Verificado OK contra la API real: todo BR (incl. Focus IPCA 12m e IBGE), EZ (forwards `IF_*`, SPF), CA (V41690973),
  CO, Mundo y tickers ZQ de Yahoo.
- Con claves: smoke de EE.UU. y México OK (FRED y Banxico SIE: todos los KPI con fuente).
- EE.UU. agenda: `/fred/releases/dates` tardaba ~17 s en frío (timeout) y se cortaba en 1000 filas; ahora se consulta
  `/fred/release/dates` por release (IDs fijos en `FRED_RELEASES`, ~0,4 s c/u).
- UI revisada con datos reales (dev local): sin errores de consola.
- Falta: calendarios 2027 de Banxico y BanRep (no publicados). Bono 2Y de BR/MX/CO en el comparativo (hoy n/d).

## 0.2.0 — 2026-11-18
- Colombia: tasa de política e IPC (BanRep SDMX con descubrimiento de flujos), IBR overnight/6M,
  TRM (datos.gov.co, fallback BanRep), GXG/ICOLCAP. Proxy de expectativa: IBR 6M − tasa de política.
- Capa de **dinámica**: cada KPI trae variación a 1/3/6/12 meses, dirección a 3 meses y sparkline de 13 meses.
  Tabla "Dinámica" por país y "Tendencias" entre países en la vista Mundo.
- Historia de expectativas: Focus IPCA 12m adelante y Selic/IPCA/USD-BRL fin del año próximo (BR),
  tasa implícita en el contrato ZQ a +12m (EE.UU.), forward 1Y de la curva AAA y SPF de largo plazo (EZ),
  2Y − overnight (CA).
- Agenda: Banxico 17-dic-2026; FOMC 2027 revisado (26-27 oct = reunión de estrategia, sin decisión).
- CLAUDE.md con arquitectura, contrato de payload, checklist de cuentas y pendientes.
- Verificado: tests offline (`npm test`) y render con datos sintéticos. **Sin verificar contra APIs reales.**

## 0.1.0 — 2026-11-18
- Primera versión: BR, US, EZ, MX, CA + Mundo + Agenda. Funciones serverless Vercel, React + Recharts.
