# LAG BOT

Bot de WhatsApp para Node.js y ES Modules. Utiliza **Ultra Baileys** como motor principal.

## Requisitos
- Node.js 20 o superior
- npm
- Una terminal interactiva para elegir el método de vinculación inicial

## Instalación

```bash
npm install
npm start
```

En el primer inicio, el panel permite elegir:
- `1` — Código QR, renderizado en tamaño pequeño para terminales estrechas.
- `2` — Código de vinculación, solicitando el número en formato internacional y mostrando las instrucciones.

El código de vinculación de WhatsApp tiene ocho caracteres (puede incluir letras y números) y se presenta separado en dos grupos. Debe introducirse dentro del tiempo indicado por el panel.

La sesión se guarda en `storage/sesiones/`. No compartas esa carpeta ni subas sus archivos a GitHub: contiene credenciales privadas de WhatsApp.

## Panel y estadísticas

El inicio muestra el total de comandos ejecutados correctamente y los que terminaron con error. Los contadores se guardan en `storage/command-stats.json` y sobreviven a reinicios locales.

## Comandos
- `.ping` — estima el tiempo transcurrido desde la marca de tiempo del mensaje hasta que el bot lo procesa. No es una medición exacta de latencia de ida y vuelta.
- `.logros` — catálogo de logros.
- `.mislogros` — progreso personal.
- `.toplogros` — clasificación de logros.

Se aceptan los prefijos configurados en `config.js`: `.`, `#`, `!` y `/`.

## Estructura
- `system/index.js`: selección de vinculación, conexión y arranque.
- `system/handler.js`: recepción, despacho y estadísticas de comandos.
- `plugins/`: comandos organizados por subcarpetas.
- `lib/`: utilidades y carga de plugins.
- `storage/sesiones/`: credenciales privadas de sesión.
- `storage/logros/`: progreso privado de usuarios.
- `storage/command-stats.json`: estadísticas locales del bot.

## Sistema de logros y niveles

- El catálogo contiene 300 logros en `plugins/logros.json`.
- El progreso individual se guarda en `storage/logros/` (un archivo por usuario).
- Los niveles y XP se actualizan silenciosamente.
- El progreso y las sesiones locales no deben publicarse en el repositorio.

## Aviso

LAG BOT utiliza una librería comunitaria no oficial para conectarse a WhatsApp Web. No está afiliada ni respaldada por WhatsApp. Úsala de forma responsable y evita mensajes masivos no solicitados. La compatibilidad puede cambiar cuando WhatsApp actualice sus sistemas.
