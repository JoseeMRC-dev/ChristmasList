// Función de Vercel: recibe el enlace de una tienda y devuelve la foto del producto.
// POST /api/foto  { "enlace": "https://..." }  ->  la imagen, o { "error": "..." }
import http from 'node:http';
import https from 'node:https';
import dns from 'node:dns';
import net from 'node:net';
import zlib from 'node:zlib';

const LIMITE_PAGINA = 3_000_000;
const LIMITE_IMAGEN = 4_000_000; // Vercel no permite respuestas de más de 4,5 MB
const TIPOS_IMAGEN = /^image\/(jpeg|png|webp|gif|avif)$/;

/* ---------- Descarga segura ----------
   El enlace lo escribe cualquiera, así que nunca se conecta a redes internas. La dirección
   se comprueba al conectar, también en cada redirección. */
const internas = new net.BlockList();
for (const [ip, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16],
  ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) internas.addSubnet(ip, bits, 'ipv4');
const publicas6 = new net.BlockList();
publicas6.addSubnet('2000::', 3, 'ipv6');
const reservadas6 = new net.BlockList();
for (const [ip, bits] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16]]) reservadas6.addSubnet(ip, bits, 'ipv6');

export const esPublica = ip => net.isIPv4(ip) ? !internas.check(ip, 'ipv4')
  : net.isIPv6(ip) && publicas6.check(ip, 'ipv6') && !reservadas6.check(ip, 'ipv6');

function resolver(nombre, opciones, listo) {
  dns.lookup(nombre, { ...opciones, all: true }, (error, ips) => {
    if (error) return listo(error);
    if (!ips.length || !ips.every(x => esPublica(x.address))) return listo(new Error('Dirección no permitida'));
    if (opciones.all) listo(null, ips); else listo(null, ips[0].address, ips[0].family);
  });
}

function comprobar(url) {
  if (!/^https?:$/.test(url.protocol) || url.port || url.username || url.password) throw new Error('Enlace no permitido');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) ? !esPublica(host) : !host.includes('.')) throw new Error('Dirección no permitida');
}

async function descargar(direccion, { limite, cortar = false, acepta, senal, agente, alPasar }) {
  let url = new URL(direccion);
  for (let salto = 0; salto < 6; salto++) {
    comprobar(url);
    alPasar?.(url.href);
    const res = await new Promise((bien, mal) => {
      (url.protocol === 'https:' ? https : http).get(url, {
        lookup: resolver, agent: agente, signal: senal,
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; LinkPreview/1.0)',
          Accept: acepta, 'Accept-Language': 'es-ES,es;q=0.9,en;q=0.6', 'Accept-Encoding': 'gzip, br',
        },
      }, bien).on('error', mal);
    });
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
      res.destroy();
      url = new URL(res.headers.location, url);
      continue;
    }
    if (res.statusCode !== 200) { res.destroy(); throw new Error(`La tienda responde ${res.statusCode}`); }
    const abrir = { gzip: zlib.createGunzip, br: zlib.createBrotliDecompress }[res.headers['content-encoding']];
    const flujo = abrir ? res.pipe(abrir()) : res;
    if (abrir) res.on('error', e => flujo.destroy(e));
    const trozos = [];
    let total = 0;
    for await (const t of flujo) {
      trozos.push(t);
      total += t.length;
      if (total > limite) {
        if (!cortar) { res.destroy(); throw new Error('La imagen pesa demasiado'); }
        break; // de una página basta con el principio
      }
    }
    res.destroy();
    return { url, tipo: (res.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase(), datos: Buffer.concat(trozos) };
  }
  throw new Error('Demasiadas redirecciones');
}

