import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useMeetingStore } from '@/store/useMeetingStore'
import { Lobby } from '@/pages/Lobby'
import { MeetingRoom } from '@/pages/MeetingRoom'

export function Room() {
  const { code = '' } = useParams<{ code: string }>()
  const navigate = useNavigate()
  const setPanel = useMeetingStore((s) => s.setPanel)
  const [joined, setJoined] = useState(false)

  // The backend uses the meeting code as the LiveKit room name.
  const roomName = code

  if (!joined) {
    return <Lobby code={code} onJoin={() => setJoined(true)} />
  }

  const handleLeave = () => {
    setJoined(false)
    setPanel('none')
    navigate('/')
  }

  return <MeetingRoom code={code} roomName={roomName} onLeave={handleLeave} />
}
