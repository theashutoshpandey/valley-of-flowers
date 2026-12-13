import React from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  CloudFog,
  CloudRain,
  Compass,
  Crown,
  Flower2,
  Footprints,
  Heart,
  Music,
  Orbit,
  RotateCcw,
  Sparkles,
  Sun,
  Sunset,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { FLORA_LIST, FLORA_SPECIES, VALLEY_WAYPOINTS, WEATHER_CONFIGS } from '../world/floraData';
import type {
  AudioMix,
  BouquetItem,
  FloraSpeciesId,
  NavigationMode,
  WaypointId,
  WeatherPreset,
} from '../world/types';
import { BouquetVisual } from './BouquetVisual';

export type DockTab = 'weather' | 'places' | 'flowers' | 'bouquet' | 'sounds';

interface ControlDockProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onDockInteractChange: (interacting: boolean) => void;
  activeTab: DockTab;
  onTabChange: (tab: DockTab) => void;
  weather: WeatherPreset;
  onWeatherChange: (preset: WeatherPreset) => void;
  activeWaypoint: WaypointId | null;
  onWaypointSelect: (id: WaypointId) => void;
  selectedSpecies: FloraSpeciesId | null;
  onSpeciesSelect: (id: FloraSpeciesId | null) => void;
  onSpeciesFocus: (id: FloraSpeciesId) => void;
  bouquet: BouquetItem[];
  onAddToBouquet: (id: FloraSpeciesId) => void;
  onRemoveLastFromBouquet: () => void;
  onClearBouquet: () => void;
  keepsakeNote: string;
  onKeepsakeNoteChange: (note: string) => void;
  dedicationOpen: boolean;
  onCloseDedication: () => void;
  onReplayRoyalCrown: () => void;
  navMode: NavigationMode;
  onNavModeChange: (mode: NavigationMode) => void;
  audioMix: AudioMix;
  onAudioMixChange: (next: AudioMix) => void;
  onSavePostcard: () => void;
  postcardSaved: boolean;
  onResetView: () => void;
}

const WEATHER_ORDER: WeatherPreset[] = ['sunny', 'mist', 'rain', 'golden'];

