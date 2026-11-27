// =====================================================================
// Conexión a PostgreSQL.
// Se usa un "pool": un grupo de conexiones abiertas que se reutilizan,
// en vez de abrir y cerrar una conexión en cada petición.
// =====================================================================
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

/** Ejecuta una consulta simple para confirmar que la base de datos responde. */
async function probarConexion() {
  await pool.query('select 1');
  console.log(`Conectado a PostgreSQL: ${process.env.DB_NAME}`);
}

// Al encender la computadora, el servicio de PostgreSQL puede tardar unos
// segundos en arrancar. Por eso, si todavía no responde, se espera y se
// vuelve a intentar en lugar de detener la API al primer fallo.
const INTENTOS = 10;
const ESPERA_MS = 3000;

// Errores que significan "PostgreSQL todavía no está listo" (vale la pena esperar).
const ERRORES_TEMPORALES = ['ECONNREFUSED', 'ETIMEDOUT', 'ECONNRESET', '57P03']; // 57P03 = la base está arrancando

const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

/** Mensaje claro para los errores que NO se arreglan esperando. */
function explicar(error) {
  if (error.code === '28P01') return 'La contraseña de PostgreSQL es incorrecta: revise DB_PASSWORD en el archivo .env.';
  if (error.code === '3D000') return `La base de datos "${process.env.DB_NAME}" no existe: revise DB_NAME en el archivo .env.`;
  return error.message;
}

/** Intenta conectarse hasta INTENTOS veces, esperando ESPERA_MS entre cada intento. */
async function conectarConReintentos(probar = probarConexion) {
  for (let intento = 1; intento <= INTENTOS; intento += 1) {
    try {
      await probar();
      return;
    } catch (error) {
      const esTemporal = ERRORES_TEMPORALES.includes(error.code);
      if (!esTemporal || intento === INTENTOS) {
        throw new Error(explicar(error));
      }
      console.warn(`PostgreSQL todavía no responde (intento ${intento} de ${INTENTOS}). Se vuelve a intentar en ${ESPERA_MS / 1000} s...`);
      await esperar(ESPERA_MS);
    }
  }
}

module.exports = { pool, probarConexion, conectarConReintentos };
