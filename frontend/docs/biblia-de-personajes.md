# Biblia de Personajes y Matriz de Híbridos — Kymos

> **Propósito:** Documento vivo ("Biblia") y fuente única de verdad sobre el diseño, reglas visuales, nomenclatura en latín, atributos, equipamiento y catálogo de personajes jugables de **Kymos**.
> **Origen:** Consolidado a partir del borrador inicial [`Kymos — Diseño de Personajes y Matriz de Híbridos.docx`](../../referencias/concepts/personajes/Kymos%20%E2%80%94%20Dise%C3%B1o%20de%20Personajes%20y%20Matriz%20de%20H%C3%ADbridos.docx) y las definiciones de dirección de personaje acordadas posteriormente.
> **Arte de referencia (fuera de `public/` y de Git para no inflar el build):** [`referencias/concepts/personajes/`](../../referencias/concepts/personajes/) · **Guía visual del mundo:** [`direccion-de-arte-y-escenarios.md`](./direccion-de-arte-y-escenarios.md).

---

## 1. Reglas Inamovibles (Mandamientos de Personajes)

Estas reglas rigen **todos** los diseños, ilustraciones, sprites, textos y sistemas de personajes de Kymos:

1. **Anatomía 100 % Bípeda:** Todos los personajes jugables son **bípedos y antropomórficos**, sin importar si el animal real de origen es cuadrúpedo (zorro, gato, mapache, carpincho, oso, tejón, castor, ciervo) o ave (búho). Todos caminan sobre dos piernas/patas traseras y tienen dos brazos con manos hábiles para sostener herramientas, cultivar, construir, lanzar magia y equipar objetos.
2. **Catálogo Cerrado y Pre-diseñado (Sin IA ni generación procedural en runtime):** Los personajes **no** se generan en tiempo real durante la partida. Todas las especies puras y sus híbridos se diseñan, balancean, ilustran y catalogan antes del despliegue para garantizar rendimiento, coherencia visual y equilibrio jugable.
3. **Estilo Visual Oficial (Soft Pixel Art / HD-2D):** Los sprites y retratos definitivos siguen el estilo **Soft Pixel Art** cálido y pictórico de Kymos (referencia aprobada: lote de conceptos de Mapache en pixel art), evitando mezclas de estilos duros o realistas.
4. **Nomenclatura Oficial de Especies en Latín:**
   - Cada especie usa su nombre en **latín clásico** o **neolatín científico (taxonómico)** cuando el animal es americano y no existía en el latín romano.
   - Los híbridos se nombran uniendo ambas raíces latinas con un guion: **`NombreA-NombreB`** (ejemplo: `Cuniculus-Testudo`, `Vulpes-Cervus`).
   - **Regla de orden flexible (prioridad eufónica):** Como combinamos dos animales reales para dar vida a una especie de fantasía, **el orden de las palabras no es rígido** (`A-B` o `B-A`). Siempre se prioriza la combinación que **suene mejor, fluya con naturalidad y resulte más llamativa**.
5. **Atributos Iniciales Inmutables por Especie:** Al crear el personaje, los puntos base (presupuesto fijo por definir, ej. 25 puntos) se asignan automáticamente según la especie o híbrido elegido, sin reparto libre manual al inicio. Esto da identidad mecánica clara y balanceada desde el minuto uno.
6. **Acceso Abierto a Todas las Actividades (Sin Encasillamiento):** Ningún rol o actividad (agricultura, magia, combate, comercio, exploración, construcción) queda bloqueado por la especie elegida. Las afinidades bajas se compensan mediante **equipamiento, herramientas y pociones** (con sistema de *trade-offs*).
7. **Vestimenta Inicial Común (Túnica Básica de Viajero):** Aunque los artes conceptuales muestran vestimenta y herramientas temáticas para comunicar la fantasía de cada arquetipo, **todos los personajes jugables comienzan con la misma túnica/ropa inicial básica neutra** (sin armas, sin herramientas en mano y sin sombreros que oculten rasgos anatómicos como orejas o astas). Durante la partida el jugador obtendrá y equipará ropa, sombreros, botas, armamento y bastones, almacenándolos en un futuro **baúl / almacenamiento de equipamiento**.
8. **Flujo de Creación en "Iniciar Nueva Aventura":** Al iniciar una partida nueva, el jugador configura: **(a) Nombre único del personaje** (no repetible con otros jugadores + **generador aleatorio de nombres**), **(b) Género**, **(c) Especie / Híbrido** (entre los disponibles, visualizando sus 8 stats base inmutables), y entra directamente al mundo HD-2D con su personaje elegido.

