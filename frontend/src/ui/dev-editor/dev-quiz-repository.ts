import {
  CHARACTER_STAT_LIST,
  applyTravelerQuizConfigUpdates,
  cloneTravelerQuizConfig,
  getTravelerQuizConfig,
  validateTravelerQuizConfig,
  type CharacterStatKey,
  type QuizProfileCopy,
  type TravelerQuizConfig,
} from '../../core/characters';

const DEV_QUIZ_ENDPOINT = '/__dev/quiz';

export type SaveQuizOutcome =
  | { ok: true; quiz: TravelerQuizConfig; persistedToDisk: boolean }
  | { ok: false; error: string };

function cleanQuizConfig(config: TravelerQuizConfig): TravelerQuizConfig {
  const cleanedProfiles = {} as Record<CharacterStatKey, QuizProfileCopy>;
  for (const meta of CHARACTER_STAT_LIST) {
    const src = config.profiles[meta.key];
    cleanedProfiles[meta.key] = {
      title: (src?.title ?? meta.label).trim(),
      subtitle: (src?.subtitle ?? meta.description).trim(),
    };
  }

  return {
    recommendationCount: config.recommendationCount,
    profiles: cleanedProfiles,
    questions: config.questions.map((q) => ({
      id: q.id.trim(),
      chapter: q.chapter.trim(),
      prompt: q.prompt.trim(),
      options: q.options.map((opt) => {
        const cleanedWeights: Partial<Record<CharacterStatKey, number>> = {};
        for (const meta of CHARACTER_STAT_LIST) {
          const val = opt.weights[meta.key];
          if (typeof val === 'number' && val > 0) {
            cleanedWeights[meta.key] = val;
          }
        }
        return {
          id: opt.id.trim(),
          label: opt.label.trim(),
          hint: opt.hint.trim(),
          weights: cleanedWeights,
        };
      }),
    })),
  };
}

/**
 * Repositorio exclusivo de desarrollo (`import.meta.env.DEV`) para leer y guardar
 * la configuración del Test del Viajero en `src/core/characters/quiz-data.json`
 * mediante el middleware Vite `/__dev/quiz`.
 */
export class DevQuizRepository {
  public async loadConfig(): Promise<TravelerQuizConfig> {
    try {
      const res = await fetch(DEV_QUIZ_ENDPOINT, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; quiz?: TravelerQuizConfig };
        if (data.ok && data.quiz) {
          return cloneTravelerQuizConfig(data.quiz);
        }
      }
    } catch {
      // Respaldo a configuración en memoria
    }
    return cloneTravelerQuizConfig(getTravelerQuizConfig());
  }

  public async saveConfig(config: TravelerQuizConfig): Promise<SaveQuizOutcome> {
    const cleaned = cleanQuizConfig(config);
    const check = validateTravelerQuizConfig(cleaned);
    if (!check.valid) {
      return { ok: false, error: check.errors[0] };
    }

    try {
      const res = await fetch(DEV_QUIZ_ENDPOINT, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ quiz: cleaned }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        quiz?: TravelerQuizConfig;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        return {
          ok: false,
          error: data.error ?? 'No se pudo guardar quiz-data.json en disco.',
        };
      }

      applyTravelerQuizConfigUpdates(cleaned);
      return { ok: true, quiz: cleaned, persistedToDisk: true };
    } catch {
      applyTravelerQuizConfigUpdates(cleaned);
      return { ok: true, quiz: cleaned, persistedToDisk: false };
    }
  }
}

export function downloadQuizConfigJson(config: TravelerQuizConfig): void {
  const payload = JSON.stringify(cleanQuizConfig(config), null, 2) + '\n';
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'quiz-data.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
