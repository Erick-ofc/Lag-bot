# LAG BOT

Bot de WhatsApp para Node.js y ES Modules. Utiliza **Ultra Baileys** como motor de conexión.

## Requisitos
- Node.js 20 o superior.
- npm.
- Una terminal interactiva para el primer inicio local, o variables de entorno para un servidor sin terminal.

## Instalación
```bash
npm install
npm start
```

## Vinculación en un servidor
En Render u otro servidor sin terminal interactiva, configura una variable de entorno:
- `LAG_PAIRING_MODE=qr` para mostrar el QR en los logs.
- O `LAG_PAIRING_MODE=code` y `LAG_PHONE_NUMBER=549XXXXXXXXXX` para solicitar el código de vinculación (incluye el código de país, solo números).

No guardes el número ni las credenciales en GitHub. Después de vincular, la sesión queda en `storage/sesiones/principal/auth`. En reinicios posteriores, el bot reutiliza la sesión y no vuelve a pedir el método de vinculación.

En local, si no configuras esas variables, el programa permite elegir QR o código desde la terminal.

## Configuración por bot
Cada sesión tiene sus archivos independientes dentro de `storage/sesiones/`:
- `principal/config/bot.json`, `funciones.json`, `welcome.json`: bot raíz.
- `main/<id>/config/`: sesiones Main independientes.
- `subbots/<id>/config/`: subbots.
- `premium/<id>/config/`: bots premium.

Cada carpeta de bot guarda su configuración de identidad, funciones y bienvenida. Los archivos de autenticación se mantienen en la subcarpeta `auth/`. No compartas ni subas `storage/sesiones/` al repositorio: contiene credenciales privadas.

Los gestores de sesión están en `lib/main.js`, `lib/sub.js` y `lib/prem.js`; la conexión compartida está en `lib/conexion.js`. El límite `maxsubbots` se conserva únicamente en `storage/sesiones/principal/config/vinculacion.json`, separado de las funciones activables de cada bot.

## Otros datos
- Plugins: `plugins/`, cargados recursivamente.
- Sistema de comandos: `system/handler.js`.
- Eventos: `system/eventos.js`.
- Logros: `plugins/logros.json` y progreso local en `storage/logros/`.
- Estadísticas: `storage/command-stats.json`.

## Aviso
LAG BOT utiliza una librería comunitaria no oficial para conectarse a WhatsApp Web. No está afiliada ni respaldada por WhatsApp. La compatibilidad puede cambiar cuando WhatsApp actualice sus sistemas.