---

## 2. Visión General y Arquitectura de la Matriz (9 Especies Base)

**Kymos** es un videojuego de mundo abierto relajado (*chill*), construido con estética **Soft Pixel Art / HD-2D** (prototipo jugable actual en 2.5D/isométrico sobre Three.js con proyección evolutiva). Los jugadores eligen su personaje inicial dentro de una matriz controlada de **9 especies base** y sus fusiones híbridas.

### Las 9 Especies Base y sus Nombres en Latín

Todas las especies del catálogo cuentan con nombre latino o neolatino científico validado:

| # | Nombre común | Nombre oficial en Latín | Tipo de raíz | Notas etimológicas y alternativas |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **Zorro** | **`Vulpes`** | Latín clásico | Género *Vulpes vulpes*. Corto, reconocible y elegante. |
| 2 | **Gato** | **`Felis`** | Latín clásico | Género *Felis catus*. Más clásico y fantástico que *Cattus*. |
| 3 | **Mapache** | **`Procyon`** | Neolatín científico | Género *Procyon lotor* (fauna americana, sin palabra en latín romano; deriva del griego latinizado *Prokyōn*). |
| 4 | **Búho** | **`Bubo`** | Latín clásico | Género *Bubo bubo* (origen directo de la palabra española "búho"). *Alternativa mística también latina:* **`Strix`** (lechuza/búho en latín clásico). |
| 5 | **Carpincho** | **`Hydrochoerus`** | Neolatín científico | Género *Hydrochoerus hydrochaeris* (fauna sudamericana; literalmente "cerdo de agua"). *Nota:* es el término latino real; si en UI resultara extenso, se puede evaluar una variante estilizada. |
| 6 | **Oso** | **`Ursus`** | Latín clásico | Género *Ursus arctos*. Contundente y universal. |
| 7 | **Tejón** | **`Meles`** | Latín clásico | Género *Meles meles*. Breve, sobrio y muy musical en compuestos. |
| 8 | **Castor** | **`Castor`** | Latín clásico | Género *Castor fiber* / *C. canadensis*. Idéntico al español por herencia directa del latín. |
| 9 | **Ciervo** | **`Cervus`** | Latín clásico | Género *Cervus elaphus*. Noble y fácil de pronunciar. |

#### Especies en Evaluación Futura (Fuera de la Matriz Inicial de 9)

| Nombre común | Nombre en Latín | Tipo de raíz | Rol potencial mencionado |
| :--- | :--- | :--- | :--- |
| **Conejo** | **`Cuniculus`** | Latín clásico | Referencia de ejemplo (`Cuniculus-Testudo`). |
| **Tortuga** | **`Testudo`** | Latín clásico | Especialización defensiva estricta / caparazón. |
| **Lobo** | **`Lupus`** | Latín clásico | Liderazgo táctico y pasivas de apoyo grupal (+Fuerza/+Resistencia). |
| **Ardilla** | **`Sciurus`** | Latín clásico | Recolección veloz / agilidad arbórea. |
| **Rana** | **`Rana`** | Latín clásico | Movilidad anfibia / alquimia. |

### Matemática de la Matriz (9×9)

- **Especies puras (diagonal principal):** **9** personajes base sin rasgos cruzados (`Vulpes`, `Felis`, `Procyon`, `Bubo`, `Hydrochoerus`, `Ursus`, `Meles`, `Castor`, `Cervus`).
- **Esquema Simétrico / Conmutativo *(en curso en los conceptos actuales)*:** **36 híbridos únicos** (`A+B` equivale a `B+A`) → **45 personajes jugables totales** (`9 puros + 36 híbridos`).
- **Esquema Direccional / Asimétrico *(alternativa del borrador inicial)*:** **72 híbridos** (Fila = silueta base + Columna = rasgo secundario) → **81 personajes totales**.

> **Nota de estado:** Los lotes de arte conceptual ya avanzan siguiendo la **triangular superior simétrica** (8 cruces para Zorro, 7 nuevos para Gato sin repetir Zorro, y 6 nuevos para Mapache sin repetir Zorro ni Gato), lo cual hace del **modelo de 45 personajes (9 puros + 36 híbridos)** la opción más coherente y sostenible para producción 2D/animación.

---

## 3. Cuadro Comparativo de las 9 Especies Base

Escala de afinidades de rol: **1 (Muy Bajo)** a **5 (Muy Alto)**.

