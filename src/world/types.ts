export type WeatherPreset = 'sunny' | 'mist' | 'rain' | 'golden' | 'twilight';

export type WaypointId =
  | 'meadow'
  | 'poppy-ridge'
  | 'glacial-bridge'
  | 'brahma-cairn'
  | 'summit-overlook';

export type FloraSpeciesId =
  | 'blue-poppy'
  | 'brahma-kamal'
  | 'cinquefoil'
  | 'drumstick-primula'
  | 'alpine-anemone'
  | 'alpine-rhododendron';

export type NavigationMode = 'orbit' | 'walk';

export interface AudioMix {
  enabled: boolean;
  master: number;
  wind: number;
  stream: number;
  birds: number;
  rain: number;
}

export interface WishNoteSpec {
  id: string;
  title: string;
  message: string;
  coords: [number, number];
}

export interface WaypointSpec {
  id: WaypointId;
  name: string;
  elevationM: number;
  subtitle: string;
  position: [number, number, number];
  lookAt: [number, number, number];
}

export interface FloraSpeciesInfo {
  id: FloraSpeciesId;
  commonName: string;
  scientificName: string;
  family: string;
  altitudeRange: string;
  bloomSeason: string;
  swatchHex: string;
  description: string;
  ecologyNote: string;
  sampleCoords: [number, number];
}

export interface BouquetItem {
  uid: string;
  speciesId: FloraSpeciesId;
}

export interface TelemetrySnapshot {
  elevationM: number;
  headingDeg: number;
  distanceToStreamM: number;
  windKmh: number;
}

export interface ValleySceneAPI {
  setWeather: (preset: WeatherPreset) => void;
  goToWaypoint: (id: WaypointId) => void;
  focusSpecies: (id: FloraSpeciesId) => void;
  setNavigationMode: (mode: NavigationMode) => void;
  setVirtualMove: (fwd: number, strafe: number) => void;
  setStrollActive: (active: boolean) => void;
  triggerRoyalCrownBloom: () => void;
  capturePostcard: () => string;
  resetView: () => void;
  dispose: () => void;
}
