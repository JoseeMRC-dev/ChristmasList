import * as api from './datos.js';
import { condiciones, privacidad } from './legal.js';

const $ = s => document.querySelector(s);
const main = $('main');
const SIN_FOTO = 'img/regalo.svg';

/* ---------- Utilidades ---------- */

// Crea elementos. El texto entra siempre como texto, nunca como HTML.
function h(etiqueta, atributos = {}, ...hijos) {
  const e = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(atributos)) {
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, '');
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...hijos.flat().filter(x => x != null && x !== false));
  return e;
}

const limpiar = codigo => codigo.toUpperCase().replace(/[^A-Z0-9]/g, '');
const bonito = codigo => codigo.match(/.{1,5}/g).join('-');
const enlaceA = ruta => `${location.origin}${location.pathname}#/${ruta}`;

// Acepta "tienda.com/x", o el texto con enlace que copian algunas apps al compartir.
function leerEnlace(texto) {
  const t = texto.trim();
  if (!t) return '';
  const candidato = t.match(/https?:\/\/\S+/i)?.[0] ?? (/^\S+\.\S+$/.test(t) ? `https://${t}` : null);
  try {
    const u = new URL(candidato);
    return /^https?:$/.test(u.protocol) && u.hostname.includes('.') ? u.href : null;
  } catch { return null; }
}

let relojAviso;
function avisar(texto) {
  const a = $('#aviso');
  a.textContent = texto;
  a.classList.add('ver');
  clearTimeout(relojAviso);
  relojAviso = setTimeout(() => a.classList.remove('ver'), 3500);
}

async function copiar(texto, campo) {
  try {
    await navigator.clipboard.writeText(texto);
    avisar('Enlace copiado');
  } catch {
    campo.select();
    avisar('Mantén pulsado el enlace para copiarlo');
  }
}

// Bloquea el formulario mientras trabaja y enseña el error dentro de él.
function alEnviar(tarea) {
  return async ev => {
    ev.preventDefault();
    const form = ev.currentTarget;
    const boton = form.querySelector('[type=submit]');
    const error = form.querySelector('.error');
    if (boton.disabled) return;
    error.textContent = '';
    boton.disabled = true;
    boton.classList.add('ocupado');
    try { await tarea(form); }
    catch (e) { error.textContent = e.message; }
    finally { boton.disabled = false; boton.classList.remove('ocupado'); }
  };
}
const huecoError = () => h('p', { class: 'error', role: 'alert' });

function dialogo(titulo, ...contenido) {
  const d = h('dialog', { 'aria-label': titulo },
    h('div', { class: 'cab' }, h('h2', {}, titulo),
      h('button', { type: 'button', class: 'cerrar', 'aria-label': 'Cerrar', onclick: () => d.close() }, '×')),
    ...contenido);
  d.addEventListener('close', () => d.remove());
  document.body.append(d);
  d.showModal();
  return d;
}

/* Listas creadas o abiertas para editar en este navegador */
const recuerdo = {
  leer() {
    try { const x = JSON.parse(localStorage.getItem('mis-listas')); return Array.isArray(x) ? x : []; } catch { return []; }
  },
  escribir(x) { try { localStorage.setItem('mis-listas', JSON.stringify(x)); } catch { /* modo privado */ } },
  guardar(l) { this.escribir([l, ...this.leer().filter(x => x.codigo !== l.codigo)]); },
  olvidar(codigo) { this.escribir(this.leer().filter(x => x.codigo !== codigo)); },
};

/* ---------- Cabecera ---------- */

/* Reyes Magos: todo sale de la fecha del dispositivo, así que cambia solo cada año.
   - La cuenta atrás apunta siempre al próximo 6 de enero a las 00:00.
   - El año de la lista es el de esa Navidad (la de los Reyes del 6 de enero de 2027 es 2026)
     y pasa al siguiente el 7 de enero. */
function reyes(ahora = new Date()) {
  const a = ahora.getFullYear(), m = ahora.getMonth(), d = ahora.getDate();
  const enEnero = n => m === 0 && d === n;
  const antes = m === 0 && d < 6;
  const llegada = antes ? a : a + 1;
  // Se resta con la hora del reloj para que los cambios de hora no descuadren las horas
  const reloj = Date.UTC(a, m, d, ahora.getHours(), ahora.getMinutes(), ahora.getSeconds());
  const s = (Date.UTC(llegada, 0, 6) - reloj) / 1000;
  return {
    llegada,
    lista: antes || enEnero(6) ? a - 1 : a,
    frase: enEnero(6) ? '¡Hoy es el día de Reyes! Para los próximos faltan'
      : enEnero(5) ? '¡Los Reyes llegan esta noche!' : 'Los Reyes Magos llegan en',
    partes: [[Math.floor(s / 86400), 'día', 'días'], [Math.floor(s / 3600) % 24, 'hora', 'horas'],
      [Math.floor(s / 60) % 60, 'minuto', 'minutos'], [s % 60, 'segundo', 'segundos']],
  };
}

const poner = (e, texto) => { if (e.textContent !== texto) e.textContent = texto; };
let latido;

