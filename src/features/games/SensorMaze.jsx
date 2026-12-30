import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useDrag } from '@use-gesture/react';
import { Goal, Hand, RotateCcw, Shuffle, Smartphone } from 'lucide-react';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego } from './comun.jsx';
import { Aviso, AvisoMotivo, BotonHerramienta, Cabecera, MOTIVOS_GIRO, MarcoSensor, anguloPantalla, detectarSensores, esTactil, iniciarBucle, mensajeAcierto, motivoSensores, pedirPermisoSensores, useMedidaEscena, vibrar } from './SensorUI.jsx';
import { ajustarEtiqueta } from '../../dominio/juegos/etiquetas.js';
import { GROSOR_POSTE, TABLERO, crearDetectorSacudida, golEn, inclinacionAEntrada, paso, postesDeArcos, suavizarLectura } from '../../dominio/juegos/fisica.js';
import { arcoDestacado, cajaPortero, mapasFutbol, porteroDe, salidaDelBalon, tableroFutbol, xPortero, zonasArcos } from '../../dominio/juegos/futbolLogica.js';
import { mezclar } from '../../dominio/comun/utilidades.js';
import { seguidasTras } from '../../dominio/comun/animo.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// Fútbol del saber (laberinto sensorial, 1.º de Básica)
// Lleva el balón inclinando el dispositivo (giroscopio · deviceorientation) hasta el arco de la respuesta
// correcta, esquivando a los defensas y a los porteros, que patrullan de lado a lado frente a cada arco.
// Agita el dispositivo (acelerómetro · devicemotion) para mezclar los arcos.
// Sin sensores (PC): flechas / WASD para mover, barra espaciadora para "agitar", o arrastrar la esfera.
// La cancha ocupa toda la pantalla: el tablero lógico se adapta a la forma de la escena (vertical u horizontal).
//
// { tipo: "laberinto-sensor", titulo?, instruccion?,
//   rondas: [{ pregunta, opciones: ["Avanzar", "Girar"], correcta: 0, explicacion? }] }

// Color de la placa de cada arco (texto blanco encima: contraste AA)
const COLORES = ['#1d4ed8', '#c2410c', '#7e22ce', '#be123c'];
const VIBRA_OK = 50;
const VIBRA_ROCE = 50;
const VIBRA_FALLO = [100, 50, 100];
const PAUSA_SACUDIDA = 600; // ms sin leer la inclinación tras cada pico de la sacudida
const ESPERA_CALIBRAR = 250; // ms de lecturas estables antes de fijar la posición «plana»

