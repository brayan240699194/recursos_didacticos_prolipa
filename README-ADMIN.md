# Panel de administración

Ruta: `/#/admin`. Edita grados, unidades, lecciones, actividades (JSON con plantillas) y asignaturas.

## Modo local (por defecto)
Sin Firebase configurado, los cambios se guardan en el navegador (para probar). "JSON" descarga el currículo editado.

## Activar Firebase
1. Consola Firebase → crear proyecto → Authentication (correo/contraseña) y Firestore.
2. Copiar `public/firebase-config.example.json` a `public/firebase-config.json` con los datos de la app web. (No requiere recompilar.)
3. Publicar `firestore.rules`.
4. Crear usuario en Authentication y, en Firestore, el documento `admins/<UID del usuario>`.
5. Entrar a `/#/admin` y pulsar **Publicar**: el contenido se guarda en la colección `contenido` (`meta` + `grado_<id>`). Si Firestore está vacío o sin conexión, la app usa `curriculo-data.json`.

## Despliegue
`npm run build && npm run preview -- --host --port 6080`
