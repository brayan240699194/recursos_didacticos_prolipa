import { useCallback, useEffect, useRef, useState } from 'react';
import ActivityRenderer, { esJuegoDe } from '../lesson/ActivityRenderer.jsx';
import AjusteAPantalla from '../../ui/componentes/AjusteAPantalla.jsx';
import Cargando from '../../ui/componentes/Cargando.jsx';
import { armarActividad } from '../../dominio/contenido/recursoPlataforma.js';
import { activarModoEvaluacion, alPublicarAyuda, esTextoDeRacha, quitarRacha, textoDeEvaluacion } from '../../dominio/comun/modoEvaluacion.js';

// Modo incrustado: la Plataforma Prolipa (Vue) abre esta pantalla en un iframe y le manda el recurso
// por postMessage. Aquí no hay login, Firebase ni API propia: la plataforma pone los datos y guarda el resultado.
//
//   iframe → padre  { source:'rd', type:'listo' }
//   padre  → iframe { source:'rd', type:'cargar', recurso:{ tipo, titulo, config, puntaje_max }, preguntas:[…], ocultarRacha? }
//   iframe → padre  { source:'rd', type:'empezo' }   (primer toque o tecla del estudiante)
//   iframe → padre  { source:'rd', type:'resultado', aciertos, total, detalle, segundos }
//   iframe → padre  { source:'rd', type:'error', mensaje }

function origenDelPadre() {
  try {
    return document.referrer ? new URL(document.referrer).origin : '*';
  } catch {
    return '*';
  }
}

const ATRIBUTOS_TEXTO = ['aria-label', 'title', 'alt', 'placeholder'];
const NO_TOCAR = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT']);

const PISTA_RACHA = /🔥|🛡|racha|combo|seguid[oa]s|escudo|×/i;

/**
 * En una evaluación no hay rachas, combos ni escudos: si una cajita solo trae eso («🔥 ×1.5», «¡3 seguidas!», «Escudo con 5 seguidas») se oculta entera;
 * si es una frase («… ¡Mejor racha: 3! 🔥») solo se le quita esa parte. Solo mira textos cortos que traen alguna pista, para no tocar preguntas ni respuestas.
 */
function limpiarRacha(nodo, valor) {
  const padre = nodo.parentElement;
  if (!padre || NO_TOCAR.has(padre.tagName)) return;
  const corto = valor.length <= 60;
  if (corto && PISTA_RACHA.test(valor) && esTextoDeRacha(padre.textContent)) {
    if (!padre.hasAttribute('data-sin-racha')) padre.setAttribute('data-sin-racha', '');
    return;
  }
  // la cajita se reutiliza con otro texto: vuelve a mostrarse
  if (padre.hasAttribute('data-sin-racha') && !esTextoDeRacha(padre.textContent)) padre.removeAttribute('data-sin-racha');
  if (valor.length <= 200 && PISTA_RACHA.test(valor)) {
    const limpio = quitarRacha(valor);
    if (limpio !== valor.trim()) {
      const inicio = valor.match(/^\s*/)[0];
      const fin = limpio ? valor.match(/\s*$/)[0] : '';
      nodo.nodeValue = (limpio ? inicio : '') + limpio + fin;
    }
  }
}

/** Pasa por el árbol y cambia «juego/jugar» por palabras de evaluación (textos y atributos visibles o leídos en voz alta). */
function limpiarTextos(raiz) {
  if (!raiz) return;
  if (raiz.nodeType === Node.TEXT_NODE) {
    let valor = raiz.nodeValue;
    const nuevo = textoDeEvaluacion(valor);
    if (nuevo !== valor) {
      raiz.nodeValue = nuevo;
      valor = nuevo;
    }
    limpiarRacha(raiz, valor);
    return;
  }
  if (raiz.nodeType !== Node.ELEMENT_NODE || NO_TOCAR.has(raiz.tagName)) return;
  for (const a of ATRIBUTOS_TEXTO) {
    const v = raiz.getAttribute(a);
    if (v) {
      const nuevo = textoDeEvaluacion(v);
      if (nuevo !== v) raiz.setAttribute(a, nuevo);
    }
  }
  raiz.childNodes.forEach(limpiarTextos);
}

