// =====================================================================
// CAPA DOMAIN · Contrato del repositorio de la biblioteca agronómica
// Enfermedades, referencias, recomendaciones y modelos de IA.
// =====================================================================
class CatalogoRepository {
  async listarEnfermedades() { throw new Error('Método no implementado'); }
  async buscarEnfermedad(id) { throw new Error('Método no implementado'); }
  async actualizarEnfermedad(id, { nombre, agenteCausal, descripcion, condicionesFavorables }) { throw new Error('Método no implementado'); }

  /** Referencias. soloActivas = true para quien solo consulta. */
  async listarReferencias(soloActivas) { throw new Error('Método no implementado'); }
  async buscarReferencia(id) { throw new Error('Método no implementado'); }
  async existeCodigoReferencia(codigo, excluirId) { throw new Error('Método no implementado'); }
  async crearReferencia(datos, usuarioCreaId) { throw new Error('Método no implementado'); }
  async actualizarReferencia(id, datos, usuarioActId) { throw new Error('Método no implementado'); }
  async cambiarEstadoReferencia(id, activo, usuarioActId) { throw new Error('Método no implementado'); }

  /** Fuentes que respaldan la información de una enfermedad. */
  async referenciasDeEnfermedad(enfermedadId) { throw new Error('Método no implementado'); }
  async vincularReferencia(enfermedadId, referenciaId) { throw new Error('Método no implementado'); }
  async desvincularReferencia(enfermedadId, referenciaId) { throw new Error('Método no implementado'); }

  /** soloActivas = true para los usuarios que no administran la biblioteca. */
  async listarRecomendaciones(enfermedadId, soloActivas) { throw new Error('Método no implementado'); }
  async buscarRecomendacion(id) { throw new Error('Método no implementado'); }
  async crearRecomendacion(enfermedadId, { tipo, descripcion, referenciaId, fuente }, usuarioCreaId) { throw new Error('Método no implementado'); }
  /** Al editar, la recomendación vuelve a "referencial". */
  async actualizarRecomendacion(id, { tipo, descripcion, referenciaId, fuente }, usuarioActId) { throw new Error('Método no implementado'); }
  async cambiarEstadoRecomendacion(id, activo, usuarioActId) { throw new Error('Método no implementado'); }
  async validarRecomendacion(id, nota, tecnicoId) { throw new Error('Método no implementado'); }

  async listarModelos() { throw new Error('Método no implementado'); }
}

module.exports = CatalogoRepository;
