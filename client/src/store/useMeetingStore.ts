import { create } from 'zustand'

interface MeetingState {
  /** Display name the user entered. */
  displayName: string
  /** Meeting code, e.g. "abc-defg-hij" (issued by the backend). */
  meetingCode: string | null

  /** Desired initial device state, chosen in the lobby. */
  micOn: boolean
  cameraOn: boolean
  /** Selected device ids (from the lobby pickers); null = system default. */
  videoDeviceId: string | null
  audioDeviceId: string | null

  /** Side panel shown in the meeting room. */
  panel: 'none' | 'people' | 'chat'

  setDisplayName: (name: string) => void
  setMeetingCode: (code: string | null) => void
  toggleMic: () => void
  toggleCamera: () => void
  setMicOn: (on: boolean) => void
  setCameraOn: (on: boolean) => void
  setVideoDeviceId: (id: string | null) => void
  setAudioDeviceId: (id: string | null) => void
  setPanel: (panel: MeetingState['panel']) => void
  reset: () => void
}

export const useMeetingStore = create<MeetingState>((set) => ({
  displayName: '',
  meetingCode: null,
  micOn: true,
  cameraOn: true,
  videoDeviceId: null,
  audioDeviceId: null,
  panel: 'none',

  setDisplayName: (displayName) => set({ displayName }),
  setMeetingCode: (meetingCode) => set({ meetingCode }),
  toggleMic: () => set((s) => ({ micOn: !s.micOn })),
  toggleCamera: () => set((s) => ({ cameraOn: !s.cameraOn })),
  setMicOn: (micOn) => set({ micOn }),
  setCameraOn: (cameraOn) => set({ cameraOn }),
  setVideoDeviceId: (videoDeviceId) => set({ videoDeviceId }),
  setAudioDeviceId: (audioDeviceId) => set({ audioDeviceId }),
  setPanel: (panel) => set((s) => ({ panel: s.panel === panel ? 'none' : panel })),
  reset: () =>
    set({
      micOn: true,
      cameraOn: true,
      panel: 'none',
    }),
}))
