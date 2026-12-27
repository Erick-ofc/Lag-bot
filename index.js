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

await import('./system/index.js');
