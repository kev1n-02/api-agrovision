// =====================================================================
// CAPA DOMAIN · Entidad Referencia (fuente bibliográfica)
// Respalda la información de enfermedades, recomendaciones y umbrales.
//
// Tipos:
//   articulo        → artículo científico (revisado por pares si se marca)
//   libro           → libro o compendio de una sociedad científica
//   guia_extension  → guía de extensión de una universidad o gobierno
//   norma           → ley, decisión o código oficial
//
// Toda referencia debe poder comprobarse: con DOI o con enlace.
// La cita completa se arma en formato APA 7 con citaApa().
// =====================================================================
const AppError = require('../../../shared/errors/AppError');

const TIPOS = ['articulo', 'libro', 'guia_extension', 'norma'];

const NOMBRE_TIPO = {
  articulo: 'Artículo científico',
  libro: 'Libro',
  guia_extension: 'Guía de extensión',
  norma: 'Norma oficial',
};

const texto = (valor) => (valor === undefined || valor === null ? '' : String(valor).trim());

/** Quita el punto final para no repetirlo al unir partes de la cita. */
const sinPunto = (valor) => texto(valor).replace(/\.+$/, '');

class Referencia {
  constructor(datos) {
    this.id = datos.id;
    this.codigo = datos.codigo;
    this.tipo = datos.tipo;
    this.autores = datos.autores;
    this.anio = datos.anio;               // null = sin fecha
    this.titulo = datos.titulo;
    this.publicacion = datos.publicacion; // revista (vol., núm., págs.), editorial o institución
    this.doi = datos.doi;
    this.url = datos.url;
    this.citaCorta = datos.citaCorta;     // como se cita en el texto: Thapa et al. (2020)
    this.revisadaPares = datos.revisadaPares;
    this.fechaConsulta = datos.fechaConsulta;
    this.activo = datos.activo;
    this.citaApa = Referencia.citaApa(datos);
    this.enlace = datos.doi ? `https://doi.org/${datos.doi}` : datos.url;
  }

  /**
   * Cita en formato APA 7 (texto plano):
   *   Autores. (Año). Título. Publicación. https://doi.org/... o enlace
   */
  static citaApa({ autores, anio, titulo, publicacion, doi, url }) {
    const fecha = anio ? String(anio) : 's. f.';
    const enlace = doi ? `https://doi.org/${doi}` : url;
    return `${sinPunto(autores)}. (${fecha}). ${sinPunto(titulo)}. ${sinPunto(publicacion)}. ${enlace}`;
  }

  /** Valida los datos al crear o editar y los devuelve limpios. */
  static validar(datos = {}) {
    const errores = [];
    const tipo = texto(datos.tipo);
    const anio = texto(datos.anio) === '' ? null : Number(datos.anio);
    const doi = texto(datos.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//i, '') || null;
    const url = texto(datos.url) || null;

    if (!/^[a-z0-9_]{3,40}$/.test(texto(datos.codigo))) {
      errores.push({ campo: 'codigo', mensaje: 'Use de 3 a 40 letras minúsculas, números o guion bajo (ej.: thapa2020).' });
    }
    if (!TIPOS.includes(tipo)) {
      errores.push({ campo: 'tipo', mensaje: `El tipo debe ser: ${TIPOS.join(', ')}.` });
    }
    if (texto(datos.autores).length < 2) {
      errores.push({ campo: 'autores', mensaje: 'Indique los autores o la institución autora.' });
    }
    if (anio !== null && (!Number.isInteger(anio) || anio < 1900 || anio > 2100)) {
      errores.push({ campo: 'anio', mensaje: 'El año debe estar entre 1900 y 2100 (o déjelo vacío si no tiene fecha).' });
    }
    if (texto(datos.titulo).length < 3) {
      errores.push({ campo: 'titulo', mensaje: 'Indique el título.' });
    }
    if (texto(datos.publicacion).length < 3) {
      errores.push({ campo: 'publicacion', mensaje: 'Indique la revista, editorial o institución.' });
    }
    if (doi && !/^10\.\d{4,9}\/\S+$/.test(doi)) {
      errores.push({ campo: 'doi', mensaje: 'El DOI debe empezar con 10. (ej.: 10.1002/aps3.11390).' });
    }
    if (url && !/^https?:\/\/\S+$/i.test(url)) {
      errores.push({ campo: 'url', mensaje: 'El enlace debe empezar con http:// o https://.' });
    }
    if (!doi && !url) {
      errores.push({ campo: 'url', mensaje: 'Toda referencia debe poder comprobarse: indique el DOI o el enlace.' });
    }
    if (texto(datos.citaCorta).length < 3 || texto(datos.citaCorta).length > 80) {
      errores.push({ campo: 'citaCorta', mensaje: 'Indique cómo se cita en el texto (ej.: Thapa et al. (2020)).' });
    }
    if (datos.revisadaPares !== undefined && typeof datos.revisadaPares !== 'boolean') {
      errores.push({ campo: 'revisadaPares', mensaje: 'Debe ser verdadero o falso.' });
    }

    if (errores.length > 0) {
      throw new AppError('Los datos de la referencia no son válidos.', 422, errores);
    }
    return {
      codigo: texto(datos.codigo),
      tipo,
      autores: texto(datos.autores),
      anio,
      titulo: texto(datos.titulo),
      publicacion: texto(datos.publicacion),
      doi,
      url,
      citaCorta: texto(datos.citaCorta),
      // Solo un artículo puede marcarse como revisado por pares.
      revisadaPares: tipo === 'articulo' && datos.revisadaPares === true,
    };
  }
}

Referencia.TIPOS = TIPOS;
Referencia.NOMBRE_TIPO = NOMBRE_TIPO;

module.exports = Referencia;
