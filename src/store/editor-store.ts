import { create } from "zustand";
import type {
  AudioSettings,
  CaptionPreset,
  CaptionStyleSettings,
  Clip,
  ClipEditState,
  CropAndFraming,
  EditorTemplate,
  TextOverlayItem,
  VisualEffectsSettings,
  WordTimestamp,
} from "@/types";
import { CAPTION_PRESETS } from "@/lib/templates";
import { getResolutionDimensions } from "@/lib/utils";

interface EditorSnapshot {
  edit: ClipEditState;
  words: WordTimestamp[];
  title: string;
  description: string;
  hashtags: string[];
}

interface EditorStoreState {
  clip: Clip | null;
  edit: ClipEditState | null;
  words: WordTimestamp[];
  title: string;
  description: string;
  hashtags: string[];
  currentTime: number; // absolute video timeline seconds
  isPlaying: boolean;
  loopRegion: boolean;
  timelineZoom: number;
  selectedOverlayId: string | null;
  dirty: boolean;
  past: EditorSnapshot[];
  future: EditorSnapshot[];

  initClip: (clip: Clip) => void;
  setCurrentTime: (t: number) => void;
  setIsPlaying: (playing: boolean) => void;
  setLoopRegion: (loop: boolean) => void;
  setTimelineZoom: (zoom: number) => void;
  setSelectedOverlayId: (id: string | null) => void;

  setClipRange: (startTime: number, endTime: number) => void;
  setSnapOptions: (opts: Partial<Pick<ClipEditState, "snapToSentence" | "snapToScene" | "snapToSilence">>) => void;
  updateFraming: (partial: Partial<CropAndFraming>) => void;
  updateCaptions: (partial: Partial<CaptionStyleSettings>) => void;
  applyCaptionPreset: (preset: CaptionPreset) => void;
  updateWordText: (wordId: string, newText: string) => void;
  setWords: (words: WordTimestamp[]) => void;
  updateAudio: (partial: Partial<AudioSettings>) => void;
  addOverlay: (overlay: Omit<TextOverlayItem, "id">) => void;
  updateOverlay: (id: string, partial: Partial<TextOverlayItem>) => void;
  removeOverlay: (id: string) => void;
  updateEffects: (partial: Partial<VisualEffectsSettings>) => void;
  applyTemplate: (template: EditorTemplate) => void;
  updateMetadata: (partial: { title?: string; description?: string; hashtags?: string[] }) => void;

  undo: () => void;
  redo: () => void;
  markSaved: () => void;
}

function cloneSnapshot(state: EditorStoreState): EditorSnapshot | null {
  if (!state.edit) return null;
  return {
    edit: structuredClone(state.edit),
    words: structuredClone(state.words),
    title: state.title,
    description: state.description,
    hashtags: [...state.hashtags],
  };
}

