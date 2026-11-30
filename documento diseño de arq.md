# HIS --- Documento de Diseño de Arquitectura {#his-documento-de-diseño-de-arquitectura}

Proponemos un **monolito modular** en NestJS con seis módulos (IAM, Admisión, HCE, Enfermería, Recursos y Facturación), un schema de PostgreSQL por módulo y eventos de dominio en memoria como único canal entre módulos. Este documento acompaña la presentación del Trabajo Final de Programación 4 (Grupo 5).

## 0. Resumen, alcance, supuestos y dimensionamiento

El HIS (Hospital Information System) resuelve la consigna con **un solo proceso NestJS y una sola base PostgreSQL**, partidos en seis módulos que son dueños exclusivos de su schema. Un equipo de seis personas trabajando en paralelo durante unas diez semanas, sin entornos de producción, no justifica microservicios: los límites entre módulos se hacen cumplir con reglas automáticas en el CI y no con red.

### Alcance

| \#  | Módulo            | Responsabilidad (consigna)                          | Estado en el repo                             |
| --- | ----------------- | --------------------------------------------------- | --------------------------------------------- |
| 1   | IAM               | Autenticación, roles y permisos (RBAC)              | Implementado: login JWT, 5 roles, 20 permisos |
| 2   | Admisión y Turnos | Pacientes, agenda médica, turnos, triaje de guardia | Implementado                                  |
| 3   | HCE               | Historia clínica electrónica inmutable              | Implementado                                  |
| 4   | Enfermería        | Signos vitales, indicaciones, medicación, notas     | Implementado                                  |
| 5   | Recursos y Camas  | Mapa de camas, internaciones, insumos               | Implementado                                  |
| 6   | Facturación       | Cargos automáticos, cobertura, reportes             | Implementado (cobertura simulada)             |

Quedan **fuera de alcance** a propósito: integración real con obras sociales, firma digital, facturación legal, auditoría de lecturas, alertas clínicas automáticas y observabilidad avanzada.

### Dimensionamiento del sistema

La consigna no fija cargas ni SLA, así que no se calcula disponibilidad ni latencia: se dimensiona **el tamaño del sistema construido**, medido sobre el repositorio.

| Dato                             | Valor                                                                    | Implicancia                                                |
| -------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------- |
| Módulos de negocio               | 6 (más ejemplo, módulo de referencia)                                    | Un integrante por módulo; menos conflictos de merge        |
| Tablas                           | 28 en 6 schemas (27 del diseño + eventos_procesados)                     | Una instancia de Postgres alcanza sin particionado         |
| Enums nativos de Postgres        | 14                                                                       | Estados válidos garantizados por la base                   |
| Endpoints REST                   | 49, documentados en Swagger (/docs)                                      | Superficie de API por módulo                               |
| Eventos de dominio entre módulos | 6, con 7 suscriptores                                                    | Todo el acoplamiento entre módulos está en docs/eventos.md |
| Archivos de test unitario        | 71 (\*.spec.ts), 253 casos                                               | Dominio y casos de uso sin base de datos                   |
| Tests e2e / integración          | 5 e2e (IAM, Admisión, Enfermería, Facturación, app) y 1 de base de datos | Requieren Postgres migrado                                 |
| Pantallas web (Vue)              | 32 vistas (26 sin contar layouts) y 8 stores de Pinia                    | SPA por módulo con guardas por permiso                     |

### Supuestos

- Cada usuario tiene **un solo rol**; los permisos tienen formato modulo:accion (ADR-005).

- La validación de cobertura con la obra social es **simulada** con un adaptador falso detrás del puerto ValidadorDeCobertura.

- Los eventos viajan **en memoria**: si el proceso cae entre guardar y publicar, el evento se pierde. Se acepta como limitación del trabajo (ADR-004); la solución futura es un _outbox_ transaccional.

- La inmutabilidad de la historia clínica se logra **por diseño del repositorio** (no expone actualizar ni eliminar), no por permisos de la base (ADR-008).

- Hay un único entorno (local con Docker). El pipeline de CI valida cada pull request, pero no hay despliegue a producción.

- Los datos de salud se tratan como sensibles: solo accede quien tiene el permiso hce:leer, y el paciente solo ve su propia historia.

## 1. Arquitectura general y componentes

Una sola aplicación desplegable aloja seis módulos, y cada módulo es un _bounded context_ dueño de su schema de datos. Los módulos se comunican por los contratos de su carpeta public/ y por eventos de dominio, nunca leyendo las tablas de otro.

```mermaid
flowchart LR
    IAM[IAM]
    ADM[Admisión y Turnos]
    HCE[HCE]
    ENF[Enfermería]
    REC[Recursos y Camas]
    FAC[Facturación]
    BB[building-blocks<br/>Entity · AggregateRoot · EventBus · Clock · Prisma]

    ADM -- paciente-registrado --> HCE
    HCE -- prescripcion-creada --> ENF
    HCE -- evolucion-registrada --> FAC
    ENF -- medicacion-administrada --> REC
    ENF -- medicacion-administrada --> FAC
    REC -- paciente-internado / dado-de-alta --> FAC
    IAM -. guard de permisos .-> ADM & HCE & ENF & REC & FAC
    BB -.-> IAM & ADM & HCE & ENF & REC & FAC
```

_Arquitectura general: 6 módulos conectados por un bus de eventos._

Cada flecha pasa por el bus: el módulo que publica no sabe quién escucha. Facturación es el mayor consumidor y no publica nada; Admisión, HCE, Enfermería y Recursos publican eventos; Facturación solo escucha e IAM queda fuera del bus.

### Contenedores (C4 nivel 2)

| Contenedor            | Tecnología                                             | Responsabilidad                                                                          |
| --------------------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| Web SPA (apps/web)    | Vue 3 + TypeScript + Vite, Pinia, Vue Router 4, Axios  | Pantallas por módulo, guardas de ruta por permiso, interceptor que adjunta el JWT        |
| API (apps/api)        | NestJS 11, Node 24, TypeScript strict                  | Los 6 módulos, validación global de DTOs, filtro de errores de dominio, Swagger en /docs |
| PostgreSQL            | PostgreSQL 16 en Docker (puerto 5433 local)            | 6 schemas, migraciones versionadas con Prisma                                            |
| Obra social (externo) | Adaptador falso detrás del puerto ValidadorDeCobertura | Simula la validación de cobertura                                                        |

### Límites y protocolos entre módulos

- **Propiedad de datos:** un schema de Postgres por módulo y **ninguna clave foránea entre schemas**. Cuando un módulo apunta a otro guarda el uuid como referencia lógica (por ejemplo hce.historias_clinicas.paciente_id).

- **Superficie pública:** un módulo solo puede importar de otro lo que está en su carpeta public/ (eventos y contratos). Lo verifica pnpm arch en cada pull request.

- **Cambios de estado:** eventos de dominio publicados después de persistir, con @nestjs/event-emitter en el mismo proceso. Cada consumidor guarda el eventoId de origen para no procesar dos veces.

- **Hacia afuera:** REST/JSON con prefijo /api y Authorization: Bearer \<JWT\>. No hay gRPC ni broker de mensajes, porque entre módulos no hay red.

### Mapa de eventos

