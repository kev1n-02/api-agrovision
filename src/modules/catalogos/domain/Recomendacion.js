// =====================================================================
// CAPA DOMAIN · Entidad Recomendacion
// Medida de manejo para una enfermedad. Siempre lleva una referencia
// bibliográfica, para que se sepa de dónde sale.
//
// Estados:
//   referencial → medida genérica tomada de la literatura
//   validada    → un técnico la revisó para la zona y dejó su aporte
// Si alguien edita una recomendación validada, vuelve a "referencial":
// el texto cambió y el técnico debe revisarlo otra vez.
// =====================================================================
const AppError = require('../../../shared/errors/AppError');

const TIPOS = ['preventiva', 'cultural', 'control', 'monitoreo'];
const texto = (valor) => (valor === undefined || valor === null ? '' : String(valor).trim());

class Recomendacion {
  constructor(datos) {
    this.id = datos.id;
    this.enfermedadId = datos.enfermedadId;
    this.enfermedad = datos.enfermedad;
    this.tipo = datos.tipo;
    this.descripcion = datos.descripcion;
    this.fuente = datos.fuente;             // cita corta de la referencia: Ellis (2016)
    this.referencia = datos.referencia;     // { id, citaCorta, citaApa, enlace, tipo } o null (recomendaciones antiguas)
    this.estado = datos.estado;             // referencial o validada
    this.notaTecnico = datos.notaTecnico;   // aporte oficial del técnico
    this.validadaPor = datos.validadaPor;   // nombre del técnico
    this.fechaValidacion = datos.fechaValidacion;
    this.activo = datos.activo;
  }

  /** Valida el texto de la recomendación. La referencia se comprueba en el caso de uso. */
  static validar({ tipo, descripcion, referenciaId } = {}) {
    const errores = [];
    if (!TIPOS.includes(texto(tipo))) {
      errores.push({ campo: 'tipo', mensaje: `El tipo debe ser: ${TIPOS.join(', ')}.` });
    }
    if (texto(descripcion).length < 10) {
      errores.push({ campo: 'descripcion', mensaje: 'Describa la recomendación (mínimo 10 caracteres).' });
    }
    if (!Number.isInteger(Number(referenciaId)) || Number(referenciaId) <= 0) {
      errores.push({ campo: 'referenciaId', mensaje: 'Seleccione la referencia que respalda la recomendación.' });
    }
    if (errores.length > 0) {
      throw new AppError('Los datos de la recomendación no son válidos.', 422, errores);
    }
    return { tipo: texto(tipo), descripcion: texto(descripcion), referenciaId: Number(referenciaId) };
  }

  /** Valida la nota del técnico al validar la recomendación. */
  static validarNota(nota) {
    if (texto(nota).length < 10) {
      throw new AppError('Escriba su aporte técnico.', 422, [
        { campo: 'nota', mensaje: 'Explique en al menos 10 caracteres cómo se aplica en la zona (época, frecuencia, cuidados).' },
      ]);
    }
    return texto(nota);
  }
}

Recomendacion.TIPOS = TIPOS;

module.exports = Recomendacion;
