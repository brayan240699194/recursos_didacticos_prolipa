import { useEffect, useRef, useState } from 'react';
import { Bot, Check, Eye, EyeOff, FileUp, KeyRound, Loader2, Plus, RefreshCw, Trash2, X } from 'lucide-react';
import { MODELO_DEFECTO, borrarConfigIA, cargarConfigIA, generarActividad, generarPrueba, guardarConfigIA, iaConfigurada, probarClave } from '../../aplicacion/ia.js';
import { GENERADORES, GRUPOS_GEN } from '../../dominio/ia/actividades.js';
import { Campos, TIPOS } from './formularios.jsx';

const inp = 'w-full rounded-xl border border-borde bg-white px-3 py-2.5 text-sm outline-none focus:border-marca-500 focus:ring-2 focus:ring-marca-200';
const btn = 'inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-extrabold transition disabled:opacity-40';
const MAX_ARCHIVO = 15 * 1024 * 1024;
// Opción múltiple, V/F y unir conservan su revisión propia (con pistas y visión);
// el resto se generan como actividad completa y se revisan con el editor de formularios.
const PROPIOS = { 'opcion-multiple': 'opcion', desliza: 'vf', unir: 'unir' };
const TIPOS_GEN = Object.entries(GENERADORES).map(([id, g]) => ({ ...g, id: PROPIOS[id] || id, tipoActividad: id }));
const camposDe = (tipo) => TIPOS[tipo]?.campos || (tipo === 'camara-clasificar' ? TIPOS.clasificar.campos : null);

const Paso = ({ n, titulo, sub, children, estado }) => (
  <section className="rounded-3xl bg-white p-5 shadow-tarjeta">
    <header className="mb-4 flex items-start gap-3">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-marca-100 text-base font-black text-marca-700">{n}</span>
      <div className="min-w-0 flex-1">
        <h2 className="text-lg font-black">{titulo}</h2>
        {sub && <p className="text-sm text-suave">{sub}</p>}
      </div>
      {estado}
    </header>
    {children}
  </section>
);

const Campo = ({ label, children }) => (
  <label className="block">
    <span className="mb-1 block text-xs font-bold text-suave">{label}</span>
    {children}
  </label>
);

const aBase64 = (file) =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(',')[1]);
    r.onerror = () => rej(new Error('No se pudo leer el archivo'));
    r.readAsDataURL(file);
  });