| Evento                             | Lo publica | Lo consume             | Efecto                                                        |
| ---------------------------------- | ---------- | ---------------------- | ------------------------------------------------------------- |
| admision.paciente-registrado       | Admisión   | HCE                    | Abre la historia clínica del paciente                         |
| hce.evolucion-registrada           | HCE        | Facturación            | Cargo de CONSULTA en la cuenta                                |
| hce.prescripcion-creada            | HCE        | Enfermería             | Genera las indicaciones programadas (solo si hay internación) |
| enfermeria.medicacion-administrada | Enfermería | Recursos y Facturación | Descuenta el insumo y agrega cargo de MEDICACION              |
| recursos.paciente-internado        | Recursos   | Facturación            | Abre la cuenta de INTERNACION                                 |
| recursos.paciente-dado-de-alta     | Recursos   | Facturación            | Cargo DIA_CAMA por días de estadía y cierra la cuenta         |

### Arquitectura interna por módulo

Los seis módulos comparten la misma anatomía (Package by Component con puertos y adaptadores), documentada en el módulo ejemplo:

| Carpeta         | Contenido                                                                                                           | Puede depender de                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| domain/         | Entidades, objetos de valor, errores de dominio y **puertos** (interfaces de repositorio con su token de inyección) | Solo building-blocks/domain; sin NestJS ni Prisma |
| application/    | Un caso de uso por carpeta (command/query + handler), más los handlers de eventos                                   | domain/ y puertos                                 |
| infrastructure/ | Repositorios Prisma y adaptadores externos; mapean fila a entidad                                                   | domain/                                           |
| api/            | Controllers y DTOs con class-validator; cero lógica                                                                 | application/                                      |
| public/         | Eventos y DTOs que otros módulos pueden importar                                                                    | domain/, application/                             |

El shared kernel building-blocks/ aporta lo genérico: Entity, AggregateRoot (acumula eventos), ValueObject, errores base (Conflicto, NoEncontrado, Prohibido...), los puertos Clock y EventBus, y el DomainErrorFilter que traduce errores de dominio a HTTP (400, 404, 409, 401, 403). No contiene nada de negocio.

Aplicar la misma anatomía a los seis módulos tiene un costo asumido: módulos simples como IAM tienen más archivos de los que harían falta. A cambio, cualquier integrante entiende cualquier módulo y los puertos permiten testear con repositorios en memoria.

### Frontend

La SPA está en apps/web: Pinia guarda el estado global (un store por módulo, más auth, theme y toast) y persiste token y usuario. Vue Router aplica una guarda beforeEach que exige sesión y, por ruta, los permisos de meta.permisos (el administrador pasa siempre). Axios agrega el JWT en cada request y, ante un 401, limpia la sesión y redirige a /login. El composable useApi encapsula estados de carga y error, y Vite hace proxy de /api y /docs hacia la API en desarrollo.

## 2. Diagramas de secuencia de escenarios clave

Los cuatro escenarios muestran el mismo patrón: el módulo dueño del dato lo guarda en su schema, publica un evento después de persistir y los otros módulos reaccionan sin que el emisor los conozca. Ningún módulo lee las tablas de otro en el camino normal.

### Secuencia 1 --- Registro de paciente y apertura de su historia clínica

```mermaid
sequenceDiagram
autonumber
actor R as Recepcionista
participant AD as Admisión (RegistrarPacienteHandler)
participant DA as BD admision
participant EV as EventBus en memoria
participant HC as HCE (AbrirHistoriaAlRegistrarPaciente)
participant DH as BD hce

R->>AD: POST /api/pacientes (requiere pacientes:registrar)
AD->>DA: INSERT paciente (UNIQUE tipo + número de documento)
AD->>EV: publicar admision.paciente-registrado {pacienteId}
EV->>HC: entregar evento (asíncrono)
HC->>DH: ¿existe historia con este origen_evento_id?
alt Ya existe (el evento llegó dos veces)
    DH-->>HC: historia existente
    HC-->>EV: devuelve la misma historia, no crea otra
else No existe
    HC->>DH: INSERT historia_clinica (UNIQUE paciente_id y origen_evento_id)
end
AD-->>R: 201 Created
```

La historia se abre sola cuando se registra el paciente. La idempotencia está en dos lugares: el caso de uso busca por origen_evento_id y por paciente_id, y la base tiene un índice UNIQUE sobre ambos.

### Secuencia 2 --- Evolución médica y cargo automático de consulta

```mermaid
sequenceDiagram
autonumber
actor M as Médico
participant API as HceController
participant UC as RegistrarEvolucionHandler
participant HI as HistoriaClinica (agregado)
participant DB as BD hce
participant EV as EventBus
participant FA as Facturación (AplicarCargoConsultaHandler)
participant DF as BD facturacion

M->>API: POST /api/pacientes/{id}/historia/evoluciones (JWT con hce:escribir)
API->>UC: RegistrarEvolucionCommand(pacienteId, medicoId del token, motivo, diagnóstico)
UC->>DB: buscar historia del paciente
UC->>HI: registrarEvolucion(...)
Note over HI: crea Evolución inmutable y registra el evento EvolucionRegistrada
UC->>DB: guardar (upsert que nunca modifica una evolución existente)
UC->>EV: publicar hce.evolucion-registrada
EV->>FA: entregar evento
FA->>DF: ¿ya hay un cargo con este origen_evento_id?
alt Evento ya procesado
    FA-->>EV: no hace nada
else Primera vez
    FA->>DF: buscar o abrir cuenta (INTERNACION si hay internación, si no CONSULTA)
    FA->>DF: INSERT cargo CONSULTA con la tarifa vigente
end
UC-->>API: { id }
API-->>M: 201 Created
```

El medicoId sale del token y no del cuerpo del request, así nadie puede firmar una evolución por otro médico. La evolución nunca se edita: una corrección es una nueva evolución (ADR-008).

### Secuencia 3 --- Prescripción con control de alergia

```mermaid
sequenceDiagram
autonumber
actor M as Médico
participant API as HceController
participant UC as CrearPrescripcionHandler
participant HI as HistoriaClinica (agregado)
participant EV as EventBus
participant EN as Enfermería (OnPrescripcionCreadaHandler)

M->>API: POST /api/pacientes/{id}/historia/prescripciones (requiere prescripciones:crear)
API->>UC: CrearPrescripcionCommand(medicamento, dosis, frecuenciaHoras, duracionDias, internacionId?)
UC->>HI: crearPrescripcion(...)
alt El medicamento coincide con una alergia registrada
    HI-->>UC: PacienteAlergicoAMedicamento
    UC-->>API: error de dominio
    API-->>M: 409 PACIENTE_ALERGICO, no se guarda nada
else Sin alergia
    Note over HI: crea Prescripción ACTIVA y registra PrescripcionCreada
    UC->>UC: guardar historia
    UC->>EV: publicar hce.prescripcion-creada
    EV->>EN: entregar evento
    alt La prescripción tiene internación
        EN->>EN: generar indicaciones programadas (UNIQUE prescripcion_id + programada_para)
    else Sin internación
        EN-->>EV: se omite, no hay a quién asignar enfermería
    end
    API-->>M: 201 Created
end
```

