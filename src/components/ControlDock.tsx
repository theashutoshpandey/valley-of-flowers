import React from 'react';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  CloudFog,
  CloudRain,
  Compass,
  Flower2,
  Footprints,
  Heart,
  Moon,
  Music,
  Orbit,
  RotateCcw,
  Smartphone,
  Sun,
  Sunset,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { FLORA_LIST, VALLEY_WAYPOINTS, WEATHER_CONFIGS } from '../world/floraData';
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
  onDockActivity: () => void;
  activeTab: DockTab;
  onTabChange: (tab: DockTab) => void;
  weather: WeatherPreset;
  onWeatherChange: (preset: WeatherPreset) => void;
  activeWaypoint: WaypointId | null;
  onWaypointSelect: (id: WaypointId) => void;
  selectedSpecies: FloraSpeciesId | null;
  onSpeciesFocus: (id: FloraSpeciesId) => void;
  bouquet: BouquetItem[];
  onAddToBouquet: (id: FloraSpeciesId) => void;
  onRemoveLastFromBouquet: () => void;
  onClearBouquet: () => void;
  keepsakeNote: string;
  onKeepsakeNoteChange: (note: string) => void;
  navMode: NavigationMode;
  onNavModeChange: (mode: NavigationMode) => void;
  audioMix: AudioMix;
  onAudioMixChange: (next: AudioMix) => void;
  onSavePostcard: () => void;
  postcardSaved: boolean;
  onSaveWallpaper: () => void;
  wallpaperSaved: boolean;
  onResetView: () => void;
}

const WEATHER_ORDER: WeatherPreset[] = ['sunny', 'mist', 'rain', 'golden', 'twilight'];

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
    case 'twilight':
      return <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />;
  }
}