/** Mientras la plataforma guarda la evaluación. Si tarda demasiado (sin conexión), ofrece reenviar el mismo resultado. */
function EnvioPendiente({ onReintentar }) {
  const [tarda, setTarda] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setTarda(true), 12000);
    return () => clearTimeout(t);
  }, []);
  if (!tarda) return <Cargando texto="Guardando tu evaluación…" />;
  return (
    <div className="mx-auto mt-16 max-w-sm p-6 text-center">
      <p className="text-lg font-black">No se pudo confirmar el guardado</p>
      <p className="mt-2 text-suave">Revisa tu conexión y vuelve a enviar. Tus respuestas no se pierden.</p>
      <button type="button" className="mt-5 rounded-xl bg-marca-700 px-5 py-2.5 font-extrabold text-white" onClick={onReintentar}>
        Enviar de nuevo
      </button>
    </div>
  );
}

/**
 * Sin portada propia, un juego con sonido crea su AudioContext antes del primer toque y el navegador lo deja en pausa.
 * Se anotan los contextos y se reanudan en cuanto el estudiante toca o pulsa una tecla (la plataforma ya delega el audio al iframe).
 */
function vigilarAudio() {
  const Original = window.AudioContext || window.webkitAudioContext;
  if (!Original || Original.__vigilado) return;
  const contextos = new Set();
  class Vigilado extends Original {
    constructor(...args) {
      super(...args);
      contextos.add(this);
    }
  }
  Vigilado.__vigilado = true;
  window.AudioContext = Vigilado;
  if (window.webkitAudioContext) window.webkitAudioContext = Vigilado;
  const reanudar = () => contextos.forEach((c) => c.state === 'suspended' && c.resume().catch(() => {}));
  window.addEventListener('pointerdown', reanudar, true);
  window.addEventListener('keydown', reanudar, true);
}