function cuentaAtras(alCambiarDeAño) {
  const frase = h('p', { class: 'frase' });
  const fecha = h('p', { class: 'fecha' });
  const cajas = [0, 1, 2, 3].map(() => h('div', {}, h('strong'), h('span')));
  $('#cuenta').replaceChildren(frase, h('div', { class: 'reloj', role: 'timer', 'aria-label': 'Cuenta atrás hasta el día de Reyes' }, cajas), fecha);
  let lista = reyes().lista;
  const latir = () => {
    const r = reyes();
    poner(frase, r.frase);
    poner(fecha, `6 de enero de ${r.llegada}`);
    r.partes.forEach(([n, uno, varios], i) => {
      poner(cajas[i].firstChild, i ? String(n).padStart(2, '0') : String(n));
      poner(cajas[i].lastChild, n === 1 ? uno : varios);
    });
    if (r.lista !== lista) { lista = r.lista; alCambiarDeAño(); }
    latido = setTimeout(latir, 1000 - Date.now() % 1000);
  };
  latir();
}

// "titulo" puede ser una función, para los títulos que llevan el año
function cabecera({ vista, tipo = 'deseos', titulo, texto = '', cuenta = false, botones = [] }) {
  const titular = () => {
    const t = typeof titulo === 'function' ? titulo() : titulo;
    $('h1').textContent = t;
    document.title = vista === 'inicio' ? 'Starwished: listas de deseos para compartir' : `${t} · Starwished`;
  };
  document.body.dataset.vista = vista;
  document.body.dataset.tipo = tipo;
  titular();
  $('#texto').textContent = texto;
  $('#botones').replaceChildren(...botones);
  clearTimeout(latido);
  $('#cuenta').replaceChildren();
  if (cuenta) cuentaAtras(titular);
}

/* ---------- Vistas ---------- */

const TIPOS = {
  deseos: { nombre: 'Lista de deseos', texto: 'Para cumpleaños, bodas, Navidad o porque sí.', dibujo: 'img/corazon.svg' },
  reyes: { get nombre() { return `Lista de Reyes Magos ${reyes().lista}`; }, texto: 'Tu carta a Melchor, Gaspar y Baltasar.', dibujo: 'img/corona.svg' },
};
const tituloLista = l => l.tipo === 'reyes' ? `La carta de ${l.nombre} a los Reyes Magos ${reyes().lista}` : `La lista de deseos de ${l.nombre}`;

function inicio() {
  cabecera({
    vista: 'inicio',
    titulo: 'Tu lista de deseos en un solo enlace',
    texto: 'Reúne lo que te gustaría recibir y compártelo con quien quieras.',
    botones: [
      h('a', { class: 'boton', href: '#/crear' }, 'Crear mi lista'),
      h('a', { class: 'boton suave', href: '#/abrir' }, 'Abrir una lista compartida'),
    ],
  });

  const mias = recuerdo.leer();
  const bloqueMias = mias.length > 0 && h('section', {},
    h('h2', {}, 'Tus listas en este dispositivo'),
    h('ul', { class: 'mias' }, mias.map(l => {
      const li = h('li', {},
        h('a', { href: `#/editar/${l.codigo}` },
          h('img', { src: (TIPOS[l.tipo] ?? TIPOS.deseos).dibujo, alt: '' }),
          h('span', {}, h('strong', {}, l.nombre), (TIPOS[l.tipo] ?? TIPOS.deseos).nombre)),
        h('button', {
          type: 'button', class: 'cerrar', 'aria-label': `Quitar la lista de ${l.nombre} de este dispositivo`,
          onclick: () => confirmar('¿Quitarla de este dispositivo?',
            'La lista no se borra, pero para volver a editarla necesitarás tu enlace privado.', 'Quitar',
            async () => { recuerdo.olvidar(l.codigo); li.remove(); }),
        }, '×'));
      return li;
    })));

  main.replaceChildren(...[bloqueMias,
    h('section', {},
      h('h2', {}, 'Cómo funciona'),
      h('ol', { class: 'pasos' },
        h('li', {}, h('strong', {}, 'Crea tu lista'), 'Elige lista de deseos o de Reyes Magos. No hace falta registrarse.'),
        h('li', {}, h('strong', {}, 'Añade tus regalos'), 'Pega el enlace de la tienda y ponle una foto.'),
        h('li', {}, h('strong', {}, 'Comparte el enlace'), 'Solo quien lo tenga podrá verla, y nadie más podrá cambiarla.')))].filter(Boolean));
}

// Número al azar que identifica a este navegador, solo para contar sus listas gratis
function esteNavegador() {
  try {
    let n = localStorage.getItem('navegador');
    if (!/^[0-9a-f-]{36}$/.test(n)) localStorage.setItem('navegador', n = crypto.randomUUID());
    return n;
  } catch { return null; } // modo privado
}

