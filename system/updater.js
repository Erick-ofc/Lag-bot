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

export async function updateFromGitHub() {
    await mkdir(STATE_DIR, { recursive: true });
    log('Consultando la versión más reciente en GitHub...');

    const response = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/commits/${BRANCH}`, {
        headers: {
            Accept: 'application/vnd.github+json',
            'User-Agent': 'LAG-BOT-Updater',
        },
        signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`GitHub respondió HTTP ${response.status}`);

    const latest = await response.json();
    const latestSha = latest.sha;
    const saved = await readJson(STATE_FILE);

    if (saved.commit === latestSha) {
        log('Ya tienes la última versión.');
        return { updated: false, files: 0, changedFiles: [], commit: latestSha };
    }

    let changedFiles = [];
    try {
        const compareUrl = saved.commit
            ? `https://api.github.com/repos/${OWNER}/${REPO}/compare/${saved.commit}...${latestSha}`
            : `https://api.github.com/repos/${OWNER}/${REPO}/commits/${latestSha}`;
        const changesResponse = await fetch(compareUrl, {
            headers: {
                Accept: 'application/vnd.github+json',
                'User-Agent': 'LAG-BOT-Updater',
            },
            signal: AbortSignal.timeout(20000),
        });
        if (changesResponse.ok) {
            const changesData = await changesResponse.json();
            changedFiles = (changesData.files || [])
                .map(file => file.filename)
                .filter(Boolean);
        }
    } catch (error) {
        log('No se pudo obtener la lista detallada de archivos modificados.');
    }

    log('Hay una actualización. Descargando archivos del repositorio...');
    const zipResponse = await fetch(`https://codeload.github.com/${OWNER}/${REPO}/zip/refs/heads/${BRANCH}`, {
        headers: { 'User-Agent': 'LAG-BOT-Updater' },
        signal: AbortSignal.timeout(60000),
    });
    if (!zipResponse.ok) throw new Error(`No se pudo descargar el repositorio (HTTP ${zipResponse.status})`);

    const archive = new AdmZip(Buffer.from(await zipResponse.arrayBuffer()));
    let written = 0;

    for (const entry of archive.getEntries()) {
        if (entry.isDirectory) continue;

        const normalized = entry.entryName.replace(/\\/g, '/');
        const parts = normalized.split('/');
        if (parts.length < 2) continue;
        parts.shift();

        if (!parts.length) continue;
        if (parts.some(part => ['.git', 'node_modules', 'storage'].includes(part))) continue;
        if (parts[0] === '.env' || parts[0].startsWith('.env.')) continue;

        const relativePath = parts.join('/');
        const destination = path.resolve(ROOT, relativePath);
        if (destination !== ROOT && !destination.startsWith(ROOT + path.sep)) continue;

        await mkdir(path.dirname(destination), { recursive: true });
        await writeFile(destination, entry.getData());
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

    log(`Actualización descargada correctamente: ${written} archivos.`);
    return {
        updated: true,
        files: written,
        changedFiles,
        commit: latestSha,
        dependenciesChanged,
    };
}
