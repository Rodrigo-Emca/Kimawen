import { describe, expect, it } from 'vitest';
import {
  CHARACTER_CATALOG,
  TRAVELER_QUIZ_QUESTIONS,
  TRAVELER_QUIZ_RECOMMENDATION_COUNT,
  analyzeTravelerQuizOutcomes,
  cloneTravelerQuizConfig,
  computeQuizStatScores,
  evaluateTravelerQuiz,
  getPlayableCharacters,
  getTravelerQuizConfig,
  validateTravelerQuizConfig,
  type CharacterSpeciesDefinition,
} from '../src/core/characters';

describe('Test del Viajero (personality-quiz)', () => {
  it('define 5 preguntas completas con 4 opciones ponderadas cada una', () => {
    expect(TRAVELER_QUIZ_QUESTIONS).toHaveLength(5);
    for (const q of TRAVELER_QUIZ_QUESTIONS) {
      expect(q.options).toHaveLength(4);
      for (const opt of q.options) {
        const totalWeight = Object.values(opt.weights).reduce((acc, v) => acc + (v ?? 0), 0);
        expect(totalWeight).toBeGreaterThanOrEqual(5);
      }
    }
  });

  it('devuelve exactamente 5 especies jugables únicas y nunca incluye especies puras ocultas', () => {
    const answers = {
      dawn: 'dawn-run',
      'fallen-log': 'log-leap',
      'river-find': 'river-luck',
      'evening-rain': 'rain-woods',
      'valley-legacy': 'legacy-swift',
    };

    const result = evaluateTravelerQuiz(answers, { candidates: CHARACTER_CATALOG });
    expect(result.recommendations).toHaveLength(TRAVELER_QUIZ_RECOMMENDATION_COUNT);

    const uniqueIds = new Set(result.recommendations.map((r) => r.species.id));
    expect(uniqueIds.size).toBe(5);

    for (const rec of result.recommendations) {
      expect(rec.species.playable).toBe(true);
      expect(rec.species.parentSpecies.length).toBe(2);
      expect(rec.affinityPercent).toBeGreaterThanOrEqual(70);
      expect(rec.affinityPercent).toBeLessThanOrEqual(99);
    }
  });

  it('distingue perfiles de personalidad claramente distintos (fuerza vs inteligencia vs carisma)', () => {
    const strengthAnswers = {
      dawn: 'dawn-garden',
      'fallen-log': 'log-push',
      'river-find': 'river-craft',
      'evening-rain': 'rain-endure',
      'valley-legacy': 'legacy-steadfast',
    };
    const arcaneAnswers = {
      dawn: 'dawn-journal',
      'fallen-log': 'log-lever',
      'river-find': 'river-runes',
      'evening-rain': 'rain-workshop',
      'valley-legacy': 'legacy-wonder',
    };
    const socialAnswers = {
      dawn: 'dawn-bridge',
      'fallen-log': 'log-help',
      'river-find': 'river-market',
      'evening-rain': 'rain-hearth',
      'valley-legacy': 'legacy-warmth',
    };

    const strScores = computeQuizStatScores(strengthAnswers);
    const arcScores = computeQuizStatScores(arcaneAnswers);
    const socScores = computeQuizStatScores(socialAnswers);

    expect(strScores.fuerza + strScores.resistencia).toBeGreaterThan(arcScores.fuerza + arcScores.resistencia);
    expect(arcScores.inteligencia).toBeGreaterThan(strScores.inteligencia);
    expect(socScores.carisma).toBeGreaterThan(arcScores.carisma);

    const strEval = evaluateTravelerQuiz(strengthAnswers);
    const arcEval = evaluateTravelerQuiz(arcaneAnswers);
    const socEval = evaluateTravelerQuiz(socialAnswers);

    // Los #1 deben reflejar los perfiles distintos y los títulos deben variar
    expect(strEval.recommendations[0].species.id).not.toBe(arcEval.recommendations[0].species.id);
    expect(socEval.recommendations[0].species.id).not.toBe(arcEval.recommendations[0].species.id);
    expect(strEval.profile.title).not.toBe(socEval.profile.title);
  });

  it('es determinista ante las mismas respuestas', () => {
    const answers = {
      dawn: 'dawn-journal',
      'fallen-log': 'log-leap',
      'river-find': 'river-runes',
      'evening-rain': 'rain-workshop',
      'valley-legacy': 'legacy-wonder',
    };

    const first = evaluateTravelerQuiz(answers);
    const second = evaluateTravelerQuiz(answers);

    expect(first.profile).toEqual(second.profile);
    expect(first.recommendations.map((r) => r.species.id)).toEqual(
      second.recommendations.map((r) => r.species.id)
    );
  });

  it('escala automáticamente cuando se agregan los 36 híbridos futuros sin cambios de código', () => {
    const existing = getPlayableCharacters();
    const syntheticRoster: CharacterSpeciesDefinition[] = [...existing];

    for (let i = syntheticRoster.length; i < 36; i++) {
      syntheticRoster.push({
        id: `future-hybrid-${i}`,
        latinName: `Future-Hybrid-${i}`,
        commonName: `Híbrido Futuro ${i}`,
        parentSpecies: ['Felis', 'Cervus'],
        archetype: 'Híbrido futuro',
        description: 'Personaje futuro de prueba para escalabilidad a 36 híbridos.',
        playable: true,
        spriteSheetUrl: './assets/characters/vulpes-cervus/spritesheet.png',
        portraitUrl: './assets/characters/vulpes-cervus/portrait.png',
        accentColor: '#d97b3e',
        baseStats: {
          fuerza: 1,
          agilidad: 6,
          inteligencia: 6,
          resistencia: 2,
          destreza: 3,
          carisma: 2,
          suerte: 3,
          energia: 2,
        },
      });
    }

    const result = evaluateTravelerQuiz(
      {
        dawn: 'dawn-journal',
        'fallen-log': 'log-leap',
        'river-find': 'river-runes',
        'evening-rain': 'rain-woods',
        'valley-legacy': 'legacy-wonder',
      },
      { candidates: syntheticRoster }
    );

    expect(result.recommendations).toHaveLength(5);
    expect(result.recommendations.some((r) => r.species.id.startsWith('future-hybrid-'))).toBe(true);
  });

  it('valida la configuración del test y detecta errores estructurales', () => {
    const validConfig = getTravelerQuizConfig();
    expect(validateTravelerQuizConfig(validConfig).valid).toBe(true);

    const invalidConfig = cloneTravelerQuizConfig(validConfig);
    const bad = {
      ...invalidConfig,
      recommendationCount: 99,
      questions: [],
    };
    const check = validateTravelerQuizConfig(bad);
    expect(check.valid).toBe(false);
    expect(check.errors.length).toBeGreaterThanOrEqual(2);
  });

  it('analiza todas las combinaciones posibles (1.024) y reporta distribución por especie y perfil', () => {
    const analysis = analyzeTravelerQuizOutcomes();
    expect(analysis.sampled).toBe(false);
    expect(analysis.totalCombinations).toBe(1024);
    expect(analysis.evaluatedCombinations).toBe(1024);
    expect(analysis.speciesOutcomes).toHaveLength(getPlayableCharacters().length);
    expect(analysis.profileOutcomes).toHaveLength(8);

    // La suma de #1 Afinidad en todos los personajes debe igualar exactamente los 1.024 caminos
    const totalTop1 = analysis.speciesOutcomes.reduce((acc, row) => acc + row.top1Count, 0);
    expect(totalTop1).toBe(1024);

    // Cada especie que aparece como #1 incluye un ejemplo exacto de respuestas que la produce como #1
    for (const row of analysis.speciesOutcomes) {
      if (row.top1Count > 0) {
        expect(row.sampleTop1Answers).not.toBeNull();
        const check = evaluateTravelerQuiz(row.sampleTop1Answers!);
        expect(check.recommendations[0].species.id).toBe(row.species.id);
      }
    }
  });
});
