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

export default async function loadPlugins() {
    const plugins = new Map();
    const files = await findPluginFiles(root);
    const version = ++generation;

    for (const file of files) {
        try {
            const url = pathToFileURL(file);
            url.searchParams.set('reload', String(version));
            const module = await import(url.href);
            const plugin = module.default;

            if (typeof plugin !== 'function' || !Array.isArray(plugin.command)) {
                console.warn(`[LAG BOT] Plugin ignorado: ${relative(root, file)}`);
                continue;
            }

            for (const name of plugin.command) {
                plugins.set(String(name).toLowerCase(), plugin);
            }
        } catch (error) {
            console.error(`[LAG BOT] Error cargando plugin ${relative(root, file)}:`, error);
        }
    }

    console.log(`[LAG BOT] ${plugins.size} comandos cargados (versión ${version}).`);
    return plugins;
}
