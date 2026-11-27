# API AgroVision Apple

API REST en Node.js + Express con Clean Architecture. Base de datos: PostgreSQL (`db_agrovision`).

## 1. Instalar

Requisitos: Node.js 18 o superior y la base `db_agrovision` creada con los scripts de la carpeta `database` (en el orden de su `LEEME.md`).

```bash
cd api-agrovision
npm install
```

## 2. Configurar

Copiar `.env.example` como `.env` y completar:

- `DB_USER=agrovision_app` y `DB_PASSWORD`: el usuario con permisos mínimos que crea el script `11_usuario_api.sql`.
- `JWT_SECRET`: mínimo 32 caracteres. Generarlo con:
  `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`

Si falta un dato o el secreto es corto, la API no arranca y dice qué corregir.

## 3. Crear el primer administrador

```bash
npm run crear-admin -- 1700000019 "Kevin Yalama" admin@agrovision.com Admin2026
```

Orden de los datos: cédula, nombres, correo y contraseña. La cédula debe ser válida y la contraseña debe tener mínimo 8 caracteres, con letras y números.

No hay registro público: las demás cuentas las crea el administrador desde la web (`POST /api/v1/usuarios`).
Esas cuentas nacen con contraseña temporal: en el primer ingreso el usuario debe cambiarla.

## 4. Levantar la API

```bash
npm run dev
```

Debe mostrar `Conectado a PostgreSQL: db_agrovision` y `API AgroVision corriendo en http://localhost:3000/api/v1`.

## 5. Rutas disponibles

Las rutas con token llevan el encabezado personalizado (no `Bearer`):

```
Authorization: ky- <token>
```

En Postman: pestaña **Headers**, clave `Authorization`, valor `ky- ` seguido del token.

| Método | Ruta | Token | Descripción |
| --- | --- | --- | --- |
| GET | /api/v1/health | No | Comprueba que la API responde |
| POST | /api/v1/auth/login | No | Inicia sesión y devuelve el token |
| GET | /api/v1/auth/perfil | Sí | Datos del usuario conectado |
| GET | /api/v1/fincas | Sí | Productor: sus fincas · Admin y Técnico: todas |
| GET | /api/v1/fincas/:id | Sí | Una finca |
| POST | /api/v1/fincas | Sí (Admin, Productor) | Crear finca |
| PUT | /api/v1/fincas/:id | Sí (Admin, dueño) | Editar finca |
| PATCH | /api/v1/fincas/:id/estado | Sí (Admin, dueño) | Activar o desactivar (`{"activo": false}`) |
| GET | /api/v1/fincas/:fincaId/parcelas | Sí | Parcelas de una finca |
| POST | /api/v1/fincas/:fincaId/parcelas | Sí (Admin, dueño) | Crear parcela |
| GET | /api/v1/parcelas/:id | Sí | Una parcela |
| PUT | /api/v1/parcelas/:id | Sí (Admin, dueño) | Editar parcela |
| PATCH | /api/v1/parcelas/:id/estado | Sí (Admin, dueño) | Activar o desactivar |

| GET | /api/v1/parcelas/:parcelaId/sensores | Sí | Sensores de una parcela |
| POST | /api/v1/parcelas/:parcelaId/sensores | Sí (Admin, dueño) | Crear sensor (`manual` o `automatico`) |
| POST | /api/v1/sensores/:id/regenerar-clave | Sí (Admin, dueño) | Nueva clave del ESP32 |
| PATCH | /api/v1/sensores/:id/estado | Sí (Admin, dueño) | Activar o desactivar |
| GET | /api/v1/sensores/:id/mediciones?desde=&hasta= | Sí | Historial (AAAA-MM-DD; por defecto últimos 7 días) |
| POST | /api/v1/sensores/:id/mediciones | Sí (Admin, dueño) | Registro manual |
| POST | /api/v1/ingesta/mediciones | Clave `x-api-key` | Datos enviados por el ESP32 |
| GET | /api/v1/parcelas/:parcelaId/clima?desde=&hasta= | Sí | Resumen del clima y periodos favorables por enfermedad |
| GET | /api/v1/umbrales | Sí | Umbrales ambientales de la literatura |
| PUT | /api/v1/umbrales/:id | Sí (Admin, Técnico) | Ajustar o confirmar un umbral |

