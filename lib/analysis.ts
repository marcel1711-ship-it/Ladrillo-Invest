// Lógica de análisis compartida (navegador y servidor).

export type Estado = "buen_estado" | "actualizar" | "reforma_integral";

export interface Zona {
  id: string;
  nombre: string;
  itp: number; // %
  venta: number; // €/m² precio de oferta
  alquiler: number; // €/m²/mes
  tens: boolean; // zona tensionada
  fuente: string;
}

export interface Supuestos {
  presupuesto: number;
  gastosCompra: number;
  ltv: number;
  interes: number;
  anos: number;
  vacio: number;
  mant: number;
  gestion: number;
  seguro: number;
  ibiPct: number;
  comunidad: number;
  refActualizar: number;
  refIntegral: number;
  negociacion: number;
  primaReformado: number;
  costesVenta: number;
  mesesFlip: number;
}

export interface Anuncio {
  id: string;
  url: string;
  titulo: string;
  zona: string | null;
  zonaAprox?: boolean;
  municipio?: string;
  provincia?: string;
  barrio?: string;
  precio: number | null;
  m2: number | null;
  hab?: number | null;
  banos?: number | null;
  planta?: string | null;
  ascensor?: boolean | null;
  estado: Estado;
  ibi?: number | null;
  comunidad?: number | null;
  alquiler?: number | null; // override €/mes
  reforma?: number | null; // override €
  descripcion?: string;
  foto?: string | null;
  operacion?: string | null;
  leidoEn?: string;
}

export const ZONAS_DEF: Zona[] = [
  { id: "mad-cap", nombre: "Madrid capital", itp: 6, venta: 6458, alquiler: 23.5, tens: false, fuente: "idealista: venta 3T 2026, alquiler nov 2026" },
  { id: "mad-alr", nombre: "Madrid alrededores", itp: 6, venta: 3786, alquiler: 17, tens: false, fuente: "Gloval área metropolitana 3T 2026; alquiler estimado" },
  { id: "bcn-cap", nombre: "Barcelona capital", itp: 10, venta: 5462, alquiler: 20.4, tens: true, fuente: "idealista: venta 3T 2026, alquiler nov 2026" },
  { id: "bcn-alr", nombre: "Barcelona alrededores", itp: 10, venta: 3347, alquiler: 17.3, tens: true, fuente: "Gloval área metropolitana 3T; alquiler provincia nov 2026" },
  { id: "coruna", nombre: "A Coruña", itp: 8, venta: 3260, alquiler: 11.1, tens: false, fuente: "idealista: venta jul 2026, alquiler jun 2026" },
  { id: "vigo", nombre: "Vigo", itp: 8, venta: 2358, alquiler: 9.4, tens: false, fuente: "OCU feb 2026: actualizar" },
];

export const SUPUESTOS_DEF: Supuestos = {
  presupuesto: 250000, gastosCompra: 1.5, ltv: 60, interes: 3.5, anos: 25,
  vacio: 5, mant: 5, gestion: 8, seguro: 300, ibiPct: 0.25, comunidad: 60,
  refActualizar: 400, refIntegral: 900, negociacion: 8, primaReformado: 5,
  costesVenta: 4, mesesFlip: 9,
};

export const SUPUESTOS_LBL: [keyof Supuestos, string][] = [
  ["presupuesto", "Presupuesto máx. de compra €"],
  ["gastosCompra", "Notaría, registro, gestoría %"],
  ["ltv", "Financiación hipoteca % del precio"],
  ["interes", "Interés hipoteca %"],
  ["anos", "Plazo hipoteca años"],
  ["vacio", "Vacíos % del alquiler"],
  ["mant", "Mantenimiento % del alquiler"],
  ["gestion", "Gestión a distancia % del alquiler"],
  ["seguro", "Seguro €/año"],
  ["ibiPct", "IBI si no consta, % del precio"],
  ["comunidad", "Comunidad si no consta €/mes"],
  ["refActualizar", "Reforma «actualizar» €/m²"],
  ["refIntegral", "Reforma integral €/m²"],
  ["negociacion", "Descuento oferta→cierre %"],
  ["primaReformado", "Prima por reformado %"],
  ["costesVenta", "Costes de venta (agencia, plusvalía) %"],
  ["mesesFlip", "Meses de obra + venta"],
];

export const ESTADOS: Record<Estado, string> = {
  buen_estado: "Buen estado",
  actualizar: "Para actualizar",
  reforma_integral: "Reforma integral",
};