export const useEditorStore = create<EditorStoreState>((set, get) => ({
  clip: null,
  edit: null,
  words: [],
  title: "",
  description: "",
  hashtags: [],
  currentTime: 0,
  isPlaying: false,
  loopRegion: true,
  timelineZoom: 1,
  selectedOverlayId: null,
  dirty: false,
  past: [],
  future: [],

  initClip: (clip) =>
    set({
      clip,
      edit: structuredClone(clip.edit),
      words: structuredClone(clip.words),
      title: clip.title,
      description: clip.description,
      hashtags: [...clip.hashtags],
      currentTime: clip.edit.startTime,
      isPlaying: false,
      dirty: false,
      past: [],
      future: [],
      selectedOverlayId: null,
    }),

  setCurrentTime: (currentTime) => set({ currentTime }),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setLoopRegion: (loopRegion) => set({ loopRegion }),
  setTimelineZoom: (timelineZoom) =>
    set({ timelineZoom: Math.max(0.5, Math.min(4, timelineZoom)) }),
  setSelectedOverlayId: (selectedOverlayId) => set({ selectedOverlayId }),

  setClipRange: (startTime, endTime) => {
    const state = get();
    const snap = cloneSnapshot(state);
    if (!state.edit || !snap) return;
    const safeStart = Math.max(0, Number(startTime.toFixed(2)));
    const safeEnd = Math.max(safeStart + 2, Number(endTime.toFixed(2)));
    set({
      past: [...state.past.slice(-29), snap],
      future: [],
      dirty: true,
      edit: { ...state.edit, startTime: safeStart, endTime: safeEnd },
      currentTime:
        state.currentTime < safeStart || state.currentTime > safeEnd
          ? safeStart
          : state.currentTime,
    });
  },

  setSnapOptions: (opts) => {
    const state = get();
    if (!state.edit) return;
    set({
      dirty: true,
      edit: { ...state.edit, ...opts },
    });
  },

  updateFraming: (partial) => {
    const state = get();
    const snap = cloneSnapshot(state);
    if (!state.edit || !snap) return;
    const nextFraming = { ...state.edit.framing, ...partial };
    if (partial.aspectRatio || partial.resolutionPreset) {
      const dims = getResolutionDimensions(
        nextFraming.resolutionPreset,
        nextFraming.aspectRatio,
        nextFraming.customWidth,
        nextFraming.customHeight
      );
      nextFraming.customWidth = dims.width;
      nextFraming.customHeight = dims.height;
    }
    set({
      past: [...state.past.slice(-29), snap],
      future: [],
      dirty: true,
      edit: { ...state.edit, framing: nextFraming },
    });
  },

  updateCaptions: (partial) => {
    const state = get();
    const snap = cloneSnapshot(state);
    if (!state.edit || !snap) return;
    set({
      past: [...state.past.slice(-29), snap],
      future: [],
      dirty: true,
      edit: {
        ...state.edit,
        captions: { ...state.edit.captions, ...partial },
      },
    });
  },

  applyCaptionPreset: (preset) => {
    const state = get();
    const snap = cloneSnapshot(state);
    if (!state.edit || !snap) return;
    set({
      past: [...state.past.slice(-29), snap],
      future: [],
      dirty: true,
      edit: {
        ...state.edit,
        captions: { ...CAPTION_PRESETS[preset] },
      },
    });
  },

  updateWordText: (wordId, newText) => {
    const state = get();
    const snap = cloneSnapshot(state);
    if (!snap) return;
    set({
      past: [...state.past.slice(-29), snap],
      future: [],
      dirty: true,
      words: state.words.map((w) => (w.id === wordId ? { ...w, word: newText } : w)),
    });
  },

  setWords: (words) => {
    const state = get();
    const snap = cloneSnapshot(state);
    if (!snap) return;
    set({
      past: [...state.past.slice(-29), snap],
      future: [],
      dirty: true,
      words,
    });
  },

  updateAudio: (partial) => {
    const state = get();
    const snap = cloneSnapshot(state);
    if (!state.edit || !snap) return;
    set({
      past: [...state.past.slice(-29), snap],
      future: [],
      dirty: true,
      edit: { ...state.edit, audio: { ...state.edit.audio, ...partial } },
    });
  },

  addOverlay: (overlay) => {
    const state = get();
    const snap = cloneSnapshot(state);
    if (!state.edit || !snap) return;
    const id = `ov-${Math.random().toString(36).slice(2, 9)}`;
    set({
      past: [...state.past.slice(-29), snap],
      future: [],
      dirty: true,
      selectedOverlayId: id,
      edit: {
        ...state.edit,
        overlays: [...state.edit.overlays, { ...overlay, id }],
      },
    });
  },

  updateOverlay: (id, partial) => {
    const state = get();
    const snap = cloneSnapshot(state);
    if (!state.edit || !snap) return;
    set({
      past: [...state.past.slice(-29), snap],
      future: [],
      dirty: true,
      edit: {
        ...state.edit,
        overlays: state.edit.overlays.map((ov) =>
          ov.id === id ? { ...ov, ...partial } : ov
        ),
      },
    });
  },

  removeOverlay: (id) => {
    const state = get();
    const snap = cloneSnapshot(state);
    if (!state.edit || !snap) return;
    set({
      past: [...state.past.slice(-29), snap],
      future: [],
      dirty: true,
      selectedOverlayId: state.selectedOverlayId === id ? null : state.selectedOverlayId,
      edit: {
        ...state.edit,
        overlays: state.edit.overlays.filter((ov) => ov.id !== id),
      },
    });
  },

  updateEffects: (partial) => {
    const state = get();
    const snap = cloneSnapshot(state);
    if (!state.edit || !snap) return;
    set({
      past: [...state.past.slice(-29), snap],
      future: [],
      dirty: true,
      edit: {
        ...state.edit,
        effects: { ...state.edit.effects, ...partial },
      },
    });
  },

  applyTemplate: (template) => {
    const state = get();
    const snap = cloneSnapshot(state);
    if (!state.edit || !snap) return;

    const dims = getResolutionDimensions(
      template.resolutionPreset,
      template.aspectRatio
    );
    const clipDuration = Math.max(5, state.edit.endTime - state.edit.startTime);

    const templateOverlays: TextOverlayItem[] = template.defaultOverlays.map(
      (item, idx) => ({
        id: `ov-tpl-${idx}-${Math.random().toString(36).slice(2, 6)}`,
        type: item.type || "title",
        text: item.text || template.name,
        x: item.x ?? 50,
        y: item.y ?? 14,
        fontSize: item.fontSize ?? 24,
        fontFamily: "Space Grotesk",
        color: item.color || "#FFFFFF",
        backgroundColor: item.backgroundColor || "#7C3AED",
        opacity: 0.95,
        startOffset: 0,
        endOffset: clipDuration,
        animation: "pop",
      })
    );

    set({
      past: [...state.past.slice(-29), snap],
      future: [],
      dirty: true,
      edit: {
        ...state.edit,
        templateId: template.id,
        framing: {
          ...state.edit.framing,
          aspectRatio: template.aspectRatio,
          resolutionPreset: template.resolutionPreset,
          customWidth: dims.width,
          customHeight: dims.height,
          backgroundMode: template.backgroundMode,
          safeZonePlatform: template.platform,
        },
        captions: { ...CAPTION_PRESETS[template.captionPreset] },
        overlays: templateOverlays,
        effects: { ...state.edit.effects, ...template.defaultEffects },
      },
    });
  },

  updateMetadata: (partial) => {
    const state = get();
    const snap = cloneSnapshot(state);
    if (!snap) return;
    set({
      past: [...state.past.slice(-29), snap],
      future: [],
      dirty: true,
      title: partial.title ?? state.title,
      description: partial.description ?? state.description,
      hashtags: partial.hashtags ?? state.hashtags,
    });
  },

  undo: () => {
    const state = get();
    if (state.past.length === 0) return;
    const prev = state.past[state.past.length - 1];
    const current = cloneSnapshot(state);
    set({
      edit: prev.edit,
      words: prev.words,
      title: prev.title,
      description: prev.description,
      hashtags: prev.hashtags,
      past: state.past.slice(0, -1),
      future: current ? [current, ...state.future] : state.future,
      dirty: true,
    });
  },

  redo: () => {
    const state = get();
    if (state.future.length === 0) return;
    const next = state.future[0];
    const current = cloneSnapshot(state);
    set({
      edit: next.edit,
      words: next.words,
      title: next.title,
      description: next.description,
      hashtags: next.hashtags,
      past: current ? [...state.past, current] : state.past,
      future: state.future.slice(1),
      dirty: true,
    });
  },

  markSaved: () => set({ dirty: false }),
}));
