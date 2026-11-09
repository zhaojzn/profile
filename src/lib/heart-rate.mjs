const COLORS = ['#e8a2a2', '#d77979', '#d75050', '#cc352c', '#ab2c27']
const NAMES = ['Recovery', 'Endurance', 'Tempo', 'Threshold', 'Anaerobic']

// Whole-number percentages apportioned to 100, rather than separately rounded
// values which can add up to 102%. Uses Strava's exact zone seconds/boundaries.
export function zonePercentages(seconds) {
  const total = seconds.reduce((sum, value) => sum + value, 0)
  if (!(total > 0)) return seconds.map(() => 0)
  const shares = seconds.map((value) => (value / total) * 100)
  const values = shares.map(Math.floor)
  const order = shares
    .map((share, index) => ({ index, remainder: share - values[index] }))
    .sort((a, b) => b.remainder - a.remainder)
  const remaining = 100 - values.reduce((sum, value) => sum + value, 0)
  for (let i = 0; i < remaining; i++) values[order[i].index]++
  return values
}

export function stravaHeartRate(data) {
  if (data?.source !== 'strava') return null
  const buckets = (Array.isArray(data.zones) ? data.zones : []).filter(
    (zone) =>
      Number.isFinite(zone.min) &&
      (zone.max === null || Number.isFinite(zone.max)) &&
      Number.isFinite(zone.seconds) &&
      zone.seconds >= 0
  )
  const percentages = zonePercentages(buckets.map((zone) => zone.seconds))
  return {
    avgHr:
      Number.isFinite(data.averageBpm) && data.averageBpm > 0
        ? Math.round(data.averageBpm)
        : null,
    maxHr: Number.isFinite(data.maxBpm) && data.maxBpm > 0 ? data.maxBpm : null,
    totalSec: buckets.reduce((sum, zone) => sum + zone.seconds, 0),
    zones: buckets.map((zone, index) => ({
      ...zone,
      sec: zone.seconds,
      tag: `Z${index + 1}`,
      name: NAMES[index] || '',
      color: COLORS[index] || COLORS.at(-1),
      percent: percentages[index],
      range: zone.max === null ? `${zone.min}+` : `${zone.min}–${zone.max}`,
    })),
  }
}
