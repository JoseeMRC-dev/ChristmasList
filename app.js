{
  // Los regalos están en regalos.json: { "nombre", "foto", "enlace" }
  const lista = document.getElementById('lista');

  const crear = (etiqueta, clase, texto = '') => {
    const e = document.createElement(etiqueta);
    e.className = clase;
    e.textContent = texto;
    return e;
  };

  const tarjeta = ({ nombre, foto, enlace }) => {
    const li = document.createElement('li');
    const a = document.createElement('a');
    const marco = crear('span', 'foto');
    const img = new Image();
    img.alt = '';
    img.loading = 'lazy';
    img.onerror = () => { img.onerror = null; img.src = 'img/regalo.svg'; };
    img.src = foto || 'img/regalo.svg';
    marco.append(img);
    a.append(marco, crear('span', 'nombre', nombre));
    let url;
    try { url = new URL(enlace); } catch { /* enlace vacío o mal escrito */ }
    if (url && /^https?:$/.test(url.protocol)) {
      a.href = url.href;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.append(crear('span', 'tienda', url.hostname.replace(/^www\./, '')));
    }
    li.append(a);
    return li;
  };

  fetch('regalos.json')
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(regalos => lista.replaceChildren(...regalos.map(tarjeta)))
    .catch(() => lista.replaceChildren(crear('li', '', 'No se ha podido cargar la lista. Revisa regalos.json.')));

  // Días que faltan para el 6 de enero
  const hoy = new Date();
  const dia = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  let reyes = Date.UTC(hoy.getFullYear(), 0, 6);
  if (reyes < dia) reyes = Date.UTC(hoy.getFullYear() + 1, 0, 6);
  const faltan = Math.round((reyes - dia) / 864e5);
  document.getElementById('cuenta').textContent =
    faltan === 0 ? '¡Hoy es el día de Reyes!'
    : faltan === 1 ? 'Llegan esta noche.'
    : `Faltan ${faltan} días para que lleguen.`;

  // Estrellas de la cabecera
  const azar = n => { const x = Math.sin(n * 127.1) * 43758.5; return x - Math.floor(x); };
  document.getElementById('estrellas').innerHTML = Array.from({ length: 90 }, (_, i) => [azar(i + 1) * 1200, azar(i + 99) * 370, i])
    .filter(([x, y]) => x < 210 || x > 990 || y > 350) // sin estrellas detrás del título
    .map(([x, y, i]) =>
    `<circle cx="${x}" cy="${y}" r="${.8 + azar(i + 200) * 1.7}" opacity="${.4 + azar(i + 300) * .6}"/>`).join('');
}
