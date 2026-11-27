// =====================================================================
// CAPA INFRASTRUCTURE · Repositorio de la biblioteca agronómica (PostgreSQL)
// =====================================================================
const CatalogoRepository = require('../domain/CatalogoRepository');
const Enfermedad = require('../domain/Enfermedad');
const Recomendacion = require('../domain/Recomendacion');
const Referencia = require('../domain/Referencia');

const SELECT_ENFERMEDAD = `
  select enf_id, enf_codigo, enf_nombre, enf_agente_causal, enf_descripcion,
         enf_condiciones_favorables, enf_es_sana
  from enfermedad`;

const SELECT_REFERENCIA = `
  select ref_id, ref_codigo, ref_tipo, ref_autores, ref_anio, ref_titulo, ref_publicacion,
         ref_doi, ref_url, ref_cita_corta, ref_revisada_pares,
         to_char(ref_fecha_consulta, 'YYYY-MM-DD') as ref_fecha_consulta, ref_activo
  from referencia`;

// La recomendación trae los datos de su referencia y de quien la validó.
const SELECT_RECOMENDACION = `
  select r.rec_id, r.rec_enf_id, e.enf_nombre, r.rec_tipo, r.rec_descripcion, r.rec_fuente, r.rec_activo,
         r.rec_estado, r.rec_nota_tecnico, v.usu_nombres as validada_por,
         to_char(r.rec_fecha_validacion, 'YYYY-MM-DD HH24:MI') as rec_fecha_validacion,
         f.ref_id, f.ref_codigo, f.ref_tipo, f.ref_autores, f.ref_anio, f.ref_titulo, f.ref_publicacion,
         f.ref_doi, f.ref_url, f.ref_cita_corta, f.ref_revisada_pares,
         to_char(f.ref_fecha_consulta, 'YYYY-MM-DD') as ref_fecha_consulta, f.ref_activo
  from recomendacion r
  join enfermedad e on e.enf_id = r.rec_enf_id
  left join referencia f on f.ref_id = r.rec_ref_id
  left join usuario v on v.usu_id = r.rec_validada_por`;

class PgCatalogoRepository extends CatalogoRepository {
  /** @param {import('pg').Pool} pool */
  constructor(pool) {
    super();
    this.pool = pool;
  }

  // ---------- Enfermedades ----------

  async listarEnfermedades() {
    const { rows } = await this.pool.query(`${SELECT_ENFERMEDAD} order by enf_es_sana desc, enf_nombre`);
    return rows.map((fila) => this.aEnfermedad(fila));
  }

  async buscarEnfermedad(id) {
    const { rows } = await this.pool.query(`${SELECT_ENFERMEDAD} where enf_id = $1`, [id]);
    return rows[0] ? this.aEnfermedad(rows[0]) : null;
  }

  async actualizarEnfermedad(id, { nombre, agenteCausal, descripcion, condicionesFavorables }) {
    await this.pool.query(
      `update enfermedad
       set enf_nombre = $2, enf_agente_causal = $3, enf_descripcion = $4, enf_condiciones_favorables = $5
       where enf_id = $1`,
      [id, nombre, agenteCausal, descripcion, condicionesFavorables],
    );
    return this.buscarEnfermedad(id);
  }

  // ---------- Referencias ----------

  async listarReferencias(soloActivas) {
    const { rows } = await this.pool.query(
      `${SELECT_REFERENCIA}
       where ($1::boolean = false or ref_activo = true)
       order by ref_autores, ref_anio nulls last`,
      [soloActivas],
    );
    return rows.map((fila) => this.aReferencia(fila));
  }

  async buscarReferencia(id) {
    const { rows } = await this.pool.query(`${SELECT_REFERENCIA} where ref_id = $1`, [id]);
    return rows[0] ? this.aReferencia(rows[0]) : null;
  }

  async existeCodigoReferencia(codigo, excluirId = null) {
    const { rows } = await this.pool.query(
      'select 1 from referencia where ref_codigo = $1 and ($2::int is null or ref_id <> $2)',
      [codigo, excluirId],
    );
    return rows.length > 0;
  }

