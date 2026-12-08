"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Anuncio, Estado, Estrategia, Financiacion, Supuestos, Zona,
  ESTADOS, SUPUESTOS_DEF, SUPUESTOS_LBL, ZONAS_DEF, aNumero, calcular,
} from "@/lib/analysis";

const eur = (n: number) => (Number.isFinite(n) ? Math.round(n).toLocaleString("es-ES") + " €" : "—");
const pct = (n: number, d = 1) => (Number.isFinite(n) ? (n * 100).toFixed(d).replace(".", ",") + " %" : "—");
const sgn = (n: number) => (n >= 0 ? "pos" : "neg");

function useLocal<T>(key: string, inicial: T) {
  const [v, setV] = useState<T>(inicial);
  const [listo, setListo] = useState(false);
  useEffect(() => {
    try {
      const j = localStorage.getItem(key);
      if (j) setV(JSON.parse(j));
    } catch {}
    setListo(true);
  }, [key]);
  useEffect(() => {
    if (!listo) return;
    try { localStorage.setItem(key, JSON.stringify(v)); } catch {}
  }, [key, v, listo]);
  return [v, setV] as const;
}

export default function Page() {
  const [hist, setHist] = useLocal<Anuncio[]>("deals.historial", []);
  const [zonas, setZonas] = useLocal<Zona[]>("deals.zonas", ZONAS_DEF);
  const [sup, setSup] = useLocal<Supuestos>("deals.supuestos", SUPUESTOS_DEF);
  const [clave, setClave] = useLocal<string>("deals.clave", "");
  const [estr, setEstr] = useLocal<Estrategia>("deals.estr", "ambas");
  const [fin, setFin] = useLocal<Financiacion>("deals.fin", "hipoteca");
  const [sel, setSel] = useState<string | null>(null);
  const [url, setUrl] = useState("");
  const [cargando, setCargando] = useState(false);
  const [seg, setSeg] = useState(0);
  const [error, setError] = useState("");
  const [pideClave, setPideClave] = useState(false);

  useEffect(() => {
    if (!cargando) return;
    setSeg(0);
    const t = setInterval(() => setSeg((s) => s + 1), 1000);
    return () => clearInterval(t);
  }, [cargando]);

  const s = { ...SUPUESTOS_DEF, ...sup };
  const zonaDe = (a: Anuncio) => zonas.find((z) => z.id === a.zona) || null;
  const actual = hist.find((a) => a.id === sel) || hist[0] || null;

  const ranking = useMemo(
    () => hist.map((a) => {
      const z = zonaDe(a);
      return { a, c: z && a.precio && a.m2 ? calcular(a, z, s, estr, fin) : null };
    }).sort((x, y) => (y.c?.score ?? -1) - (x.c?.score ?? -1)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [hist, zonas, sup, estr, fin],
  );

  async function analizar(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!url.trim()) return;
    setCargando(true);
    try {
      const r = await fetch("/api/analizar", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-app-key": clave },
        body: JSON.stringify({ url }),
      });
      const j = await r.json();
      if (r.status === 401) { setPideClave(true); setError(j.error); return; }
      if (!r.ok) { setError(j.error || "Error al leer el anuncio."); return; }
      const a: Anuncio = j.anuncio;
      setHist((h) => [a, ...h.filter((x) => x.id !== a.id)]);
      setSel(a.id);
      setUrl("");
    } catch {
      setError("No hay conexión con el servidor.");
    } finally {
      setCargando(false);
    }
  }

  const editar = (campo: keyof Anuncio, valor: unknown) =>
    actual && setHist((h) => h.map((x) => (x.id === actual.id ? { ...x, [campo]: valor } : x)));
  const borrar = (id: string) => { setHist((h) => h.filter((x) => x.id !== id)); setSel(null); };

  return (
    <>
      <header className="top band">
        <div className="in">
          <div className="hd">
            <div>
              <h1>Deals inmobiliarios en España</h1>
              <p>Peguen el enlace de un anuncio de Idealista y se analiza frente al mercado de su zona.</p>
            </div>
            <div className="ctl">
              <div className="seg" role="group" aria-label="Estrategia">
                {(["ambas", "cashflow", "flip"] as Estrategia[]).map((v) => (
                  <button key={v} aria-pressed={estr === v} onClick={() => setEstr(v)}>{v === "ambas" ? "Ambas" : v === "cashflow" ? "Cashflow" : "Flip"}</button>
                ))}
              </div>
              <div className="seg" role="group" aria-label="Financiación">
                {(["hipoteca", "contado"] as Financiacion[]).map((v) => (
                  <button key={v} aria-pressed={fin === v} onClick={() => setFin(v)}>{v === "hipoteca" ? "Hipoteca" : "Contado"}</button>
                ))}
              </div>
            </div>
          </div>
          <form className="pega" onSubmit={analizar}>
            <input id="url" type="url" inputMode="url" placeholder="https://www.idealista.com/inmueble/12345678/" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Enlace del anuncio" disabled={cargando} />
            <button className="add" type="submit" disabled={cargando}>{cargando ? `Leyendo… ${seg} s` : "Analizar"}</button>
          </form>
          {pideClave && (
            <label className="f clave">Contraseña de la app
              <input id="clave" type="password" value={clave} onChange={(e) => setClave(e.target.value)} />
            </label>
          )}
          {error && <p className="err" role="alert">{error}</p>}
          {cargando && <p className="mute">El lector abre el anuncio por ustedes; suele tardar entre 10 y 40 segundos.</p>}
        </div>
      </header>

      <main className="main">
        <section aria-labelledby="lt">
          <div className="lh"><h2 id="lt">Anuncios analizados</h2><span className="mute">{hist.length || ""}</span></div>
          {!ranking.length && <p className="empty">Todavía no hay anuncios. Peguen arriba el enlace del primero.</p>}
          {ranking.map(({ a, c }, i) => {
            const z = zonaDe(a);
            return (
              <button key={a.id} className={`row${c?.over ? " dim" : ""}`} aria-current={actual?.id === a.id} onClick={() => setSel(a.id)}>
                <span className="rk">{i + 1}</span>
                <span>
                  <span className="rt">{a.titulo}</span><br />
                  <span className="rz">{z ? z.nombre : "Zona sin configurar"} · {ESTADOS[a.estado]}</span>
                  {!!c?.fl.length && <span className="tags">{c.fl.map((f) => <span key={f} className="tag r">{f}</span>)}</span>}
                </span>
                <span className="sc num">{c ? c.score : "?"}</span>
                {c && (
                  <span className="met">
                    <span>Precio <b className="num">{eur(c.P)}</b></span>
                    <span>€/m² vs zona <b className={`num ${sgn(c.disc)}`}>{c.disc >= 0 ? "−" : "+"}{pct(Math.abs(c.disc), 0)}</b></span>
                    <span>Neta <b className="num">{pct(c.netaY)}</b></span>
                    <span>Cashflow <b className={`num ${sgn(c.cf)}`}>{eur(c.cf)}/mes</b></span>
                    <span>Flip <b className={`num ${sgn(c.margen)}`}>{pct(c.margen, 0)}</b></span>
                  </span>
                )}
                {c && <span className="bar"><i style={{ width: `${c.score}%` }} /></span>}
              </button>
            );
          })}
        </section>

        <aside className="sheet" aria-label="Ficha del anuncio">
          {actual ? <Ficha a={actual} zonas={zonas} s={s} estr={estr} fin={fin} editar={editar} borrar={borrar} /> : <p className="empty">Aquí aparecerá el análisis del anuncio.</p>}
        </aside>
      </main>

      <section className="low">
        <details>
          <summary>Zonas de referencia</summary>
          <p>Precio de oferta por m² y alquiler por m² contra los que se mide cada anuncio. Son medias de ciudad de 2026: afínenlas por barrio. ITP: tipo general, sin reducciones.</p>
          <div className="scroll">
            <table className="zt">
              <thead><tr><th>Zona</th><th>ITP %</th><th>Venta €/m²</th><th>Alquiler €/m²/mes</th><th>Tensionada</th><th>Fuente</th></tr></thead>
              <tbody>
                {zonas.map((z, i) => (
                  <tr key={z.id}>
                    <td><input value={z.nombre} onChange={(e) => setZonas((zs) => zs.map((x, j) => (j === i ? { ...x, nombre: e.target.value } : x)))} aria-label="Nombre" /></td>
                    {(["itp", "venta", "alquiler"] as const).map((k) => (
                      <td key={k}><input inputMode="decimal" defaultValue={z[k]} onChange={(e) => { const v = aNumero(e.target.value); if (v != null) setZonas((zs) => zs.map((x, j) => (j === i ? { ...x, [k]: v } : x))); }} aria-label={k} /></td>
                    ))}
                    <td><input type="checkbox" checked={z.tens} onChange={(e) => setZonas((zs) => zs.map((x, j) => (j === i ? { ...x, tens: e.target.checked } : x)))} aria-label="Tensionada" /></td>
                    <td className="src">{z.fuente}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="acts"><button onClick={() => setZonas(ZONAS_DEF)}>Restaurar zonas de partida</button></div>
        </details>
        <details>
          <summary>Supuestos</summary>
          <div className="grid2">
            {SUPUESTOS_LBL.map(([k, t]) => (
              <label key={k} className="f">{t}
                <input inputMode="decimal" defaultValue={s[k]} onChange={(e) => { const v = aNumero(e.target.value); if (v != null) setSup((x) => ({ ...SUPUESTOS_DEF, ...x, [k]: v })); }} />
              </label>
            ))}
          </div>
        </details>
        <details>
          <summary>Cómo calcula y qué no cubre</summary>
          <p>Inversión = precio + ITP + notaría, registro y gestoría + reforma. Alquiler estimado = m² × alquiler de la zona, menos vacíos, IBI, comunidad, seguro, mantenimiento y gestión. Con hipoteca descuenta la cuota.</p>
          <p>Flip: venta = m² × precio de la zona (+ prima si se reforma) − descuento de negociación, porque los precios de los portales son de oferta. Beneficio = venta − costes de venta − inversión − costes de tenencia.</p>
          <p>No incluye impuestos sobre rentas o ganancias como no residentes ni topes de alquiler en zonas tensionadas. Con señales como «ocupado» o «nuda propiedad» la puntuación se reduce a la mitad. Los datos se guardan solo en este navegador.</p>
        </details>
      </section>
    </>
  );
}

function Ficha({ a, zonas, s, estr, fin, editar, borrar }: {
  a: Anuncio; zonas: Zona[]; s: Supuestos; estr: Estrategia; fin: Financiacion;
  editar: (k: keyof Anuncio, v: unknown) => void; borrar: (id: string) => void;
}) {
  const [seguro, setSeguro] = useState(false);
  const z = zonas.find((x) => x.id === a.zona) || null;
  const num = (k: keyof Anuncio, lbl: string, ph?: string) => (
    <label className="f">{lbl}
      <input key={a.id + k} inputMode="decimal" defaultValue={(a[k] as number | null) ?? ""} placeholder={ph}
        onChange={(e) => editar(k, e.target.value === "" ? null : aNumero(e.target.value))} />
    </label>
  );
  const cab = (
    <div className="sh">
      {a.foto && <img className="foto" src={a.foto} alt="" />}
      <h2>{a.titulo}</h2>
      <a href={a.url} target="_blank" rel="noopener noreferrer">Ver anuncio en Idealista</a>
    </div>
  );
  const datos = (
    <div className="frm">
      <h3>Datos leídos (corríjanlos si hace falta)</h3>
      <div className="grid2">
        <label className="f">Zona
          <select value={a.zona ?? ""} onChange={(e) => editar("zona", e.target.value || null)}>
            <option value="">Elegir zona…</option>
            {zonas.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
          </select>
        </label>
        <label className="f">Estado
          <select value={a.estado} onChange={(e) => editar("estado", e.target.value as Estado)}>
            {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        {num("precio", "Precio €")}{num("m2", "Superficie m²")}
        {num("alquiler", "Alquiler €/mes", "automático")}{num("reforma", "Reforma €", "automático")}
        {num("ibi", "IBI €/año", "automático")}{num("comunidad", "Comunidad €/mes", "automático")}
      </div>
      {a.descripcion && <details className="desc"><summary>Descripción del anuncio</summary><p>{a.descripcion}</p></details>}
      <div className="acts">
        <button className="del" onClick={() => (seguro ? borrar(a.id) : setSeguro(true))}>{seguro ? "¿Seguro? Pulsa otra vez" : "Quitar de la lista"}</button>
      </div>
    </div>
  );
  if (!z || !a.precio || !a.m2) {
    return <>{cab}<p className="err">{!z ? `No tengo zona de referencia para ${a.municipio || "este municipio"}${a.provincia ? ` (${a.provincia})` : ""}. Elijan la más parecida o añádanla en Zonas.` : "Falta el precio o los m²: complétenlos abajo."}</p>{datos}</>;
  }
  const c = calcular(a, z, s, estr, fin);
  const hip = fin === "hipoteca";
  const partes: [string, number, string][] = [
    ["Precio", c.P, "var(--ink)"], ["ITP", c.itp, "var(--brown)"],
    ["Gastos compra", c.gc, "color-mix(in srgb,var(--brown) 55%,var(--bg))"],
    ["Reforma", c.ref, "var(--mag)"], ["Tenencia + venta", c.hold + c.cv, "color-mix(in srgb,var(--mag) 45%,var(--bg))"],
  ];
  const tot = partes.reduce((t, p) => t + p[1], 0);
  const mx = Math.max(tot, c.arv) || 1;
  const wf: [string, number][] = [["Alquiler estimado", c.renta], ["Vacíos", -c.vac / 12], ["IBI", -c.ibi / 12], ["Comunidad", -c.com / 12], ["Seguro", -c.seg / 12], ["Mantenimiento", -c.mant / 12], ["Gestión", -c.ges / 12]];
  if (hip) wf.push(["Cuota hipoteca", -c.cuota]);
  return (
    <>
      {cab}
      <p className="mute">{z.nombre}{a.zonaAprox ? " (referencia aproximada)" : ""} · {eur(c.P)} · {c.m2} m² · {eur(c.em2)}/m² frente a {eur(z.venta)}/m² en la zona{a.planta ? ` · planta ${a.planta}` : ""}{a.ascensor === false ? " · sin ascensor" : ""}</p>
      {(c.fl.length > 0 || c.over) && <div className="tags">{c.fl.map((f) => <span key={f} className="tag r">{f}</span>)}{c.over && <span className="tag r">Fuera de presupuesto</span>}</div>}
      <p className="verd">{c.veredicto}</p>
      <div className="figs">
        <div className="fg"><span>Puntuación ({estr})</span><b className="num" style={{ color: "var(--mag)" }}>{c.score}</b><small>de 100</small></div>
        <div className="fg"><span>Cashflow {hip ? "con hipoteca" : "al contado"}</span><b className={`num ${sgn(c.cf)}`}>{eur(c.cf)}</b><small>al mes · {pct(c.coc)} sobre lo aportado</small></div>
        <div className="fg"><span>Rentabilidad neta</span><b className="num">{pct(c.netaY)}</b><small>bruta {pct(c.brutaY)}</small></div>
        <div className="fg"><span>Beneficio flip</span><b className={`num ${sgn(c.benef)}`}>{eur(c.benef)}</b><small>margen {pct(c.margen)} · ROI {pct(c.roi, 0)}</small></div>
      </div>
      <div className="vb">
        <h3>Lo que costaría frente a lo que valdría reformado</h3>
        <div className="vl"><span>Coste total</span><div className="stk" style={{ width: `${(tot / mx) * 100}%` }}>{partes.map((p) => <i key={p[0]} title={p[0]} style={{ width: `${(p[1] / tot) * 100}%`, background: p[2] }} />)}</div><b className="num">{eur(tot)}</b></div>
        <div className="vl"><span>Venta estimada</span><div className="stk" style={{ width: `${(c.arv / mx) * 100}%` }}><i style={{ width: "100%", background: "var(--good)" }} /></div><b className="num">{eur(c.arv)}</b></div>
        <div className="leg">{partes.map((p) => <span key={p[0]}><i style={{ background: p[2] }} />{p[0]} {eur(p[1])}</span>)}</div>
        <p className="note">{hip ? `Préstamo ${eur(c.loan)}, aportan ${eur(c.eq)}.` : `Aportan ${eur(c.inv)}.`}</p>
      </div>
      <div className="wf">
        <h3>Cashflow mensual de alquiler</h3>
        <table><tbody>
          {wf.map(([k, v]) => <tr key={k}><td>{k}</td><td className={`num${v < 0 ? " mute" : ""}`}>{v < 0 ? "−" : ""}{eur(Math.abs(v))}</td></tr>)}
          <tr className="t"><td>Queda al mes</td><td className={`num ${sgn(c.cf)}`}>{eur(c.cf)}</td></tr>
        </tbody></table>
        {z.tens && <p className="note">Zona tensionada: el alquiler de un contrato nuevo puede estar limitado. Comprueben el índice de referencia.</p>}
      </div>
      <Desglose a={a} z={z} s={s} c={c} hip={hip} />
      {datos}
    </>
  );
}

type Calc = ReturnType<typeof calcular>;
const num2 = (n: number, d = 1) => n.toLocaleString("es-ES", { maximumFractionDigits: d });

function Fila({ k, how, v, t }: { k: string; how?: string; v: string; t?: boolean }) {
  return <tr className={t ? "t" : ""}><td>{k}{how && <span className="how">{how}</span>}</td><td className="num">{v}</td></tr>;
}

function Desglose({ a, z, s, c, hip }: { a: Anuncio; z: Zona; s: Supuestos; c: Calc; hip: boolean }) {
  const reformado = a.estado !== "buen_estado";
  return (
    <div className="calc">
      <details>
        <summary>De dónde sale la inversión</summary>
        <table><tbody>
          <Fila k="Precio del anuncio" how="Leído de Idealista" v={eur(c.P)} />
          <Fila k="ITP" how={`${num2(z.itp)} % del precio (${z.nombre})`} v={eur(c.itp)} />
          <Fila k="Notaría, registro, gestoría" how={`${num2(s.gastosCompra)} % del precio`} v={eur(c.gc)} />
          <Fila k="Reforma" how={a.reforma != null ? "Importe que pusieron a mano" : `${c.m2} m² × ${a.estado === "reforma_integral" ? s.refIntegral : a.estado === "actualizar" ? s.refActualizar : 0} €/m² (${ESTADOS[a.estado]})`} v={eur(c.ref)} />
          <Fila k="Inversión total" v={eur(c.inv)} t />
        </tbody></table>
      </details>
      <details>
        <summary>De dónde sale la hipoteca</summary>
        {hip ? (<>
          <table><tbody>
            <Fila k="Préstamo" how={`${num2(s.ltv)} % del precio (lo habitual para no residentes)`} v={eur(c.loan)} />
            <Fila k="Cuota mensual" how={`${num2(s.interes)} % fijo a ${s.anos} años, sistema francés`} v={eur(c.cuota)} />
            <Fila k="Dinero que ponen ustedes" how="Inversión total − préstamo (entrada + impuestos + gastos + reforma)" v={eur(c.eq)} t />
          </tbody></table>
          <p>El banco no financia impuestos, gastos ni reforma: eso sale de su bolsillo. El interés y el % de financiación son supuestos; cámbienlos en «Supuestos» cuando tengan una oferta real del banco.</p>
        </>) : <p>Está en modo «Contado»: no hay préstamo y ponen la inversión total ({eur(c.inv)}). Pulsen «Hipoteca» arriba para ver el cálculo con financiación.</p>}
      </details>
      <details>
        <summary>De dónde sale el alquiler y la rentabilidad</summary>
        <table><tbody>
          <Fila k="Alquiler estimado" how={a.alquiler ? "Importe que pusieron a mano" : `${c.m2} m² × ${num2(z.alquiler)} €/m²/mes (media de ${z.nombre})`} v={`${eur(c.renta)}/mes`} />
          <Fila k="Gastos anuales" how={`Vacíos ${s.vacio} %, mantenimiento ${s.mant} %, gestión ${s.gestion} %, IBI ${eur(c.ibi)}${a.ibi ? " (del anuncio)" : " (estimado)"}, comunidad ${eur(c.com)}${a.comunidad ? " (del anuncio)" : " (estimada)"}, seguro ${eur(c.seg)}`} v={`−${eur(c.bruto - c.noi)}`} />
          <Fila k="Ingreso neto anual" v={eur(c.noi)} />
          <Fila k="Rentabilidad neta" how="Ingreso neto ÷ inversión total" v={pct(c.netaY)} t />
          {hip && <Fila k="Retorno sobre lo aportado" how="(Ingreso neto − cuotas del año) ÷ dinero que ponen" v={pct(c.coc)} />}
        </tbody></table>
      </details>
      <details>
        <summary>De dónde sale el beneficio del flip</summary>
        <table><tbody>
          <Fila k="Valor de mercado" how={`${c.m2} m² × ${eur(z.venta)}/m² (media de ${z.nombre})`} v={eur(c.m2 * z.venta)} />
          {reformado && <Fila k="Prima por reformado" how={`+${num2(s.primaReformado)} %: un piso recién reformado se vende algo por encima de la media`} v={`+${eur(c.m2 * z.venta * s.primaReformado / 100)}`} />}
          <Fila k="Descuento de negociación" how={`−${num2(s.negociacion)} %: los portales muestran precios de oferta, no de cierre`} v={`−${eur(c.m2 * z.venta * (1 + (reformado ? s.primaReformado / 100 : 0)) * s.negociacion / 100)}`} />
          <Fila k="Precio de venta estimado" v={eur(c.arv)} t />
          <Fila k="Costes de venta" how={`${num2(s.costesVenta)} %: agencia y plusvalía municipal`} v={`−${eur(c.cv)}`} />
          <Fila k="Inversión total" how="Compra + impuestos + gastos + reforma" v={`−${eur(c.inv)}`} />
          <Fila k="Costes de tenencia" how={`${s.mesesFlip} meses de IBI, comunidad y seguro${hip ? " + intereses de la hipoteca" : ""}`} v={`−${eur(c.hold)}`} />
          <Fila k="Beneficio antes de impuestos" v={eur(c.benef)} t />
        </tbody></table>
        <p>Margen = beneficio ÷ precio de venta ({pct(c.margen)}). ROI = beneficio ÷ dinero que ponen ({pct(c.roi, 0)}). No descuenta el impuesto sobre la ganancia.</p>
      </details>
      <details>
        <summary>Cómo se calcula la puntuación</summary>
        <p>30 % según lo barato que está frente a la zona (de +5 % más caro a 30 % más barato) y 70 % según la estrategia: cashflow puntúa la rentabilidad neta entre 2 % y 7 %; flip puntúa el margen entre 0 % y 25 %. «Ambas» toma la mejor de las dos. Si hay señales de riesgo, la puntuación se reduce a la mitad.</p>
      </details>
    </div>
  );
}