/** Pestaña "Tutor IA": clave de la IA + generador de pruebas desde tema o archivo. */
export default function PanelIA({ data, setData }) {
  // ---- Conexión ----
  const [cfg, setCfg] = useState({ apiKey: '', modelo: MODELO_DEFECTO, compartir: false });
  const [ver, setVer] = useState(false);
  const [estado, setEstado] = useState(null); // {ok, texto}
  const [ocupado, setOcupado] = useState('');
  useEffect(() => {
    cargarConfigIA(true).then(setCfg);
  }, []);
  const conectada = iaConfigurada(cfg);

  const guardar = async () => {
    setOcupado('guardar');
    try {
      const r = await guardarConfigIA(cfg);
      if (r.errorCompartir) setEstado({ ok: false, texto: r.errorCompartir });
      else setEstado({ ok: true, texto: cfg.compartir ? 'Guardada y compartida con todos los equipos.' : 'Guardada en este navegador.' });
    } catch (e) {
      setEstado({ ok: false, texto: `No se pudo guardar: ${e.message}` });
    }
    setOcupado('');
  };
  const probar = async () => {
    setOcupado('probar');
    setEstado(null);
    try {
      await probarClave(cfg.apiKey.trim(), cfg.modelo.trim() || MODELO_DEFECTO);
      setEstado({ ok: true, texto: '¡Conexión correcta! La IA responde.' });
    } catch (e) {
      setEstado({ ok: false, texto: e.message });
    }
    setOcupado('');
  };
  const quitar = async () => {
    if (!confirm('¿Quitar la clave de la IA de este navegador (y de Firebase si estaba compartida)?')) return;
    await borrarConfigIA();
    setCfg({ apiKey: '', modelo: MODELO_DEFECTO, compartir: false });
    setEstado({ ok: true, texto: 'Clave eliminada.' });
  };

  // ---- Generador ----
  const [gi, setGi] = useState(0);
  const grado = data.grados[Math.min(gi, data.grados.length - 1)];
  const [ui, setUi] = useState(0);
  const [li, setLi] = useState(0);
  const [materia, setMateria] = useState(data.materias?.[0]?.id || '');
  const [tema, setTema] = useState('');
  const [cantidad, setCantidad] = useState(5);
  const [dificultad, setDificultad] = useState('media');
  const [vision, setVision] = useState(false);
  const [conTutor, setConTutor] = useState(true);
  const [tipo, setTipo] = useState('opcion');
  const [tipoGenerado, setTipoGenerado] = useState('opcion');
  const [grupoGen, setGrupoGen] = useState(GRUPOS_GEN[0]);
  const [actividades, setActividades] = useState([]); // tipos genéricos: actividades completas
  const defTipo = TIPOS_GEN.find((t) => t.id === tipo);
  const propio = Object.values(PROPIOS).includes(tipo);
  const [archivo, setArchivo] = useState(null); // { nombre, texto? base64? mime? }
  const [arrastrando, setArrastrando] = useState(false);
  const [generando, setGenerando] = useState(false);
  const [error, setError] = useState('');
  const [preguntas, setPreguntas] = useState([]);
  const [aviso, setAviso] = useState('');
  const refArchivo = useRef(null);

  const unidad = grado.unidades[Math.min(ui, grado.unidades.length - 1)];
  const nombreMateria = data.materias?.find((m) => m.id === materia)?.nombre || materia;

  const leerArchivo = async (f) => {
    setError('');
    if (!f) return;
    if (f.size > MAX_ARCHIVO) return setError('El archivo supera 15 MB.');
    const ext = f.name.split('.').pop().toLowerCase();
    try {
      if (['txt', 'md', 'csv', 'json'].includes(ext) || f.type.startsWith('text/')) {
        setArchivo({ nombre: f.name, texto: await f.text() });
      } else if (ext === 'pdf' || f.type === 'application/pdf') {
        setArchivo({ nombre: f.name, base64: await aBase64(f), mime: 'application/pdf' });
      } else if (['png', 'jpg', 'jpeg', 'webp'].includes(ext)) {
        setArchivo({ nombre: f.name, base64: await aBase64(f), mime: f.type || `image/${ext === 'jpg' ? 'jpeg' : ext}` });
      } else {
        setError('Formato no admitido. Usa PDF, imagen (PNG/JPG), TXT o MD. Si es Word, guárdalo como PDF.');
      }
    } catch (e) {
      setError(e.message);
    }
  };

  const generar = async () => {
    setError('');
    setAviso('');
    if (!tema.trim() && !archivo) return setError('Escribe un tema o sube un archivo.');
    setGenerando(true);
    try {
      if (propio) {
        const ps = await generarPrueba({ grado: grado.nombre, materia: nombreMateria, tema: tema.trim(), cantidad, dificultad, archivo, tipo });
        setActividades([]);
        setPreguntas(ps);
      } else {
        const titulo = tema.trim() ? tema.trim().slice(0, 60) : `${defTipo.nombre}: ${nombreMateria}`;
        const acts = await generarActividad({ tipo, grado: grado.nombre, materia: nombreMateria, tema: tema.trim(), cantidad, dificultad, archivo, titulo });
        setPreguntas([]);
        setActividades(acts);
      }
      setTipoGenerado(tipo);
    } catch (e) {
      setError(e.message);
    }
    setGenerando(false);
  };

  const editar = (i, cambios) => setPreguntas((ps) => ps.map((p, k) => (k === i ? { ...p, ...cambios } : p)));

  const agregar = () => {
    const leccion = unidad.lecciones[Math.min(li, unidad.lecciones.length - 1)];
    if (!leccion) return setError('Esa unidad no tiene lecciones. Crea una en «Unidades y lecciones».');
    const titulo = tema.trim() ? `Prueba: ${tema.trim().slice(0, 60)}` : `Prueba de ${nombreMateria}`;
    const nuevas = actividades.length ? actividades : [
      tipoGenerado === 'vf'
        ? { tipo: 'desliza', titulo, afirmaciones: preguntas.map(({ texto, verdadero, explicacion }) => ({ texto, verdadero, ...(explicacion ? { explicacion } : {}) })) }
        : tipoGenerado === 'unir'
          ? { tipo: 'unir', titulo, pares: preguntas.map(({ a, b }) => [a, b]) }
          : {
              tipo: 'opcion-multiple',
              ...(vision ? { vision: true } : {}),
              ...(conTutor ? {} : { tutor: false }),
              titulo,
              preguntas: preguntas.map(({ pregunta, opciones, correcta, explicacion, pista }) => ({ pregunta, opciones, correcta, explicacion, ...(pista ? { pista } : {}) })),
            },
    ];
    setData({
      ...data,
      grados: data.grados.map((g) =>
        g.id !== grado.id
          ? g
          : { ...g, unidades: g.unidades.map((u) => (u.id !== unidad.id ? u : { ...u, lecciones: u.lecciones.map((l) => (l.id !== leccion.id ? l : { ...l, actividades: [...l.actividades, ...nuevas] })) })) },
      ),
    });
    setAviso(`${nuevas.length === 1 ? 'Actividad agregada' : `${nuevas.length} actividades agregadas`} a «${leccion.titulo}». Pulsa «Guardar» (arriba) para que la vean los estudiantes.`);
    setPreguntas([]);
    setActividades([]);
  };

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,26rem)_1fr] xl:items-start">
      {/* ---------- 1. Conexión ---------- */}
      <div className="space-y-5 xl:sticky xl:top-4">
        <Paso
          n="1"
          titulo="Conexión con la IA"
          sub="Gemini (Google AI Studio). La clave se pide en aistudio.google.com/apikey."
          estado={<span className={`rounded-full px-3 py-1 text-xs font-extrabold ${conectada ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}`}>{conectada ? 'Configurada' : 'Sin clave'}</span>}
        >
          <div className="space-y-3">
            <Campo label="API key de Gemini">
              <div className="relative">
                <KeyRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
                <input
                  className={`${inp} pr-11 pl-9`}
                  type={ver ? 'text' : 'password'}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder="AIza…"
                  value={cfg.apiKey}
                  onChange={(e) => setCfg({ ...cfg, apiKey: e.target.value })}
                />
                <button type="button" aria-label={ver ? 'Ocultar clave' : 'Mostrar clave'} onClick={() => setVer(!ver)} className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-500">
                  {ver ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </Campo>
            <Campo label="Modelo">
              <input className={inp} value={cfg.modelo} onChange={(e) => setCfg({ ...cfg, modelo: e.target.value })} placeholder={MODELO_DEFECTO} />
            </Campo>
            <label className="flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-sm">
              <input type="checkbox" className="mt-1" checked={cfg.compartir} onChange={(e) => setCfg({ ...cfg, compartir: e.target.checked })} />
              <span>
                <b>Compartir con todos los equipos</b> (vía Firebase). Así el tutor con IA funciona en los dispositivos de los estudiantes.
                <span className="block text-xs text-amber-700">Atención: la clave viaja al navegador de quien abra la app. Usa una clave con cuota limitada.</span>
              </span>
            </label>
            <div className="flex flex-wrap gap-2">
              <button className={`${btn} bg-marca-600 text-white`} onClick={guardar} disabled={!cfg.apiKey.trim() || ocupado === 'guardar'}>
                {ocupado === 'guardar' ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}Guardar
              </button>
              <button className={`${btn} bg-slate-200`} onClick={probar} disabled={!cfg.apiKey.trim() || ocupado === 'probar'}>
                {ocupado === 'probar' ? <Loader2 className="size-4 animate-spin" /> : <Bot className="size-4" />}Probar conexión
              </button>
              {conectada && (
                <button className={`${btn} ml-auto text-rose-600 hover:bg-rose-50`} onClick={quitar}>
                  <Trash2 className="size-4" />Quitar
                </button>
              )}
            </div>
            {estado && <p className={`rounded-xl p-3 text-sm font-bold ${estado.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'}`}>{estado.texto}</p>}
          </div>
        </Paso>
        <p className="rounded-2xl bg-marca-50 p-4 text-sm text-marca-800">
          <b>Patito tutor:</b> se enciende o apaga en cada prueba («Mostrar el patito tutor»). Si está encendido, el estudiante puede elegir «Con tutor» o «Sin tutor». El tutor da pistas, explica por qué se equivocó y habla con subtítulos. Sin clave sigue funcionando con las explicaciones de cada pregunta.
        </p>
      </div>

      {/* ---------- 2. Generador ---------- */}
      <div className="space-y-5">
        <Paso n="2" titulo="Crear una prueba con IA" sub="Desde un tema, desde un archivo (PDF, imagen, TXT) o ambos.">
          <div className="grid gap-3 sm:grid-cols-2">
            <Campo label="Grado">
              <select className={inp} value={gi} onChange={(e) => { setGi(+e.target.value); setUi(0); setLi(0); }}>
                {data.grados.map((g, i) => <option key={g.id} value={i}>{g.nombre}</option>)}
              </select>
            </Campo>
            <Campo label="Asignatura">
              <select className={inp} value={materia} onChange={(e) => setMateria(e.target.value)}>
                {(data.materias || []).map((m) => <option key={m.id} value={m.id}>{m.nombre || m.id}</option>)}
              </select>
            </Campo>
          </div>

          <div className="mt-3">
            <Campo label="Tema (opcional si subes archivo)">
              <textarea className={`${inp} min-h-20`} value={tema} onChange={(e) => setTema(e.target.value)} placeholder="Ej.: El ciclo del agua, fracciones equivalentes, verbo to be…" />
            </Campo>
          </div>

          <div
            onDragOver={(e) => { e.preventDefault(); setArrastrando(true); }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={(e) => { e.preventDefault(); setArrastrando(false); leerArchivo(e.dataTransfer.files?.[0]); }}
            className={`mt-3 rounded-2xl border-2 border-dashed p-5 text-center transition ${arrastrando ? 'border-marca-500 bg-marca-50' : 'border-borde bg-slate-50'}`}
          >
            <input ref={refArchivo} type="file" hidden accept=".pdf,.txt,.md,.csv,.png,.jpg,.jpeg,.webp" onChange={(e) => { leerArchivo(e.target.files?.[0]); e.target.value = ''; }} />
            {archivo ? (
              <p className="flex items-center justify-center gap-2 text-sm font-bold">
                <FileUp className="size-5 text-marca-600" />
                {archivo.nombre}
                <button type="button" aria-label="Quitar archivo" onClick={() => setArchivo(null)} className="rounded-full bg-slate-200 p-1"><X className="size-3.5" /></button>
              </p>
            ) : (
              <button type="button" onClick={() => refArchivo.current?.click()} className="mx-auto flex flex-col items-center gap-1 text-sm font-bold text-suave">
                <FileUp className="size-7 text-marca-500" />
                Arrastra un archivo o haz clic para elegirlo
                <span className="text-xs font-semibold">PDF, imagen, TXT o MD · máx. 15 MB (planificación, guía, texto del libro…)</span>
              </button>
            )}
          </div>

          <fieldset className="mt-3">
            <legend className="mb-1 text-xs font-bold text-suave">¿Qué tipo de actividad quieres generar? <span className="font-semibold">({TIPOS_GEN.length} tipos)</span></legend>
            <div className="mb-2 flex flex-wrap gap-1.5" role="tablist" aria-label="Categorías de actividades">
              {GRUPOS_GEN.map((g) => (
                <button key={g} type="button" role="tab" aria-selected={grupoGen === g} onClick={() => setGrupoGen(g)} className={`rounded-full px-3 py-1 text-xs font-extrabold ${grupoGen === g ? 'bg-marca-600 text-white' : 'bg-slate-100 text-suave hover:bg-slate-200'}`}>
                  {g} <span className="opacity-70">{TIPOS_GEN.filter((t) => t.grupo === g).length}</span>
                </button>
              ))}
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" role="radiogroup" aria-label={grupoGen}>
              {TIPOS_GEN.filter((t) => t.grupo === grupoGen).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={tipo === t.id}
                  onClick={() => setTipo(t.id)}
                  className={`rounded-2xl border-2 p-3 text-left transition ${tipo === t.id ? 'border-marca-500 bg-marca-50' : 'border-borde hover:border-marca-300'}`}
                >
                  <span className="text-2xl" aria-hidden="true">{t.icono}</span>
                  <span className="block text-sm font-black">{t.nombre}</span>
                  <span className="block text-xs text-suave">{t.sub}</span>
                </button>
              ))}
            </div>
          </fieldset>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Campo label={`Cantidad de ${defTipo.unidad}${defTipo.maxCantidad ? ` (máx. ${defTipo.maxCantidad})` : ''}`}>
              <select className={inp} value={cantidad} onChange={(e) => setCantidad(+e.target.value)}>
                {[3, 5, 8, 10, 15].map((n) => <option key={n} value={n}>{n}</option>)}
              </select>
            </Campo>
            <Campo label="Dificultad">
              <select className={inp} value={dificultad} onChange={(e) => setDificultad(e.target.value)}>
                <option value="fácil">Fácil</option>
                <option value="media">Media</option>
                <option value="difícil">Difícil</option>
              </select>
            </Campo>
          </div>

          {!conectada && <p className="mt-3 rounded-xl bg-amber-50 p-3 text-sm font-bold text-amber-800">Primero guarda la clave de la IA (paso 1).</p>}
          {error && <p className="mt-3 rounded-xl bg-rose-50 p-3 text-sm font-bold text-rose-700">{error}</p>}
          {aviso && <p className="mt-3 rounded-xl bg-emerald-50 p-3 text-sm font-bold text-emerald-800">{aviso}</p>}

          <button className={`${btn} mt-4 w-full bg-marca-600 py-3 text-base text-white`} onClick={generar} disabled={!conectada || generando}>
            {generando ? <><Loader2 className="size-5 animate-spin" />Generando…</> : <><Plus className="size-5" />Generar: {defTipo.nombre}</>}
          </button>
        </Paso>

        {(preguntas.length > 0 || actividades.length > 0) && (
          <Paso
            n="3"
            titulo="Revisa y agrega"
            sub={actividades.length ? 'Revisa y corrige el contenido antes de agregarlo.' : 'Edita lo que quieras. Marca con el círculo la respuesta correcta.'}
            estado={<button className={`${btn} bg-slate-200 !px-3 !py-1.5`} onClick={generar} disabled={generando}><RefreshCw className="size-4" />Regenerar</button>}
          >
            {actividades.length > 0 && (
              <ol className="space-y-4">
                {actividades.map((a, i) => {
                  const campos = camposDe(a.tipo);
                  const def = TIPOS_GEN.find((t) => t.tipoActividad === a.tipo);
                  return (
                    <li key={i} className="rounded-2xl border border-borde p-4">
                      <div className="mb-3 flex items-center gap-2">
                        <span className="text-xl" aria-hidden="true">{def?.icono}</span>
                        <span className="min-w-0 flex-1 text-sm font-black">{actividades.length > 1 ? `${i + 1}. ` : ''}{def?.nombre}</span>
                        {actividades.length > 1 && (
                          <button type="button" aria-label="Quitar actividad" onClick={() => setActividades((xs) => xs.filter((_, k) => k !== i))} className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"><Trash2 className="size-4" /></button>
                        )}
                      </div>
                      {campos ? (
                        <Campos campos={campos} obj={a} onChange={(o) => setActividades((xs) => xs.map((x, k) => (k === i ? o : x)))} />
                      ) : (
                        <pre className="max-h-80 overflow-auto rounded-xl bg-slate-50 p-3 text-xs">{JSON.stringify(a, null, 2)}</pre>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
            {tipoGenerado === 'vf' && (
              <ol className="space-y-3">
                {preguntas.map((p, i) => (
                  <li key={i} className="rounded-2xl border border-borde p-3">
                    <div className="flex items-start gap-2">
                      <span className="mt-2 text-sm font-black text-marca-600">{i + 1}.</span>
                      <textarea className={`${inp} min-h-14 font-bold`} value={p.texto} onChange={(e) => editar(i, { texto: e.target.value })} />
                      <select aria-label="Es verdadera o falsa" className={`${inp} w-32 shrink-0 ${p.verdadero ? 'border-emerald-400' : 'border-rose-400'}`} value={String(p.verdadero)} onChange={(e) => editar(i, { verdadero: e.target.value === 'true' })}>
                        <option value="true">Verdadera</option>
                        <option value="false">Falsa</option>
                      </select>
                      <button type="button" aria-label="Eliminar afirmación" onClick={() => setPreguntas((ps) => ps.filter((_, k) => k !== i))} className="mt-1 rounded-lg p-2 text-rose-600 hover:bg-rose-50"><Trash2 className="size-4" /></button>
                    </div>
                    <div className="mt-2"><Campo label="Explicación"><textarea className={`${inp} min-h-14`} value={p.explicacion} onChange={(e) => editar(i, { explicacion: e.target.value })} /></Campo></div>
                  </li>
                ))}
              </ol>
            )}
            {tipoGenerado === 'unir' && (
              <ol className="space-y-2">
                {preguntas.map((p, i) => (
                  <li key={i} className="flex items-center gap-2">
                    <span className="text-sm font-black text-marca-600">{i + 1}.</span>
                    <input className={inp} aria-label="Elemento" value={p.a} onChange={(e) => editar(i, { a: e.target.value })} />
                    <span aria-hidden="true">↔</span>
                    <input className={inp} aria-label="Pareja" value={p.b} onChange={(e) => editar(i, { b: e.target.value })} />
                    <button type="button" aria-label="Eliminar pareja" onClick={() => setPreguntas((ps) => ps.filter((_, k) => k !== i))} className="rounded-lg p-2 text-rose-600 hover:bg-rose-50"><Trash2 className="size-4" /></button>
                  </li>
                ))}
              </ol>
            )}
            {tipoGenerado === 'opcion' && (
            <ol className="space-y-4">
              {preguntas.map((p, i) => (
                <li key={i} className="rounded-2xl border border-borde p-4">
                  <div className="flex items-start gap-2">
                    <span className="mt-2 text-sm font-black text-marca-600">{i + 1}.</span>
                    <textarea className={`${inp} min-h-14 font-bold`} value={p.pregunta} onChange={(e) => editar(i, { pregunta: e.target.value })} />
                    <button type="button" aria-label="Eliminar pregunta" onClick={() => setPreguntas((ps) => ps.filter((_, k) => k !== i))} className="mt-1 rounded-lg p-2 text-rose-600 hover:bg-rose-50"><Trash2 className="size-4" /></button>
                  </div>
                  <div className="mt-2 space-y-1.5">
                    {p.opciones.map((o, k) => (
                      <label key={k} className="flex items-center gap-2">
                        <input type="radio" name={`c${i}`} checked={p.correcta === k} onChange={() => editar(i, { correcta: k })} aria-label="Es la correcta" />
                        <input className={`${inp} ${p.correcta === k ? 'border-emerald-400 bg-emerald-50' : ''}`} value={o} onChange={(e) => editar(i, { opciones: p.opciones.map((x, j) => (j === k ? e.target.value : x)) })} />
                      </label>
                    ))}
                  </div>
                  <div className="mt-2 grid gap-2 sm:grid-cols-2">
                    <Campo label="Explicación (la dice el tutor)"><textarea className={`${inp} min-h-16`} value={p.explicacion} onChange={(e) => editar(i, { explicacion: e.target.value })} /></Campo>
                    <Campo label="Pista (sin revelar la respuesta)"><textarea className={`${inp} min-h-16`} value={p.pista} onChange={(e) => editar(i, { pista: e.target.value })} /></Campo>
                  </div>
                </li>
              ))}
            </ol>
            )}

            <div className="mt-5 rounded-2xl bg-slate-50 p-4">
              <p className="mb-2 text-sm font-black">Agregar a la lección:</p>
              <div className="grid gap-2 sm:grid-cols-2">
                <select className={inp} value={ui} onChange={(e) => { setUi(+e.target.value); setLi(0); }}>
                  {grado.unidades.map((u, i) => <option key={u.id} value={i}>{u.titulo}</option>)}
                </select>
                <select className={inp} value={li} onChange={(e) => setLi(+e.target.value)}>
                  {unidad.lecciones.map((l, i) => <option key={l.id} value={i}>{l.titulo}</option>)}
                </select>
              </div>
              {tipoGenerado === 'opcion' && <label className="mt-3 flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" checked={conTutor} onChange={(e) => setConTutor(e.target.checked)} />
                🦆 Mostrar el patito tutor (da pistas y anima)
              </label>}
              {tipoGenerado === 'opcion' && <label className="mt-3 flex items-center gap-2 text-sm font-bold">
                <input type="checkbox" checked={vision} onChange={(e) => setVision(e.target.checked)} />
                Que el estudiante responda con visión artificial (cámara)
              </label>}
              <button className={`${btn} mt-3 w-full bg-emerald-600 text-white`} onClick={agregar} disabled={actividades.length ? false : !preguntas.length || preguntas.some((p) => (tipoGenerado === 'vf' ? !p.texto.trim() : tipoGenerado === 'unir' ? !p.a.trim() || !p.b.trim() : !p.pregunta.trim() || p.opciones.some((o) => !o.trim())))}>
                <Plus className="size-4" />
                {actividades.length
                  ? `Agregar ${actividades.length === 1 ? 'la actividad' : `${actividades.length} actividades`} a la lección`
                  : `Agregar ${preguntas.length} ${tipoGenerado === 'unir' ? 'parejas' : tipoGenerado === 'vf' ? 'afirmaciones' : 'preguntas'} a la lección`}
              </button>
            </div>
          </Paso>
        )}
      </div>
    </div>
  );
}
