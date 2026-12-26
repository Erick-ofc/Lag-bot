# LAG BOT

Bot de WhatsApp construido con Node.js, ES Modules y Baileys.

## Requisitos
- Node.js 20 o superior
- npm

## Instalación
```bash
npm install
npm start
```

Al iniciar, Baileys mostrará el QR para vincular la cuenta. La autenticación se guarda localmente en `storage/sesiones/`. No compartas esa carpeta ni subas sus archivos a GitHub.

## Comando disponible
- `.ping` — estima en milisegundos el tiempo transcurrido desde la marca de tiempo del mensaje hasta que el bot lo procesa. Es una aproximación de latencia de recepción, no una medición exacta del recorrido completo de red.

Se aceptan los prefijos configurados en `config.js`: ., #, ! y /.

## Estructura
- `system/index.js`: conexión y arranque.
- `system/handler.js`: recepción y despacho de mensajes.
- `plugins/`: comandos organizados por subcarpetas.
- `lib/`: utilidades y carga de plugins.
- `storage/sesiones/`: credenciales de la sesión local.

## Sistema de logros y niveles

- El catálogo contiene 300 logros en `plugins/logros.json`.
- El progreso individual se guarda en `storage/logros/` (un archivo por usuario).
- Los niveles y XP se actualizan silenciosamente al recibir actividad; no se envían avisos automáticos al grupo.
- Comandos: `.logros`, `.mislogros` y `.toplogros`.
- El catálogo incluye metas de mensajes, comandos, niveles, actividad, grupos, variedad de comandos, antigüedad, rachas y fechas especiales.
- Los datos de progreso están excluidos de Git para no publicar datos de usuarios.
