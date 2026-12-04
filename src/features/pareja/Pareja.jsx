import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Copy, LogIn, Rocket, Share2, Users, WifiOff } from 'lucide-react';
import { useCurriculum } from '../../context/CurriculumContext.jsx';
import { useProgress } from '../../context/ProgressContext.jsx';
import { Avatar } from '../../components/ui/Comunes.jsx';
import Confetti from '../../components/ui/Confetti.jsx';
import { sonar } from '../../utils/sound.js';
import { codigoValido, normalizarCodigo, preguntasParaDuelo, resultado, termino, textoTiempo } from './parejaLogica.js';
import { actualizarJugador, crearSala, empezarDuelo, observarSala, revancha, salirSala, unirseSala } from './salas.js';

// «Duelo de cohetes»: dos estudiantes responden las mismas preguntas en sus dispositivos
// y ven en vivo cómo avanza el cohete del otro. Gana quien acierta más (y luego el más rápido).

const ERRORES = {
  'no-existe': 'No encontramos esa sala. Revisa el código con tu compañero.',
  llena: 'Esa sala ya tiene dos jugadores.',
  cerrada: 'Esa sala ya se cerró. Pide un código nuevo.',
  'sin-firebase': 'El juego en pareja necesita conexión a internet.',
};
const mensajeError = (e) => ERRORES[e?.message] || (e?.code === 'unavailable' ? ERRORES['sin-firebase'] : 'No se pudo conectar. Revisa tu internet e inténtalo otra vez.');
const COLORES_OPCION = ['bg-sky-500', 'bg-fuchsia-500', 'bg-amber-500', 'bg-emerald-500'];

