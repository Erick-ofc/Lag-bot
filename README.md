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