El control de alergias es una regla de dominio: vive en HistoriaClinica.crearPrescripcion, no en el controller ni en la base. La comparación ignora mayúsculas y acepta coincidencia parcial en cualquier sentido (por ejemplo, "amoxicilina 500 mg" contra "amoxicilina").

### Secuencia 4 --- Administración de medicación (cadena de tres módulos)

```mermaid
sequenceDiagram
autonumber
actor E as Enfermero
participant API as EnfermeriaController
participant UC as AdministrarMedicacionHandler
participant DE as BD enfermeria
participant EV as EventBus
participant RE as Recursos (DescontarInsumo)
participant FA as Facturación (AplicarCargoMedicacion)

E->>API: POST /api/enfermeria/indicaciones/{id}/administrar (requiere enfermeria:registrar)
API->>UC: AdministrarMedicacionCommand(indicacionId, usuario del token)
UC->>DE: buscar indicación
UC->>DE: ¿ya hay administración para esta indicación?
alt Ya administrada
    UC-->>API: MedicacionYaAdministrada
    API-->>E: 409
else Pendiente
    UC->>DE: indicación pasa a EJECUTADA e INSERT administración (UNIQUE indicacion_id)
    UC->>DE: INSERT nota de enfermería automática
    UC->>EV: publicar enfermeria.medicacion-administrada
    par Recursos
        EV->>RE: descontar stock del insumo asociado (idempotente por eventoId)
    and Facturación
        EV->>FA: cargo MEDICACION en la cuenta de internación
    end
    API-->>E: 201 Created
end
```

Una sola acción del enfermero dispara tres efectos en tres módulos sin que Enfermería conozca a Recursos ni a Facturación. El índice UNIQUE (indicacion_id) garantiza a nivel de base que una indicación se administra una sola vez, aunque dos enfermeros toquen el botón a la vez.

## 3. Modelo de datos y diseño de clases

Cada módulo tiene su schema y ninguna tabla tiene claves foráneas hacia otro schema. Las referencias entre módulos son uuid lógicos que garantizan los eventos y los casos de uso. Las entidades de dominio no son las tablas: cada repositorio Prisma mapea entre ambas.

### Schema iam y schema admision

```mermaid
erDiagram
    ROL ||--o{ USUARIO : tiene
    ROL ||--o{ ROL_PERMISO : incluye
    PERMISO ||--o{ ROL_PERMISO : otorgado
    USUARIO {
        uuid id PK
        text email UK
        text password_hash
        uuid rol_id FK
        boolean activo
    }
    ROL {
        uuid id PK
        text nombre UK
    }
    PERMISO {
        uuid id PK
        text codigo UK
    }
    PACIENTE ||--o{ TURNO : reserva
    PACIENTE ||--o{ TRIAJE : recibe
    MEDICO ||--o{ AGENDA : define
    MEDICO ||--o{ TURNO : atiende
    PACIENTE {
        uuid id PK
        uuid usuario_id UK
        enum tipo_documento
        varchar numero_documento
        text obra_social_codigo
    }
    MEDICO {
        uuid id PK
        uuid usuario_id UK
        text matricula UK
        text especialidad
    }
    TURNO {
        uuid id PK
        uuid paciente_id FK
        uuid medico_id FK
        timestamptz inicio
        timestamptz fin
        enum estado
    }
    TRIAJE {
        uuid id PK
        uuid paciente_id FK
        enum nivel
        enum estado
        timestamptz llegada_en
    }
    AGENDA {
        uuid id PK
        uuid medico_id FK
        smallint dia_semana
        time hora_inicio
        time hora_fin
    }
```

### Schema hce

```mermaid
erDiagram
    HISTORIA_CLINICA ||--o{ EVOLUCION : contiene
    HISTORIA_CLINICA ||--o{ ALERGIA : registra
    HISTORIA_CLINICA ||--o{ ANTECEDENTE_FAMILIAR : registra
    HISTORIA_CLINICA ||--o{ PRESCRIPCION : contiene
    HISTORIA_CLINICA ||--o{ ESTUDIO : contiene
    EVOLUCION |o--o{ PRESCRIPCION : origina
    HISTORIA_CLINICA {
        uuid id PK
        uuid paciente_id UK "ref logica a admision.pacientes"
        uuid origen_evento_id UK
        timestamptz created_at
    }
    EVOLUCION {
        uuid id PK
        uuid historia_id FK
        uuid turno_id "ref logica"
        uuid internacion_id "ref logica"
        uuid medico_id
        text motivo
        text diagnostico
        text tratamiento
        timestamptz registrado_en
    }
    ALERGIA {
        uuid id PK
        uuid historia_id FK
        text sustancia "UNIQUE con historia_id"
        enum severidad "LEVE, MODERADA, GRAVE"
    }
    ANTECEDENTE_FAMILIAR {
        uuid id PK
        uuid historia_id FK
        text parentesco
        text condicion
    }
    PRESCRIPCION {
        uuid id PK
        uuid historia_id FK
        uuid evolucion_id FK
        text medicamento
        text dosis
        smallint frecuencia_horas
        smallint duracion_dias
        enum estado "ACTIVA, SUSPENDIDA, FINALIZADA"
    }
    ESTUDIO {
        uuid id PK
        uuid historia_id FK
        enum tipo "LABORATORIO, IMAGEN, OTRO"
        text descripcion
        text resultado
        date fecha
    }
```

### Schemas enfermeria, recursos y facturacion

```mermaid
erDiagram
    INDICACION ||--o| ADMINISTRACION_MEDICACION : ejecuta
    INDICACION {
        uuid id PK
        uuid internacion_id "ref logica"
        uuid prescripcion_id "ref logica a hce"
        timestamptz programada_para
        enum estado "PENDIENTE, EJECUTADA, OMITIDA"
    }
    ADMINISTRACION_MEDICACION {
        uuid id PK
        uuid indicacion_id UK
        text medicamento
        timestamptz administrada_en
    }
    SIGNOS_VITALES {
        uuid id PK
        uuid paciente_id "ref logica"
        numeric temperatura
        smallint saturacion_o2
    }
    NOTA_ENFERMERIA {
        uuid id PK
        uuid paciente_id "ref logica"
        text texto
    }
    HABITACION ||--o{ CAMA : contiene
    CAMA ||--o{ INTERNACION : aloja
    CAMA {
        uuid id PK
        text codigo UK
        enum estado "LIBRE, OCUPADA, EN_LIMPIEZA, BLOQUEADA"
    }
    INTERNACION {
        uuid id PK
        uuid paciente_id "ref logica"
        uuid cama_id FK
        enum estado "ACTIVA, ALTA"
    }
    INSUMO {
        uuid id PK
        text codigo UK
        int stock_actual
        int stock_minimo
    }
    CUENTA ||--o{ CARGO : acumula
    CUENTA {
        uuid id PK
        uuid paciente_id "ref logica"
        enum tipo "CONSULTA, INTERNACION"
        uuid referencia_id
        enum estado "ABIERTA, CERRADA"
    }
    CARGO {
        uuid id PK
        uuid cuenta_id FK
        enum concepto "CONSULTA, MEDICACION, DIA_CAMA"
        numeric monto_total
        uuid origen_evento_id UK
    }
    OBRA_SOCIAL {
        uuid id PK
        text codigo UK
        numeric porcentaje_cobertura
    }
```

