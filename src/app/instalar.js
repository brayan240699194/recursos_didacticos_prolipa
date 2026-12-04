// Instalación como app (PWA): guarda el aviso «beforeinstallprompt» del navegador para
// mostrar nuestro propio botón «Instalar app». Se importa en main.jsx, antes de montar
// React, para no perder el evento (el navegador lo dispara una sola vez al cargar).
import { useSyncExternalStore } from 'react';

let aviso = null; // evento diferido de Chrome/Edge/Android
let instalada = false;
const oyentes = new Set();
const avisar = () => oyentes.forEach((f) => f());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // evita la mini-barra del navegador: usamos nuestro botón
    aviso = e;
    avisar();
  });
  window.addEventListener('appinstalled', () => {
    aviso = null;
    instalada = true;
    avisar();
  });
}

/** ¿La app ya se está usando instalada (ventana propia, sin barra del navegador)? */
export function enModoApp() {
  if (typeof window === 'undefined') return false;
  return instalada || window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
}

/** iPhone/iPad con Safari: no hay botón automático, se instala con Compartir → «Agregar a inicio». */
export function esIOS() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
}

function estado() {
  if (enModoApp()) return 'instalada';
  if (aviso) return 'disponible';
  if (esIOS()) return 'ios';
  return 'no';
}

/** Estado de instalación: 'disponible' | 'ios' | 'instalada' | 'no' (el navegador no lo ofrece). */
export function useInstalacion() {
  return useSyncExternalStore(
    (f) => {
      oyentes.add(f);
      return () => oyentes.delete(f);
    },
    estado,
    () => 'no',
  );
}

/** Abre el cuadro de instalación del navegador. Devuelve true si el usuario aceptó. */
export async function instalar() {
  if (!aviso) return false;
  const e = aviso;
  aviso = null;
  avisar();
  try {
    await e.prompt();
    const { outcome } = await e.userChoice;
    return outcome === 'accepted';
  } catch {
    return false;
  }
}