export default function Embebido() {
  const [estado, setEstado] = useState({ fase: 'espera' }); // espera | jugando | fin | error
  const [partida, setPartida] = useState(0);
  const inicio = useRef(Date.now());
  const origen = useRef(origenDelPadre());

  const avisar = useCallback((msg) => {
    if (window.parent !== window) window.parent.postMessage({ source: 'rd', ...msg }, origen.current);
  }, []);

  // El iframe vive dentro de la plataforma (tema claro): no sigue el modo oscuro del equipo, salvo que el padre lo pida.
  useEffect(() => {
    document.documentElement.classList.remove('oscuro');
  }, []);

  useEffect(() => {
    let vivo = true;
    let recibido = false;
    // El catálogo de plantillas se empieza a pedir ya, en paralelo a la espera de los datos (antes se pedía después y sumaba tiempo).
    const catalogo = import('../admin/formularios.jsx');
    catalogo.catch(() => {});
    const alRecibir = async (e) => {
      if (e.source !== window.parent || e.data?.source !== 'rd') return;
      if (e.data.type === 'tema') {
        document.documentElement.classList.toggle('oscuro', e.data.tema === 'oscuro');
        return;
      }
      if (e.data.type !== 'cargar' || recibido) return; // la plataforma puede responder más de una vez al saludo: solo vale la primera
      recibido = true;
      clearInterval(saludo);
      try {
        const { TIPOS } = await catalogo;
        const { recurso, preguntas } = e.data;
        document.documentElement.classList.toggle('oscuro', e.data.tema === 'oscuro');
        // Todo lo que se abre aquí es una evaluación: sin rachas ni combos para nadie (estudiante, docente o administrador).
        activarModoEvaluacion(true, { mostrarNota: e.data.mostrarNota !== false, vistaPrevia: e.data.vistaPrevia === true });
        // Avisa a la plataforma cuando el estudiante empieza (primer toque o tecla): ahí arranca el reloj de la evaluación.
        const empezar = (ev) => {
          if (ev.type === 'keydown' && ev.key === 'Escape') return;
          window.removeEventListener('pointerdown', empezar, true);
          window.removeEventListener('keydown', empezar, true);
          avisar({ type: 'empezo' });
        };
        window.addEventListener('pointerdown', empezar, true);
        window.addEventListener('keydown', empezar, true);
        document.documentElement.classList.add('sin-racha');
        const plantilla = TIPOS[recurso?.tipo]?.nuevo;
        if (!plantilla) throw new Error('La plantilla «' + recurso?.tipo + '» no existe.');
        const r = armarActividad(recurso, preguntas, plantilla);
        if (!r.actividad) throw new Error(r.error || 'No se pudo armar el recurso.');
        if (!vivo) return;
        inicio.current = Date.now();
        setPartida((n) => n + 1);
        setEstado({ fase: 'jugando', actividad: r.actividad, usadas: r.usadas, omitidas: r.omitidas });
      } catch (err) {
        if (!vivo) return;
        setEstado({ fase: 'error', mensaje: err.message });
        avisar({ type: 'error', mensaje: err.message });
      }
    };
    window.addEventListener('message', alRecibir);
    vigilarAudio();
    // La instrucción de la plantilla (la que antes estaba en su portada) viaja a la plataforma para mostrarse arriba.
    const bajaAyuda = alPublicarAyuda((a) => avisar({ type: 'ayuda', titulo: a.titulo, instruccion: a.instruccion, reglas: a.reglas }));
    avisar({ type: 'listo' });
    // Si la plataforma aún no estaba escuchando cuando se envió el saludo, se repite hasta que responda (nunca queda esperando).
    const saludo = setInterval(() => avisar({ type: 'listo' }), 400);
    // En una evaluación nadie debe leer «juego» ni «jugar»: se corrige lo que pinten los juegos, ahora y después.
    const observador = new MutationObserver((cambios) => {
      for (const c of cambios) {
        if (c.type === 'characterData') limpiarTextos(c.target);
        else if (c.type === 'attributes') limpiarTextos(c.target);
        else c.addedNodes.forEach(limpiarTextos);
      }
    });
    observador.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATRIBUTOS_TEXTO });
    limpiarTextos(document.body);
    return () => {
      vivo = false;
      clearInterval(saludo);
      bajaAyuda();
      observador.disconnect();
      window.removeEventListener('message', alRecibir);
    };
  }, [avisar]);

  const alTerminar = useCallback(
    (res) => {
      const segundos = Math.round((Date.now() - inicio.current) / 1000);
      avisar({ type: 'resultado', aciertos: res?.aciertos ?? 0, total: res?.total ?? 0, detalle: res?.detalle ?? null, segundos });
      setEstado((s) => ({ ...s, fase: 'fin', res }));
    },
    [avisar],
  );

  if (estado.fase === 'espera') return <Cargando texto="Preparando evaluación…" />;

  if (estado.fase === 'error')
    return (
      <div className="mx-auto max-w-md p-8 text-center">
        <p className="text-lg font-black">No se pudo abrir el recurso</p>
        <p className="mt-2 text-suave">{estado.mensaje}</p>
      </div>
    );

  // La plataforma guarda el resultado y cierra esta pantalla: aquí no hay otra vista que «terminaste» ni «reintentar».
  if (estado.fase === 'fin') return <EnvioPendiente onReintentar={() => alTerminar(estado.res)} />;

  return (
    // Igual que la vista previa del panel de plantillas: el juego se acomoda al alto y ancho disponibles, sin franjas vacías.
    <main className="vista-completa relative h-dvh w-full overflow-hidden">
      <div className="absolute inset-0">
        {esJuegoDe(estado.actividad) ? (
          <ActivityRenderer key={partida} actividad={estado.actividad} onComplete={alTerminar} ajustar />
        ) : (
          <AjusteAPantalla key={partida}>
            <ActivityRenderer actividad={estado.actividad} onComplete={alTerminar} />
          </AjusteAPantalla>
        )}
      </div>
    </main>
  );
}
