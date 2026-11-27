// =====================================================================
// Pone una contraseña nueva a un ADMINISTRADOR que la olvidó.
// Desde la web no se puede (solo un administrador restablece contraseñas),
// por eso se hace desde la terminal, en la computadora donde está la API.
// La contraseña pasa por Bcrypt igual que en la app: en la base solo
// queda el hash, nunca la contraseña.
//
// Uso (en la terminal, dentro de la carpeta api-agrovision):
//   node scripts/restablecerAdmin.js
//       → muestra los correos de los administradores
//   node scripts/restablecerAdmin.js admin@agrovision.com NuevaClave2026
//       → le pone esa contraseña al administrador de ese correo
// (también: npm run restablecer-admin -- <correo> <contraseña>)
// =====================================================================
require('dotenv').config();

const { pool } = require('../src/config/database');
const contrasena = require('../src/shared/security/contrasena');
const BitacoraRepository = require('../src/shared/bitacora/BitacoraRepository');
const PgUsuarioRepository = require('../src/modules/auth/infrastructure/PgUsuarioRepository');
const Usuario = require('../src/modules/auth/domain/Usuario');

async function main() {
  const [correo, clave] = process.argv.slice(2);
  const usuarios = new PgUsuarioRepository(pool);

  // Sin datos: solo se listan los administradores (para recordar el correo)
  if (!correo) {
    const admins = await usuarios.listar({ rol: 'ADMINISTRADOR' });
    console.log('Administradores registrados:');
    for (const a of admins) console.log(`  ${a.correo}  (${a.nombres})${a.activo ? '' : '  [inactivo]'}`);
    console.log('\nPara poner una contraseña nueva:');
    console.log('  node scripts/restablecerAdmin.js <correo> <contraseña nueva>');
    return;
  }

  const error = Usuario.errorContrasena(clave);
  if (error) {
    console.error(`✗ ${error}`);
    process.exitCode = 1;
    return;
  }

  const usuario = await usuarios.buscarPorCorreo(correo.trim().toLowerCase());
  if (!usuario || usuario.rol !== 'ADMINISTRADOR') {
    console.error('✗ No hay un administrador con ese correo. Ejecute "node scripts/restablecerAdmin.js" para ver los correos.');
    process.exitCode = 1;
    return;
  }

  await usuarios.cambiarContrasena(usuario.id, await contrasena.hashear(clave));
  await new BitacoraRepository(pool).registrar({
    usuarioId: usuario.id, accion: 'RESTABLECER_ADMIN_CONSOLA', tabla: 'usuario',
    registroId: usuario.id, resultado: 'exito', detalle: 'Contraseña restablecida desde la terminal',
  });
  console.log(`✓ Contraseña cambiada para ${usuario.nombres} (${usuario.correo}). Ya puede iniciar sesión.`);
}

main()
  .catch((error) => {
    console.error('No se pudo restablecer la contraseña:', error.message);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
