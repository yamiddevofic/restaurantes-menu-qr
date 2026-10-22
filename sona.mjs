#!/usr/bin/env node
// Licencia de Sona (suscripción mensual), solo para el desarrollador.
//   npm run sona                       → ver el estado
//   npm run sona -- activar            → activar o renovar 30 días (renovar suma al periodo vigente)
//   npm run sona -- activar 90         → activar o renovar N días
//   npm run sona -- activar 2026-12-31 → activar hasta una fecha
//   npm run sona -- desactivar         → apagar ya
//   npm run sona -- clave              → generar la clave de desarrollador para Ajustes → Suscripción de Sona
// No requiere reiniciar el servidor: se lee en cada consulta.
import { newDevKey, setSona, sonaLicense } from './ia.mjs';

const [cmd = 'estado', arg] = process.argv.slice(2);
if (cmd === 'activar' || cmd === 'desactivar') setSona(cmd, arg);
else if (cmd === 'clave') {
  console.log(`Clave de desarrollador: ${newDevKey()}`);
  console.log('Guárdela: no se vuelve a mostrar. Generar otra invalida la anterior.');
} else if (cmd !== 'estado') {
  console.error('Uso: npm run sona -- [estado | activar [días | AAAA-MM-DD] | desactivar | clave]');
  process.exit(1);
}
const s = sonaLicense();
console.log(s.vigente ? `Sona ACTIVA hasta ${s.vence || 'sin vencimiento'}` : s.activa ? `Sona VENCIDA el ${s.vence}` : 'Sona DESACTIVADA');
