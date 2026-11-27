// =====================================================================
// Servicio de tokens JWT (hallazgo A5 de la auditoría).
//
// Formato del encabezado (personalizado, como en el sistema de ventas):
//   Authorization: ky- <token>
//
// Dentro del token solo van el id (sub) y el rol: nada de correo, cédula
// ni nombres, porque cualquiera puede leer el contenido de un JWT (está
// en Base64, no cifrado). Lo que NO se puede es modificarlo: la firma con
// JWT_SECRET deja de coincidir y el token se rechaza.
//
// Además se firman y se verifican:
//   iss (emisor)   = quién creó el token: esta API
//   aud (destino)  = para quién es: la web y la app de AgroVision
//   jti            = identificador único de cada token
// Así no se acepta un token creado por otro sistema, aunque use la misma clave.
// =====================================================================
const crypto = require('crypto');
const jwt = require('jsonwebtoken');

const ESQUEMA = 'ky-';
const EMISOR = 'agrovision-api';
const DESTINO = 'agrovision-app';
const ALGORITMO = 'HS256';

/**
 * Crea un token para el usuario que inició sesión.
 * @param {{ id: number, rol: string }} datos
 */
function generarToken({ id, rol }) {
  return jwt.sign({ rol }, process.env.JWT_SECRET, {
    subject: String(id),
    issuer: EMISOR,
    audience: DESTINO,
    jwtid: crypto.randomUUID(),
    algorithm: ALGORITMO,
    expiresIn: process.env.JWT_EXPIRA || '8h',
  });
}

/**
 * Verifica firma, expiración, emisor y destino. Lanza un error si algo no cuadra.
 * @returns {{ id: number, rol: string }}
 */
function verificarToken(token) {
  const datos = jwt.verify(token, process.env.JWT_SECRET, {
    issuer: EMISOR,
    audience: DESTINO,
    algorithms: [ALGORITMO], // no se acepta otro algoritmo, ni "none"
  });
  return { id: Number(datos.sub), rol: datos.rol };
}

/**
 * Saca el token del encabezado Authorization.
 * Devuelve null si no tiene el formato "ky- <token>".
 */
function leerEncabezado(encabezado) {
  const [esquema, token, sobrante] = String(encabezado || '').trim().split(/\s+/);
  return esquema === ESQUEMA && token && !sobrante ? token : null;
}

module.exports = { generarToken, verificarToken, leerEncabezado, ESQUEMA };