function Pista({ jugador, total, yo }) {
  const pct = jugador ? Math.min(100, (jugador.ronda / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <Avatar nombre={jugador?.nombre || '?'} color={jugador?.avatar} emoji={jugador?.emoji} tamano="size-9 text-sm" />
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline justify-between gap-2 text-xs font-extrabold">
          <span className="truncate">
            {jugador?.nombre || 'Esperando…'}
            {yo && <span className="text-suave"> (tú)</span>}
          </span>
          <span className="shrink-0 tabular-nums text-emerald-600">✓ {jugador?.aciertos || 0}</span>
        </div>
        <div className="relative mt-1 h-7 rounded-full bg-slate-200/80 ring-1 ring-borde">
          <div className={`absolute inset-y-0 left-0 rounded-full ${yo ? 'bg-marca-500/30' : 'bg-fuchsia-500/25'}`} style={{ width: `${pct}%`, transition: 'width .5s ease-out' }} />
          <span className="absolute top-1/2 text-xl" style={{ left: `calc(${pct}% - ${pct / 100} * 1.6rem)`, transform: 'translateY(-50%) rotate(45deg)', transition: 'left .5s ease-out' }} aria-hidden="true">
            🚀
          </span>
          <span className="absolute top-1/2 right-1.5 -translate-y-1/2 text-sm" aria-hidden="true">
            🏁
          </span>
        </div>
      </div>
    </div>
  );
}

export default function Pareja() {
  const { codigo: codigoUrl } = useParams();
  const navigate = useNavigate();
  const { data } = useCurriculum();
  const { perfil, ganarXp } = useProgress();
  const datosPerfil = { nombre: perfil.nombre, avatar: perfil.avatar, emoji: perfil.emoji };

  const [codigo, setCodigo] = useState('');
  const [rol, setRol] = useState(null); // 'j1' (anfitrión) | 'j2' (invitado)
  const [sala, setSala] = useState(null);
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [texto, setTexto] = useState('');
  const [copiado, setCopiado] = useState(false);

  // Juego local (optimista: no espera a Firestore para avanzar)
  const [cuenta, setCuenta] = useState(0);
  const [prog, setProg] = useState({ ronda: 0, aciertos: 0 });
  const [elegida, setElegida] = useState(null);
  const [esperaLarga, setEsperaLarga] = useState(false);
  const tInicio = useRef(0);
  const revVista = useRef(-1);
  const xpDado = useRef(-1);

  // ---------- Entrar a una sala (crear o unirse) ----------
  const entrar = async (cod, r) => {
    setCodigo(cod);
    setRol(r);
    setError('');
    if (codigoUrl !== cod) navigate(`/pareja/${cod}`, { replace: true });
  };
  const crear = async () => {
    setOcupado(true);
    try {
      const cod = await crearSala(datosPerfil, preguntasParaDuelo(data, perfil.grado));
      await entrar(cod, 'j1');
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setOcupado(false);
    }
  };
  const unirse = async (cod) => {
    if (!codigoValido(cod)) return setError('El código tiene 5 letras o números. Revísalo.');
    setOcupado(true);
    try {
      await entrar(cod, await unirseSala(cod, datosPerfil));
    } catch (e) {
      setError(mensajeError(e));
      if (codigoUrl) navigate('/pareja', { replace: true });
    } finally {
      setOcupado(false);
    }
  };
  // Enlace compartido (#/pareja/CODIGO): entra solo.
  useEffect(() => {
    if (codigoUrl && !rol) unirse(normalizarCodigo(codigoUrl));
  }, [codigoUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Escuchar la sala en vivo ----------
  useEffect(() => {
    if (!codigo) return undefined;
    let off;
    let vivo = true;
    observarSala(codigo, (s) => vivo && setSala(s), () => vivo && setError(ERRORES['sin-firebase']))
      .then((f) => (vivo ? (off = f) : f()))
      .catch((e) => vivo && setError(mensajeError(e)));
    return () => {
      vivo = false;
      off?.();
    };
  }, [codigo]);

  const total = sala?.preguntas?.length || 0;
  const yo = sala && rol ? sala[rol] : null;
  const rival = sala && rol ? sala[rol === 'j1' ? 'j2' : 'j1'] : null;

  // Nueva partida (o revancha): cuenta atrás 3-2-1 y progreso desde lo guardado en la sala.
  useEffect(() => {
    if (!sala || sala.estado !== 'jugando' || revVista.current === sala.rev) return;
    revVista.current = sala.rev;
    const guardado = sala[rol] || { ronda: 0, aciertos: 0, ms: 0 };
    setProg({ ronda: guardado.ronda, aciertos: guardado.aciertos });
    setElegida(null);
    setEsperaLarga(false);
    if (guardado.ronda > 0) {
      // Recargó a mitad de partida: continúa sin cuenta atrás.
      tInicio.current = Date.now() - guardado.ms;
      return;
    }
    setCuenta(3);
  }, [sala, rol]);
  useEffect(() => {
    if (cuenta <= 0) return undefined;
    sonar('paso');
    const t = setTimeout(() => {
      if (cuenta === 1) tInicio.current = Date.now();
      setCuenta(cuenta - 1);
    }, 800);
    return () => clearTimeout(t);
  }, [cuenta]);

  const yoTermine = sala?.estado === 'jugando' && prog.ronda >= total && total > 0;
  const rivalTermino = termino(rival, total);
  const fin = yoTermine && (rivalTermino || !rival || esperaLarga);

  // Si el rival tarda mucho al final, se puede ver el resultado sin esperarlo.
  useEffect(() => {
    if (!yoTermine || rivalTermino) return undefined;
    const t = setTimeout(() => setEsperaLarga(true), 45000);
    return () => clearTimeout(t);
  }, [yoTermine, rivalTermino]);

  const miResultado = fin && yo ? resultado({ ...yo, ...prog }, rival) : null;
  useEffect(() => {
    if (!miResultado || xpDado.current === sala.rev) return;
    xpDado.current = sala.rev;
    sonar(miResultado === 'gano' ? 'victoria' : 'correcto');
    ganarXp(prog.aciertos * 5 + (miResultado === 'gano' ? 10 : 0));
  }, [miResultado]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Responder ----------
  const pregunta = sala?.preguntas?.[prog.ronda];
  const responder = (k) => {
    if (elegida != null || !pregunta || cuenta > 0) return;
    const ok = k === pregunta.correcta;
    setElegida(k);
    sonar(ok ? 'correcto' : 'incorrecto');
    const nuevo = { ronda: prog.ronda + 1, aciertos: prog.aciertos + (ok ? 1 : 0) };
    actualizarJugador(codigo, rol, { ...nuevo, ms: Math.round(Date.now() - tInicio.current) }).catch(() => setError('Se perdió la conexión: tu avance puede no verse en el otro dispositivo.'));
    setTimeout(
      () => {
        setProg(nuevo);
        setElegida(null);
      },
      ok ? 650 : 1300,
    );
  };

  const volverMenu = () => {
    setCodigo('');
    setRol(null);
    setSala(null);
    revVista.current = -1;
    navigate('/pareja', { replace: true });
  };
  const salir = async () => {
    if (codigo && rol) await salirSala(codigo, rol);
    navigate('/');
  };
  const enlace = `${window.location.origin}${window.location.pathname}#/pareja/${codigo}`;
  const compartir = async () => {
    const msg = `¡Juguemos un duelo en Prolipa! Entra con el código ${codigo}`;
    try {
      if (navigator.share) return await navigator.share({ title: 'Duelo de cohetes', text: msg, url: enlace });
      await navigator.clipboard.writeText(`${msg}: ${enlace}`);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      /* el usuario canceló */
    }
  };
  const nuevaRevancha = () => revancha(codigo, sala, preguntasParaDuelo(data, perfil.grado)).catch((e) => setError(mensajeError(e)));

  // ---------- Pantallas ----------
  let cuerpo;
  if (!codigo) {
    cuerpo = (
      <div className="space-y-4">
        <div className="tarjeta overflow-hidden bg-linear-to-br from-indigo-600 to-fuchsia-600 text-white">
          <p className="text-4xl" aria-hidden="true">
            🚀🚀
          </p>
          <h1 className="mt-2 text-2xl font-black">Duelo de cohetes</h1>
          <p className="mt-1 font-semibold text-white/85">Juega con un compañero: responden las mismas preguntas y gana quien acierte más.</p>
        </div>
        <button type="button" disabled={ocupado} onClick={crear} className="tarjeta flex w-full items-center gap-4 text-left transition hover:ring-2 hover:ring-marca-300 disabled:opacity-60">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-marca-600 text-white">
            <Rocket className="size-7" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-lg font-black">{ocupado ? 'Creando sala…' : 'Crear una sala'}</span>
            <span className="block text-sm font-semibold text-suave">Te damos un código para invitar a tu compañero.</span>
          </span>
        </button>
        <form
          className="tarjeta space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            unirse(normalizarCodigo(texto));
          }}
        >
          <label htmlFor="codigo-sala" className="flex items-center gap-2 text-lg font-black">
            <Users className="size-6 text-fuchsia-600" aria-hidden="true" /> Tengo un código
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="codigo-sala"
              value={texto}
              onChange={(e) => setTexto(normalizarCodigo(e.target.value))}
              placeholder="K7P2X"
              autoComplete="off"
              autoCapitalize="characters"
              inputMode="text"
              className="min-w-0 flex-1 basis-40 rounded-2xl border-2 border-borde bg-superficie px-4 py-3 text-center font-mono text-2xl font-black tracking-[0.4em] uppercase focus:border-marca-500 focus:outline-none"
            />
            <button type="submit" disabled={ocupado || texto.length < 5} className="flex flex-1 basis-32 items-center justify-center gap-2 rounded-2xl bg-fuchsia-600 px-5 py-3 font-black text-white disabled:opacity-40">
              <LogIn className="size-5" aria-hidden="true" /> {ocupado ? 'Entrando…' : 'Entrar'}
            </button>
          </div>
        </form>
      </div>
    );
  } else if (!sala) {
    cuerpo = <p className="tarjeta text-center font-bold text-suave">Conectando con la sala…</p>;
  } else if (sala.estado === 'cerrada' && rol === 'j2') {
    cuerpo = (
      <div className="tarjeta text-center">
        <p className="text-4xl" aria-hidden="true">👋</p>
        <p className="mt-2 text-lg font-black">{sala.j1?.nombre} cerró la sala.</p>
        <button type="button" onClick={volverMenu} className="mt-4 rounded-2xl bg-marca-600 px-5 py-3 font-black text-white">
          Volver
        </button>
      </div>
    );
  } else if (sala.estado === 'espera') {
    cuerpo = (
      <div className="space-y-4">
        {rol === 'j1' ? (
          <div className="tarjeta text-center">
            <p className="text-sm font-extrabold text-suave">Comparte este código con tu compañero</p>
            <p className="mt-2 font-mono text-5xl font-black tracking-[0.25em] text-marca-700 sm:text-6xl" aria-label={`Código ${codigo.split('').join(' ')}`}>
              {codigo}
            </p>
            <button type="button" onClick={compartir} className="mx-auto mt-4 flex items-center gap-2 rounded-2xl bg-marca-50 px-4 py-2.5 font-black text-marca-700 hover:bg-marca-100">
              {navigator.share ? <Share2 className="size-5" aria-hidden="true" /> : <Copy className="size-5" aria-hidden="true" />}
              {copiado ? '¡Enlace copiado!' : navigator.share ? 'Compartir enlace' : 'Copiar enlace'}
            </button>
          </div>
        ) : (
          <div className="tarjeta text-center">
            <p className="text-4xl" aria-hidden="true">🙌</p>
            <p className="mt-2 text-lg font-black">¡Estás dentro de la sala {codigo}!</p>
            <p className="font-semibold text-suave">Espera a que {sala.j1?.nombre} empiece el duelo…</p>
          </div>
        )}
        <div className="tarjeta space-y-3">
          <Pista jugador={sala.j1} total={1} yo={rol === 'j1'} />
          {sala.j2 ? <Pista jugador={sala.j2} total={1} yo={rol === 'j2'} /> : <p className="animate-pulse text-center font-bold text-suave">Esperando a tu compañero…</p>}
        </div>
        {rol === 'j1' && (
          <button type="button" disabled={!sala.j2} onClick={() => empezarDuelo(codigo).catch((e) => setError(mensajeError(e)))} className="w-full rounded-2xl bg-emerald-500 px-5 py-4 text-xl font-black text-white shadow-[0_5px_0_0_#047857] transition active:translate-y-1 active:shadow-none disabled:opacity-40">
            ¡Empezar duelo! 🚀
          </button>
        )}
      </div>
    );
  } else if (fin) {
    const titulo = { gano: '¡Ganaste! 🏆', empate: '¡Empate! 🤝', pierdo: '¡Buen duelo! 💪' }[miResultado];
    const sub = !rival ? 'Tu compañero salió de la sala.' : miResultado === 'pierdo' ? `${rival.nombre} ganó esta vez. ¡La próxima es tuya!` : miResultado === 'empate' ? '¡Están igualados!' : `Le ganaste a ${rival.nombre}.`;
    const fila = (j, esYo) =>
      j && (
        <div className={`flex items-center gap-3 rounded-2xl p-3 ${esYo ? 'bg-marca-50' : 'bg-fondo'}`}>
          <Avatar nombre={j.nombre} color={j.avatar} emoji={j.emoji} tamano="size-10 text-sm" />
          <span className="min-w-0 flex-1 truncate font-black">
            {j.nombre}
            {esYo && <span className="font-bold text-suave"> (tú)</span>}
          </span>
          <span className="text-right text-sm font-extrabold tabular-nums">
            <span className="block text-lg text-emerald-600">
              {j.aciertos}/{total}
            </span>
            <span className="text-suave">{termino(j, total) ? textoTiempo(j.ms) : 'sin terminar'}</span>
          </span>
        </div>
      );
    cuerpo = (
      <div className="space-y-4">
        <Confetti activo={miResultado === 'gano'} />
        <div className="tarjeta text-center">
          <p className="text-3xl font-black">{titulo}</p>
          <p className="mt-1 font-semibold text-suave">{sub}</p>
          <p className="mt-2 inline-block rounded-full bg-amber-100 px-3 py-1 text-sm font-black text-amber-700">+{prog.aciertos * 5 + (miResultado === 'gano' ? 10 : 0)} XP</p>
        </div>
        <div className="tarjeta space-y-2">
          {fila({ ...yo, ...prog, ms: yo?.ms || 0 }, true)}
          {fila(rival, false)}
        </div>
        {rol === 'j1' ? (
          <button type="button" disabled={!rival} onClick={nuevaRevancha} className="w-full rounded-2xl bg-emerald-500 px-5 py-4 text-xl font-black text-white shadow-[0_5px_0_0_#047857] transition active:translate-y-1 active:shadow-none disabled:opacity-40">
            ¡Revancha! 🔁
          </button>
        ) : (
          <p className="text-center font-bold text-suave">{rival ? `Si ${rival.nombre} pide revancha, empezará sola.` : ''}</p>
        )}
      </div>
    );
  } else {
    // Jugando
    cuerpo = (
      <div className="space-y-3">
        <div className="tarjeta space-y-2.5 p-3 sm:p-4">
          <Pista jugador={{ ...yo, ...prog }} total={total} yo />
          <Pista jugador={rival} total={total} />
          {!rival && <p className="text-center text-xs font-bold text-suave">Tu compañero salió de la sala: puedes terminar tu duelo.</p>}
        </div>
        {cuenta > 0 ? (
          <div className="tarjeta flex min-h-64 items-center justify-center">
            <span key={cuenta} className="animate-pop text-8xl font-black text-marca-600">
              {cuenta}
            </span>
          </div>
        ) : yoTermine ? (
          <div className="tarjeta text-center">
            <p className="text-4xl" aria-hidden="true">🏁</p>
            <p className="mt-2 text-lg font-black">¡Terminaste! {prog.aciertos} de {total} correctas.</p>
            <p className="animate-pulse font-semibold text-suave">Esperando a {rival?.nombre}…</p>
          </div>
        ) : (
          pregunta && (
            <div className="tarjeta">
              <p className="text-xs font-extrabold text-suave">
                Pregunta {prog.ronda + 1} de {total}
              </p>
              <h2 className="mt-1 text-xl leading-snug font-black sm:text-2xl">{pregunta.pregunta}</h2>
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {pregunta.opciones.map((o, k) => {
                  const estado = elegida == null ? '' : k === pregunta.correcta ? 'ring-4 ring-emerald-300 !bg-emerald-500' : k === elegida ? '!bg-rose-500 animate-[temblor_.35s]' : 'opacity-40';
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => responder(k)}
                      disabled={elegida != null}
                      className={`min-h-16 rounded-2xl px-4 py-3 text-lg font-black text-white shadow-[0_4px_0_0_rgb(0_0_0/0.2)] transition active:translate-y-1 active:shadow-none ${COLORES_OPCION[k % 4]} ${estado}`}
                    >
                      {o}
                    </button>
                  );
                })}
              </div>
              {elegida != null && (
                <p role="status" className={`mt-3 text-center text-lg font-black ${elegida === pregunta.correcta ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {elegida === pregunta.correcta ? '¡Correcto! 🚀' : `¡Casi! Era «${pregunta.opciones[pregunta.correcta]}» 💪`}
                </p>
              )}
            </div>
          )
        )}
      </div>
    );
  }

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-borde bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-3 py-3">
          <button type="button" onClick={salir} className="rounded-xl p-2 hover:bg-slate-100" aria-label="Salir del duelo">
            <ArrowLeft className="size-6" />
          </button>
          <p className="min-w-0 flex-1 truncate font-black">Duelo de cohetes{codigo ? ` · sala ${codigo}` : ''}</p>
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-3 py-4">
        {error && (
          <p role="alert" className="mb-3 flex items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-sm font-bold text-rose-700">
            <WifiOff className="size-4 shrink-0" aria-hidden="true" /> {error}
          </p>
        )}
        {cuerpo}
      </main>
    </div>
  );
}