| Especie (Latín) | Arquetipo Principal | Rasgo Distintivo (Aporte al Híbrido) | Referencia Base Original *(pendiente alinear a 8 stats)* | Agr. | Com. | Mag. | Comb. | Expl. |
| :--- | :--- | :--- | :--- | :-: | :-: | :-: | :-: | :-: |
| **Zorro** (`Vulpes`) | Explorador astuto | Sentidos agudos y cola sensorial | +3 Agilidad, +2 Ingenio, +1 Carisma | 2 | 4 | 2 | 3 | 5 |
| **Gato** (`Felis`) | Combatiente ágil / Sigilo | Reflejos felinos y garras retráctiles | +4 Agilidad, +2 Destreza, +1 Percepción | 1 | 3 | 3 | 4 | 5 |
| **Mapache** (`Procyon`) | Comerciante / Artesano | Manos hábiles y bolsas de carga | +3 Ingenio, +2 Destreza, +2 Carisma | 3 | 5 | 2 | 2 | 4 |
| **Búho** (`Bubo`) | Mago / Vigía aéreo | Alas silenciosas y visión nocturna | +4 Magia, +2 Sabiduría, +2 Percepción | 1 | 2 | 5 | 2 | 5 |
| **Carpincho** (`Hydrochoerus`) | Agricultor / Diplomático | Aura serena y adaptación anfibia | +3 Carisma, +3 Vitalidad, +1 Sabiduría | 5 | 4 | 3 | 1 | 3 |
| **Oso** (`Ursus`) | Guardián / Tanque pesado | Musculatura robusta y piel gruesa | +4 Fuerza, +3 Defensa, +2 Vitalidad | 3 | 1 | 1 | 5 | 3 |
| **Tejón** (`Meles`) | Excavador / Combatiente | Garras excavadoras y lomo resistente | +3 Defensa, +3 Fuerza, +2 Resistencia | 4 | 2 | 1 | 5 | 3 |
| **Castor** (`Castor`) | Constructor / Ingeniero | Dientes de talla y cola de timón | +3 Ingenio, +3 Vitalidad, +2 Fuerza | 5 | 4 | 1 | 2 | 3 |
| **Ciervo** (`Cervus`) | Mago natural / Veloz | Astas rúnicas y zancada ligera | +3 Magia, +3 Agilidad, +2 Sabiduría | 4 | 2 | 5 | 2 | 4 |

> **Pendiente de unificación:** La columna *"Referencia Base Original"* conserva los nombres de atributos del primer borrador (*Ingenio, Percepción, Sabiduría, Magia, Vitalidad, Defensa*). Al definir la fórmula numérica final (ej. presupuesto de 25 puntos), todos deberán mapearse estrictamente a los **8 atributos definitivos** de la Sección 6.

---

## 4. Catálogo de los 36 Híbridos Simétricos (Nomenclatura Latina Propuesta)

Nombres propuestos siguiendo la **regla de orden flexible / eufonía** (pueden ajustarse libremente si una alternativa suena mejor). Se registra también el estado actual del arte conceptual en `referencias/concepts/personajes/`.

### Grupo A — Cruces con Zorro (`Vulpes`) · 5/8 **HD-2D listos** (3 pendientes)

| # | Combinación | Especie en Latín (Propuesta) | Arquetipo / Rol Resultante | Estado de Arte Actual |
| :-: | :--- | :--- | :--- | :--- |
| 1 | Zorro + Gato | **`Vulpes-Felis`** | Explorador de Sigilo / Acechador Ágil | **HD-2D listo** (`public/assets/characters/vulpes-felis/`) |
| 2 | Zorro + Mapache | **`Vulpes-Procyon`** | Mercader Ambulante / Saqueador Astuto | **HD-2D listo** (`public/assets/characters/vulpes-procyon/`) |
| 3 | Zorro + Búho | **`Vulpes-Bubo`** *(alt. `Vulpes-Strix`)* | Vigía Nocturno / Explorador Arcano | **HD-2D listo** (`public/assets/characters/vulpes-bubo/`) |
| 4 | Zorro + Carpincho | **`Vulpes-Hydrochoerus`** | Agricultor Diplomático / Recolector Anfibio | **HD-2D listo** (`public/assets/characters/vulpes-hydrochoerus/`) |
| 5 | Zorro + Oso | **`Ursus-Vulpes`** | Guardián Ágil / Vanguardia de Expedición | Ilustración bípeda (`02.15.35`) |
| 6 | Zorro + Tejón | **`Vulpes-Meles`** | Excavador / Minero de Ruinas | Ilustración bípeda (`02.15.48`) |
| 7 | Zorro + Castor | **`Vulpes-Castor`** | Ingeniero Constructor / Artesano Fluvial | Ilustración bípeda (`02.16.05`) |
| 8 | Zorro + Ciervo | **`Vulpes-Cervus`** | Mago Silvestre / Mensajero Veloz | **HD-2D listo** (`public/assets/characters/vulpes-cervus/`) |

