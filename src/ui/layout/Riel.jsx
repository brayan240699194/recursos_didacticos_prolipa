// Barra de iconos (escritorio) compartida por el panel del docente y la app del estudiante.
// Cerrada mide 64 px y muestra solo los iconos; al pasar el mouse (o con Tab) se despliega sobre
// el contenido y cada área muestra siempre sus secciones debajo.
import { Link } from 'react-router-dom';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { Distintivo } from '../componentes/Iconos.jsx';

export const ACTIVO = 'bg-linear-to-r from-marca-600 to-marca-400 text-white shadow-azul';

/** Texto que solo se ve con la barra desplegada. */
export const soloAbierta = 'opacity-0 transition-opacity duration-150 group-hover/riel:opacity-100 group-has-[:focus-visible]/riel:opacity-100';

/** Enlace (si trae `to`) o botón (si trae `onClick`). */
function Destino({ to, onClick, children, ...props }) {
  return to ? (
    <Link to={to} {...props}>
      {children}
    </Link>
  ) : (
    <button type="button" onClick={onClick} {...props}>
      {children}
    </button>
  );
}

/**
 * `grupos`: [{ clave, nombre, Icono, activo, to | onClick, hijos?: [{ clave, nombre, activo, to | onClick, color? }] }].
 * Un grupo con hijos se marca suave cuando está activo; el hijo activo, en azul oscuro.
 * Un grupo con `seccion: true` no es un destino: se dibuja como etiqueta («CONTENIDO») y sus `hijos` como filas con ícono
 * (`Icono`), así la barra plegada sigue siendo entendible.
 * `fijo` + `alternar` (opcionales): la barra queda siempre desplegada y un botón la pliega o la fija.
 * `arriba` va antes de las secciones (p. ej. el buscador); `pie` se muestra al fondo solo con la barra desplegada.
 */
export default function Riel({ grupos, etiqueta = 'Menú principal', arriba, pie, perfil, fijo = false, alternar }) {
  const visible = fijo ? 'opacity-100' : soloAbierta;
  const bloque = fijo ? 'block' : 'hidden group-hover/riel:block group-has-[:focus-visible]/riel:block';
  return (
    <aside
      aria-label={etiqueta}
      className={`group/riel fixed inset-y-0 left-0 z-40 hidden ${fijo ? 'w-64' : 'w-16'} flex-col overflow-x-hidden overflow-y-auto [scrollbar-width:none] border-r border-borde bg-superficie px-3 py-4 transition-[width,box-shadow] duration-200 ease-out will-change-[width] hover:w-64 hover:shadow-elevada has-[:focus-visible]:w-64 has-[:focus-visible]:shadow-elevada lg:flex`}
    >
      <div className="mb-5 flex h-10 shrink-0 items-center gap-3 pl-0.5">
        <Distintivo className="size-9" />
        <span className={`truncate text-base leading-tight font-black whitespace-nowrap text-marca-600 ${visible}`}>
          Prolipa
          <span className="block text-[11px] font-semibold text-suave">Recursos didácticos</span>
        </span>
      </div>
      {arriba && <div className="mb-3 shrink-0">{arriba}</div>}
      {alternar && (
        <button
          type="button"
          onClick={alternar}
          aria-pressed={fijo}
          title={fijo ? 'Plegar el menú' : 'Mantener el menú abierto'}
          className="mb-2 flex h-10 w-full shrink-0 items-center gap-3 rounded-lg px-2.5 text-left text-sm font-bold whitespace-nowrap text-tinta/75 transition-colors hover:bg-marca-50 hover:text-marca-700"
        >
          {fijo ? <PanelLeftClose className="size-5 shrink-0" aria-hidden="true" /> : <PanelLeftOpen className="size-5 shrink-0" aria-hidden="true" />}
          <span className={`flex-1 truncate ${visible}`}>{fijo ? 'Plegar menú' : 'Mantener abierto'}</span>
        </button>
      )}
      <nav aria-label="Secciones" className="space-y-1">
        {grupos.map(({ clave, nombre, Icono, activo, to, onClick, hijos = [], seccion = false }) => {
          if (seccion) {
            return (
              <div key={clave} role="group" aria-label={nombre} className="mt-3 space-y-1 border-t border-borde pt-2">
                <p className={`h-4 truncate px-2.5 text-[11px] leading-4 font-black tracking-wider whitespace-nowrap text-suave uppercase ${visible}`}>{nombre}</p>
                {hijos.map((h) => (
                  <Destino
                    key={h.clave}
                    to={h.to}
                    onClick={h.onClick}
                    title={h.nombre}
                    aria-current={h.activo ? 'page' : undefined}
                    className={`flex h-10 w-full items-center gap-3 rounded-lg px-2.5 text-left text-sm font-bold whitespace-nowrap transition-colors ${h.activo ? ACTIVO : 'text-tinta/75 hover:bg-marca-50 hover:text-marca-700'}`}
                  >
                    {h.Icono && <h.Icono className="size-5 shrink-0" aria-hidden="true" />}
                    <span className={`flex-1 truncate ${visible}`}>{h.nombre}</span>
                  </Destino>
                ))}
              </div>
            );
          }
          const varias = hijos.length > 0;
          return (
            <div key={clave}>
              <Destino
                to={to}
                onClick={onClick}
                aria-current={!varias && activo ? 'page' : undefined}
                className={`flex h-10 w-full items-center gap-3 rounded-lg px-2.5 text-left text-sm font-bold whitespace-nowrap transition-colors ${
                  activo ? (varias ? 'bg-marca-50 text-marca-700' : ACTIVO) : 'text-tinta/75 hover:bg-marca-50 hover:text-marca-700'
                }`}
              >
                <Icono className="size-5 shrink-0" aria-hidden="true" />
                <span className={`flex-1 truncate ${visible}`}>{nombre}</span>
              </Destino>
              {varias && (
                <div className={`mt-0.5 mb-1 space-y-0.5 pl-[2.6rem] ${bloque}`}>
                  {hijos.map((h) => (
                    <Destino
                      key={h.clave}
                      to={h.to}
                      onClick={h.onClick}
                      aria-current={h.activo ? 'page' : undefined}
                      className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-[13px] font-bold whitespace-nowrap transition-colors ${h.activo ? ACTIVO : 'text-tinta/75 hover:bg-marca-50 hover:text-marca-700'}`}
                    >
                      {h.color && <span className="size-2 shrink-0 rounded-full" style={{ background: h.color }} aria-hidden="true" />}
                      <span className="truncate">{h.nombre}</span>
                    </Destino>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>
      {pie && <div className={`mt-auto pt-4 ${bloque}`}>{pie}</div>}
      {/* `perfil`: siempre visible al fondo (con la barra plegada solo se ve el avatar) */}
      {perfil && <div className={`${pie ? '' : 'mt-auto'} shrink-0 border-t border-borde pt-3`}>{perfil}</div>}
    </aside>
  );
}
