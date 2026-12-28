{
  // Selector de diseños: solo para elegir. Se borra (con su <script>) al decidir el definitivo.
  const disenos = {
    noche: ['Noche de Reyes', { ocaso: ['Ocaso', '#2a1238', '#f0806a'], oasis: ['Oasis', '#06302f', '#f2c879'], helada: ['Helada', '#171f55', '#a9b8f5'] }],
    roscon: ['Roscón', { guinda: ['Guinda', '#d3183a', '#f4b51e'], naranja: ['Naranja', '#ffae2b', '#b52443'], pistacho: ['Pistacho', '#aedda6', '#ff5d73'] }],
    papel: ['Papel de regalo', { lacre: ['Lacre', '#c4122f', '#17573a'], abeto: ['Abeto', '#0f3d2a', '#e6432f'], nieve: ['Nieve', '#8fb8ff', '#ff5c8a'] }],
  };
  const raiz = document.documentElement;
  const estilo = document.createElement('style');
  estilo.textContent = `
    #previa{position:sticky;top:0;z-index:9;background:#fff;color:#1c1c1c;font:600 14px/1.2 Figtree,system-ui,sans-serif;padding:6px max(5vw,16px);display:flex;flex-wrap:wrap;gap:0 24px;justify-content:space-between;border-bottom:1px solid #ddd;color-scheme:light}
    #previa div{display:flex;gap:4px}
    #previa button{font:inherit;color:inherit;background:none;border:0;border-radius:8px;min-height:44px;padding:0 10px;cursor:pointer;display:flex;align-items:center;gap:7px}
    #previa button[aria-pressed=true]{background:#1c1c1c;color:#fff}
    #previa i{width:18px;height:18px;border-radius:50%;border:1px solid #0003;flex:none}
    #ejemplo{font-size:14px;margin:-18px 0 24px}
    @media(max-width:640px){#previa button{padding:0 8px}}`;
  document.head.append(estilo);
  const barra = document.createElement('nav');
  barra.id = 'previa';
  barra.setAttribute('aria-label', 'Elegir diseño y paleta');
  document.body.prepend(barra);
  const nota = document.createElement('p');
  nota.id = 'ejemplo';
  nota.textContent = 'Artículos de ejemplo: aquí irán los tuyos.';
  document.querySelector('h2').after(nota);

  const pintar = () => {
    let [d, p] = location.hash.slice(1).split('-');
    if (!Object.hasOwn(disenos, d)) d = 'noche';
    const paletas = disenos[d][1];
    if (!Object.hasOwn(paletas, p)) p = Object.keys(paletas)[0];
    raiz.dataset.diseno = d;
    raiz.dataset.paleta = p;
    barra.innerHTML = '<div>' + Object.entries(disenos).map(([k, [n]]) =>
      `<button data-ir="${k}" aria-pressed="${k === d}">${n}</button>`).join('') + '</div><div>' +
      Object.entries(paletas).map(([k, [n, a, b]]) =>
      `<button data-ir="${d}-${k}" aria-pressed="${k === p}"><i style="background:linear-gradient(90deg,${a} 50%,${b} 50%)"></i>${n}</button>`).join('') + '</div>';
  };
  barra.onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    const ir = b.dataset.ir;
    location.hash = ir;
    pintar();
    barra.querySelector(`[data-ir="${ir}"]`)?.focus();
  };
  addEventListener('hashchange', pintar);
  pintar();
}
