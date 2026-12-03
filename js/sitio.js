// Blas de Rosales — la home (sin dependencias)

const WHATSAPP = '5493548632624';

// Nav: línea de abajo cuando se despega del borde
const nav = document.querySelector('[data-nav]');
const marcarNav = () => nav.classList.toggle('is-pegada', window.scrollY > 8);
marcarNav();
window.addEventListener('scroll', marcarNav, { passive: true });

// En el celular, el "Reservar mesa" del menú se esconde mientras se ve el del hero
const hero = document.getElementById('inicio');
new IntersectionObserver(([e]) => nav.classList.toggle('con-hero', e.isIntersecting), {
  rootMargin: `-${nav.offsetHeight}px 0px -45% 0px`,
}).observe(hero.querySelector('.hero__acciones'));

// En el celular, las listas largas de la carta muestran 6 y un botón para ver el resto
if (matchMedia('(max-width: 780px)').matches) {
  document.querySelectorAll('.carta .platos:not(.platos--lista)').forEach((ul) => {
    const platos = [...ul.children];
    if (platos.length <= 8) return;
    platos.slice(6).forEach((p) => p.classList.add('is-recortado'));
    const mas = document.createElement('button');
    mas.type = 'button';
    mas.className = 'platos__mas';
    mas.textContent = `Ver los ${platos.length} ${ul.closest('#vinos') ? 'vinos' : 'platos'}`;
    mas.addEventListener('click', () => {
      platos.forEach((p) => p.classList.remove('is-recortado'));
      mas.remove();
    });
    ul.after(mas);
  });
}

// Carta en pestañas
const lista = document.querySelector('[data-pestanas]');
const pestanas = [...lista.querySelectorAll('[role="tab"]')];
const carta = document.getElementById('carta');
const rombo = lista.querySelector('[data-rombo]');

// El rombo de la marca se para debajo del centro del texto de la pestaña activa
function ubicarRombo(pestana) {
  const estilo = getComputedStyle(pestana);
  const izq = pestana.offsetLeft + parseFloat(estilo.paddingLeft);
  const ancho = pestana.clientWidth - parseFloat(estilo.paddingLeft) - parseFloat(estilo.paddingRight);
  rombo.style.setProperty('--x', `${izq + ancho / 2 - rombo.getBoundingClientRect().width / 2}px`);
}
const activa = () => pestanas.find((p) => p.getAttribute('aria-selected') === 'true');
ubicarRombo(activa());
window.addEventListener('resize', () => ubicarRombo(activa()));
document.fonts?.ready.then(() => ubicarRombo(activa()));

function elegir(pestana, { enfocar = false, subir = false } = {}) {
  pestanas.forEach((p) => {
    const activa = p === pestana;
    p.setAttribute('aria-selected', String(activa));
    p.tabIndex = activa ? 0 : -1;
    document.getElementById(p.getAttribute('aria-controls')).hidden = !activa;
  });
  if (enfocar) pestana.focus();
  pestana.scrollIntoView({ block: 'nearest', inline: 'center' });
  ubicarRombo(pestana);
  // Si se cambia de pestaña con la lista ya pegada arriba, volver al principio de la carta
  if (subir && lista.getBoundingClientRect().top <= nav.offsetHeight + 1) {
    const abierto = document.getElementById(pestana.getAttribute('aria-controls'));
    window.scrollTo({ top: abierto.getBoundingClientRect().top + window.scrollY - nav.offsetHeight - lista.offsetHeight - 24, behavior: 'instant' });
  }
}

pestanas.forEach((p, i) => {
  p.addEventListener('click', () => elegir(p, { subir: true }));
  p.addEventListener('keydown', (e) => {
    const destino = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: pestanas.length - 1 }[e.key];
    if (destino === undefined) return;
    e.preventDefault();
    elegir(pestanas[(destino + pestanas.length) % pestanas.length], { enfocar: true, subir: true });
  });
});

// Un enlace a #vinos (o a cualquier sección de la carta) abre esa pestaña
function abrirDesdeHash() {
  const pestana = pestanas.find((p) => `#${p.getAttribute('aria-controls')}` === location.hash);
  if (!pestana) return;
  elegir(pestana);
  carta.scrollIntoView();
}
window.addEventListener('hashchange', abrirDesdeHash);
abrirDesdeHash();

// Reserva: arma el mensaje y abre WhatsApp
const reserva = document.querySelector('[data-reserva]');
const dia = reserva.elements.dia;
const hora = reserva.elements.hora;
const noche = hora.querySelector('[data-noche]');
const aviso = reserva.querySelector('[data-aviso]');
const iso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const fechaDe = (valor) => { const [a, m, d] = valor.split('-').map(Number); return new Date(a, m - 1, d); };
dia.min = iso(new Date());
dia.value = iso(new Date());

