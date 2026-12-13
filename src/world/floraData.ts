import type { FloraSpeciesInfo, WaypointSpec, WeatherPreset, WishNoteSpec } from './types';

export const VALLEY_WAYPOINTS: WaypointSpec[] = [
  {
    id: 'meadow',
    name: 'Sunlit Meadow',
    elevationM: 3658,
    subtitle: 'Sunlit Pushpawati wildflower sanctuary blooming for you',
    position: [2, 0, 26],
    lookAt: [-4, 4.5, -18],
  },
  {
    id: 'poppy-ridge',
    name: 'Blue Poppy Slope',
    elevationM: 3712,
    subtitle: 'Sheltered western knoll of rare Meconopsis aculeata',
    position: [-26, 0, 12],
    lookAt: [4, 3.0, -8],
  },
  {
    id: 'glacial-bridge',
    name: 'Glacial Footbridge',
    elevationM: 3644,
    subtitle: 'Timber crossing above the turquoise Pushpawati stream',
    position: [7.5, 0, 2.5],
    lookAt: [-12, 3.5, -14],
  },
  {
    id: 'brahma-cairn',
    name: 'Brahma Kamal Cairn',
    elevationM: 3748,
    subtitle: 'High boulder sanctuary adorned with prayer flags',
    position: [27, 0, -14],
    lookAt: [-6, 4.0, 4],
  },
  {
    id: 'summit-overlook',
    name: 'Nilgiri Overlook',
    elevationM: 3820,
    subtitle: 'Elevated panoramic terrace framing the entire valley',
    position: [0, 0, 46],
    lookAt: [0, 6.0, -30],
  },
];

export const FLORA_SPECIES: Record<string, FloraSpeciesInfo> = {
  'blue-poppy': {
    id: 'blue-poppy',
    commonName: 'Himalayan Blue Poppy',
    scientificName: 'Meconopsis aculeata',
    family: 'Papaveraceae',
    altitudeRange: '3,300 – 4,500 m',
    bloomSeason: 'July – August',
    swatchHex: '#4f8df7',
    description:
      'Revered as the Queen of Himalayan Flowers, this rare perennial opens translucent sky-blue petals around a crown of golden anthers.',
    ecologyNote:
      'Thrives in cool, rocky crevices and misty alpine slopes; listed as endangered due to narrow microclimate needs.',
    sampleCoords: [-21, 9],
  },
  'brahma-kamal': {
    id: 'brahma-kamal',
    commonName: 'Brahma Kamal',
    scientificName: 'Saussurea obvallata',
    family: 'Asteraceae',
    altitudeRange: '3,600 – 4,600 m',
    bloomSeason: 'Late July – September',
    swatchHex: '#d7e3c1',
    description:
      'The sacred state flower of Uttarakhand. Translucent pale-jade leafy bracts fold into a lantern protecting deep purple inner florets from freezing nights.',
    ecologyNote:
      'Adapted to extreme ultraviolet light and glacial winds; opens fully only during peak monsoon mist.',
    sampleCoords: [23, -11],
  },
  cinquefoil: {
    id: 'cinquefoil',
    commonName: 'Himalayan Cinquefoil',
    scientificName: 'Potentilla atrosanguinea',
    family: 'Rosaceae',
    altitudeRange: '3,000 – 4,300 m',
    bloomSeason: 'June – September',
    swatchHex: '#d93848',
    description:
      'Velvety crimson-ruby five-petaled blossoms held on slender arching stems above silvery-green serrated foliage.',
    ecologyNote:
      'Silvery leaf hairs reduce water loss and reflect intense high-altitude solar radiation.',
    sampleCoords: [-8, 17],
  },
  'drumstick-primula': {
    id: 'drumstick-primula',
    commonName: 'Drumstick Primula',
    scientificName: 'Primula denticulata',
    family: 'Primulaceae',
    altitudeRange: '2,800 – 4,100 m',
    bloomSeason: 'May – July',
    swatchHex: '#936ee8',
    description:
      'Spherical lavender-violet flower heads balanced atop erect stems, forming luminous drifts along snowmelt streams.',
    ecologyNote:
      'Among the very first blooms to emerge as winter glaciers retreat from the valley floor.',
    sampleCoords: [11, 12],
  },
  'alpine-anemone': {
    id: 'alpine-anemone',
    commonName: 'Alpine Anemone',
    scientificName: 'Anemone obtusiloba',
    family: 'Ranunculaceae',
    altitudeRange: '2,500 – 4,200 m',
    bloomSeason: 'June – August',
    swatchHex: '#f4c430',
    description:
      'Sunlit golden-yellow and creamy-white open cups that weave dense carpets across open sunlit meadows.',
    ecologyNote:
      'Cup-shaped petals track sunlight to warm visiting Himalayan bumblebees and Apollo butterflies.',
    sampleCoords: [-4, 21],
  },
  'alpine-rhododendron': {
    id: 'alpine-rhododendron',
    commonName: 'Bell Rhododendron',
    scientificName: 'Rhododendron campanulatum',
    family: 'Ericaceae',
    altitudeRange: '3,000 – 4,200 m',
    bloomSeason: 'May – July',
    swatchHex: '#e678a8',
    description:
      'Gnarled krummholz shrubs crowned with lush trusses of bell-shaped rose-blush flowers above leathery evergreen leaves.',
    ecologyNote:
      'Forms resilient treeline thickets that shelter ground-nesting birds and stabilize steep alpine slopes.',
    sampleCoords: [-16, -8],
  },
};

