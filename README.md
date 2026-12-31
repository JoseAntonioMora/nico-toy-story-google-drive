# Invitación de Nico — versión 2.0
React / Vite + Cloud Firestore + Google Drive personal + Vercel.
Migración desde la versión que ya subía fotografías a Drive. **No uses Firebase Storage.**

## 1. Antes de actualizar
- Haz una copia de tu proyecto actual, incluida la carpeta `public/assets/` y el archivo `.env.local` (guárdalo en privado).
- Conserva el proyecto Firebase, la carpeta Drive y las variables de Google ya configuradas; no generes otra carpeta ni otro refresh token si lo que tienes funciona.
- No despliegues la versión vieja después de publicar las reglas nuevas: los registros y el álbum antiguos dejarán de funcionar desde esa versión.
- Las fotografías de prueba que ya están en `events/nico-2-2027/photos` son compatibles con la galería y el reinicio si tienen su campo `driveFileId`. La colección antigua `guests` no se usa ni se migra automáticamente. Crea las familias desde el nuevo panel; si eran pruebas, puedes borrar la colección antigua manualmente tras comprobar que no contiene datos que quieras conservar.

## 2. Reemplazar archivos
Descomprime el ZIP en una carpeta nueva. Copia **tus recursos existentes** a `public/assets/` y tu `.env.local` anterior al nuevo proyecto. Si actualizas el repositorio existente, reemplaza los archivos de código por los del ZIP; elimina explícitamente `api/reveal.js` y `api/_lib/` de la versión anterior (la ruta vieja de revelación no debe seguir publicada). No elimines tus archivos de imagen ni los secretos guardados en Vercel.

En Git, confirma que las eliminaciones se incluyen en tu commit. `.gitignore` excluye `.env.local`, node_modules y dist. Nunca subas el archivo secreto a GitHub.

### Recursos de la invitación
| Archivo | Uso |
|---|---|
| fiesta.jpg | Portada y tarjeta del evento. Si no existe, se intenta fiesta.png. |
| buzz.png / woody.png | Portada, tarjetas y despedida |
| alien.png / rex.png / jessie.png | Decoración |
| slinky.png / hamm.png / mr-potato-head.png | Decoración |
| bo-peep.png / forky.png | Decoración |
| pelota.png | Opcional: pelota transparente (ej. 256 × 256). Si no existe, se muestra una pelota original CSS. |
| musica.mp3 | Tu música autorizada, como antes |

El fondo azul y las nubes se dibujan por CSS; ya no necesitas cuarto-andy.jpg. Usa los PNG transparentes que ya tienes. Los recursos con derechos de terceros no se distribuyen en este ZIP.

## 3. Variables de entorno nuevas
Vercel > tu proyecto > Settings > Environment Variables. Añade estas variables **solo del servidor**, sin prefijo VITE_:
- `ADMIN_USERNAME`: el usuario que tú elijas.
- `ADMIN_PASSWORD`: contraseña privada larga, de al menos 16 caracteres (máximo 100); distinta de las de las familias.
- `SESSION_SECRET`: secreto aleatorio de mínimo 32 caracteres; puedes generar uno en PowerShell con Node:
  ```powershell
  node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
  ```
  Pega el resultado directamente en Vercel, nunca en el código ni en Git.

Marca Production y, si vas a probar en un deployment Preview aislado, Preview. Si cambias SESSION_SECRET, las sesiones de todos expiran. Cambiar ADMIN_PASSWORD invalida sesiones de anfitriones; cambiar una contraseña familiar invalida las sesiones de esa familia.

Conserva la configuración anterior:
```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
FIREBASE_PROJECT_ID=
FIREBASE_CLIENT_EMAIL=
FIREBASE_PRIVATE_KEY=
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
GOOGLE_REFRESH_TOKEN=
GOOGLE_DRIVE_FOLDER_ID=
```
No necesitas `VITE_FIREBASE_STORAGE_BUCKET` ni `ADMIN_REVEAL_KEY`. Quita `DRIVE_SETUP_KEY` en Vercel si ya creaste la carpeta. La ruta /api/setup-drive se conserva por compatibilidad, pero queda deshabilitada sin esa variable. No copies los valores de ejemplo vacíos encima de los tuyos.
Para pruebas reales locales, usa el mismo .env.local y agrega las tres nuevas variables. No se requiere activar Firebase Authentication: este diseño usa sesiones firmadas por la API y contraseñas familiares con hash scrypt en Firestore.