// Domingo a la noche está cerrado
function revisarDomingo() {
  const domingo = dia.value && fechaDe(dia.value).getDay() === 0;
  noche.disabled = domingo;
  if (domingo && hora.selectedOptions[0].parentElement === noche) hora.value = '13:00';
  aviso.textContent = domingo ? 'Los domingos abrimos sólo al mediodía.' : '';
}
dia.addEventListener('change', revisarDomingo);
revisarDomingo();

// Con +8 aparece la aclaración de grupos
const ayudaGrupo = reserva.querySelector('[data-grupo]');
[...reserva.elements.personas].forEach((x) => x.addEventListener('change', () => {
  ayudaGrupo.hidden = reserva.elements.personas.value !== 'más de 8';
}));

// Sugeridor: con las ganas, cuántos son y si alguien no come carne, arma una idea de qué pedir.
// Los platos salen de datos/sugerencias.json (los embebe scripts/pagina.py).
const SUG = JSON.parse(document.getElementById('sugerencias').textContent);
const ganasPor = Object.fromEntries(SUG.ganas.map((g) => [g.id, g]));
const sugerencia = reserva.querySelector('[data-sugerencia]');
const sugLista = reserva.querySelector('[data-sugerencia-lista]');
let vuelta = 0;
let filas = null;

const toma = (lista, i) => lista[i % lista.length];
const cuantos = () => {
  const valor = reserva.elements.personas.value;
  return valor === 'más de 8' ? 9 : Number(valor);
};

function armar() {
  const g = ganasPor[reserva.elements.ganas.value];
  if (!g) return null;
  const n = cuantos();
  const sinCarne = reserva.elements.sin_carne.checked;
  let principales = [];
  let conParrillada = false;
  if (g.para_dos) {
    // A la leña: la parrillada es para dos, así que se cuenta a los que comen carne
    const m = sinCarne ? n - 1 : n;
    if (m === 1) principales.push(toma(g.uno, vuelta));
    if (m > 1) {
      const pares = Math.floor(m / 2);
      let cuanto = ' (una cada dos)';
      if (n < 9) cuanto = pares > 1 ? ` × ${pares} (una cada dos)` : m === n && n === 2 ? ' (para los dos)' : ' (para dos)';
      principales.push({ ...g.para_dos, t: g.para_dos.t + cuanto });
      if (m % 2 && n < 9) principales.push(toma(g.cortes, vuelta));
      conParrillada = true;
    }
    if (sinCarne) principales.push(toma(g.sin_carne, vuelta));
  } else {
    const k = Math.min(n, 3);
    principales = Array.from({ length: k }, (_, i) => toma(g.principales, vuelta * k + i));
    if (sinCarne) {
      const sinRepetir = g.sin_carne.filter((x) => !principales.some((p) => p.t === x.t));
      principales[k - 1] = toma(sinRepetir.length ? sinRepetir : g.sin_carne, vuelta);
    }
  }
  // Para uno, el vino va por copa o en media botella
  const vino = n === 1 && g.copa ? g.copa : toma(g.vinos, vuelta);
  // La parrillada ya trae empanada, provoleta y achuras: al lado, algo que no traiga
  let entrada = [n === 1 ? 'Para empezar' : 'Para compartir', toma(sinCarne ? SUG.compartir_sin_carne : g.compartir, vuelta)];
  if (conParrillada) entrada = ['Para acompañar', toma(sinCarne ? SUG.compartir_sin_carne : g.acompanar, vuelta)];
  return [
    [entrada[0], [entrada[1]]],
    [principales.length > 1 ? 'Principales' : 'Principal', principales],
    ['Vino', [vino]],
    ['Postre', [toma(SUG.postres, vuelta)]],
  ];
}

function mostrarSugerencia() {
  filas = armar();
  sugerencia.hidden = !filas;
  if (!filas) return;
  sugLista.replaceChildren(...filas.map(([titulo, platos]) => {
    const fila = document.createElement('div');
    fila.className = 'sugerencia__fila';
    const dt = document.createElement('dt');
    dt.textContent = titulo;
    const dd = document.createElement('dd');
    platos.forEach((p) => {
      const linea = document.createElement('span');
      linea.textContent = p.t;
      if (p.aviso) {
        const nota = document.createElement('small');
        nota.textContent = p.aviso;
        linea.append(' ', nota);
      }
      dd.append(linea);
    });
    fila.append(dt, dd);
    return fila;
  }));
}