### Grupo B — Cruces con Gato (`Felis`, sin repetir Zorro) · 7/7 con concepto (Ilustración)

| # | Combinación | Especie en Latín (Propuesta) | Arquetipo / Rol Sugerido | Estado de Arte Actual |
| :-: | :--- | :--- | :--- | :--- |
| 9 | Gato + Mapache | **`Felis-Procyon`** | Explorador Mercader / Coleccionista Ágil | Ilustración bípeda (`02.36.59`) |
| 10 | Gato + Búho | **`Felis-Bubo`** *(alt. `Felis-Strix`)* | Acechador Nocturno / Mago Sigiloso | Ilustración bípeda (`02.33.37`) |
| 11 | Gato + Carpincho | **`Felis-Hydrochoerus`** | Jardinero Sereno / Pescador Ágil | Ilustración bípeda (`02.37.09`) |
| 12 | Gato + Oso | **`Felis-Ursus`** | Luchador Pesado Ágil / Guardabosques | Ilustración bípeda (`02.37.21`) |
| 13 | Gato + Tejón | **`Felis-Meles`** | Minero Ágil / Explorador de Cavernas | Ilustración bípeda (`02.37.31`) |
| 14 | Gato + Castor | **`Felis-Castor`** | Artesano de Precisión / Carpintero Ágil | Ilustración bípeda (`02.37.46`) |
| 15 | Gato + Ciervo | **`Felis-Cervus`** | Druida Ágil / Hechicero del Bosque | Ilustración bípeda (`02.37.38` y variante `02.38.12`) |

### Grupo C — Cruces con Mapache (`Procyon`, sin repetir Zorro/Gato) · 6/6 **HD-2D Soft Pixel Art listos**

| # | Combinación | Especie en Latín (Propuesta) | Arquetipo / Rol Sugerido | Estado de Arte Actual |
| :-: | :--- | :--- | :--- | :--- |
| 16 | Mapache + Búho | **`Procyon-Bubo`** *(alt. `Procyon-Strix`)* | Cartógrafo Nocturno / Erudito Viajero | **HD-2D listo** (`public/assets/characters/procyon-bubo/`) |
| 17 | Mapache + Carpincho | **`Procyon-Hydrochoerus`** | Granja & Comercio / Horticultor Amigable | **HD-2D listo** (`public/assets/characters/procyon-hydrochoerus/`) |
| 18 | Mapache + Oso | **`Ursus-Procyon`** | Caravanero Guardián / Mercader Robusto | **HD-2D listo** (`public/assets/characters/ursus-procyon/`) |
| 19 | Mapache + Tejón | **`Meles-Procyon`** | Prospector / Buscador de Tesoros y Minerales | **HD-2D listo** (`public/assets/characters/meles-procyon/`) |
| 20 | Mapache + Castor | **`Castor-Procyon`** | Maestro Inventor / Constructor Comerciante | **HD-2D listo** (`public/assets/characters/castor-procyon/`) |
| 21 | Mapache + Ciervo | **`Cervus-Procyon`** | Herbolario / Botánico Arcano | **HD-2D listo** (`public/assets/characters/cervus-procyon/`) |

### Grupo D — Cruces Restantes (Búho, Carpincho, Oso, Tejón, Castor, Ciervo) · 0/15 (Pendientes de arte)

