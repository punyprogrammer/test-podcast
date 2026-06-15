import {
  Mic,
  MicOff,
  Video,
  VideoOff,
  MonitorUp,
  Users,
  MessageSquare,
  PhoneOff,
  Circle,
  Square,
  Loader2,
  Download,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useMeetingStore } from '@/store/useMeetingStore'

export interface ControlBarProps {
  micOn: boolean
  cameraOn: boolean
  screenSharing: boolean
  participantCount: number
  recording: boolean
  recordingBusy: boolean
  onToggleMic: () => void
  onToggleCamera: () => void
  onToggleScreenShare: () => void
  onToggleRecording: () => void
  onOpenRecordings: () => void
  onLeave: () => void
}

export function ControlBar({
  micOn,
  cameraOn,
  screenSharing,
  participantCount,
  recording,
  recordingBusy,
  onToggleMic,
  onToggleCamera,
  onToggleScreenShare,
  onToggleRecording,
  onOpenRecordings,
  onLeave,
}: ControlBarProps) {
  const panel = useMeetingStore((s) => s.panel)
  const setPanel = useMeetingStore((s) => s.setPanel)

  return (
    <div className="flex items-center justify-center gap-2 border-t border-gray-800 bg-gray-950/95 px-4 py-3 sm:gap-3">
      <ControlButton
        active={micOn}
        onClick={onToggleMic}
        label="Microphone"
        onIcon={<Mic />}
        offIcon={<MicOff />}
      />
      <ControlButton
        active={cameraOn}
        onClick={onToggleCamera}
        label="Camera"
        onIcon={<Video />}
        offIcon={<VideoOff />}
      />
      <ControlButton
        active={!screenSharing}
        onClick={onToggleScreenShare}
        label="Share screen"
        onIcon={<MonitorUp />}
        offIcon={<MonitorUp />}
        highlight={screenSharing}
      />

      <button
        onClick={onToggleRecording}
        disabled={recordingBusy}
        aria-label={recording ? 'Stop recording' : 'Start recording'}
        title={recording ? 'Stop recording' : 'Start recording'}
        className={cn(
          'flex size-11 items-center justify-center rounded-full transition-colors [&_svg]:size-5 disabled:opacity-60',
          recording
            ? 'bg-[#cc0000] text-white hover:bg-[#aa0000]'
            : 'bg-gray-700 text-white hover:bg-gray-600',
        )}
      >
        {recordingBusy ? (
          <Loader2 className="animate-spin" />
        ) : recording ? (
          <Square className="fill-current" />
        ) : (
          <Circle className="fill-current text-[#cc0000]" />
        )}
      </button>

      <div className="mx-1 h-8 w-px bg-gray-700" />

      <PanelButton
        active={panel === 'people'}
        onClick={() => setPanel('people')}
        label="People"
        icon={<Users />}
        badge={participantCount}
      />
      <PanelButton
        active={panel === 'chat'}
        onClick={() => setPanel('chat')}
        label="Chat"
        icon={<MessageSquare />}
      />
      <PanelButton
        active={false}
        onClick={onOpenRecordings}
        label="Recordings"
        icon={<Download />}
      />

      <Button variant="destructive" className="ml-1 rounded-full px-5" onClick={onLeave}>
        <PhoneOff />
        <span className="hidden sm:inline">Leave</span>
      </Button>
    </div>
  )
}

function ControlButton({
  active,
  onClick,
  label,
  onIcon,
  offIcon,
  highlight,
}: {
  active: boolean
  onClick: () => void
  label: string
  onIcon: React.ReactNode
  offIcon: React.ReactNode
  highlight?: boolean
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        'flex size-11 items-center justify-center rounded-full transition-colors [&_svg]:size-5',
        highlight
          ? 'bg-[#cc0000] text-white hover:bg-[#aa0000]'
          : active
            ? 'bg-gray-700 text-white hover:bg-gray-600'
            : 'bg-[#cc0000] text-white hover:bg-[#aa0000]',
      )}
    >
      {active ? onIcon : offIcon}
    </button>
  )
}

function PanelButton({
  active,
  onClick,
  label,
  icon,
  badge,
}: {
  active: boolean
  onClick: () => void
  label: string
  icon: React.ReactNode
  badge?: number
}) {
  return (
    <button
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        'relative flex size-11 items-center justify-center rounded-full transition-colors [&_svg]:size-5',
        active ? 'bg-white text-gray-900' : 'bg-gray-700 text-white hover:bg-gray-600',
      )}
    >
      {icon}
      {badge !== undefined && (
        <span className="absolute -right-0.5 -top-0.5 flex min-w-5 items-center justify-center rounded-full bg-[#cc0000] px-1 text-xs font-medium text-white">
          {badge}
        </span>
      )}
    </button>
  )
}
