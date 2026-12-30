// Función de Vercel: envía a una persona los enlaces de su lista, desde soporte@starwished.com.
// POST /api/correo  { "codigo": edición, "permiso": uuid, "para": "ana@ejemplo.com" }
// El permiso lo da la base de datos (pedir_correo), que es la que cuenta y limita los envíos.
// Necesita la variable RESEND_API_KEY en Vercel. La dirección no se guarda.
const WEB = 'https://www.starwished.com';
const SOPORTE = 'soporte@starwished.com';
// Los mismos datos públicos que config.js
const SUPABASE_URL = 'https://sgjeizsrydakyhsssjfp.supabase.co';
const SUPABASE_CLAVE = 'sb_publishable_l1PhdfTw_0OHk1S43Cd69g_89Hm_X4q';

const seguro = t => t.replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const bonito = codigo => codigo.match(/.{1,5}/g).join('-');

export function redactar({ tipo, nombre, codigo }, edicion) {
  // Un nombre con pinta de enlace se omite: serviría para colar publicidad en nuestros correos
  const quien = /[:/@]|\S\.\S/.test(nombre) ? '' : nombre;
  const reyes = tipo === 'reyes';
  const titulo = reyes ? `La carta${quien && ` de ${quien}`} a los Reyes Magos` : `La lista de deseos${quien && ` de ${quien}`}`;
  const editar = `${WEB}/#/editar/${edicion}`, ver = `${WEB}/#/ver/${codigo}`;
  const letra = "font-family:Onest,'Segoe UI',Helvetica,Arial,sans-serif";
  const bloque = (texto, explica, url, boton, c, fondo, color) => `
<tr><td style="padding:0 28px 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#1d1140;border-radius:20px"><tr><td style="padding:24px;${letra}">
<p style="margin:0 0 6px;font-size:18px;line-height:1.3;font-weight:700;color:#ffffff">${texto}</p>
<p style="margin:0 0 18px;font-size:15px;line-height:1.5;color:#d9d2ea">${explica}</p>
<table role="presentation" cellpadding="0" cellspacing="0" width="100%"><tr><td align="center" bgcolor="${fondo}" style="border-radius:999px"><a href="${url}" style="display:block;padding:14px 20px;${letra};font-size:16px;font-weight:700;color:${color};text-decoration:none">${boton}</a></td></tr></table>
<p style="margin:16px 0 0;font-size:14px;line-height:1.5;color:#d9d2ea">Código: <strong style="color:#4ade80;letter-spacing:.04em">${bonito(c)}</strong></p>
</td></tr></table></td></tr>`;
  const html = `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>Los enlaces de tu lista</title></head>
<body style="margin:0;padding:0;background:#0b0620">
<div style="display:none;max-height:0;overflow:hidden">Guarda este correo: con él podrás editar tu lista desde cualquier dispositivo.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#0b0620"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#12092b" style="max-width:560px;border-radius:28px;overflow:hidden">
<tr><td><img src="${WEB}/img/correo-${reyes ? 'reyes' : 'deseos'}.jpg" width="560" alt="Starwished" style="display:block;width:100%;height:auto;border:0;${letra};font-size:28px;font-weight:700;color:#ffffff"></td></tr>
<tr><td align="center" style="padding:28px 28px 24px;${letra}">
<h1 style="margin:0 0 10px;font-size:26px;line-height:1.2;font-weight:700;color:#ffffff">${seguro(titulo)}</h1>
<p style="margin:0;font-size:16px;line-height:1.5;color:#d9d2ea">Aquí tienes tus dos enlaces. Guarda este correo para no perderlos.</p>
</td></tr>${bloque('Para editar tu lista', 'Este enlace es solo para ti. Quien lo tenga puede cambiar o borrar tu lista, así que no reenvíes este correo.', editar, 'Editar mi lista', edicion, '#4ade80', '#0b0620')}${bloque('Para compartirla', 'Envía este otro a tu familia y amigos. Pueden verla, pero no cambiarla.', ver, 'Ver mi lista', codigo, '#3a2a6b', '#ffffff')}
<tr><td align="center" style="padding:8px 28px 32px;${letra};font-size:13px;line-height:1.6;color:#b3a8cf">
Has recibido este correo porque alguien escribió tu dirección en <a href="${WEB}" style="color:#d8b4fe">starwished.com</a> para guardar los enlaces de su lista. Si no has sido tú, puedes borrarlo. No te enviaremos nada más.<br><br>¿Necesitas ayuda? <a href="mailto:${SOPORTE}" style="color:#d8b4fe">${SOPORTE}</a>
</td></tr></table></td></tr></table></body></html>`;
  const text = `${titulo}

PARA EDITAR TU LISTA (solo para ti)
${editar}
Código: ${bonito(edicion)}
Quien tenga este enlace puede cambiar o borrar tu lista: no reenvíes este correo.

PARA COMPARTIRLA
${ver}
Código: ${bonito(codigo)}

Has recibido este correo porque alguien escribió tu dirección en starwished.com para guardar los enlaces de su lista. Si no has sido tú, puedes borrarlo. No te enviaremos nada más.
Ayuda: ${SOPORTE}`;
  return { subject: reyes ? 'Los enlaces de tu carta a los Reyes Magos' : 'Los enlaces de tu lista de deseos', html, text };
}

const error = (estado, texto) => Response.json({ error: texto }, { status: estado });

export async function POST(peticion) {
  const origen = peticion.headers.get('origin');
  const host = peticion.headers.get('x-forwarded-host') ?? peticion.headers.get('host');
  if (!origen || !URL.canParse(origen) || new URL(origen).host !== host) return error(403, 'No permitido');
  const clave = process.env.RESEND_API_KEY;
  if (!clave) return error(503, 'Envío sin configurar');
  let codigo, permiso, para;
  try { ({ codigo, permiso, para } = await peticion.json()); } catch { /* se rechaza abajo */ }
  if (typeof para !== 'string' || para.length > 254 || !/^[^\s@<>,;:"()[\]\\]+@[^\s@<>,;:"()[\]\\]+\.[a-z0-9-]{2,}$/i.test(para)) return error(400, 'Correo no válido');
  if (typeof codigo !== 'string' || !/^[A-Z0-9]{20}$/.test(codigo) || typeof permiso !== 'string') return error(400, 'Datos no válidos');
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/usar_correo`, {
      method: 'POST', headers: { apikey: SUPABASE_CLAVE, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_codigo: codigo, p_permiso: permiso }), signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return error(429, 'Envío no autorizado');
    const envio = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: `Starwished <${SOPORTE}>`, to: [para], reply_to: SOPORTE, ...redactar(await r.json(), codigo) }),
      signal: AbortSignal.timeout(8000),
    });
    if (!envio.ok) { console.error('correo', envio.status, (await envio.json().catch(() => null))?.name); return error(502, 'No se ha podido enviar'); }
    return Response.json({ enviado: true });
  } catch (e) {
    console.error('correo', e.name);
    return error(502, 'No se ha podido enviar');
  }
}
