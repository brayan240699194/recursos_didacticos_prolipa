import { useEffect, useRef, useState } from 'react';
import { Trophy } from 'lucide-react';
import Boton from '../../components/ui/Boton.jsx';
import { sonar } from '../../utils/sound.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';
import ModoCamara, { Escenario } from './Escenario.jsx';

const ESTABLE_MS = 1000; // hay que sostener el número 1 segundo

function Juego({ actividad, camara, pasarATocar, onComplete }) {
  const retos = actividad.retos;
  const [i, setI] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [ok, setOk] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const [viendo, setViendo] = useState(0);
  const cursorRef = useRef(null);
  const desde = useRef(null);
  const bloqueado = useRef(false);
  const reto = retos[i];

  const acertar = () => {
    if (bloqueado.current) return;
    bloqueado.current = true;
    sonar('correcto');
    setOk(true);
    setAciertos((a) => a + 1);
    setTimeout(() => {
      bloqueado.current = false;
      setOk(false);
      setProgreso(0);
      desde.current = null;
      if (i + 1 < retos.length) setI(i + 1);
      else setFin(true);
    }, 1200);
  };
  const [fin, setFin] = useState(false);

  useEffect(() => {
    if (!camara || fin) return undefined;
    const t = setInterval(() => {
      const c = cursorRef.current?.current;
      if (!c || bloqueado.current) return;
      const n = c.visible ? c.dedos : -1;
      setViendo(n);
      if (n === reto.respuesta) {
        desde.current ??= Date.now();
        const p = Math.min(1, (Date.now() - desde.current) / ESTABLE_MS);
        setProgreso(p);
        if (p >= 1) acertar();
      } else {
        desde.current = null;
        setProgreso(0);
      }
    }, 100);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camara, i, fin]);

  if (fin)
    return (
      <div className="text-center">
        <Trophy className="mx-auto size-16 text-amber-500" aria-hidden="true" />
        <p className="mt-2 text-2xl font-black">¡Lo lograste!</p>
        <p className="mt-1 font-semibold text-suave">{aciertos} de {retos.length} retos</p>
        <Boton className="mt-5" tamano="lg" variante="exito" onClick={() => onComplete({ aciertos, total: retos.length })}>Continuar</Boton>
      </div>
    );

  return (
    <div>
      <Encabezado tipo="Cuenta con tus dedos" titulo={actividad.titulo} />
      <p className="mb-1 text-sm font-bold text-suave">Reto {i + 1} de {retos.length}</p>
      <p className="mb-4 rounded-2xl bg-amber-50 p-4 text-center text-3xl font-black">{reto.pregunta}</p>

      {camara ? (
        <>
          <Escenario camara onSinCamara={pasarATocar}>{(c) => { cursorRef.current = c; return null; }}</Escenario>
          <div className="mt-3 flex items-center gap-3">
            <p className="text-2xl font-black" aria-live="polite">{viendo >= 0 ? `Veo ${viendo}` : 'Muestra tus manos'}</p>
            <div className="h-4 flex-1 overflow-hidden rounded-full bg-slate-200" role="progressbar" aria-label="Mantén el número" aria-valuenow={Math.round(progreso * 100)}>
              <div className={`h-full transition-[width] duration-100 ${ok ? 'bg-emerald-500' : 'bg-marca-500'}`} style={{ width: `${(ok ? 1 : progreso) * 100}%` }} />
            </div>
          </div>
          <p className="mt-2 text-sm font-semibold text-suave">Sostén la cantidad correcta 1 segundo.</p>
        </>
      ) : (
        <div className="grid grid-cols-4 gap-2 sm:grid-cols-6" role="group" aria-label="Elige el número">
          {Array.from({ length: 11 }, (_, n) => (
            <Boton key={n} variante={ok && n === reto.respuesta ? 'exito' : 'secundario'} tamano="lg" disabled={ok} onClick={() => (n === reto.respuesta ? acertar() : sonar('incorrecto'))}>{n}</Boton>
          ))}
        </div>
      )}
      {ok && <p className="mt-3 text-center text-xl font-black text-emerald-600">¡Correcto!</p>}
    </div>
  );
}

export default function CuentaDedos({ actividad, onComplete }) {
  return (
    <ModoCamara actividad={actividad} etiqueta="Cuenta con tus dedos" instruccion="Muestra con tus dedos el número que pide el reto.">
      {(p) => <Juego actividad={actividad} onComplete={onComplete} {...p} />}
    </ModoCamara>
  );
}