const BANDERAS: [RegExp, string][] = [
  [/ocupad|okupa/, "Ocupado"],
  [/nuda propiedad/, "Nuda propiedad"],
  [/sin posesi/, "Sin posesión"],
  [/subasta/, "Subasta"],
  [/cesi[oó]n de remate/, "Cesión de remate"],
  [/inquilino|alquilad[oa] actualmente|con renta antigua|renta antigua/, "Con inquilino"],
  [/usufructo/, "Usufructo"],
  [/proindiviso/, "Proindiviso"],
  [/sin c[ée]dula|sin habitabilidad/, "Sin cédula de habitabilidad"],
  [/derrama/, "Derrama pendiente"],
];

export function banderas(a: Anuncio): string[] {
  const t = (a.descripcion || "").toLowerCase();
  const out = new Set<string>();
  for (const [re, lbl] of BANDERAS) if (re.test(t)) out.add(lbl);
  const piso = parseInt(String(a.planta ?? ""), 10);
  if (a.ascensor === false && piso >= 3) out.add("Sin ascensor en planta alta");
  if (a.operacion && a.operacion !== "sale") out.add("No es una venta");
  return [...out];
}

export type Estrategia = "ambas" | "cashflow" | "flip";
export type Financiacion = "hipoteca" | "contado";

const clamp = (x: number) => Math.max(0, Math.min(1, x));

export function calcular(a: Anuncio, z: Zona, s: Supuestos, estr: Estrategia, fin: Financiacion) {
  const P = a.precio || 0;
  const m2 = a.m2 || 1;
  const itp = (P * z.itp) / 100;
  const gc = (P * s.gastosCompra) / 100;
  const ref = a.reforma != null ? a.reforma
    : m2 * (a.estado === "reforma_integral" ? s.refIntegral : a.estado === "actualizar" ? s.refActualizar : 0);
  const inv = P + itp + gc + ref;
  const em2 = P / m2;
  const disc = 1 - em2 / z.venta;
  const renta = a.alquiler || m2 * z.alquiler;
  const bruto = renta * 12;
  const ibi = a.ibi || (P * s.ibiPct) / 100;
  const com = (a.comunidad || s.comunidad) * 12;
  const seg = s.seguro;
  const vac = (bruto * s.vacio) / 100;
  const mant = (bruto * s.mant) / 100;
  const ges = (bruto * s.gestion) / 100;
  const noi = bruto - vac - ibi - com - seg - mant - ges;
  const loan = fin === "hipoteca" ? (P * s.ltv) / 100 : 0;
  const r = s.interes / 1200;
  const n = s.anos * 12;
  const cuota = loan ? (r ? (loan * r) / (1 - (1 + r) ** -n) : loan / n) : 0;
  const eq = inv - loan;
  const cf = (noi - cuota * 12) / 12;
  const coc = (noi - cuota * 12) / eq;
  const brutaY = bruto / inv;
  const netaY = noi / inv;
  const arv = m2 * z.venta * (1 + (a.estado === "buen_estado" ? 0 : s.primaReformado / 100)) * (1 - s.negociacion / 100);
  const cv = (arv * s.costesVenta) / 100;
  const hold = s.mesesFlip * ((ibi + com + seg) / 12 + (loan * s.interes) / 1200);
  const benef = arv - cv - inv - hold;
  const margen = benef / arv;
  const roi = benef / eq;
  const fl = banderas(a);
  const sD = clamp((disc + 0.05) / 0.35);
  const sC = clamp((netaY - 0.02) / 0.05);
  const sF = clamp(margen / 0.25);
  const sc = { cashflow: 0.7 * sC + 0.3 * sD, flip: 0.7 * sF + 0.3 * sD, ambas: 0 };
  sc.ambas = Math.max(sc.cashflow, sc.flip);
  const score = Math.round(sc[estr] * (fl.length ? 0.5 : 1) * 100);
  const veredicto = fl.length ? "Revisar riesgos antes de nada"
    : score >= 70 ? "Muy interesante" : score >= 50 ? "Merece una visita" : score >= 30 ? "Justo, solo negociando" : "No compensa a este precio";
  return { P, m2, itp, gc, ref, inv, em2, disc, renta, bruto, ibi, com, seg, vac, mant, ges, noi, loan, cuota, eq, cf, coc, brutaY, netaY, arv, cv, hold, benef, margen, roi, fl, score, veredicto, over: P > s.presupuesto };
}

// ---------- Normalización del resultado del lector (Apify) ----------

const pick = (...v: unknown[]) => v.find((x) => x !== undefined && x !== null && x !== "");

