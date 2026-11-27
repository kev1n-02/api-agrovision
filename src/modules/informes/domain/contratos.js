// =====================================================================
// CAPA DOMAIN · Contratos del módulo de informes
// =====================================================================
class InformeRepository {
  /** Guarda un informe en borrador. Devuelve su id. */
  async crear(datos) { throw new Error('Método no implementado'); }
  /** Con el contenido completo (JSON ya convertido en objeto). */
  async buscarPorId(id) { throw new Error('Método no implementado'); }
  /** filtros: { parcelaId, duenoId, estado } — sin el contenido, para que la lista sea liviana */
  async listar(filtros) { throw new Error('Método no implementado'); }
  async actualizarContenido(id, contenido, propuestaTexto) { throw new Error('Método no implementado'); }
  async guardarDictamen(id, dictamen, contenido) { throw new Error('Método no implementado'); }
  async emitir(id, usuarioId) { throw new Error('Método no implementado'); }
}

class GeneradorPdf {
  /**
   * @param {object} contenido  Lo guardado al generar el informe
   * @param {object} cabecera   Número, estado, fechas y quién lo generó o emitió
   * @param {Array} fotos       Fotos de las hojas: { imagen, enfermedad, confianza, fecha }
   * @returns {Promise<Buffer>} el PDF del informe
   */
  async generar(contenido, cabecera, fotos) { throw new Error('Método no implementado'); }
}

module.exports = { InformeRepository, GeneradorPdf };
