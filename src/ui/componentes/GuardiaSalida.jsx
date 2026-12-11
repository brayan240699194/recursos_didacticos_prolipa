// Botón «atrás» del celular: dentro de la app solo retrocede una pantalla. Cuando el siguiente
// «atrás» sacaría al usuario de la app, pregunta antes «¿Quieres salir?» (Salir / Cancelar).
//
// Cómo funciona: al abrir la app se marca la entrada actual del historial (`aaBase`) y se agrega
// encima una copia. Si el usuario vuelve hasta la entrada marcada, se regresa enseguida a la copia
// (la pantalla no cambia) y se muestra el aviso. La sesión nunca se cierra por esto.
import { useEffect, useRef, useState } from 'react';
import { LogOut } from 'lucide-react';
import { Modal } from './Comunes.jsx';
import Boton from './Boton.jsx';

let armada = false; // una sola vez por carga (StrictMode monta los efectos dos veces)

export default function GuardiaSalida() {
  const [abierto, setAbierto] = useState(false);
  const saliendo = useRef(false);

  useEffect(() => {
    const h = window.history;
    if (!h?.pushState) return undefined;
    if (!armada) {
      armada = true;
      const estado = h.state;
      h.replaceState({ ...(estado || {}), aaBase: true }, '');
      h.pushState(estado, '', window.location.href);
    }
    const alVolver = (e) => {
      if (saliendo.current || !e.state?.aaBase) return;
      h.forward(); // vuelve a la pantalla donde estaba; el aviso decide si se sale
      setAbierto(true);
    };
    window.addEventListener('popstate', alVolver);
    return () => window.removeEventListener('popstate', alVolver);
  }, []);

  const salir = () => {
    saliendo.current = true;
    setAbierto(false);
    window.history.go(-2); // a la página anterior a la app (si se llegó desde otra)
    // App instalada o pestaña sin páginas anteriores: se intenta cerrar la ventana y, si el
    // navegador no lo permite, se queda en la primera entrada: el próximo «atrás» sale sin preguntar.
    setTimeout(() => {
      window.close();
      window.history.back();
    }, 300);
  };

  return (
    <Modal abierto={abierto} onCerrar={() => setAbierto(false)} titulo="¿Quieres salir de la app?">
      <p className="font-semibold text-suave">Tu avance queda guardado y tu sesión sigue abierta.</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Boton variante="secundario" onClick={() => setAbierto(false)}>
          Cancelar
        </Boton>
        <Boton onClick={salir}>
          <LogOut className="size-4" aria-hidden="true" /> Salir
        </Boton>
      </div>
    </Modal>
  );
}
