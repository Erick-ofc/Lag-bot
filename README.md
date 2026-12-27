<div align="center">

# 🐾 LAG BOT

### Un bot de WhatsApp modular, configurable y basado en Node.js

<img src="https://readme-typing-svg.demolab.com?font=Fira+Code&size=18&pause=1000&color=8B5CF6&center=true&vCenter=true&width=600&lines=Bienvenido+a+LAG+BOT;Modular+%7C+Personalizable+%7C+Multisesi%C3%B3n;Powered+by+Lag+System" alt="LAG BOT animado" />

![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)
![Baileys](https://img.shields.io/badge/Baileys-7.3.1-25D366)
![License](https://img.shields.io/badge/Estado-En%20desarrollo-blue)

</div>

---

## ✨ Acerca del proyecto

LAG BOT es un bot de WhatsApp desarrollado con Node.js y ES Modules. Su estructura utiliza plugins independientes para organizar comandos y permite mantener distintas sesiones con sus propias configuraciones.

## 🚀 Funciones del sistema

- 📂 Carga de plugins desde sus carpetas.
- 📋 Menú interactivo con categorías y comandos disponibles según permisos.
- 👑 Comandos administrativos y de propietario.
- 🔌 Gestión de sesiones Principal, Main, Subbots y Premium.
- ⚙️ Configuración independiente por sesión.
- 🏆 Sistema de logros y progreso de actividad.
- 📊 Contadores persistentes de comandos ejecutados correctamente y con errores.
- 🔄 Comprobación de actualizaciones y reinicio supervisado.
- 📡 Comando de ping para medir el tiempo de respuesta de la sesión de WhatsApp.
- 🧩 Arquitectura con módulos ES y Baileys 7.3.1.

## 📋 Requisitos

- Node.js 20 o superior.
- npm.
- Git.
- Una conexión estable a Internet.
- Una cuenta de WhatsApp para vincular el bot.

## 📲 Instalación en Termux (Android)

Abre Termux y ejecuta los comandos en orden:

**1. Actualizar los paquetes**
```bash
pkg update && pkg upgrade -y
```

**2. Instalar Node.js y Git**
```bash
pkg install nodejs-lts git -y
```

Si tu repositorio de Termux no ofrece `nodejs-lts`, prueba:
```bash
pkg install nodejs git -y
```

**3. Descargar LAG BOT**
```bash
git clone https://github.com/Erick-ofc/Lag-bot.git
cd Lag-bot
```

**4. Instalar dependencias**
```bash
npm install
```

**5. Iniciar**
```bash
npm start
```

**6. Vincular WhatsApp**

Cuando aparezca el menú de vinculación:

1. Escribe `1` para utilizar el código QR, o `2` para solicitar el código de ocho dígitos.
2. En WhatsApp abre **Dispositivos vinculados**.
3. Selecciona **Vincular un dispositivo** o **Vincular con número de teléfono**.
4. Completa la vinculación y espera a que el bot se conecte.

Mantén Termux abierto mientras quieras que el bot permanezca ejecutándose. Android puede detener procesos en segundo plano; desactivar la optimización de batería para Termux puede ayudar, pero no garantiza disponibilidad permanente.

## 🖥️ Instalación en Pterodactyl

1. Crea un servidor con Node.js 20 o superior.
2. Sube el contenido del repositorio o conecta el repositorio Git.
3. Ejecuta `npm install`.
4. Configura el comando de inicio como:

```bash
node index.js
```

5. Inicia el servidor y completa la vinculación desde la consola si el entorno permite entrada interactiva.

> Importante: inicia el archivo raíz `index.js`. Este ejecuta el supervisor encargado de iniciar y recuperar el proceso principal cuando corresponde.

## ⚙️ Configuración

Edita `config.js` para personalizar los datos generales:

- `nombre`: nombre visible del bot.
- `nombre2`: nombre secundario.
- `prefix`: prefijos de comandos.
- `banner`: imagen del menú.
- `botowner` y `owner`: propietarios autorizados.
- `version`: versión del proyecto.
- `tipo`: tipo de sesión.
- `currency`: nombre de la moneda interna.

Cada sesión conserva su configuración y autenticación dentro de `storage/sesiones/`:

```text
storage/
└── sesiones/
    ├── principal/
    ├── main/
    ├── subbots/
    └── premium/
```

No muevas las credenciales a otras carpetas ni compartas los archivos de autenticación.

## 🧩 Estructura del proyecto

```text
LAG-BOT/
├── index.js
├── config.js
├── package.json
├── lib/
│   ├── conexion.js
│   └── pluginLoader.js
├── system/
│   ├── handler.js
│   ├── index.js
│   ├── updater.js
│   └── eventos.js
├── plugins/
│   ├── main/
│   ├── owner/
│   ├── sockets/
│   ├── logros/
│   └── menu.js
└── storage/
    └── sesiones/
```

Los datos dentro de `storage/` se generan durante la ejecución y no deben publicarse con credenciales reales.

## 🛠️ Comandos iniciales

| Comando | Función |
| --- | --- |
| `.menu` | Abre el menú de categorías |
| `.ping` | Mide la latencia de la sesión |
| `.update` | Comprueba actualizaciones |
| `.restart` | Reinicia el proceso supervisado |
| `.mislogros` | Consulta los logros |

Los comandos disponibles pueden variar según los plugins instalados y los permisos de cada usuario.

## 🔐 Seguridad

- No publiques `storage/sesiones/`.
- No compartas códigos QR, códigos de vinculación ni credenciales.
- Mantén los comandos de propietario protegidos.
- Haz copias de seguridad privadas antes de actualizar o modificar archivos.

## ⚠️ Aviso

LAG BOT es un proyecto independiente y no está afiliado, asociado ni respaldado por WhatsApp o Meta. Utiliza una librería comunitaria para la conexión con WhatsApp Web; los cambios de la plataforma pueden afectar su funcionamiento.

---

<div align="center">

**🐾 LAG BOT — Powered by Lag System**

</div>
