# Deals España (v1)

App personal: pegas el enlace de un anuncio de Idealista, un lector de Apify lo abre, y la app calcula cashflow, rentabilidad y margen de flip frente al mercado de su zona.

- `app/page.tsx`: la interfaz (ranking, ficha, zonas y supuestos editables; se guarda en el navegador).
- `app/api/analizar/route.ts`: recibe el enlace, llama a Apify y devuelve los datos normalizados.
- `lib/analysis.ts`: zonas de partida, supuestos, cálculo y lectura de los datos del anuncio.

## 1. Apify (5 min)

1. Crea una cuenta en https://apify.com (el plan gratuito trae crédito mensual).
2. Abre el lector `dz_omar/idealista-scraper-api` en la Store y pruébalo una vez a mano con un enlace de anuncio, para confirmar que lee bien.
3. Copia tu API token: Settings → API & Integrations.

## 2. Desplegar en Vercel

Opción A, desde GitHub:
1. Sube esta carpeta a un repo privado nuevo (`git init`, `git add .`, `git commit -m "v1"`, `git push`).
2. En vercel.com → Add New → Project → importa el repo. Vercel detecta Next.js solo.
3. En Environment Variables añade:
   - `APIFY_TOKEN` = tu token
   - `APP_PASSWORD` = una contraseña (recomendado; así nadie más gasta tu crédito)
4. Deploy.

Opción B, desde tu ordenador: en esta carpeta, `npm install` y luego `npx vercel`. Añade las variables con `npx vercel env add APIFY_TOKEN` y `npx vercel env add APP_PASSWORD`, y despliega con `npx vercel --prod`.

## 3. Probar en local (opcional)

```
cp .env.example .env.local   # y rellena APIFY_TOKEN
npm install
npm run dev                  # http://localhost:3000
```

## Si un anuncio se lee mal

Llama a la API con `?debug=1` para ver lo que devuelve Apify en bruto:

```
curl -X POST "https://TU-APP.vercel.app/api/analizar?debug=1" \
  -H "content-type: application/json" -H "x-app-key: TU_CONTRASEÑA" \
  -d '{"url":"https://www.idealista.com/inmueble/12345678/"}'
```

y ajusta `normalizar()` en `lib/analysis.ts`. Para usar otro lector de Apify, pon su id en `APIFY_ACTOR` (formato `usuario~nombre`) y adapta el cuerpo de la petición en `route.ts`.

## Siguiente fase

Supabase para guardar los anuncios compartidos entre los dos y una tarea diaria que busque anuncios nuevos por zona y avise de los mejores.
