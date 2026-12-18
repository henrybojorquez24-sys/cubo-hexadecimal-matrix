# Cubo Hexadecimal Matrix

Aplicación web interactiva en **Next.js + React + TypeScript** que visualiza una matriz cúbica `4×4×4` (binaria/hexadecimal) sobre un fondo 3D estilo Matrix en blanco y verde neón, con motor conceptual **Solaris 1.618 (bus simbólico de 77 bits)**, motor de aprendizaje/memoria local e importación/exportación en formato JSON `CUBO.MATRIX`.

## Modo demo y etiquetas honestas

La app carga y funciona de extremo a extremo **sin claves API ni Firebase**. Cuando no hay servicios externos configurados, la interfaz lo indica explícitamente:

- **Fondo 3D y cubos de telemetría**: animación visual simulada en Canvas 2D con proyección de perspectiva 3D.
- **Consola Matrix y DTrace Solaris**: salida de demostración visual simulada.
- **Análisis IA (`/api/brain`)**:
  - Con `GEMINI_API_KEY` en servidor: usa Gemini (`gemini-helium`) y TTS (`gemini-3.8-flash-lite-tts`).
  - Sin clave o si falla la API: responde con un **análisis heurístico local simulado** basado en la densidad real de bits, firma HEX y entropía de Shannon del cubo `4×4×4`, etiquetado como `Demo simulado`.
- **Bóveda QRL**: usa Firebase Firestore solo si las variables `NEXT_PUBLIC_FIREBASE_*` están definidas; de lo contrario muestra `DEMO SIN NUBE`.

## Persistencia de aprendizaje y memoria (`/api/memory`)

La app incluye una API del lado del servidor (`GET`, `POST`, `DELETE /api/memory`) para guardar y recuperar:

- **Pensamientos (`thoughts`)** generados o escritos manualmente.
- **Historial de exportaciones (`exportHistory`)**.

El servidor persiste los datos en `.cubo-memory/store.json` (con respaldo en memoria RAM si el sistema de archivos es de solo lectura) y el navegador mantiene una copia sincronizada en `localStorage`.

> **Nota honesta de durabilidad:** los pensamientos persisten al recargar la página mientras el servidor esté activo y en `localStorage` de tu navegador, pero el almacenamiento en disco del contenedor no está garantizado tras reinicios o redespliegues en la nube. Para respaldo portable, usa **Exportar JSON (`CUBO.MATRIX`)**.

## Formato JSON `CUBO.MATRIX`

El archivo exportado (`.cubo.matrix.json`) incluye:

- `format`: `"CUBO.MATRIX"`
- `version`: `"1.0.0"`
- `createdAt`: fecha ISO-8601
- `core`: `"Solaris 1.618"`
- `bitBus`: `77`
- `simulatedTelemetry`: `true`
- `matrix`: matriz exacta `4×4×4` de `0` y `1`
- `thought`, `thoughts`, `exportHistory`, `logs`, `params` y `metrics`

Al importar un archivo, se valida el marcador de formato, la versión (`1.x.x`), la estructura exacta `4×4×4` de bits y el tamaño máximo (2 MB), mostrando errores claros en español si algo no coincide.

## Voz / TTS

- Si `/api/brain` devuelve audio de Gemini, se reproduce mediante `<audio>` y se **conserva el respaldo PCM crudo de 16 bits a 24 kHz con `AudioContext`**.
- Si no hay `GEMINI_API_KEY`, si Gemini TTS falla o no devuelve audio, la app recurre automáticamente a `window.speechSynthesis` del navegador en español (`es-ES`).
- Si el navegador no soporta `speechSynthesis`, el estado de voz se muestra como **No disponible**.

## Variables de entorno opcionales

Consulta `.env.example`. **No escribas secretos reales en el código ni en archivos del repositorio.**

| Variable | Uso | Obligatoria |
| --- | --- | --- |
| `GEMINI_API_KEY` | Activa Gemini texto y TTS en el servidor (`/api/brain`). | Opcional |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Habilita Bóveda QRL en Firebase. | Opcional |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Dominio de autenticación de Firebase. | Opcional |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | ID del proyecto Firebase. | Opcional |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET` | Bucket de almacenamiento Firebase. | Opcional |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | ID del remitente Firebase. | Opcional |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | ID de app Firebase. | Opcional |

## Cómo probar las funciones principales

1. **Rotación del cubo 3D**: arrastra con mouse o dedo sobre el cubo para rotarlo en 3D; usa la rueda del mouse para hacer zoom; haz click sobre un bit para alternarlo (`0`/`1`) sin confundirlo con el arrastre.
2. **Guardar pensamiento y recargar**: escribe un pensamiento en el panel **Memoria & CUBO.MATRIX** (o pulsa **RAZONAR Y APRENDER** y luego **GUARDAR PENSAMIENTO**), recarga la página y verifica que sigue apareciendo en el historial.
3. **Exportar e importar `CUBO.MATRIX` JSON**: pulsa **Exportar JSON** para descargar `.cubo.matrix.json`; modifica bits o limpia la matriz y pulsa **Importar JSON** para restaurar cubo, pensamientos e historial.
4. **Voz / TTS**: tras generar o restaurar un pensamiento, revisa el indicador `Voz:` en **Conciencia Digital** y usa **Escuchar** o **Detener**.
