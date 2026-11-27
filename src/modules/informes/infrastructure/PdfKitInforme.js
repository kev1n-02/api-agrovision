// =====================================================================
// CAPA INFRASTRUCTURE · PDF del informe con pdfkit (diseño Leafix)
// Dibuja el contenido guardado del informe (no consulta la base).
//
// Partes del documento:
//   - Franja verde con el logo de Leafix y el número del informe
//   - Título (finca y parcela), periodo y estado
//   - Resumen en 4 recuadros y la leyenda de etiquetas de origen
//   - 8 secciones: 1 Identificación, 2 Diagnóstico (fotos y gráfico),
//     3 Clima (gráficos diarios), 4 Resumen del diagnóstico (fichas con
//     referencias), 5 Tratamiento, 6 Propuesta de estudio, 7 Dictamen y
//     firma del técnico, 8 Referencias en formato APA 7
//   - Los gráficos se dibujan con líneas y rectángulos (vectores), así se
//     ven nítidos al imprimir
//   - Pie en cada página con el número de página
//   - Si es borrador, la palabra BORRADOR casi transparente en cada página
//
// Fuentes: Times (títulos) y Helvetica (texto). Vienen dentro de todo
// lector de PDF, así no hay que instalar fuentes en el servidor.
// =====================================================================
const path = require('path');
const PDFDocument = require('pdfkit');
const { GeneradorPdf } = require('../domain/contratos');

// Colores de Leafix (los mismos de la web)
const BOSQUE = '#0e3519';      // franja superior y cabecera de tablas
const HOJA = '#1d6a2c';        // números de sección y detalles
const MENTA = '#cfeac3';       // texto claro sobre la franja
const TINTA = '#1f2a21';       // texto principal
const GRIS = '#59645a';        // texto secundario
const LINEA = '#d5ddd0';
const SUAVE = '#eef4ea';       // fondo de recuadros y filas alternas
const ROJO = '#b3261e';

// Colores de cada enfermedad: los mismos de la web y del notebook
const COLOR_ENFERMEDAD = {
  healthy: '#008300', scab: '#2a78d6', frog_eye_leaf_spot: '#eb6834',
  rust: '#6250d6', powdery_mildew: '#eda100', complex: '#e87ba4',
};
const colorEnfermedad = (codigo) => COLOR_ENFERMEDAD[codigo] || '#8a8f84';

// Etiquetas de origen: de dónde sale cada dato (iguales a las de la web)
const ORIGENES = {
  modelo: { texto: 'Modelo IA', fondo: '#ece9fb', tinta: '#3d2f9b' },
  sensor: { texto: 'Sensor', fondo: '#e3f0fa', tinta: '#1b4f7a' },
  literatura: { texto: 'Literatura', fondo: '#f6efe0', tinta: '#6b4a0e' },
  tecnico: { texto: 'Técnico', fondo: '#e4f1dd', tinta: '#1d5a29' },
};

const NOMBRE_CONTROL = { cultural: 'cultural', biologico: 'biológico', quimico: 'químico', mixto: 'mixto' };

const MARGEN = 48;
const ALTO_FRANJA = 112;
const LOGO = path.join(__dirname, '../../../assets/leafix-logo-claro.png');

/**
 * Las fuentes estándar del PDF (Helvetica, Times) no tienen algunos símbolos.
 * Se reemplazan por equivalentes y se quitan los que no se pueden dibujar.
 */
function limpiar(valor) {
  return String(valor === null || valor === undefined ? '—' : valor)
    .replace(/≥/g, '>=').replace(/≤/g, '<=').replace(/→/g, '->')
    .replace(/[^\x20-\x7E\xA0-\xFF\n‘’“”–—•…€]/g, '');
}

const numero = (n, decimales = 2) => (n === null || n === undefined
  ? '—'
  : Number(n).toLocaleString('es-EC', { maximumFractionDigits: decimales }));
const porcentaje = (n, decimales = 2) => (n === null || n === undefined ? '—' : `${numero(n, decimales)} %`);

