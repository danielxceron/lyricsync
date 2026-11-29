export const IPC = {
  openAudio: 'dialog:open-audio',
  openLyricsFile: 'dialog:open-lyrics',
  openProject: 'dialog:open-project',
  openProjectPath: 'dialog:open-project-path',
  saveProject: 'dialog:save-project',
  saveProjectAs: 'dialog:save-project-as',
  saveExport: 'dialog:save-export',
  autosaveWrite: 'autosave:write',
  autosaveRead: 'autosave:read',
  autosaveClear: 'autosave:clear',
  recentList: 'recent:list',
  recentAdd: 'recent:add',
  recentRemove: 'recent:remove',
  recentClear: 'recent:clear',
  demoCreate: 'demo:create',
  appRequestClose: 'app:request-close',
  appConfirmClose: 'app:confirm-close',
  appCloseAck: 'app:close-ack',
  appQuit: 'app:quit',
  appOpenFile: 'app:open-file',
  appRendererReady: 'app:renderer-ready',
  presenterOpen: 'presenter:open',
  presenterClose: 'presenter:close',
  presenterPush: 'presenter:push',
  presenterTheme: 'presenter:theme',
  presenterFrame: 'presenter:frame',
  presenterClosed: 'presenter:closed',
  presenterToggleFullscreen: 'presenter:toggle-fullscreen',
  appInfo: 'app:info',
  appToggleDevTools: 'app:toggle-devtools',
  appSetTitle: 'app:set-title'
} as const

export interface LyricsFileResult {
  path: string
  name: string
  content: string
}
