/** Beginner-/Professional-Modus: reine UI-Einstellung (verändert nie Projekt- oder Audiodaten). */
export type UiMode = 'beginner' | 'pro';
export type ViewId = 'seq' | 'roll' | 'pads' | 'samples' | 'mixer' | 'arrange' | 'sound' | 'mixai' | 'export';

export const ALL_VIEWS: ReadonlyArray<readonly [ViewId, string]> = [
  ['seq', 'Step Sequencer'], ['roll', 'Piano Roll'], ['pads', 'MPC Pads'], ['samples', 'Sample Studio'], ['mixer', 'Mixer'],
  ['arrange', 'Arrangement'], ['sound', 'Sound Designer'], ['mixai', 'KI Mix'], ['export', 'Export'],
];

/** Beginner: Beat bauen, per Pads spielen, zum Song ausbauen, exportieren. */
export const BEGINNER_VIEWS: readonly ViewId[] = ['seq', 'pads', 'arrange', 'export'];

export const visibleViews = (mode: UiMode): ReadonlyArray<readonly [ViewId, string]> =>
  mode === 'pro' ? ALL_VIEWS : ALL_VIEWS.filter(([id]) => BEGINNER_VIEWS.includes(id));

/** Ist die aktuelle Ansicht im Modus nicht verfügbar, wird auf den Sequencer zurückgefallen. */
export const normalizeView = (mode: UiMode, view: ViewId): ViewId => (visibleViews(mode).some(([id]) => id === view) ? view : 'seq');

export const parseMode = (raw: unknown): UiMode => (raw === 'pro' ? 'pro' : 'beginner');

/** Beginner sieht Seed und Step-Länge nicht (Pro: volle Kontrolle). */
export const showAdvancedControls = (mode: UiMode): boolean => mode === 'pro';

export const VIEW_TIPS: Partial<Record<ViewId, string>> = {
  seq: 'Klicke ins Raster, um Töne zu setzen. 🎲 „Neuer Beat“ erzeugt einen kompletten Beat; im Tab „KI Producer“ kannst du ihn per Text verändern.',
  pads: 'Spiele die 16 Pads mit Maus oder Tastatur. Mit „Aufnahme“ landen deine Treffer im Pattern.',
  arrange: 'Mit „Aus Loop Arrangement erstellen“ wird aus deinem Loop ein ganzer Song.',
  export: 'Exportiere deinen Beat als WAV, MP3 oder MIDI.',
};