| # | Combinación | Especie en Latín (Propuesta) | Notas / Fantasía de Rol | Estado de Arte Actual |
| :-: | :--- | :--- | :--- | :--- |
| 22 | Búho + Carpincho | **`Bubo-Hydrochoerus`** | Sabio de Estanque / Mago Agricultor | Pendiente |
| 23 | Búho + Oso | **`Ursus-Bubo`** | Oso-Búho Guardián / Mago Defensivo | Pendiente |
| 24 | Búho + Tejón | **`Meles-Bubo`** | Tejón Alado / Explorador Aéreo Resistente | Pendiente |
| 25 | Búho + Castor | **`Castor-Bubo`** | Arquitecto Rúnico / Ingeniero Arcano | Pendiente |
| 26 | Búho + Ciervo | **`Cervus-Bubo`** | Archidruida / Mago Supremo de Naturaleza y Vuelo | Pendiente |
| 27 | Carpincho + Oso | **`Ursus-Hydrochoerus`** | Protector de Granja / Tanque Pacífico | Pendiente |
| 28 | Carpincho + Tejón | **`Meles-Hydrochoerus`** | Excavador de Tierras / Agricultor Robusto | Pendiente |
| 29 | Carpincho + Castor | **`Castor-Hydrochoerus`** | Maestro Fluvial / Granja, Pesca e Ingeniería | Pendiente |
| 30 | Carpincho + Ciervo | **`Cervus-Hydrochoerus`** | Chamán de Cosechas / Diplomático Mágico | Pendiente |
| 31 | Oso + Tejón | **`Ursus-Meles`** | Coloso Minero / Tanque de Combate Puro | Pendiente |
| 32 | Oso + Castor | **`Ursus-Castor`** | Carpintero Pesado / Leñador y Constructor | Pendiente |
| 33 | Oso + Ciervo | **`Ursus-Cervus`** | Guardián Ancestral del Bosque / Paladín Natural | Pendiente |
| 34 | Tejón + Castor | **`Meles-Castor`** | Maestro de Túneles y Estructuras | Pendiente |
| 35 | Tejón + Ciervo | **`Meles-Cervus`** | Explorador Rúnico de Ruinas | Pendiente |
| 36 | Castor + Ciervo | **`Castor-Cervus`** | Artífice Silvestre / Maquinaria Mágica | Pendiente |

> **Especies puras de referencia (`9/9` HD-2D Soft Pixel Art listos, ocultas `playable: false` por defecto):** `Vulpes`, `Felis`, `Procyon`, `Bubo`, `Hydrochoerus`, `Ursus`, `Meles`, `Castor`, `Cervus` (`public/assets/characters/<especie>/`). Sirven como ancla visual y anatómica para el resto de la matriz.

---

## 5. Detalle Morfológico de Referencia — Serie Zorro (`Vulpes`)

Modelo de ficha detallada (extraído del borrador inicial) que servirá de plantilla al completar el resto de familias:

| Especie | Aporte del Zorro | Aporte Especie Secundaria | Fusión de Rasgos Físicos (Bípedo) | Rol Resultante | Sinergia (8 Atributos) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`Vulpes-Felis`** | Silueta esbelta, pelaje rojizo, orejas erguidas y astucia | Reflejos felinos, ojos rasgados, bigotes sensibles, garras retráctiles | Cuerpo ágil de zorro con ojos felinos verticales, garras retráctiles y cola flexible de equilibrio | Explorador de Sigilo / Acechador Ágil | `++Agilidad`, `+Destreza`, `+Suerte` |
| **`Vulpes-Procyon`** | Velocidad, olfato agudo y presencia carismática | Antifaz facial oscuro, cola anillada, gran destreza manual | Pelaje anaranjado con antifaz oscuro, cola esponjosa anillada y manos muy hábiles | Mercader Ambulante / Saqueador Astuto | `+Agilidad`, `+Destreza`, `+Carisma`, `+Suerte` |
| **`Vulpes-Bubo`** | Base terrestre ligera, cola sensorial y curiosidad | Plumaje cervical suave, alas dorsales silenciosas, visión nocturna | Zorro con collarín de plumas, alas emplumadas dorsales para planeo corto y ojos dorados nocturnos | Vigía Nocturno / Explorador Arcano | `+Agilidad`, `++Inteligencia`, `+Energía` |
| **`Vulpes-Hydrochoerus`** | Sentidos alerta, movilidad ágil y cola espumosa | Hocico redondeado sereno, patas semi-palmeadas, calma | Facciones suavizadas con hocico ancho amigable, patas para agua/barro y pelaje denso impermeable | Agricultor Diplomático / Recolector Anfibio | `+Carisma`, `+Resistencia`, `+Agilidad`, `+Destreza` |
| **`Ursus-Vulpes`** | Agilidad inicial, reflejos rápidos y cola vulpina | Complexión ancha, orejas redondeadas, pelaje grueso y fuerza | Hombros anchos y torso robusto, orejas redondeadas, pelaje espeso y garras fuertes con cola de zorro | Guardián Ágil / Vanguardia de Expedición | `+Fuerza`, `+Resistencia`, `+Agilidad` |
| **`Vulpes-Meles`** | Astucia táctica, rapidez de reacción y silueta compacta | Franjas faciales blanco/negro, lomo resistente y garras excavadoras | Cabeza de zorro con franjas de tejón, brazos musculosos con garras largas y lomo acorazado | Excavador / Minero de Ruinas | `+Fuerza`, `+Resistencia`, `+Agilidad` |
| **`Vulpes-Castor`** | Movilidad terrestre, ingenio práctico y agilidad | Incisivos fuertes, cola plana tipo timón y afinidad acuática | Zorro con incisivos visibles, cola plana para nadar/equilibrar y pelaje impermeable | Ingeniero Constructor / Artesano Fluvial | `+Destreza`, `+Inteligencia`, `+Resistencia` |
| **`Vulpes-Cervus`** | Base ágil, pelaje cálido con puntas blancas y perfil estilizado | Astas rúnicas, patas largas y zancada ligera veloz | Zorro estilizado bípedo de patas esbeltas, astas ramificadas luminosas y motas claras en el lomo | Mago Silvestre / Mensajero Veloz | `++Agilidad`, `++Inteligencia`, `+Energía` |

