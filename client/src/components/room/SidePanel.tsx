import { Mic, MicOff, Video, VideoOff, X, Send } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useMeetingStore } from '@/store/useMeetingStore'

export interface Person {
  id: string
  name: string
  isSelf: boolean
  micOn: boolean
  cameraOn: boolean
}

// Chat is a placeholder until a later phase wires the data channel.
const MOCK_MESSAGES = [
  { id: 1, name: 'Maya Chen', text: 'Hey everyone, thanks for joining!', time: '10:01' },
  { id: 2, name: 'Daniel Ortega', text: 'Can you share the deck?', time: '10:02' },
  { id: 3, name: 'You', text: 'Sharing now 👍', time: '10:02', self: true },
]

export function SidePanel({ people }: { people: Person[] }) {
  const panel = useMeetingStore((s) => s.panel)
  const setPanel = useMeetingStore((s) => s.setPanel)

  if (panel === 'none') return null

  return (
    <aside className="flex w-full shrink-0 flex-col border-l border-gray-200 bg-white dark:border-gray-800 dark:bg-gray-900 lg:w-80">
      <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3 dark:border-gray-800">
        <h2 className="font-heading text-base font-semibold">
          {panel === 'people' ? `People (${people.length})` : 'In-call messages'}
        </h2>
        <Button variant="ghost" size="icon" onClick={() => setPanel('none')} aria-label="Close panel">
          <X />
        </Button>
      </div>

      {panel === 'people' ? (
        <div className="flex-1 space-y-1 overflow-y-auto p-2">
          {people.map((p) => (
            <div
              key={p.id}
              className="flex items-center justify-between rounded-lg px-2 py-2 hover:bg-gray-50 dark:hover:bg-gray-800"
            >
              <div className="flex items-center gap-3">
                <span className="flex size-9 items-center justify-center rounded-full bg-[#cc0000] text-sm font-semibold text-white">
                  {p.name.trim()[0]?.toUpperCase()}
                </span>
                <span className="text-sm font-medium">
                  {p.name}
                  {p.isSelf && ' (You)'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-gray-400">
                {p.micOn ? <Mic className="size-4" /> : <MicOff className="size-4 text-[#cc0000]" />}
                {p.cameraOn ? <Video className="size-4" /> : <VideoOff className="size-4" />}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {MOCK_MESSAGES.map((m) => (
              <div key={m.id} className="text-sm">
                <div className="mb-0.5 flex items-baseline gap-2">
                  <span className="font-medium">{m.self ? 'You' : m.name}</span>
                  <span className="text-xs text-gray-400">{m.time}</span>
                </div>
                <p className="text-gray-700 dark:text-gray-300">{m.text}</p>
              </div>
            ))}
          </div>
          <div className="flex items-center gap-2 border-t border-gray-200 p-3 dark:border-gray-800">
            <Input placeholder="Send a message" />
            <Button size="icon" aria-label="Send message">
              <Send />
            </Button>
          </div>
        </>
      )}
    </aside>
  )
}
