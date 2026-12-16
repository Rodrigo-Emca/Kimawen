export type GuideQuestIllustrationTheme =
  | 'valley'
  | 'fjords'
  | 'lake'
  | 'archipelago'
  | 'mountains'
  | 'austral';

export type GuideQuestStatus = 'active' | 'completed' | 'upcoming';

export interface GuideQuestStep {
  readonly label: string;
  readonly done: boolean;
}

export interface GuideQuestItem {
  readonly id: string;
  readonly chapterId: string;
  readonly chapterNumber: number;
  readonly missionNumber: number;
  readonly title: string;
  readonly kind: 'principal' | 'secundaria';
  readonly status: GuideQuestStatus;
  readonly giver: string;
  readonly location: string;
  readonly summary: string;
  readonly objective: string;
  readonly progressText: string;
  readonly completed: boolean;
  readonly illustrationTheme: GuideQuestIllustrationTheme;
  readonly instructions: readonly GuideQuestStep[];
  readonly rewards: readonly string[];
}

export interface GuideQuestChapter {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly subtitle: string;
  readonly continentId: string;
  readonly continentName: string;
  readonly icon: string;
  readonly accent: string;
  readonly unlocked: boolean;
  readonly summary: string;
  readonly quests: readonly GuideQuestItem[];
}

export interface BuildQuestChaptersInput {
  activeMapName: string;
  equippedSlotsCount: number;
  customMarkersCount: number;
  discoveredSettlements: number;
  visitedMapOnce: boolean;
}

/**
 * Construye el Diario de Misiones en 6 capítulos (uno por cada continente del atlas maestro
 * `public/world/world-atlas.json`) para previsualizar el volumen final del libro de misiones
 * conservando progreso en vivo en las misiones activas del Capítulo 1.
 */