---

## 6. Sistema de Atributos (8 Stats Definitivos) y *Trade-offs*

### 6.1. Los 8 Atributos Oficiales

1. **Fuerza:** Combate pesado, daño cuerpo a cuerpo, capacidad de carga y eficacia al talar o minar.
2. **Agilidad:** Velocidad de movimiento, esquive, sigilo y eficiencia energética al explorar.
3. **Inteligencia:** Potencia mágica, reserva de maná y uso de recetas o hechizos complejos.
4. **Resistencia:** Puntos de vida, defensa física y aguante en jornadas prolongadas de recolección o combate.
5. **Destreza:** Velocidad en agricultura (siembra, riego, cosecha), precisión en pesca y calidad en artesanía fina.
6. **Carisma:** Precios de compra/venta con NPCs, reputación comercial y afinidad diplomática.
7. **Suerte:** Probabilidad de eventos críticos (golpes críticos, hallazgos de recursos o ítems raros).
8. **Energía:** Límite de acciones diarias disponibles; regula la necesidad de descanso o alimentación en la granja.

### 6.2. Equipamiento, Herramientas y Consumibles con Compensaciones (*Trade-offs*)

Los objetos modifican temporalmente los atributos base para habilitar cualquier rol sin romper el balance:

- **Equipamiento y Vestimenta:**
  - *Armadura Pesada / Coraza Reforzada:* `+Resistencia` y defensa, `-Agilidad`.
  - *Manto Rúnico / Túnica de Mago:* `+Inteligencia`, `-Resistencia` física.
  - *Botas Ligeras de Explorador:* `+Agilidad`, `-Fuerza` (menor carga).
  - *Atuendo de Mercader:* `+Carisma`, `-Fuerza`.
- **Herramientas Especializadas:**
  - *Báculo Canalizador:* `+Inteligencia` (habilita magia a especies sin afinidad mágica), `-Agilidad` mientras se porta.
  - *Azada o Regadera de Precisión:* `+Destreza` (acelera agricultura), mayor consumo de `Energía` por uso.
  - *Pico o Hacha Pesada:* `+Fuerza` (extracción eficiente), `-Destreza` para tareas finas.
- **Consumibles (Pociones y Comidas):**
  - *Poción Arcana* (fabricada por jugadores): `+Inteligencia` temporal; fatiga leve (`-Energía`) al terminar.
  - *Infusión de Vigor / Café de Granja:* `+Energía` y `+Agilidad` temporal para extender la jornada.
  - *Elixir de Fortuna:* `+Suerte` temporal (hallazgos raros al explorar, minar o pescar).
  - *Estofado Nutritivo:* `+Resistencia` y recuperación de `Energía`.

---

## 7. Integración con Economía, Cooperativo y Exploración

- **Tiendas Asincrónicas de Jugadores:** Cada jugador posee una mini tienda personalizable con **ID único**, publicada en un mercado colectivo compartido. Opera de forma **asincrónica** (el dueño abastece cuando quiere y otros compran sin que esté conectado). Fomenta el intercambio de pociones, herramientas y productos fabricados por distintas especies especialistas. *(Modalidad de acceso a definir: dispositivo virtual en la cabaña, distrito físico estilo Neopets en el pueblo, o esquema híbrido).*
- **Granja Cooperativa (hasta 4 jugadores):** Partidas en solitario o cooperativas donde hasta **4 jugadores** cohabitan y gestionan una misma granja simultáneamente, incentivando la complementariedad orgánica entre especies e híbridos.
- **Mapas Extensos y Escuadrones (en evaluación):** Zonas amplias de aventura (naturaleza salvaje, castillos abandonados) explorables en solitario o en grupos de **3 a 5 jugadores**, abriendo la puerta a arquetipos futuros con pasivas de grupo (como `Lupus`).