En Facturación, cuenta no tiene clave foránea a obra_social: el porcentaje de cobertura se copia a la cuenta cuando se abre, y el paciente guarda el obra_social_codigo como referencia lógica. La tabla eventos_procesados (schema recursos) guarda los eventoId ya consumidos y no se dibuja.

### Dónde se hace cumplir cada regla de negocio

| Regla                                                  | Dominio (código)                                                                                                | Base de datos                                                         |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Una historia por paciente                              | AbrirHistoriaHandler busca por paciente antes de crear                                                          | UNIQUE (paciente_id)                                                  |
| Evoluciones y antecedentes inmutables                  | El puerto HistoriaClinicaRepository no expone actualizar ni eliminar; el test inmutabilidad.spec.ts lo verifica | Solo existe registrado_en, sin updated_at                             |
| No prescribir a un alérgico                            | HistoriaClinica.crearPrescripcion lanza PacienteAlergicoAMedicamento                                            | ---                                                                   |
| Permiso para leer o escribir                           | Decorador @RequierePermiso y guard global                                                                       | Matriz rol por permiso en iam.roles_permisos                          |
| Un médico no tiene dos turnos a la misma hora          | Turno y casos de uso de Admisión                                                                                | Índice único parcial (medico_id, inicio) WHERE estado = \'RESERVADO\' |
| Un paciente o una cama con una sola internación activa | InternarPacienteHandler                                                                                         | Índices únicos parciales WHERE estado = \'ACTIVA\'                    |
| Una indicación se administra una vez                   | AdministrarMedicacionHandler                                                                                    | UNIQUE (indicacion_id)                                                |
| Un evento no duplica un cargo                          | AplicarCargoConsultaHandler                                                                                     | UNIQUE (origen_evento_id) en cargos                                   |
| Stock no negativo                                      | Insumo.descontar                                                                                                | CHECK (stock_actual \>= 0)                                            |
| Signos vitales en rango                                | SignosVitales                                                                                                   | CHECK en temperatura (30 a 45) y saturación (50 a 100)                |
| Email de usuario único, sin distinguir mayúsculas      | RegistrarUsuarioHandler lanza EmailYaRegistrado                                                                 | UNIQUE (email) en iam.usuarios                                        |
| Siempre queda un administrador activo                  | AsignarRolHandler lanza UltimoAdministrador                                                                     | ---                                                                   |
| Un paciente se identifica por su documento             | RegistrarPacienteHandler lanza PacienteYaExiste                                                                 | UNIQUE (tipo_documento, numero_documento)                             |
| Una cama solo cambia a estados permitidos              | Cama.cambiarEstado lanza TransicionDeCamaInvalida                                                               | ---                                                                   |
| Una cuenta cerrada no admite más cargos                | Cuenta.agregarCargo lanza CuentaYaCerrada                                                                       | ---                                                                   |

### Diagrama de clases: núcleo compartido y un agregado por módulo

```mermaid
classDiagram
    class Entity
    class AggregateRoot {
        #registrarEvento(evento)
    }
    class Usuario {
        +cambiarRol(rol)
        +desactivar()
    }
    class Paciente {
        +crear(datos, ahora)
    }
    class Turno {
        +crear(datos, ahora)
        +cancelar(ahora)
        +atender(ahora)
    }
    class HistoriaClinica {
        +registrarAlergia()
        +registrarEvolucion()
        +crearPrescripcion()
    }
    class Indicacion {
        +administrar()
        +omitir(motivo, omitidaEn)
    }
    class Internacion {
        +darDeAlta(egresoEn)
    }
    class Cama {
        +cambiarEstado(nuevoEstado)
    }
    class Insumo {
        +ingresar(cantidad)
        +descontar(cantidad)
    }
    class Cuenta {
        +agregarCargo(cargo)
        +aplicarCobertura(porcentaje)
        +cerrar()
    }
    Entity <|-- AggregateRoot
    AggregateRoot <|-- Usuario
    AggregateRoot <|-- Paciente
    AggregateRoot <|-- Turno
    AggregateRoot <|-- HistoriaClinica
    AggregateRoot <|-- Indicacion
    AggregateRoot <|-- Internacion
    AggregateRoot <|-- Cama
    AggregateRoot <|-- Insumo
    AggregateRoot <|-- Cuenta
    Paciente ..> PacienteRegistrado : registra
    HistoriaClinica ..> EvolucionRegistrada : registra
    HistoriaClinica ..> PrescripcionCreada : registra
    Indicacion ..> MedicacionAdministrada : registra
    Internacion ..> PacienteInternado : registra
    Internacion ..> PacienteDadoDeAlta : registra
```

Los seis módulos comparten la misma estructura: cada agregado raíz hereda de AggregateRoot (building-blocks), aplica sus reglas en métodos propios y acumula sus eventos con registrarEvento. Solo Paciente, HistoriaClinica, Indicacion e Internacion registran eventos; Usuario, Turno, Cama, Insumo y Cuenta no publican nada. Los handlers cargan el agregado por su puerto, llaman al método de dominio, guardan y recién entonces publican en el bus.

| Módulo            | Agregados y entidades                                                  | Casos de uso (ejemplos)                                                                                        | Eventos                                                                                           |
| ----------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| IAM               | Usuario, Rol                                                           | RegistrarUsuario, IniciarSesion, AsignarRol, ListarUsuarios                                                    | No publica ni escucha                                                                             |
| Admisión y Turnos | Paciente, Turno, Médico, AgendaMedico, Triaje                          | RegistrarPaciente, ReservarTurno, CancelarTurno, DefinirAgenda, RegistrarTriaje, ObtenerColaGuardia            | Publica admision.paciente-registrado                                                              |
| HCE               | HistoriaClinica y sus evoluciones, alergias, prescripciones y estudios | AbrirHistoria, RegistrarEvolucion, CrearPrescripcion, RegistrarAlergia, ConsultarHistoria                      | Publica evolucion-registrada y prescripcion-creada; escucha paciente-registrado                   |
| Enfermería        | Indicacion, SignosVitales, NotaEnfermeria, AdministracionMedicacion    | GenerarIndicaciones, AdministrarMedicacion, OmitirIndicacion, RegistrarSignosVitales                           | Publica medicacion-administrada; escucha prescripcion-creada                                      |
| Recursos y Camas  | Internacion, Cama, Insumo, Habitacion                                  | InternarPaciente, DarDeAlta, CambiarEstadoCama, RegistrarIngresoInsumo, DescontarInsumoEvento                  | Publica paciente-internado y paciente-dado-de-alta; escucha medicacion-administrada               |
| Facturación       | Cuenta, Cargo, ObraSocial, Tarifa                                      | AplicarCargoConsulta, AplicarCargoMedicacion, AbrirCuentaInternacion, CerrarCuenta, ValidarCobertura, reportes | Escucha evolucion-registrada, medicacion-administrada, paciente-internado y paciente-dado-de-alta |

### Principios SOLID aplicados

