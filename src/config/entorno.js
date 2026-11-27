// =====================================================================
// Revisión del archivo .env al arrancar (hallazgo A8 de la auditoría).
// Si falta un dato o el secreto del token es débil, la API NO arranca:
// es mejor detenerse con un mensaje claro que funcionar con una clave
// vacía o fácil de adivinar.
// =====================================================================

const OBLIGATORIAS = ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD', 'JWT_SECRET'];
const LARGO_MINIMO_SECRETO = 32;
const COMANDO_SECRETO = 'node -e "console.log(require(\'crypto\').randomBytes(48).toString(\'hex\'))"';

/** Lanza un Error con la lista de problemas si el .env no está completo. */
function validarEntorno() {
  const problemas = [];

  for (const nombre of OBLIGATORIAS) {
    if (!process.env[nombre] || !process.env[nombre].trim()) {
      problemas.push(`Falta ${nombre} en el archivo .env.`);
    }
  }

  const secreto = process.env.JWT_SECRET || '';
  if (secreto && secreto.length < LARGO_MINIMO_SECRETO) {
    problemas.push(`JWT_SECRET debe tener al menos ${LARGO_MINIMO_SECRETO} caracteres (tiene ${secreto.length}). Genere uno con: ${COMANDO_SECRETO}`);
  }
  if (secreto.startsWith('cambia_esto')) {
    problemas.push('JWT_SECRET todavía tiene el valor de ejemplo del .env.example: cámbielo.');
  }

  if (problemas.length > 0) {
    throw new Error(`El archivo .env no está completo:\n  - ${problemas.join('\n  - ')}`);
  }
}

module.exports = { validarEntorno };