['ganas', 'personas', 'sin_carne'].forEach((campo) => {
  const el = reserva.elements[campo];
  (el instanceof RadioNodeList ? [...el] : [el]).forEach((x) => x.addEventListener('change', mostrarSugerencia));
});
reserva.querySelector('[data-otra]').addEventListener('click', () => { vuelta += 1; mostrarSugerencia(); });

// Mozo virtual: le pregunta a /api/recomendar (una función de Vercel que tiene la key y la carta).
// La charla se guarda acá y se manda entera en cada consulta.
const API = /(^|\.)vercel\.app$|^(localhost|127\.0\.0\.1)$/.test(location.hostname)
  ? '/api/recomendar'
  : 'https://blas-de-rosales.vercel.app/api/recomendar';
const mozo = document.querySelector('[data-mozo]');
const panel = mozo.querySelector('.mozo__panel');
const abrir = mozo.querySelector('[data-mozo-abrir]');
const charla = mozo.querySelector('[data-charla]');
const pregunta = mozo.querySelector('[data-pregunta]');
const preguntar = mozo.querySelector('[data-preguntar]');
const historial = [];
let pensando = false;

function burbuja(quien, texto) {
  const p = document.createElement('p');
  p.className = `mozo__msg mozo__msg--${quien}`;
  p.textContent = texto;
  charla.append(p);
  charla.scrollTop = charla.scrollHeight;
  return p;
}

const atajos = mozo.querySelector('[data-atajos]');
const velo = document.querySelector('[data-mozo-velo]');
let ultimaPregunta = null;

// Deja la pregunta del cliente arriba, para leer la respuesta desde el principio
function mostrarDesde(el) {
  charla.scrollTop = Math.max(0, el.offsetTop - charla.offsetTop - 12);
}

// Los renglones "Principal: …" se muestran con el rótulo chico arriba y el plato abajo;
// el resto del texto queda como párrafo. Todo con textContent: nada de HTML desde la respuesta.
function escribirRespuesta(el, texto) {
  const renglones = texto.split('\n').map((r) => r.trim()).filter(Boolean);
  el.classList.add('is-lista');
  el.replaceChildren(...renglones.map((r) => {
    // El renglón "Aviso: …" (celiaquía, alergias) va al pie, en tono menor y separado
    const aviso = r.match(/^aviso:\s*(.+)$/i);
    if (aviso) {
      const nota = document.createElement('span');
      nota.className = 'mozo__aviso';
      nota.textContent = aviso[1].charAt(0).toUpperCase() + aviso[1].slice(1);
      return nota;
    }
    const m = r.match(/^([^:«»]{2,28}):\s+(.+)$/);
    if (!m) {
      const suelto = document.createElement('span');
      suelto.className = 'mozo__suelto';
      suelto.append(...conPlatos(r));
      return suelto;
    }
    const item = document.createElement('span');
    item.className = 'mozo__item';
    const rotulo = document.createElement('span');
    rotulo.className = 'mozo__rotulo';
    rotulo.textContent = m[1];
    const plato = document.createElement('span');
    plato.className = 'mozo__linea';
    plato.append(...conPlatos(m[2]));
    item.append(rotulo, plato);
    return item;
  }));
  // El aviso siempre al final, aunque la IA lo haya puesto antes
  el.querySelectorAll('.mozo__aviso').forEach((a) => el.append(a));
}

// Los nombres entre «» son platos o vinos de la carta: se muestran sin las comillas y marcados
function conPlatos(texto) {
  return texto.split(/(«[^»]+»)/).filter(Boolean).map((parte) => {
    if (!parte.startsWith('«')) return document.createTextNode(parte);
    const plato = document.createElement('span');
    plato.className = 'mozo__plato';
    plato.textContent = parte.slice(1, -1);
    return plato;
  });
}

async function consultar(desdeAtajo) {
  const texto = (desdeAtajo ?? pregunta.value).trim();
  if (!texto || pensando) return;
  pensando = true;
  preguntar.disabled = true;
  pregunta.value = '';
  atajos.hidden = true;
  historial.push({ role: 'user', content: texto });
  ultimaPregunta = burbuja('cliente', texto);
  const espera = burbuja('mozo', 'Pensando…');
  espera.classList.add('mozo__msg--espera');
  try {
    const r = await fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mensajes: historial }),
    });
    const datos = await r.json().catch(() => ({}));
    if (!r.ok || !datos.respuesta) throw new Error(datos.error || 'sin respuesta');
    historial.push({ role: 'assistant', content: datos.respuesta });
    espera.classList.remove('mozo__msg--espera');
    escribirRespuesta(espera, datos.respuesta);
  } catch (err) {
    historial.pop();
    espera.classList.remove('mozo__msg--espera');
    espera.classList.add('mozo__msg--error');
    espera.textContent = 'No pudimos consultarlo ahora. Probá con las ideas de la reserva o preguntale al salón.';
  }
  pensando = false;
  preguntar.disabled = false;
  pregunta.placeholder = 'Preguntá otra cosa…';
  mostrarDesde(ultimaPregunta);
}