| Principio                           | Dónde se ve                                                                                                                                                                | Qué pasaría sin él                                                           |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| **S** --- una razón de cambio       | Un handler por caso de uso (ReservarTurnoHandler, DarDeAltaHandler, AplicarCargoConsultaHandler); las reglas viven en los agregados, no en controllers ni repositorios     | Un controller con reglas, SQL y eventos mezclados                            |
| **O** --- abierto a extensión       | Un evento nuevo se suma con un @OnEvent en el módulo interesado, sin tocar al emisor (Facturación escucha a Enfermería y a Recursos sin que lo conozcan)                   | Cada consumidor nuevo obligaría a editar el código del emisor                |
| **L** --- sustitución               | UsuarioRepositoryPrisma y el repositorio en memoria de IAM (igual en los demás módulos) cumplen el mismo contrato y los tests corren con cualquiera                        | Tests que solo funcionan contra Postgres                                     |
| **I** --- interfaces chicas         | Clock, EventBus y el repositorio son puertos separados; cada handler recibe solo los que usa                                                                               | Una interfaz \"Gateway\" gigante que obliga a simular métodos que no se usan |
| **D** --- inversión de dependencias | Los handlers dependen de interfaces del dominio (tokens como USUARIO_REPOSITORY, TURNO_REPOSITORY o CUENTA_REPOSITORY); Prisma se enchufa en el módulo de Nest de cada uno | Núcleo atado a PostgreSQL y al reloj real                                    |

### Patrones de diseño

| Patrón                              | Clases                                                                                                          | Problema que resuelve                                            |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Aggregate Root                      | Usuario, Paciente, HistoriaClinica, Indicacion, Internacion, Cuenta                                             | Un solo punto de entrada que protege las reglas de cada agregado |
| Repository                          | Un repositorio por agregado (UsuarioRepository, TurnoRepository, CuentaRepository, etc.) y sus implementaciones | Aislar el dominio de SQL y de Prisma                             |
| Adapter (puertos y adaptadores)     | Los repositorios Prisma de cada módulo, EventEmitterEventBus, SystemClock                                       | Conectar el núcleo con la base, los eventos y el reloj           |
| Domain Event                        | PacienteRegistrado, EvolucionRegistrada, MedicacionAdministrada, PacienteInternado                              | Notificar a otros módulos sin acoplarlos                         |
| Command / Handler                   | ReservarTurnoCommand, InternarPacienteCommand y sus handlers                                                    | Un caso de uso por operación, fácil de testear                   |
| Factory method                      | Cuenta.abrir, Turno.crear y los reconstituir de cada agregado                                                   | Separar crear una entidad nueva de rehidratarla desde la base    |
| Inyección de dependencias por token | USUARIO_REPOSITORY, CUENTA_REPOSITORY, CLOCK, EVENT_BUS                                                         | Reemplazar infraestructura por dobles de test                    |

## 4. Decisiones de arquitectura (ADRs)

Las decisiones viven en docs/adr/ con el formato de la cátedra: contexto, decisión, alternativas y consecuencias. Una decisión por archivo; si cambia, se escribe un ADR nuevo que reemplaza al anterior y el viejo no se edita. Abajo se desarrollan los cuatro que más condicionan el diseño (002, 003, 004 y 008) y al final hay un resumen de todos.

### ADR-002 --- Topología: monolito modular con Package by Component

**Contexto.** La consigna define seis módulos con responsabilidades claras. Seis personas trabajan en paralelo durante unas diez semanas, con un solo entorno local y sin DevOps dedicado. Las guías de la materia recomiendan Package by Component sobre Package by Layer y advierten sobre la erosión arquitectónica.

**Decisión.** Un solo proceso (API NestJS) y una sola base de datos, organizados en seis módulos independientes bajo src/modules/\<modulo\>/, cada uno con domain / application / infrastructure / api / public. Un módulo solo importa de otro lo que está en public/, y dependency-cruiser lo verifica en el CI.

**Alternativas consideradas.**

| Criterio                   | Microservicios (6 servicios)                                                         | Monolito por capas                                        | Monolito modular (elegido)                                    |
| -------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------------------- | ------------------------------------------------------------- |
| Equipo de 6 en paralelo    | 6 repos o pipelines, red entre servicios, infraestructura que no aporta a la materia | Todos tocan las mismas carpetas de capa: choques de merge | Cada integrante es dueño de una carpeta                       |
| Consistencia entre módulos | Eventual por fuerza                                                                  | Inmediata, pero sin límites                               | Eventos en memoria; el flujo es simple de seguir y de testear |
| Levantar y demostrar       | Varios procesos y bases                                                              | Un proceso                                                | Un proceso y una base con Docker                              |
| Disciplina de límites      | Por construcción (red)                                                               | Ninguna: la erosión es segura con seis personas           | Reglas automáticas en el CI                                   |
| Aislamiento de fallas      | Alto                                                                                 | Nulo                                                      | Bajo: un bug no controlado afecta a todos los módulos         |

**Consecuencias.**

- Cada módulo es autocontenido: si algún día se extrae a un servicio, su carpeta ya tiene sus puertos y sus eventos.

- Se acepta menor aislamiento de fallas que en microservicios.

- La disciplina de límites depende de que el CI esté verde: una regla ignorada es un límite roto (ver los puntos débiles en la sección 6).

- _Disparadores para revisar este ADR_ (propuestos, a ajustar con el equipo): un módulo con un perfil de carga muy distinto al resto, un equipo mucho más grande trabajando en paralelo, o despliegues que se bloquean entre equipos.

### ADR-003 --- PostgreSQL + Prisma, un schema por módulo, sin claves foráneas entre módulos

**Contexto.** Los datos del HIS son relacionales y la historia clínica exige integridad e inmutabilidad. El equipo trabaja en TypeScript y necesita migraciones versionadas.

**Decisión.** PostgreSQL 16 como única base y Prisma 6 como ORM. Cada módulo tiene su schema (iam, admision, hce, enfermeria, recursos, facturacion) y las referencias a otro módulo se guardan como uuid lógico. Las entidades de dominio no son los modelos de Prisma: cada repositorio mapea entre ambos.

| Alternativa                                   | Por qué no                                                                                |
| --------------------------------------------- | ----------------------------------------------------------------------------------------- |
| PostgreSQL + TypeORM                          | Tienta a usar la entidad del ORM como entidad de dominio                                  |
| MongoDB                                       | Se pierde integridad referencial dentro de cada módulo, y la historia clínica la necesita |
| Un solo schema con claves foráneas entre todo | Acopla los módulos en la base y hace imposible extraer uno                                |

**Consecuencias.**

- Los repositorios tienen mappers dominio a fila: es más código, pero el dominio queda libre de Prisma.

- Lo que Prisma no expresa (índices únicos parciales y CHECK) vive en SQL manual dentro de la migración init.

- El email de usuarios se guarda normalizado en minúsculas desde el dominio, sin usar citext.

- Hay un solo usuario de conexión a la base: la separación entre schemas es lógica y no se refuerza con permisos de base por módulo.

### ADR-004 --- Comunicación entre módulos por eventos en memoria

**Contexto.** Facturación necesita enterarse de consultas, medicaciones e internaciones; Enfermería, de las prescripciones; HCE, de los pacientes nuevos. Hacerlo con llamadas directas acoplaría los módulos y violaría el aislamiento del ADR-002.

