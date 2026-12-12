import {
  applyCharacterCatalogUpdates,
  cloneCharacterSpecies,
  getCharacterCatalog,
  validateCharacterSpeciesEntry,
  type CharacterSpeciesDefinition,
} from '../../core/characters';

const DEV_CHARACTERS_ENDPOINT = '/__dev/characters';

export type SaveCharactersOutcome =
  | { ok: true; characters: CharacterSpeciesDefinition[]; persistedToDisk: boolean }
  | { ok: false; error: string };

/**
 * Repositorio exclusivo de desarrollo (`import.meta.env.DEV`) para leer y guardar
 * el catálogo de personajes y stats en `src/core/characters/catalog-data.json`
 * mediante el middleware Vite `/__dev/characters`.
 */
export class DevCharactersRepository {
  public async loadCatalog(): Promise<CharacterSpeciesDefinition[]> {
    try {
      const res = await fetch(DEV_CHARACTERS_ENDPOINT, { cache: 'no-store' });
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          characters?: CharacterSpeciesDefinition[];
        };
        if (data.ok && Array.isArray(data.characters) && data.characters.length > 0) {
          return data.characters.map((entry) => cloneCharacterSpecies(entry));
        }
      }
    } catch {
      // Respaldo al catálogo en memoria si el middleware dev no responde
    }
    return getCharacterCatalog().map((entry) => cloneCharacterSpecies(entry));
  }

  public async saveCatalog(
    entries: readonly CharacterSpeciesDefinition[]
  ): Promise<SaveCharactersOutcome> {
    const cleaned = entries.map((entry) => ({
      ...cloneCharacterSpecies(entry),
      latinName: entry.latinName.trim(),
      commonName: entry.commonName.trim(),
      archetype: entry.archetype.trim(),
      description: entry.description.trim(),
    }));

    for (const entry of cleaned) {
      const check = validateCharacterSpeciesEntry(entry);
      if (!check.valid) {
        return {
          ok: false,
          error: `${entry.latinName || entry.id}: ${check.errors[0]}`,
        };
      }
    }

    try {
      const res = await fetch(DEV_CHARACTERS_ENDPOINT, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ characters: cleaned }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        characters?: CharacterSpeciesDefinition[];
        error?: string;
      };

      if (!res.ok || !data.ok) {
        return {
          ok: false,
          error: data.error ?? 'No se pudo guardar catalog-data.json en disco.',
        };
      }

      applyCharacterCatalogUpdates(cleaned);
      return {
        ok: true,
        characters: cleaned,
        persistedToDisk: true,
      };
    } catch {
      // Si el servidor Vite no expone el endpoint, aplicamos al menos en memoria
      applyCharacterCatalogUpdates(cleaned);
      return {
        ok: true,
        characters: cleaned,
        persistedToDisk: false,
      };
    }
  }
}

export function downloadCharactersCatalogJson(
  entries: readonly CharacterSpeciesDefinition[]
): void {
  const payload = JSON.stringify(entries, null, 2) + '\n';
  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'catalog-data.json';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
