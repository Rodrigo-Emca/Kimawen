export interface Vector2 {
  x: number;
  y: number;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem?(key: string): void;
}

export interface AudioSettings {
  sfxVolume: number;
  musicVolume: number;
  ambientVolume: number;
}

export type TitleMenuAction = 'nueva-partida' | 'continuar' | 'cuenta' | 'ajustes' | 'acerca';