**Decisión.** Los agregados registran eventos de dominio y el caso de uso los publica por el puerto EventBus después de persistir. La implementación usa @nestjs/event-emitter y los consumidores se suscriben con @OnEvent(\'\<modulo\>.\<evento\>\') en su capa application. Cada consumidor guarda el eventoId de origen para ser idempotente.

| Alternativa                     | Pros                                    | Contras                                                         |
| ------------------------------- | --------------------------------------- | --------------------------------------------------------------- |
| Eventos en memoria (elegida)    | Cero infraestructura, simple de testear | Si el proceso cae entre guardar y publicar, el evento se pierde |
| Llamadas directas entre módulos | Obvio de seguir                         | Acoplamiento: Facturación conocería a todos los módulos         |
| Cola externa (RabbitMQ)         | Durable y desacoplado                   | Infraestructura extra, sobreingeniería para el alcance          |

**Consecuencias.** La pérdida de eventos ante una caída se acepta como limitación conocida; un _outbox_ transaccional queda como extensión. Como el bus usa emitAsync dentro del mismo request, un consumidor que falla propaga el error al emisor después de que el dato ya se guardó: el sistema no tiene una transacción que abarque ambos módulos.

### ADR-008 --- Registros clínicos append-only (HCE y Enfermería)

**Contexto.** La consigna dice que la historia clínica es centralizada e inmutable. Hay que decidir cómo se garantiza en el código y en la base.

**Decisión.** Las evoluciones y los antecedentes familiares de HCE, y los signos vitales, administraciones de medicación y notas de Enfermería, son append-only: se insertan y nunca se modifican ni se borran. Se garantiza porque el puerto del repositorio no expone métodos actualizar ni eliminar para esas entidades, y un test lo verifica por reflexión. Una corrección se expresa como una entrada nueva.

| Alternativa                                 | Pros                                               | Contras                                                      |
| ------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------ |
| Append-only por diseño del puerto (elegida) | Simple, sin infraestructura, verificable con tests | Un acceso directo a la base podría editar (fuera de alcance) |
| Event Sourcing                              | Inmutabilidad total y auditoría completa           | Complejidad alta para un trabajo final                       |
| Borrado lógico (soft delete)                | Reversible                                         | No es inmutabilidad: el dato se puede cambiar                |

**Consecuencias.** Las tablas inmutables solo tienen registrado_en, sin updated_at. Un rol de base sin UPDATE ni DELETE sobre esas tablas queda como extensión futura. Las prescripciones (estado) y los estudios (resultado) sí admiten actualizar un campo, y eso es deliberado: no son parte del registro clínico inmutable.

### Resumen de todos los ADR

| ADR | Decisión                                                                                                           | Estado en el repositorio  |
| --- | ------------------------------------------------------------------------------------------------------------------ | ------------------------- |
| 000 | Registrar las decisiones con ADRs                                                                                  | Aceptado                  |
| 001 | TypeScript + NestJS 11 como stack backend (módulos, inyección de dependencias y Swagger nativos)                   | Propuesto                 |
| 002 | Monolito modular con Package by Component                                                                          | Propuesto                 |
| 003 | PostgreSQL + Prisma, un schema por módulo                                                                          | Propuesto                 |
| 004 | Eventos en memoria entre módulos                                                                                   | Propuesto                 |
| 005 | JWT propio emitido por IAM, un rol por usuario, permisos modulo:accion, passwords con bcrypt                       | Propuesto                 |
| 006 | Frontend con pantallas mínimas por módulo. El ADR dice React, pero la implementación es Vue 3 + Pinia + Vue Router | Propuesto, desactualizado |
| 007 | GitHub Flow + GitHub Actions (rama corta por tarea, PR con aprobación y CI verde, squash merge)                    | Propuesto                 |
| 008 | Historia clínica append-only                                                                                       | Propuesto                 |

## 5. Seguridad, observabilidad, testing y calidad

En un sistema que guarda datos de salud, la seguridad se resuelve en el borde (guard global) y en el dominio (reglas de quién ve qué); la calidad se sostiene con tests y con reglas automáticas de arquitectura que corren en cada pull request.

### Autenticación y autorización (IAM)

- **Login:** POST /api/auth/login devuelve un JWT firmado con JWT_SECRET, con sub, rol y permisos como claims. Dura lo que indique JWT_EXPIRES_IN (8 h por defecto). No hay refresh token: al expirar, el usuario vuelve a loguearse.

- **Guard global:** PermisosGuard está registrado como APP_GUARD, así que toda la API exige token salvo los endpoints marcados con @Publico() (/api/health, /api/auth/login y el módulo ejemplo). Sin token válido responde 401 TOKEN_INVALIDO; con token pero sin el permiso del endpoint, 403 PERMISO_FALTANTE.

- **Contraseñas:** bcryptjs con costo 10, detrás del puerto PasswordHasher. Nunca se guardan ni se loguean en texto plano.

- **Un rol por usuario,** cinco roles y 20 permisos con formato modulo:accion. La matriz vive en permisos.ts (fuente de verdad), se carga por seed en iam.permisos y iam.roles_permisos, y se documenta en docs/iam-permisos.md.

- **Permisos con dueño (\"propio\"):** el paciente tiene hce:leer, pero el caso de uso ConsultarHistoriaHandler rechaza con 403 HCE_ACCESO_PROHIBIDO si pide la historia de otro paciente.

Permisos de cada rol (resumen):

| Rol           | Cantidad | En HCE                                | Otros permisos relevantes                                          |
| ------------- | -------- | ------------------------------------- | ------------------------------------------------------------------ |
| Administrador | 15       | Ninguno (no ve datos clínicos)        | Usuarios, pacientes, turnos, camas, insumos, facturación, reportes |
| Médico        | 10       | Leer, escribir y crear prescripciones | Agenda, guardia, internaciones, leer enfermería                    |
| Enfermero     | 8        | Solo leer                             | Registrar y leer enfermería, triaje, gestionar camas               |
| Recepcionista | 10       | Ninguno                               | Registrar pacientes, turnos, cobertura, facturación                |
| Paciente      | 5        | Leer (solo la propia)                 | Reservar y cancelar sus turnos, ver su facturación                 |

Que el administrador no tenga permisos sobre la historia clínica es una decisión de privacidad: quien gestiona usuarios y reportes no necesita ver diagnósticos.

### Observabilidad (alcance real y propuesta)

La observabilidad avanzada quedó fuera de alcance (ROADMAP, sección 10). Hoy el sistema ofrece:

- GET /api/health para verificar que la API responde.

- Logs con el Logger de NestJS en el bus de eventos (nivel debug por evento) y en los handlers (log, warn).

- Errores de dominio con formato uniforme { statusCode, tipo, codigo, mensaje }, gracias al DomainErrorFilter.

- Swagger en /docs, con el contrato de los 49 endpoints.

Propuesta de evolución, **no implementada**:

| Señal      | Métrica                                                | Para qué                                                                           |
| ---------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| Latencia   | Histograma por endpoint (p95 y p99)                    | Detectar consultas lentas, por ejemplo la historia completa con todos sus detalles |
| Errores    | Proporción de 5xx; los 4xx de reglas de negocio aparte | Los 409 y 403 son comportamiento esperado, no fallas                               |
| Eventos    | Consumidores que fallan (hoy solo se ve en el log)     | Un evento perdido deja una consulta sin cargo o una prescripción sin indicaciones  |
| Saturación | Conexiones usadas del pool de Prisma                   | Anticipar timeouts                                                                 |
| Negocio    | Cargos de CONSULTA creados por evolución registrada    | Si el cociente cae, la cadena HCE a Facturación está rota aunque todo responda 200 |

### Estrategia de testing

| Nivel                              | Herramienta                              | Qué cubre                                                                      | Dónde                               |
| ---------------------------------- | ---------------------------------------- | ------------------------------------------------------------------------------ | ----------------------------------- |
| Unitario de dominio y casos de uso | Jest + ts-jest                           | 71 archivos \*.spec.ts junto al código; sin base de datos ni red               | src/modules/\*/domain y application |
| Integración y e2e                  | Jest + supertest contra Postgres migrado | 5 specs e2e (app, IAM, Admisión, Enfermería, Facturación) y 1 de base de datos | apps/api/test/                      |
| Arquitectura                       | dependency-cruiser (pnpm arch)           | Reglas de dependencia entre capas y módulos                                    | .dependency-cruiser.cjs             |

Los dobles de prueba son repositorios en memoria (carpeta testing/ o infrastructure/ de cada módulo), RelojFijo para controlar la hora y EventBusEnMemoria para verificar qué eventos se publicaron.

Casos representativos de cada módulo (un spec por caso de uso):

| Módulo           | Spec                                                     | Regla que verifica                                                                                                                           | Dobles                                          |
| ---------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| IAM              | registrar-usuario.handler.spec                           | Crea el usuario con la contraseña hasheada; falla con email repetido (aunque cambie mayúsculas), con password débil o con un rol inexistente | Repos en memoria, hasher falso                  |
| IAM              | asignar-rol.handler.spec                                 | No deja quitar el rol al último administrador activo                                                                                         | Repos en memoria                                |
| IAM              | iniciar-sesion.handler.spec                              | El token trae rol y permisos; rechaza al usuario desactivado                                                                                 | Repos en memoria, tokens falsos                 |
| Admisión         | reservar-turno.handler.spec                              | Reserva dentro de la agenda; falla fuera del horario o con la franja ya ocupada                                                              | Repos en memoria, reloj fijo                    |
| HCE              | hce-casos-de-uso.spec, inmutabilidad.spec                | Abre la historia sin duplicarla, bloquea la prescripción por alergia, y el repositorio no expone actualizar ni eliminar                      | Repo en memoria, bus y reloj falsos             |
| Enfermería       | administrar-medicacion.handler.spec                      | Administra, actualiza la indicación y emite MedicacionAdministrada; falla si no está PENDIENTE o ya fue administrada                         | Repos en memoria, bus falso                     |
| Recursos y Camas | internar-paciente.handler.spec, dar-de-alta.handler.spec | Interna en cama libre y publica PacienteInternado; falla con CamaNoLibre o PacienteYaInternado; el alta deja la cama EN_LIMPIEZA             | Repos en memoria, bus falso                     |
| Recursos y Camas | descontar-insumo-evento.handler.spec                     | Descuenta stock al administrar, es idempotente y no deja el stock negativo                                                                   | Repos en memoria, eventos procesados en memoria |
| Facturación      | cuenta.spec, aplicar-cargo-consulta.handler.spec         | Rechaza cargos duplicados por origen_evento_id y cargos en cuenta cerrada; el mismo evento dos veces no duplica                              | Repos en memoria, reloj fijo                    |

### Reglas de arquitectura (funciones de aptitud)

pnpm arch corre dependency-cruiser y rompe el build si se viola una regla:

| Regla                                  | Falla si...                                                  | Severidad   |
| -------------------------------------- | ------------------------------------------------------------ | ----------- |
| domain-no-depende-de-capas-externas    | el dominio importa application, infrastructure o api         | error       |
| domain-sin-frameworks                  | el dominio importa NestJS, Prisma, class-validator o express | error       |
| application-no-depende-de-infra-ni-api | un caso de uso importa un adaptador o un controller          | error       |
| nucleo-no-usa-prisma                   | domain o application importan PrismaService                  | error       |
| api-no-depende-de-infraestructura      | un controller toca un repositorio                            | error       |
| aislamiento-entre-modulos              | un módulo importa algo de otro fuera de public/              | error       |
| building-blocks-no-conoce-modulos      | el shared kernel importa un módulo                           | error       |
| sin-ciclos                             | hay dependencias circulares                                  | error       |
| sin-huerfanos                          | un archivo no lo importa nadie                               | advertencia |

**Estado verificado el 13/11/2026:** pnpm arch analiza 329 módulos y reporta **4 violaciones de nucleo-no-usa-prisma**: ConsultarHistoriaHandler (HCE) y tres handlers de eventos de Facturación importan PrismaService desde application. Las demás reglas pasan. La corrección es definir un puerto de lectura en domain/ y su adaptador en infrastructure/.

### Calidad y CI/CD

El workflow .github/workflows/ci.yml corre en cada pull request y en cada push a main, con un servicio postgres:16-alpine, un límite de 15 minutos y cancelación de ejecuciones viejas de la misma rama:

1.  Instalar dependencias con el lockfile congelado (Node según .nvmrc, pnpm 9).

2.  Formato (prettier \--check), lint (ESLint) y typecheck.

3.  Tests unitarios.

4.  Reglas de arquitectura (pnpm arch).

5.  Migraciones (prisma migrate deploy) y seed de roles, permisos, admin y catálogos.

6.  Tests de integración y e2e.

7.  Build de la API y de la web.

El flujo de trabajo es **GitHub Flow** (ADR-007): main protegida, una rama corta por tarea (feat/ADM-04-reservar-turno), commits convencionales, pull request con la plantilla del repo, una aprobación de otro integrante (nadie revisa su propio módulo) y _squash merge_. ESLint prohíbe any y advierte sobre funciones de más de 40 líneas o 3 parámetros.

## 6. Guía para la defensa oral {#guía-para-la-defensa-oral}

La defensa verifica que el equipo entiende lo que entrega. Estas son las preguntas más probables, con la respuesta corta que sostiene el diseño. Cada integrante debería poder responder cualquiera.

| Pregunta probable                                                  | Respuesta corta                                                                                                                                                                                                                                                                                       |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ¿Por qué un monolito modular y no microservicios?                  | Somos seis personas, un entorno y sin DevOps. Los límites entre módulos (schema propio, public/, eventos) dan la independencia que pide la consigna sin pagar red, seis despliegues ni consistencia eventual. Si hiciera falta, cada módulo ya tiene sus puertos y eventos para extraerse (ADR-002).  |
| ¿Cómo evitan que el monolito se vuelva un enredo?                  | dependency-cruiser corre en el CI y falla si un módulo importa algo de otro fuera de public/, si el dominio importa un framework o si hay ciclos.                                                                                                                                                     |
| ¿Cómo garantizan que la historia clínica es inmutable?             | El puerto HistoriaClinicaRepository no tiene actualizar ni eliminar para evoluciones y antecedentes, y un test lo verifica por reflexión. Una corrección es una evolución nueva. El límite: alguien con acceso directo a la base podría editar; un rol sin UPDATE es la extensión prevista (ADR-008). |
| ¿Qué pasa cuando enfermería administra una medicación?             | AdministrarMedicacionHandler exige que la indicación esté PENDIENTE, registra la administración (una sola por indicación, UNIQUE) y publica medicacion-administrada. Recursos descuenta el insumo y Facturación agrega el cargo, cada uno por su cuenta.                                              |
| ¿Cómo se evita que un médico tenga dos turnos a la misma hora?     | ReservarTurnoHandler valida que el horario esté dentro de la agenda del médico y que la franja no esté ocupada. La base lo refuerza con un índice único parcial sobre (medico_id, inicio) para los turnos RESERVADO.                                                                                  |
| ¿Por qué los módulos publican eventos en vez de llamarse entre sí? | Porque el emisor no debe conocer a sus consumidores. HCE registra evolucion-registrada y Facturación genera el cargo; Recursos publica paciente-internado y Facturación abre la cuenta. Se pueden sumar consumidores sin tocar al emisor.                                                             |
| ¿Qué pasa si el mismo evento llega dos veces?                      | No duplica: los cargos tienen UNIQUE (origen_evento_id), las historias también, y Recursos guarda los eventoId consumidos en eventos_procesados.                                                                                                                                                      |
| ¿Y si falla un consumidor de eventos?                              | Los eventos son en memoria y se publican después de guardar. Si el consumidor falla, el error vuelve al emisor aunque el dato ya está guardado. Es una limitación aceptada (ADR-004); la solución es un _outbox_ transaccional.                                                                       |
| ¿Cómo protegen los datos de salud?                                 | Guard global: sin token, 401; sin el permiso, 403. Solo médico, enfermero y paciente tienen hce:leer; el administrador no. Escribir exige hce:escribir, que solo tiene el médico, y el medicoId sale del token.                                                                                       |
| ¿Por qué un schema por módulo y sin claves foráneas entre ellos?   | Para que ningún módulo dependa de las tablas de otro. Las referencias son uuid lógicos que mantienen los eventos, y un módulo puede separarse sin romper claves (ADR-003).                                                                                                                            |
| ¿Dónde aplican SOLID?                                              | D: los handlers dependen de puertos (USUARIO_REPOSITORY, CUENTA_REPOSITORY, CLOCK, EVENT_BUS) y Prisma se enchufa en el módulo. S: un handler por caso de uso. O: un consumidor nuevo se suma con @OnEvent sin editar al emisor.                                                                      |
| ¿Cómo testean sin base de datos?                                   | Repositorios en memoria, RelojFijo y EventBusEnMemoria. Los specs de los handlers de los seis módulos corren sin Postgres.                                                                                                                                                                            |
| ¿Cuándo pasarían a microservicios?                                 | Cuando un módulo tenga un perfil de carga muy distinto, el equipo crezca mucho o los despliegues se bloqueen entre equipos. La extracción se apoya en los puertos y eventos que ya existen.                                                                                                           |
| ¿Cómo evitan internar a dos pacientes en la misma cama?            | InternarPacienteHandler exige que la cama esté LIBRE (CamaNoLibre) y que el paciente no tenga otra internación activa (PacienteYaInternado). La base lo refuerza con índices únicos parciales sobre las internaciones ACTIVA, por paciente y por cama.                                                |
| ¿Cómo se calcula lo que paga el paciente en Facturación?           | La Cuenta suma sus cargos (total bruto), aplica el porcentaje de cobertura de la obra social (descuento) y calcula el total a pagar. Cuando se cierra, ya no admite más cargos (CuentaYaCerrada).                                                                                                     |

### Cumplimiento de los criterios de evaluación

| Criterio                                  | Cómo se cumple                                                                                                                               | Dónde verlo                       |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| Proyecto NestJS (orden, módulos, nombres) | Un módulo de Nest por dominio con anatomía uniforme; dominio en español y término técnico en inglés; composición sin lógica en app.module.ts | apps/api/src/modules/             |
| Interpretación del problema               | Los 6 módulos de la consigna con sus responsabilidades; casos de uso numerados (cada caso de uso tiene su spec)                              | ROADMAP.md, README de cada módulo |
| Base de datos                             | PostgreSQL relacional, un schema por módulo, 28 tablas, restricciones UNIQUE, CHECK e índices parciales, migraciones versionadas             | MODELO-DE-DATOS.md, prisma/       |
| Autenticación y autorización              | JWT, bcrypt, 5 roles, 20 permisos, guard global y decorador @RequierePermiso                                                                 | modules/iam/                      |
| Tests y documentación                     | Jest (71 archivos unitarios, 5 e2e), Swagger en /docs, ADRs, C4, DFD y README por módulo                                                     | docs/, /docs en la API            |
| Frontend: router, Pinia, composables, API | Vue Router con guardas de sesión y permisos, 8 stores de Pinia con persistencia de sesión, composable useApi, Axios con interceptores        | apps/web/src/                     |

## 7. Puntos pendientes por módulo (sección a retirar antes de la entrega)

Sección provisoria de trabajo interno, pensada para quitarse del documento final. Estado verificado sobre el repositorio el 14/11/2026:

- **IAM:** `permisos.spec.ts` falla porque en `permisos.ts` se otorgó `triaje:registrar` a Administrador, Médico y Recepcionista además de Enfermero, mientras que `docs/iam-permisos.md` y la matriz del documento lo reservan solo para Enfermero. Sincronizar el archivo de permisos resuelve el test.

- **Admisión y Turnos:** historias de usuario avanzadas sin implementar (entreturno dinámico, lista de espera, estados Confirmado y En Sala de Espera, protocolos de ingreso con Builder, alerta por temperatura mayor a 39 °C).

- **HCE:** `ConsultarHistoriaHandler` recibe `PrismaService` (viola `nucleo-no-usa-prisma`, y su test unitario falla por la falta de ese argumento en el spec); el controller compara el id del usuario con el del paciente; `medico_id` guarda el id del usuario IAM y no el de `admision.medicos`; no tiene test e2e propio.

- **Enfermería:** el test `administrar-medicacion.handler.spec.ts` falla en tipado/ejecución porque el handler sumó la inyección de `NotaEnfermeriaRepository` (espera 5 dependencias en el constructor) pero el spec le pasa solo 4 argumentos.

- **Recursos y Camas:** no tiene test e2e propio (su cobertura es unitaria).

- **Facturación:** tres handlers usan `PrismaService` desde application (`aplicar-cargo-consulta`, `aplicar-cargo-medicacion`, `abrir-cuenta-internacion`), violando `nucleo-no-usa-prisma` y provocando que sus specs fallen por falta de mock; adicionalmente `cuentas.controller.spec.ts` falla por no proveer `CerrarCuentaManualHandler` en el constructor del test.

- **Transversal:** `pnpm arch` reporta 4 violaciones en total (las de HCE y Facturación que importan `PrismaService` en application), por lo que ese paso del CI no queda en verde.

- **Transversal:** el ADR-006, el diagrama C4 y el README raíz decían React y el frontend real es Vue 3 + Pinia; los ADRs siguen formalmente en estado "Propuesto".

- **Transversal:** una sola conexión a PostgreSQL, sin permisos por módulo (la separación entre schemas es lógica), y sin mediciones de latencia ni carga.
