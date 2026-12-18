import { describe, expect, it } from 'vitest';
import {
  RADIAL_BACK_SLOT,
  RADIAL_CLOCK_SLOTS_COUNT,
  RADIAL_NEXT_SLOT,
  clockNumberToAngleDeg,
  computeRadialClockLayout,
  type RadialMenuActionInput,
} from '../src/core/world';

function makeActions(count: number): RadialMenuActionInput[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `act-${idx + 1}`,
    label: `Acción ${idx + 1}`,
    icon: '✦',
    primary: idx === 0,
  }));
}

function getSlot(
  layout: ReturnType<typeof computeRadialClockLayout>,
  clockNumber: number
) {
  const found = layout.slots.find((slot) => slot.clockNumber === clockNumber);
  if (!found) throw new Error(`Falta el casillero ${clockNumber}`);
  return found;
}

describe('Menú radial tipo reloj de 12 casilleros', () => {
  it('mapea los números del reloj a sus ángulos SVG exactos', () => {
    expect(clockNumberToAngleDeg(12)).toBe(-90);
    expect(clockNumberToAngleDeg(3)).toBe(0);
    expect(clockNumberToAngleDeg(6)).toBe(90);
    expect(clockNumberToAngleDeg(9)).toBe(180);
    expect(clockNumberToAngleDeg(4)).toBe(30);
    expect(clockNumberToAngleDeg(8)).toBe(150);
  });

  it('siempre genera 12 casilleros y reserva el 8 para Volver con pocas opciones', () => {
    const layout = computeRadialClockLayout(makeActions(3), 0);

    expect(layout.slots).toHaveLength(RADIAL_CLOCK_SLOTS_COUNT);
    expect(layout.hasPagination).toBe(false);
    expect(layout.totalPages).toBe(1);
    expect(layout.page).toBe(0);

    const slot8 = getSlot(layout, RADIAL_BACK_SLOT);
    expect(slot8.role).toBe('back');
    expect(slot8.label).toBe('Volver');

    // Las 3 acciones se distribuyen arriba y a los costados (12, 2, 10)
    expect(getSlot(layout, 12).actionId).toBe('act-1');
    expect(getSlot(layout, 2).actionId).toBe('act-2');
    expect(getSlot(layout, 10).actionId).toBe('act-3');

    // Casillero 4 queda vacío porque no se requiere paginación
    expect(getSlot(layout, RADIAL_NEXT_SLOT).role).toBe('empty');

    const emptySlots = layout.slots.filter((s) => s.role === 'empty');
    expect(emptySlots).toHaveLength(8);
  });

  it('admite hasta 11 acciones en una sola página usando el casillero 4 como acción', () => {
    const layout = computeRadialClockLayout(makeActions(11), 0);

    expect(layout.hasPagination).toBe(false);
    expect(layout.totalPages).toBe(1);
    expect(getSlot(layout, RADIAL_BACK_SLOT).role).toBe('back');
    expect(getSlot(layout, RADIAL_NEXT_SLOT).role).toBe('action');
    expect(getSlot(layout, RADIAL_NEXT_SLOT).actionId).toBe('act-11');
    expect(layout.slots.filter((s) => s.role === 'action')).toHaveLength(11);
  });

  it('activa paginación cuando hay más de 11 acciones: casillero 8 Volver/Anterior y casillero 4 Siguiente', () => {
    const actions = makeActions(23);

    // Página 1 (índice 0): 10 acciones, 8 = Volver, 4 = Siguiente
    const page0 = computeRadialClockLayout(actions, 0);
    expect(page0.hasPagination).toBe(true);
    expect(page0.totalPages).toBe(3);
    expect(page0.page).toBe(0);
    expect(getSlot(page0, RADIAL_BACK_SLOT).role).toBe('back');
    expect(getSlot(page0, RADIAL_BACK_SLOT).label).toBe('Volver');
    expect(getSlot(page0, RADIAL_NEXT_SLOT).role).toBe('next');
    expect(getSlot(page0, RADIAL_NEXT_SLOT).label).toBe('Siguiente');
    expect(page0.slots.filter((s) => s.role === 'action')).toHaveLength(10);

    // Página 2 (índice 1): 10 acciones, 8 = Anterior, 4 = Siguiente
    const page1 = computeRadialClockLayout(actions, 1);
    expect(page1.page).toBe(1);
    expect(getSlot(page1, RADIAL_BACK_SLOT).role).toBe('prev');
    expect(getSlot(page1, RADIAL_BACK_SLOT).label).toBe('Anterior');
    expect(getSlot(page1, RADIAL_NEXT_SLOT).role).toBe('next');
    expect(getSlot(page1, RADIAL_NEXT_SLOT).label).toBe('Siguiente');
    expect(getSlot(page1, 12).actionId).toBe('act-11');
    expect(page1.slots.filter((s) => s.role === 'action')).toHaveLength(10);

    // Página 3 (índice 2, última): 3 acciones, 8 = Anterior, 4 = vacío
    const page2 = computeRadialClockLayout(actions, 2);
    expect(page2.page).toBe(2);
    expect(getSlot(page2, RADIAL_BACK_SLOT).role).toBe('prev');
    expect(getSlot(page2, RADIAL_NEXT_SLOT).role).toBe('empty');
    expect(page2.slots.filter((s) => s.role === 'action')).toHaveLength(3);
    expect(getSlot(page2, 12).actionId).toBe('act-21');
    expect(getSlot(page2, 2).actionId).toBe('act-22');
    expect(getSlot(page2, 10).actionId).toBe('act-23');
  });

  it('acota páginas fuera de rango sin lanzar error', () => {
    const actions = makeActions(12);
    expect(computeRadialClockLayout(actions, -5).page).toBe(0);
    expect(computeRadialClockLayout(actions, 99).page).toBe(1);
  });

  it('cambia el icono y tooltip del casillero 8 en submenús para volver al nivel anterior y conserva badges', () => {
    const seedActions: RadialMenuActionInput[] = [
      { id: 'plant-seed:wheat', label: 'Trigo Dorado', icon: '🌾', badge: '×4', primary: true },
      { id: 'plant-seed:carrot', label: 'Zanahoria Dulce', icon: '🥕', badge: '×4' },
    ];
    const submenuLayout = computeRadialClockLayout(seedActions, 0, true);
    const slot8 = getSlot(submenuLayout, RADIAL_BACK_SLOT);
    expect(slot8.role).toBe('back');
    expect(slot8.label).toBe('Volver');
    expect(slot8.icon).toBe('↩');
    expect(slot8.tooltip).toContain('anterior');

    const slot12 = getSlot(submenuLayout, 12);
    expect(slot12.badge).toBe('×4');
    expect(slot12.label).toBe('Trigo Dorado');
  });
});