  async crearReferencia(d, usuarioCreaId) {
    const { rows } = await this.pool.query(
      `insert into referencia (ref_codigo, ref_tipo, ref_autores, ref_anio, ref_titulo, ref_publicacion,
                               ref_doi, ref_url, ref_cita_corta, ref_revisada_pares, ref_usuario_crea)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       returning ref_id`,
      [d.codigo, d.tipo, d.autores, d.anio, d.titulo, d.publicacion, d.doi, d.url, d.citaCorta, d.revisadaPares, usuarioCreaId],
    );
    return this.buscarReferencia(rows[0].ref_id);
  }

  async actualizarReferencia(id, d, usuarioActId) {
    // Al corregir una referencia se actualiza también la fecha de consulta.
    await this.pool.query(
      `update referencia
       set ref_codigo = $2, ref_tipo = $3, ref_autores = $4, ref_anio = $5, ref_titulo = $6, ref_publicacion = $7,
           ref_doi = $8, ref_url = $9, ref_cita_corta = $10, ref_revisada_pares = $11,
           ref_fecha_consulta = current_date, ref_usuario_act = $12, ref_fecha_act = current_timestamp
       where ref_id = $1`,
      [id, d.codigo, d.tipo, d.autores, d.anio, d.titulo, d.publicacion, d.doi, d.url, d.citaCorta, d.revisadaPares, usuarioActId],
    );
    // Las recomendaciones guardan la cita corta como texto: se mantiene al día.
    await this.pool.query('update recomendacion set rec_fuente = $2 where rec_ref_id = $1', [id, d.citaCorta]);
    return this.buscarReferencia(id);
  }

  async cambiarEstadoReferencia(id, activo, usuarioActId) {
    await this.pool.query(
      `update referencia set ref_activo = $2, ref_usuario_act = $3, ref_fecha_act = current_timestamp
       where ref_id = $1`,
      [id, activo, usuarioActId],
    );
    return this.buscarReferencia(id);
  }

  async referenciasDeEnfermedad(enfermedadId) {
    const { rows } = await this.pool.query(
      `${SELECT_REFERENCIA.replace('from referencia', 'from referencia join enfermedad_referencia on enr_ref_id = ref_id')}
       where enr_enf_id = $1
       order by ref_tipo, ref_autores`,
      [enfermedadId],
    );
    return rows.map((fila) => this.aReferencia(fila));
  }

  async vincularReferencia(enfermedadId, referenciaId) {
    await this.pool.query(
      `insert into enfermedad_referencia (enr_enf_id, enr_ref_id) values ($1, $2)
       on conflict do nothing`,
      [enfermedadId, referenciaId],
    );
  }

  async desvincularReferencia(enfermedadId, referenciaId) {
    await this.pool.query('delete from enfermedad_referencia where enr_enf_id = $1 and enr_ref_id = $2', [enfermedadId, referenciaId]);
  }

  // ---------- Recomendaciones ----------

  async listarRecomendaciones(enfermedadId, soloActivas) {
    const { rows } = await this.pool.query(
      `${SELECT_RECOMENDACION}
       where r.rec_enf_id = $1 and ($2::boolean = false or r.rec_activo = true)
       order by r.rec_tipo, r.rec_id`,
      [enfermedadId, soloActivas],
    );
    return rows.map((fila) => this.aRecomendacion(fila));
  }

  async buscarRecomendacion(id) {
    const { rows } = await this.pool.query(`${SELECT_RECOMENDACION} where r.rec_id = $1`, [id]);
    return rows[0] ? this.aRecomendacion(rows[0]) : null;
  }

  async crearRecomendacion(enfermedadId, { tipo, descripcion, referenciaId, fuente }, usuarioCreaId) {
    const { rows } = await this.pool.query(
      `insert into recomendacion (rec_enf_id, rec_tipo, rec_descripcion, rec_ref_id, rec_fuente, rec_usuario_crea)
       values ($1, $2, $3, $4, $5, $6)
       returning rec_id`,
      [enfermedadId, tipo, descripcion, referenciaId, fuente, usuarioCreaId],
    );
    return this.buscarRecomendacion(rows[0].rec_id);
  }

