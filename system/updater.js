import AdmZip from 'adm-zip';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const OWNER = 'Erick-ofc';
const REPO = 'Lag-bot';
const BRANCH = 'main';
const STATE_DIR = path.join(ROOT, 'storage');
const STATE_FILE = path.join(STATE_DIR, '.lagbot-update.json');
const PACKAGE_SNAPSHOT = path.join(ROOT, '.lagbot-package-before-update.json');

function log(message) {
    console.log(`《✿》[LAG BOT] ${message}`);
}

async function readJson(file, fallback = {}) {
    try {
        return JSON.parse(await readFile(file, 'utf8'));
    } catch {
        return fallback;
    }
}

function dependencySnapshot(pkg) {
    return JSON.stringify({
        dependencies: pkg.dependencies || {},
        devDependencies: pkg.devDependencies || {},
    });
}

async function sameFile(file, data) {
    try {
        const current = await readFile(file);
        return current.equals(data);
    } catch (error) {
        if (error.code === 'ENOENT') return false;
        throw error;
    }
}

export async function updateFromGitHub() {
    await mkdir(STATE_DIR, { recursive: true });
    log('Consultando GitHub y verificando los archivos instalados...');

    const headers = {
        Accept: 'application/vnd.github+json',
        'User-Agent': 'LAG-BOT-Updater',
    };
    const response = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/commits/${BRANCH}`, {
        headers,
        signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`GitHub respondió HTTP ${response.status}`);

    const latest = await response.json();
    const latestSha = latest.sha;
    const saved = await readJson(STATE_FILE);

    // No confiamos únicamente en el SHA guardado: el servidor puede tener
    // archivos faltantes, modificados o una actualización aplicada a medias.
    log('Descargando el paquete para comparar el contenido real...');
    const zipResponse = await fetch(`https://codeload.github.com/${OWNER}/${REPO}/zip/refs/heads/${BRANCH}`, {
        headers: { 'User-Agent': 'LAG-BOT-Updater' },
        signal: AbortSignal.timeout(60000),
    });
    if (!zipResponse.ok) throw new Error(`No se pudo descargar el repositorio (HTTP ${zipResponse.status})`);

    const archive = new AdmZip(Buffer.from(await zipResponse.arrayBuffer()));
    const changedFiles = [];
    let written = 0;

    for (const entry of archive.getEntries()) {
        if (entry.isDirectory) continue;

        const normalized = entry.entryName.replace(/\\\\/g, '/');
        const parts = normalized.split('/');
        if (parts.length < 2) continue;
        parts.shift();

        if (!parts.length) continue;
        if (parts.some(part => ['.git', 'node_modules', 'storage'].includes(part))) continue;
        if (parts[0] === '.env' || parts[0].startsWith('.env.')) continue;

        const relativePath = parts.join('/');
        const destination = path.resolve(ROOT, relativePath);
        if (destination !== ROOT && !destination.startsWith(ROOT + path.sep)) continue;

        const data = entry.getData();
        if (await sameFile(destination, data)) continue;

        await mkdir(path.dirname(destination), { recursive: true });
        await writeFile(destination, data);
        changedFiles.push(relativePath);
        written++;
    }

    const currentPackage = await readJson(path.join(ROOT, 'package.json'));
    const previousPackage = await readJson(PACKAGE_SNAPSHOT, null);
    const dependenciesChanged = !previousPackage ||
        dependencySnapshot(currentPackage) !== dependencySnapshot(previousPackage);

    if (dependenciesChanged) {
        log('Se detectaron cambios de dependencias. Ejecutando npm install...');
        const install = spawnSync('npm', ['install', '--no-audit', '--no-fund'], {
            cwd: ROOT,
            stdio: 'inherit',
            shell: process.platform === 'win32',
        });
        if (install.error) throw install.error;
        if (install.status !== 0) {
            throw new Error(`npm install terminó con código ${install.status ?? 'desconocido'}`);
        }
    }

    await writeFile(PACKAGE_SNAPSHOT, JSON.stringify({
        dependencies: currentPackage.dependencies || {},
        devDependencies: currentPackage.devDependencies || {},
    }, null, 2));

    await writeFile(STATE_FILE, JSON.stringify({
        commit: latestSha,
        updatedAt: new Date().toISOString(),
    }, null, 2));

    const updated = written > 0 || dependenciesChanged;
    if (!updated) log('Los archivos instalados coinciden con GitHub.');
    else log(`Actualización aplicada: ${written} archivos corregidos o descargados.`);

    return {
        updated,
        files: written,
        changedFiles,
        commit: latestSha,
        dependenciesChanged,
        previousCommit: saved.commit || null,
    };
}
