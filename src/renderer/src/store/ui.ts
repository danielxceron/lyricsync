import { create } from 'zustand'
import type { Line, Mode, Project, RecentEntry } from '../../../shared/types'
import { uid } from '../../../core/id'

export type SettingsSection = 'sync' | 'latency' | 'appearance' | 'tracks' | 'advanced'
export type DialogName =
  | 'onboarding'
  | 'welcome'
  | 'shortcuts'
  | 'about'
  | 'recovery'
  | 'calibration'
  | 'settings'
  | 'export'
  | 'project'
  | 'importLyrics'
  | 'audioMissing'
  | 'unsaved'
export type ToastKind = 'info' | 'success' | 'error'
export type ConfirmChoice = 'save' | 'discard' | 'cancel'

export interface ToastAction {
  label: string
  run: () => void
}

export interface Toast {
  id: string
  message: string
  kind: ToastKind
  action?: ToastAction
}

export interface UnsavedRequest {
  action: string
  resolve: (choice: ConfirmChoice) => void
}

export interface WordSelection {
  lineId: string
  wordId: string
  letterIndex?: number
}

export interface UiStore {
  selection: string[]
  selectedWord: WordSelection | null
  activeLineId: string | null
  settingsSection: SettingsSection
  mode: Mode
  resyncMode: boolean
  ripple: boolean
  calibrating: boolean
  timelineHeight: number
  timelineWidth: number
  dialogs: Record<DialogName, boolean>
  recoveryProject: Project | null
  recent: RecentEntry[]
  toasts: Toast[]
  unsavedRequest: UnsavedRequest | null
  missingAudio: { path: string; name: string } | null
  lastAutosaveAt: number | null
  revealLineId: string | null
  lineClipboard: Line[]
  presenterOpen: boolean

  selectLine: (id: string, additive?: boolean) => void
  toggleLine: (id: string) => void
  selectAll: (ids: string[]) => void
  clearSelection: () => void
  clearWordSelection: () => void
  selectWord: (lineId: string, wordId: string, letterIndex?: number) => void
  setActiveLine: (id: string | null) => void
  openSettings: (section?: SettingsSection) => void
  setSettingsSection: (section: SettingsSection) => void
  setMode: (mode: Mode) => void
  setResyncMode: (on: boolean) => void
  setRipple: (on: boolean) => void
  setCalibrating: (on: boolean) => void
  setTimelineHeight: (height: number) => void
  setTimelineWidth: (width: number) => void
  openDialog: (name: DialogName) => void
  closeDialog: (name: DialogName) => void
  setRecoveryProject: (project: Project | null) => void
  setRecent: (recent: RecentEntry[]) => void
  requestUnsaved: (action: string) => Promise<ConfirmChoice>
  resolveUnsaved: (choice: ConfirmChoice) => void
  setMissingAudio: (missing: { path: string; name: string } | null) => void
  setLastAutosaveAt: (at: number | null) => void
  toast: (message: string, kind?: ToastKind, action?: ToastAction) => void
  dismissToast: (id: string) => void
  consumeReveal: () => void
  setLineClipboard: (lines: Line[]) => void
  setPresenterOpen: (open: boolean) => void
}

export const useUiStore = create<UiStore>()((set, get) => ({
  selection: [],
  selectedWord: null,
  activeLineId: null,
  settingsSection: 'sync',
  mode: 'line',
  resyncMode: false,
  ripple: false,
  calibrating: false,
  timelineHeight: 320,
  timelineWidth: 900,
  dialogs: {
    onboarding: false,
    welcome: false,
    shortcuts: false,
    about: false,
    recovery: false,
    calibration: false,
    settings: false,
    export: false,
    project: false,
    importLyrics: false,
    audioMissing: false,
    unsaved: false
  },
  recoveryProject: null,
  recent: [],
  toasts: [],
  unsavedRequest: null,
  missingAudio: null,
  lastAutosaveAt: null,
  revealLineId: null,
  lineClipboard: [],
  presenterOpen: false,

  selectLine: (id, additive = false) =>
    set(state => {
      if (additive) {
        const has = state.selection.includes(id)
        return {
          selection: has
            ? state.selection.filter(x => x !== id)
            : [...state.selection, id],
          selectedWord: null,
          revealLineId: id
        }
      }
      return { selection: [id], selectedWord: null, revealLineId: id }
    }),

  toggleLine: id =>
    set(state => ({
      selection: state.selection.includes(id)
        ? state.selection.filter(x => x !== id)
        : [...state.selection, id],
      selectedWord: null
    })),

  selectAll: ids => set({ selection: ids, selectedWord: null }),
  clearSelection: () => set({ selection: [], selectedWord: null }),
  clearWordSelection: () => set({ selectedWord: null }),
  selectWord: (lineId, wordId, letterIndex) =>
    set({ selection: [lineId], selectedWord: { lineId, wordId, letterIndex } }),
  setActiveLine: id => set({ activeLineId: id }),
  openSettings: section =>
    set(state => ({
      settingsSection: section ?? state.settingsSection,
      dialogs: { ...state.dialogs, settings: true }
    })),
  setSettingsSection: settingsSection => set({ settingsSection }),
  setMode: mode => set({ mode, resyncMode: false }),
  setResyncMode: resyncMode => set({ resyncMode }),
  setRipple: ripple => set({ ripple }),
  setCalibrating: calibrating => set({ calibrating }),
  setTimelineHeight: height => {
    const max = typeof window !== 'undefined' ? window.innerHeight * 0.72 : 700
    set({ timelineHeight: Math.max(230, Math.min(max, height)) })
  },
  setTimelineWidth: width => set({ timelineWidth: Math.max(320, width) }),
  openDialog: name =>
    set(state => ({ dialogs: { ...state.dialogs, [name]: true } })),
  closeDialog: name =>
    set(state => ({ dialogs: { ...state.dialogs, [name]: false } })),
  setRecoveryProject: recoveryProject => set({ recoveryProject }),
  setRecent: recent => set({ recent }),
  requestUnsaved: action =>
    new Promise(resolve =>
      set(state => ({
        unsavedRequest: { action, resolve },
        dialogs: { ...state.dialogs, unsaved: true }
      }))
    ),
  resolveUnsaved: choice => {
    const request = get().unsavedRequest
    set(state => ({
      unsavedRequest: null,
      dialogs: { ...state.dialogs, unsaved: false }
    }))
    request?.resolve(choice)
  },
  setMissingAudio: missingAudio => set({ missingAudio }),
  setLastAutosaveAt: lastAutosaveAt => set({ lastAutosaveAt }),
  toast: (message, kind = 'info', action) => {
    const id = uid('toast')
    set(state => ({ toasts: [...state.toasts, { id, message, kind, action }] }))
    setTimeout(
      () => {
        const store = get()
        store.dismissToast(id)
      },
      action ? 6000 : 3000
    )
  },
  dismissToast: id =>
    set(state => ({ toasts: state.toasts.filter(t => t.id !== id) })),
  consumeReveal: () => set({ revealLineId: null }),
  setLineClipboard: lines => set({ lineClipboard: lines }),
  setPresenterOpen: presenterOpen => set({ presenterOpen })
}))