## 4. Instalar, reglas y despliegue
Usa Node 22 o 24 (preferentemente 24 para coincidir con el entorno de compilación).
```powershell
npm ci
npm test
npm run build
npm run dev
```
Vite solo previsualiza la interfaz: para registros, álbum y panel necesitas las rutas API. Para probarlas localmente:
```powershell
npx vercel dev
```
No se requiere crear índices compuestos. Firestore Admin usa tu cuenta de servicio existente y debe poder leer/escribir/eliminar documentos.

En Firebase Console > Firestore Database > Rules, pega **todo el nuevo firestore.rules** y publica. Las reglas deniegan lecturas/escrituras de familias y fotos desde el cliente; solo permiten leer el documento del evento (indicador no sensible). Toda operación privada pasa por la API. Si el proyecto Firebase aloja otros sistemas, NO reemplaces reglas de otras colecciones: integra solo las reglas del evento y revisa que no haya un match general que las vuelva públicas. Firebase combina permisos por OR.

Sube el código al repositorio Git y despliega de nuevo en Vercel. El framework es Vite, build npm run build y output dist. Asegúrate de que las variables estén aplicadas al nuevo deployment de Production. No necesitas cambiar la URL de la invitación.

## 5. Uso del panel de anfitriones
Abre `https://TU-PROYECTO.vercel.app/?admin=1` o toca Acceso de anfitriones al final de la invitación.
1. Ingresa con ADMIN_USERNAME y ADMIN_PASSWORD.
2. Agrega apellido único, líder, lugares adultos, lugares niños y contraseña familiar de al menos 8 caracteres. Si existen dos familias Pérez, usa un alias único como Pérez López y Pérez García. Los acentos y mayúsculas no afectan el acceso.
3. Comparte en privado el apellido **exacto/alias** y la contraseña que asignaste. No se puede recuperar la contraseña almacenada: puedes establecer otra.
4. La tarjeta de cada familia muestra estado, lugares confirmados por tipo, contador de fotos y nombres de asistentes. Puedes editar el líder, cupos y contraseña. No puedes bajar cupos por debajo de confirmaciones existentes ni cambiar el apellido de acceso. Reiniciar confirmación de una familia vuelve a Pendiente y borra únicamente sus confirmaciones, no sus fotos.
5. Botón Descargar PDF de confirmados: genera el PDF localmente con los nombres, familias, tipo de invitado y totales actualizados. No consume otro servicio.
6. Revelar todas las fotos cambia el estado global; Volver a ocultar permite probarlo.

## 6. Flujo de invitados
- Ingresan con apellido y contraseña, sin cuenta Google ni correo.
- Ven sus cupos adultos/niños. Eligen cantidades, capturan los nombres de asistentes y guardan; también pueden indicar que no asistirán. Pueden modificar la respuesta.
- Pueden subir hasta **20 fotos por familia**, incluso si son varios dispositivos con las mismas credenciales. El backend reserva el cupo en una transacción de Firestore, no solo en el navegador.
- Se comprimen a JPEG, máximo 1600 px y 3 MB por archivo; JPG/PNG/WebP de entrada. HEIC necesita convertirse antes.
- La galería es paginada de 10 o 20 fotos. El indicador de Firestore avisa de cambios en tiempo real mientras la galería está a la vista; para ahorrar lecturas, el listado de la primera página actualiza como máximo cada 15 segundos. Si navegas otra página, no se mueve automáticamente. La revelación se refleja mediante el indicador; las fotos se amplían solo al revelarlas.
- La privacidad sigue siendo **visual**, según lo elegido anteriormente: un invitado autenticado podría acceder a la foto original desde las herramientas del navegador incluso antes de revelar. No son URLs públicas de Drive. No compartas la contraseña con terceros.

## 7. Reiniciar el álbum después de pruebas
Desde el panel escribe REINICIAR y pulsa Reiniciar álbum. Esto:
- Oculta el álbum y bloquea temporalmente las nuevas cargas.
- Envía a la papelera **solo los archivos de Drive referenciados por los documentos del álbum** y dentro de GOOGLE_DRIVE_FOLDER_ID; no elimina la carpeta ni otros archivos.
- Elimina esos documentos de Firestore por lotes de hasta 8; avanza hasta terminar. Si falla o cierras la página, pulsa Reanudar reinicio. No elimina el registro hasta que Drive confirma que la foto está en papelera o ya no existe.
- Al terminar, cambia la generación del álbum: los cupos de 20 se reinician lógicamente para todas las familias, sin borrar familias ni confirmaciones.
- No borra los archivos huérfanos que no tienen documento Firestore, ni registros históricos de `guests`. La papelera ocupa espacio hasta que la vacíes; hazlo solo después de revisar qué hay dentro. Si una carga se interrumpió justo entre subir el archivo y guardar su ID, puede quedar un archivo huérfano; revísalo en Drive. Si hay una carga activa, espera hasta cinco minutos antes de reiniciar. Si un archivo fue movido fuera de la carpeta del evento, el reinicio se detiene para no tocar otros archivos.
- Si hiciste confirmaciones de prueba, usa Reiniciar confirmación en cada familia de prueba. Las familias no se borran mediante el reinicio, para no perder tu lista definitiva.

