const WARMUP_MS = 3000
const SAMPLE_MS = 10000

export const createFrameSample = (started: number) => {
  const intervals: number[] = []
  let first = 0
  let previous = 0
  let totalCalls = 0
  let totalTriangles = 0
  let peakCalls = 0
  let peakTriangles = 0
  let finished = false

  return (time: number, calls: number, triangles: number) => {
    if (finished === false && time >= started + WARMUP_MS) {
      if (previous > 0) {
        intervals.push(time - previous)
        totalCalls += calls
        totalTriangles += triangles
        peakCalls = Math.max(peakCalls, calls)
        peakTriangles = Math.max(peakTriangles, triangles)
      } else {
        first = time
      }
      previous = time
      if (time - first >= SAMPLE_MS) {
        const frames = intervals.length
        const duration = time - first
        const p95 = intervals.sort((a, b) => a - b)[Math.ceil(frames * .95) - 1] ?? 0

        finished = true
        return {
          frames, fps: frames * 1000 / duration, mean: duration / frames, p95,
          calls: Math.round(totalCalls / frames), triangles: Math.round(totalTriangles / frames),
          peakCalls, peakTriangles
        }
      }
    }
  }
}
