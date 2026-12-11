// Marco común de los simuladores a pantalla completa (circuito, ciclo del agua, fracciones).
// Estructura: <MarcoSim titulo cabecera> <div class="sim-escena">…dibujo…</div> <div class="sim-panel">…controles…</div> </MarcoSim>
// En pantallas anchas el dibujo va a la izquierda y el panel a la derecha; en celular vertical, uno debajo del otro.
const ESTILOS = `
.sim { container-type: size; height: calc(100dvh - 7.5rem); min-height: 0; display: flex; flex-direction: column; gap: .5rem; overflow: hidden; padding: clamp(.5rem, 2cqmin, 1.25rem); }
.ajuste-caja > .modo-juego > .sim { height: 100%; }
.sim-cab { flex-shrink: 0; display: flex; align-items: center; justify-content: center; gap: .75rem; flex-wrap: wrap; font-weight: 800; font-size: clamp(.95rem, 3.2cqmin, 1.4rem); }
.sim-cuerpo { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: .5rem; }
.sim-escena { flex: 1; min-height: 0; display: flex; align-items: center; justify-content: center; }
.sim-escena > svg { width: 100%; height: 100%; max-width: 100%; max-height: 100%; }
.sim-panel { flex-shrink: 0; display: flex; flex-direction: column; gap: .4rem; }
.sim-panel > button { min-height: 3rem; }
.sim-aviso { text-align: center; font-weight: 800; font-size: clamp(.85rem, 2.8cqmin, 1.15rem); line-height: 1.15; }
@container (min-width: 40rem) and (min-aspect-ratio: 13/10) {
  .sim-cuerpo { flex-direction: row; align-items: stretch; gap: 1.25rem; }
  .sim-panel { flex: 0 0 min(24rem, 40%); justify-content: center; }
}
`;

export default function MarcoSim({ titulo, cabecera, children }) {
  return (
    <div className="tarjeta sim">
      <style>{ESTILOS}</style>
      {titulo && <h2 className="sr-only">{titulo}</h2>}
      {cabecera && <div className="sim-cab">{cabecera}</div>}
      <div className="sim-cuerpo">{children}</div>
    </div>
  );
}