| PATCH | /api/v1/auth/contrasena | Sí | Cambiar la contraseña propia (`actual`, `nueva`) |
| GET | /api/v1/roles | Sí (Admin) | Roles para los formularios |
| GET | /api/v1/usuarios?rol= | Sí (Admin) | Listar usuarios |
| GET | /api/v1/usuarios/:id | Sí (Admin) | Un usuario |
| POST | /api/v1/usuarios | Sí (Admin) | Crear usuario con cualquier rol (`rol` en el body) |
| PUT | /api/v1/usuarios/:id | Sí (Admin) | Editar nombres, correo y rol |
| PATCH | /api/v1/usuarios/:id/estado | Sí (Admin) | Activar o desactivar |
| PATCH | /api/v1/usuarios/:id/restablecer-contrasena | Sí (Admin) | Genera una contraseña temporal (se muestra una sola vez) |
| GET | /api/v1/enfermedades | Sí | Catálogo de enfermedades |
| GET | /api/v1/enfermedades/:id | Sí | Enfermedad con sus recomendaciones |
| PUT | /api/v1/enfermedades/:id | Sí (Admin, Técnico) | Editar textos (el código no cambia) |
| GET | /api/v1/enfermedades/:id/recomendaciones | Sí | Recomendaciones |
| POST | /api/v1/enfermedades/:id/recomendaciones | Sí (Admin, Técnico) | Crear recomendación |
| PUT | /api/v1/recomendaciones/:id | Sí (Admin, Técnico) | Editar recomendación |
| PATCH | /api/v1/recomendaciones/:id/estado | Sí (Admin, Técnico) | Activar o desactivar |
| GET | /api/v1/modelos | Sí | Modelos de IA registrados |
| GET | /api/v1/bitacora?desde=&hasta=&usuarioId=&accion=&pagina=&tamano= | Sí (Admin) | Consultar la bitácora (por defecto 30 días, 50 por página) |

| POST | /api/v1/parcelas/:parcelaId/diagnosticos | Sí | Subir foto (form-data, campo `imagen`, JPG/PNG, máx. 10 MB) y diagnosticar |
| GET | /api/v1/parcelas/:parcelaId/diagnosticos?desde=&hasta=&estado= | Sí | Historial de una parcela (por defecto 90 días) |
| GET | /api/v1/diagnosticos?estado=pendiente | Sí | Historial general (productor: sus fincas; técnico y admin: todos) |
| GET | /api/v1/diagnosticos/:id | Sí | Detalle: probabilidades por enfermedad + recomendaciones |
| GET | /api/v1/diagnosticos/:id/imagen | Sí | La foto (verifica que no fue modificada) |
| PATCH | /api/v1/diagnosticos/:id/revision | Sí (Admin, Técnico) | Confirmar o corregir (`estado`, `enfermedadId`, `observaciones`) |

| POST | /api/v1/diagnosticos/:id/tratamientos | Sí (Admin, Técnico) | Tratamiento desde un diagnóstico ya revisado |
| POST | /api/v1/parcelas/:parcelaId/tratamientos | Sí (Admin, Técnico) | Tratamiento sin diagnóstico (`enfermedadId` en el body) |
| GET | /api/v1/parcelas/:parcelaId/tratamientos?estado= | Sí | Tratamientos de una parcela |
| GET | /api/v1/tratamientos?estado=activo | Sí | Listado general (productor: sus fincas) |
| GET | /api/v1/tratamientos/:id | Sí | Tratamiento + evaluaciones + evolución de la incidencia |
| PUT | /api/v1/tratamientos/:id | Sí (Admin, Técnico) | Editar el plan (solo si está activo) |
| PATCH | /api/v1/tratamientos/:id/estado | Sí (Admin, Técnico) | `cerrado` o `cancelado` (+ `fechaFin`) |
| POST | /api/v1/tratamientos/:id/seguimientos | Sí (Admin, Técnico) | Evaluación: `fecha`, `hojasEvaluadas`, `hojasAfectadas`, `severidad` 0–5 |