---

## 8. Plan de Acción de la Etapa `#006` — Creación y Selección de Personajes

**Objetivo de cierre de la rama `006-feature-seleccion-y-creacion-de-personajes`:**
El jugador puede pulsar **Iniciar nueva aventura**, elegir un **nombre único** (con generador aleatorio), elegir su **género**, seleccionar su **personaje** (de entre el set piloto de **2 a 3 personajes bien diferenciados**, viendo su retrato en Soft Pixel Art con **túnica inicial básica igual para todos** y sus **8 stats base**) y **entrar al mundo jugable HD-2D** controlando a ese personaje con movimiento, giros y animaciones fluidas sin fallos.

### Decisiones Técnicas Acordadas (06/12/2026)
- **Separación de borradores vs. assets de juego:** Todo el arte de referencia (`escenarios/` y `personajes/`) se trasladó de `Kymos-Frontend/public/concepts/` a `Kymos/referencias/concepts/` (fuera de Git y fuera de `dist/`) para no sumar ~12.8 MB innecesarios al build Web ni al ejecutable de PC. Solo los assets optimizados finales vivirán en `Kymos-Frontend/public/assets/characters/`.
- **Evolución del renderizado del personaje (de cubos 3D a HD-2D Billboard):** El viajero inicial de `#005` (`src/scenes/world/player-mesh.ts`) era un placeholder de cubos 3D (`BoxGeometry`), a diferencia de árboles/plantas que ya usan sprites Soft Pixel Art en Billboard (`PropsRenderLayer`). En `#006` validaremos primero un **personaje de prueba en Spritesheet Soft Pixel Art Direccional (Billboard HD-2D)** sobre el mapa real hasta verificar que caminar, correr, girar la cámara (`Q`/`E`), sombras y proporciones se sientan impecables.
- **Set piloto acotado (2–3 personajes distintos):** Antes de producir los 45 personajes, cerraremos esta etapa con **2 o 3 personajes de siluetas bien distintas** vistiendo la misma **túnica inicial básica común** (preparados para futuro equipamiento y baúl).
- **Unicidad de nombre (API-ready en `#006`, global al conectar BBDD):** Se implementa la lógica de validación/unicidad en Frontend lista para consultar Backend (`CharacterNameRegistry`), operando con registro local durante `#006` y dejando explícitamente anotado en `Kymos-Backend` (`T-007`) el índice `UNIQUE (lower(name))` en PostgreSQL para unicidad global real entre jugadores cuando integremos la base de datos (`T-002`/`T-003`).

### Etapas del Plan de Acción (`#006`)
1. **Paso 1 — Laboratorio del Personaje en Mapa (1 personaje de prueba, `T-020` + base `T-022`):**
   - Definir el diseño oficial de la **túnica inicial básica común** y generar el primer **spritesheet direccional Soft Pixel Art** (Frente, Espalda, Costado espejable · Reposo, Caminar, Correr) de 1 personaje piloto.
   - Implementar el nuevo renderizador **Billboard HD-2D direccional** en `src/scenes/world/` sincronizado al ángulo relativo entre el personaje y la cámara (`Q`/`E`), con sombra suave, sin cortes ni parpadeos.
   - **Validación en navegador:** caminar (`WASD`, click-to-move `A*`), correr (`Shift`), girar cámara `Q`/`E`, hacer zoom y cruzar puentes hasta confirmar que el movimiento y el aspecto visual son el estándar ideal.
2. **Paso 2 — Set Piloto de 2 a 3 Personajes Distintos (`T-020`):**
   - Una vez validado el formato técnico del Paso 1, generar los retratos y spritesheets direccionales de **2 a 3 personajes bien contrastados** con la misma túnica básica común y guardarlos optimizados en `Kymos-Frontend/public/assets/characters/`.
3. **Paso 3 — Núcleo de Datos, Stats y Nombres (`T-019`):**
   - Crear `src/core/characters/` (lógica pura testeada con Vitest): catálogo tipado con nombres en latín y presupuesto fijo de **8 atributos base**, **generador de nombres aleatorios** y servicio `CharacterNameRegistry` (validación de formato + unicidad insensible a mayúsculas, API-ready para futura BBDD).
