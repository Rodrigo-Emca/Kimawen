import { describe, expect, it } from 'vitest';
import {
  createPlayerCharacterProfile,
  createStarterEquipmentState,
  equipItemFromBag,
  getDefaultPlayableCharacter,
} from '../src/core/characters';
import {
  createEmptySavePayload,
  CURRENT_SAVE_SCHEMA_VERSION,
  extractCharacterProfileFromSave,
  normalizeSavePayload,
  restoreEquipmentFromSaveInventory,
  serializeEquipmentToSaveInventory,
} from '../src/core/save';

describe('Contrato de guardado extensible KimawenSavePayloadV1 (#018)', () => {
  it('crea una partida inicial válida con todas las secciones presentes y defaults limpios', () => {
    const species = getDefaultPlayableCharacter();
    const profile = createPlayerCharacterProfile({
      name: 'Nube del Alba',
      gender: 'femenino',
      speciesId: species.id,
    });

    const payload = createEmptySavePayload(profile, {
      mapId: 'valle-inicial.json',
      location: { x: 14.5, z: 22.25, facingRad: 1.2 },
    });

    expect(payload.schemaVersion).toBe(CURRENT_SAVE_SCHEMA_VERSION);
    expect(payload.character.name).toBe('Nube del Alba');
    expect(payload.location).toEqual({
      mapId: 'valle-inicial.json',
      x: 14.5,
      z: 22.25,
      facingRad: 1.2,
    });
    expect(payload.economy.coins).toBe(0);
    expect(payload.inventory.chests).toEqual({});
    expect(payload.homestead.crops).toEqual([]);
    expect(payload.quests.completed).toEqual([]);
    expect(payload.worldFlags).toEqual({});

    const restoredProfile = extractCharacterProfileFromSave(payload);
    expect(restoredProfile?.name).toBe('Nube del Alba');
    expect(restoredProfile?.speciesId).toBe(species.id);
  });

  it('serializa y restaura equipamiento y bolsa preservando ítems equipados y descartando IDs desconocidos', () => {
    const starter = createStarterEquipmentState();
    const equipped = equipItemFromBag(starter, 0).state; // equipa Botas Ligeras
    const serialized = serializeEquipmentToSaveInventory(equipped, {
      'cofre-cabana': { label: 'Baúl principal', items: [{ itemId: 'res-valley-apple', qty: 3 }] },
    });

    expect(serialized.equippedIds.feet).toBe('feet-explorer-boots');
    expect(serialized.chests['cofre-cabana']?.items[0]).toEqual({
      itemId: 'res-valley-apple',
      qty: 3,
    });

    const restored = restoreEquipmentFromSaveInventory({
      ...serialized,
      bagItemIds: [...serialized.bagItemIds, 'item-inexistente-999'],
    });
    expect(restored.equipped.feet?.id).toBe('feet-explorer-boots');
    expect(restored.equipped.bag?.id).toBe('bag-traveler-basic');
    expect(restored.bagItems.some((item) => item.id === 'item-inexistente-999')).toBe(false);
  });

  it('normaliza payloads parciales o antiguos completando secciones futuras (homestead, quests, worldFlags)', () => {
    const species = getDefaultPlayableCharacter();
    const normalized = normalizeSavePayload({
      character: {
        name: 'Talo',
        gender: 'masculino',
        speciesId: species.id,
      },
      worldFlags: {
        mision_17_activa: true,
        puente_reparado: 1,
        etapa: 'bosque',
        invalido: { nested: true },
      },
      homestead: {
        mapId: 'parcela-talo',
        tileOverrides: [{ x: 4, y: 5, terrainId: 'tilled-soil' }],
        crops: [
          {
            plotKey: '4,5',
            cropId: 'trigo',
            stage: 2,
            wateredAt: '2026-12-16T18:00:00.000Z',
            plantedAt: '2026-12-16T17:00:00.000Z',
          },
        ],
      },
    });

    expect(normalized).not.toBeNull();
    expect(normalized?.schemaVersion).toBe(1);
    expect(normalized?.economy.coins).toBe(0);
    expect(normalized?.worldFlags).toEqual({
      mision_17_activa: true,
      puente_reparado: 1,
      etapa: 'bosque',
    });
    expect(normalized?.homestead.tileOverrides).toEqual([
      { x: 4, y: 5, terrainId: 'tilled-soil' },
    ]);
    expect(normalized?.homestead.crops).toHaveLength(1);
    expect(normalized?.quests).toEqual({ active: {}, completed: [] });
  });

  it('rechaza payloads sin personaje válido o con especie no jugable', () => {
    expect(normalizeSavePayload(null)).toBeNull();
    expect(normalizeSavePayload({ character: { name: '', gender: 'femenino', speciesId: 'x' } })).toBeNull();
    expect(
      normalizeSavePayload({
        character: { name: 'Puro', gender: 'masculino', speciesId: 'vulpes-vulpes' },
      })
    ).toBeNull();
  });
});