export default function SensorMaze({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const rondas = actividad.rondas || actividad.preguntas || [];
  const [fase, setFase] = useState('inicio'); // inicio | detectando | juego | fin
  const [modo, setModo] = useState('teclado'); // sensor | teclado
  const [motivo, setMotivo] = useState(null); // por qué no hay sensores (solo en táctil)
  const [detalle, setDetalle] = useState(null); // mensaje técnico del navegador (diagnóstico)
  const tactil = useMemo(esTactil, []);
  const uid = useId().replace(/:/g, '');
  const [i, setI] = useState(0);
  const [estado, setEstado] = useState('mezclar'); // mezclar | mover | pausa
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok'|'mal', texto }
  const [orden, setOrden] = useState([]); // índices de opciones en el orden en que se muestran
  const [mapa, setMapa] = useState(0);
  const [partida, setPartida] = useState(0);
  const [gol, setGol] = useState(null); // índice del arco donde se marcó (animación)
  const [falla, setFalla] = useState(null); // índice del arco equivocado (animación)

  const escena = useRef(null);
  // El campo se arma a la medida real de la escena (vertical u horizontal) y se vuelve a armar si cambia de forma.
  const { dim, tab } = useMedidaEscena(escena, fase === 'juego', tableroFutbol, TABLERO);
  const { ancho: W, alto: H, radio: R } = tab;
  const tabRef = useRef(tab);
  tabRef.current = tab;

  const ronda = rondas[i];
  const zonas = useMemo(() => zonasArcos(ronda?.opciones.length || 2, tab), [ronda, tab]);
  const paredes = useMemo(() => mapasFutbol(tab)[mapa % 3], [tab, mapa]);
  const porteros = useMemo(() => zonas.map(porteroDe), [zonas]);
  const solidos = useMemo(() => [...paredes, ...postesDeArcos(zonas)], [paredes, zonas]);

  // Estado de la simulación en refs (se actualiza 60 veces por segundo sin re-renderizar React)
  const sim = useRef({ pos: { x: 0, y: 0 }, vel: { x: 0, y: 0 } });
  const entradaTilt = useRef({ ax: 0, ay: 0 });
  const teclas = useRef(new Set());
  const arrastre = useRef(null); // { x, y } destino del puntero
  const base = useRef(null); // calibración del giroscopio (posición «plana»)
  const lectura = useRef(null); // inclinación suavizada
  const inicioCalib = useRef(0);
  const pausaSensor = useRef(0); // hasta cuándo se ignora la inclinación (durante una sacudida)
  const ultimoRoce = useRef(0);
  const ultimaSacudida = useRef(0);
  const seguidas = useRef(0); // aciertos seguidos (solo para la frase de ánimo; nunca se muestra)
  const giro = useRef(0); // rotación del balón al rodar
  const bola = useRef(null);
  const balon = useRef(null);
  const nodosPortero = useRef([]);
  const nodosArco = useRef([]);
  const svg = useRef(null);
  const estadoRef = useRef(estado);
  estadoRef.current = estado;

  const reiniciarBola = () => {
    sim.current = { pos: salidaDelBalon(tabRef.current), vel: { x: 0, y: 0 } };
  };

  const tabPrevio = useRef(null);
  useLayoutEffect(() => {
    if (!dim) return;
    const ant = tabPrevio.current;
    tabPrevio.current = tab;
    if (!ant) reiniciarBola();
    else if (ant !== tab) {
      const { pos, vel } = sim.current;
      sim.current = { pos: { x: (pos.x * tab.ancho) / ant.ancho, y: (pos.y * tab.alto) / ant.alto }, vel };
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, dim]);

  /** "Agitar": mezcla y revela los arcos (inicio de ronda) o los vuelve a mezclar. */
  const agitar = useCallback(() => {
    const ahora = performance.now();
    if (ahora - ultimaSacudida.current < 700 || estadoRef.current === 'pausa' || !ronda) return;
    ultimaSacudida.current = ahora;
    sonar('silbato');
    vibrar(VIBRA_OK);
    setOrden(mezclar(ronda.opciones.map((_, k) => k)));
    if (estadoRef.current === 'mezclar') {
      setEstado('mover');
      setAviso(null);
    }
  }, [ronda]);

  const nuevaRonda = (siguiente) => {
    setI(siguiente);
    setEstado('mezclar');
    setOrden([]);
    setMapa((m) => m + 1);
    setGol(null);
    setFalla(null);
    reiniciarBola();
  };

  /** La esfera entró en un arco: comprueba la respuesta. */
  const resolver = useRef(() => {});
  resolver.current = (zona) => {
    if (estadoRef.current !== 'mover') return;
    const opcion = orden[zona];
    setEstado('pausa');
    if (opcion === ronda.correcta) {
      vibrar([60, 40, 60, 40, 120]);
      sonar('gol');
      setAciertos((a) => a + 1);
      setGol(zona);
      seguidas.current = seguidasTras(seguidas.current, true);
      setAviso({ tipo: 'ok', texto: mensajeAcierto(seguidas.current, ronda.explicacion) });
      setTimeout(() => {
        setAviso(null);
        if (i + 1 >= rondas.length) setFase('fin');
        else nuevaRonda(i + 1);
      }, ronda.explicacion ? 2600 : 1800);
    } else {
      vibrar(VIBRA_FALLO);
      sonar('incorrecto');
      setFalla(zona);
      seguidas.current = 0;
      const v = vidas - 1;
      setVidas(v);
      setAviso({ tipo: 'mal', texto: v > 0 ? 'Ese no era. Inténtalo otra vez.' : 'Se acabaron las vidas.' });
      setTimeout(() => {
        if (v <= 0) return setFase('fin');
        reiniciarBola();
        setAviso(null);
        setFalla(null);
        setEstado('mover');
      }, 1100);
    }
  };

  // ---------- Sensores: giroscopio (inclinar) y acelerómetro (agitar) ----------
  useEffect(() => {
    if (fase !== 'juego' || modo !== 'sensor') return undefined;
    const quieta = () => {
      entradaTilt.current = { ax: 0, ay: 0 };
    };
    const orientar = (e) => {
      if (e.beta == null || e.gamma == null) return;
      const ahora = performance.now();
      // Durante una sacudida las lecturas son violentas: se ignoran por completo.
      if (ahora < pausaSensor.current) {
        lectura.current = null;
        return quieta();
      }
      lectura.current = suavizarLectura(lectura.current, e);
      if (!base.current) {
        // Calibra con la postura en que el niño sostiene el equipo, cuando ya está estable.
        if (!inicioCalib.current) inicioCalib.current = ahora;
        if (ahora - inicioCalib.current < ESPERA_CALIBRAR) return quieta();
        base.current = { ...lectura.current };
        inicioCalib.current = 0;
      }
      entradaTilt.current = inclinacionAEntrada(lectura.current, base.current, anguloPantalla());
    };
    const sacudida = crearDetectorSacudida();
    const mover = (e) => {
      if (!sacudida(e)) return;
      // Congela la esfera, olvida la calibración y vuelve a calibrar cuando termine de agitar.
      pausaSensor.current = performance.now() + PAUSA_SACUDIDA;
      base.current = null;
      inicioCalib.current = 0;
      sim.current = { pos: sim.current.pos, vel: { x: 0, y: 0 } };
      quieta();
      agitar();
    };
    window.addEventListener('deviceorientation', orientar);
    window.addEventListener('devicemotion', mover);
    return () => {
      window.removeEventListener('deviceorientation', orientar);
      window.removeEventListener('devicemotion', mover);
      entradaTilt.current = { ax: 0, ay: 0 };
    };
  }, [fase, modo, agitar]);

  // ---------- Teclado (siempre activo: accesibilidad en PC) ----------
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const MAPA_TECLAS = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
    const abajo = (e) => {
      if (e.target.closest?.('input, textarea, select')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) agitar();
        return;
      }
      const t = MAPA_TECLAS[e.code];
      if (t) {
        e.preventDefault();
        teclas.current.add(t);
      }
    };
    const arriba = (e) => {
      const t = MAPA_TECLAS[e.code];
      if (t) teclas.current.delete(t);
    };
    const soltarTodo = () => teclas.current.clear();
    window.addEventListener('keydown', abajo);
    window.addEventListener('keyup', arriba);
    window.addEventListener('blur', soltarTodo);
    return () => {
      window.removeEventListener('keydown', abajo);
      window.removeEventListener('keyup', arriba);
      window.removeEventListener('blur', soltarTodo);
      soltarTodo();
    };
  }, [fase, agitar]);

  // ---------- Bucle de física ----------
  useEffect(() => {
    if (fase !== 'juego' || !dim) return undefined;
    const cajas = porteros.map((p) => cajaPortero(p, 0));
    const todos = solidos.concat(cajas);
    nodosArco.current.forEach((g) => g?.removeAttribute('data-activa'));
    let destacado = -1;
    return iniciarBucle((t, dt) => {
      const k = teclas.current;
      let entrada = { ax: (k.has('r') ? 1 : 0) - (k.has('l') ? 1 : 0), ay: (k.has('d') ? 1 : 0) - (k.has('u') ? 1 : 0) };
      if (!entrada.ax && !entrada.ay && arrastre.current) {
        // Arrastre: la esfera acelera hacia el dedo/ratón (respeta las paredes)
        const { pos } = sim.current;
        entrada = { ax: (arrastre.current.x - pos.x) / 60, ay: (arrastre.current.y - pos.y) / 60 };
      }
      if (!entrada.ax && !entrada.ay) entrada = entradaTilt.current;
      if (estadoRef.current === 'pausa') entrada = { ax: 0, ay: 0 };
      if (estadoRef.current === 'mezclar') {
        // Arcos tapados: la esfera espera en la salida hasta que se mezclen.
        sim.current = { pos: salidaDelBalon(tab), vel: { x: 0, y: 0 } };
        entrada = { ax: 0, ay: 0 };
      }

      // Los porteros patrullan frente a cada arco: son sólidos que se mueven (se reutilizan los mismos rectángulos).
      const seg = t / 1000;
      for (let n = 0; n < porteros.length; n++) {
        const x = xPortero(porteros[n], seg);
        cajas[n].x = x - porteros[n].w / 2;
        nodosPortero.current[n]?.setAttribute('transform', `translate(${x.toFixed(1)} ${porteros[n].y + porteros[n].alto / 2})`);
      }

      const r = paso(sim.current, entrada, dt, todos, tab);
      sim.current = { pos: r.pos, vel: r.vel };
      if (r.impacto > 90 && t - ultimoRoce.current > 160) {
        ultimoRoce.current = t;
        vibrar(VIBRA_ROCE);
        sonar('patada');
      }
      // El balón gira al rodar (sentido según la dirección horizontal)
      const rodado = ((Math.hypot(r.vel.x, r.vel.y) * dt) / R) * (180 / Math.PI);
      giro.current = (giro.current + rodado * (r.vel.x < 0 ? -1 : 1)) % 360;
      if (bola.current) bola.current.setAttribute('transform', `translate(${r.pos.x} ${r.pos.y})`);
      if (balon.current) balon.current.setAttribute('transform', `rotate(${giro.current})`);

      // La placa del arco hacia el que va el balón se aclara (solo se toca el DOM cuando cambia)
      const nuevo = estadoRef.current === 'mover' ? arcoDestacado(r.pos, zonas, R) : -1;
      if (nuevo !== destacado) {
        nodosArco.current[destacado]?.removeAttribute('data-activa');
        nodosArco.current[nuevo]?.setAttribute('data-activa', '1');
        destacado = nuevo;
      }

      if (estadoRef.current === 'mover') {
        const z = golEn(r.pos, zonas);
        if (z >= 0) resolver.current(z);
      }
    });
  }, [fase, dim, solidos, zonas, porteros, tab, R]);

  // ---------- Arrastre con mouse / táctil ----------
  const puntoSvg = (e) => {
    const s = svg.current;
    if (!s) return null;
    const pt = s.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const m = s.getScreenCTM();
    if (!m) return null;
    const p = pt.matrixTransform(m.inverse());
    return { x: p.x, y: p.y };
  };
  // useDrag con umbral 0 (se activa ya en pointerdown): el balón rueda hacia el dedo mientras toca.
  // Solo actúa si no hay inclinación (lo decide el bucle rAF, que lee `arrastre`).
  const bindArrastre = useDrag(
    ({ event, first, last }) => {
      if (last) arrastre.current = null;
      else if (first) arrastre.current = puntoSvg(event);
      else if (arrastre.current) arrastre.current = puntoSvg(event);
    },
    { pointer: { capture: true, keys: false } },
  );

  /** Pide permiso y detecta el giroscopio. Debe llamarse directamente desde un clic. */
  const activarSensores = async () => {
    const permiso = pedirPermisoSensores(); // primero, para no perder el gesto del usuario
    setFase((f) => (f === 'inicio' ? 'detectando' : f));
    const { estado: r, detalle: d } = await permiso;
    const hay = r === 'ok' && (await detectarSensores());
    base.current = null;
    lectura.current = null;
    inicioCalib.current = 0;
    entradaTilt.current = { ax: 0, ay: 0 };
    setMotivo(motivoSensores(r, hay));
    setDetalle(hay ? null : d || null);
    setModo(hay ? 'sensor' : 'teclado');
    return hay;
  };

  const empezar = async () => {
    await activarSensores();
    reiniciarBola();
    setFase('juego');
  };

  const reiniciar = () => {
    setI(0);
    setVidas(maxVidas);
    setAciertos(0);
    setGol(null);
    setFalla(null);
    setAviso(null);
    setEstado('mezclar');
    setOrden([]);
    setPartida((n) => n + 1);
    seguidas.current = 0;
    reiniciarBola();
    setFase('juego');
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio' || fase === 'detectando')
    return (
      <InicioJuego
        requiereGesto="ios"
        icono={Goal}
        titulo={actividad.titulo || 'Fútbol del saber'}
        instruccion={actividad.instruccion || 'Lleva el balón al arco de la respuesta correcta, esquivando a los defensas y a los porteros.'}
        color="#16a34a"
        reglas={[
          `${maxVidas} vidas`,
          tactil ? 'Inclina el dispositivo o arrastra el dedo para mover el balón' : 'Flechas o WASD para mover el balón (o arrástralo con el mouse)',
          tactil ? 'Agita el dispositivo o toca el botón de mezclar para destapar los arcos' : 'Barra espaciadora (o el botón de mezclar) para destapar los arcos',
        ]}
        onJugar={empezar}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Marcaste ${aciertos} ${aciertos === 1 ? 'gol' : 'goles'}!`}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos, total: rondas.length, detalle: { modo } })}
      />
    );

  const oculto = estado === 'mezclar';
  const etiqueta = (n) => {
    const k = orden[n];
    return oculto || k == null ? '?' : ronda.opciones[k];
  };
  const interiorArcos = zonas[0] ? zonas[0].y + zonas[0].h : 0;

  return (
    <MarcoSensor clase="sx-futbol" key={partida}>
      <Cabecera actual={i} total={rondas.length} vidas={vidas} maxVidas={maxVidas} pregunta={ronda.pregunta}>
        {modo === 'sensor' && <BotonHerramienta Icono={RotateCcw} etiqueta="Recalibrar" onClick={() => { base.current = null; inicioCalib.current = 0; }} />}
        {modo === 'sensor' && <BotonHerramienta Icono={Hand} etiqueta="Usar el dedo" onClick={() => setModo('teclado')} />}
        {modo !== 'sensor' && tactil && motivo !== 'inseguro' && <BotonHerramienta Icono={Smartphone} etiqueta="Activar giroscopio" onClick={activarSensores} />}
      </Cabecera>

      <div ref={escena} className="sx-escena sx-cancha">
        <style>{ESTILOS_FUTBOL}</style>
        {dim && (
          <svg
            ref={svg}
            viewBox={`0 0 ${W} ${H}`}
            className={`sx-lienzo [&_*]:pointer-events-none${gol !== null ? ' fut-celebra' : ''}`}
            role="img"
            aria-label={`Cancha de fútbol. ${oculto ? 'Los arcos están tapados: agita o toca el botón de mezclar.' : `Arcos: ${orden.map((k) => ronda.opciones[k]).join(', ')}.`}`}
            {...bindArrastre()}
          >
            <defs>
              <pattern id={`${uid}-red`} width="8" height="8" patternUnits="userSpaceOnUse">
                <path d="M0 0 L8 8 M8 0 L0 8" stroke="#ffffff" strokeOpacity=".28" strokeWidth="1" />
              </pattern>
              <clipPath id={`${uid}-balon`}>
                <circle r={R} />
              </clipPath>
            </defs>

            {/* Césped a franjas */}
            {Array.from({ length: Math.ceil(H / 52) }, (_, n) => (
              <rect key={n} x="0" y={n * 52} width={W} height="52" fill={n % 2 ? '#2f9e57' : '#35ab5f'} />
            ))}
            {/* Líneas de la cancha (finas y suaves) */}
            <g fill="none" stroke="#ffffff" strokeOpacity=".55" strokeWidth="2.2">
              <rect x="5" y="5" width={W - 10} height={H - 10} rx="8" />
              {zonas.length > 0 && <rect x={zonas[0].x - 6} y="5" width={zonas[zonas.length - 1].x + zonas[zonas.length - 1].w - zonas[0].x + 12} height={interiorArcos + 30} />}
              <path d={`M${W / 2 - 54} ${H - 5} A 54 54 0 0 1 ${W / 2 + 54} ${H - 5}`} />
            </g>
            <circle cx={W / 2} cy={H - 34} r="3.5" fill="#ffffff" opacity=".6" />

            {/* Arcos: red, postes y placa con la respuesta */}
            {zonas.map((z, n) => {
              const texto = etiqueta(n);
              const anchoCaja = z.w - 2 * GROSOR_POSTE - 6;
              const ajuste = oculto ? { lineas: ['?'], tam: 26, alto: 28 } : ajustarEtiqueta(texto, anchoCaja - 8, { altoMax: 52, min: 9 });
              const altoCaja = Math.min(60, Math.max(38, ajuste.alto + 12));
              const centroY = z.y + 8 + altoCaja / 2;
              const interlinea = ajuste.tam * 1.12;
              const fondo = oculto ? '#475569' : COLORES[n % COLORES.length];
              const linea = z.y + z.h;
              return (
                <g
                  key={n}
                  className={`fut-arco${gol === n ? ' gol-red fut-ok' : ''}${falla === n ? ' fut-mal' : ''}`}
                  ref={(el) => {
                    nodosArco.current[n] = el;
                  }}
                >
                  <rect x={z.x} y="0" width={z.w} height={linea} fill="#0f172a" opacity=".18" />
                  <rect x={z.x} y="0" width={z.w} height={linea} fill={`url(#${uid}-red)`} />
                  <rect x={z.x} y="0" width={GROSOR_POSTE} height={linea} rx="2" fill="#ffffff" />
                  <rect x={z.x + z.w - GROSOR_POSTE} y="0" width={GROSOR_POSTE} height={linea} rx="2" fill="#ffffff" />
                  <rect x={z.x} y="0" width={z.w} height="5" fill="#ffffff" />
                  <rect className="fut-placa" x={z.x + GROSOR_POSTE + 3} y={z.y + 8} width={anchoCaja} height={altoCaja} rx="10" fill={fondo} />
                  <text
                    className="fut-texto"
                    x={z.x + z.w / 2}
                    y={centroY - ((ajuste.lineas.length - 1) * interlinea) / 2}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill="#fff"
                    fontWeight="900"
                    fontSize={ajuste.tam}
                    style={{ pointerEvents: 'none' }}
                  >
                    {ajuste.lineas.map((l, k) => (
                      <tspan key={k} x={z.x + z.w / 2} dy={k ? interlinea : 0}>
                        {l}
                      </tspan>
                    ))}
                  </text>
                  {gol === n && (
                    <g aria-hidden="true">
                      <circle className="fut-destello" cx={z.x + z.w / 2} cy={centroY} r="18" fill="none" stroke="#fde047" strokeWidth="5" />
                      {Array.from({ length: 12 }, (_, k) => {
                        const ang = (k / 12) * Math.PI * 2;
                        const d = 34 + (k % 3) * 14;
                        return (
                          <rect
                            key={k}
                            className="fut-trozo"
                            x={z.x + z.w / 2 - 3}
                            y={centroY - 3}
                            width="6"
                            height="9"
                            rx="1.5"
                            fill={['#facc15', '#ffffff', '#34d399', '#f472b6'][k % 4]}
                            style={{ '--dx': `${(Math.cos(ang) * d).toFixed(0)}px`, '--dy': `${(Math.sin(ang) * d + 10).toFixed(0)}px`, '--giro': `${(k % 2 ? 1 : -1) * (180 + k * 40)}deg` }}
                          />
                        );
                      })}
                    </g>
                  )}
                </g>
              );
            })}

            {/* Hinchada: cabezas con pompones al borde de la cancha; saltan al marcar gol */}
            <g aria-hidden="true">
              {Array.from({ length: Math.max(4, Math.floor(W / 30)) }, (_, k) => {
                const x = ((k + 0.5) * W) / Math.max(4, Math.floor(W / 30));
                return (
                  <g key={k} transform={`translate(${x.toFixed(1)} ${H - 2})`}>
                    <g className="fut-hincha" style={{ animationDelay: `${(k * 97) % 520}ms` }}>
                      <circle cy="-3" r="7.5" fill={['#e11d48', '#2563eb', '#f59e0b', '#7c3aed'][k % 4]} />
                      <circle cy="-9" r="4.6" fill="#d9a066" />
                      <circle className="fut-pompon" cx={k % 2 ? 8 : -8} cy="-15" r="3.4" fill="#fde047" />
                    </g>
                  </g>
                );
              })}
            </g>

            {/* Defensas (las paredes del laberinto) */}
            {paredes.map((p, n) => {
              const horizontal = p.w >= p.h;
              const largo = horizontal ? p.w : p.h;
              const cuantos = Math.max(1, Math.round(largo / 46));
              const sep = largo / cuantos;
              return (
                <g key={n}>
                  {Array.from({ length: cuantos }, (_, k) => {
                    const cx = horizontal ? p.x + sep * (k + 0.5) : p.x + p.w / 2;
                    const cy = horizontal ? p.y + p.h / 2 : p.y + sep * (k + 0.5);
                    return (
                      // Jugador visto desde arriba: sombra, hombros con camiseta, brazos y cabeza con pelo
                      <g key={k} transform={`translate(${cx} ${cy})${horizontal ? '' : ' rotate(90)'} scale(1.15)`}>
                        <ellipse cy="4" rx="12" ry="7" fill="#052e16" opacity=".22" />
                        <ellipse rx="11.5" ry="7" fill="#e11d48" />
                        <circle cx="-11" cy="1" r="2.8" fill="#d9a066" />
                        <circle cx="11" cy="1" r="2.8" fill="#d9a066" />
                        <circle r="5.2" fill="#d9a066" />
                        <path d="M-5.2 0 A5.2 5.2 0 0 1 5.2 0 Q0 -2.4 -5.2 0 Z" fill="#1f2937" />
                      </g>
                    );
                  })}
                </g>
              );
            })}

            {/* Porteros: patrullan de lado a lado frente a cada arco */}
            {porteros.map((p, n) => {
              const s = (p.w / 20) * 1.3;
              return (
                <g
                  key={n}
                  ref={(el) => {
                    nodosPortero.current[n] = el;
                  }}
                  transform={`translate(${p.cx} ${p.y + p.alto / 2})`}
                >
                  <g transform={`scale(${s.toFixed(2)})`}>
                    <ellipse cy="4" rx="15" ry="7" fill="#052e16" opacity=".25" />
                    <ellipse rx="10.5" ry="6.6" fill="#facc15" />
                    <path d="M-10.5 0 H10.5" stroke="#ca8a04" strokeWidth="1.6" opacity=".6" />
                    <circle cx="-15" cy="1.5" r="3.6" fill="#16a34a" />
                    <circle cx="15" cy="1.5" r="3.6" fill="#16a34a" />
                    <circle r="5.2" fill="#d9a066" />
                    <path d="M-5.2 0 A5.2 5.2 0 0 1 5.2 0 Q0 -2.4 -5.2 0 Z" fill="#7c2d12" />
                  </g>
                </g>
              );
            })}

            {/* Balón */}
            <g ref={bola} transform={`translate(${W / 2} ${H - 34})`}>
              <ellipse cx="3" cy={R - 1} rx={R * 0.9} ry={R * 0.35} fill="#052e16" opacity=".3" />
              <g ref={balon}>
                <circle r={R} fill="#ffffff" />
                <g clipPath={`url(#${uid}-balon)`} fill="#0f172a">
                  <polygon points={pentagono(0, 0, R * 0.36)} />
                  {[0, 72, 144, 216, 288].map((a) => {
                    const rad = ((a - 90) * Math.PI) / 180;
                    return <polygon key={a} points={pentagono(Math.cos(rad) * R * 0.98, Math.sin(rad) * R * 0.98, R * 0.32)} />;
                  })}
                </g>
                <circle r={R} fill="none" stroke="#0f172a" strokeWidth="1.4" />
              </g>
            </g>
          </svg>
        )}

        {dim && oculto && (
          <div className="sx-centro">
            <button type="button" className="sx-redondo" onClick={agitar} aria-label="Mezclar los arcos" title="Mezclar los arcos">
              <Shuffle className="size-9" aria-hidden="true" />
            </button>
          </div>
        )}

        {modo !== 'sensor' && tactil && motivo && <AvisoMotivo texto={MOTIVOS_GIRO[motivo]} detalle={detalle} />}
        <Aviso aviso={aviso} />
      </div>
    </MarcoSensor>
  );
}