function WeatherIcon({ preset }: { preset: WeatherPreset }) {
  switch (preset) {
    case 'sunny':
      return <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'mist':
      return <CloudFog className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'rain':
      return <CloudRain className="w-4 h-4 shrink-0" aria-hidden="true" />;
    case 'golden':
      return <Sunset className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
}

export const ControlDock: React.FC<ControlDockProps> = ({
  collapsed,
  onToggleCollapsed,
  onDockInteractChange,
  activeTab,
  onTabChange,
  weather,
  onWeatherChange,
  activeWaypoint,
  onWaypointSelect,
  selectedSpecies,
  onSpeciesSelect,
  onSpeciesFocus,
  bouquet,
  onAddToBouquet,
  onRemoveLastFromBouquet,
  onClearBouquet,
  keepsakeNote,
  onKeepsakeNoteChange,
  dedicationOpen,
  onCloseDedication,
  onReplayRoyalCrown,
  navMode,
  onNavModeChange,
  audioMix,
  onAudioMixChange,
  onSavePostcard,
  postcardSaved,
  onResetView,
}) => {
  const speciesInfo = selectedSpecies ? FLORA_SPECIES[selectedSpecies] : null;

  return (
    <div
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[min(900px,95vw)] pointer-events-none flex flex-col items-center gap-2.5"
      aria-label="Valley exploration controls"
    >
      {/* Dedication Card (sits cleanly above dock so the 3D blooming crown stays unobstructed) */}
      {dedicationOpen && !collapsed && !speciesInfo && (
        <section
          aria-label="Dedication for you"
          className="pointer-events-auto w-full max-w-[650px] rounded-xl bg-[#0d1613]/93 border border-amber-200/26 px-5 py-4 text-stone-100 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-amber-200/90">
                <Crown className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                <span>Himalayan Dedication</span>
                <span aria-hidden="true">·</span>
                <span>Sunlit Meadow</span>
              </div>
              <h2 className="mt-1 font-display text-[26px] font-semibold leading-tight text-stone-50">
                Just For You
              </h2>
            </div>
            <button
              type="button"
              onClick={onCloseDedication}
              aria-label="Close dedication note"
              className="p-1.5 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-white/10 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="mt-2 font-display italic text-[17px] leading-relaxed text-stone-200">
            “In the Himalayas, the rare Blue Poppy is called the Queen of Flowers—yet even at 3,658
            meters, this whole valley turns its petals toward you. Brush the meadow, bloom your
            wildflower crown, and gather a bouquet to keep.”
          </p>
          <div className="mt-3 pt-3 border-t border-amber-100/12 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] text-stone-400">
              Watch the five-point Himalayan wildflower crown unfurl across the emerald glade.
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onReplayRoyalCrown}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/16 text-xs font-medium text-amber-100 transition-colors whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                <span>Bloom Crown</span>
              </button>
              <button
                type="button"
                onClick={() => onWeatherChange(weather === 'golden' ? 'sunny' : 'golden')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 text-xs font-medium text-stone-200 transition-colors whitespace-nowrap shrink-0"
              >
                <Sunset className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
                <span>{weather === 'golden' ? 'Alpine Sun' : 'Golden Hour'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onCloseDedication();
                  onTabChange('bouquet');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#205843] hover:bg-[#276b52] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
              >
                <Heart className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Your Bouquet</span>
              </button>
            </div>
          </div>
        </section>
      )}
      {/* Botanical Field Card with tactile Touch & Bloom + Add to Bouquet actions */}
      {speciesInfo && !collapsed && (
        <section
          aria-label={`${speciesInfo.commonName} field note`}
          className="pointer-events-auto w-full max-w-[680px] rounded-xl bg-[#0d1613]/92 border border-white/14 px-5 py-4 text-stone-100 shadow-2xl"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-400">
                <span
                  className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: speciesInfo.swatchHex }}
                  aria-hidden="true"
                />
                <span>{speciesInfo.family}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-tabular">{speciesInfo.altitudeRange}</span>
                <span aria-hidden="true">·</span>
                <span>Blooms {speciesInfo.bloomSeason}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5">
                <h2 className="font-display text-2xl font-semibold leading-tight text-stone-50">
                  {speciesInfo.commonName}
                </h2>
                <span className="font-display italic text-base text-emerald-200/85">
                  {speciesInfo.scientificName}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSpeciesSelect(null)}
              aria-label="Close flower note"
              className="p-1.5 rounded-lg text-stone-400 hover:text-stone-100 hover:bg-white/10 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-stone-200">{speciesInfo.description}</p>
          <div className="mt-3 pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-stone-400 max-w-md">{speciesInfo.ecologyNote}</p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onAddToBouquet(speciesInfo.id)}
                disabled={bouquet.length >= 12}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#205843] hover:bg-[#276b52] disabled:opacity-50 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-300"
              >
                <Heart className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{bouquet.length >= 12 ? 'Bouquet Full' : 'Add to Bouquet'}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Collapse / Expand Handle (Zen Mode Toggle — subtly softens when collapsed) */}
      <button
        type="button"
        onClick={onToggleCollapsed}
        className={`pointer-events-auto inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#0c1512]/88 border border-white/14 text-xs font-medium text-stone-200 hover:text-white hover:bg-[#14231e]/95 transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-300 ${
          collapsed ? 'opacity-70 hover:opacity-100' : 'opacity-100'
        }`}
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Show Controls</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Hide Controls</span>
          </>
        )}
      </button>

      {/* Main Unified Bottom Dock (pauses auto-hide while hovered or focused) */}
      <div
        onPointerEnter={() => onDockInteractChange(true)}
        onPointerLeave={() => onDockInteractChange(false)}
        onFocusCapture={() => onDockInteractChange(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            onDockInteractChange(false);
          }
        }}
        className={`pointer-events-auto w-full rounded-2xl bg-[#0c1512]/90 border border-white/14 shadow-2xl transition-all duration-300 ease-out origin-bottom ${
          collapsed
            ? 'opacity-0 translate-y-6 pointer-events-none h-0 overflow-hidden border-0'
            : 'opacity-100 translate-y-0'
        }`}
      >
        {/* Top Row: Segmented Tabs + Interactive Mode Switcher (Orbit / Touch / Walk) + Postcard */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10">
          <div role="tablist" aria-label="Valley controls" className="flex items-center gap-1 bg-white/5 p-1 rounded-lg overflow-x-auto">
            {(
              [
                { id: 'flowers', label: 'Flowers', icon: Flower2 },
                { id: 'bouquet', label: bouquet.length > 0 ? `Bouquet (${bouquet.length})` : 'Bouquet', icon: Heart },
                { id: 'weather', label: 'Weather', icon: Sun },
                { id: 'places', label: 'Places', icon: Compass },
                { id: 'sounds', label: 'Sounds', icon: Music },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={() => onTabChange(tab.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-300 ${
                    isActive
                      ? 'bg-[#214f3d] text-white shadow-sm'
                      : 'text-stone-300 hover:text-white hover:bg-white/8'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Navigation mode switcher: Orbit / Walk */}
            <div className="flex items-center gap-0.5 bg-white/5 p-1 rounded-lg">
              {(
                [
                  { id: 'orbit', label: 'Orbit', icon: Orbit, title: 'Orbit freely around the valley' },
                  { id: 'walk', label: 'Walk', icon: Footprints, title: 'Walk along the meadow trail' },
                ] as const
              ).map((m) => {
                const Icon = m.icon;
                const active = navMode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onNavModeChange(m.id)}
                    aria-pressed={active}
                    title={m.title}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-300 ${
                      active
                        ? 'bg-[#214f3d] text-white'
                        : 'text-stone-300 hover:text-white hover:bg-white/8'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={onSavePostcard}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-xs font-medium text-stone-200 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-300"
              title="Save a framed keepsake postcard of this view"
            >
              <Camera className="w-3.5 h-3.5 text-emerald-300" aria-hidden="true" />
              <span className="hidden sm:inline">{postcardSaved ? 'Saved' : 'Postcard'}</span>
            </button>

            <button
              type="button"
              onClick={onResetView}
              aria-label="Return to Pushpawati Meadow"
              title="Return to meadow"
              className="p-1.5 rounded-lg bg-white/6 hover:bg-white/12 text-stone-300 hover:text-white transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-300"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Active Tab Content */}
        <div className="px-4 py-3">
          {activeTab === 'flowers' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {FLORA_LIST.map((sp) => {
                  const isSelected = selectedSpecies === sp.id;
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => onSpeciesFocus(sp.id)}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left transition-colors min-w-0 focus-visible:outline-2 focus-visible:outline-emerald-300 ${
                        isSelected
                          ? 'bg-[#1c4234] border-emerald-400/50 text-white'
                          : 'bg-white/4 border-white/8 text-stone-200 hover:bg-white/9'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: sp.swatchHex }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate">{sp.commonName}</div>
                          <div className="text-[11px] italic text-stone-400 truncate">
                            {sp.scientificName}
                          </div>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-stone-400">
                Click any wildflower above to glide straight to its meadow patch, inspect its story, and gather stems for Your Bouquet.
              </p>
            </div>
          )}

          {activeTab === 'bouquet' && (
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <div className="flex items-center gap-3 shrink-0">
                <div className="rounded-xl bg-white/5 border border-white/10 p-2">
                  <BouquetVisual items={bouquet} />
                </div>
                <div className="space-y-1.5 max-w-[205px]">
                  <div className="font-display text-lg font-semibold text-stone-100 leading-tight">
                    Your Bouquet
                  </div>
                  <div className="text-xs text-stone-400">
                    {bouquet.length === 0
                      ? 'Pick your favorite Himalayan wildflowers below to gather a bouquet made just for you.'
                      : `${bouquet.length} of 12 hand-picked Himalayan blooms`}
                  </div>
                  {bouquet.length > 0 && (
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={onRemoveLastFromBouquet}
                        className="inline-flex items-center gap-1 text-[11px] text-stone-400 hover:text-stone-200 transition-colors"
                      >
                        <Undo2 className="w-3 h-3" aria-hidden="true" />
                        <span>Undo</span>
                      </button>
                      <button
                        type="button"
                        onClick={onClearBouquet}
                        className="inline-flex items-center gap-1 text-[11px] text-stone-400 hover:text-stone-200 transition-colors"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" />
                        <span>Start fresh</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="flex-1 w-full space-y-2">
                <label className="block">
                  <span className="text-[11px] text-stone-400">Personal Keepsake Note</span>
                  <input
                    type="text"
                    maxLength={80}
                    value={keepsakeNote}
                    onChange={(e) => onKeepsakeNoteChange(e.target.value)}
                    placeholder="Every wildflower in this valley blooms for you"
                    className="mt-1 w-full rounded-lg bg-white/6 border border-white/12 px-3 py-1.5 text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-emerald-400/60"
                  />
                </label>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap gap-1">
                    {FLORA_LIST.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        disabled={bouquet.length >= 12}
                        onClick={() => onAddToBouquet(sp.id)}
                        title={`Add ${sp.commonName} to bouquet`}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/6 hover:bg-white/12 disabled:opacity-40 text-[11px] text-stone-200 transition-colors whitespace-nowrap shrink-0"
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: sp.swatchHex }}
                          aria-hidden="true"
                        />
                        <span>+ {sp.commonName.split(' ').slice(-1)[0]}</span>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={onSavePostcard}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#205843] hover:bg-[#276b52] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <Camera className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{postcardSaved ? 'Keepsake Saved' : 'Save Keepsake Card'}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'weather' && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {WEATHER_ORDER.map((preset) => {
                const cfg = WEATHER_CONFIGS[preset];
                const isSelected = weather === preset;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onWeatherChange(preset)}
                    aria-pressed={isSelected}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border text-left transition-colors focus-visible:outline-2 focus-visible:outline-emerald-300 ${
                      isSelected
                        ? 'bg-[#1c4234] border-emerald-400/50 text-white'
                        : 'bg-white/4 border-white/8 text-stone-300 hover:bg-white/9 hover:text-white'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <WeatherIcon preset={preset} />
                      <span className="text-xs font-semibold truncate">{cfg.label}</span>
                    </div>
                    <span className="font-mono-tabular text-[11px] text-stone-400 shrink-0">
                      {cfg.windKmh} km/h
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {activeTab === 'places' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {VALLEY_WAYPOINTS.map((wp) => {
                  const isActive = activeWaypoint === wp.id;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() => onWaypointSelect(wp.id)}
                      className={`px-3 py-2 rounded-xl border text-left transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-300 ${
                        isActive
                          ? 'bg-[#1c4234] border-emerald-400/50 text-white'
                          : 'bg-white/4 border-white/8 text-stone-200 hover:bg-white/9'
                      }`}
                    >
                      <span className="text-xs font-medium">{wp.name}</span>
                      <span className="ml-2 font-mono-tabular text-[11px] text-stone-400">
                        {wp.elevationM} m
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-stone-400">
                {navMode === 'walk'
                  ? 'Walk Mode: Drag to look around · WASD or Arrow keys to walk the trail · Double-click anywhere on the meadow to glide there.'
                  : 'Drag to orbit · Scroll or pinch to zoom · Double-click the meadow to glide there · Switch to Walk to stroll the trail.'}
              </p>
            </div>
          )}

          {activeTab === 'sounds' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onAudioMixChange({ ...audioMix, enabled: !audioMix.enabled })}
                  aria-pressed={audioMix.enabled}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    audioMix.enabled
                      ? 'bg-[#214f3d] text-white'
                      : 'bg-white/8 text-stone-200 hover:bg-white/14'
                  }`}
                >
                  {audioMix.enabled ? (
                    <>
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Nature Soundscape On</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Turn On Nature Sounds</span>
                    </>
                  )}
                </button>
                <span className="text-[11px] text-stone-400">
                  Discovering wildflowers plays soft Himalayan harp chords alongside the wind, birds, and stream.
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-2.5">
                {(
                  [
                    { key: 'wind', label: 'Mountain Wind' },
                    { key: 'stream', label: 'Glacial Stream' },
                    { key: 'birds', label: 'Alpine Birds & Harp' },
                    { key: 'rain', label: 'Monsoon Rain' },
                  ] as const
                ).map((ch) => (
                  <label key={ch.key} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px] text-stone-300">
                      <span>{ch.label}</span>
                      <span className="font-mono-tabular text-stone-400">
                        {Math.round(audioMix[ch.key] * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={audioMix[ch.key]}
                      onChange={(e) =>
                        onAudioMixChange({
                          ...audioMix,
                          enabled: true,
                          [ch.key]: Number(e.target.value),
                        })
                      }
                      className="alpine-slider w-full"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
