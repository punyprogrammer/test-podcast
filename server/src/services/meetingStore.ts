/**
 * In-memory meeting registry. Maps a human meeting code → room metadata.
 * Swap for a DB later (Phase 3) behind this same interface.
 */
export interface Meeting {
  code: string
  roomName: string
  hostName: string
  createdAt: number
}

const meetings = new Map<string, Meeting>()

export const meetingStore = {
  create(meeting: Meeting): Meeting {
    meetings.set(meeting.code, meeting)
    return meeting
  },
  get(code: string): Meeting | undefined {
    return meetings.get(code)
  },
  has(code: string): boolean {
    return meetings.has(code)
  },
}
