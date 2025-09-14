import { PlatformConfig } from 'homebridge';

export type FanSpeed = 'silent' | 'standard' | 'turbo' | 'max' | 'custom';
export type WaterLevel = 'low' | 'medium' | 'high';

export interface RoomConfig {
  id: string;
  name: string;
  enabled?: boolean;
}

export interface Zone {
  name: string;
  coordinates: [number, number, number, number]; // [x1, y1, x2, y2]
  cleanings?: number; // Nombre de passages
}

export interface Spot {
  name: string;
  coordinates: [number, number]; // [x, y]
}

export interface Schedule {
  enabled: boolean;
  days: number[]; // 0-6 (0 = dimanche)
  hour: number;
  minute: number;
  rooms?: string[]; // IDs des pièces à nettoyer
  fanSpeed?: FanSpeed;
  waterLevel?: WaterLevel;
}

export interface DreameVacuumConfig extends PlatformConfig {
  // Configuration de base
  name: string;
  email?: string; // Requis pour la découverte automatique
  password?: string; // Requis pour la découverte automatique
  token?: string; // Optionnel, pour configuration manuelle
  deviceId?: string; // Optionnel, pour configuration manuelle
  address?: string; // Optionnel, pour configuration manuelle
  countryCode?: string;
  refreshInterval?: number;
  debug?: boolean;
  
  // Fonctionnalités avancées
  defaultFanSpeed?: FanSpeed;
  defaultWaterLevel?: WaterLevel;
  enableMop?: boolean;
  
  // Configuration des pièces, zones et points
  rooms?: RoomConfig[];
  zones?: Zone[];
  spots?: Spot[];
  
  // Planification
  schedules?: Schedule[];
  
  // Options avancées
  continuousCleaning?: boolean;
  carpetMode?: boolean;
  dndEnabled?: boolean;
  dndStart?: string; // Format HH:MM
  dndEnd?: string;   // Format HH:MM
}

export const DEFAULT_CONFIG: Partial<DreameVacuumConfig> = {
  countryCode: 'fr',
  refreshInterval: 60,
  debug: false
};

export function validateConfig(config: PlatformConfig): DreameVacuumConfig {
  const validatedConfig = { ...DEFAULT_CONFIG, ...config } as DreameVacuumConfig;
  
  if (!validatedConfig.name) {
    throw new Error('Le nom de la plateforme est requis');
  }

  // Valide soit l'authentification par cloud, soit la configuration manuelle
  if (!(validatedConfig.email && validatedConfig.password) && !(validatedConfig.token && validatedConfig.deviceId && validatedConfig.address)) {
    throw new Error('Vous devez configurer soit un email/mot de passe pour la découverte automatique, soit un token, un deviceId et une adresse IP pour la configuration manuelle.');
  }
  
  if (validatedConfig.refreshInterval && validatedConfig.refreshInterval < 10) {
    console.warn('L\'intervalle de rafraîchissement est trop court, utilisation de 10 secondes');
    validatedConfig.refreshInterval = 10;
  }
  
  return validatedConfig;
}
