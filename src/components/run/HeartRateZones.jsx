import { useMemo } from 'react'
import { stravaHeartRate } from '../../lib/heart-rate.mjs'

export default function HeartRateZones({ heartRate }) {
  const data = useMemo(() => stravaHeartRate(heartRate), [heartRate])
  if (!data) return null
  const { zones, totalSec, avgHr, maxHr } = data

  return (
    <div>
      <div className="run-hr-summary">
        {avgHr !== null && <HeadStat label="Avg HR" value={`${avgHr} bpm`} />}
        {maxHr !== null && <HeadStat label="Max HR" value={`${maxHr} bpm`} />}
      </div>

      {/* distribution bar */}
      <div className="run-hr-distribution mb-6 flex overflow-hidden">
        {zones.map(
          (z) =>
            z.sec > 0 && (
              <span
                key={z.tag}
                style={{
                  width: `${z.percent}%`,
                  background: z.color,
                }}
              />
            )
        )}
      </div>

      {/* per-zone rows */}
      <div className="flex flex-col gap-2.5">
        {zones
          .slice()
          .reverse()
          .map((z) => {
            const pct = z.percent
            return (
              <div key={z.tag} className="run-hr-row">
                <span
                  className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm"
                  style={{ background: z.color }}
                />
                <div className="flex items-baseline gap-1.5">
                  <span className="run-hr-tag text-sm">{z.tag}</span>
                  <span className="run-hr-name text-xs">{z.name}</span>
                </div>
                <span className="run-hr-range text-xs tabular-nums">
                  {z.range}
                </span>
                <div className="run-hr-track h-1.5 overflow-hidden">
                  <div
                    className="h-full"
                    style={{ width: `${pct}%`, background: z.color }}
                  />
                </div>
                <span className="run-hr-time text-right text-xs tabular-nums">
                  {fmtMS(z.sec)}
                </span>
                <span className="run-hr-percent text-right text-xs tabular-nums">
                  {Math.round(pct)}%
                </span>
              </div>
            )
          })}
      </div>
      {!totalSec && (
        <p className="run-chart-note">
          Strava hasn’t supplied zone durations for this run.
        </p>
      )}
    </div>
  )
}

function HeadStat({ label, value }) {
  return (
    <div>
      <div className="run-label">{label}</div>
      <div className="run-hr-value">{value}</div>
    </div>
  )
}

function fmtMS(sec) {
  const m = Math.floor(sec / 60)
  const s = Math.round(sec % 60)
  return `${m}:${String(s).padStart(2, '0')}`
}