export function buildGuideQuestChapters(
  input: BuildQuestChaptersInput
): readonly GuideQuestChapter[] {
  const eqDone = input.equippedSlotsCount >= 3;
  const mapMarkerDone = input.customMarkersCount >= 1;
  const exploreDone = input.discoveredSettlements >= 3;

  return [
    {
      id: 'cap-1',
      number: 1,
      title: 'Capítulo 1',
      subtitle: 'Raíces del Valle Occidental',
      continentId: 'cont-noroeste',
      continentName: 'Continente Noroeste',
      icon: '🏡',
      accent: '#9c6234',
      unlocked: true,
      summary:
        'Tus primeros pasos en el valle templado del oeste: preparar la cabaña, familiarizarte con el mapa y conocer las sendas vecinas.',
      quests: [
        {
          id: 'quest-home',
          chapterId: 'cap-1',
          chapterNumber: 1,
          missionNumber: 1,
          title: 'Un nuevo hogar en el valle',
          kind: 'principal',
          status: eqDone ? 'completed' : 'active',
          giver: 'Alcalde del Pueblo Inicial',
          location: input.activeMapName,
          summary:
            'Acabas de instalarte junto al arroyo. Antes de recorrer los caminos del valle conviene revisar tu equipaje, probar tus herramientas y asegurarte de llevar lo necesario.',
          objective: 'Revisa tu equipamiento y equipa al menos 3 ranuras desde tu Bolsa.',
          progressText: eqDone ? 'Equipo listo' : `${input.equippedSlotsCount}/3 ranuras equipadas`,
          completed: eqDone,
          illustrationTheme: 'valley',
          instructions: [
            { label: 'Recorre la parcela inicial junto al arroyo.', done: true },
            { label: 'Abre la pestaña Equipo o Inventario de la Guía del Viajero.', done: true },
            {
              label: `Equipa al menos 3 prendas o accesorios (${Math.min(3, input.equippedSlotsCount)}/3).`,
              done: eqDone,
            },
          ],
          rewards: ['+1 Punto de Habilidad (futuro Árbol)', 'Confianza del Consejo del Valle'],
        },
        {
          id: 'quest-map',
          chapterId: 'cap-1',
          chapterNumber: 1,
          missionNumber: 2,
          title: 'Trazar tus primeras marcas',
          kind: 'secundaria',
          status: mapMarkerDone ? 'completed' : 'active',
          giver: 'Maestra Brisa · Gremio de Cartógrafos',
          location: 'Mapa del Mundo (M)',
          summary:
            'El mundo de Kimawen es demasiado vasto para confiar solo en la memoria. La cartógrafa del pueblo te pide estrenar tu atlas colocando un marcador personal.',
          objective: 'Abre el Mapa del Mundo y guarda al menos 1 marcador propio.',
          progressText: mapMarkerDone
            ? `${input.customMarkersCount} marcador(es) guardados`
            : input.visitedMapOnce
              ? 'Mapa consultado · falta 1 marcador'
              : 'Pendiente de abrir el mapa',
          completed: mapMarkerDone,
          illustrationTheme: 'valley',
          instructions: [
            { label: 'Abre la vista Mapa (tecla M o pestaña lateral).', done: input.visitedMapOnce || mapMarkerDone },
            { label: 'Pulsa «+ Nuevo marcador» en la barra izquierda del atlas.', done: mapMarkerDone },
            { label: 'Elige una categoría, dale nombre y guárdalo sobre el mapa.', done: mapMarkerDone },
          ],
          rewards: ['+1 Punto de Habilidad (Cartografía)', 'Sello del Gremio de Cartógrafos'],
        },
        {
          id: 'quest-bridge',
          chapterId: 'cap-1',
          chapterNumber: 1,
          missionNumber: 3,
          title: 'Senderos más allá del arroyo',
          kind: 'principal',
          status: exploreDone ? 'completed' : 'active',
          giver: 'Cronista del Valle',
          location: 'Comarcas del Continente Noroeste',
          summary:
            'Más allá de tu parcela se extienden bosques, puentes de piedra y aldeas vecinas ocultas tras la niebla del atlas. Comienza a cartografiar la región.',
          objective: 'Descubre al menos 3 asentamientos en el Continente Noroeste.',
          progressText: `${Math.min(3, input.discoveredSettlements)}/3 asentamientos revelados`,
          completed: exploreDone,
          illustrationTheme: 'valley',
          instructions: [
            { label: 'Explora los alrededores del Pueblo Inicial.', done: true },
            {
              label: `Revela 3 localidades en tu Mapa del Mundo (${Math.min(3, input.discoveredSettlements)}/3).`,
              done: exploreDone,
            },
            { label: 'Regresa con tus notas al Cronista del Valle.', done: exploreDone },
          ],
          rewards: ['+2 Puntos de Habilidad', 'Carta de presentación regional'],
        },
      ],
    },
    {
      id: 'cap-2',
      number: 2,
      title: 'Capítulo 2',
      subtitle: 'Ecos de los Fiordos del Norte',
      continentId: 'cont-norte',
      continentName: 'Continente Norte',
      icon: '⚓',
      accent: '#4d7494',
      unlocked: false,
      summary:
        'Tierras septentrionales de acantilados, puertos pesqueros y faros antiguos que guían a las embarcaciones entre la bruma.',
      quests: [
        {
          id: 'quest-north-lighthouse',
          chapterId: 'cap-2',
          chapterNumber: 2,
          missionNumber: 4,
          title: 'El faro entre la bruma boreal',
          kind: 'principal',
          status: 'upcoming',
          giver: 'Vigía de los Fiordos',
          location: 'Costa del Continente Norte',
          summary:
            'La vieja linterna del cabo norte lleva inviernos apagada. Reunir aceite de resinas y reparar su lente abrirá las rutas marítimas del septentrión.',
          objective: 'Alcanza el cabo septentrional y reenciende el faro antiguo.',
          progressText: 'Se desbloquea al zarpar hacia el Norte',
          completed: false,
          illustrationTheme: 'fjords',
          instructions: [
            { label: 'Consigue pasaje marítimo desde un puerto del Noroeste.', done: false },
            { label: 'Recoge 3 frascos de resina luminosa en los pinares fríos.', done: false },
            { label: 'Sube a la torre del faro y enciende el brasero principal.', done: false },
          ],
          rewards: ['+2 Puntos de Habilidad', 'Acceso a rutas marítimas del Norte'],
        },
        {
          id: 'quest-north-harbor',
          chapterId: 'cap-2',
          chapterNumber: 2,
          missionNumber: 5,
          title: 'Cantos del puerto helado',
          kind: 'secundaria',
          status: 'upcoming',
          giver: 'Carpintera de Ribera',
          location: 'Muelles Septentrionales',
          summary:
            'Los marineros conservan coplas donde se describen calas secretas y bancos de pesca poco comunes.',
          objective: 'Recopila 3 estrofas dispersas en las tabernas costeras.',
          progressText: 'Encargo regional futuro',
          completed: false,
          illustrationTheme: 'fjords',
          instructions: [
            { label: 'Conversa con los pescadores al anochecer.', done: false },
            { label: 'Anota las coordenadas mencionadas en tu Mapa del Mundo.', done: false },
          ],
          rewards: ['+1 Punto de Habilidad (Pesca)', 'Receta de caña reforzada'],
        },
      ],
    },
    {
      id: 'cap-3',
      number: 3,
      title: 'Capítulo 3',
      subtitle: 'Crónicas del Lago Espejo',
      continentId: 'cont-lago-este',
      continentName: 'Isla del Lago Oriental',
      icon: '🪷',
      accent: '#54877c',
      unlocked: false,
      summary:
        'Una gran isla coronada por un lago sereno donde herbolarios y eruditos estudian la flora lacustre y los reflejos estacionales.',
      quests: [
        {
          id: 'quest-lake-guardian',
          chapterId: 'cap-3',
          chapterNumber: 3,
          missionNumber: 6,
          title: 'El guardián de las aguas quietas',
          kind: 'principal',
          status: 'upcoming',
          giver: 'Erudita del Lago Oriental',
          location: 'Orilla del Gran Lago Interior',
          summary:
            'Las corrientes del lago han cambiado su ritmo tras una temporada seca. Investiga las compuertas antiguas escondidas entre los juncales.',
          objective: 'Inspecciona los 3 pilares de marea alrededor del lago interior.',
          progressText: 'Se desbloquea al cruzar a la Isla Oriental',
          completed: false,
          illustrationTheme: 'lake',
          instructions: [
            { label: 'Localiza el muelle de la Erudita en la ribera oeste.', done: false },
            { label: 'Revisa los 3 pilares antiguos sumergidos.', done: false },
            { label: 'Restablece el flujo de agua hacia los canales de cultivo.', done: false },
          ],
          rewards: ['+2 Puntos de Habilidad', 'Semillas de Loto Dorado'],
        },
        {
          id: 'quest-lake-herbs',
          chapterId: 'cap-3',
          chapterNumber: 3,
          missionNumber: 7,
          title: 'Herbario de la ribera dorada',
          kind: 'secundaria',
          status: 'upcoming',
          giver: 'Boticario del Estanque',
          location: 'Juncales del Este',
          summary:
            'El boticario prepara un compendio ilustrado con plantas que solo brotan con la neblina matinal del lago.',
          objective: 'Recolecta muestras frescas de 4 hierbas ribereñas.',
          progressText: 'Encargo regional futuro',
          completed: false,
          illustrationTheme: 'lake',
          instructions: [
            { label: 'Recorre la orilla durante el amanecer.', done: false },
            { label: 'Entrega las muestras prensadas al Boticario.', done: false },
          ],
          rewards: ['+1 Punto de Habilidad (Herbolaria)', 'Entrada especial en Colecciones'],
        },
      ],
    },
    {
      id: 'cap-4',
      number: 4,
      title: 'Capítulo 4',
      subtitle: 'Mareas del Mar Interior',
      continentId: 'cont-islas-centrales',
      continentName: 'Archipiélago Central',
      icon: '🔱',
      accent: '#3e7a96',
      unlocked: false,
      summary:
        'Islas puente en el corazón oceánico de Kimawen: encrucijada de mercaderes, ruinas sumergidas y leyendas marineras.',
      quests: [
        {
          id: 'quest-trident',
          chapterId: 'cap-4',
          chapterNumber: 4,
          missionNumber: 8,
          title: 'La búsqueda del tridente',
          kind: 'principal',
          status: 'upcoming',
          giver: 'Capitán de las Mareas',
          location: 'Arrecifes del Archipiélago Central',
          summary:
            'Las crónicas del mar interior hablan de un antiguo tridente ceremonial forjado para calmar las tormentas entre las islas. Sus tres pistas descansan en distintos islotes.',
          objective: 'Reúne los 3 fragmentos del mapa marino y descubre el santuario del tridente.',
          progressText: 'Se desbloquea al navegar al Archipiélago Central',
          completed: false,
          illustrationTheme: 'archipelago',
          instructions: [
            { label: 'Reúnete con el Capitán en el puerto del islote mayor.', done: false },
            { label: 'Descifra las marcas talladas en las boyas de piedra.', done: false },
            { label: 'Explora la gruta de marea baja y recupera el tridente ceremonial.', done: false },
          ],
          rewards: ['+3 Puntos de Habilidad', 'Reliquia: Tridente del Mar Interior'],
        },
        {
          id: 'quest-coral-merchants',
          chapterId: 'cap-4',
          chapterNumber: 4,
          missionNumber: 9,
          title: 'Mercaderes del puente de coral',
          kind: 'secundaria',
          status: 'upcoming',
          giver: 'Cofradía de Trueque',
          location: 'Mercado Flotante',
          summary:
            'Las barcazas del archipiélago intercambian especias, tintes y planos exóticos provenientes de todos los continentes.',
          objective: 'Completa 2 intercambios comerciales entre islas vecinas.',
          progressText: 'Encargo regional futuro',
          completed: false,
          illustrationTheme: 'archipelago',
          instructions: [
            { label: 'Consulta la pizarra de precios en el Mercado Flotante.', done: false },
            { label: 'Entrega un cargamento de grano o madera antes del anochecer.', done: false },
          ],
          rewards: ['+1 Punto de Habilidad (Comercio)', 'Descuento permanente en mercados'],
        },
      ],
    },
    {
      id: 'cap-5',
      number: 5,
      title: 'Capítulo 5',
      subtitle: 'La Gran Cordillera Nevada',
      continentId: 'cont-sureste',
      continentName: 'Continente Sureste',
      icon: '🏔️',
      accent: '#7a5c8f',
      unlocked: false,
      summary:
        'La mayor masa continental de Kimawen, hogar de antiguos principados, pasos de alta montaña y observatorios tallados en la roca.',
      quests: [
        {
          id: 'quest-grigoz-roads',
          chapterId: 'cap-5',
          chapterNumber: 5,
          missionNumber: 10,
          title: 'Senderos de Grigoz',
          kind: 'principal',
          status: 'upcoming',
          giver: 'Emisaria de la Cordillera',
          location: 'Principado de Grigoz · Continente Sureste',
          summary:
            'Los pasos montañosos que conectan los valles orientales fueron bloqueados por desprendimientos. Reabrir la posta devolverá el tránsito entre reinos.',
          objective: 'Acompaña a la caravana hasta el refugio de la cumbre.',
          progressText: 'Se desbloquea al llegar al Continente Sureste',
          completed: false,
          illustrationTheme: 'mountains',
          instructions: [
            { label: 'Prepara ropa abrigada y provisiones en tu Inventario.', done: false },
            { label: 'Despeja el sendero de piedra junto al puente alto.', done: false },
            { label: 'Enciende la señal del refugio para avisar a Grigoz.', done: false },
          ],
          rewards: ['+2 Puntos de Habilidad', 'Capa térmica de alta montaña'],
        },
        {
          id: 'quest-summit-observatory',
          chapterId: 'cap-5',
          chapterNumber: 5,
          missionNumber: 11,
          title: 'El observatorio de las cumbres',
          kind: 'secundaria',
          status: 'upcoming',
          giver: 'Astrónomo Errante',
          location: 'Mirador Nevado',
          summary:
            'Desde la cima más despejada del sureste pueden leerse las constelaciones que guiaron a los primeros cartógrafos.',
          objective: 'Calibra el astrolabio durante una noche despejada.',
          progressText: 'Encargo regional futuro',
          completed: false,
          illustrationTheme: 'mountains',
          instructions: [
            { label: 'Encuentra los 2 lentes de cristal tallado.', done: false },
            { label: 'Alinea el astrolabio con las estrellas del atardecer.', done: false },
          ],
          rewards: ['+2 Puntos de Habilidad (Sabiduría)', 'Carta celeste de Kimawen'],
        },
      ],
    },
    {
      id: 'cap-6',
      number: 6,
      title: 'Capítulo 6',
      subtitle: 'Bosques del Confín Austral',
      continentId: 'cont-austral',
      continentName: 'Isla Austral',
      icon: '🌲',
      accent: '#5c7c4e',
      unlocked: false,
      summary:
        'La isla fría del sur, cubierta por bosques espesos y una cordillera solitaria donde descansan las memorias más antiguas del mundo.',
      quests: [
        {
          id: 'quest-austral-whispers',
          chapterId: 'cap-6',
          chapterNumber: 6,
          missionNumber: 12,
          title: 'Susurros bajo la nieve antigua',
          kind: 'principal',
          status: 'upcoming',
          giver: 'Guardabosques del Sur',
          location: 'Bosque Profundo · Isla Austral',
          summary:
            'En lo hondo del pinar austral se alzan monumentos cubiertos de musgo y escarcha que narran el origen de los linajes de Kimawen.',
          objective: 'Sigue el sendero de linternas hasta el claro ancestral.',
          progressText: 'Se desbloquea al explorar la Isla Austral',
          completed: false,
          illustrationTheme: 'austral',
          instructions: [
            { label: 'Desembarca en la cala abrigada del sur.', done: false },
            { label: 'Sigue las piedras talladas a través del bosque espeso.', done: false },
            { label: 'Registra la inscripción final en tu Guía del Viajero.', done: false },
          ],
          rewards: ['+3 Puntos de Habilidad', 'Título: Cronista de los Seis Continentes'],
        },
        {
          id: 'quest-last-notebook',
          chapterId: 'cap-6',
          chapterNumber: 6,
          missionNumber: 13,
          title: 'El último cuaderno del cartógrafo',
          kind: 'secundaria',
          status: 'upcoming',
          giver: 'Archivo del Gremio',
          location: 'Cabaña del Confín',
          summary:
            'Un célebre explorador dejó su cuaderno inconcluso en la cabaña más austral. Completarlo cerrará el gran atlas de Kimawen.',
          objective: 'Encuentra la cabaña del confín y añade tus propias páginas.',
          progressText: 'Encargo regional futuro',
          completed: false,
          illustrationTheme: 'austral',
          instructions: [
            { label: 'Sigue las pistas dejadas en los otros cinco continentes.', done: false },
            { label: 'Une tus anotaciones al cuaderno maestro.', done: false },
          ],
          rewards: ['+2 Puntos de Habilidad', 'Emblema Dorado del Atlas'],
        },
      ],
    },
  ];
}