function crear() {
  cabecera({ vista: 'formulario', titulo: 'Crear mi lista' });
  main.replaceChildren(h('form', {
    class: 'panel',
    onsubmit: alEnviar(async form => {
      const { tipo, nombre } = Object.fromEntries(new FormData(form));
      if (!nombre.trim()) throw new Error('Escribe de quién es la lista.');
      const l = await api.crearLista(tipo, nombre.trim(), esteNavegador());
      recuerdo.guardar({ codigo: l.codigo_edicion, nombre: nombre.trim(), tipo });
      recienCreada = l.codigo_edicion;
      location.hash = `#/editar/${l.codigo_edicion}`;
    }),
  },
    h('fieldset', {}, h('legend', {}, '¿Qué tipo de lista quieres?'),
      h('div', { class: 'tipos' }, Object.entries(TIPOS).map(([k, t], i) =>
        h('label', {}, h('input', { type: 'radio', name: 'tipo', value: k, checked: i === 0 }),
          h('img', { src: t.dibujo, alt: '' }), h('strong', {}, t.nombre), h('span', {}, t.texto))))),
    h('label', { class: 'campo' }, '¿De quién es la lista?',
      h('input', { id: 'nombre-lista', name: 'nombre', required: true, maxlength: 60, autocomplete: 'given-name', placeholder: 'Tu nombre' })),
    huecoError(),
    h('p', { class: 'aceptar' }, 'Al crearla aceptas las ', h('a', { href: '#/condiciones' }, 'condiciones'), ' y la ', h('a', { href: '#/privacidad' }, 'política de privacidad'), '.'),
    h('button', { type: 'submit', class: 'boton' }, 'Crear lista')));
}

