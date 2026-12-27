import { spawn } from 'node:child_process';
import { updateFromGitHub } from './system/updater.js';

console.log('');
console.log('╔══════════════════════════════════════════╗');
console.log('║                 LAG BOT                  ║');
console.log('║             LOCOS Y ASOCIADOS             ║');
console.log('╚══════════════════════════════════════════╝');

try {
    const result = await updateFromGitHub();
    if (result.updated) {
        console.log(`《✿》 Actualización aplicada: ${result.files} archivos.`);
    } else {
        console.log('《✿》 LAG BOT ya está actualizado.');
    }
} catch (error) {
    console.error('《✿》 No se pudo completar la actualización automática:', error.message);
    console.log('《✿》 Se continuará con los archivos instalados.');
}

let child = null;
let stopping = false;

function launchBot() {
    if (stopping) return;

    console.log('《✿》 Iniciando el proceso de LAG BOT...');
    child = spawn(process.execPath, ['./system/index.js'], {
        cwd: process.cwd(),
        stdio: 'inherit',
        env: process.env,
    });

    child.once('error', error => {
        console.error('[LAG BOT] No se pudo iniciar el proceso:', error);
        process.exitCode = 1;
    });

    child.once('exit', (code, signal) => {
        child = null;
        if (stopping) return;

        if (code === 75) {
            console.log('《✿》 Reinicio solicitado. Volviendo a iniciar LAG BOT...');
            setTimeout(launchBot, 1000);
            return;
        }

        if (signal) {
            console.error(`《✧》 El proceso terminó por la señal ${signal}.`);
        } else if (code !== 0) {
            console.error(`《✧》 El proceso terminó con código ${code}.`);
        }

        process.exit(code ?? 1);
    });
}

function stopSupervisor(signal) {
    if (stopping) return;
    stopping = true;
    console.log(`《✿》 Recibida señal ${signal}. Cerrando LAG BOT...`);
    if (child && !child.killed) {
        child.once('exit', () => process.exit(0));
        child.kill(signal);
    } else {
        process.exit(0);
    }
}

process.on('SIGTERM', () => stopSupervisor('SIGTERM'));
process.on('SIGINT', () => stopSupervisor('SIGINT'));

launchBot();
