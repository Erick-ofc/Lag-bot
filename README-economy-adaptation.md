# LAG BOT — adaptación de economía

## Contenido
- `plugins/economy/`: plugins adaptados al cargador real de LAG BOT (exportación default de una función con `command`).
- `runtime.js`: puente de compatibilidad para el código del ZIP externo y persistencia JSON por sesión y grupo.
- `economy.js`: comando `.economy on/off`, solo administradores del grupo (con resolución LID).

## Instalación
1. Copiar `plugins/economy/` dentro de la carpeta `plugins/` de LAG BOT.
2. Confirmar que `system/groupConfig.js` incluya `economy: true` en `defaults`. El cambio ya se aplicó al repositorio en el commit `895f455500b090854006b2de8c5cf8ba5b9eaedd`.
3. Reiniciar el bot o ejecutar la recarga de plugins disponible en LAG BOT.

## Datos
Cada sesión guarda sus datos en `storage/sesiones/<tipo>/<id>/economy/` (la sesión principal usa `storage/sesiones/principal/economy/`). Los grupos y las monedas de cada sesión quedan separados.

## Menú grupoinfo
La integración visual del menú requiere modificar el plugin `gpinfo` existente para que lea `loadGroupConfig(...)` y muestre el selector `ON/OFF` de economía junto con los demás ajustes. No se incluyó una versión inventada del archivo: su ruta y contenido exactos no estaban expuestos por el repositorio consultado. El usuario debe compartir únicamente ese archivo para integrarlo con el diseño real.

## Exclusiones
No se migraron los comandos de apuestas/azar ni el comando con contenido adulto del ZIP. Tampoco se conserva la tienda, la compra ni el inventario.

## Ruleta
El comando `.rt red` o `.rt black` permite elegir entre dos colores con probabilidad 50/50. Es un minijuego sin apuestas ni movimientos de monedas. Alias: `.roulette`.