function abrir() {
  cabecera({ vista: 'formulario', titulo: 'Abrir una lista', texto: 'Pega el enlace que te han enviado o escribe su código.' });
  main.replaceChildren(h('form', {
    class: 'panel',
    onsubmit: alEnviar(async form => {
      const texto = form.elements.codigo.value;
      const ruta = texto.match(/#\/(ver|editar)\/([A-Za-z0-9-]+)/);
      const codigo = limpiar(ruta ? ruta[2] : texto);
      if (codigo.length === 10) await api.verLista(codigo);
      else if (codigo.length === 20) await api.abrirLista(codigo);
      else throw new Error('Ese código no está completo. Los de listas compartidas tienen 10 letras y números, como K7M2P-X4RTB.');
      location.hash = `#/${codigo.length === 20 ? 'editar' : 'ver'}/${codigo}`;
    }),
  },
    h('label', { class: 'campo' }, 'Enlace o código',
      h('input', { id: 'codigo', name: 'codigo', required: true, autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', placeholder: 'K7M2P-X4RTB' })),
    huecoError(),
    h('button', { type: 'submit', class: 'boton' }, 'Abrir lista')));
}

function tarjeta(r, acciones) {
  const img = h('img', { alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', onerror: () => { if (!img.src.endsWith(SIN_FOTO)) img.src = SIN_FOTO; } });
  img.src = r.foto || SIN_FOTO;
  const enlace = r.enlace && leerEnlace(r.enlace);
  const contenido = [
    h('span', { class: 'foto' }, img),
    h('span', { class: 'nombre' }, r.nombre),
    r.detalles && h('span', { class: 'detalles' }, r.detalles),
    enlace && h('span', { class: 'tienda' }, new URL(enlace).hostname.replace(/^www\./, '')),
  ];
  return h('li', {},
    enlace ? h('a', { class: 'regalo', href: enlace, target: '_blank', rel: 'noopener noreferrer' }, contenido) : h('div', { class: 'regalo' }, contenido),
    acciones);
}

const vacia = (...hijos) => h('div', { class: 'vacia' }, h('img', { src: SIN_FOTO, alt: '' }), ...hijos);

async function ver(codigo) {
  const l = await api.verLista(codigo);
  return () => {
    cabecera({ vista: 'lista', tipo: l.tipo, titulo: () => tituloLista(l), cuenta: l.tipo === 'reyes' });
    main.replaceChildren(
      h('h2', {}, 'Regalos'),
      l.regalos.length ? h('ul', { class: 'regalos' }, l.regalos.map(r => tarjeta(r)))
        : vacia(h('p', {}, `${l.nombre} todavía no ha añadido ningún regalo. Vuelve más tarde.`)),
      h('p', { class: 'invitar' }, '¿Quieres hacer la tuya? ', h('a', { href: '#/crear' }, 'Crea tu lista')));
  };
}

let recienCreada = null;

async function editar(codigo) {
  const l = await api.abrirLista(codigo);
  return () => {
    recuerdo.guardar({ codigo, nombre: l.nombre, tipo: l.tipo });
    const poner = r => {
      const i = l.regalos.findIndex(x => x.id === r.id);
      if (i < 0) l.regalos.push(r); else l.regalos[i] = r;
      pintar();
    };
    const nuevo = () => formularioRegalo(codigo, null, poner);
    const compartir = () => dialogoCompartir(codigo, l);

    const pintar = () => {
      cabecera({
        vista: 'lista', tipo: l.tipo, titulo: () => tituloLista(l), cuenta: l.tipo === 'reyes',
        botones: [
          h('button', { type: 'button', class: 'boton', onclick: nuevo }, 'Añadir regalo'),
          h('button', { type: 'button', class: 'boton suave', onclick: compartir }, 'Compartir'),
        ],
      });
      main.replaceChildren(
        h('h2', {}, 'Mis regalos'),
        l.regalos.length ? h('ul', { class: 'regalos' }, l.regalos.map(r => tarjeta(r, h('div', { class: 'acciones' },
          h('button', { type: 'button', 'aria-label': `Editar ${r.nombre}`, onclick: () => formularioRegalo(codigo, r, poner) }, 'Editar'),
          h('button', {
            type: 'button', 'aria-label': `Borrar ${r.nombre}`,
            onclick: () => confirmar('¿Borrar este regalo?', `«${r.nombre}» desaparecerá de tu lista.`, 'Borrar', async () => {
              await api.borrarRegalo(codigo, r.id);
              l.regalos = l.regalos.filter(x => x.id !== r.id);
              pintar();
              avisar('Regalo borrado');
            }),
          }, 'Borrar')))))
          : vacia(h('p', {}, 'Tu lista está vacía. Empieza por lo que más ilusión te haga.'),
            h('button', { type: 'button', class: 'boton', onclick: nuevo }, 'Añadir el primer regalo')),
        h('div', { class: 'ajustes' },
          h('a', { href: `#/ver/${l.codigo}` }, 'Ver como la verán los demás'),
          h('button', { type: 'button', onclick: renombrar }, 'Cambiar nombre'),
          h('button', { type: 'button', onclick: eliminar }, 'Borrar lista')));
    };

    const renombrar = () => {
      const d = dialogo('Cambiar nombre', h('form', {
        onsubmit: alEnviar(async form => {
          const nombre = form.elements.nombre.value.trim();
          if (!nombre) throw new Error('Escribe un nombre.');
          await api.cambiarNombre(codigo, nombre);
          l.nombre = nombre;
          recuerdo.guardar({ codigo, nombre, tipo: l.tipo });
          d.close();
          pintar();
        }),
      },
        h('label', { class: 'campo' }, '¿De quién es la lista?', h('input', { name: 'nombre', required: true, maxlength: 60, value: l.nombre })),
        huecoError(), h('button', { type: 'submit', class: 'boton' }, 'Guardar')));
    };
    const eliminar = () => confirmar('¿Borrar la lista entera?',
      'Se borrarán todos los regalos y los enlaces dejarán de funcionar. No se puede deshacer.', 'Borrar lista', async () => {
        await api.borrarLista(codigo);
        recuerdo.olvidar(codigo);
        location.hash = '#/';
        avisar('Lista borrada');
      });

    pintar();
    if (recienCreada === codigo) { recienCreada = null; dialogoCompartir(codigo, l, true); }
  };
}

/* ---------- Diálogos ---------- */

function confirmar(titulo, texto, accion, tarea) {
  const d = dialogo(titulo, h('form', { onsubmit: alEnviar(async () => { await tarea(); d.close(); }) },
    h('p', {}, texto), huecoError(),
    h('div', { class: 'fila' },
      h('button', { type: 'submit', class: 'boton peligro' }, accion),
      h('button', { type: 'button', class: 'boton suave', onclick: () => d.close() }, 'Cancelar'))));
}

// Abre la aplicación de correo con el mensaje escrito: por nuestro servidor no pasa ninguna dirección
const porCorreo = (texto, asunto, ...lineas) => h('a', {
  class: 'boton suave',
  href: `mailto:?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(lineas.join('\r\n\r\n'))}`,
  onclick: () => avisar('Abriendo tu correo. Si no se abre, copia el enlace.'),
}, texto);

function dialogoCompartir(codigo, l, nueva = false) {
  const publico = enlaceA(`ver/${l.codigo}`);
  const privado = enlaceA(`editar/${codigo}`);
  const campo = (id, valor) => h('input', { id, readonly: true, value: valor, onfocus: e => e.target.select() });
  const cPublico = campo('enlace-publico', publico);
  const cPrivado = campo('enlace-privado', privado);
  // Si nuestro envío falla, queda la opción de usar su propia aplicación de correo
  const propio = porCorreo('Usar mi aplicación de correo', `Enlace privado: ${tituloLista(l)}`, `Para editar tu lista: ${privado}`,
    'No reenvíes este correo: quien tenga ese enlace puede cambiar o borrar tu lista.', `Para compartirla, usa este otro: ${publico}`);
  propio.hidden = true;
  const formCorreo = h('form', {
    class: 'por-correo', novalidate: true, hidden: true,
    onsubmit: alEnviar(async form => {
      const campoCorreo = form.elements.para;
      campoCorreo.value = campoCorreo.value.trim();
      if (!campoCorreo.value || !campoCorreo.checkValidity()) { campoCorreo.focus(); throw new Error('Escribe una dirección de correo válida.'); }
      try { await api.enviarCorreo(codigo, campoCorreo.value); } catch (e) { propio.hidden = false; throw e; }
      form.replaceChildren(h('p', { role: 'status' }, 'Correo enviado. Si no lo ves en unos minutos, mira en la carpeta de spam.'));
    }),
  },
    h('label', { class: 'campo' }, 'Tu correo', h('input', { type: 'email', name: 'para', id: 'correo', maxlength: 254, autocomplete: 'email', placeholder: 'tucorreo@ejemplo.com' })),
    h('p', { class: 'ayuda' }, 'Solo lo usamos para este envío. No lo guardamos en tu lista.'),
    huecoError(),
    h('button', { type: 'submit', class: 'boton suave' }, 'Enviar'), propio);
  const pedir = h('button', { type: 'button', class: 'boton suave', onclick: () => { pedir.hidden = true; formCorreo.hidden = false; formCorreo.elements.para.focus(); } }, 'Enviármelo por correo');
  const d = dialogo(nueva ? '¡Tu lista está creada!' : 'Compartir lista',
    h('section', { class: 'enlace' },
      h('label', { for: 'enlace-publico' }, 'Enlace para compartir'),
      h('p', {}, 'Quien lo tenga puede ver la lista, pero no cambiarla.'),
      cPublico,
      h('div', { class: 'fila' },
        h('button', { type: 'button', class: 'boton', onclick: () => copiar(publico, cPublico) }, 'Copiar enlace'),
        h('a', { class: 'boton suave', target: '_blank', rel: 'noopener', href: `https://wa.me/?text=${encodeURIComponent(`${tituloLista(l)}: ${publico}`)}` }, 'WhatsApp'),
        porCorreo('Correo', tituloLista(l), `Puedes ver la lista aquí: ${publico}`, `O entra en ${enlaceA('abrir')} con este código: ${bonito(l.codigo)}`)),
      h('p', {}, 'O dales este código: ', h('strong', { class: 'codigo' }, bonito(l.codigo)))),
    h('section', { class: 'enlace privado' },
      h('label', { for: 'enlace-privado' }, 'Tu enlace privado'),
      h('p', {}, 'Guárdalo y no lo compartas: es la única forma de editar tu lista desde otro dispositivo, y no se puede recuperar.'),
      cPrivado,
      h('div', { class: 'fila' },
        h('button', { type: 'button', class: 'boton suave', onclick: () => copiar(privado, cPrivado) }, 'Copiar enlace privado'),
        pedir),
      formCorreo),
    nueva && h('button', { type: 'button', class: 'boton ancho', onclick: () => d.close() }, 'Empezar a añadir regalos'));
}

// Reduce la foto en el propio dispositivo: pesa poco y pierde los datos de ubicación.
async function reducirFoto(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const img = new Image();
    img.src = url;
    try { await img.decode(); } catch { throw new Error('No se puede leer esa foto. Prueba con otra en JPG o PNG.'); }
    const escala = Math.min(1, 640 / Math.max(img.naturalWidth, img.naturalHeight));
    const lienzo = h('canvas');
    lienzo.width = Math.max(1, Math.round(img.naturalWidth * escala));
    lienzo.height = Math.max(1, Math.round(img.naturalHeight * escala));
    const c = lienzo.getContext('2d');
    c.fillStyle = '#fff';
    c.fillRect(0, 0, lienzo.width, lienzo.height);
    c.drawImage(img, 0, 0, lienzo.width, lienzo.height);
    for (const calidad of [.8, .65, .5, .3]) {
      const datos = lienzo.toDataURL('image/jpeg', calidad);
      if (datos.length <= 140000) return datos;
    }
    throw new Error('Esa foto pesa demasiado. Prueba con otra.');
  } finally { URL.revokeObjectURL(url); }
}

function formularioRegalo(codigo, r, alGuardar) {
  let foto = r?.foto ?? '';
  let deTienda = false;  // la foto actual la puso la búsqueda automática, así que se puede cambiar sola
  let aMano = false;     // se está cargando una foto elegida a mano: la búsqueda en la tienda no debe pisarla
  let trabajo = null;    // foto que se está buscando o reduciendo
  let busqueda = null;   // para cancelar la búsqueda anterior
  let buscado = r?.foto ? r.enlace ?? '' : ''; // si se guardó sin foto, se busca al abrir
  let esperaFoto, esperaTienda;

  const estado = h('p', { class: 'ayuda', role: 'status' });
  const previa = h('img', { alt: '', onerror: () => {
    if (previa.src.endsWith(SIN_FOTO)) return;
    previa.src = SIN_FOTO;
    estado.textContent = 'Esa dirección no muestra ninguna imagen. Prueba a subir la foto.';
  } });
  const poner = (f, automatica = false) => {
    foto = f;
    deTienda = automatica;
    estado.textContent = '';
    previa.src = f || SIN_FOTO;
    quitar.style.visibility = f ? '' : 'hidden';
  };
  const cancelar = () => {
    clearTimeout(esperaFoto);
    clearTimeout(esperaTienda);
    busqueda?.abort();
    aMano = false;
    previa.classList.remove('buscando');
  };

  const buscarEnTienda = url => {
    cancelar();
    buscado = url;
    const mia = busqueda = new AbortController();
    previa.classList.add('buscando');
    estado.textContent = 'Buscando la foto en la tienda…';
    trabajo = (async () => {
      let datos = null, averia = false;
      try {
        const imagen = await api.fotoDeTienda(url, mia.signal);
        datos = imagen && await reducirFoto(imagen);
      } catch (e) { averia = true; if (!mia.signal.aborted) console.error(e); }
      if (mia.signal.aborted) return;
      previa.classList.remove('buscando');
      if (datos) { vaciarDireccion(); poner(datos, true); estado.textContent = 'Foto encontrada en la tienda.'; }
      else {
        if (deTienda) poner('');
        estado.textContent = averia ? 'No se ha podido buscar la foto. Pulsa «Coger de la tienda» para volver a intentarlo.'
          : 'Esta tienda no deja coger la foto. Cópiala en su web y pulsa «Pegar foto», o súbela tú.';
      }
    })();
  };
  // Busca sola al pegar el enlace, salvo que ya haya una foto elegida a mano
  const mirarEnlace = () => {
    const url = leerEnlace(tienda.value);
    traer.disabled = !url;
    if (url && url !== buscado && !aMano && (!foto || deTienda)) buscarEnTienda(url);
  };
  const tienda = h('input', {
    name: 'enlace', id: 'regalo-enlace', inputmode: 'url', autocomplete: 'off', placeholder: 'https://…', maxlength: 2000, value: r?.enlace,
    oninput: () => { clearTimeout(esperaTienda); esperaTienda = setTimeout(mirarEnlace, 600); },
  });
  const traer = h('button', { type: 'button', class: 'boton suave', onclick: () => buscarEnTienda(leerEnlace(tienda.value)) }, 'Coger de la tienda');
  traer.disabled = !leerEnlace(tienda.value);

  const quitar = h('button', { type: 'button', class: 'texto', onclick: () => { cancelar(); vaciarDireccion(); poner(''); } }, 'Quitar foto');

  // Dirección de una imagen. Vale también la página del producto: el servidor saca la foto de ella
  let leida = foto.startsWith('data:') ? '' : foto;
  const vaciarDireccion = () => { direccion.value = leida = ''; };
  const cargarDireccion = url => {
    cancelar();
    const mia = busqueda = new AbortController();
    previa.classList.add('buscando');
    aMano = true;
    estado.textContent = 'Cargando la foto…';
    trabajo = (async () => {
      let datos = null;
      try {
        const imagen = await api.fotoDeTienda(url, mia.signal);
        datos = imagen && await reducirFoto(imagen);
      } catch (e) { if (!mia.signal.aborted) console.error(e); }
      // Hay webs que solo dejan ver la imagen desde un navegador: entonces se enlaza
      if (!datos && !mia.signal.aborted) {
        const prueba = new Image();
        prueba.referrerPolicy = 'no-referrer';
        prueba.src = url;
        if (await prueba.decode().then(() => true, () => false)) datos = url;
      }
      if (mia.signal.aborted) return;
      aMano = false;
      previa.classList.remove('buscando');
      poner(datos ?? '');
      estado.textContent = datos ? 'Foto añadida.' : 'No se puede sacar la foto de esa dirección. En la tienda, haz clic derecho en la foto (o mantenla pulsada), elige «Copiar imagen» y pulsa «Pegar foto».';
    })();
  };
  const leerDireccion = () => {
    clearTimeout(esperaFoto);
    const texto = direccion.value.trim();
    if (texto === leida) return true;
    if (/^data:image\//i.test(texto)) { usarDatos(texto); return true; }
    const u = leerEnlace(texto);
    if (u === null) { estado.textContent = 'Esa dirección de imagen no es válida.'; return false; }
    leida = texto;
    if (u) cargarDireccion(u); else { cancelar(); poner(''); }
    return true;
  };
  const direccion = h('input', {
    id: 'foto-url', inputmode: 'url', autocomplete: 'off', placeholder: 'https://…', value: foto.startsWith('data:') ? '' : foto,
    // Al escribir y no al salir del campo: así nada se mueve justo al pulsar el botón de guardar
    oninput: () => { clearTimeout(esperaFoto); esperaFoto = setTimeout(leerDireccion, 400); },
  });
  const usar = f => {
    cancelar();
    estado.textContent = 'Preparando la foto…';
    vaciarDireccion();
    aMano = true;
    trabajo = reducirFoto(f).then(poner, e => { estado.textContent = e.message; }).finally(() => { aMano = false; });
  };
  // Algunas webs, como Google Imágenes, dan la foto entera escrita como texto
  const usarDatos = texto => {
    const [cabeza, cuerpo = ''] = texto.split(',');
    try { usar(new Blob([Uint8Array.from(atob(cuerpo), x => x.charCodeAt(0))], { type: cabeza.slice(5).split(';')[0] })); }
    catch { vaciarDireccion(); estado.textContent = 'La dirección de la imagen está incompleta. Prueba con «Copiar imagen».'; }
  };
  const archivo = h('input', {
    type: 'file', accept: 'image/*', id: 'foto-archivo',
    onchange: () => {
      const f = archivo.files[0];
      archivo.value = '';
      if (f) usar(f);
    },
  });
  // Lo copiado en la tienda: la foto, su dirección o el enlace del producto
  const usarTexto = texto => {
    if (/^data:image\//i.test(texto.trim())) return usarDatos(texto.trim());
    const url = leerEnlace(texto);
    if (!url) {
      estado.textContent = 'No hay ninguna foto copiada. En la tienda, haz clic derecho en la foto (o mantenla pulsada) y elige «Copiar imagen».';
    } else if (url === leerEnlace(tienda.value)) buscarEnTienda(url);
    else if (!tienda.value.trim() && !/\.(jpe?g|png|webp|gif|avif)\b/i.test(url)) {
      tienda.value = url;
      traer.disabled = false;
      buscarEnTienda(url);
    } else {
      direccion.value = url;
      leida = '';
      leerDireccion();
    }
  };
  const pegar = h('button', { type: 'button', class: 'boton suave', onclick: async () => {
    try {
      const copiado = navigator.clipboard.read ? await navigator.clipboard.read() : [];
      for (const x of copiado) {
        const tipo = x.types.find(t => t.startsWith('image/'));
        if (tipo) return usar(await x.getType(tipo));
      }
      usarTexto(await navigator.clipboard.readText());
    } catch (e) {
      console.error(e);
      estado.textContent = 'El navegador no deja leer lo copiado. Permite el acceso al portapapeles, o pulsa Ctrl + V en la casilla de la dirección.';
    }
  } }, 'Pegar foto');
  pegar.hidden = !navigator.clipboard?.readText;

  const d = dialogo(r ? 'Editar regalo' : 'Añadir regalo', h('form', {
    novalidate: true,
    onsubmit: alEnviar(async form => {
      const { nombre, enlace, detalles } = Object.fromEntries(new FormData(form));
      if (!nombre.trim()) { form.elements.nombre.focus(); throw new Error('Escribe el nombre del regalo.'); }
      const url = leerEnlace(enlace);
      if (url === null) { form.elements.enlace.focus(); throw new Error('El enlace de la tienda no es válido. Cópialo entero desde el navegador.'); }
      if (!leerDireccion()) { direccion.focus(); throw new Error('La dirección de la imagen no es válida.'); }
      clearTimeout(esperaTienda);
      mirarEnlace(); // por si se pulsa justo después de pegar el enlace
      await trabajo;
      if (!d.open) return; // se ha cerrado mientras se buscaba la foto
      if (direccion.value.trim() && !foto) throw new Error('No se puede sacar la foto de esa dirección. Bórrala o pega la imagen.');
      const guardado = await api.guardarRegalo(codigo, { id: r?.id, nombre: nombre.trim(), enlace: url, foto, detalles });
      d.close();
      alGuardar(guardado);
      avisar(r ? 'Cambios guardados' : 'Regalo añadido');
    }),
  },
    h('label', { class: 'campo' }, 'Enlace de la tienda', tienda),
    h('label', { class: 'campo' }, 'Nombre', h('input', { name: 'nombre', id: 'regalo-nombre', maxlength: 120, autocomplete: 'off', placeholder: 'Auriculares inalámbricos', value: r?.nombre })),
    h('div', { class: 'elegir-foto' },
      h('span', { class: 'foto' }, previa),
      h('div', {},
        h('div', { class: 'fila' }, traer, pegar, h('label', { class: 'boton suave subir' }, 'Subir foto', archivo)),
        h('label', { class: 'campo' }, 'o pega el enlace de la foto', direccion),
        quitar)),
    estado,
    h('label', { class: 'campo' }, 'Detalles (opcional)', h('input', { name: 'detalles', id: 'regalo-detalles', maxlength: 200, autocomplete: 'off', placeholder: 'Talla, color, modelo…', value: r?.detalles })),
    huecoError(),
    h('button', { type: 'submit', class: 'boton ancho' }, r ? 'Guardar cambios' : 'Añadir a mi lista')));
  d.addEventListener('close', cancelar);
  d.addEventListener('paste', e => {
    const f = [...e.clipboardData.files].find(x => x.type.startsWith('image/'));
    if (f) { e.preventDefault(); usar(f); }
  });
  poner(foto);
  mirarEnlace();
}

/* ---------- Tutorial ---------- */

const PASOS = [
  ['¡Te damos la bienvenida!', 'Aquí creas tu lista de deseos o tu carta a los Reyes Magos. Sin registrarte y gratis.', ['img/corazon.svg', 'img/corona.svg']],
  ['Añade lo que te gustaría', 'Pega el enlace de la tienda y ponle una foto: cópiala y pégala, o súbela. En algunas tiendas se añade sola.', ['img/auriculares.svg', 'img/camara.svg']],
  ['Comparte tu lista', 'Tendrás un enlace para enviar a los demás, que solo pueden verla, y otro privado para editarla. ¡Guárdalo bien!', ['img/compartir.svg']],
];

function tutorial() {
  let paso = 0;
  const dibujos = h('div', { class: 'dibujos' });
  const texto = h('p', { 'aria-live': 'polite' });
  const puntos = h('div', { class: 'puntos', role: 'img' }, PASOS.map(() => h('i')));
  const atras = h('button', { type: 'button', class: 'boton suave', onclick: () => paso ? ir(paso - 1) : d.close() });
  const seguir = h('button', { type: 'button', class: 'boton', onclick: () => {
    if (paso < PASOS.length - 1) return ir(paso + 1);
    d.close();
    location.hash = '#/crear';
  } });
  const d = dialogo('Tutorial', dibujos, texto, puntos, h('div', { class: 'fila' }, atras, seguir));
  d.classList.add('tutorial');
  const ir = n => {
    paso = n;
    const [titulo, cuerpo, imagenes] = PASOS[n];
    d.querySelector('h2').textContent = titulo;
    texto.textContent = cuerpo;
    dibujos.replaceChildren(...imagenes.map(src => h('img', { src, alt: '' })));
    puntos.setAttribute('aria-label', `Paso ${n + 1} de ${PASOS.length}`);
    [...puntos.children].forEach((x, i) => x.classList.toggle('actual', i === n));
    atras.textContent = n ? 'Atrás' : 'Saltar';
    seguir.textContent = n === PASOS.length - 1 ? 'Crear mi lista' : 'Siguiente';
  };
  ir(0);
  seguir.focus();
}

// Solo la primera vez en este navegador. En incógnito no hay nada guardado, así que vuelve a salir.
let tutorialVisto = false;
function tutorialSiEsNuevo() {
  try { tutorialVisto ||= localStorage.getItem('tutorial-visto') === '1'; } catch { /* sin almacenamiento */ }
  if (tutorialVisto) return;
  tutorialVisto = true;
  try { localStorage.setItem('tutorial-visto', '1'); } catch { /* sin almacenamiento */ }
  tutorial();
}

function documento(titulo, texto) {
  cabecera({ vista: 'formulario', titulo });
  main.replaceChildren(h('article', { class: 'panel documento' },
    texto.split('\n').map(x => x.trim()).filter(Boolean).map(x => x.startsWith('## ') ? h('h2', {}, x.slice(3)) : h('p', {}, x))));
}

/* ---------- Visitas ---------- */

// Vercel Web Analytics, sin cookies. Solo recibe el tipo de página (/ver, /editar…):
// el código de la lista va en la dirección y nunca debe salir de aquí.
const paginaSinCodigo = () => '/' + (location.hash.match(/^#\/(crear|abrir|ver|editar|condiciones|privacidad)\b/)?.[1] ?? '');
if (location.hostname === 'www.starwished.com') {
  window.va = (...datos) => { (window.vaq ??= []).push(datos); };
  window.va('beforeSend', e => ({ ...e, url: location.origin + paginaSinCodigo() }));
  const guion = h('script', { src: '/_vercel/insights/script.js' });
  guion.dataset.disableAutoTrack = '1';
  document.head.append(guion);
}
const contarVisita = () => window.va?.('pageview', { path: paginaSinCodigo() });

/* ---------- Rutas: #/  #/crear  #/abrir  #/ver/CODIGO  #/editar/CODIGO  #/condiciones  #/privacidad ---------- */

let turno = 0;
async function navegar(ev) {
  const mio = ++turno;
  contarVisita();
  document.querySelectorAll('dialog').forEach(d => d.close());
  scrollTo({ top: 0, behavior: 'instant' });
  const [vista, codigo = ''] = location.hash.replace(/^#\/?/, '').split('/');
  if (vista === 'crear') crear();
  else if (vista === 'abrir') abrir();
  else if (vista === 'condiciones') documento('Condiciones de uso', condiciones);
  else if (vista === 'privacidad') documento('Política de privacidad', privacidad);
  else if ((vista === 'ver' || vista === 'editar') && codigo) {
    cabecera({ vista: 'formulario', titulo: 'Abriendo la lista…' });
    main.replaceChildren();
    try {
      const mostrar = await (vista === 'ver' ? ver : editar)(limpiar(codigo));
      if (mio !== turno) return; // ya se ha ido a otra página
      mostrar();
    } catch (e) {
      if (mio !== turno) return;
      cabecera({ vista: 'formulario', titulo: 'No se ha podido abrir la lista', texto: e.message, botones: [
        h('button', { type: 'button', class: 'boton', onclick: navegar }, 'Reintentar'),
        h('a', { class: 'boton suave', href: '#/abrir' }, 'Escribir otro código')] });
    }
  } else { inicio(); tutorialSiEsNuevo(); }
  if (ev && !document.querySelector('dialog')) $('h1').focus({ preventScroll: true });
}

// Estrellas del cielo, siempre en el mismo sitio y sin tapar el título
const azar = n => { const x = Math.sin(n * 127.1) * 43758.5; return x - Math.floor(x); };
$('#estrellas').innerHTML = Array.from({ length: 90 }, (_, i) => [azar(i + 1) * 1200, azar(i + 99) * 370, i])
  .filter(([x, y]) => x < 210 || x > 990)
  .map(([x, y, i]) => `<circle cx="${x}" cy="${y}" r="${.8 + azar(i + 200) * 1.7}" opacity="${.4 + azar(i + 300) * .6}"/>`).join('');

$('#ver-tutorial').addEventListener('click', tutorial);
$('#año').textContent = new Date().getFullYear();

addEventListener('hashchange', navegar);
navegar();
