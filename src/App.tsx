import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Crown,
  Heart,
  Moon,
  Pause,
  Play,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ControlDock, type DockTab } from './components/ControlDock';
import { MobileWalkJoystick } from './components/MobileWalkJoystick';
import {
  buildKeepsakePostcardDataUrl,
  buildPhoneWallpaperDataUrl,
  triggerPngDownload,
} from './utils/keepsakeExport';
import { HimalayanAudioEngine } from './world/audio';
import {
  FLORA_LIST,
  FLORA_SPECIES,
  VALLEY_WAYPOINTS,
  WEATHER_CONFIGS,
  WISH_NOTES,
} from './world/floraData';
import { mountValleyScene } from './world/valleyScene';
import type {
  AudioMix,
  BouquetItem,
  FloraSpeciesId,
  NavigationMode,
  TelemetrySnapshot,
  ValleySceneAPI,
  WaypointId,
  WeatherPreset,
} from './world/types';

function headingToCompass(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  return dirs[Math.round(deg / 45) % 8];
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneApiRef = useRef<ValleySceneAPI | null>(null);
  const audioRef = useRef<HimalayanAudioEngine | null>(null);

  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<DockTab>('flowers');
  const [weather, setWeather] = useState<WeatherPreset>('sunny');
  const [activeWaypoint, setActiveWaypoint] = useState<WaypointId | null>('meadow');
  const [selectedSpecies, setSelectedSpecies] = useState<FloraSpeciesId | null>(null);
  const [hoveredSpecies, setHoveredSpecies] = useState<FloraSpeciesId | null>(null);
  const [hoveredSignpost, setHoveredSignpost] = useState(false);
  const [hoveredWishNoteId, setHoveredWishNoteId] = useState<string | null>(null);
  const [activeWishNoteId, setActiveWishNoteId] = useState<string | null>(null);
  const [foundWishIds, setFoundWishIds] = useState<string[]>([]);
  const [navMode, setNavMode] = useState<NavigationMode>('orbit');
  const [strollActive, setStrollActive] = useState(false);
  const [dedicationOpen, setDedicationOpen] = useState(false);
  const [bouquet, setBouquet] = useState<BouquetItem[]>([]);
  const [keepsakeNote, setKeepsakeNote] = useState(
    'Every wildflower in this valley blooms for you',
  );
  const [postcardSaved, setPostcardSaved] = useState(false);
  const [wallpaperSaved, setWallpaperSaved] = useState(false);
  const [touchBanner, setTouchBanner] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);
  const [dockInteracting, setDockInteracting] = useState(false);
  const [dockActivityTick, setDockActivityTick] = useState(0);

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>({
    elevationM: 3658,
    headingDeg: 0,
    distanceToStreamM: 8,
    windKmh: WEATHER_CONFIGS.sunny.windKmh,
  });

  const [audioMix, setAudioMix] = useState<AudioMix>({
    enabled: false,
    master: 0.72,
    wind: 0.65,
    stream: 0.72,
    birds: 0.78,
    rain: 0.85,
  });

  const audioMixRef = useRef(audioMix);
  audioMixRef.current = audioMix;
  const weatherRef = useRef(weather);
  weatherRef.current = weather;
  const bannerTimerRef = useRef<number | null>(null);

  const showTransientWhisper = useCallback((msg: string) => {
    setTouchBanner(msg);
    if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => setTouchBanner(null), 2400);
  }, []);

  const ensureAudioOnGesture = useCallback(() => {
    if (!audioMixRef.current.enabled) {
      const next = { ...audioMixRef.current, enabled: true };
      audioMixRef.current = next;
      setAudioMix(next);
      audioRef.current?.updateMix(next);
      audioRef.current?.setWeather(weatherRef.current);
    }
  }, []);

  const handleFlowerTouched = useCallback(
    (speciesId: FloraSpeciesId, softBrush: boolean, planted: boolean) => {
      ensureAudioOnGesture();
      audioRef.current?.playFlowerNote(speciesId, softBrush);
      if (planted) {
        const sp = FLORA_SPECIES[speciesId];
        if (sp) {
          showTransientWhisper(`Bloomed a ${sp.commonName} · Butterflies drifting over`);
        }
        setBouquet((prev) =>
          prev.length < 12
            ? [...prev, { uid: `${Date.now()}-${Math.random()}`, speciesId }]
            : prev,
        );
      }
    },
    [ensureAudioOnGesture, showTransientWhisper],
  );

  const triggerRoyalReveal = useCallback(() => {
    ensureAudioOnGesture();
    setSelectedSpecies(null);
    setActiveWishNoteId(null);
    setDockCollapsed(true);
    setDedicationOpen(true);
    setNavMode('orbit');
    sceneApiRef.current?.setVirtualMove(0, 0);
    sceneApiRef.current?.triggerRoyalCrownBloom();
    showTransientWhisper('Blooming a living Himalayan wildflower crown for you');
  }, [ensureAudioOnGesture, showTransientWhisper]);

  const handleSelectWishNote = useCallback(
    (noteId: string) => {
      ensureAudioOnGesture();
      audioRef.current?.playWishChime();
      setSelectedSpecies(null);
      setDedicationOpen(false);
      setDockCollapsed(true);
      setActiveWishNoteId(noteId);
      setFoundWishIds((prev) => (prev.includes(noteId) ? prev : [...prev, noteId]));
    },
    [ensureAudioOnGesture],
  );

  // Mount Three.js Valley of Flowers scene once in isolated canvas container
  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const audio = new HimalayanAudioEngine();
    audioRef.current = audio;

    const api = mountValleyScene(mountEl, {
      onSelectSpecies(id) {
        setSelectedSpecies(id);
        if (id) {
          setDedicationOpen(false);
          setActiveWishNoteId(null);
          setDockCollapsed(true);
        }
      },
      onHoverSpecies: setHoveredSpecies,
      onHoverSignpost: setHoveredSignpost,
      onSignpostClick: triggerRoyalReveal,
      onHoverWishNote: setHoveredWishNoteId,
      onSelectWishNote: handleSelectWishNote,
      onFlowerTouched: handleFlowerTouched,
      onWaypointChange: setActiveWaypoint,
      onStrollChange: setStrollActive,
      onTelemetry(snap) {
        setTelemetry(snap);
        audio.setDistanceToStream(snap.distanceToStreamM);
      },
      onGlidePulse() {
        audio.playTeleportChime();
      },
      onFootstep() {
        audio.playSoftStep();
      },
      onContextLost: setContextLost,
    });

    sceneApiRef.current = api;

    return () => {
      if (bannerTimerRef.current !== null) window.clearTimeout(bannerTimerRef.current);
      api.dispose();
      audio.dispose();
      sceneApiRef.current = null;
      audioRef.current = null;
    };
  }, [handleFlowerTouched, handleSelectWishNote, triggerRoyalReveal]);

  // Auto-hide the bottom control dock after 6.5s of inactivity so the valley fills the screen
  useEffect(() => {
    if (dockCollapsed) {
      setDockInteracting(false);
      return;
    }
    if (dockInteracting) return;
    const timer = window.setTimeout(() => setDockCollapsed(true), 6500);
    return () => window.clearTimeout(timer);
  }, [dockCollapsed, dockInteracting, dockActivityTick]);

  // Keyboard shortcut H to toggle full-screen Zen view
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
        setDockActivityTick((t) => t + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleWeatherChange = (preset: WeatherPreset) => {
    setWeather(preset);
    sceneApiRef.current?.setWeather(preset);
    audioRef.current?.setWeather(preset);
  };

  const handleWaypointSelect = (id: WaypointId) => {
    setActiveWaypoint(id);
    sceneApiRef.current?.goToWaypoint(id);
  };

  const handleSpeciesFocus = (id: FloraSpeciesId) => {
    setDedicationOpen(false);
    setActiveWishNoteId(null);
    setSelectedSpecies(id);
    setDockCollapsed(true);
    sceneApiRef.current?.focusSpecies(id);
  };

  const handleStepSpecies = (delta: -1 | 1) => {
    if (!selectedSpecies) return;
    const idx = FLORA_LIST.findIndex((s) => s.id === selectedSpecies);
    const nextIdx = (idx + delta + FLORA_LIST.length) % FLORA_LIST.length;
    handleSpeciesFocus(FLORA_LIST[nextIdx].id);
  };

  const handleAddToBouquet = (id: FloraSpeciesId) => {
    ensureAudioOnGesture();
    audioRef.current?.playFlowerNote(id, false);
    setBouquet((prev) =>
      prev.length < 12 ? [...prev, { uid: `${Date.now()}-${Math.random()}`, speciesId: id }] : prev,
    );
    const sp = FLORA_SPECIES[id];
    if (sp) showTransientWhisper(`Added ${sp.commonName} to Your Bouquet`);
  };

  const handleNavModeChange = (mode: NavigationMode) => {
    setNavMode(mode);
    sceneApiRef.current?.setNavigationMode(mode);
    setDockActivityTick((t) => t + 1);
    if (mode === 'walk') {
      ensureAudioOnGesture();
      setDockCollapsed(true);
      const isMobile = window.matchMedia('(max-width: 767px)').matches;
      showTransientWhisper(
        isMobile
          ? 'Walk Mode · Drag the joystick to walk · Drag view to look around'
          : 'Walk Mode · Use WASD or Arrow keys to walk · Drag to look around',
      );
    } else {
      sceneApiRef.current?.setVirtualMove(0, 0);
    }
  };

  const handleAudioMixChange = (next: AudioMix) => {
    setAudioMix(next);
    audioRef.current?.updateMix(next);
    audioRef.current?.setWeather(weather);
  };

  const handleToggleStroll = () => {
    const next = !strollActive;
    if (next) {
      ensureAudioOnGesture();
      setDedicationOpen(false);
      setActiveWishNoteId(null);
      setDockCollapsed(true);
    }
    sceneApiRef.current?.setStrollActive(next);
  };

  const handleSavePostcard = async () => {
    const rawUrl = sceneApiRef.current?.capturePostcard();
    if (!rawUrl) return;
    try {
      const framedUrl = await buildKeepsakePostcardDataUrl(
        rawUrl,
        keepsakeNote,
        bouquet,
        WEATHER_CONFIGS[weather].label,
      );
      triggerPngDownload(framedUrl, 'valley-of-flowers-for-you.png');
      setPostcardSaved(true);
      window.setTimeout(() => setPostcardSaved(false), 1800);
    } catch {
      triggerPngDownload(rawUrl, `valley-of-flowers-${weather}.png`);
    }
  };

  const handleSaveWallpaper = async () => {
    const rawUrl = sceneApiRef.current?.capturePostcard();
    if (!rawUrl) return;
    try {
      const wallUrl = await buildPhoneWallpaperDataUrl(
        rawUrl,
        keepsakeNote,
        bouquet,
        WEATHER_CONFIGS[weather].label,
      );
      triggerPngDownload(wallUrl, 'valley-of-flowers-wallpaper.png');
      setWallpaperSaved(true);
      window.setTimeout(() => setWallpaperSaved(false), 1800);
    } catch {
      void handleSavePostcard();
    }
  };

  const handleVirtualWalk = useCallback((fwd: number, strafe: number) => {
    sceneApiRef.current?.setVirtualMove(fwd, strafe);
  }, []);

  const currentWaypointName = strollActive
    ? 'Scenic Valley Stroll'
    : activeWaypoint && activeWaypoint !== 'meadow'
      ? (VALLEY_WAYPOINTS.find((w) => w.id === activeWaypoint)?.name ?? 'Pushpawati Valley')
      : null;
  const hoveredInfo = hoveredSpecies ? FLORA_SPECIES[hoveredSpecies] : null;
  const selectedSpeciesInfo = selectedSpecies ? FLORA_SPECIES[selectedSpecies] : null;
  const activeWishNote = activeWishNoteId
    ? (WISH_NOTES.find((w) => w.id === activeWishNoteId) ?? null)
    : null;
  const hoveredWishNote = hoveredWishNoteId
    ? (WISH_NOTES.find((w) => w.id === hoveredWishNoteId) ?? null)
    : null;

  return (
    <main className="relative w-full h-[100dvh] overflow-hidden bg-[#0b1210]">
      {/* Dedicated isolated WebGL canvas container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {/* Responsive Minimal Top Bar + Compact Left-Docked Cards */}
      <header className="fixed top-0 inset-x-0 z-20 pointer-events-none px-3 pt-[max(0.75rem,env(safe-area-inset-top))] sm:px-5 sm:pt-4 flex items-start justify-between gap-2 sm:gap-4">
        <div className="flex flex-col items-start gap-2 min-w-0">
          <div
            className="pointer-events-auto rounded-xl bg-[#0c1512]/84 border border-white/12 px-3 py-2 sm:px-4 sm:py-2.5 shadow-lg max-w-[calc(100vw-11.5rem)] sm:max-w-none"
            aria-label="Valley location and weather"
          >
            <h1 className="font-display text-lg sm:text-[26px] font-semibold leading-none tracking-tight text-stone-50 truncate">
              Valley of Flowers
            </h1>
            <div className="mt-1 sm:mt-1.5 flex items-center gap-x-1.5 sm:gap-x-2 text-[11px] sm:text-xs text-stone-300 whitespace-nowrap overflow-hidden">
              <span className="inline-flex items-center gap-1 text-amber-200/95 shrink-0">
                <Crown className="w-3 h-3 text-amber-300 shrink-0" aria-hidden="true" />
                <span>For You</span>
              </span>
              {currentWaypointName && (
                <>
                  <span className="hidden md:inline" aria-hidden="true">·</span>
                  <span className="hidden md:inline truncate">{currentWaypointName}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular shrink-0">{telemetry.elevationM.toLocaleString()} m</span>
              <span className="hidden lg:inline" aria-hidden="true">·</span>
              <span className="hidden lg:inline font-mono-tabular shrink-0">
                {headingToCompass(telemetry.headingDeg)} {telemetry.headingDeg}°
              </span>
              <span className="hidden sm:inline" aria-hidden="true">·</span>
              <span className="hidden sm:inline shrink-0">{WEATHER_CONFIGS[weather].label}</span>
            </div>
          </div>

          {/* Ultra-compact Flower Specimen Tag */}
          {selectedSpeciesInfo && (
            <aside
              aria-label={`${selectedSpeciesInfo.commonName} tag`}
              className="pointer-events-auto w-fit max-w-[min(280px,calc(100vw-1.5rem))] rounded-xl bg-[#0c1512]/88 border border-white/14 px-3 py-2 text-stone-100 shadow-lg"
            >
              <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: selectedSpeciesInfo.swatchHex }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-semibold leading-tight text-stone-50 truncate">
                      {selectedSpeciesInfo.commonName}
                    </h2>
                    <p className="text-[11px] italic text-emerald-200/80 truncate">
                      {selectedSpeciesInfo.scientificName} · {selectedSpeciesInfo.bloomSeason}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedSpecies(null)}
                  aria-label="Close flower tag"
                  className="inline-flex items-center justify-center min-w-[32px] min-h-[32px] rounded-lg text-stone-400 hover:text-stone-100 hover:bg-white/10 transition-colors shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="mt-2 pt-2 border-t border-white/10 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => handleStepSpecies(-1)}
                    aria-label="Previous wildflower"
                    title="Previous flower"
                    className="inline-flex items-center justify-center min-w-[34px] min-h-[34px] rounded-lg bg-white/7 hover:bg-white/14 text-stone-200 hover:text-white transition-colors"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleStepSpecies(1)}
                    aria-label="Next wildflower"
                    title="Next flower"
                    className="inline-flex items-center justify-center min-w-[34px] min-h-[34px] rounded-lg bg-white/7 hover:bg-white/14 text-stone-200 hover:text-white transition-colors"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => handleAddToBouquet(selectedSpeciesInfo.id)}
                  disabled={bouquet.length >= 12}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 py-1 rounded-lg bg-[#205843] hover:bg-[#276b52] disabled:opacity-50 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Heart className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{bouquet.length >= 12 ? 'Full' : '+ Bouquet'}</span>
                </button>
              </div>
            </aside>
          )}

          {/* Compact Left-Side Dedication Note */}
          {dedicationOpen && !selectedSpeciesInfo && !activeWishNote && (
            <aside
              aria-label="Dedication for you"
              className="pointer-events-auto w-[min(290px,calc(100vw-1.5rem))] rounded-xl bg-[#0c1512]/90 border border-amber-200/24 px-3.5 py-2.5 text-stone-100 shadow-lg"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                  <h2 className="font-display text-lg font-semibold leading-tight text-stone-50">
                    Just For You
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setDedicationOpen(false)}
                  aria-label="Close dedication note"
                  className="inline-flex items-center justify-center min-w-[32px] min-h-[32px] rounded-lg text-stone-400 hover:text-stone-100 hover:bg-white/10 transition-colors shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="mt-1 font-display italic text-[13px] leading-snug text-stone-200">
                “Even at 3,658 meters, this whole valley turns its petals toward you.”
              </p>
              <div className="mt-2.5 pt-2 border-t border-amber-100/12 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => sceneApiRef.current?.triggerRoyalCrownBloom()}
                  className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/16 text-[11px] font-medium text-amber-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <Sparkles className="w-3 h-3 text-amber-300" aria-hidden="true" />
                  <span>Bloom Crown</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleWeatherChange(weather === 'twilight' ? 'golden' : 'twilight')}
                  className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 text-[11px] font-medium text-stone-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <Moon className="w-3 h-3 text-amber-300" aria-hidden="true" />
                  <span>{weather === 'twilight' ? 'Golden Hour' : 'Starlit Night'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDedicationOpen(false);
                    setActiveTab('bouquet');
                    setDockCollapsed(false);
                    setDockActivityTick((t) => t + 1);
                  }}
                  className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg bg-[#205843] hover:bg-[#276b52] text-[11px] font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <Heart className="w-3 h-3" aria-hidden="true" />
                  <span>Bouquet</span>
                </button>
              </div>
            </aside>
          )}

          {/* Compact Hidden Wish Stone Note Tag */}
          {activeWishNote && !selectedSpeciesInfo && (
            <aside
              aria-label={`Wish note: ${activeWishNote.title}`}
              className="pointer-events-auto w-[min(290px,calc(100vw-1.5rem))] rounded-xl bg-[#0c1512]/90 border border-amber-300/30 px-3.5 py-2.5 text-stone-100 shadow-lg"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display text-base font-semibold leading-tight text-amber-100 truncate">
                    {activeWishNote.title}
                  </h2>
                  <p className="text-[11px] text-amber-200/75">
                    Wish Stone {foundWishIds.length} of {WISH_NOTES.length}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveWishNoteId(null)}
                  aria-label="Close wish note"
                  className="inline-flex items-center justify-center min-w-[32px] min-h-[32px] rounded-lg text-stone-400 hover:text-stone-100 hover:bg-white/10 transition-colors shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="mt-1.5 font-display italic text-[13px] leading-snug text-stone-200">
                “{activeWishNote.message}”
              </p>
              <div className="mt-2 pt-2 border-t border-white/10 text-[11px] text-stone-400">
                {foundWishIds.length === WISH_NOTES.length
                  ? 'All valley wishes found'
                  : 'Find glowing stones along the trail'}
              </div>
            </aside>
          )}
        </div>

        {/* Right Header Actions */}
        <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleAudioMixChange({ ...audioMix, enabled: !audioMix.enabled })}
            aria-label={audioMix.enabled ? 'Mute nature sounds' : 'Play nature sounds'}
            title={audioMix.enabled ? 'Mute nature sounds' : 'Turn on nature sounds'}
            className={`inline-flex items-center justify-center gap-1.5 min-w-[40px] min-h-[40px] sm:min-h-[42px] px-2.5 sm:px-3 rounded-xl bg-[#0c1512]/84 border text-xs font-medium active:scale-[0.97] transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-300 ${
              audioMix.enabled
                ? 'border-emerald-400/40 text-emerald-100 hover:bg-[#15241f]/95'
                : 'border-white/14 text-stone-200 hover:text-white hover:bg-[#15241f]/95'
            }`}
          >
            {audioMix.enabled ? (
              <>
                <Volume2 className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
                <span className="hidden lg:inline">Sound On</span>
              </>
            ) : (
              <>
                <VolumeX className="w-4 h-4 text-stone-400 shrink-0" aria-hidden="true" />
                <span className="hidden lg:inline">Sounds</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={triggerRoyalReveal}
            aria-label="Open dedication and bloom wildflower crown"
            title="For You"
            className={`inline-flex items-center justify-center gap-1.5 min-w-[40px] min-h-[40px] sm:min-h-[42px] px-2.5 sm:px-3.5 rounded-xl border text-xs font-semibold active:scale-[0.97] transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-200 ${
              dedicationOpen
                ? 'bg-[#4f3b2b] border-amber-200/60 text-amber-50 shadow-lg'
                : 'bg-[#0c1512]/86 hover:bg-[#1d2a23]/95 border-amber-200/35 text-amber-100'
            }`}
          >
            <Crown className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0 text-amber-300" aria-hidden="true" />
            <span className="hidden sm:inline">For You</span>
          </button>

          <button
            type="button"
            onClick={handleToggleStroll}
            className="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[40px] sm:min-h-[42px] px-3 sm:px-4 rounded-xl bg-[#205843] hover:bg-[#276b52] active:scale-[0.97] border border-emerald-300/35 text-xs font-semibold text-white shadow-lg transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-200"
          >
            {strollActive ? (
              <>
                <Pause className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">Pause</span>
                <span className="hidden sm:inline">Pause Stroll</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">Stroll</span>
                <span className="hidden sm:inline">Take a Stroll</span>
              </>
            )}
          </button>
        </div>
      </header>

      {/* Subtle Whisper Feedback */}
      {(touchBanner || hoveredSignpost || hoveredWishNote || (hoveredInfo && !selectedSpecies)) && (
        <div className="fixed top-[68px] sm:top-20 left-1/2 -translate-x-1/2 z-20 pointer-events-none max-w-[calc(100vw-1.5rem)] truncate px-3.5 py-1.5 rounded-xl bg-[#0c1512]/90 border border-white/14 text-xs text-stone-100 shadow-lg">
          {touchBanner ? (
            <span>{touchBanner}</span>
          ) : hoveredSignpost ? (
            <>
              <span className="font-medium text-amber-200">A Valley For You</span>
              <span className="mx-1.5 text-stone-400" aria-hidden="true">·</span>
              <span className="text-emerald-300">Click to bloom your wildflower crown</span>
            </>
          ) : hoveredWishNote ? (
            <>
              <span className="font-medium text-amber-200">Hidden Wish Stone</span>
              <span className="mx-1.5 text-stone-400" aria-hidden="true">·</span>
              <span className="text-emerald-300">Click to read</span>
            </>
          ) : hoveredInfo ? (
            <>
              <span className="font-medium">{hoveredInfo.commonName}</span>
              <span className="mx-1.5 text-stone-400" aria-hidden="true">·</span>
              <span className="italic text-stone-300">{hoveredInfo.scientificName}</span>
              <span className="mx-1.5 text-stone-400" aria-hidden="true">·</span>
              <span className="text-emerald-300">Click to inspect</span>
            </>
          ) : null}
        </div>
      )}

      {/* Mobile-Only Walk Joystick (strictly hidden on desktop >= 768px) */}
      {navMode === 'walk' && (
        <MobileWalkJoystick
          hidden={!dockCollapsed}
          onInteractStart={ensureAudioOnGesture}
          onMove={handleVirtualWalk}
        />
      )}

      {/* Unified Collapsible Bottom Control Dock */}
      <ControlDock
        collapsed={dockCollapsed}
        onToggleCollapsed={() => {
          setDockCollapsed((v) => !v);
          setDockActivityTick((t) => t + 1);
        }}
        onDockInteractChange={(interacting) => {
          setDockInteracting(interacting);
          if (!interacting) setDockActivityTick((t) => t + 1);
        }}
        onDockActivity={() => setDockActivityTick((t) => t + 1)}
        activeTab={activeTab}
        onTabChange={(tab) => {
          setActiveTab(tab);
          setDockActivityTick((t) => t + 1);
        }}
        weather={weather}
        onWeatherChange={handleWeatherChange}
        activeWaypoint={activeWaypoint}
        onWaypointSelect={handleWaypointSelect}
        selectedSpecies={selectedSpecies}
        onSpeciesFocus={handleSpeciesFocus}
        bouquet={bouquet}
        onAddToBouquet={handleAddToBouquet}
        onRemoveLastFromBouquet={() => setBouquet((prev) => prev.slice(0, -1))}
        onClearBouquet={() => setBouquet([])}
        keepsakeNote={keepsakeNote}
        onKeepsakeNoteChange={setKeepsakeNote}
        navMode={navMode}
        onNavModeChange={handleNavModeChange}
        audioMix={audioMix}
        onAudioMixChange={handleAudioMixChange}
        onSavePostcard={() => void handleSavePostcard()}
        postcardSaved={postcardSaved}
        onSaveWallpaper={() => void handleSaveWallpaper()}
        wallpaperSaved={wallpaperSaved}
        onResetView={() => sceneApiRef.current?.resetView()}
      />

      {/* Resilient WebGL Context Lost Fallback */}
      {contextLost && (
        <div
          role="alert"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#0b1210]/95 px-6"
        >
          <div className="max-w-md rounded-2xl bg-[#111c18] border border-white/15 p-6 text-center space-y-3">
            <h2 className="font-display text-2xl font-semibold text-stone-100">
              Graphics View Paused
            </h2>
            <p className="text-sm text-stone-300 leading-relaxed">
              Your browser temporarily paused the 3D view. Reload to return to the Valley of
              Flowers.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-lg bg-[#205843] hover:bg-[#276b52] text-xs font-semibold text-white transition-colors"
            >
              Restore View
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