export const ControlDock: React.FC<ControlDockProps> = ({
  collapsed,
  onToggleCollapsed,
  onDockInteractChange,
  onDockActivity,
  activeTab,
  onTabChange,
  weather,
  onWeatherChange,
  activeWaypoint,
  onWaypointSelect,
  selectedSpecies,
  onSpeciesFocus,
  bouquet,
  onAddToBouquet,
  onRemoveLastFromBouquet,
  onClearBouquet,
  keepsakeNote,
  onKeepsakeNoteChange,
  navMode,
  onNavModeChange,
  audioMix,
  onAudioMixChange,
  onSavePostcard,
  postcardSaved,
  onSaveWallpaper,
  wallpaperSaved,
  onResetView,
}) => {
  const tabs = [
    { id: 'flowers', label: 'Flowers', shortLabel: 'Flowers', icon: Flower2 },
    {
      id: 'bouquet',
      label: bouquet.length > 0 ? `Bouquet (${bouquet.length})` : 'Bouquet',
      shortLabel: bouquet.length > 0 ? `Bouquet ${bouquet.length}` : 'Bouquet',
      icon: Heart,
    },
    { id: 'weather', label: 'Weather', shortLabel: 'Weather', icon: Sun },
    { id: 'places', label: 'Places', shortLabel: 'Places', icon: Compass },
    { id: 'sounds', label: 'Sounds', shortLabel: 'Sounds', icon: Music },
  ] as const;

  return (
    <div
      className="fixed bottom-0 inset-x-0 z-20 pointer-events-none flex flex-col items-center gap-2 px-2 sm:px-4 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:pb-4"
      aria-label="Valley exploration controls"
    >
      {/* Compact Collapse / Expand Handle + Quick Exit Walk Action */}
      <div className="pointer-events-auto flex items-center gap-2">
        {collapsed && navMode === 'walk' && (
          <button
            type="button"
            onClick={() => onNavModeChange('orbit')}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#0c1512]/88 border border-emerald-300/30 text-xs font-medium text-emerald-100 hover:bg-[#142620]/95 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-300"
          >
            <Orbit className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
            <span>Orbit View</span>
          </button>
        )}

        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-expanded={!collapsed}
          className={`inline-flex items-center gap-1.5 min-h-[38px] px-4 py-1.5 rounded-xl bg-[#0c1512]/88 border border-white/15 text-xs font-medium text-stone-100 hover:text-white hover:bg-[#14231e]/95 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 shadow-lg focus-visible:outline-2 focus-visible:outline-emerald-300 ${
            collapsed ? 'opacity-85 hover:opacity-100' : 'opacity-100'
          }`}
        >
          {collapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Hide</span>
            </>
          )}
        </button>
      </div>

      {/* Main Responsive Bottom Control Dock */}
      <div
        onPointerEnter={() => onDockInteractChange(true)}
        onPointerLeave={() => onDockInteractChange(false)}
        onPointerDownCapture={onDockActivity}
        onFocusCapture={() => onDockInteractChange(true)}
        onBlurCapture={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
            onDockInteractChange(false);
          }
        }}
        className={`pointer-events-auto w-full max-w-[920px] rounded-2xl bg-[#0c1512]/92 border border-white/14 shadow-2xl transition-all duration-200 ease-out origin-bottom ${
          collapsed
            ? 'opacity-0 translate-y-5 pointer-events-none h-0 overflow-hidden border-0'
            : 'opacity-100 translate-y-0'
        }`}
      >
        {/* Dock Header: Responsive 2-row ergonomic layout on mobile, single unified row on md+ */}
        <div className="flex flex-col-reverse md:flex-row md:items-center md:justify-between gap-2 px-2.5 py-2 sm:px-4 sm:py-2.5 border-b border-white/10">
          {/* 5 Primary Tabs — even 5-col thumb bar on mobile, compact segmented strip on desktop */}
          <div
            role="tablist"
            aria-label="Valley controls"
            className="grid grid-cols-5 md:flex md:items-center gap-1 bg-white/5 p-1 rounded-xl"
          >
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={() => onTabChange(tab.id)}
                  className={`flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-1.5 min-h-[44px] md:min-h-[34px] px-1 md:px-3 py-1.5 rounded-lg text-[10px] md:text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-300 ${
                    isActive
                      ? 'bg-[#214f3d] text-white shadow-sm'
                      : 'text-stone-300 hover:text-white hover:bg-white/8 active:bg-white/12'
                  }`}
                >
                  <Icon className="w-4 h-4 md:w-3.5 md:h-3.5 shrink-0" aria-hidden="true" />
                  <span className="md:hidden truncate max-w-full">{tab.shortLabel}</span>
                  <span className="hidden md:inline">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Utility Row: Orbit / Walk Switcher + Postcard + Reset */}
          <div className="flex items-center justify-between md:justify-end gap-2 shrink-0">
            <div className="flex items-center gap-0.5 bg-white/5 p-1 rounded-xl">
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
                    className={`inline-flex items-center justify-center gap-1.5 min-h-[36px] md:min-h-[32px] px-3 md:px-2.5 py-1 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-300 ${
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

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onSavePostcard}
                className="inline-flex items-center justify-center gap-1.5 min-h-[38px] md:min-h-[34px] px-3 py-1.5 rounded-xl bg-white/7 hover:bg-white/14 active:bg-white/18 text-xs font-medium text-stone-100 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-300"
                title="Save a framed keepsake postcard of this view"
              >
                <Camera className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                <span>{postcardSaved ? 'Saved' : 'Postcard'}</span>
              </button>

              <button
                type="button"
                onClick={onResetView}
                aria-label="Return to Pushpawati Meadow"
                title="Return to meadow"
                className="inline-flex items-center justify-center min-w-[38px] min-h-[38px] md:min-w-[34px] md:min-h-[34px] rounded-xl bg-white/7 hover:bg-white/14 active:bg-white/18 text-stone-300 hover:text-white transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-emerald-300"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Active Tab Content — scroll-safe on compact mobile viewports */}
        <div className="px-3 py-2.5 sm:px-4 sm:py-3 max-h-[44dvh] sm:max-h-none overflow-y-auto overscroll-contain">
          {activeTab === 'flowers' && (
            <div className="space-y-2">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2">
                {FLORA_LIST.map((sp) => {
                  const isSelected = selectedSpecies === sp.id;
                  return (
                    <button
                      key={sp.id}
                      type="button"
                      onClick={() => onSpeciesFocus(sp.id)}
                      className={`flex items-center gap-2.5 min-h-[46px] px-3 py-2 rounded-xl border text-left transition-colors min-w-0 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-emerald-300 ${
                        isSelected
                          ? 'bg-[#1c4234] border-emerald-400/50 text-white'
                          : 'bg-white/4 border-white/8 text-stone-200 hover:bg-white/9'
                      }`}
                    >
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
                    </button>
                  );
                })}
              </div>
              <p className="hidden sm:block text-[11px] text-stone-400">
                Select any Himalayan wildflower to glide straight to its meadow patch and add stems to Your Bouquet.
              </p>
            </div>
          )}

          {activeTab === 'bouquet' && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
              {/* Bouquet preview + count + undo/clear */}
              <div className="flex items-center justify-between sm:justify-start gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="rounded-xl bg-white/5 border border-white/10 p-1.5 sm:p-2 shrink-0">
                    <div className="scale-90 sm:scale-100 origin-center">
                      <BouquetVisual items={bouquet} />
                    </div>
                  </div>
                  <div className="space-y-1 min-w-0 max-w-[200px]">
                    <div className="font-display text-base sm:text-lg font-semibold text-stone-100 leading-tight">
                      Your Bouquet
                    </div>
                    <div className="text-xs text-stone-400 leading-snug">
                      {bouquet.length === 0
                        ? 'Pick wildflowers below to gather a bouquet.'
                        : `${bouquet.length} of 12 hand-picked blooms`}
                    </div>
                    {bouquet.length > 0 && (
                      <div className="flex items-center gap-3 pt-0.5">
                        <button
                          type="button"
                          onClick={onRemoveLastFromBouquet}
                          className="inline-flex items-center gap-1 py-1 text-[11px] text-stone-300 hover:text-white transition-colors"
                        >
                          <Undo2 className="w-3 h-3" aria-hidden="true" />
                          <span>Undo</span>
                        </button>
                        <button
                          type="button"
                          onClick={onClearBouquet}
                          className="inline-flex items-center gap-1 py-1 text-[11px] text-stone-300 hover:text-white transition-colors"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          <span>Clear</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Note + quick flower pickers + save actions */}
              <div className="flex-1 min-w-0 space-y-2.5">
                <label className="block">
                  <span className="text-[11px] text-stone-400">Personal Keepsake Note</span>
                  <input
                    type="text"
                    maxLength={80}
                    value={keepsakeNote}
                    onChange={(e) => onKeepsakeNoteChange(e.target.value)}
                    placeholder="Every wildflower in this valley blooms for you"
                    className="mt-1 w-full rounded-xl bg-white/6 border border-white/12 px-3 py-2 text-[16px] sm:text-xs text-stone-100 placeholder:text-stone-500 focus:outline-none focus:border-emerald-400/60"
                  />
                </label>

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  {/* Swipeable single-row strip on mobile, neat wrap on desktop */}
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar sm:flex-wrap pb-0.5 sm:pb-0">
                    {FLORA_LIST.map((sp) => (
                      <button
                        key={sp.id}
                        type="button"
                        disabled={bouquet.length >= 12}
                        onClick={() => onAddToBouquet(sp.id)}
                        title={`Add ${sp.commonName} to bouquet`}
                        className="inline-flex items-center gap-1.5 min-h-[34px] px-2.5 py-1 rounded-lg bg-white/7 hover:bg-white/14 active:bg-white/20 disabled:opacity-40 text-xs sm:text-[11px] text-stone-100 transition-colors whitespace-nowrap shrink-0"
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

                  <div className="grid grid-cols-2 sm:flex sm:items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={onSaveWallpaper}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/16 text-xs font-medium text-stone-100 transition-colors whitespace-nowrap shrink-0"
                      title="Save a 1080×1920 vertical phone wallpaper"
                    >
                      <Smartphone className="w-3.5 h-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                      <span>{wallpaperSaved ? 'Saved' : 'Wallpaper'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={onSavePostcard}
                      className="inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[34px] px-3.5 py-1.5 rounded-xl bg-[#205843] hover:bg-[#276b52] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                    >
                      <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{postcardSaved ? 'Saved' : 'Keepsake Card'}</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'weather' && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 sm:gap-2">
              {WEATHER_ORDER.map((preset, idx) => {
                const cfg = WEATHER_CONFIGS[preset];
                const isSelected = weather === preset;
                const isFifthOnMobile = idx === WEATHER_ORDER.length - 1;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => onWeatherChange(preset)}
                    aria-pressed={isSelected}
                    className={`flex items-center justify-between gap-2 min-h-[46px] px-3 py-2.5 rounded-xl border text-left transition-colors active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-emerald-300 ${
                      isFifthOnMobile ? 'col-span-2 sm:col-span-1' : ''
                    } ${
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
            <div className="space-y-2">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                {VALLEY_WAYPOINTS.map((wp, idx) => {
                  const isActive = activeWaypoint === wp.id;
                  const isFifthOnMobile = idx === VALLEY_WAYPOINTS.length - 1;
                  return (
                    <button
                      key={wp.id}
                      type="button"
                      onClick={() => onWaypointSelect(wp.id)}
                      className={`flex items-center justify-between sm:flex-col sm:items-start gap-1 min-h-[46px] px-3 py-2 rounded-xl border text-left transition-colors min-w-0 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-emerald-300 ${
                        isFifthOnMobile ? 'col-span-2 sm:col-span-1' : ''
                      } ${
                        isActive
                          ? 'bg-[#1c4234] border-emerald-400/50 text-white'
                          : 'bg-white/4 border-white/8 text-stone-200 hover:bg-white/9'
                      }`}
                    >
                      <span className="text-xs font-medium truncate max-w-full">{wp.name}</span>
                      <span className="font-mono-tabular text-[11px] text-stone-400 shrink-0">
                        {wp.elevationM.toLocaleString()} m
                      </span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-stone-400 leading-snug">
                {navMode === 'walk' ? (
                  <>
                    <span className="md:hidden">
                      Walk Mode: Drag the bottom-left joystick to walk · Drag the view to look around.
                    </span>
                    <span className="hidden md:inline">
                      Walk Mode: Use WASD or Arrow keys to walk · Drag to look around · Double-click to glide.
                    </span>
                  </>
                ) : (
                  'Drag to orbit · Pinch or scroll to zoom · Double-tap the meadow to glide anywhere.'
                )}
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
                  className={`inline-flex items-center gap-2 min-h-[40px] sm:min-h-[34px] px-3.5 py-1.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    audioMix.enabled
                      ? 'bg-[#214f3d] text-white'
                      : 'bg-white/8 text-stone-100 hover:bg-white/14'
                  }`}
                >
                  {audioMix.enabled ? (
                    <>
                      <Volume2 className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                      <span>Nature Soundscape On</span>
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-4 h-4 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                      <span>Turn On Nature Sounds</span>
                    </>
                  )}
                </button>
                <span className="hidden sm:inline text-[11px] text-stone-400">
                  Pure Himalayan wind, glacial stream, alpine birds, monsoon rain, and night crickets.
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-4 sm:gap-x-5 gap-y-3">
                {(
                  [
                    { key: 'wind', label: 'Mountain Wind' },
                    { key: 'stream', label: 'Glacial Stream' },
                    { key: 'birds', label: 'Alpine Birds' },
                    { key: 'rain', label: 'Monsoon Rain' },
                  ] as const
                ).map((ch) => (
                  <label key={ch.key} className="flex flex-col gap-1.5 py-0.5">
                    <div className="flex items-center justify-between text-xs sm:text-[11px] text-stone-200">
                      <span className="truncate">{ch.label}</span>
                      <span className="font-mono-tabular text-stone-400 ml-1">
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
