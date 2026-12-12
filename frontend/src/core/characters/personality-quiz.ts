import rawQuizData from './quiz-data.json';
import { CHARACTER_STAT_LIST, getPlayableCharacters } from './catalog';
import type { CharacterSpeciesDefinition, CharacterStatKey, CharacterStats } from './types';

export interface QuizOption {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
  readonly weights: Readonly<Partial<Record<CharacterStatKey, number>>>;
}

export interface QuizQuestion {
  readonly id: string;
  readonly chapter: string;
  readonly prompt: string;
  readonly options: readonly QuizOption[];
}

export interface QuizProfileCopy {
  readonly title: string;
  readonly subtitle: string;
}

export interface TravelerQuizConfig {
  readonly recommendationCount: number;
  readonly profiles: Readonly<Record<CharacterStatKey, QuizProfileCopy>>;
  readonly questions: readonly QuizQuestion[];
}

export interface QuizArchetypeProfile {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly dominantStats: readonly [CharacterStatKey, CharacterStatKey];
}

export interface QuizSpeciesRecommendation {
  readonly species: CharacterSpeciesDefinition;
  readonly rank: number;
  readonly affinityPercent: number;
  readonly highlightStats: readonly CharacterStatKey[];
}

export interface QuizEvaluationResult {
  readonly profile: QuizArchetypeProfile;
  readonly statScores: Readonly<CharacterStats>;
  readonly recommendations: readonly QuizSpeciesRecommendation[];
}

export interface QuizValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
}

export interface QuizSpeciesOutcomeStats {
  readonly species: CharacterSpeciesDefinition;
  readonly top1Count: number;
  readonly top1Percent: number;
  readonly topNCount: number;
  readonly topNPercent: number;
  readonly sampleTop1Answers: Readonly<Record<string, string>> | null;
}

export interface QuizProfileOutcomeStats {
  readonly statKey: CharacterStatKey;
  readonly title: string;
  readonly count: number;
  readonly percent: number;
}

export interface QuizOutcomeAnalysis {
  readonly totalCombinations: number;
  readonly evaluatedCombinations: number;
  readonly sampled: boolean;
  readonly recommendationCount: number;
  readonly speciesOutcomes: readonly QuizSpeciesOutcomeStats[];
  readonly profileOutcomes: readonly QuizProfileOutcomeStats[];
}

export const MIN_QUIZ_WEIGHT = 0;
export const MAX_QUIZ_WEIGHT = 5;
export const MIN_QUIZ_RECOMMENDATIONS = 3;
export const MAX_QUIZ_RECOMMENDATIONS = 6;
export const TRAVELER_QUIZ_RECOMMENDATION_COUNT = 5;

const MAX_EXACT_COMBINATIONS = 8192;

export function cloneTravelerQuizConfig(config: TravelerQuizConfig): TravelerQuizConfig {
  const clonedProfiles = {} as Record<CharacterStatKey, QuizProfileCopy>;
  for (const meta of CHARACTER_STAT_LIST) {
    const src = config.profiles[meta.key];
    clonedProfiles[meta.key] = {
      title: src?.title ?? meta.label,
      subtitle: src?.subtitle ?? meta.description,
    };
  }

  return {
    recommendationCount: config.recommendationCount,
    profiles: clonedProfiles,
    questions: config.questions.map((q) => ({
      id: q.id,
      chapter: q.chapter,
      prompt: q.prompt,
      options: q.options.map((opt) => ({
        id: opt.id,
        label: opt.label,
        hint: opt.hint,
        weights: { ...opt.weights },
      })),
    })),
  };
}

let liveQuizConfig: TravelerQuizConfig = cloneTravelerQuizConfig(
  rawQuizData as unknown as TravelerQuizConfig
);

export const TRAVELER_QUIZ_QUESTIONS: readonly QuizQuestion[] = liveQuizConfig.questions;

export function getTravelerQuizConfig(): TravelerQuizConfig {
  return liveQuizConfig;
}

