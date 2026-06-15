const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:8787'

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })
  if (!res.ok) {
    let detail = ''
    try {
      detail = (await res.json())?.error ?? ''
    } catch {
      /* ignore */
    }
    throw new Error(detail || `Request failed (${res.status})`)
  }
  return res.json() as Promise<T>
}

export interface CreateMeetingResponse {
  code: string
  url: string
  roomName: string
  hostToken: string
}

export interface MeetingInfo {
  exists: boolean
  roomName: string
}

export interface TokenResponse {
  token: string
  url: string
}

export interface StartRecordingResponse {
  sessionId: string
}

export interface RecordingFile {
  identity: string
  url: string
}

export interface RecordingSessionView {
  sessionId: string
  status: 'recording' | 'processing' | 'done'
  startedAt: number
  files: RecordingFile[]
}

export interface RecordingsResponse {
  sessions: RecordingSessionView[]
}

export const api = {
  createMeeting: (hostName: string) =>
    request<CreateMeetingResponse>('/api/meetings', {
      method: 'POST',
      body: JSON.stringify({ hostName }),
    }),

  getMeeting: (code: string) => request<MeetingInfo>(`/api/meetings/${code}`),

  getToken: (roomName: string, identity: string, name: string) =>
    request<TokenResponse>('/api/token', {
      method: 'POST',
      body: JSON.stringify({ roomName, identity, name }),
    }),

  startRecording: (roomName: string) =>
    request<StartRecordingResponse>('/api/recordings/start', {
      method: 'POST',
      body: JSON.stringify({ roomName }),
    }),

  stopRecording: (sessionId: string) =>
    request<{ ok: boolean }>('/api/recordings/stop', {
      method: 'POST',
      body: JSON.stringify({ sessionId }),
    }),

  listRecordings: (code: string) =>
    request<RecordingsResponse>(`/api/recordings/${code}`),
}
