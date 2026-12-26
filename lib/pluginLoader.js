import { readdir } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = fileURLToPath(new URL('../plugins/', import.meta.url));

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

    return files;
}

export default async function loadPlugins() {
    const plugins = new Map();
    const files = await findPluginFiles(root);

    for (const file of files) {
        const module = await import(pathToFileURL(file).href);
        const plugin = module.default;

        if (!plugin?.name || typeof plugin.execute !== 'function') {
            console.warn(`[LAG BOT] Plugin ignorado: ${relative(root, file)}`);
            continue;
        }

        for (const name of [plugin.name, ...(plugin.aliases || [])]) {
            plugins.set(name.toLowerCase(), plugin);
        }
    }

    console.log(`[LAG BOT] ${plugins.size} comandos/alias cargados.`);
    return plugins;
}
