// =====================================================================
// Límite de intentos fallidos (hallazgo A3 de la auditoría).
// Evita que alguien pruebe miles de contraseñas seguidas: después de
// varios fallos en poco tiempo, se bloquea por unos minutos.
//
// Los intentos se guardan en memoria (un Map). Si la API se reinicia,
// los contadores vuelven a cero; para un proyecto de este tamaño basta.
// =====================================================================
const AppError = require('../errors/AppError');

class LimiteIntentos {
  /**
   * @param {{ maximo: number, minutos: number }} opciones
   *   maximo  = fallos permitidos dentro de la ventana
   *   minutos = duración de la ventana (y del bloqueo)
   */
  constructor({ maximo, minutos }) {
    this.maximo = maximo;
    this.ventanaMs = minutos * 60 * 1000;
    this.registros = new Map(); // clave → { fallos, desde }
  }

  /** Lanza un error 429 si esa clave ya superó el máximo de fallos. */
  verificar(clave) {
    const registro = this.vigente(clave);
    if (registro && registro.fallos >= this.maximo) {
      const minutos = Math.ceil((registro.desde + this.ventanaMs - Date.now()) / 60000);
      throw new AppError(`Demasiados intentos fallidos. Espere ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} e intente nuevamente.`, 429);
    }
  }

  /** Suma un fallo y devuelve cuántos lleva en la ventana actual. */
  registrarFallo(clave) {
    const registro = this.vigente(clave) || { fallos: 0, desde: Date.now() };
    registro.fallos += 1;
    this.registros.set(clave, registro);
    return registro.fallos;
  }

  /** Borra los fallos (por ejemplo, después de un ingreso correcto). */
  limpiar(clave) {
    this.registros.delete(clave);
  }

  /** Devuelve el registro si todavía está dentro de la ventana; si venció, lo borra. */
  vigente(clave) {
    const registro = this.registros.get(clave);
    if (registro && Date.now() - registro.desde > this.ventanaMs) {
      this.registros.delete(clave);
      return null;
    }
    return registro || null;
  }
}

module.exports = LimiteIntentos;