  async actualizarRecomendacion(id, { tipo, descripcion, referenciaId, fuente }, usuarioActId) {
    // El texto cambió: pierde la validación y el técnico debe revisarla otra vez.
    await this.pool.query(
      `update recomendacion
       set rec_tipo = $2, rec_descripcion = $3, rec_ref_id = $4, rec_fuente = $5,
           rec_estado = 'referencial', rec_nota_tecnico = null, rec_validada_por = null, rec_fecha_validacion = null,
           rec_usuario_act = $6, rec_fecha_act = current_timestamp
       where rec_id = $1`,
      [id, tipo, descripcion, referenciaId, fuente, usuarioActId],
    );
    return this.buscarRecomendacion(id);
  }

  async cambiarEstadoRecomendacion(id, activo, usuarioActId) {
    await this.pool.query(
      `update recomendacion set rec_activo = $2, rec_usuario_act = $3, rec_fecha_act = current_timestamp
       where rec_id = $1`,
      [id, activo, usuarioActId],
    );
    return this.buscarRecomendacion(id);
  }

  async validarRecomendacion(id, nota, tecnicoId) {
    await this.pool.query(
      `update recomendacion
       set rec_estado = 'validada', rec_nota_tecnico = $2, rec_validada_por = $3, rec_fecha_validacion = current_timestamp,
           rec_usuario_act = $3, rec_fecha_act = current_timestamp
       where rec_id = $1`,
      [id, nota, tecnicoId],
    );
    return this.buscarRecomendacion(id);
  }

  // ---------- Modelos ----------

  async listarModelos() {
    const { rows } = await this.pool.query(
      `select mod_id, mod_nombre, mod_version, mod_arquitectura, mod_archivo, mod_metrica, mod_umbral,
              to_char(mod_fecha_entrenamiento, 'YYYY-MM-DD') as mod_fecha_entrenamiento, mod_activo, mod_metricas
       from modelo_ia order by mod_activo desc, mod_id desc`,
    );
    const numero = (valor) => (valor === null ? null : Number(valor));
    return rows.map((fila) => ({
      id: fila.mod_id,
      nombre: fila.mod_nombre,
      version: fila.mod_version,
      arquitectura: fila.mod_arquitectura,
      archivo: fila.mod_archivo,
      metrica: numero(fila.mod_metrica),
      umbral: numero(fila.mod_umbral),
      fechaEntrenamiento: fila.mod_fecha_entrenamiento,
      activo: fila.mod_activo,
      // Métricas por enfermedad del conjunto de prueba (null si aún no se cargan).
      metricas: fila.mod_metricas || null,
    }));
  }

  // ---------- Conversión fila → entidad ----------

  aEnfermedad(fila) {
    return new Enfermedad({
      id: fila.enf_id,
      codigo: fila.enf_codigo,
      nombre: fila.enf_nombre,
      agenteCausal: fila.enf_agente_causal,
      descripcion: fila.enf_descripcion,
      condicionesFavorables: fila.enf_condiciones_favorables,
      esSana: fila.enf_es_sana,
    });
  }

  aReferencia(fila) {
    return new Referencia({
      id: fila.ref_id,
      codigo: fila.ref_codigo,
      tipo: fila.ref_tipo,
      autores: fila.ref_autores,
      anio: fila.ref_anio,
      titulo: fila.ref_titulo,
      publicacion: fila.ref_publicacion,
      doi: fila.ref_doi,
      url: fila.ref_url,
      citaCorta: fila.ref_cita_corta,
      revisadaPares: fila.ref_revisada_pares,
      fechaConsulta: fila.ref_fecha_consulta,
      activo: fila.ref_activo,
    });
  }

  aRecomendacion(fila) {
    return new Recomendacion({
      id: fila.rec_id,
      enfermedadId: fila.rec_enf_id,
      enfermedad: fila.enf_nombre,
      tipo: fila.rec_tipo,
      descripcion: fila.rec_descripcion,
      fuente: fila.rec_fuente,
      referencia: fila.ref_id ? this.aReferencia(fila) : null,
      estado: fila.rec_estado,
      notaTecnico: fila.rec_nota_tecnico,
      validadaPor: fila.validada_por,
      fechaValidacion: fila.rec_fecha_validacion,
      activo: fila.rec_activo,
    });
  }
}

module.exports = PgCatalogoRepository;
