import { NextResponse } from "next/server";
import { normalizar } from "@/lib/analysis";

export const runtime = "nodejs";
export const maxDuration = 60;

const URL_OK = /^https:\/\/(www\.|m\.)?idealista\.com\/(\w{2}\/)?inmueble\/\d+/i;

export async function POST(req: Request) {
  const clave = process.env.APP_PASSWORD;
  if (clave && req.headers.get("x-app-key") !== clave) {
    return NextResponse.json({ error: "Contraseña incorrecta." }, { status: 401 });
  }

  let url = "";
  try {
    ({ url } = await req.json());
  } catch {
    return NextResponse.json({ error: "Petición no válida." }, { status: 400 });
  }
  url = String(url || "").trim().split("?")[0];
  if (!URL_OK.test(url)) {
    return NextResponse.json(
      { error: "Pega el enlace de un anuncio concreto de Idealista (https://www.idealista.com/inmueble/123456/)." },
      { status: 400 },
    );
  }

  const token = process.env.APIFY_TOKEN;
  if (!token) {
    return NextResponse.json({ error: "Falta APIFY_TOKEN en las variables de entorno de Vercel." }, { status: 500 });
  }
  const actor = process.env.APIFY_ACTOR || "dz_omar~idealista-scraper-api";

  try {
    const r = await fetch(
      `https://api.apify.com/v2/acts/${actor}/run-sync-get-dataset-items?timeout=55&format=json`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ Property_urls: [{ url }], detailMode: true, desiredResults: 10 }),
        signal: AbortSignal.timeout(58000),
      },
    );
    if (!r.ok) {
      const txt = (await r.text()).slice(0, 300);
      return NextResponse.json({ error: `El lector respondió ${r.status}. ${txt}` }, { status: 502 });
    }
    const items = await r.json();
    const it = Array.isArray(items) ? items.find((x) => x && (x.price || x.priceInfo)) ?? items[0] : null;
    if (!it || it.status === "removed" || it.status === "error") {
      return NextResponse.json({ error: "No se encontró el anuncio (¿lo han retirado?)." }, { status: 404 });
    }
    const anuncio = normalizar(it, url);
    const debug = new URL(req.url).searchParams.get("debug") === "1";
    return NextResponse.json(debug ? { anuncio, raw: it } : { anuncio });
  } catch (e) {
    const msg = e instanceof Error && e.name === "TimeoutError" ? "El lector tardó demasiado; prueba otra vez." : "No se pudo leer el anuncio.";
    return NextResponse.json({ error: msg }, { status: 504 });
  }
}