export function getTravelerQuizQuestions(): readonly QuizQuestion[] {
  return liveQuizConfig.questions;
}

export function validateTravelerQuizConfig(config: TravelerQuizConfig): QuizValidationResult {
  const errors: string[] = [];

  if (
    !Number.isInteger(config.recommendationCount) ||
    config.recommendationCount < MIN_QUIZ_RECOMMENDATIONS ||
    config.recommendationCount > MAX_QUIZ_RECOMMENDATIONS
  ) {
    errors.push(
      `La cantidad de cartas recomendadas debe ser un entero entre ${MIN_QUIZ_RECOMMENDATIONS} y ${MAX_QUIZ_RECOMMENDATIONS}.`
    );
  }

  for (const meta of CHARACTER_STAT_LIST) {
    const prof = config.profiles?.[meta.key];
    if (!prof || !prof.title.trim() || !prof.subtitle.trim()) {
      errors.push(`El perfil de resultado para "${meta.label}" necesita título y subtítulo.`);
    }
  }

  if (!Array.isArray(config.questions) || config.questions.length === 0) {
    errors.push('El test debe tener al menos una pregunta.');
  } else {
    const seenQIds = new Set<string>();
    for (let qi = 0; qi < config.questions.length; qi++) {
      const q = config.questions[qi];
      if (!q.id.trim()) {
        errors.push(`La pregunta #${qi + 1} necesita un identificador.`);
      } else if (seenQIds.has(q.id)) {
        errors.push(`ID de pregunta duplicado: "${q.id}".`);
      }
      seenQIds.add(q.id);

      if (!q.chapter.trim()) {
        errors.push(`La pregunta #${qi + 1} necesita un título de capítulo.`);
      }
      if (!q.prompt.trim()) {
        errors.push(`La pregunta #${qi + 1} necesita un enunciado.`);
      }
      if (!Array.isArray(q.options) || q.options.length < 2) {
        errors.push(`La pregunta #${qi + 1} debe tener al menos 2 opciones.`);
        continue;
      }

      const seenOptIds = new Set<string>();
      for (let oi = 0; oi < q.options.length; oi++) {
        const opt = q.options[oi];
        if (!opt.id.trim()) {
          errors.push(`La opción #${oi + 1} de la pregunta #${qi + 1} necesita un ID.`);
        } else if (seenOptIds.has(opt.id)) {
          errors.push(`ID de opción duplicado "${opt.id}" en la pregunta #${qi + 1}.`);
        }
        seenOptIds.add(opt.id);

        if (!opt.label.trim()) {
          errors.push(`La opción #${oi + 1} de la pregunta #${qi + 1} no puede estar vacía.`);
        }

        let weightSum = 0;
        for (const meta of CHARACTER_STAT_LIST) {
          const w = opt.weights?.[meta.key];
          if (w === undefined || w === 0) continue;
          if (!Number.isInteger(w) || w < MIN_QUIZ_WEIGHT || w > MAX_QUIZ_WEIGHT) {
            errors.push(
              `Peso inválido para ${meta.label} en pregunta #${qi + 1}, opción #${oi + 1} (debe ser entero ${MIN_QUIZ_WEIGHT}..${MAX_QUIZ_WEIGHT}).`
            );
          } else {
            weightSum += w;
          }
        }
        if (weightSum <= 0) {
          errors.push(
            `La opción #${oi + 1} de la pregunta #${qi + 1} debe sumar al menos 1 punto en algún atributo.`
          );
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

export function applyTravelerQuizConfigUpdates(nextConfig: TravelerQuizConfig): void {
  const check = validateTravelerQuizConfig(nextConfig);
  if (!check.valid) {
    throw new Error(`Configuración del test inválida: ${check.errors[0]}`);
  }
  liveQuizConfig = cloneTravelerQuizConfig(nextConfig);
}

function createEmptyStatScores(): Record<CharacterStatKey, number> {
  return {
    fuerza: 0,
    agilidad: 0,
    inteligencia: 0,
    resistencia: 0,
    destreza: 0,
    carisma: 0,
    suerte: 0,
    energia: 0,
  };
}

/**
 * Suma los pesos de las opciones seleccionadas para obtener el vector de afinidad
 * sobre los 8 atributos base.
 */
export function computeQuizStatScores(
  answers: Readonly<Record<string, string>>,
  questions: readonly QuizQuestion[] = liveQuizConfig.questions
): CharacterStats {
  const scores = createEmptyStatScores();

  for (const question of questions) {
    const selectedOptionId = answers[question.id];
    if (!selectedOptionId) continue;
    const option = question.options.find((item) => item.id === selectedOptionId);
    if (!option) continue;

    for (const stat of CHARACTER_STAT_LIST) {
      const weight = option.weights[stat.key];
      if (typeof weight === 'number' && Number.isFinite(weight)) {
        scores[stat.key] += weight;
      }
    }
  }

  return scores;
}

function getSortedStatsByValue(stats: Readonly<CharacterStats>): CharacterStatKey[] {
  return [...CHARACTER_STAT_LIST]
    .map((meta) => meta.key)
    .sort((a, b) => {
      const diff = stats[b] - stats[a];
      if (diff !== 0) return diff;
      return a.localeCompare(b);
    });
}

function computeCosineSimilarity(
  playerScores: Readonly<CharacterStats>,
  speciesStats: Readonly<CharacterStats>
): number {
  let dot = 0;
  let magPlayer = 0;
  let magSpecies = 0;

  // Centramos levemente los stats de la especie alrededor de su media (~3.125)
  // para premiar sus fortalezas distintivas en lugar de solo su suma constante de 25 pts.
  const meanSpecies = 25 / CHARACTER_STAT_LIST.length;

  for (const meta of CHARACTER_STAT_LIST) {
    const p = playerScores[meta.key];
    const s = Math.max(0.25, speciesStats[meta.key] - meanSpecies + 2.25);
    dot += p * s;
    magPlayer += p * p;
    magSpecies += s * s;
  }

  if (magPlayer <= 0 || magSpecies <= 0) {
    return 0.5;
  }

  return dot / (Math.sqrt(magPlayer) * Math.sqrt(magSpecies));
}

function computeTopStatAlignment(
  dominantStats: readonly CharacterStatKey[],
  speciesStats: Readonly<CharacterStats>
): number {
  const primary = speciesStats[dominantStats[0]] / 6;
  const secondary = speciesStats[dominantStats[1]] / 6;
  const tertiary = speciesStats[dominantStats[2]] / 6;
  return primary * 0.5 + secondary * 0.32 + tertiary * 0.18;
}

/**
 * Evalúa las respuestas del Test del Viajero y devuelve las `count` (por defecto las
 * configuradas en `quiz-data.json`, 5) especies jugables más afines.
 *
 * 100 % escalable: consulta dinámicamente las especies elegibles (`candidates`,
 * por defecto `getPlayableCharacters()`), de modo que al sumar los híbridos
 * restantes al catálogo no hace falta modificar el motor del test.
 */
export function evaluateTravelerQuiz(
  answers: Readonly<Record<string, string>>,
  options?: {
    candidates?: readonly CharacterSpeciesDefinition[];
    count?: number;
    questions?: readonly QuizQuestion[];
    config?: TravelerQuizConfig;
  }
): QuizEvaluationResult {
  const activeConfig = options?.config ?? liveQuizConfig;
  const questions = options?.questions ?? activeConfig.questions;
  const rawCandidates = options?.candidates ?? getPlayableCharacters();
  const candidates = rawCandidates.filter(
    (entry) => entry.playable && entry.spriteSheetUrl !== null
  );
  const targetCount = Math.min(
    Math.max(1, options?.count ?? activeConfig.recommendationCount),
    candidates.length
  );

  const statScores = computeQuizStatScores(answers, questions);
  const rankedPlayerStats = getSortedStatsByValue(statScores);
  const primaryStat = rankedPlayerStats[0];
  const secondaryStat = rankedPlayerStats[1];
  const primaryMeta = activeConfig.profiles[primaryStat];

  const profile: QuizArchetypeProfile = {
    id: `${primaryStat}-${secondaryStat}`,
    title: primaryMeta.title,
    subtitle: primaryMeta.subtitle,
    dominantStats: [primaryStat, secondaryStat],
  };

  interface ScoredCandidate {
    species: CharacterSpeciesDefinition;
    rawScore: number;
    highlightStats: CharacterStatKey[];
  }

  const scored: ScoredCandidate[] = candidates.map((species) => {
    const cosine = computeCosineSimilarity(statScores, species.baseStats);
    const topAlign = computeTopStatAlignment(rankedPlayerStats, species.baseStats);
    const rawScore = cosine * 0.58 + topAlign * 0.42;

    const speciesTopStats = getSortedStatsByValue(species.baseStats).slice(0, 2);
    return {
      species,
      rawScore,
      highlightStats: speciesTopStats,
    };
  });

  scored.sort((a, b) => {
    const diff = b.rawScore - a.rawScore;
    if (Math.abs(diff) > 1e-6) return diff;
    return a.species.id.localeCompare(b.species.id);
  });

  // Selección con penalización muy sutil por repetición excesiva de especie padre
  // para que, especialmente al escalar a 36 híbridos, las 5 cartas sean variadas y ricas.
  const remaining = [...scored];
  const chosen: ScoredCandidate[] = [];
  const parentUsage = new Map<string, number>();

  while (chosen.length < targetCount && remaining.length > 0) {
    if (chosen.length === 0) {
      const best = remaining.shift()!;
      chosen.push(best);
      for (const parent of best.species.parentSpecies) {
        parentUsage.set(parent, (parentUsage.get(parent) ?? 0) + 1);
      }
      continue;
    }

    let bestIndex = 0;
    let bestAdjusted = -Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const item = remaining[i];
      let overlapPenalty = 0;
      for (const parent of item.species.parentSpecies) {
        const count = parentUsage.get(parent) ?? 0;
        if (count >= 2) {
          overlapPenalty += 0.032 * (count - 1);
        } else if (count === 1) {
          overlapPenalty += 0.01;
        }
      }
      const adjusted = item.rawScore - overlapPenalty;
      if (adjusted > bestAdjusted) {
        bestAdjusted = adjusted;
        bestIndex = i;
      }
    }

    const picked = remaining.splice(bestIndex, 1)[0];
    chosen.push(picked);
    for (const parent of picked.species.parentSpecies) {
      parentUsage.set(parent, (parentUsage.get(parent) ?? 0) + 1);
    }
  }

  const topRaw = chosen[0]?.rawScore ?? 1;
  const bottomRaw = scored[scored.length - 1]?.rawScore ?? 0;
  const spread = Math.max(0.12, topRaw - bottomRaw);

  const recommendations: QuizSpeciesRecommendation[] = chosen.map((item, idx) => {
    const normalized = Math.max(0, Math.min(1, (item.rawScore - bottomRaw) / spread));
    const affinityPercent = Math.round(74 + normalized * 24 - idx * 0.4);
    return {
      species: item.species,
      rank: idx + 1,
      affinityPercent: Math.max(70, Math.min(99, affinityPercent)),
      highlightStats: item.highlightStats,
    };
  });

  return {
    profile,
    statScores,
    recommendations,
  };
}

/**
 * Analiza todas las combinaciones posibles de respuestas del Test del Viajero
 * (o una muestra determinista si superan `MAX_EXACT_COMBINATIONS`) para reportar
 * qué especies y qué perfiles de personalidad pueden salir y con qué frecuencia.
 */
export function analyzeTravelerQuizOutcomes(options?: {
  config?: TravelerQuizConfig;
  candidates?: readonly CharacterSpeciesDefinition[];
}): QuizOutcomeAnalysis {
  const config = options?.config ?? liveQuizConfig;
  const rawCandidates = options?.candidates ?? getPlayableCharacters();
  const candidates = rawCandidates.filter(
    (entry) => entry.playable && entry.spriteSheetUrl !== null
  );
  const questions = config.questions.filter((q) => q.options.length > 0);

  let totalCombinations = questions.length > 0 ? 1 : 0;
  for (const q of questions) {
    totalCombinations *= q.options.length;
  }

  const top1Counts = new Map<string, number>();
  const topNCounts = new Map<string, number>();
  const sampleTop1 = new Map<string, Record<string, string>>();
  const profileCounts = new Map<CharacterStatKey, number>();

  for (const species of candidates) {
    top1Counts.set(species.id, 0);
    topNCounts.set(species.id, 0);
  }
  for (const meta of CHARACTER_STAT_LIST) {
    profileCounts.set(meta.key, 0);
  }

  let evaluatedCombinations = 0;
  const sampled = totalCombinations > MAX_EXACT_COMBINATIONS;

  const recordPath = (answers: Record<string, string>): void => {
    const result = evaluateTravelerQuiz(answers, { config, candidates });
    evaluatedCombinations += 1;

    const primaryStat = result.profile.dominantStats[0];
    profileCounts.set(primaryStat, (profileCounts.get(primaryStat) ?? 0) + 1);

    result.recommendations.forEach((rec, idx) => {
      const id = rec.species.id;
      topNCounts.set(id, (topNCounts.get(id) ?? 0) + 1);
      if (idx === 0) {
        top1Counts.set(id, (top1Counts.get(id) ?? 0) + 1);
        if (!sampleTop1.has(id)) {
          sampleTop1.set(id, { ...answers });
        }
      }
    });
  };

  if (totalCombinations > 0 && candidates.length > 0) {
    if (!sampled) {
      const currentAnswers: Record<string, string> = {};
      const walk = (qIdx: number): void => {
        if (qIdx >= questions.length) {
          recordPath(currentAnswers);
          return;
        }
        const q = questions[qIdx];
        for (const opt of q.options) {
          currentAnswers[q.id] = opt.id;
          walk(qIdx + 1);
        }
      };
      walk(0);
    } else {
      // Muestreo determinista LCG cuando hay muchísimas preguntas (> 8.192 caminos)
      let seed = 133742;
      const nextRand = (): number => {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        return seed / 0x100000000;
      };
      for (let i = 0; i < MAX_EXACT_COMBINATIONS; i++) {
        const answers: Record<string, string> = {};
        for (const q of questions) {
          const idx = Math.floor(nextRand() * q.options.length);
          answers[q.id] = q.options[idx].id;
        }
        recordPath(answers);
      }
    }
  }

  const denom = Math.max(1, evaluatedCombinations);

  const speciesOutcomes: QuizSpeciesOutcomeStats[] = candidates
    .map((species) => {
      const top1Count = top1Counts.get(species.id) ?? 0;
      const topNCount = topNCounts.get(species.id) ?? 0;
      return {
        species,
        top1Count,
        top1Percent: Math.round((top1Count / denom) * 1000) / 10,
        topNCount,
        topNPercent: Math.round((topNCount / denom) * 1000) / 10,
        sampleTop1Answers: sampleTop1.get(species.id) ?? null,
      };
    })
    .sort((a, b) => {
      if (b.top1Count !== a.top1Count) return b.top1Count - a.top1Count;
      if (b.topNCount !== a.topNCount) return b.topNCount - a.topNCount;
      return a.species.latinName.localeCompare(b.species.latinName);
    });

  const profileOutcomes: QuizProfileOutcomeStats[] = CHARACTER_STAT_LIST.map((meta) => {
    const count = profileCounts.get(meta.key) ?? 0;
    return {
      statKey: meta.key,
      title: config.profiles[meta.key]?.title ?? meta.label,
      count,
      percent: Math.round((count / denom) * 1000) / 10,
    };
  }).sort((a, b) => b.count - a.count);

  return {
    totalCombinations,
    evaluatedCombinations,
    sampled,
    recommendationCount: Math.min(config.recommendationCount, candidates.length),
    speciesOutcomes,
    profileOutcomes,
  };
}
