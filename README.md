# Invitación de Nico — Toy Story (React + Firestore + Google Drive + Vercel)

## Qué incluye
- Invitación responsive con scroll reveal y cielo azul animado.
- Música en burbuja flotante.
- Registro sencillo por nombre, sin login.
- Hasta 20 fotos por invitado; el backend controla el límite.
- Las imágenes se optimizan en el navegador a JPG, máximo 1600 px y 3 MB.
- Las fotografías se guardan en una carpeta privada de Google Drive personal.
- Firestore conserva invitados, contador y metadatos de las fotos en tiempo real.
- `/api/photo` sirve las imágenes desde Drive para la galería.
- `/api/reveal` revela el álbum con la clave de administrador.

## Recursos gráficos
Coloca los PNG/JPG de personajes, portada, fondo y `musica.mp3` en `public/assets/`. Consulta la lista anterior de recursos de Toy Story.

## 1. Instalar
```bash
npm install
cp .env.example .env.local
npm run dev
```
Completa las variables de `.env.local`. `npm run dev` sirve la interfaz Vite; para probar también las rutas `/api/*` en local, instala Vercel CLI y ejecuta `vercel dev`. No subas `.env.local` al repositorio.

## 2. Firebase
1. Crea un proyecto y registra una aplicación web.
2. Activa Cloud Firestore (no necesitas activar Firebase Storage).
3. Publica el contenido de `firestore.rules` en Firestore > Rules.
4. Crea una cuenta de servicio para el backend y configura `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL` y `FIREBASE_PRIVATE_KEY`.

## 3. Google Drive personal
1. Crea un proyecto en Google Cloud Console y habilita Google Drive API.
2. Configura la pantalla de consentimiento OAuth. Si está disponible para tu proyecto, el modo Personal es adecuado para autorizar únicamente tu propia cuenta.
3. Crea un OAuth Client ID de tipo Web application.
4. Obtén un refresh token con el alcance `https://www.googleapis.com/auth/drive.file` y acceso offline. No uses una cuenta de servicio para guardar en el espacio de Drive personal.
5. Configura `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` y una clave temporal `DRIVE_SETUP_KEY`.
6. Despliega a Vercel y ejecuta una sola vez `POST /api/setup-drive` enviando el encabezado `x-setup-key` con esa clave. El endpoint crea `NICO_CUMPLE_2` usando el mismo OAuth `drive.file` y devuelve `folderId`.
7. Copia ese ID a `GOOGLE_DRIVE_FOLDER_ID`, elimina `DRIVE_SETUP_KEY` y vuelve a desplegar.

El backend usa OAuth de tu cuenta para crear archivos dentro de la carpeta autorizada. No hace públicos los archivos de Drive. La galería los entrega mediante `/api/photo`. El alcance `drive.file` limita el acceso a los archivos creados por esta aplicación.

## 4. Variables de Vercel
Configura todas las variables de `.env.example` en Vercel. Las variables `GOOGLE_*`, `FIREBASE_*` privadas y `ADMIN_REVEAL_KEY` son server-side y jamás deben llevar prefijo `VITE_`.

Build: `npm run build`
Output: `dist`

## 5. Límites y notas
- La API de Vercel recibe una foto por solicitud. El cliente comprime a un máximo de 3 MB para respetar el límite habitual de request body de Vercel Functions.
- Solo se aceptan JPG, PNG y WebP; HEIC debe convertirse antes.
- El espacio gratuito de Google de hasta 15 GB se comparte entre Drive, Gmail y Google Photos. El espacio disponible real puede ser menor.
- 50 invitados x 20 fotos = hasta 1,000 imágenes. A 1 MB promedio serían aproximadamente 1 GB; a 3 MB cada una, hasta 3 GB.
- La privacidad es visual, no estricta: las imágenes se ven borrosas por CSS, pero las rutas `/api/photo?id=...` no requieren login. No compartas la URL si quieres limitar el acceso.
- El registro por nombre no verifica identidad. El ID aleatorio guardado en el navegador identifica el registro de manera práctica, pero no es autenticación fuerte.
- Firestore sigue siendo necesario para los registros y actualizaciones en tiempo real. Firebase Storage ya no se utiliza.