export function aNumero(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  let s = v.trim().replace(/[€\s]/g, "");
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s) || s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}

const sinAcentos = (s: unknown) =>
  String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export function zonaPara(municipio?: string, provincia?: string): { id: string | null; aprox: boolean } {
  const m = sinAcentos(municipio);
  const p = sinAcentos(provincia);
  if (p.includes("madrid") || m === "madrid") return { id: m === "madrid" ? "mad-cap" : "mad-alr", aprox: false };
  if (p.includes("barcelona") || m === "barcelona") return { id: m === "barcelona" ? "bcn-cap" : "bcn-alr", aprox: false };
  if (m.includes("coruna")) return { id: "coruna", aprox: false };
  if (m === "vigo") return { id: "vigo", aprox: false };
  if (p.includes("pontevedra")) return { id: "vigo", aprox: true };
  if (p.includes("coruna") || p.includes("lugo") || p.includes("ourense")) return { id: "coruna", aprox: true };
  return { id: null, aprox: false };
}

function estadoDe(raw: unknown, desc: string): Estado {
  const r = sinAcentos(raw);
  const d = sinAcentos(desc);
  if (r === "renew" || /a reformar|para reformar|reforma integral|necesita reforma/.test(d)) return "reforma_integral";
  if (/actualizar|reforma parcial|para modernizar/.test(d)) return "actualizar";
  return "buen_estado";
}

function deTexto(desc: string, palabra: RegExp): number | null {
  const m = desc.match(palabra);
  return m ? aNumero(m[1]) : null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function normalizar(it: any, url: string): Anuncio {
  const mc = it?.moreCharacteristics || it?.characteristics || {};
  const ub = it?.ubication || it?.location || {};
  const desc = String(pick(it?.propertyComment, it?.comments?.[0]?.propertyComment, it?.description, it?.comment, it?.translatedComment) ?? "");
  const municipio = pick(ub.administrativeAreaLevel2, ub.municipality, it?.municipality, ub.locationName) as string | undefined;
  const provincia = pick(ub.administrativeAreaLevel1, ub.province, it?.province) as string | undefined;
  const barrio = pick(ub.administrativeAreaLevel4, ub.administrativeAreaLevel3, it?.neighborhood, it?.district) as string | undefined;
  const hab = aNumero(pick(mc.roomNumber, it?.rooms));
  const tipo = String(pick(it?.extendedPropertyType, it?.propertyType, "vivienda"));
  const tipoEs: Record<string, string> = { flat: "Piso", chalet: "Chalet", duplex: "Dúplex", penthouse: "Ático", studio: "Estudio", house: "Casa", countryHouse: "Casa rústica" };
  const z = zonaPara(municipio, provincia);
  const imgs = it?.multimedia?.images || it?.images || [];
  const foto = pick(imgs?.[0]?.url, typeof imgs?.[0] === "string" ? imgs[0] : undefined, it?.thumbnail) as string | undefined;
  const lugar = [barrio, municipio].filter(Boolean).join(", ");
  return {
    id: String(pick(it?.adid, it?.propertyCode, Date.now())),
    url,
    titulo: `${tipoEs[tipo] || tipo}${hab ? ` ${hab} hab.` : ""}${lugar ? `, ${lugar}` : ""}`,
    zona: z.id,
    zonaAprox: z.aprox,
    municipio, provincia, barrio,
    precio: aNumero(pick(it?.price, it?.priceInfo?.amount, it?.priceInfo?.price?.amount)),
    m2: aNumero(pick(mc.constructedArea, it?.size, it?.constructedArea, mc.usableArea)),
    hab,
    banos: aNumero(pick(mc.bathNumber, it?.bathrooms)),
    planta: (pick(it?.floor, mc.floor, ub.floor) as string | undefined) ?? null,
    ascensor: (pick(mc.lift, it?.hasLift) as boolean | undefined) ?? null,
    estado: estadoDe(pick(mc.status, it?.propertyStatus), desc),
    ibi: deTexto(desc, /ibi[^\d]{0,25}(\d[\d.,]*)\s*(?:€|eur)/i),
    comunidad: aNumero(pick(it?.communityCosts, mc.communityCosts, it?.communityFees)) ?? deTexto(desc, /comunidad[^\d]{0,25}(\d[\d.,]*)\s*(?:€|eur)/i),
    descripcion: desc,
    foto: foto && /^https:\/\//.test(foto) ? foto : null,
    operacion: (pick(it?.operation) as string | undefined) ?? null,
    leidoEn: new Date().toISOString(),
  };
}
