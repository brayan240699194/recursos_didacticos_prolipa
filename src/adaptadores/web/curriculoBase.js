// Contenido base que viene con la app (public/curriculo-data.json). Se pide a la red en tiempo
// de ejecución para que el equipo editorial pueda cambiarlo sin recompilar.
export async function cargarBase() {
  const r = await fetch(`${import.meta.env.BASE_URL}curriculo-data.json`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}
