// =====================================================================
// Punto de entrada de la API.
// 1. Carga las variables del archivo .env y revisa que estén completas
// 2. Comprueba que PostgreSQL responde (si está arrancando, espera y reintenta)
// 3. Levanta el servidor en el puerto configurado
// =====================================================================

// Debe ir primero: el resto de archivos leen process.env al cargarse.
require('dotenv').config();

const { validarEntorno } = require('./config/entorno');
const app = require('./app');
const { conectarConReintentos } = require('./config/database');

const PUERTO = process.env.PORT || 3000;

async function iniciar() {
  // Sin JWT_SECRET o sin datos de la base, la API no debe arrancar.
  validarEntorno();

  // Si la base de datos no responde, no tiene sentido levantar la API.
  await conectarConReintentos();

  app.listen(PUERTO, () => {
    console.log(`API Leafix corriendo en http://localhost:${PUERTO}/api/v1`);
  });
}

iniciar().catch((error) => {
  console.error('No se pudo iniciar la API:', error.message);
  process.exit(1);
});
