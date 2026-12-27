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

function log(message) {
    console.log(`《✿》[LAG BOT] ${message}`);
}

async function readJson(file, fallback = {}) {
    try { return JSON.parse(await readFile(file, 'utf8')); }
    catch { return fallback; }
}

async function updateFromGitHub() {
    try {
        await mkdir(STATE_DIR, { recursive: true });
        log('Buscando actualizaciones en GitHub...');

        const response = await fetch(`https://api.github.com/repos/${OWNER}/${REPO}/commits/${BRANCH}`, {
            headers: { 'Accept': 'application/vnd.github+json', 'User-Agent': 'LAG-BOT-Updater' },
            signal: AbortSignal.timeout(20000),
        });
        if (!response.ok) throw new Error(`GitHub respondió HTTP ${response.status}`);

        const latest = await response.json();
        const latestSha = latest.sha;
        const saved = await readJson(STATE_FILE);

        if (saved.commit === latestSha) {
            log('Ya tienes la última versión.');
            return;
        }

        log('Hay una actualización. Descargando archivos...');
        const zipResponse = await fetch(`https://codeload.github.com/${OWNER}/${REPO}/zip/refs/heads/${BRANCH}`, {
            headers: { 'User-Agent': 'LAG-BOT-Updater' },
            signal: AbortSignal.timeout(60000),
        });
        if (!zipResponse.ok) throw new Error(`No se pudo descargar el repositorio (HTTP ${zipResponse.status})`);

        const archive = new AdmZip(Buffer.from(await zipResponse.arrayBuffer()));
        const entries = archive.getEntries();
        let written = 0;

        for (const entry of entries) {
            if (entry.isDirectory) continue;
            const normalized = entry.entryName.replace(/\\/g, '/');
            const parts = normalized.split('/');
            if (parts.length < 2) continue;
            parts.shift(); // Quita la carpeta superior creada por GitHub.
            if (!parts.length) continue;

            // Nunca reemplazar sesiones, dependencias instaladas, secretos ni Git.
            if (parts.some(part => ['.git', 'node_modules', 'storage'].includes(part))) continue;
            if (parts[0] === '.env' || parts[0].startsWith('.env.')) continue;

            const relative = parts.join('/');
            const destination = path.resolve(ROOT, relative);
            if (destination !== ROOT && !destination.startsWith(ROOT + path.sep)) continue;

            await mkdir(path.dirname(destination), { recursive: true });
            await writeFile(destination, entry.getData());
            written++;
        }

        const currentPackage = await readJson(path.join(ROOT, 'package.json'));
        const previousPackage = await readJson(path.join(ROOT, '.lagbot-package-before-update.json'));
        const dependenciesChanged = JSON.stringify({
            dependencies: currentPackage.dependencies || {},
            devDependencies: currentPackage.devDependencies || {},
        }) !== JSON.stringify({
            dependencies: previousPackage.dependencies || {},
            devDependencies: previousPackage.devDependencies || {},
        });

        if (dependenciesChanged) {
            log('Cambió package.json. Instalando dependencias...');
            const install = spawnSync('npm', ['install', '--no-audit', '--no-fund'], {
                cwd: ROOT, stdio: 'inherit', shell: process.platform === 'win32',
            });
            if (install.status !== 0) throw new Error('npm install no terminó correctamente.');
        }

        await writeFile(path.join(ROOT, '.lagbot-package-before-update.json'),
            JSON.stringify({ dependencies: currentPackage.dependencies || {}, devDependencies: currentPackage.devDependencies || {} }, null, 2));
        await writeFile(STATE_FILE, JSON.stringify({ commit: latestSha, updatedAt: new Date().toISOString() }, null, 2));
        log(`Actualización aplicada (${written} archivos). Iniciando...`);
    } catch (error) {
        console.error('[LAG BOT] No se pudo actualizar automáticamente:', error.message);
        log('Se intentará iniciar con los archivos que ya están instalados.');
    }
}

await updateFromGitHub();
await import('./system/index.js');
