export const RECORD_DISTANCES = [
  { label: '5K', meters: 5000 },
  { label: '10K', meters: 10000 },
  { label: 'Half marathon', meters: 21097.5 },
  { label: 'Marathon', meters: 42195 },
]

// Only recorded Strava best efforts count. Never extrapolate a PB from a
// whole run's distance/pace, or mistake moving time for elapsed effort time.
export function distanceRecords(runs) {
  return RECORD_DISTANCES.map((distance) => {
    const efforts = runs.flatMap((run) =>
      (Array.isArray(run.bestEfforts) ? run.bestEfforts : [])
        .filter(
          (effort) =>
            Math.abs(Number(effort.distanceMeters) - distance.meters) < 1 &&
            Number.isFinite(effort.elapsedSeconds) &&
            effort.elapsedSeconds > 0
        )
        .map((effort) => ({
          ...effort,
          activityId: effort.activityId || run.activityId,
          startTime: effort.startTime || run.startTime,
        }))
    )
    efforts.sort((a, b) => a.elapsedSeconds - b.elapsedSeconds)
    return { ...distance, best: efforts[0] || null }
  })
}

export function fmtRecordTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '—'
  const total = Math.round(seconds)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const remainder = String(total % 60).padStart(2, '0')
  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${remainder}`
    : `${minutes}:${remainder}`
}
