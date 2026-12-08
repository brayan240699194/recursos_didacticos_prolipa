import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Copy, LogIn, Share2, Users, WifiOff } from 'lucide-react';
import { useCurriculum } from '../../app/contexto/CurriculumContext.jsx';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { Avatar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { FilaJugador, otroRol } from './comunPareja.jsx';
import { codigoValido, normalizarCodigo } from '../../dominio/pareja/parejaLogica.js';
import { AJUSTES_JUEGO, configJuego, juegosDelGrado, presentarJuego } from '../../dominio/pareja/configPareja.js';
import { crearSala, empezarDuelo, observarSala, revancha, salirSala, unirseSala } from '../../adaptadores/firebase/salas.js';
import Cohetes from './juegos/Cohetes.jsx';
import Cuerda from './juegos/Cuerda.jsx';
import Memoria from './juegos/Memoria.jsx';
import Raya from './juegos/Raya.jsx';
import Pulsador from './juegos/Pulsador.jsx';
import Apuesta from './juegos/Apuesta.jsx';
import Territorios from './juegos/Territorios.jsx';

// Juegos en pareja: dos estudiantes, cada uno en su dispositivo, conectados por una sala
// con código (Firestore en tiempo real). Este archivo maneja lo común: crear/entrar,
// sala de espera, cuenta atrás, resultado y revancha. Cada juego vive en ./juegos.

export const JUEGOS = { cohetes: Cohetes, cuerda: Cuerda, memoria: Memoria, raya: Raya, pulsador: Pulsador, apuesta: Apuesta, territorios: Territorios };

const ERRORES = {
  'no-existe': 'No encontramos esa sala. Revisa el código con tu compañero.',
  llena: 'Esa sala ya tiene dos jugadores.',
  cerrada: 'Esa sala ya se cerró. Pide un código nuevo.',
  'sin-firebase': 'Los juegos en pareja necesitan conexión a internet.',
};
// La sala guarda las preguntas como texto (las reglas de Firestore admiten hasta 20 000 letras).
function caberEnSala(contenido) {
  const preguntas = [...(contenido.preguntas || [])];
  while (preguntas.length > 4 && JSON.stringify(preguntas).length > 18000) preguntas.pop();
  return contenido.preguntas ? { ...contenido, preguntas } : contenido;
}

const mensajeError = (e) => ERRORES[e?.message] || (e?.code === 'unavailable' ? ERRORES['sin-firebase'] : 'No se pudo conectar. Revisa tu internet e inténtalo otra vez.');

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
  const [ocupado, setOcupado] = useState('');
  const [texto, setTexto] = useState('');
  const [copiado, setCopiado] = useState(false);
  const [cuenta, setCuenta] = useState(0);
  const [forzar, setForzar] = useState(false);
  const tInicio = useRef(0);
  const revVista = useRef(-1);
  const xpDado = useRef(-1);

  const juego = presentarJuego(JUEGOS[sala?.juego] || Cohetes, data);
  // Juegos que el admin dejó visibles para este grado (con sus nombres y textos editados).
  // Los juegos para jóvenes aparecen primero cuando el grado los tiene.
  const esJoven = (id) => Boolean(AJUSTES_JUEGO[id]?.desde);
  const disponibles = juegosDelGrado(data, perfil.grado)
    .sort((a, b) => esJoven(b) - esJoven(a))
    .map((id) => presentarJuego(JUEGOS[id], data));
  const contenidoDe = (j) => caberEnSala(j.contenido(data, perfil.grado, configJuego(data, j.id, perfil.grado)));

  // ---------- Crear o entrar ----------
  const entrar = (cod, r) => {
    setCodigo(cod);
    setRol(r);
    setError('');
    if (codigoUrl !== cod) navigate(`/pareja/${cod}`, { replace: true });
  };
  const crear = async (j) => {
    setOcupado(j.id);
    try {
      entrar(await crearSala(datosPerfil, j.id, contenidoDe(j)), 'j1');
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setOcupado('');
    }
  };
  const unirse = async (cod) => {
    if (!codigoValido(cod)) return setError('El código tiene 5 letras o números. Revísalo.');
    setOcupado('unirse');
    try {
      entrar(cod, await unirseSala(cod, datosPerfil));
    } catch (e) {
      setError(mensajeError(e));
      if (codigoUrl) navigate('/pareja', { replace: true });
    } finally {
      setOcupado('');
    }
  };
  useEffect(() => {
    if (codigoUrl && !rol) unirse(normalizarCodigo(codigoUrl));
  }, [codigoUrl]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------- Sala en vivo ----------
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

  const yo = sala && rol ? sala[rol] : null;
  const rival = sala && rol ? sala[otroRol(rol)] : null;

  // Nueva partida o revancha: cuenta atrás (salvo si recargó a mitad de partida).
  useEffect(() => {
    if (!sala || sala.estado !== 'jugando' || revVista.current === sala.rev) return;
    revVista.current = sala.rev;
    setForzar(false);
    if (juego.enCurso(sala, rol)) {
      tInicio.current = Date.now() - (sala[rol]?.ms || 0);
      setCuenta(0);
      return;
    }
    setCuenta(3);
  }, [sala, rol, juego]);
  useEffect(() => {
    if (cuenta <= 0) return undefined;
    sonar('paso');
    const t = setTimeout(() => {
      if (cuenta === 1) tInicio.current = Date.now();
      setCuenta(cuenta - 1);
    }, 800);
    return () => clearTimeout(t);
  }, [cuenta]);

  const fin = sala?.estado === 'jugando' && yo ? juego.final(sala, rol, { forzar }) : null;
  useEffect(() => {
    if (!fin || xpDado.current === sala.rev) return;
    xpDado.current = sala.rev;
    sonar(fin.res === 'gano' ? 'victoria' : 'correcto');
    ganarXp(fin.xp);
  }, [fin]); // eslint-disable-line react-hooks/exhaustive-deps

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
    const msg = `¡Juguemos «${juego.nombre}» en Prolipa! Entra con el código ${codigo}`;
    try {
      if (navigator.share) return await navigator.share({ title: juego.nombre, text: msg, url: enlace });
      await navigator.clipboard.writeText(`${msg}: ${enlace}`);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {
      /* canceló */
    }
  };
  const nuevaRevancha = () => revancha(codigo, sala, contenidoDe(juego)).catch((e) => setError(mensajeError(e)));

  // ---------- Pantallas ----------
  let cuerpo;
  if (!codigo) {
    cuerpo = (
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-black">Juegos en pareja</h1>
          <p className="font-semibold text-suave">Juega con un compañero, cada uno en su dispositivo. Elige un juego y comparte el código.</p>
        </div>
        {!disponibles.length && (
          <p className="tarjeta text-center font-bold text-suave">Por ahora no hay juegos para crear en tu grado. Si un compañero te pasa un código, puedes entrar a su sala.</p>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          {disponibles.map((j) => (
            <button
              key={j.id}
              type="button"
              disabled={Boolean(ocupado)}
              onClick={() => crear(j)}
              className={`flex flex-col items-start gap-2 rounded-3xl bg-linear-to-br ${j.gradiente} p-4 text-left text-white shadow-tarjeta transition hover:brightness-110 active:scale-[.98] disabled:opacity-60`}
            >
              <span className="flex w-full items-start justify-between gap-2">
                <span className="text-4xl" aria-hidden="true">
                  {j.emoji}
                </span>
                {esJoven(j.id) && <span className="rounded-full bg-black/25 px-2.5 py-1 text-xs font-black tracking-wide uppercase">Para jóvenes</span>}
              </span>
              <span className="text-lg leading-tight font-black">{j.nombre}</span>
              <span className="text-sm font-semibold text-white/85">{j.descripcion}</span>
              <span className="mt-1 rounded-full bg-white/25 px-3 py-1 text-sm font-black">{ocupado === j.id ? 'Creando sala…' : 'Crear sala →'}</span>
            </button>
          ))}
        </div>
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
              className="min-w-0 flex-1 basis-40 rounded-2xl border-2 border-borde bg-superficie px-4 py-3 text-center font-mono text-2xl font-black tracking-[0.4em] uppercase focus:border-marca-500 focus:outline-none"
            />
            <button type="submit" disabled={Boolean(ocupado) || texto.length < 5} className="flex flex-1 basis-32 items-center justify-center gap-2 rounded-2xl bg-fuchsia-600 px-5 py-3 font-black text-white disabled:opacity-40">
              <LogIn className="size-5" aria-hidden="true" /> {ocupado === 'unirse' ? 'Entrando…' : 'Entrar'}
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
        <p className="text-4xl" aria-hidden="true">
          👋
        </p>
        <p className="mt-2 text-lg font-black">{sala.j1?.nombre} cerró la sala.</p>
        <button type="button" onClick={volverMenu} className="mt-4 rounded-2xl bg-marca-600 px-5 py-3 font-black text-white">
          Volver
        </button>
      </div>
    );
  } else if (sala.estado === 'espera') {
    cuerpo = (
      <div className="space-y-4">
        <div className={`flex items-center gap-3 rounded-3xl bg-linear-to-br ${juego.gradiente} p-4 text-white`}>
          <span className="text-4xl" aria-hidden="true">
            {juego.emoji}
          </span>
          <div className="min-w-0">
            <p className="text-lg font-black">{juego.nombre}</p>
            <p className="text-sm font-semibold text-white/85">{juego.descripcion}</p>
          </div>
        </div>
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
            <p className="text-4xl" aria-hidden="true">
              🙌
            </p>
            <p className="mt-2 text-lg font-black">¡Estás dentro de la sala {codigo}!</p>
            <p className="font-semibold text-suave">Espera a que {sala.j1?.nombre} empiece…</p>
          </div>
        )}
        <div className="tarjeta space-y-2">
          <FilaJugador jugador={sala.j1} yo={rol === 'j1'} rol="j1" derecha="Anfitrión" />
          {sala.j2 ? <FilaJugador jugador={sala.j2} yo={rol === 'j2'} rol="j2" derecha="¡Listo!" /> : <p className="animate-pulse py-2 text-center font-bold text-suave">Esperando a tu compañero…</p>}
        </div>
        {rol === 'j1' && (
          <button
            type="button"
            disabled={!sala.j2}
            onClick={() => empezarDuelo(codigo).catch((e) => setError(mensajeError(e)))}
            className="w-full rounded-2xl bg-emerald-500 px-5 py-4 text-xl font-black text-white shadow-[0_5px_0_0_#047857] transition active:translate-y-1 active:shadow-none disabled:opacity-40"
          >
            ¡Empezar! {juego.emoji}
          </button>
        )}
      </div>
    );
  } else if (fin) {
    const titulo = { gano: '¡Ganaste! 🏆', empate: '¡Empate! 🤝', pierdo: '¡Buen juego! 💪' }[fin.res];
    const sub = !rival ? 'Tu compañero salió de la sala.' : fin.res === 'pierdo' ? `${rival.nombre} ganó esta vez. ¡La próxima es tuya!` : fin.res === 'empate' ? '¡Están igualados!' : `Le ganaste a ${rival.nombre}.`;
    cuerpo = (
      <div className="space-y-4">
        <Confetti activo={fin.res === 'gano'} />
        <div className="tarjeta text-center">
          <p className="text-sm font-extrabold text-suave">
            {juego.emoji} {juego.nombre}
          </p>
          <p className="mt-1 text-3xl font-black">{titulo}</p>
          <p className="mt-1 font-semibold text-suave">{sub}</p>
          <p className="mt-2 inline-block rounded-full bg-amber-100 px-3 py-1 text-sm font-black text-amber-700">+{fin.xp} XP</p>
        </div>
        <div className="tarjeta space-y-2">
          {fin.filas.map((f) => (
            <div key={f.rol} className={`flex items-center gap-3 rounded-2xl p-3 ${f.rol === rol ? 'bg-marca-50' : 'bg-fondo'}`}>
              <Avatar nombre={sala[f.rol].nombre} color={sala[f.rol].avatar} emoji={sala[f.rol].emoji} tamano="size-10 text-sm" />
              <span className="min-w-0 flex-1 truncate font-black">
                {sala[f.rol].nombre}
                {f.rol === rol && <span className="font-bold text-suave"> (tú)</span>}
              </span>
              <span className="text-right text-sm font-extrabold tabular-nums">
                <span className="block text-lg text-emerald-600">{f.valor}</span>
                <span className="text-suave">{f.detalle}</span>
              </span>
            </div>
          ))}
        </div>
        {rol === 'j1' ? (
          <button
            type="button"
            disabled={!rival}
            onClick={nuevaRevancha}
            className="w-full rounded-2xl bg-emerald-500 px-5 py-4 text-xl font-black text-white shadow-[0_5px_0_0_#047857] transition active:translate-y-1 active:shadow-none disabled:opacity-40"
          >
            ¡Revancha! 🔁
          </button>
        ) : (
          <p className="text-center font-bold text-suave">{rival ? `Si ${rival.nombre} pide revancha, empezará sola.` : ''}</p>
        )}
      </div>
    );
  } else {
    const { Juego } = juego;
    cuerpo = (
      <div className="space-y-3">
        {!rival && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm font-bold text-amber-800">
            <span className="flex-1">Tu compañero salió de la sala.</span>
            <button type="button" onClick={() => setForzar(true)} className="rounded-lg bg-amber-200 px-3 py-1 font-black">
              Terminar partida
            </button>
          </div>
        )}
        {cuenta > 0 ? (
          <div className="tarjeta flex min-h-64 flex-col items-center justify-center">
            <p className="font-black text-suave">
              {juego.emoji} {juego.nombre}
            </p>
            <span key={cuenta} className="animate-pop text-8xl font-black text-marca-600">
              {cuenta}
            </span>
            {sala.tabla && <p className="font-bold text-suave">{sala.turno === rol ? 'Empiezas tú' : `Empieza ${rival?.nombre}`}</p>}
          </div>
        ) : (
          <Juego key={sala.rev} sala={sala} rol={rol} yo={yo} rival={rival} codigo={codigo} listo={cuenta === 0} tInicio={tInicio} setForzar={setForzar} onError={setError} />
        )}
      </div>
    );
  }

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-20 border-b border-borde bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-3 py-3">
          <button type="button" onClick={salir} className="rounded-xl p-2 hover:bg-slate-100" aria-label="Salir">
            <ArrowLeft className="size-6" />
          </button>
          <p className="min-w-0 flex-1 truncate font-black">{codigo ? `${juego.emoji} ${juego.nombre} · sala ${codigo}` : 'Juegos en pareja'}</p>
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