| POST | /api/v1/parcelas/:parcelaId/informes | Sí (Admin, Técnico) | Generar informe en borrador (`desde`, `hasta`) |
| GET | /api/v1/parcelas/:parcelaId/informes | Sí | Informes de una parcela (productor: solo emitidos) |
| GET | /api/v1/informes?estado= | Sí | Listado general |
| GET | /api/v1/informes/:id | Sí | Detalle con todo el contenido |
| PUT | /api/v1/informes/:id/propuesta | Sí (Admin, Técnico) | Ajustar la propuesta de estudio (solo borrador) |
| POST | /api/v1/informes/:id/emitir | Sí (Admin, Técnico) | Versión final (ya no cambia) |
| GET | /api/v1/informes/:id/pdf | Sí | Descargar el PDF |

| GET | /api/v1/panel?dias=30 | Sí | Panel de inicio: tarjetas, distribución por enfermedad, últimos diagnósticos y alertas (según el rol) |

Los informes requieren ejecutar `08_informes.sql`.

Los diagnósticos requieren ejecutar `06_diagnosticos.sql` y `07_advertencias.sql`, y tener levantado el servicio Python del modelo (`ML_URL` en `.env`). Sin el servicio, la API responde 503 "El servicio de diagnóstico no está disponible".

Las rutas de sensores y clima requieren ejecutar antes `05_sensores_umbrales.sql` y `09_humedad_absoluta.sql` en la base.

Cuerpo de una medición (manual o del ESP32). Todos los valores son opcionales, pero debe llegar al menos uno:

```json
{ "fecha": "2026-11-17 08:00", "temperatura": 18.4, "humedad": 92, "humedadAbsoluta": 14.3, "luminosidad": 1500 }
```

`humedad` es la humedad relativa (%). `humedadAbsoluta` va en g/m³; si no se envía y llegan
temperatura y humedad relativa, la API la calcula con la fórmula de Magnus.

Seguridad (ver el documento de auditoría):

- En cada petición con token, la API comprueba en la base que el usuario siga activo y usa su rol actual. Si el administrador lo desactiva, su sesión deja de funcionar de inmediato.
- El token solo lleva id y rol, y se verifican su emisor (`agrovision-api`) y destino (`agrovision-app`).
- Login: 5 intentos fallidos por correo (o 20 por IP) bloquean 15 minutos. El mensaje y el tiempo de respuesta son iguales exista o no el correo.
- Con contraseña temporal, la API solo permite ver el perfil y cambiarla.
- `helmet` agrega encabezados de seguridad y `morgan` registra cada petición en la consola.

Permisos: el PRODUCTOR solo ve y modifica lo suyo; el TECNICO consulta todo pero no modifica; el ADMINISTRADOR hace todo.

## 6. Estructura (Clean Architecture)

```text
src/
├── server.js                  Punto de entrada
├── app.js                     Express, CORS y registro de rutas
├── config/database.js         Conexión a PostgreSQL (pool)
├── shared/                    Lo que usan todos los módulos
│   ├── errors/AppError.js
│   ├── utils/respuesta.js
│   ├── security/              Bcrypt (contrasena.js) y JWT (token.js)
│   ├── middlewares/           requiereToken, permitirRoles, manejo de errores
│   └── bitacora/              Registro de acciones en la tabla bitacora
└── modules/
    ├── fincas/                (misma estructura: domain, application, infrastructure, interfaces)
    ├── parcelas/              (incluye AccesoParcela: permisos que usan otros módulos)
    ├── sensores/              (sensores, mediciones e ingesta del ESP32)
    ├── clima/                 (umbrales y análisis de condiciones favorables)
    ├── usuarios/              (administración; usa la entidad Usuario de auth)
    ├── catalogos/             (enfermedades, recomendaciones y modelos)
    ├── auditoria/             (consulta de la bitácora)
    ├── diagnosticos/          (foto → modelo de IA → resultado → revisión del técnico)
    ├── tratamientos/          (plan de manejo, evaluaciones y evolución de la incidencia)
    ├── informes/              (informe fitosanitario: datos del periodo, clima, propuesta y PDF)
    ├── panel/                 (datos de la página de inicio según el rol)
    └── auth/
        ├── domain/            Entidad Usuario, validación de cédula, contrato del repositorio
        ├── application/       Casos de uso: IniciarSesion, RegistrarUsuario, ObtenerPerfil
        ├── infrastructure/    PgUsuarioRepository (SQL)
        └── interfaces/        Controlador y rutas HTTP
```

Regla: `domain` y `application` no importan Express ni `pg`. Reciben sus dependencias por el constructor, y se arman en `interfaces/auth.routes.js`.
