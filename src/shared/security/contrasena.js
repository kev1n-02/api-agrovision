// =====================================================================
// Servicio de contraseñas con Bcrypt.
// AQUÍ se hace el hash, dentro de la API. La base de datos solo guarda
// el resultado en usu_contrasena (y desde el script 10 rechaza
// cualquier valor que no tenga el formato de un hash bcrypt).
// Se usa bcryptjs (misma función que bcrypt, pero sin compilar nada en
// Windows).
//
// Nota: un hash NO es cifrado. El cifrado se puede revertir con una
// clave; el hash no se puede revertir: para iniciar sesión se calcula el
// hash de lo que escribe el usuario y se compara con el guardado.
// =====================================================================
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

// Costo 12 = 2^12 rondas. Más alto es más seguro pero más lento.
const COSTO = 12;

/** Convierte la contraseña en un hash irreversible. */
async function hashear(contrasena) {
  return bcrypt.hash(contrasena, COSTO);
}

/** Compara la contraseña escrita con el hash guardado. Devuelve true o false. */
async function comparar(contrasena, hashGuardado) {
  return bcrypt.compare(contrasena, hashGuardado);
}

// Hash de un texto al azar, para comparar cuando el correo no existe
// (hallazgo A4): así el login tarda lo mismo exista o no el correo, y no
// se puede averiguar qué correos están registrados midiendo el tiempo.
let hashFicticio = null;
async function obtenerHashFicticio() {
  if (!hashFicticio) hashFicticio = await hashear(crypto.randomBytes(32).toString('hex'));
  return hashFicticio;
}

// Sin letras ni números que se confunden al dictarlos (0/O, 1/l/I).
const LETRAS = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
const NUMEROS = '23456789';

/**
 * Contraseña temporal de 12 caracteres, con letras y números (cumple la
 * regla de contraseñas). La genera crypto, que es aleatorio de verdad
 * (Math.random no sirve para seguridad).
 */
function generarTemporal(largo = 12) {
  const todos = LETRAS + NUMEROS;
  const caracteres = [
    LETRAS[crypto.randomInt(LETRAS.length)],
    NUMEROS[crypto.randomInt(NUMEROS.length)],
  ];
  while (caracteres.length < largo) caracteres.push(todos[crypto.randomInt(todos.length)]);
  // Se mezclan para que la letra y el número obligatorios no queden siempre al inicio.
  for (let i = caracteres.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(i + 1);
    [caracteres[i], caracteres[j]] = [caracteres[j], caracteres[i]];
  }
  return caracteres.join('');
}

module.exports = { hashear, comparar, obtenerHashFicticio, generarTemporal };