class PdfKitInforme extends GeneradorPdf {
  async generar(contenido, cabecera, fotos = []) {
    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 50, bottom: 58, left: MARGEN, right: MARGEN },
        bufferPages: true, // guarda las páginas para poner el pie al final ("Página 1 de 3")
        info: { Title: `Informe fitosanitario ${cabecera.id}`, Author: 'Leafix' },
      });
      const partes = [];
      doc.on('data', (parte) => partes.push(parte));
      doc.on('end', () => resolve(Buffer.concat(partes)));
      doc.on('error', reject);
      try {
        this.dibujar(doc, contenido, cabecera, fotos);
        this.pieDePagina(doc, contenido, cabecera);
        doc.end();
      } catch (error) {
        reject(error);
      }
    });
  }

  // ---------------------------------------------------------------------
  // Contenido
  // ---------------------------------------------------------------------
  dibujar(doc, c, cab, fotos) {
    const id = c.identificacion;
    const ancho = this.anchoUtil(doc);
    // Los informes anteriores (sin "version") no tienen fichas, serie de clima ni bibliografía.
    const esVersion2 = c.version === 2;

    // ===== Franja superior con el logo =====
    doc.rect(0, 0, doc.page.width, ALTO_FRANJA).fill(BOSQUE);
    doc.image(LOGO, MARGEN, 30, { height: 46 });
    doc.font('Times-Bold').fontSize(24).fillColor('#ffffff').text('Leafix', MARGEN + 46, 36, { lineBreak: false });
    doc.font('Helvetica').fontSize(8.5).fillColor(MENTA)
      .text('Diagnóstico de hojas de manzano', MARGEN + 47, 64, { lineBreak: false });
    doc.font('Helvetica').fontSize(9).fillColor(MENTA)
      .text('Informe fitosanitario', MARGEN, 38, { width: ancho, align: 'right' });
    doc.font('Times-Bold').fontSize(22).fillColor('#ffffff')
      .text(`N.º ${cab.id}`, MARGEN, 52, { width: ancho, align: 'right' });

    // ===== Título, periodo y estado =====
    doc.font('Times-Bold').fontSize(22).fillColor(TINTA)
      .text(limpiar(`${id.finca}, parcela ${id.parcela}`), MARGEN, ALTO_FRANJA + 24, { width: ancho - 90 });
    doc.font('Helvetica').fontSize(10).fillColor(GRIS)
      .text(limpiar(`Del ${id.periodo.desde} al ${id.periodo.hasta} · ${id.canton}, ${id.provincia}`), MARGEN, doc.y + 2, { width: ancho - 90 });
    const debajoDelTitulo = doc.y;
    this.etiquetaEstado(doc, cab.estado, doc.page.width - MARGEN - 78, ALTO_FRANJA + 28);
    doc.y = debajoDelTitulo + 14; // la etiqueta mueve doc.y: se vuelve a debajo del título

    // ===== Resumen en 4 recuadros =====
    const r = c.diagnosticos.resumen;
    const clima = c.clima.resumen;
    this.recuadros(doc, [
      { etiqueta: 'Diagnósticos', valor: String(r.total), nota: `${r.revisados} revisados` },
      { etiqueta: 'Enfermedad principal', valor: c.enfermedadPrincipal ? c.enfermedadPrincipal.enfermedad : 'Ninguna', texto: true },
      {
        etiqueta: 'Incidencia',
        valor: cab.incidenciaFinal === null || cab.incidenciaFinal === undefined ? '—' : porcentaje(cab.incidenciaFinal, 1),
        nota: cab.incidenciaInicial === null || cab.incidenciaInicial === undefined ? 'sin evaluaciones' : `al inicio ${porcentaje(cab.incidenciaInicial, 1)}`,
      },
      {
        etiqueta: 'Clima promedio',
        valor: clima.lecturas > 0 ? `${numero(clima.temperatura.promedio, 1)} °C` : '—',
        nota: clima.lecturas > 0 ? `humedad ${porcentaje(clima.humedad.promedio, 0)}` : 'sin mediciones',
      },
    ]);
    this.leyendaOrigenes(doc);

    // ===== 1. Identificación =====
    this.seccion(doc, 1, 'Identificación');
    this.fila(doc, 'Finca', `${id.finca} (${id.canton}, ${id.provincia})`);
    this.fila(doc, 'Propietario', id.propietario);
    this.fila(doc, 'Parcela', `${id.parcela} · variedad ${id.variedad} · ${numero(id.superficie)} m²${id.numeroArboles ? ` · ${id.numeroArboles} árboles` : ''}`);
    this.fila(doc, 'Periodo evaluado', `${id.periodo.desde} al ${id.periodo.hasta}`);

    // ===== 2. Diagnóstico: fotos, resultado del modelo y gráfico =====
    this.seccion(doc, 2, 'Diagnóstico', ['modelo', 'tecnico']);
    if (fotos.length > 0) {
      this.subtitulo(doc, 'Hojas analizadas');
      this.galeria(doc, fotos);
    }
    if (r.total === 0) {
      this.parrafo(doc, 'No se registraron diagnósticos en el periodo.');
    } else {
      this.subtitulo(doc, 'Casos por enfermedad');
      this.barrasHorizontales(doc, r.porEnfermedad.map((e) => ({
        etiqueta: e.enfermedad,
        valor: e.casos,
        color: colorEnfermedad(e.codigo),
        texto: `${e.casos}${e.confianzaPromedio ? ` · conf. ${porcentaje(e.confianzaPromedio * 100, 0)}` : ''}`,
      })), Math.max(...r.porEnfermedad.map((e) => e.casos)));
      this.nota(doc, 'Se cuenta la enfermedad final: la del técnico si revisó el diagnóstico; si no, la del modelo. '
        + '«conf.» es la confianza promedio del modelo.');
      this.parrafo(doc, `${r.total} diagnóstico(s): ${r.revisados} revisado(s) por el técnico, ${r.pendientes} pendiente(s), `
        + `${r.noConcluyentes} no concluyente(s) y ${r.conAdvertencias} con advertencias de calidad de la foto.`);
      this.tabla(doc, [
        { titulo: 'Fecha', ancho: 82 },
        { titulo: 'Resultado del modelo', ancho: 122 },
        { titulo: 'Confianza', ancho: 58 },
        { titulo: 'Revisión del técnico', ancho: 125 },
        { titulo: 'Advertencias', ancho: ancho - 387 },
      ], c.diagnosticos.lista.map((d) => [
        d.fecha.slice(0, 16),
        `${d.enfermedad}${d.concluyente ? '' : ' (no concluyente)'}`,
        porcentaje(d.confianza * 100, 1),
        d.estado === 'pendiente' ? 'Pendiente' : `${d.estado === 'confirmado' ? 'Confirmado' : 'Corregido'}: ${d.enfermedadConfirmada || d.enfermedad}`,
        d.advertencias && d.advertencias.length ? d.advertencias.join(' ') : 'Ninguna',
      ]));
    }

    // ===== 3. Clima =====
    this.seccion(doc, 3, 'Clima', ['sensor', 'literatura']);
    if (clima.lecturas === 0) {
      this.parrafo(doc, 'No se registraron mediciones de temperatura, humedad ni luminosidad en el periodo.');
    } else {
      const rango = (s, unidad, decimales = 1) => `${numero(s.minimo, decimales)} a ${numero(s.maximo, decimales)} ${unidad}`;
      const datos = [
        { etiqueta: 'Temperatura', valor: `${numero(clima.temperatura.promedio, 1)} °C`, nota: rango(clima.temperatura, '°C') },
        { etiqueta: 'Humedad relativa', valor: porcentaje(clima.humedad.promedio, 0), nota: rango(clima.humedad, '%', 0) },
      ];
      if (clima.humedadAbsoluta && clima.humedadAbsoluta.lecturas > 0) {
        datos.push({ etiqueta: 'Humedad absoluta', valor: `${numero(clima.humedadAbsoluta.promedio, 1)} g/m³`, nota: rango(clima.humedadAbsoluta, 'g/m³') });
      }
      datos.push({ etiqueta: 'Luminosidad', valor: `${numero(clima.luminosidad.promedio, 0)} lux`, nota: `máx. ${numero(clima.luminosidad.maximo, 0)} lux` });
      this.recuadros(doc, datos);
      this.nota(doc, `${numero(clima.lecturas, 0)} lecturas de los sensores entre ${clima.primera} y ${clima.ultima}.`);

      // Gráficos: promedio por día (uno por medida, cada uno con su escala)
      const serie = c.clima.serieDiaria || [];
      if (serie.length >= 2) {
        const alto = 130;
        this.asegurarEspacio(doc, alto + 24);
        const y = doc.y + 4;
        const mitad = (ancho - 16) / 2;
        this.graficoLinea(doc, MARGEN, y, mitad, alto, serie.map((p) => ({ fecha: p.fecha, valor: p.temperatura })),
          { titulo: 'Temperatura media diaria (°C)', color: '#a8461a' });
        this.graficoLinea(doc, MARGEN + mitad + 16, y, mitad, alto, serie.map((p) => ({ fecha: p.fecha, valor: p.humedad })),
          { titulo: 'Humedad relativa media diaria (%)', color: '#1b4f7a', franja: { min: 90, max: 100 } });
        doc.x = MARGEN;
        doc.y = y + alto + 8;
        this.nota(doc, 'La franja verde de la humedad marca 90 % o más, que se usa como aproximación a la hoja mojada (Sentelhas et al., 2008).');
      }

      if (c.clima.condiciones.length > 0) {
        this.parrafo(doc, 'Condiciones favorables según la literatura (se incluyen los 14 días previos al periodo):');
        this.tabla(doc, [
          { titulo: 'Enfermedad', ancho: 125 },
          { titulo: '¿Hubo condiciones favorables?', ancho: 110 },
          { titulo: 'Horas', ancho: 55 },
          { titulo: 'Periodos', ancho: 60 },
          { titulo: 'Umbral (fuente)', ancho: ancho - 350 },
        ], c.clima.condiciones.map((x) => [
          x.enfermedad, x.favorable ? 'Sí' : 'No', numero(x.horasFavorables, 1), String(x.periodos),
          x.umbral && x.umbral.referencia ? x.umbral.referencia.citaCorta : (x.umbral && x.umbral.fuente) || '—',
        ]));
      }
    }
    this.destacado(doc, c.clima.relacion.texto);

    // ===== 4. Resumen del diagnóstico: fichas con referencias =====
    this.seccion(doc, 4, 'Resumen del diagnóstico', ['literatura']);
    const fichas = c.fichas || [];
    if (!esVersion2) {
      this.parrafo(doc, 'Este informe se generó antes de incluir las fichas de las enfermedades. Genere uno nuevo para verlas.');
    } else if (fichas.length === 0) {
      this.parrafo(doc, 'No se diagnosticaron enfermedades en el periodo: no hay fichas que resumir.');
    }
    for (const f of fichas) {
      this.ficha(doc, f, fotos.find((foto) => foto.enfermedad === f.enfermedad));
    }

    // ===== 5. Tratamiento =====
    this.seccion(doc, 5, 'Tratamiento', ['literatura', 'tecnico']);
    this.nota(doc, 'Las medidas son generales, tomadas de fuentes científicas y oficiales. «Referencial» = aún no revisada por el técnico; '
      + '«Validada» = revisada, con su aporte para la zona. No constituyen una prescripción fitosanitaria.');
    if (c.recomendaciones.length === 0) {
      this.parrafo(doc, 'No hay recomendaciones registradas para las enfermedades del periodo.');
    } else {
      const grupos = new Map();
      for (const rec of c.recomendaciones) grupos.set(rec.enfermedad, [...(grupos.get(rec.enfermedad) || []), rec]);
      for (const [enfermedad, lista] of grupos) {
        this.subtitulo(doc, enfermedad);
        for (const rec of lista) {
          const estado = rec.estado === 'validada' ? 'Validada' : 'Referencial';
          this.vineta(doc, `${rec.tipo.charAt(0).toUpperCase()}${rec.tipo.slice(1)} · ${estado}: `, `${rec.descripcion} (${rec.fuente})`);
          if (rec.estado === 'validada' && rec.notaTecnico) {
            this.aporte(doc, `Aporte de ${rec.validadaPor}: ${rec.notaTecnico}`);
          }
        }
        doc.moveDown(0.3);
      }
    }

    this.subtitulo(doc, 'Tratamientos aplicados en la parcela');
    if (c.tratamientos.length === 0) {
      this.parrafo(doc, 'No hubo tratamientos vigentes en el periodo.');
    }
    for (const t of c.tratamientos) {
      this.asegurarEspacio(doc, 100);
      doc.font('Helvetica-Bold').fontSize(10).fillColor(TINTA)
        .text(limpiar(`${t.enfermedad} · ${t.estado}${t.tipoControl ? ` · control ${NOMBRE_CONTROL[t.tipoControl] || t.tipoControl}` : ''}`), MARGEN, doc.y, { width: ancho });
      doc.moveDown(0.3);
      this.fila(doc, 'Objetivo', t.objetivo);
      this.fila(doc, 'Acciones', t.acciones);
      if (t.producto) {
        // Datos de la etiqueta: obligatorios para químico o mixto (registro en Agrocalidad)
        this.fila(doc, 'Producto', [t.producto, t.ingredienteActivo && `i. a. ${t.ingredienteActivo}`,
          t.registroAgrocalidad && `registro Agrocalidad ${t.registroAgrocalidad}`].filter(Boolean).join(' · '));
        const hay = (v) => v !== null && v !== undefined && v !== '';
        const etiqueta = [hay(t.dosis) && `dosis ${t.dosis}`, hay(t.carenciaDias) && `carencia ${t.carenciaDias} días`,
          hay(t.reingresoHoras) && `reingreso ${t.reingresoHoras} h`, hay(t.epp) && `EPP: ${t.epp}`].filter(Boolean);
        if (etiqueta.length) this.fila(doc, 'Etiqueta', etiqueta.join(' · '));
      }
      this.fila(doc, 'Fechas', `${t.fechaInicio} al ${t.fechaFin || 'en curso'} · responsable: ${t.responsable}`);
      if (t.evaluaciones && t.evaluaciones.length > 0) {
        if (t.evaluaciones.length >= 2) {
          const alto = 120;
          this.asegurarEspacio(doc, alto + 16);
          const y = doc.y + 4;
          this.graficoLinea(doc, MARGEN, y, Math.min(ancho, 330), alto, t.evaluaciones.map((e) => ({
            fecha: e.fecha, valor: Math.round((e.hojasAfectadas / e.hojasEvaluadas) * 1000) / 10,
          })), { titulo: 'Incidencia por evaluación (%)', color: colorEnfermedad(t.codigo), desdeCero: true, conPuntos: true });
          doc.x = MARGEN;
          doc.y = y + alto + 8;
        }
        this.tabla(doc, [
          { titulo: 'Fecha', ancho: 100 },
          { titulo: 'Hojas evaluadas', ancho: 100 },
          { titulo: 'Hojas afectadas', ancho: 100 },
          { titulo: 'Incidencia', ancho: 95 },
          { titulo: 'Severidad (0-5)', ancho: ancho - 395 },
        ], t.evaluaciones.map((e) => [
          e.fecha, String(e.hojasEvaluadas), String(e.hojasAfectadas),
          porcentaje((e.hojasAfectadas / e.hojasEvaluadas) * 100), e.severidad === null ? '—' : String(e.severidad),
        ]));
      }
      const ev = t.evolucion;
      this.nota(doc, ev.evaluaciones < 2
        ? 'Evolución: se necesitan al menos 2 evaluaciones para comparar.'
        : `Evolución: incidencia de ${porcentaje(ev.lineaBase)} a ${porcentaje(ev.actual)} `
          + `(${numero(ev.variacionPuntos)} puntos${ev.variacionPorcentual === null ? '' : `, ${numero(ev.variacionPorcentual)} %`}). Tendencia: ${ev.tendencia}.`);
      doc.moveDown(0.5);
    }
    if (c.aporteTratamiento) {
      this.subtitulo(doc, 'Aporte oficial del técnico');
      this.destacado(doc, c.aporteTratamiento);
    }
    this.nota(doc, 'Si se usan plaguicidas: solo productos con registro vigente en Agrocalidad, respetando la dosis, el periodo de '
      + 'carencia, el reingreso y el equipo de protección que indica la etiqueta (LOSA, 2017; CAN, Decisión 804).');

    // ===== 6. Propuesta de estudio =====
    const p = c.propuesta;
    this.seccion(doc, 6, 'Propuesta de estudio', p.editadoPorTecnico ? ['tecnico'] : []);
    if (p.editadoPorTecnico) this.nota(doc, 'Propuesta revisada y ajustada por el técnico.');
    this.fila(doc, 'Hipótesis', p.hipotesis);
    this.fila(doc, 'Intervención', p.intervencion);
    this.fila(doc, 'Indicador', p.indicador);
    this.fila(doc, 'Línea base', p.lineaBase === null ? 'Por medir' : porcentaje(p.lineaBase));
    this.fila(doc, 'Meta', p.meta === null ? 'Por definir' : `incidencia de ${porcentaje(p.meta)} o menos`);
    this.fila(doc, 'Resultado medido', p.resultado
      ? `${porcentaje(p.resultado.incidenciaActual)} (${p.resultado.tendencia}, ${numero(p.resultado.variacionPuntos)} puntos)`
      : 'Aún no medido: se necesitan al menos 2 evaluaciones.');
    this.fila(doc, 'Comparación', p.comparacion);
    this.fila(doc, 'Frecuencia', p.frecuencia);
    this.fila(doc, 'Duración', p.duracion);
    if (p.observaciones) this.fila(doc, 'Observaciones', p.observaciones);

    // ===== 7. Dictamen y firma del técnico =====
    this.seccion(doc, 7, 'Dictamen y firma del técnico', ['tecnico']);
    if (cab.dictamen) {
      this.destacado(doc, cab.dictamen);
    } else if (cab.estado === 'emitido') {
      this.parrafo(doc, 'Este informe se emitió antes de que el dictamen fuera obligatorio.');
    } else {
      this.parrafo(doc, 'Pendiente: el técnico todavía no escribe su dictamen. El informe no se puede emitir sin él.');
    }
    this.firma(doc, cab);

    // ===== 8. Referencias (APA 7) =====
    this.seccion(doc, 8, 'Referencias');
    const referencias = c.referencias || [];
    if (referencias.length === 0) {
      // Informes anteriores: solo tenían la cita corta de cada recomendación
      const fuentes = [...new Set(c.recomendaciones.map((rec) => rec.fuente).filter(Boolean))];
      this.parrafo(doc, fuentes.length ? `Fuentes citadas: ${fuentes.join('; ')}.` : 'No se citaron fuentes.');
    }
    for (const ref of referencias) this.referencia(doc, ref);

    // ===== Aviso final =====
    doc.moveDown(0.8);
    this.asegurarEspacio(doc, 50);
    doc.font('Helvetica-Oblique').fontSize(8.5).fillColor(GRIS).text(limpiar(c.aviso), MARGEN, doc.y, { width: ancho });
  }

  // ---------------------------------------------------------------------
  // Pie de página (y BORRADOR) en todas las páginas
  // ---------------------------------------------------------------------
  pieDePagina(doc, c, cab) {
    const paginas = doc.bufferedPageRange(); // { start: 0, count: N }
    for (let i = 0; i < paginas.count; i += 1) {
      doc.switchToPage(paginas.start + i);
      const ancho = this.anchoUtil(doc);
      const y = doc.page.height - 40;

      // Se quita el margen de abajo un momento: si no, pdfkit crea otra página al escribir aquí.
      const margenAbajo = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;

      if (cab.estado !== 'emitido') {
        doc.save();
        doc.rotate(-35, { origin: [doc.page.width / 2, doc.page.height / 2] });
        doc.font('Helvetica-Bold').fontSize(96).fillColor(ROJO).fillOpacity(0.06)
          .text('BORRADOR', 0, doc.page.height / 2 - 48, { width: doc.page.width, align: 'center', lineBreak: false });
        doc.restore();
      }

      doc.moveTo(MARGEN, y - 8).lineTo(MARGEN + ancho, y - 8).lineWidth(0.5).strokeColor(LINEA).stroke();
      doc.font('Helvetica').fontSize(8).fillColor(GRIS)
        .text(limpiar(`Leafix · Informe N.º ${cab.id} · ${c.identificacion.finca}, parcela ${c.identificacion.parcela}`), MARGEN, y, { width: ancho - 80, lineBreak: false })
        .text(`Página ${i + 1} de ${paginas.count}`, MARGEN, y, { width: ancho, align: 'right', lineBreak: false });

      doc.page.margins.bottom = margenAbajo;
    }
  }

  // ---------------------------------------------------------------------
  // Etiquetas de origen
  // ---------------------------------------------------------------------

  medirOrigen(doc, tipo) {
    doc.font('Helvetica-Bold').fontSize(7.5);
    return doc.widthOfString(limpiar(ORIGENES[tipo].texto)) + 14;
  }

  /** Pastilla de color con el origen del dato: Modelo IA, Sensor, Literatura o Técnico. */
  etiquetaOrigen(doc, tipo, x, y) {
    const o = ORIGENES[tipo];
    const ancho = this.medirOrigen(doc, tipo);
    doc.roundedRect(x, y, ancho, 14, 7).fill(o.fondo);
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor(o.tinta)
      .text(limpiar(o.texto), x, y + 3.6, { width: ancho, align: 'center', lineBreak: false });
    return ancho;
  }

  /** Explica una sola vez, al inicio, qué significa cada etiqueta. */
  leyendaOrigenes(doc) {
    this.asegurarEspacio(doc, 40);
    const y = doc.y;
    const explicacion = {
      modelo: 'predicción de la IA', sensor: 'medido en la parcela', literatura: 'fuente científica u oficial', tecnico: 'criterio del técnico',
    };
    const derecha = MARGEN + this.anchoUtil(doc);
    let x = MARGEN;
    let fila = y;
    doc.font('Helvetica').fontSize(8).fillColor(GRIS).text('Origen de los datos:', x, fila + 3, { lineBreak: false });
    x += doc.widthOfString('Origen de los datos:') + 8;
    for (const tipo of Object.keys(ORIGENES)) {
      doc.font('Helvetica').fontSize(8);
      const necesario = this.medirOrigen(doc, tipo) + 4 + doc.widthOfString(explicacion[tipo]);
      if (x + necesario > derecha) { x = MARGEN; fila += 19; }   // no cabe: pasa a la línea siguiente
      x += this.etiquetaOrigen(doc, tipo, x, fila) + 4;
      doc.font('Helvetica').fontSize(8).fillColor(GRIS).text(explicacion[tipo], x, fila + 3, { lineBreak: false });
      x += doc.widthOfString(explicacion[tipo]) + 12;
    }
    doc.x = MARGEN;
    doc.y = fila + 22;
  }

  // ---------------------------------------------------------------------
  // Gráficos (vectoriales)
  // ---------------------------------------------------------------------

  /**
   * Barras horizontales: nombre a la izquierda, barra del color de la
   * enfermedad y el valor escrito a la derecha (el color nunca va solo).
   * @param {Array<{ etiqueta: string, valor: number, color: string, texto: string }>} filas
   */
  barrasHorizontales(doc, filas, maximo) {
    const ancho = this.anchoUtil(doc);
    const anchoEtiqueta = 140;
    const anchoValor = 110;
    const anchoPista = ancho - anchoEtiqueta - anchoValor - 16;
    const altoFila = 18;
    this.asegurarEspacio(doc, filas.length * altoFila + 10);
    let y = doc.y + 2;
    for (const f of filas) {
      doc.font('Helvetica').fontSize(9).fillColor(TINTA)
        .text(limpiar(f.etiqueta), MARGEN, y + 2, { width: anchoEtiqueta - 6, lineBreak: false, ellipsis: true });
      const x = MARGEN + anchoEtiqueta;
      doc.rect(x, y + 3, anchoPista, 10).fill('#eef1ea');
      const largo = Math.max(2, (f.valor / (maximo || 1)) * anchoPista);
      // Extremo de la barra redondeado; el inicio queda recto sobre la base
      doc.roundedRect(x, y + 3, largo, 10, Math.min(3, largo / 2)).fill(f.color);
      doc.rect(x, y + 3, Math.min(largo, 3), 10).fill(f.color);
      doc.font('Helvetica-Bold').fontSize(9).fillColor(TINTA)
        .text(limpiar(f.texto), x + anchoPista + 8, y + 2, { width: anchoValor, lineBreak: false });
      y += altoFila;
    }
    doc.x = MARGEN;
    doc.y = y + 6;
  }

  /**
   * Gráfico de línea en un recuadro: un solo eje vertical, cuadrícula suave,
   * fechas abajo y el último valor escrito al final de la línea.
   * @param {Array<{ fecha: string, valor: number|null }>} puntos
   * @param {{ titulo: string, color: string, franja?: { min: number, max: number }, desdeCero?: boolean, conPuntos?: boolean }} op
   */
  graficoLinea(doc, x, y, ancho, alto, puntos, op) {
    doc.font('Helvetica-Bold').fontSize(8.5).fillColor(TINTA).text(limpiar(op.titulo), x, y, { width: ancho, lineBreak: false });
    const validos = puntos.filter((p) => p.valor !== null && p.valor !== undefined);
    if (validos.length === 0) return;
    const arriba = y + 16;
    const abajo = y + alto - 16;
    const izq = x + 26;
    const der = x + ancho - 30;   // espacio para el valor final

    // Escala vertical con números redondos
    let min = Math.min(...validos.map((p) => p.valor));
    let max = Math.max(...validos.map((p) => p.valor));
    if (op.franja) { min = Math.min(min, op.franja.min); max = Math.max(max, op.franja.max); }
    if (op.desdeCero) min = 0;
    const paso = [1, 2, 5, 10, 20, 25, 50].find((p) => (max - min) / p <= 4) || 100;
    const desde = Math.floor(min / paso) * paso;
    const hasta = Math.max(desde + paso, Math.ceil(max / paso) * paso);
    const yDe = (v) => abajo - ((v - desde) / (hasta - desde)) * (abajo - arriba);
    const xDe = (i) => (puntos.length === 1 ? (izq + der) / 2 : izq + (i * (der - izq)) / (puntos.length - 1));

    if (op.franja) {
      doc.rect(izq, yDe(op.franja.max), der - izq, yDe(op.franja.min) - yDe(op.franja.max)).fill('#e3efdd');
    }
    for (let v = desde; v <= hasta + paso / 2; v += paso) {
      doc.moveTo(izq, yDe(v)).lineTo(der, yDe(v)).lineWidth(0.5).strokeColor('#e3e7df').stroke();
      doc.font('Helvetica').fontSize(7).fillColor(GRIS).text(numero(v, 0), x, yDe(v) - 3.5, { width: 22, align: 'right', lineBreak: false });
    }
    // Fechas: la primera, la del medio y la última
    const indices = [...new Set([0, Math.floor((puntos.length - 1) / 2), puntos.length - 1])];
    for (const i of indices) {
      doc.font('Helvetica').fontSize(7).fillColor(GRIS)
        .text(puntos[i].fecha.slice(5, 10).split('-').reverse().join('/'), xDe(i) - 20, abajo + 5, { width: 40, align: 'center', lineBreak: false });
    }
    // Línea (se corta si falta un día)
    let empezado = false;
    puntos.forEach((p, i) => {
      if (p.valor === null || p.valor === undefined) { empezado = false; return; }
      if (!empezado) { doc.moveTo(xDe(i), yDe(p.valor)); empezado = true; } else doc.lineTo(xDe(i), yDe(p.valor));
    });
    doc.lineWidth(1.6).strokeColor(op.color).stroke();
    if (op.conPuntos) {
      puntos.forEach((p, i) => { if (p.valor !== null) doc.circle(xDe(i), yDe(p.valor), 2.6).fill(op.color); });
    }
    // Valor final escrito junto al último punto
    const ultimo = [...puntos.keys()].reverse().find((i) => puntos[i].valor !== null);
    doc.circle(xDe(ultimo), yDe(puntos[ultimo].valor), 2.6).fill(op.color);
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor(TINTA)
      .text(numero(puntos[ultimo].valor, 1), xDe(ultimo) + 5, yDe(puntos[ultimo].valor) - 4, { width: 28, lineBreak: false });
  }

  // ---------------------------------------------------------------------
  // Bloques de las secciones 4, 5, 7 y 8
  // ---------------------------------------------------------------------

  /** Ficha de una enfermedad: foto a la izquierda (si hay) y el texto de la literatura con sus fuentes. */
  ficha(doc, f, foto) {
    const ancho = this.anchoUtil(doc);
    const lado = foto ? 104 : 0;
    const anchoTexto = ancho - (foto ? lado + 14 : 0);
    const xTexto = MARGEN + (foto ? lado + 14 : 0);
    const fuentes = f.fuentes.length ? `Fuentes: ${f.fuentes.join('; ')}.` : '';
    const partes = [
      ['Síntomas', f.sintomas],
      ['Condiciones que la favorecen', f.condiciones],
    ].filter(([, t]) => t);
    doc.font('Helvetica').fontSize(9.5);
    const altoTexto = 34 + partes.reduce((t, [, x]) => t + doc.heightOfString(limpiar(x), { width: anchoTexto }) + 16, 0)
      + doc.heightOfString(limpiar(fuentes), { width: anchoTexto });
    this.asegurarEspacio(doc, Math.min(Math.max(altoTexto, lado) + 10, 300));
    const y = doc.y + 2;
    if (foto) this.foto(doc, foto, MARGEN, y, lado, lado, true);

    doc.font('Helvetica-Bold').fontSize(11).fillColor(TINTA).text(limpiar(f.enfermedad), xTexto, y, { width: anchoTexto });
    if (f.agenteCausal) {
      doc.font('Helvetica-Oblique').fontSize(9).fillColor(GRIS).text(limpiar(f.agenteCausal), xTexto, doc.y + 1, { width: anchoTexto });
    }
    doc.moveDown(0.3);
    for (const [titulo, t] of partes) {
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor(HOJA).text(limpiar(titulo), xTexto, doc.y, { width: anchoTexto });
      doc.font('Helvetica').fontSize(9.5).fillColor(TINTA).text(limpiar(t), xTexto, doc.y + 1, { width: anchoTexto });
      doc.moveDown(0.35);
    }
    if (fuentes) {
      doc.font('Helvetica-Oblique').fontSize(8.5).fillColor(GRIS).text(limpiar(fuentes), xTexto, doc.y, { width: anchoTexto });
    }
    doc.x = MARGEN;
    doc.y = Math.max(doc.y, y + lado) + 14;
  }

  /** Aporte del técnico debajo de una recomendación, con sangría y barra verde. */
  aporte(doc, texto) {
    const ancho = this.anchoUtil(doc) - 14;
    doc.font('Helvetica').fontSize(9);
    const alto = doc.heightOfString(limpiar(texto), { width: ancho - 14 }) + 8;
    this.asegurarEspacio(doc, alto + 4);
    const y = doc.y;
    doc.rect(MARGEN + 14, y, ancho, alto).fill('#e4f1dd');
    doc.rect(MARGEN + 14, y, 2.5, alto).fill(HOJA);
    doc.font('Helvetica').fontSize(9).fillColor('#1d5a29').text(limpiar(texto), MARGEN + 24, y + 4, { width: ancho - 14 });
    doc.x = MARGEN;
    doc.y = y + alto + 5;
  }

  /** Bloque de firma: línea, nombre del técnico y fechas. */
  firma(doc, cab) {
    this.asegurarEspacio(doc, 96);
    doc.moveDown(1.6);
    const y = doc.y + 20;
    const anchoFirma = 220;
    doc.moveTo(MARGEN, y).lineTo(MARGEN + anchoFirma, y).lineWidth(0.8).strokeColor(TINTA).stroke();
    const emitido = cab.estado === 'emitido';
    doc.font('Helvetica-Bold').fontSize(10).fillColor(TINTA)
      .text(limpiar(emitido ? cab.emitidoPor : 'Pendiente de firma'), MARGEN, y + 5, { width: anchoFirma });
    doc.font('Helvetica').fontSize(8.5).fillColor(GRIS)
      .text('Técnico responsable', MARGEN, doc.y + 1, { width: anchoFirma });
    // A la derecha: fechas de generación y de emisión
    const xDatos = MARGEN + anchoFirma + 30;
    const anchoDatos = this.anchoUtil(doc) - anchoFirma - 30;
    doc.font('Helvetica').fontSize(8.5).fillColor(GRIS)
      .text(limpiar(`Generado por ${cab.generadoPor} el ${cab.fechaCrea}.`), xDatos, y - 22, { width: anchoDatos })
      .text(limpiar(emitido ? `Emitido el ${cab.fechaEmision}. Desde ese momento el informe no cambia.` : 'Borrador: aún no emitido.'), xDatos, doc.y + 2, { width: anchoDatos });
    doc.x = MARGEN;
    doc.y = y + 36;
  }

  /** Una referencia en formato APA 7, con sangría francesa (la 2.ª línea entra más). */
  referencia(doc, ref) {
    const ancho = this.anchoUtil(doc);
    const sangria = 18;
    doc.font('Helvetica').fontSize(9);
    const alto = doc.heightOfString(limpiar(ref.citaApa), { width: ancho - sangria }) + 4;
    this.asegurarEspacio(doc, alto + 4);
    doc.font('Helvetica').fontSize(9).fillColor(TINTA)
      .text(limpiar(ref.citaApa), MARGEN + sangria, doc.y, { width: ancho - sangria, indent: -sangria });
    doc.x = MARGEN;
    doc.moveDown(0.45);
  }

  // ---------------------------------------------------------------------
  // Ayudantes de dibujo
  // ---------------------------------------------------------------------

  /** Si no queda espacio en la página, pasa a una nueva. */
  asegurarEspacio(doc, alto) {
    if (doc.y + alto > doc.page.height - doc.page.margins.bottom) {
      doc.addPage();
    }
  }

  anchoUtil(doc) {
    return doc.page.width - doc.page.margins.left - doc.page.margins.right;
  }

  /** Etiqueta redondeada con el estado: Emitido (verde) o Borrador (rojo). */
  etiquetaEstado(doc, estado, x, y) {
    const emitido = estado === 'emitido';
    doc.roundedRect(x, y, 78, 20, 10).fill(emitido ? '#e4f1dd' : '#f8e5e2');
    doc.font('Helvetica-Bold').fontSize(9).fillColor(emitido ? HOJA : ROJO)
      .text(emitido ? 'Emitido' : 'Borrador', x, y + 6, { width: 78, align: 'center', lineBreak: false });
  }

  /**
   * Fila de recuadros con una etiqueta, un valor grande y una nota.
   * @param {Array<{ etiqueta: string, valor: string, nota?: string, texto?: boolean }>} datos
   */
  recuadros(doc, datos) {
    const separacion = 8;
    const alto = 62;
    const anchoRecuadro = (this.anchoUtil(doc) - separacion * (datos.length - 1)) / datos.length;
    this.asegurarEspacio(doc, alto + 12);
    const y = doc.y + 4;
    datos.forEach((d, i) => {
      const x = MARGEN + i * (anchoRecuadro + separacion);
      doc.roundedRect(x, y, anchoRecuadro, alto, 6).fill(SUAVE);
      doc.font('Helvetica').fontSize(8).fillColor(GRIS).text(limpiar(d.etiqueta), x + 10, y + 9, { width: anchoRecuadro - 20, lineBreak: false });
      // Un texto largo (nombre de enfermedad) va más pequeño que una cifra.
      doc.font('Times-Bold').fontSize(d.texto ? 12.5 : 18).fillColor(TINTA)
        .text(limpiar(d.valor), x + 10, y + (d.texto ? 23 : 21), { width: anchoRecuadro - 20, height: d.texto ? 32 : 22, ellipsis: true });
      if (d.nota) {
        doc.font('Helvetica').fontSize(7.5).fillColor(GRIS).text(limpiar(d.nota), x + 10, y + alto - 15, { width: anchoRecuadro - 20, lineBreak: false });
      }
    });
    doc.x = MARGEN;
    doc.y = y + alto + 12;
  }

  /**
   * Título de sección: número en un círculo verde, título en Times y una línea.
   * A la derecha, las etiquetas de origen de los datos de la sección.
   */
  seccion(doc, numeroSeccion, titulo, origenes = []) {
    this.asegurarEspacio(doc, 80);
    doc.moveDown(0.8);
    const y = doc.y;
    doc.circle(MARGEN + 9, y + 9, 9).fill(HOJA);
    doc.font('Helvetica-Bold').fontSize(9).fillColor('#ffffff')
      .text(String(numeroSeccion), MARGEN, y + 5, { width: 18, align: 'center', lineBreak: false });
    doc.font('Times-Bold').fontSize(15).fillColor(TINTA).text(limpiar(titulo), MARGEN + 26, y + 1, { lineBreak: false });
    // Etiquetas de derecha a izquierda
    let x = MARGEN + this.anchoUtil(doc);
    for (const tipo of [...origenes].reverse()) {
      x -= this.medirOrigen(doc, tipo);
      this.etiquetaOrigen(doc, tipo, x, y + 2);
      x -= 5;
    }
    doc.moveTo(MARGEN, y + 26).lineTo(MARGEN + this.anchoUtil(doc), y + 26).lineWidth(0.6).strokeColor(LINEA).stroke();
    doc.x = MARGEN;
    doc.y = y + 36;
  }

  subtitulo(doc, texto) {
    this.asegurarEspacio(doc, 40);
    doc.font('Helvetica-Bold').fontSize(10.5).fillColor(HOJA).text(limpiar(texto), MARGEN, doc.y, { width: this.anchoUtil(doc) });
    doc.moveDown(0.3);
  }

  /** "Clave    valor" en dos columnas (el valor puede ocupar varias líneas). */
  fila(doc, clave, valor) {
    const anchoClave = 112;
    const anchoValor = this.anchoUtil(doc) - anchoClave;
    doc.font('Helvetica').fontSize(10);
    const alto = doc.heightOfString(limpiar(valor), { width: anchoValor });
    this.asegurarEspacio(doc, alto + 6);
    const y = doc.y;
    doc.font('Helvetica').fontSize(9).fillColor(GRIS).text(limpiar(clave), MARGEN, y + 1, { width: anchoClave - 10 });
    doc.font('Helvetica').fontSize(10).fillColor(TINTA).text(limpiar(valor), MARGEN + anchoClave, y, { width: anchoValor });
    doc.x = MARGEN;
    doc.y = Math.max(doc.y, y + alto) + 5;
  }

  parrafo(doc, texto) {
    this.asegurarEspacio(doc, 26);
    doc.font('Helvetica').fontSize(10).fillColor(TINTA).text(limpiar(texto), MARGEN, doc.y, { width: this.anchoUtil(doc) });
    doc.moveDown(0.4);
  }

  /** Texto pequeño y gris. */
  nota(doc, texto) {
    this.asegurarEspacio(doc, 20);
    doc.font('Helvetica-Oblique').fontSize(8.5).fillColor(GRIS).text(limpiar(texto), MARGEN, doc.y, { width: this.anchoUtil(doc) });
    doc.moveDown(0.4);
  }

  /** Punto de lista con el comienzo en negrita. */
  vineta(doc, inicio, resto) {
    this.asegurarEspacio(doc, 26);
    const ancho = this.anchoUtil(doc) - 14;
    const y = doc.y;
    doc.font('Helvetica').fontSize(10).fillColor(HOJA).text('•', MARGEN + 2, y, { lineBreak: false });
    doc.font('Helvetica-Bold').fontSize(10).fillColor(TINTA)
      .text(limpiar(inicio), MARGEN + 14, y, { width: ancho, continued: true })
      .font('Helvetica').text(limpiar(resto));
    doc.moveDown(0.25);
  }

  /** Recuadro con una barra verde a la izquierda, para la conclusión del clima. */
  destacado(doc, texto) {
    const ancho = this.anchoUtil(doc);
    doc.font('Helvetica').fontSize(10);
    const alto = doc.heightOfString(limpiar(texto), { width: ancho - 28 }) + 18;
    this.asegurarEspacio(doc, alto + 8);
    const y = doc.y + 2;
    doc.rect(MARGEN, y, ancho, alto).fill(SUAVE);
    doc.rect(MARGEN, y, 3, alto).fill(HOJA);
    doc.font('Helvetica').fontSize(10).fillColor(TINTA).text(limpiar(texto), MARGEN + 16, y + 9, { width: ancho - 28 });
    doc.x = MARGEN;
    doc.y = y + alto + 8;
  }

  /**
   * Fotos de las hojas: la primera grande a la izquierda y las demás
   * apiladas a la derecha. Cada foto lleva abajo una franja oscura con
   * la enfermedad, la confianza y la fecha.
   */
  galeria(doc, fotos) {
    const ancho = this.anchoUtil(doc);
    const alto = 210;
    const separacion = 8;
    this.asegurarEspacio(doc, alto + 16);
    const y = doc.y + 2;

    const anchoGrande = fotos.length === 1 ? Math.min(ancho, 320) : Math.round(ancho * 0.6);
    this.foto(doc, fotos[0], MARGEN, y, anchoGrande, alto);

    const resto = fotos.slice(1);
    if (resto.length > 0) {
      const anchoChica = ancho - anchoGrande - separacion;
      const altoChica = (alto - separacion * (resto.length - 1)) / resto.length;
      resto.forEach((f, i) => {
        this.foto(doc, f, MARGEN + anchoGrande + separacion, y + i * (altoChica + separacion), anchoChica, altoChica);
      });
    }
    doc.x = MARGEN;
    doc.y = y + alto + 12;
  }

  /** Una foto recortada para llenar el recuadro, con esquinas redondeadas y su pie. */
  foto(doc, f, x, y, ancho, alto, sinPie = false) {
    doc.save();
    doc.roundedRect(x, y, ancho, alto, 6).clip();
    doc.rect(x, y, ancho, alto).fill('#16221a');
    doc.image(f.imagen, x, y, { cover: [ancho, alto], align: 'center', valign: 'center' });
    if (sinPie) { doc.restore(); return; }
    // Franja oscura semitransparente para que el texto se lea sobre cualquier foto
    const altoPie = alto > 90 ? 34 : 26;
    doc.rect(x, y + alto - altoPie, ancho, altoPie).fillOpacity(0.72).fill('#081a0c');
    doc.fillOpacity(1);
    doc.font('Helvetica-Bold').fontSize(alto > 90 ? 9.5 : 8).fillColor('#ffffff')
      .text(limpiar(f.enfermedad), x + 8, y + alto - altoPie + 5, { width: ancho - 16, lineBreak: false, ellipsis: true });
    doc.font('Helvetica').fontSize(7.5).fillColor(MENTA)
      .text(limpiar(`${porcentaje(f.confianza * 100, 1)} · ${String(f.fecha).slice(0, 16)}`), x + 8, y + alto - altoPie + (alto > 90 ? 18 : 15), { width: ancho - 16, lineBreak: false });
    doc.restore();
  }

  /**
   * Tabla: cabecera verde oscura con texto blanco y filas alternas.
   * @param {Array<{ titulo: string, ancho: number }>} columnas  (los anchos suman el ancho útil)
   * @param {Array<Array<string>>} filas
   */
  tabla(doc, columnas, filas) {
    const izquierda = MARGEN;
    const relleno = 5;
    const anchoTotal = columnas.reduce((s, col) => s + col.ancho, 0);

    const dibujarFila = (celdas, esCabecera, indice) => {
      doc.font(esCabecera ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5);
      const alto = Math.max(...celdas.map((t, i) => doc.heightOfString(limpiar(t), { width: columnas[i].ancho - relleno * 2 }))) + relleno * 2;
      // Si la fila no cabe, pasa a otra página y repite la cabecera de la tabla.
      if (doc.y + alto > doc.page.height - doc.page.margins.bottom) {
        doc.addPage();
        if (!esCabecera) dibujarFila(columnas.map((col) => col.titulo), true, 0);
      }
      const y = doc.y;
      if (esCabecera) {
        doc.rect(izquierda, y, anchoTotal, alto).fill(BOSQUE);
      } else if (indice % 2 === 1) {
        doc.rect(izquierda, y, anchoTotal, alto).fill(SUAVE);
      }
      let x = izquierda;
      celdas.forEach((t, i) => {
        doc.font(esCabecera ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).fillColor(esCabecera ? '#ffffff' : TINTA)
          .text(limpiar(t), x + relleno, y + relleno, { width: columnas[i].ancho - relleno * 2 });
        x += columnas[i].ancho;
      });
      doc.x = izquierda;
      doc.y = y + alto;
    };

    doc.moveDown(0.2);
    dibujarFila(columnas.map((col) => col.titulo), true, 0);
    filas.forEach((f, i) => dibujarFila(f, false, i));
    doc.moveTo(izquierda, doc.y).lineTo(izquierda + anchoTotal, doc.y).lineWidth(0.5).strokeColor(LINEA).stroke();
    doc.moveDown(0.6);
  }
}

module.exports = PdfKitInforme;
