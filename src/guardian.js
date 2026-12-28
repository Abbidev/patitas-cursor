// Proceso aparte: si la app muere de cualquier forma, se corta stdin y restaura el cursor.
const { restaurar } = require('./cursor-sistema');
const fin = () => { restaurar(); process.exit(0); };
process.stdin.on('end', fin).on('close', fin).on('error', fin);
process.stdin.resume();