/** Puntos de un pentágono regular (parches del balón). */
function pentagono(cx, cy, r) {
  return [0, 72, 144, 216, 288]
    .map((a) => {
      const rad = ((a - 90) * Math.PI) / 180;
      return `${(cx + Math.cos(rad) * r).toFixed(2)},${(cy + Math.sin(rad) * r).toFixed(2)}`;
    })
    .join(' ');
}

const ESTILOS_FUTBOL = `
.sx-cancha { background: #2f9e57; }
.fut-ok .fut-placa { fill: #16a34a; stroke: #fde047; stroke-width: 3; transform-box: fill-box; transform-origin: center; animation: fut-placa-ok .6s cubic-bezier(.3,1.6,.5,1) both; }
.fut-mal { animation: fut-sacude .5s ease-in-out both; }
.fut-mal .fut-placa { fill: #64748b; }
.fut-destello { transform-box: fill-box; transform-origin: center; animation: fut-destello .6s ease-out both; }
.fut-trozo { transform-box: fill-box; transform-origin: center; animation: fut-trozo .7s cubic-bezier(.2,.7,.4,1) both; }
.fut-hincha { animation: fut-hincha 1.8s ease-in-out infinite alternate; }
.fut-celebra .fut-hincha { animation: fut-salta .45s ease-out 3; }
.fut-pompon { transform-box: fill-box; transform-origin: center; }
.fut-celebra .fut-pompon { animation: fut-pompon .22s ease-in-out 6 alternate; }
@keyframes fut-placa-ok { 0% { transform: scale(.85); } 55% { transform: scale(1.18); } 100% { transform: scale(1); } }
@keyframes fut-sacude { 0%, 100% { transform: translateX(0); } 20% { transform: translateX(-7px); } 40% { transform: translateX(6px); } 60% { transform: translateX(-4px); } 80% { transform: translateX(3px); } }
@keyframes fut-destello { from { transform: scale(.5); opacity: 1; } to { transform: scale(3.2); opacity: 0; } }
@keyframes fut-trozo { from { transform: translate(0, 0) rotate(0) scale(1); opacity: 1; } 80% { opacity: 1; } to { transform: translate(var(--dx), var(--dy)) rotate(var(--giro)) scale(.6); opacity: 0; } }
@keyframes fut-hincha { from { transform: translateY(0); } to { transform: translateY(-2.5px); } }
@keyframes fut-salta { 0%, 100% { transform: translateY(0); } 45% { transform: translateY(-14px); } }
@keyframes fut-pompon { from { transform: rotate(-25deg) translateY(0); } to { transform: rotate(25deg) translateY(-3px); } }
@media (prefers-reduced-motion: reduce) { .fut-ok .fut-placa, .fut-mal, .fut-destello, .fut-trozo, .fut-hincha, .fut-celebra .fut-hincha, .fut-celebra .fut-pompon { animation: none; } .fut-destello, .fut-trozo { opacity: 0; } }
.sx-centro { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; z-index: 4; background: rgb(15 23 42 / .22); }
.fut-arco[data-activa] .fut-placa { fill: #fef9c3; stroke: #facc15; stroke-width: 3; }
.fut-arco[data-activa] .fut-texto { fill: #0f172a; }
`;
