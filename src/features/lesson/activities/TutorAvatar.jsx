import { memo, useId } from 'react';

/**
 * Tutor: un patito blanco con gafas y moño. Cuatro estados:
 *  esperando (parpadea) · pista (bombilla) · acierto (festeja) · error (ánimo).
 * `animo` ('normal' | 'ok' | 'error') se mantiene por compatibilidad.
 */
function TutorAvatarBase({ hablando, estado, animo = 'normal', size = 128, className = '' }) {
  const st = estado || (animo === 'ok' ? 'acierto' : animo === 'error' ? 'error' : 'esperando');
  animo = st === 'acierto' ? 'ok' : st === 'error' ? 'error' : 'normal';
  const uid = useId().replace(/:/g, '');
  const g = (n) => `${n}-${uid}`;
  const moño = animo === 'error' ? '#F59E0B' : animo === 'ok' ? '#22C55E' : '#2563EB';
  return (
    <div className={`${st === 'acierto' ? 'tutor-salta' : st === 'error' ? 'tutor-animo' : 'tutor-flota'} ${className}`} style={{ width: size, height: size }} role="img" aria-label={st === 'acierto' ? 'Tutor festejando' : st === 'error' ? 'Tutor animándote' : st === 'pista' ? 'Tutor con una pista' : hablando ? 'Tutor hablando' : 'Tutor esperando'}>
      <svg viewBox="0 0 200 200" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id={g('cuerpo')} cx="40%" cy="30%" r="80%"><stop offset="0%" stopColor="#FFFFFF" /><stop offset="100%" stopColor="#E2E8F0" /></radialGradient>
          <linearGradient id={g('pico')} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#FFB347" /><stop offset="100%" stopColor="#F97316" /></linearGradient>
          <radialGradient id={g('lente')} cx="35%" cy="30%" r="80%"><stop offset="0%" stopColor="#fff" stopOpacity=".55" /><stop offset="100%" stopColor="#CFE4FF" stopOpacity=".1" /></radialGradient>
        </defs>
        {hablando && [0, 1, 2].map((i) => (
          <g key={i}>
            <path className="tutor-onda" style={{ animationDelay: `${i * 0.22}s` }} d={`M${30 - i * 10} ${80 - i * 6} Q ${18 - i * 10} 102 ${30 - i * 10} ${124 + i * 6}`} stroke="#5DB8FF" strokeWidth="3" strokeLinecap="round" fill="none" />
            <path className="tutor-onda" style={{ animationDelay: `${i * 0.22}s` }} d={`M${170 + i * 10} ${80 - i * 6} Q ${182 + i * 10} 102 ${170 + i * 10} ${124 + i * 6}`} stroke="#5DB8FF" strokeWidth="3" strokeLinecap="round" fill="none" />
          </g>
        ))}
        {/* Patas */}
        <path d="M78 186 Q 70 196 60 194 Q 66 188 70 182 Z M122 186 Q 130 196 140 194 Q 134 188 130 182 Z" fill="#F97316" />
        <g className="tutor-respira">
          {/* Cuerpo */}
          <ellipse cx="100" cy="158" rx="50" ry="38" fill={`url(#${g('cuerpo')})`} stroke="#CBD5E1" strokeWidth="2.5" />
          {/* Alas */}
          <path transform={st === 'acierto' ? 'rotate(35 60 150)' : undefined} d="M52 140 Q 36 160 50 178 Q 62 170 66 150 Z" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="2.5" strokeLinejoin="round" />
          <path transform={st === 'acierto' ? 'rotate(-35 140 150)' : undefined} d="M148 140 Q 164 160 150 178 Q 138 170 134 150 Z" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="2.5" strokeLinejoin="round" />
          {/* Libro bajo el ala */}
          <g transform="rotate(-10 62 172)">
            <rect x="46" y="160" width="32" height="22" rx="2.5" fill="#F5B400" />
            <rect x="46" y="160" width="5" height="22" rx="1.5" fill="#D99A00" />
            <rect x="56" y="166" width="16" height="2.4" rx="1" fill="#FFF3C4" />
            <rect x="56" y="171" width="11" height="2.4" rx="1" fill="#FFF3C4" />
          </g>
          {/* Moño */}
          <path d="M100 134 L 82 124 L 82 146 Z M100 134 L 118 124 L 118 146 Z" fill={moño} style={{ transition: 'fill .3s' }} />
          <circle cx="100" cy="134" r="5" fill="#1E3A8A" />
        </g>
        {/* Cabeza */}
        <circle cx="100" cy="84" r="46" fill={`url(#${g('cuerpo')})`} stroke="#CBD5E1" strokeWidth="2.5" />
        {/* Mechón */}
        <path d="M96 40 Q 92 24 104 22 Q 100 32 108 40" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {/* Mejillas */}
        <ellipse cx="62" cy="100" rx="8" ry="5" fill="#FDA4AF" opacity=".55" />
        <ellipse cx="138" cy="100" rx="8" ry="5" fill="#FDA4AF" opacity=".55" />
        {/* Ojos */}
        <g className="tutor-parpadeo">
          <ellipse cx="80" cy="78" rx="5.5" ry="6.5" fill="#1E293B" />
          <ellipse cx="120" cy="78" rx="5.5" ry="6.5" fill="#1E293B" />
          <circle cx="82" cy="75.5" r="2" fill="#fff" />
          <circle cx="122" cy="75.5" r="2" fill="#fff" />
        </g>
        {/* Cejas */}
        {st === 'error' ? (
          <g>
            <path d="M68 66 Q 80 62 90 56" stroke="#94A3B8" strokeWidth="3" fill="none" strokeLinecap="round" />
            <path d="M110 56 Q 120 62 132 66" stroke="#94A3B8" strokeWidth="3" fill="none" strokeLinecap="round" />
          </g>
        ) : (
          <g transform={st === 'pista' ? 'translate(0 -4)' : undefined}>
            <path d="M68 62 Q 80 56 90 62" stroke="#94A3B8" strokeWidth="3" fill="none" strokeLinecap="round" />
            <path d="M110 62 Q 120 56 132 62" stroke="#94A3B8" strokeWidth="3" fill="none" strokeLinecap="round" />
          </g>
        )}
        {/* Gafas redondas */}
        <circle cx="80" cy="78" r="16" fill={`url(#${g('lente')})`} stroke="#1E2A44" strokeWidth="3.2" />
        <circle cx="120" cy="78" r="16" fill={`url(#${g('lente')})`} stroke="#1E2A44" strokeWidth="3.2" />
        <path d="M96 76 Q 100 72 104 76" stroke="#1E2A44" strokeWidth="3.2" fill="none" strokeLinecap="round" />
        <path d="M64 76 L 56 72 M136 76 L 144 72" stroke="#1E2A44" strokeWidth="3" strokeLinecap="round" />
        {/* Pico */}
        <ellipse cx="100" cy="106" rx="24" ry="10" fill={`url(#${g('pico')})`} />
        <ellipse cx="94" cy="104" rx="2" ry="1.4" fill="#9A3412" opacity=".6" />
        <ellipse cx="106" cy="104" rx="2" ry="1.4" fill="#9A3412" opacity=".6" />
        {hablando ? (
          <g>
            <ellipse className="tutor-boca" cx="100" cy="116" rx="17" ry="8" fill="#9A3412" />
            <ellipse cx="100" cy="119" rx="9" ry="3" fill="#F27A86" />
            <ellipse cx="100" cy="112" rx="21" ry="5.5" fill="#F97316" />
          </g>
        ) : animo === 'error' ? (
          <path d="M88 118 Q 100 112 112 118" stroke="#C2410C" strokeWidth="3.2" fill="none" strokeLinecap="round" />
        ) : (
          <path d={st === 'acierto' ? 'M82 112 Q 100 132 118 112' : 'M86 114 Q 100 124 114 114'} stroke="#C2410C" strokeWidth="3.2" fill="none" strokeLinecap="round" />
        )}
        {st === 'pista' && (
          <g className="tutor-bombilla">
            <circle cx="160" cy="36" r="22" fill="#FDE047" opacity=".25" />
            <path d="M160 22 a12 12 0 0 1 6 22 v6 h-12 v-6 a12 12 0 0 1 6 -22 z" fill="#FACC15" stroke="#CA8A04" strokeWidth="2.2" strokeLinejoin="round" />
            <rect x="154" y="51" width="12" height="5" rx="2" fill="#94A3B8" />
            <path d="M160 6 v-4 M176 14 l3 -3 M144 14 l-3 -3 M182 34 h4 M134 34 h-4" stroke="#FACC15" strokeWidth="2.6" strokeLinecap="round" />
          </g>
        )}
        {st === 'acierto' && (
          <g>
            {[['#F43F5E', 30, 60, 0], ['#22C55E', 168, 54, 0.25], ['#3B82F6', 50, 30, 0.5], ['#FACC15', 150, 22, 0.75], ['#A855F7', 100, 14, 1], ['#F97316', 18, 96, 0.4], ['#14B8A6', 184, 92, 0.9]].map(([c, x, y, d], i) => (
              <rect key={i} className="tutor-confeti" style={{ animationDelay: `${d}s` }} x={x} y={y} width="8" height="8" rx="2" fill={c} />
            ))}
          </g>
        )}
        {st === 'error' && <path d="M142 56 q6 9 0 14 q-6 -5 0 -14 z" fill="#7DD3FC" stroke="#38BDF8" strokeWidth="1.5" />}
      </svg>
    </div>
  );
}

export default memo(TutorAvatarBase);
