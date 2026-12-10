/* Amigo Invisible — Copyright (c) 2026 Felipe Manrique. Todos los derechos reservados. */
(function () {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const KEY = 'amigo-invisible:v1';

  let tToast;
  function toast(msg) {
    $('toastMsg').textContent = msg; $('toast').classList.add('on');
    clearTimeout(tToast); tToast = setTimeout(() => $('toast').classList.remove('on'), 3500);
  }

  /* ---------- enlace secreto ----------
     El resultado viaja en el # del enlace (no llega a ningún servidor), mezclado para que
     no se lea a simple vista. No es cifrado fuerte: quien tiene el enlace puede abrirlo. */
  function codificar(de, para) {
    const datos = new TextEncoder().encode(JSON.stringify([de, para]));
    const clave = crypto.getRandomValues(new Uint8Array(8));
    const bytes = [...clave, ...datos.map((b, i) => b ^ clave[i % 8])];
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decodificar(t) {
    const bytes = Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    const clave = bytes.slice(0, 8);
    const datos = bytes.slice(8).map((b, i) => b ^ clave[i % 8]);
    const [de, para] = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(datos));
    if (typeof de !== 'string' || typeof para !== 'string') throw new Error('enlace roto');
    return { de, para };
  }

  /* ---------- teléfono: formato que pide WhatsApp ----------
     Argentina: 549 + característica + número (sin 0 ni 15). Otro país: escribir con +. */
  function normalizar(txt) {
    const conMas = txt.trim().startsWith('+');
    let n = txt.replace(/\D/g, '');
    if (conMas && !n.startsWith('54')) return n.length >= 8 && n.length <= 15 ? n : null;
    if (n.startsWith('54') && (conMas || n.length > 11)) { n = n.slice(2); if (n.startsWith('9')) n = n.slice(1); }
    n = n.replace(/^0/, '');
    if (n.length === 12) {
      for (const i of [2, 3, 4]) if (n.substr(i, 2) === '15') { n = n.slice(0, i) + n.slice(i + 2); break; }
    }
    return n.length === 10 && !n.startsWith('15') ? '549' + n : null;
  }

  /* ---------- sorteo: una sola ronda, así nadie se toca a sí mismo ---------- */
  function azar(n) {                       // entero parejo en [0, n)
    const tope = Math.floor(4294967296 / n) * n, a = new Uint32Array(1);
    do crypto.getRandomValues(a); while (a[0] >= tope);
    return a[0] % n;
  }
  function sortear(gente) {
    const r = gente.slice();
    for (let i = r.length - 1; i > 0; i--) { const j = azar(i + 1); [r[i], r[j]] = [r[j], r[i]]; }
    const enlaces = {};
    r.forEach((p, i) => { enlaces[p.id] = codificar(p.nombre, r[(i + 1) % r.length].nombre); });
    return enlaces;
  }

  const TITULO = 'Navidad en familia';
  function ponerTitulo(t) { $('encabezado').textContent = t || TITULO; document.title = (t || TITULO) + ' · Amigo Invisible'; }

  /* ---------- vista de quien recibe ---------- */
  function mostrarRegalo(token) {
    $('organizar').hidden = true; $('revelar').hidden = false;
    $('destapado').hidden = true; $('elegido').textContent = '';
    const t = location.hash.match(/[#&]t=([^&]+)/);
    try { ponerTitulo(t ? decodeURIComponent(t[1]).slice(0, 40) : ''); } catch (e) { ponerTitulo(''); }
    let d;
    try { d = decodificar(token); } catch (e) {
      $('hola').textContent = 'Este enlace no funciona';
      $('tapado').hidden = true;
      return;
    }
    $('hola').textContent = '¡Hola, ' + d.de + '!';
    $('tapado').hidden = false;
    $('ver').onclick = () => { $('elegido').textContent = d.para; $('tapado').hidden = true; $('destapado').hidden = false; };
    $('ocultar').onclick = () => { $('elegido').textContent = ''; $('destapado').hidden = true; $('tapado').hidden = false; };
  }

  /* ---------- vista del organizador ---------- */
  let estado = { gente: [], enlaces: null, enviados: {} };
  try { estado = Object.assign(estado, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  function guardar() { try { localStorage.setItem(KEY, JSON.stringify(estado)); } catch (e) { toast('No se pudo guardar en este dispositivo'); } }

  function mensaje(p) {
    // El nombre va a la vista en el enlace, para no confundirlos cuando varios llegan al mismo número.
    const url = location.origin + location.pathname + '#de=' + encodeURIComponent(p.nombre) + '&t=' + encodeURIComponent(estado.titulo || TITULO) + '&r=' + estado.enlaces[p.id];
    const compartido = p.tel && estado.gente.some((x) => x.id !== p.id && x.tel === p.tel);
    return '🎄 *' + (estado.titulo || TITULO) + '* 🎄\n\n¡Hola ' + p.nombre + '! 🎁 Ya se hizo el sorteo del Amigo Invisible.\n\n' +
      (compartido ? 'A este número llega más de un enlace. Este es solo para *' + p.nombre + '*.\n\n' : '') +
      'Tocá el enlace de *' + p.nombre + '* para ver a quién le regalás (es secreto):\n' + url;
  }

  function el(tag, clase, texto) { const e = document.createElement(tag); if (clase) e.className = clase; if (texto) e.textContent = texto; return e; }

  function pintar() {
    const hecho = !!estado.enlaces, n = estado.gente.length;
    $('alta').hidden = hecho;
    $('sortear').hidden = hecho; $('rehacer').hidden = !hecho;
    $('sortear').disabled = n < 3;
    const enviados = estado.gente.filter((p) => estado.enviados[p.id]).length;
    $('titulo').textContent = hecho ? 'Mandale a cada uno' : 'Participantes' + (n ? ' (' + n + ')' : '');
    $('ayuda').textContent = hecho
      ? 'Tocá Enviar, se abre WhatsApp con el mensaje listo y lo mandás. Enviados: ' + enviados + ' de ' + n + '.'
      : n < 3 ? 'Agregá al menos 3 personas (vos también, si jugás).' : '';
    $('ayuda').hidden = !$('ayuda').textContent;
    const ul = $('lista'); ul.textContent = '';
    estado.gente.forEach((p) => {
      const li = el('li'), datos = el('span', 'grow');
      datos.append(el('strong', '', p.nombre), el('small', 'muted', p.tel ? '+' + p.tel : 'Elegís el chat al enviar'));
      li.append(datos);
      if (hecho) {
        const ya = !!estado.enviados[p.id];
        const a = el('a', 'wa' + (ya ? ' ya' : ''), ya ? 'Reenviar' : 'Enviar');
        a.href = 'https://wa.me/' + p.tel + '?text=' + encodeURIComponent(mensaje(p));
        a.target = '_blank'; a.rel = 'noopener';
        a.setAttribute('aria-label', (ya ? 'Reenviar a ' : 'Enviar a ') + p.nombre);
        a.addEventListener('click', () => { estado.enviados[p.id] = true; guardar(); setTimeout(pintar, 300); });
        li.append(a);
      } else {
        const q = el('button', 'enlace', 'Quitar'); q.type = 'button';
        q.setAttribute('aria-label', 'Quitar a ' + p.nombre);
        q.onclick = () => { estado.gente = estado.gente.filter((x) => x.id !== p.id); guardar(); pintar(); };
        li.append(q);
      }
      ul.append(li);
    });
  }

  function sumar(nombre, tel) {
    if (estado.gente.some((p) => p.nombre.toLowerCase() === nombre.toLowerCase())) return false;
    estado.gente.push({ id: Date.now().toString(36) + estado.gente.length + '-' + azar(100000), nombre, tel });
    return true;
  }

  /* ---------- captura del grupo ----------
     El texto se lee en el propio celular (Tesseract.js); la imagen no se sube a ningún lado. */
  let lector;
  function cargarLector() {
    return lector || (lector = new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
      s.onload = ok; s.onerror = () => { lector = null; s.remove(); mal(new Error('sin conexión')); };
      document.head.append(s);
    }));
  }
  async function preparar(archivo) {       // gris y, si la captura es en modo oscuro, invertida
    const img = await createImageBitmap(archivo);
    const k = Math.min(2, 1400 / img.width), c = document.createElement('canvas');
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
    const g = c.getContext('2d'); g.drawImage(img, 0, 0, c.width, c.height);
    const d = g.getImageData(0, 0, c.width, c.height), px = d.data;
    let suma = 0;
    for (let i = 0; i < px.length; i += 4) { const v = .3 * px[i] + .59 * px[i + 1] + .11 * px[i + 2]; px[i] = px[i + 1] = px[i + 2] = v; suma += v; }
    if (suma / (px.length / 4) < 110) for (let i = 0; i < px.length; i += 4) px[i] = px[i + 1] = px[i + 2] = 255 - px[i];
    g.putImageData(d, 0, 0);
    return c;
  }
  const SOBRA = /(miembros|participantes|admin|a[ñn]adir|agregar|invitar|enlace|buscar|ver todo|salir del grupo|reportar|disponible|hey there|^t[úu]$|^you$)/i;
  function nombresDe(lineas) {             // en cada fila del grupo, el nombre es el primer renglón; abajo va el estado
    const out = []; let fin = -Infinity;
    for (const l of lineas) {
      const alto = l.bbox.y1 - l.bbox.y0, pegada = l.bbox.y0 - fin < alto * .9;
      fin = l.bbox.y1;
      if (pegada) continue;
      // se descartan restos de la foto de perfil: símbolos o letras sueltas al principio y al final
      const t = l.text.replace(/admin\.?( del grupo)?.*$/i, '').trim()
        .replace(/^([^\p{L}+\d]+|\p{L}{1}\s+|\d{1,2}\s+)+/u, '').replace(/[^\p{L}\d).]+$/u, '');
      if ((t.match(/\p{L}/gu) || []).length < 2 || t.length > 40 || SOBRA.test(t)) continue;
      out.push(t);
    }
    return out;
  }
  function filaLeida(nombre) {
    const f = el('div', 'row'), i = el('input', 'grow'), q = el('button', 'enlace', 'Borrar');
    i.type = 'text'; i.value = nombre; i.maxLength = 40; i.setAttribute('aria-label', 'Nombre leído');
    q.type = 'button'; q.onclick = () => f.remove();
    f.append(i, q); return f;
  }
  $('captura').addEventListener('change', async () => {
    const archivos = [...$('captura').files]; $('captura').value = '';
    if (!archivos.length) return;
    $('leyendo').hidden = false; $('leyendo').textContent = 'Leyendo la captura… la primera vez tarda un poco.';
    let worker;
    try {
      await cargarLector();
      worker = await window.Tesseract.createWorker('spa');
      const nombres = [];
      for (const a of archivos) nombres.push(...nombresDe((await worker.recognize(await preparar(a))).data.lines));
      if (!nombres.length) toast('No encontré nombres. Probá con otra captura o cargalos a mano.');
      [...new Set(nombres)].forEach((n) => $('leidos').append(filaLeida(n)));
      $('revision').hidden = !$('leidos').children.length;
    } catch (e) {
      toast('No pude leer la imagen. Revisá la conexión o cargalos a mano.');
    } finally {
      $('leyendo').hidden = true;
      if (worker) worker.terminate();
    }
  });
  function cerrarRevision() { $('leidos').textContent = ''; $('revision').hidden = true; }
  $('confirmar').onclick = () => {
    $('leidos').querySelectorAll('input').forEach((i) => { const n = i.value.trim(); if (n) sumar(n, ''); });
    guardar(); pintar(); cerrarRevision();
  };
  $('descartar').onclick = cerrarRevision;

  $('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const nombre = $('nombre').value.trim(), crudo = $('telefono').value.trim();
    const tel = crudo ? normalizar(crudo) : '';
    if (!nombre) return toast('Falta el nombre');
    if (tel === null) return toast('Revisá el número: característica + número, sin 0 ni 15');
    if (!sumar(nombre, tel)) return toast('Ya hay alguien con ese nombre. Sumale el apellido.');
    guardar(); pintar(); $('form').reset(); $('nombre').focus();
  });
  $('sortear').onclick = () => { estado.enlaces = sortear(estado.gente); estado.enviados = {}; guardar(); pintar(); scrollTo(0, 0); };
  $('rehacer').onclick = () => {
    if (Object.keys(estado.enviados).length && !confirm('Ya mandaste mensajes. Si volvés a sortear, esos enlaces quedan viejos y hay que mandarles a todos de nuevo. ¿Seguir?')) return;
    estado.enlaces = null; estado.enviados = {}; guardar(); pintar();
  };

  $('tituloEvento').addEventListener('input', () => {
    estado.titulo = $('tituloEvento').value.trim(); guardar(); ponerTitulo(estado.titulo); pintar();
  });

  function arrancar() {
    const m = location.hash.match(/[#&]r=([^&]+)/);
    if (m) return mostrarRegalo(m[1]);
    $('revelar').hidden = true; $('organizar').hidden = false;
    $('tituloEvento').value = estado.titulo || TITULO;
    ponerTitulo(estado.titulo);
    $('local').hidden = !/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    pintar();
  }
  addEventListener('hashchange', arrancar);
  arrancar();

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