/* ---------- Buscar la foto en la página ---------- */
const entidades = t => t.replace(/&amp;/g, '&').replace(/&#x2f;/gi, '/').replace(/&#0?38;/g, '&').replace(/&quot;/g, '"');

function atributos(etiqueta) {
  const a = {};
  for (const m of etiqueta.matchAll(/(?<![\w:-])([a-z][\w:-]{0,40})\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi)) {
    a[m[1].toLowerCase()] ??= entidades(m[2] ?? m[3] ?? m[4]);
  }
  return a;
}

const imagenDe = x => typeof x === 'string' ? x : Array.isArray(x) ? imagenDe(x[0]) : x?.url ?? x?.contentUrl;

function productos(nodo, fondo = 0) {
  if (!nodo || typeof nodo !== 'object' || fondo > 6) return [];
  if (Array.isArray(nodo)) return nodo.flatMap(x => productos(x, fondo + 1));
  const propio = [nodo['@type']].flat().some(t => /^(Product|ProductGroup|Book)$/.test(t)) ? [imagenDe(nodo.image)] : [];
  return [...propio, ...['@graph', 'mainEntity', 'hasVariant', 'itemListElement'].flatMap(k => productos(nodo[k], fondo + 1))];
}

export function candidatas(html, base) {
  const halladas = [];
  // La página la escribe cualquiera: cada búsqueda la recorre una sola vez, para que no pueda atascar la función
  for (const m of html.matchAll(/<script\b[^<>]*>/gi)) {
    if (!/application\/ld\+json/i.test(m[0])) continue;
    const inicio = m.index + m[0].length, fin = html.indexOf('</script', inicio);
    if (fin < 0) break;
    try { halladas.push(...productos(JSON.parse(html.slice(inicio, fin).trim()))); } catch { /* datos mal escritos */ }
  }
  // Amazon no publica etiquetas estándar
  const amazon = html.match(/data-old-hires="(https:[^"]+)"/)?.[1] ?? html.match(/"(?:hiRes|large)":"(https:[^"]+)"/)?.[1];
  if (amazon) halladas.push(entidades(amazon));
  const metas = {};
  for (const [etiqueta] of html.matchAll(/<(?:meta|link|img)\b[^<>]*>/gi)) {
    const a = atributos(etiqueta);
    const clave = (a.property ?? a.name ?? a.itemprop ?? a.rel ?? '').toLowerCase();
    metas[clave] ??= a.content ?? a.href ?? a.src;
  }
  halladas.push(...['og:image:secure_url', 'og:image', 'og:image:url', 'twitter:image', 'twitter:image:src', 'image', 'image_src'].map(k => metas[k]));
  const unicas = new Set();
  for (const h of halladas) {
    if (typeof h !== 'string' || !h.trim()) continue;
    try { unicas.add(new URL(h.trim(), base).href); } catch { /* dirección mal escrita */ }
  }
  return [...unicas].slice(0, 4);
}

export async function buscarFoto(enlace, opciones = {}) {
  const senal = AbortSignal.timeout(15000);
  const traer = async u => {
    const r = await descargar(u, { limite: LIMITE_IMAGEN, acepta: 'image/webp,image/jpeg,image/png,image/*;q=0.8', senal, ...opciones });
    if (!TIPOS_IMAGEN.test(r.tipo) || r.datos.length < 1000) throw new Error('No es una foto');
    return r;
  };
  let lista = [];
  let fallo = 'La página no indica ninguna foto';
  let final = enlace;
  // La página de Amazon para móviles no lleva la foto: se pide la normal
  const pagina = new URL(enlace);
  if (/(^|\.)amazon\./.test(pagina.hostname)) pagina.pathname = pagina.pathname.replace(/^\/gp\/aw\/d\//, '/dp/');
  try {
    const p = await descargar(pagina.href, { alPasar: u => { final = u; }, limite: LIMITE_PAGINA, cortar: true, acepta: 'text/html,application/xhtml+xml,image/*;q=0.8', senal, ...opciones });
    if (p.tipo.startsWith('image/')) lista = [final];
    else lista = candidatas(p.datos.toString('utf8'), p.url);
  } catch (e) { fallo = e.message; }
  // Si Amazon no deja leer la página, muchos productos tienen la foto en una dirección fija
  const asin = /(^|\.)amazon\./.test(new URL(final).hostname) && final.match(/\/(?:dp|gp\/product|gp\/aw\/d)\/([A-Z0-9]{10})(?=[/?#]|$)/i)?.[1].toUpperCase();
  if (asin) lista.push(`https://images-na.ssl-images-amazon.com/images/P/${asin}.01._SCLZZZZZZZ_.jpg`);
  // Libros: el ISBN suele ir en el enlace, y Open Library ofrece las portadas para usarlas así
  const isbn = final.match(/(?<!\d)97[89]\d{10}(?!\d)/)?.[0];
  const suma = [...(isbn ?? '1')].reduce((t, c, i) => t + c * (i % 2 ? 3 : 1), 0);
  if (isbn && suma % 10 === 0) lista.push(`https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`);
  for (const u of lista) {
    try { return await traer(u); } catch (e) { fallo = e.message; }
  }
  throw new Error(fallo);
}

const error = (estado, texto) => Response.json({ error: texto }, { status: estado });

// Tope por conexión. La cuenta vive en la memoria de cada instancia, así que es aproximado
const POR_MINUTO = 20;
let minuto = 0, pedidas = new Map();
export function demasiadas(ip, ahora = Date.now()) {
  const m = Math.floor(ahora / 60000);
  if (m !== minuto) { minuto = m; pedidas = new Map(); }
  const n = (pedidas.get(ip) ?? 0) + 1;
  pedidas.set(ip, n);
  return n > POR_MINUTO;
}

export async function POST(peticion) {
  // Solo para esta web: que no se use como servicio de descargas desde otras páginas
  const origen = peticion.headers.get('origin');
  const host = peticion.headers.get('x-forwarded-host') ?? peticion.headers.get('host');
  if (!origen || !URL.canParse(origen) || new URL(origen).host !== host) return error(403, 'No permitido');
  if (demasiadas(peticion.headers.get('x-real-ip') ?? '')) return error(429, 'Demasiadas peticiones');
  let enlace;
  try { ({ enlace } = await peticion.json()); } catch { /* se rechaza abajo */ }
  if (typeof enlace !== 'string' || enlace.length > 2000 || !URL.canParse(enlace)) return error(400, 'Enlace no válido');
  try {
    const foto = await buscarFoto(enlace);
    return new Response(foto.datos, {
      headers: { 'Content-Type': foto.tipo, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'", 'Cache-Control': 'no-store' },
    });
  } catch (e) {
    console.warn('foto', new URL(enlace).hostname, e.message);
    return error(422, 'No se ha encontrado la foto');
  }
}
