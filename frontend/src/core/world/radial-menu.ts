export const RADIAL_CLOCK_SLOTS_COUNT = 12;
/** Casillero 8 del reloj: «Volver» (cerrar/deseleccionar) en página 1, o «Anterior» en páginas > 1. */
export const RADIAL_BACK_SLOT = 8;
/** Casillero 4 del reloj: «Siguiente» cuando las opciones superan los casilleros disponibles. */
export const RADIAL_NEXT_SLOT = 4;

/**
 * Orden equilibrado de llenado alrededor del objeto (arriba y costados primero),
 * reservando siempre el casillero 8 para Volver/Anterior y dejando el 4 al final
 * para poder cederlo a «Siguiente» cuando haya más de 11 acciones.
 */
export const RADIAL_ACTION_FILL_ORDER_PAGED: readonly number[] = [
  12, 2, 10, 3, 9, 1, 11, 5, 7, 6,
];

export const RADIAL_ACTION_FILL_ORDER_SINGLE_PAGE: readonly number[] = [
  ...RADIAL_ACTION_FILL_ORDER_PAGED,
  RADIAL_NEXT_SLOT,
];

export interface RadialMenuSubmenuInput {
  readonly title: string;
  readonly icon: string;
  readonly subtitle?: string;
  readonly actions: readonly RadialMenuActionInput[];
}

export interface RadialMenuActionInput {
  readonly id: string;
  readonly label: string;
  readonly icon: string;
  readonly badge?: string;
  readonly primary?: boolean;
  readonly disabled?: boolean;
  readonly tooltip?: string;
  readonly submenu?: RadialMenuSubmenuInput;
}

export type RadialSlotRole = 'action' | 'back' | 'prev' | 'next' | 'empty';

export interface RadialClockSlot {
  /** Posición de reloj: 1..12 (12 arriba, 3 derecha, 6 abajo, 9 izquierda). */
  readonly clockNumber: number;
  /** Ángulo central en grados en sistema estándar SVG (0° = derecha, -90° = arriba). */
  readonly midAngleDeg: number;
  readonly startAngleDeg: number;
  readonly endAngleDeg: number;
  readonly role: RadialSlotRole;
  readonly label?: string;
  readonly icon?: string;
  readonly badge?: string;
  readonly actionId?: string;
  readonly primary?: boolean;
  readonly disabled?: boolean;
  readonly hasSubmenu?: boolean;
  readonly tooltip?: string;
}

export interface RadialClockLayout {
  readonly page: number;
  readonly totalPages: number;
  readonly hasPagination: boolean;
  /** Los 12 casilleros en orden `1..12`. */
  readonly slots: readonly RadialClockSlot[];
}

/**
 * Convierte un número de reloj (`1..12`) al ángulo central en grados para SVG
 * (`12` = `-90°`, `3` = `0°`, `6` = `90°`, `9` = `180°`).
 */
export function clockNumberToAngleDeg(clockNumber: number): number {
  return (clockNumber % 12) * 30 - 90;
}

/**
 * Distribuye cualquier lista de acciones en una rueda de 12 casilleros tipo reloj:
 * - Si hay `<= 11` acciones: 1 página; casillero `8` = «Volver» (deseleccionar) y hasta 11 acciones en los demás.
 * - Si hay `> 11` acciones: paginación de 10 acciones por página; casillero `8` = «Volver» en pág. 1 / «Anterior» en pág. > 1,
 *   y casillero `4` = «Siguiente» mientras exista una página posterior.
 */
export function computeRadialClockLayout(
  actions: readonly RadialMenuActionInput[],
  requestedPage = 0,
  hasParentMenu = false
): RadialClockLayout {
  const maxSinglePage = RADIAL_ACTION_FILL_ORDER_SINGLE_PAGE.length; // 11
  const perPageWhenPaged = RADIAL_ACTION_FILL_ORDER_PAGED.length; // 10
  const hasPagination = actions.length > maxSinglePage;
  const totalPages = hasPagination ? Math.ceil(actions.length / perPageWhenPaged) : 1;
  const page = Math.max(0, Math.min(totalPages - 1, Math.floor(requestedPage)));

  const fillOrder = hasPagination
    ? RADIAL_ACTION_FILL_ORDER_PAGED
    : RADIAL_ACTION_FILL_ORDER_SINGLE_PAGE;
  const pageSlice = hasPagination
    ? actions.slice(page * perPageWhenPaged, (page + 1) * perPageWhenPaged)
    : actions;

  const assignedByClock = new Map<
    number,
    {
      role: RadialSlotRole;
      label: string;
      icon: string;
      badge?: string;
      actionId?: string;
      primary?: boolean;
      disabled?: boolean;
      hasSubmenu?: boolean;
      tooltip?: string;
    }
  >();

  // Casillero 8: Volver (en pág. 1: al menú padre si es submenú, o cerrar/deseleccionar) o Anterior (en págs. > 1)
  if (page === 0) {
    assignedByClock.set(RADIAL_BACK_SLOT, {
      role: 'back',
      label: 'Volver',
      icon: hasParentMenu ? '↩' : '✕',
      tooltip: hasParentMenu ? 'Volver al menú anterior' : 'Cerrar y deseleccionar (Esc)',
    });
  } else {
    assignedByClock.set(RADIAL_BACK_SLOT, {
      role: 'prev',
      label: 'Anterior',
      icon: '←',
      tooltip: `Volver a página ${page}/${totalPages}`,
    });
  }

  // Casillero 4: Siguiente (solo si hay página siguiente)
  if (hasPagination && page < totalPages - 1) {
    assignedByClock.set(RADIAL_NEXT_SLOT, {
      role: 'next',
      label: 'Siguiente',
      icon: '→',
      tooltip: `Ver página ${page + 2}/${totalPages}`,
    });
  }

  // Ubicar las acciones de la página actual según el orden equilibrado alrededor del centro
  for (let i = 0; i < pageSlice.length && i < fillOrder.length; i += 1) {
    const slotNum = fillOrder[i];
    const action = pageSlice[i];
    assignedByClock.set(slotNum, {
      role: 'action',
      label: action.label,
      icon: action.icon,
      badge: action.badge,
      actionId: action.id,
      primary: action.primary,
      disabled: action.disabled,
      hasSubmenu: Boolean(action.submenu),
      tooltip: action.tooltip ?? action.label,
    });
  }

  const slots: RadialClockSlot[] = [];
  for (let clockNumber = 1; clockNumber <= RADIAL_CLOCK_SLOTS_COUNT; clockNumber += 1) {
    const midAngleDeg = clockNumberToAngleDeg(clockNumber);
    const assigned = assignedByClock.get(clockNumber);
    slots.push({
      clockNumber,
      midAngleDeg,
      startAngleDeg: midAngleDeg - 15,
      endAngleDeg: midAngleDeg + 15,
      role: assigned?.role ?? 'empty',
      ...(assigned
        ? {
            label: assigned.label,
            icon: assigned.icon,
            badge: assigned.badge,
            actionId: assigned.actionId,
            primary: assigned.primary,
            disabled: assigned.disabled,
            hasSubmenu: assigned.hasSubmenu,
            tooltip: assigned.tooltip,
          }
        : {}),
    });
  }

  return {
    page,
    totalPages,
    hasPagination,
    slots,
  };
}
