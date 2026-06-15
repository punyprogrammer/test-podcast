import { spawn } from 'node:child_process'
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ffmpegPath from 'ffmpeg-static'
import { getObjectBuffer, putObject } from './s3'

/**
 * Mux the shared mixed audio into one participant video and write the result
 * back to S3. Reads raw from S3 → temp → ffmpeg → temp → S3. The output key
 * (`<meeting_id>/<session>/<identity>.mp4`) mirrors the `raw/...` input minus
 * its `raw/` prefix, so each meeting gets a top-level folder in the bucket.
 *
 * Every final clip is placed on the *same* timeline — that of the mixed audio
 * (`mix.ogg`), which spans the whole session — so all participants' finals come
 * out the **same length** and carry the **same (full, untouched) mix**:
 *
 *   - The mix is used as-is (no seek). It is identical for everyone.
 *   - The participant video is delayed by `videoDelaySec` (= how much later its
 *     egress started than the mix), padding the front with black so the footage
 *     lands at the right spot on the shared timeline. A late joiner therefore
 *     gets black where they weren't yet on camera, not a trimmed clip.
 *   - The tail is padded with black so the video stream reaches the full session
 *     length too (covers anyone who left / turned the camera off early).
 *   - Output is pinned to the mix duration with `-t`, so all clips match.
 *
 * Padding the timeline means inserting frames, so the video is re-encoded
 * (`-c:v copy` can't add black frames; it was also unreliable for trimming).
 *
 *   ffmpeg -i video.mp4 -i mix.ogg \
 *     -filter_complex "[0:v]tpad=start_duration=<delay>:stop_duration=<tail>:color=black,setpts=PTS-STARTPTS[v]" \
 *     -map "[v]" -map 1:a -c:v libx264 -c:a aac -t <mixDur> out.mp4
 */
export async function finalize(opts: {
  videoKey: string
  audioKey: string
  outKey: string
  videoDelaySec?: number
}): Promise<number> {
  if (!ffmpegPath) throw new Error('ffmpeg binary not found (ffmpeg-static)')

  const dir = await mkdtemp(join(tmpdir(), 'eagle-mux-'))
  const videoPath = join(dir, 'video.mp4')
  const audioPath = join(dir, 'audio.ogg')
  const outPath = join(dir, 'out.mp4')
  const delay = Math.max(0, opts.videoDelaySec ?? 0)

  try {
    const [video, audio] = await Promise.all([
      getObjectBuffer(opts.videoKey),
      getObjectBuffer(opts.audioKey),
    ])
    await Promise.all([writeFile(videoPath, video), writeFile(audioPath, audio)])

    const [videoDur, audioDur] = await Promise.all([
      probeDurationSec(ffmpegPath, videoPath),
      probeDurationSec(ffmpegPath, audioPath),
    ])
    // The mix spans the whole session → it is the canonical length for all
    // participants. Black-pad the video to fill [0, audioDur] on that timeline.
    const tailPad = Math.max(0, audioDur - (delay + videoDur))
    const pad = `tpad=start_duration=${delay.toFixed(3)}:stop_duration=${tailPad.toFixed(3)}:color=black`

    await runFfmpeg(ffmpegPath, [
      '-y',
      '-i', videoPath,
      '-i', audioPath,
      '-filter_complex', `[0:v]${pad},setpts=PTS-STARTPTS[v]`,
      '-map', '[v]',
      '-map', '1:a',
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      // Pin every clip to the mix length so they all come out identical.
      ...(audioDur > 0 ? ['-t', audioDur.toFixed(3)] : ['-shortest']),
      '-movflags', '+faststart',
      outPath,
    ])

    const result = await readFile(outPath)
    await putObject(opts.outKey, result, 'video/mp4')
    // Probe the actual output so callers can assert all clips match in length.
    const outDur = await probeDurationSec(ffmpegPath, outPath)
    console.log(
      `[eagle-meet] muxed ${opts.videoKey} -> ${opts.outKey} (delay ${delay.toFixed(2)}s, out ${outDur.toFixed(2)}s)`,
    )
    return outDur
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

function runFfmpeg(bin: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(bin, args)
    let stderr = ''
    proc.stderr.on('data', (d) => {
      stderr += d.toString()
    })
    proc.on('error', reject)
    proc.on('close', (code) => {
      if (code === 0) resolve()
      else reject(new Error(`ffmpeg exited ${code}: ${stderr.slice(-500)}`))
    })
  })
}

/** Parse a media file's duration (seconds) from ffmpeg's stderr banner. */
function probeDurationSec(bin: string, path: string): Promise<number> {
  return new Promise((resolve) => {
    const proc = spawn(bin, ['-i', path]) // no output → exits non-zero, prints banner
    let stderr = ''
    proc.stderr.on('data', (d) => {
      stderr += d.toString()
    })
    proc.on('error', () => resolve(0))
    proc.on('close', () => {
      const m = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/)
      if (!m) return resolve(0)
      resolve(Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]))
    })
  })
}