export const FLORA_LIST: FloraSpeciesInfo[] = Object.values(FLORA_SPECIES);

export interface WeatherConfig {
  id: WeatherPreset;
  label: string;
  windKmh: number;
  windStrength: number;
  sunElevation: number;
  sunAzimuth: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  fogColor: number;
  fogDensity: number;
  skyTop: number;
  skyHorizon: number;
  skySunGlow: number;
  cloudCoverage: number;
  mistOpacity: number;
  rainIntensity: number;
  pollenOpacity: number;
  exposure: number;
}

export const WEATHER_CONFIGS: Record<WeatherPreset, WeatherConfig> = {
  sunny: {
    id: 'sunny',
    label: 'Alpine Sun',
    windKmh: 11,
    windStrength: 0.42,
    sunElevation: 48,
    sunAzimuth: 38,
    sunColor: 0xfff5e0,
    sunIntensity: 2.6,
    hemiSky: 0x8ec5ff,
    hemiGround: 0x3f5d3a,
    hemiIntensity: 1.05,
    fogColor: 0xb9d7ea,
    fogDensity: 0.0046,
    skyTop: 0x1d5fa7,
    skyHorizon: 0xc2def0,
    skySunGlow: 0xfff3cf,
    cloudCoverage: 0.34,
    mistOpacity: 0.08,
    rainIntensity: 0,
    pollenOpacity: 0.72,
    exposure: 1.08,
  },
  mist: {
    id: 'mist',
    label: 'Valley Mist',
    windKmh: 16,
    windStrength: 0.62,
    sunElevation: 32,
    sunAzimuth: 20,
    sunColor: 0xdfe8ec,
    sunIntensity: 1.35,
    hemiSky: 0xbcccd4,
    hemiGround: 0x394b3e,
    hemiIntensity: 1.25,
    fogColor: 0xc8d5db,
    fogDensity: 0.0135,
    skyTop: 0x6f8796,
    skyHorizon: 0xcbd7dc,
    skySunGlow: 0xe6eff2,
    cloudCoverage: 0.76,
    mistOpacity: 0.62,
    rainIntensity: 0,
    pollenOpacity: 0.15,
    exposure: 1.02,
  },
  rain: {
    id: 'rain',
    label: 'Monsoon Rain',
    windKmh: 28,
    windStrength: 1.18,
    sunElevation: 26,
    sunAzimuth: -15,
    sunColor: 0x9bb2c4,
    sunIntensity: 0.85,
    hemiSky: 0x73899b,
    hemiGround: 0x26382b,
    hemiIntensity: 1.05,
    fogColor: 0x8094a3,
    fogDensity: 0.0115,
    skyTop: 0x334452,
    skyHorizon: 0x7f93a3,
    skySunGlow: 0xaabcc9,
    cloudCoverage: 0.92,
    mistOpacity: 0.45,
    rainIntensity: 1.0,
    pollenOpacity: 0.0,
    exposure: 0.94,
  },
  golden: {
    id: 'golden',
    label: 'Golden Hour',
    windKmh: 8,
    windStrength: 0.3,
    sunElevation: 12,
    sunAzimuth: -54,
    sunColor: 0xffb169,
    sunIntensity: 2.35,
    hemiSky: 0xe09679,
    hemiGround: 0x363d2d,
    hemiIntensity: 0.88,
    fogColor: 0xdca47f,
    fogDensity: 0.0062,
    skyTop: 0x2c3c6b,
    skyHorizon: 0xf2a773,
    skySunGlow: 0xffd194,
    cloudCoverage: 0.46,
    mistOpacity: 0.2,
    rainIntensity: 0,
    pollenOpacity: 0.95,
    exposure: 1.04,
  },
  twilight: {
    id: 'twilight',
    label: 'Starlit Night',
    windKmh: 6,
    windStrength: 0.22,
    sunElevation: 28,
    sunAzimuth: 42,
    sunColor: 0x9bb8f2,
    sunIntensity: 0.72,
    hemiSky: 0x2c3e6b,
    hemiGround: 0x101c1a,
    hemiIntensity: 0.68,
    fogColor: 0x10182b,
    fogDensity: 0.0068,
    skyTop: 0x050916,
    skyHorizon: 0x1c2848,
    skySunGlow: 0x92b4f2,
    cloudCoverage: 0.22,
    mistOpacity: 0.16,
    rainIntensity: 0,
    pollenOpacity: 0.0,
    exposure: 1.06,
  },
};

export const WISH_NOTES: WishNoteSpec[] = [
  {
    id: 'bridge-wish',
    title: 'By the Wooden Footbridge',
    message: 'Like this glacial stream, every quiet moment with you feels clear, bright, and endless.',
    coords: [5.4, 5.2],
  },
  {
    id: 'poppy-wish',
    title: 'Blue Poppy Knoll',
    message: 'People climb 3,700 meters to glimpse one rare Blue Poppy—I only have to look at you.',
    coords: [-16.2, 11.4],
  },
  {
    id: 'meadow-wish',
    title: 'Heart of the Meadow',
    message: 'No matter the season—sun, mist, rain, or starlight—this whole valley blooms for you.',
    coords: [4.8, 18.8],
  },
  {
    id: 'cairn-wish',
    title: 'High Valley Cairn',
    message: 'Make a wish under the Himalayan peaks, release a lantern, and know you are always cherished.',
    coords: [19.4, -8.5],
  },
];