4. **Paso 4 — Menú de Creación y Selección de Personaje (`T-021`):**
   - Intercalar la pantalla `src/ui/character-creator/` al pulsar **Iniciar nueva aventura**: campo de nombre + botón **🎲 Aleatorio** + indicador de disponibilidad, selector de **género**, grilla de personajes disponibles con retrato + especie en latín + barras de los **8 stats base**, y botón **Comenzar aventura**.
5. **Paso 5 — Integración Final en el Mundo, Pruebas y Cierre (`T-022`):**
   - Conectar el personaje creado con `WorldView` (mostrando su sprite direccional en el mapa y su identidad en HUD/menú de pausa), correr `npm test` + `npm run build` (verificando que `dist/` no incluya `concepts/`) y documentar el hito `#006`.
6. **Paso Extra (Solo DEV · Completado) — Herramienta de Desarrollador: Inspector, Editor de Stats y Matriz 9×9 (`T-023`):**
   - Implementado dentro de `🛠 Desarrollador` (`import.meta.env.DEV`, excluido de Producción) con guardado directo en `src/core/characters/catalog-data.json` y **Matriz 9×9 colapsable** (minimizada por defecto y con auto-minimizado al elegir personaje).
7. **Paso 7 (Solo DEV) — Botón `▶ Probar en el mapa` desde el Editor de Personajes (`T-027`):**
   - Acceso en 1 clic desde **🐾 Personajes y Stats** para abrir el valle controlando al personaje seleccionado y agilizar la validación visual de todos los lotes de la matriz.
8. **Paso 8 — Salto corto cosmético (`Space`) + partículas de polvo (`T-025`):**
   - Animación de pequeño salto al pulsar `Space` (arco en altura + sombra dinámica + compresión al caer) más motitas cálidas de polvo al aterrizar y al correr (`Shift`), estrictamente visual sin alterar colisiones ni cruzar agua/ríos.
9. **Paso 9 — Animaciones de Inactividad (*Idle* expresivo a los 15–20 s, `T-024`) + etiqueta opcional de nombre (`T-028`):**
   - Micro-animaciones acogedoras en reposo (dormirse con `Zzz`, silbar melodía con notas musicales, o distraerse/jugar) que se interrumpen al instante ante cualquier acción, más etiqueta opcional flotante con el nombre del viajero alternable en Pausa.
10. **Paso 10 — Completar la Matriz 9×9 paso a paso por lotes (`T-026`):**
    - Generar, procesar con túnica inicial común y registrar progresivamente las 42 especies/híbridos faltantes (9 puros + 33 híbridos) hasta completar los 45 personajes jugables.
11. **Paso 11 (Cierre de `#006` · a definir) — Rediseño del selector de especies en "Crea tu Viajero" (`T-029`):**
    - Evitar filtros por texto/select; definir e implementar una experiencia cálida para 45 personajes (ej. dado de personaje aleatorio y/o pequeño **Quiz inicial de personalidad** que sugiera 4–5 especies afines).

---

## 9. Decisiones Abiertas y Próximos Pasos

- [ ] Confirmar oficialmente el cierre en **45 personajes (9 puros + 36 híbridos simétricos)** frente a la alternativa de 81.
- [ ] Revisar y aprobar los **nombres en latín** de las 9 especies base y los 36 híbridos (en particular confirmar `Bubo` vs. `Strix` para Búho y si `Hydrochoerus` se mantiene completo para Carpincho).
- [ ] Unificar la tabla de la Sección 3 a los **8 atributos definitivos** y fijar el presupuesto exacto de puntos base (ej. 25 puntos) + fórmula de combinación híbrida.
- [ ] Completar el arte conceptual en **Soft Pixel Art** (las 9 especies puras + los 15 híbridos del Grupo D + adaptar los grupos de Zorro y Gato al estilo pixel art de Mapache).
- [ ] Seleccionar una lista acotada de personajes iniciales para integrar primero en el **Vertical Slice** y el selector de personaje.
- [ ] Definir modalidad de acceso a tiendas (virtual / pueblo físico / híbrido) y reglas de persistencia/permisos para granjas cooperativas de hasta 4 jugadores.
- [ ] Definir el rediseño final de selección de especie en **"Crea tu Viajero"** para 45 personajes (`T-029`): dado aleatorio, **Quiz inicial de personalidad** que proponga 4–5 especies afines, o combinación de ambos (evitando filtros por texto/`select`).
