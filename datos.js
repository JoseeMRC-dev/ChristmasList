import { SUPABASE_URL, SUPABASE_CLAVE } from './config.js';

const MENSAJES = {
  NO_EXISTE: 'No encontramos ninguna lista con ese código. Revisa que esté completo.',
  LIMITE_LISTAS: 'Ya tienes el máximo de listas gratis. Para crear otra, borra antes una que no uses.',
  DEMASIADO_USO: 'Se han hecho muchos cambios desde tu conexión. Espera un rato y vuelve a intentarlo.',
  LISTA_LLENA: 'Esta lista ya tiene 60 regalos, que es el máximo.',
  REGALO_NO_EXISTE: 'Ese regalo ya no está en la lista. Recarga la página.',
};

async function llamar(funcion, datos) {
  if (!SUPABASE_URL || !SUPABASE_CLAVE) {
    throw new Error('Falta conectar la base de datos: rellena config.js con los datos de Supabase.');
  }
  let r;
  try {
    r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${funcion}`, {
      method: 'POST',
      headers: { apikey: SUPABASE_CLAVE, 'Content-Type': 'application/json' },
      body: JSON.stringify(datos),
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new Error('No hay conexión con el servidor. Comprueba tu internet y vuelve a intentarlo.');
  }
  const texto = await r.text();
  let cuerpo = null;
  try { cuerpo = texto ? JSON.parse(texto) : null; } catch { /* respuesta que no es JSON */ }
  if (!r.ok) {
    console.error(funcion, r.status, cuerpo);
    throw new Error(MENSAJES[cuerpo?.message] ?? 'No se ha podido completar. Vuelve a intentarlo en un momento.');
  }
  return cuerpo;
}

export const crearLista = (tipo, nombre, creador) => llamar('crear_lista', { p_tipo: tipo, p_nombre: nombre, p_creador: creador });
export const verLista = codigo => llamar('ver_lista', { p_codigo: codigo });
export const abrirLista = codigo => llamar('abrir_lista', { p_codigo: codigo });
export const cambiarNombre = (codigo, nombre) => llamar('cambiar_nombre', { p_codigo: codigo, p_nombre: nombre });
export const borrarLista = codigo => llamar('borrar_lista', { p_codigo: codigo });
export const borrarRegalo = (codigo, id) => llamar('borrar_regalo', { p_codigo: codigo, p_id: id });
export const guardarRegalo = (codigo, { id = null, nombre, enlace, foto, detalles }) =>
  llamar('guardar_regalo', { p_codigo: codigo, p_id: id, p_nombre: nombre, p_enlace: enlace, p_foto: foto, p_detalles: detalles });

// Envía al correo indicado los enlaces de la lista
export async function enviarCorreo(codigo, para) {
  const permiso = await llamar('pedir_correo', { p_codigo: codigo });
  const r = await fetch('/api/correo', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ codigo, permiso, para }), signal: AbortSignal.timeout(20000),
  });
  if (r.status === 400) throw new Error('Esa dirección de correo no es válida.');
  if (!r.ok) throw new Error('Ahora mismo no se puede enviar.');
}

// Pide a nuestro servidor la foto del producto. Devuelve la imagen, o null si la tienda no la da.
// Si lo que falla es la conexión o nuestro servidor, da error, para no culpar a la tienda.
export async function fotoDeTienda(enlace, senal) {
  const control = new AbortController(); // AbortSignal.any no existe en navegadores de hace pocos años
  const cancelar = () => control.abort();
  const reloj = setTimeout(cancelar, 20000);
  senal.addEventListener('abort', cancelar);
  try {
    const r = await fetch('/api/foto', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enlace }), signal: control.signal,
    });
    if (r.ok && r.headers.get('content-type')?.startsWith('image/')) return await r.blob();
    if (r.status === 422) return null;
    throw new Error(`foto: ${r.status}`);
  } finally {
    clearTimeout(reloj);
    senal.removeEventListener('abort', cancelar);
  }
}
