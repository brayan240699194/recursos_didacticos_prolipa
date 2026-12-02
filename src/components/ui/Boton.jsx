import { sonar } from '../../utils/sound.js';

// Botón grande (mín. 48 px) y táctil, con un leve relieve inferior que da sensación de "presionar".
const VARIANTES = {
  primario: 'bg-marca-600 text-white shadow-[0_3px_0_0_var(--color-marca-800)] hover:bg-marca-700',
  exito: 'bg-emerald-600 text-white shadow-[0_3px_0_0_#047857] hover:bg-emerald-700',
  peligro: 'bg-rose-600 text-white shadow-[0_3px_0_0_#be123c] hover:bg-rose-700',
  aviso: 'bg-amber-400 text-amber-950 shadow-[0_3px_0_0_#d97706] hover:bg-amber-300',
  // Llamada principal sobre fondos de color: amarillo con texto y borde #0F172A (contraste ≈ 12:1, WCAG AAA).
  cta: 'bg-[#FACC15] text-[#0F172A] border-2 border-[#0F172A] shadow-[0_4px_0_0_#0F172A] hover:bg-[#FDE047] font-black! tracking-tight',
  secundario: 'bg-white text-tinta border border-borde shadow-[0_3px_0_0_var(--color-borde)] hover:bg-slate-50',
  fantasma: 'bg-transparent text-marca-700 hover:bg-marca-50',
};

const TAMANOS = {
  sm: 'min-h-10 px-3.5 text-sm rounded-xl',
  md: 'min-h-12 px-5 text-base rounded-xl',
  lg: 'min-h-14 px-6 text-lg rounded-2xl',
  xl: 'min-h-16 px-7 text-xl sm:text-2xl rounded-2xl',
};

export default function Boton({ variante = 'primario', tamano = 'md', className = '', children, onClick, sonido = true, ...props }) {
  return (
    <button
      type="button"
      className={`inline-flex items-center justify-center gap-2 font-extrabold transition select-none active:translate-y-[2px] active:shadow-none disabled:pointer-events-none disabled:opacity-40 ${VARIANTES[variante]} ${TAMANOS[tamano]} ${className}`}
      onClick={(e) => {
        if (sonido) sonar('click');
        onClick?.(e);
      }}
      {...props}
    >
      {children}
    </button>
  );
}
