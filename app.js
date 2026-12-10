/* Navidad en familia — Copyright (c) 2026 Felipe Manrique. Todos los derechos reservados. */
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

  const TITULOS = { navidad: 'Navidad en familia', estandar: 'Sorteo en familia' };
  function ponerTitulo(t, estilo) { $('encabezado').textContent = document.title = t || TITULOS[estilo]; }
  function ponerEstilo(estilo) {
    const navidad = estilo === 'navidad';
    document.documentElement.dataset.estilo = estilo;
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => { m.content = navidad ? '#0F3D2E' : '#F2F2F7'; });
    $('bajada').textContent = 'Acá está a quién le hacés el regalo' + (navidad ? ' de Navidad' : '') + '. Es secreto: miralo sin que nadie espíe.';
    $('frase').textContent = navidad ? 'Esta Navidad vas a sorprender a' : 'Vas a sorprender a';
    $('saludo').textContent = navidad ? '¡Feliz Navidad! 🎄' : '¡Que disfrutes elegirlo! 🎁';
  }

  /* ---------- vista de quien recibe ---------- */
  function mostrarRegalo(token) {
    $('organizar').hidden = true; $('revelar').hidden = false;
    $('destapado').hidden = true; $('elegido').textContent = '';
    const t = location.hash.match(/[#&]t=([^&]+)/);
    const estilo = /[#&]e=s(&|$)/.test(location.hash) ? 'estandar' : 'navidad';
    ponerEstilo(estilo); abrirMenu(false); $('abrirMenu').hidden = true;
    try { ponerTitulo(t ? decodeURIComponent(t[1]).slice(0, 40) : '', estilo); } catch (e) { ponerTitulo('', estilo); }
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
    const url = location.origin + location.pathname + '#de=' + encodeURIComponent(p.nombre) + '&t=' + encodeURIComponent(estado.titulo || TITULOS[estiloActual()]) +
      (estiloActual() === 'estandar' ? '&e=s' : '&e=n') + '&r=' + estado.enlaces[p.id];
    const compartido = p.tel && estado.gente.some((x) => x.id !== p.id && x.tel === p.tel);
    const navidad = estiloActual() === 'navidad', adorno = navidad ? '🌟' : '🎁';
    return adorno + ' *' + (estado.titulo || TITULOS[estiloActual()]) + '* ' + adorno + '\n\n¡Hola ' + p.nombre + '! Ya se hizo el sorteo de regalos' + (navidad ? ' de Navidad' : '') + '.\n\n' +
      (compartido ? 'A este número llega más de un enlace. Este es solo para *' + p.nombre + '*.\n\n' : '') +
      'Tocá el enlace de *' + p.nombre + '* para ver a quién le regalás (es secreto):\n' + url;
  }

  function el(tag, clase, texto) { const e = document.createElement(tag); if (clase) e.className = clase; if (texto) e.textContent = texto; return e; }

  // El sorteo va atado a la persona, no al número: corregirlo no cambia a quién le regala.
  function cambiarNumero(p) {
    const r = prompt('Número de ' + p.nombre + ' (dejalo vacío para elegir el chat al enviar)', p.tel ? '+' + p.tel : '');
    if (r === null) return;
    const tel = r.trim() ? normalizar(r) : '';
    if (tel === null) return toast('Revisá el número: característica + número, sin 0 ni 15');
    if (tel === p.tel) return;
    p.tel = tel; delete estado.enviados[p.id];
    guardar(); pintar(); toast('Número cambiado. El sorteo sigue igual.');
  }

  function pintar() {
    const hecho = !!estado.enlaces, n = estado.gente.length;
    $('alta').hidden = hecho;
    $('sortear').hidden = hecho; $('rehacer').hidden = !hecho;
    $('sortear').disabled = n < 3;
    $('quitarTodos').hidden = hecho || !n;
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
      const c = el('button', 'enlace cambiar', 'Cambiar número'); c.type = 'button';
      c.setAttribute('aria-label', 'Cambiar el número de ' + p.nombre);
      c.onclick = () => cambiarNumero(p);
      datos.append(c);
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

  /* ---------- lista pegada ----------
     Acepta: "Ana 264…", "264… Ana", "Ana y Juan 264…", "Ana, Juan: 264…",
     nombres en renglones separados con el número debajo (o arriba), y nombres sin número.
     Un renglón en blanco corta el grupo. */
  function nombresEn(txt) {
    return txt
      .replace(/^\s*(\d{1,2}\s*[.)]\s+|[•*·▪‣-]\s*)/, '')            // viñetas y numeración
      .replace(/\b(cel(ular)?|tel([eé]fono)?|n[uú]mero|whats?app|wsp)\b\s*[.:]?/gi, ' ')
      .split(/\s*(?:[,;\/&+|\t:=()\[\]]|\s[-–—]\s|(?<=\s|^)[ye](?=\s|$))\s*/i)
      .map((n) => n.replace(/^[^\p{L}\d]+|[^\p{L}\d.]+$/gu, '').replace(/\s+/g, ' ').slice(0, 40))
      .filter((n) => /\p{L}/u.test(n));
  }
  function leerLista(texto) {
    const out = [];
    let sueltos = [];      // nombres que todavía esperan un número de abajo
    let deArriba = '';     // número que vino solo, antes de sus nombres
    for (const renglon of texto.split(/\r?\n/)) {
      if (!renglon.trim()) { sueltos = []; deArriba = ''; continue; }
      const nums = [...renglon.matchAll(/\+?\(?\d[\d ().\-–]{5,}\d/g)].filter((m) => m[0].replace(/\D/g, '').length >= 8);
      const trozos = []; let desde = 0;
      for (const m of nums) { trozos.push(renglon.slice(desde, m.index)); desde = m.index + m[0].length; }
      trozos.push(renglon.slice(desde));
      const grupos = trozos.map(nombresEn);
      const sumarA = (nombres, tel) => nombres.map((nombre) => { const p = { nombre, tel }; out.push(p); return p; });

      if (!nums.length) {                       // solo nombres
        const nuevos = sumarA(grupos[0], deArriba);
        if (!deArriba) sueltos.push(...nuevos);
      } else if (grupos.every((g) => !g.length)) {   // solo número
        const tel = nums[0][0].trim();
        if (sueltos.length) { sueltos.forEach((p) => { p.tel = tel; }); sueltos = []; deArriba = ''; }
        else deArriba = tel;
      } else {                                  // nombres y número en el mismo renglón
        const numeroPrimero = !grupos[0].length;
        nums.forEach((m, i) => sumarA(grupos[numeroPrimero ? i + 1 : i], m[0].trim()));
        if (!numeroPrimero) sumarA(grupos[nums.length], nums[nums.length - 1][0].trim());
        sueltos = []; deArriba = '';
      }
    }
    return out;
  }
  /* fin lista pegada */

  function filaLeida(p) {
    const f = el('div', 'leida'), n = el('input'), t = el('input'), q = el('button', 'enlace', 'Borrar');
    n.type = 'text'; n.value = p.nombre; n.maxLength = 40; n.className = 'n'; n.setAttribute('aria-label', 'Nombre');
    t.type = 'tel'; t.value = p.tel; t.maxLength = 22; t.className = 't'; t.placeholder = 'Sin número'; t.setAttribute('aria-label', 'Celular');
    q.type = 'button'; q.onclick = () => { f.remove(); $('revision').hidden = !$('leidos').children.length; };
    f.append(n, t, q); return f;
  }
  function cerrarRevision() { $('leidos').textContent = ''; $('revision').hidden = true; }
  $('leer').onclick = () => {
    const lista = leerLista($('pegado').value);
    if (!lista.length) return toast('No encontré nombres en la lista');
    cerrarRevision();
    lista.forEach((p) => $('leidos').append(filaLeida(p)));
    $('revision').hidden = false;
    $('revision').scrollIntoView({ block: 'start' });
  };
  $('confirmar').onclick = () => {          // las filas con problemas quedan para corregir
    let problema = '';
    [...$('leidos').children].forEach((f) => {
      const nombre = f.querySelector('.n').value.trim(), crudo = f.querySelector('.t').value.trim();
      const tel = crudo ? normalizar(crudo) : '';
      if (!nombre) return f.remove();
      if (tel === null) { problema = 'Revisá el número de ' + nombre; return; }
      if (!sumar(nombre, tel)) { problema = nombre + ' ya está. Sumale el apellido o borralo.'; return; }
      f.remove();
    });
    guardar(); pintar();
    if (problema) return toast(problema);
    cerrarRevision(); $('pegado').value = '';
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
  // Deshace el sorteo y deja la lista, para cambiarla o sortear otra vez.
  function deshacerSorteo() {
    if (Object.keys(estado.enviados).length && !confirm('Ya mandaste mensajes. Si volvés a sortear, esos enlaces quedan viejos y hay que mandarles a todos de nuevo. ¿Seguir?')) return false;
    estado.enlaces = null; estado.enviados = {}; guardar(); pintar();
    return true;
  }
  $('rehacer').onclick = deshacerSorteo;
  $('nuevoSorteo').onclick = () => {          // desde cero: personas nuevas. El título y el estilo quedan.
    if (estado.gente.length && !confirm('¿Empezar un sorteo nuevo? Se borran todos los participantes y el sorteo actual.')) return;
    estado.gente = []; estado.enlaces = null; estado.enviados = {};
    $('pegado').value = ''; $('form').reset(); cerrarRevision();
    guardar(); pintar(); abrirMenu(false); scrollTo(0, 0);
    toast('Listo. Cargá los participantes nuevos.');
  };
  $('quitarTodos').onclick = () => {
    if (!confirm('¿Quitar a los ' + estado.gente.length + ' participantes?')) return;
    estado.gente = []; estado.enviados = {}; guardar(); pintar();
  };

  /* ---------- menú lateral: título y estilo ---------- */
  function estiloActual() { return estado.estilo === 'estandar' ? 'estandar' : 'navidad'; }
  function vestir() {
    const e = estiloActual();
    ponerEstilo(e); ponerTitulo(estado.titulo, e);
    $('tituloEvento').placeholder = TITULOS[e];
    document.querySelector('input[name="estilo"][value="' + e + '"]').checked = true;
  }
  function abrirMenu(si) {
    $('menu').classList.toggle('abierto', si); $('menu').inert = !si; $('velo').hidden = !si;
    $('abrirMenu').setAttribute('aria-expanded', String(si));
  }
  $('abrirMenu').onclick = () => { abrirMenu(true); $('cerrarMenu').focus(); };
  $('cerrarMenu').onclick = $('velo').onclick = () => { abrirMenu(false); $('abrirMenu').focus(); };
  addEventListener('keydown', (e) => { if (e.key === 'Escape') abrirMenu(false); });
  $('tituloEvento').addEventListener('input', () => {
    estado.titulo = $('tituloEvento').value.trim(); guardar(); ponerTitulo(estado.titulo, estiloActual()); pintar();
  });
  document.querySelectorAll('input[name="estilo"]').forEach((r) => r.addEventListener('change', () => {
    estado.estilo = r.value; guardar(); vestir(); pintar();
  }));

  function arrancar() {
    const m = location.hash.match(/[#&]r=([^&]+)/);
    if (m) return mostrarRegalo(m[1]);
    $('revelar').hidden = true; $('organizar').hidden = false;
    $('abrirMenu').hidden = false;
    $('tituloEvento').value = estado.titulo || '';
    vestir();
    $('local').hidden = !/^(localhost|127\.0\.0\.1)$/.test(location.hostname);
    pintar();
  }
  addEventListener('hashchange', arrancar);
  arrancar();

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
