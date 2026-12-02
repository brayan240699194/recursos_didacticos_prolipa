# Panel de administración

Ruta: `/#/admin`. Edita grados, unidades, lecciones, actividades (JSON con plantillas) y asignaturas.

## Modo local (solo desarrollo)
Sin Firebase configurado, los cambios se guardan en el navegador (para probar). Por seguridad, este modo solo se abre en `npm run dev`, en `localhost` o si se compila con `VITE_ADMIN_LOCAL=true`. En cualquier otro servidor sin Firebase, el panel queda bloqueado.

## Activar Firebase
1. Consola Firebase → crear proyecto → Authentication (correo/contraseña) y Firestore.
2. Copiar `public/firebase-config.example.json` a `public/firebase-config.json` con los datos de la app web. (No requiere recompilar.)
3. Publicar `firestore.rules`. **Vuelve a publicarlas después de actualizar la app**: ahora validan la forma de los documentos y protegen la colección `respaldos`.
4. Crear usuario en Authentication y, en Firestore, el documento `admins/<UID del usuario>`.
5. Entrar a `/#/admin` y pulsar **Publicar**: el contenido se guarda en la colección `contenido` (`meta` + `grado_<id>`). Si Firestore está vacío o sin conexión, la app usa `curriculo-data.json`.

## Unidades y lecciones: filtro Grado → Asignatura
Elige primero el **grado** y luego la **asignatura**. Hasta entonces el árbol queda oculto y los botones **+ Unidad** / **+ Lección** están desactivados. Las lecciones nuevas se crean con la asignatura elegida, y las unidades nuevas quedan etiquetadas con ella (`"materia": "<id>"`).

## Ocultar sin borrar (ojo 👁)
Grados, asignaturas y unidades tienen un botón de visibilidad. Ocultar guarda `"visible": false`: los estudiantes dejan de verlo, pero el registro sigue en Firebase y el progreso se conserva. La ocultación va en cascada (un grado oculto oculta sus unidades y lecciones; una asignatura oculta, sus lecciones en todos los grados). Siempre debe quedar al menos un grado visible. Borrar (🗑) sigue disponible como acción secundaria, con confirmación.

## Seguridad (tríada CIA)
- **Confidencialidad:** solo los usuarios con `admins/<uid>` publican. El rol se vuelve a comprobar en el servidor (token fresco) justo antes de cada publicación. La sesión se cierra sola tras 30 min sin actividad; el borrador se conserva.
- **Integridad:** antes de publicar se validan los ids únicos (grados, unidades, lecciones y asignaturas), las referencias a asignaturas y las respuestas correctas. No se puede borrar una asignatura en uso. La publicación es atómica (`writeBatch`) y las reglas de Firestore rechazan documentos mal formados.
- **Disponibilidad:** cada publicación (y «Restablecer al original») guarda antes un respaldo de la versión vigente en `respaldos/` (se conservan los 5 últimos). Si el respaldo falla, no se publica. Desde **Respaldos** se restaura uno como borrador. **Exportar JSON** / **Importar JSON** permiten respaldos manuales; lo importado se valida y entra como borrador.

## Despliegue
`npm run build && npm run preview -- --host --port 6080`
