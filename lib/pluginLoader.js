import { readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../plugins/', import.meta.url));
let generation = 0;

async function findPluginFiles(directory) {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = [];

    for (const entry of entries) {
        const fullPath = join(directory, entry.name);
        if (entry.isDirectory()) {
            files.push(...await findPluginFiles(fullPath));
        } else if (entry.isFile() && entry.name.endsWith('.js')) {
            files.push(fullPath);
        }
    }

    return files.sort();
}

function collectEvents(value, output, source) {
    if (!value || typeof value !== 'object') return;
    for (const [eventName, callbackOrCallbacks] of Object.entries(value)) {
        const callbacks = Array.isArray(callbackOrCallbacks) ? callbackOrCallbacks : [callbackOrCallbacks];
        for (const callback of callbacks) {
            if (typeof callback === 'function') output.push({ eventName, callback, source });
        }
    }
}

export default async function loadPlugins() {
    const plugins = new Map();
    const eventHandlers = [];
    const files = await findPluginFiles(root);
    const version = ++generation;

    for (const file of files) {
        try {
            const url = pathToFileURL(file);
            url.searchParams.set('reload', String(version));
            const module = await import(url.href);
            const plugin = module.default;

            collectEvents(module.events || plugin?.events, eventHandlers, relative(root, file));

            if (typeof plugin !== 'function' || !Array.isArray(plugin.command)) {
                if (!module.events && !plugin?.events) {
                    console.warn(\`[LAG BOT] Plugin ignorado: \${relative(root, file)}\`);
                }
                continue;
            }

            for (const name of plugin.command) {
                plugins.set(String(name).toLowerCase(), plugin);
            }
        } catch (error) {
            console.error(\`[LAG BOT] Error cargando plugin \${relative(root, file)}:\`, error);
        }
    }

    plugins.events = eventHandlers;
    console.log(\`[LAG BOT] \${plugins.size} comandos y \${eventHandlers.length} eventos cargados (versión \${version}).\`);
    return plugins;
}