mozo.querySelector('[data-mozo-form]').addEventListener('submit', (e) => { e.preventDefault(); consultar(); });
mozo.querySelectorAll('[data-atajo]').forEach((b) => b.addEventListener('click', () => consultar(b.textContent)));

// La pestaña flotante abre y cierra el chat; Escape, el velo o la cruz lo cierran
const enCelular = matchMedia('(max-width: 520px)');
function alternarMozo(abierto, { devolverFoco = true } = {}) {
  panel.hidden = !abierto;
  velo.hidden = !(abierto && enCelular.matches);
  abrir.setAttribute('aria-expanded', String(abierto));
  mozo.classList.toggle('is-abierto', abierto);
  if (abierto) {
    if (!enCelular.matches) pregunta.focus({ preventScroll: true });
    if (ultimaPregunta) mostrarDesde(ultimaPregunta);
  } else if (devolverFoco) abrir.focus({ preventScroll: true });
}
abrir.addEventListener('click', () => alternarMozo(panel.hidden));
document.querySelectorAll('[data-abrir-mozo]').forEach((b) => b.addEventListener('click', () => {
  mozo.classList.remove('is-escondido');
  alternarMozo(true);
}));
velo.addEventListener('click', () => alternarMozo(false));
mozo.querySelectorAll('[data-mozo-cerrar]').forEach((el) => el.addEventListener('click', () => {
  if (!panel.hidden) alternarMozo(false, { devolverFoco: el.tagName === 'BUTTON' });
}));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) alternarMozo(false); });

// El botón del mozo aparece recién después de la franja de datos, así no tapa la dirección ni el hero
const franja = document.querySelector('.datos');
new IntersectionObserver(([e]) => {
  const pasada = !e.isIntersecting && e.boundingClientRect.top < 0;
  mozo.classList.toggle('is-escondido', !pasada && panel.hidden);
}).observe(franja);
let ultimoY = window.scrollY;
window.addEventListener('scroll', () => {
  const y = window.scrollY;
  if (Math.abs(y - ultimoY) < 12) return;
  mozo.classList.toggle('is-compacto', y > ultimoY && enCelular.matches);
  ultimoY = y;
}, { passive: true });
new IntersectionObserver(([e]) => mozo.classList.toggle('en-reserva', e.isIntersecting), { threshold: .25 })
  .observe(document.getElementById('reservas'));

const enLista = (xs) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs.at(-1)}` : xs[0]);

reserva.addEventListener('submit', (e) => {
  e.preventDefault();
  if (!dia.value) {
    aviso.textContent = 'Elegí el día de la reserva.';
    dia.focus();
    return;
  }
  const fecha = fechaDe(dia.value).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' });
  const personas = reserva.elements.personas.value;
  const nombre = reserva.elements.nombre.value.trim();
  const notas = reserva.elements.notas.value.trim();
  let texto = `Hola! Quiero reservar una mesa para ${personas} ${personas === '1' ? 'persona' : 'personas'} el ${fecha} a las ${hora.value}.`;
  if (nombre) texto += `\nA nombre de: ${nombre}`;
  if (notas) texto += `\nAclaraciones: ${notas}`;
  if (filas && reserva.elements.sumar.checked) {
    texto += `\n${personas === '1' ? 'Me' : 'Nos'} tienta: ${enLista(filas.flatMap(([, platos]) => platos.map((p) => p.t)))}.`;
  }
  aviso.textContent = 'Abriendo WhatsApp…';
  window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
});

// Entradas suaves: pocos bloques, una sola vez. Sin JS (o con movimiento reducido) se ven igual.
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const bloques = document.querySelectorAll('.nosotros__grilla > div:first-child, .nosotros__foto, .carta__cabeza, .reservas__texto');
  const ver = new IntersectionObserver((entradas) => entradas.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add('is-visible');
    ver.unobserve(e.target);
  }), { rootMargin: '0px 0px -10% 0px' });
  bloques.forEach((b) => {
    b.classList.add('entra');
    if (b.classList.contains('nosotros__foto--cava')) b.style.transitionDelay = '.15s';
    ver.observe(b);
  });
}

document.querySelectorAll('[data-anio]').forEach((el) => { el.textContent = new Date().getFullYear(); });