## 8. Antes de enviar por WhatsApp
- En escritorio, crea la familia Prueba con dos adultos y un niño.
- Prueba desde celular en ventana privada: clave incorrecta, acceso correcto, cupo máximo, confirmación parcial, salida y siguiente inicio.
- Confirma que en Firestore se crean eventos/nico-2-2027/families y que el PDF contiene los nombres correctos.
- Sube una foto real, revisa el archivo en tu carpeta privada de Drive y una foto en la galería. Prueba paginación, revelación y ampliación. La sesión de otra familia no puede modificar los cupos de la primera.
- Reinicia el álbum y verifica que la foto de prueba se fue a papelera y que vuelve a estar disponible el cupo de 20; conserva una familia real con confirmación para verificar que no se pierde.
- Limpia las confirmaciones de prueba, elimina manualmente la familia de prueba en Firestore si ya no la quieres mantener, y confirma que el álbum esté vacío y oculto.
- Revisa el consumo en Firebase, Vercel y Google Drive. La carga por Vercel tiene tope de 3 MB de aplicación, por debajo de 4.5 MB de solicitud. 50 familias por 20 fotos de 1 MB serían cerca de 1 GB de archivos; lectura y transferencia dependen del uso. 15 GB de Drive se comparten con Gmail y Google Photos. Evita prometer costo cero si el consumo excede cuotas gratuitas.

## 9. Solución de problemas
- 401: revisa apellido, contraseña, variables del servidor y que hiciste Redeploy.
- 429: protección de intentos de login (15 minutos, por IP y cuenta); espera y verifica datos.
- 503: falta SESSION_SECRET o variables de anfitrión.
- 500: revisa Functions Logs de Vercel sin publicar claves; credenciales Firebase Admin, permisos de Drive, refresh token y folder ID.
- Si el OAuth de Google permanece en modo Testing y el refresh token caduca, vuelve a autorizar con la misma cuenta y actualiza GOOGLE_REFRESH_TOKEN. No regeneres carpeta.
- Si solo ejecutas npm run dev, los endpoints no existen. Usa npx vercel dev o la URL desplegada.
- Si el panel no carga luego de actualizar, borra caché/recarga; comprueba que api/reveal.js anterior fue eliminado y que el frontend nuevo se desplegó.
- El enlace directo al álbum requiere la sesión familiar o de anfitrión. No publiques archivos de Google Drive como "cualquiera con enlace".

## Estructura de datos (Firestore)
```
events/nico-2-2027
  photosRevealed, albumRevision, albumEpoch, resetting
  families/{hash-del-apellido}
    surname, leader, adultSeats, childSeats
    passwordHash, version
    rsvp: {status, adults: [...nombres], children: [...nombres]}
    photoCount, albumEpoch
  photos/{photoId}
    familyId, guestName, driveFileId, mimeType, createdAt
  internal/albumLock
  loginLimits/{hash}
```
El hash de apellido permite un identificador estable; no es autenticación. Las contraseñas tienen sal y scrypt. Las cookies HttpOnly firmadas son separadas para familia y anfitrión, con expiración; no se guardan contraseñas en localStorage. Datos del evento públicos solo para señal de cambios, no datos personales.

## Validación de esta entrega
- Compilación de producción en Node 24 y Vite: correcta. El SDK de Firestore se carga de manera diferida al entrar en la galería; Vite avisa del tamaño de ese fragmento.
- Seis pruebas Node automatizadas: contraseña con sal, normalización de apellidos, tokens firmados, reinicio de cupos, límites de RSVP y solicitudes de otros orígenes.
- Prueba de interfaz Chromium móvil a 390 × 844 con API simulada: inicio de sesión familiar, confirmación y nombres, paginación 10/20, desenfoque, alta de familia, PDF descargado y comprobado, revelación, ampliación y reinicio.
- No se ejecutaron cargas ni borrados en tu Firebase/Drive real; realiza el checklist del paso 8 con tus propias credenciales y recursos antes del evento.
