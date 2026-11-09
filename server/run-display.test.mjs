import test from 'node:test'
import assert from 'node:assert/strict'
import { distanceRecords, fmtRecordTime } from '../src/lib/run-records.mjs'
import { stravaHeartRate, zonePercentages } from '../src/lib/heart-rate.mjs'

test('distance records use the fastest recorded effort, not whole-run pace or moving time', () => {
  const records = distanceRecords([
    {
      activityId: 'longer',
      startTime: '2026-10-24',
      distanceMeters: 21436,
      elapsedSeconds: 7519,
      bestEfforts: [
        { distanceMeters: 5000, elapsedSeconds: 1800 },
        { distanceMeters: 10000, elapsedSeconds: 3371 },
        { distanceMeters: 21097.5, elapsedSeconds: 7392 },
      ],
    },
    {
      activityId: 'best5k',
      startTime: '2026-08-19',
      bestEfforts: [{ distanceMeters: 5000, elapsedSeconds: 1638 }],
    },
    { activityId: 'not-a-pb', distanceMeters: 5000, elapsedSeconds: 900 },
  ])
  assert.equal(records[0].best.activityId, 'best5k')
  assert.equal(records[0].best.elapsedSeconds, 1638)
  assert.equal(records[1].best.elapsedSeconds, 3371)
  assert.equal(records[2].best.elapsedSeconds, 7392)
  assert.equal(records[3].best, null)
})

test('missing and invalid efforts never create a made-up PB', () => {
  const records = distanceRecords([
    {
      bestEfforts: [
        { distanceMeters: 5000, elapsedSeconds: 0 },
        { distanceMeters: 10000, elapsedSeconds: NaN },
        { distanceMeters: 21097.5, elapsedSeconds: -100 },
      ],
    },
  ])
  assert.ok(records.every((record) => record.best === null))
  assert.ok(distanceRecords([]).every((record) => record.best === null))
})

test('personal-best times retain seconds and carry correctly into hours', () => {
  assert.equal(fmtRecordTime(1638), '27:18')
  assert.equal(fmtRecordTime(3371), '56:11')
  assert.equal(fmtRecordTime(7392), '2:03:12')
  assert.equal(fmtRecordTime(null), '—')
  assert.equal(fmtRecordTime(-1), '—')
})

test('Strava zones reproduce the supplied screenshot and keep exact HR values', () => {
  const data = stravaHeartRate({
    source: 'strava',
    averageBpm: 162.9,
    maxBpm: 195,
    zones: [
      { min: 0, max: 129, seconds: 13 },
      { min: 130, max: 161, seconds: 721 },
      { min: 162, max: 177, seconds: 504 },
      { min: 178, max: 193, seconds: 520 },
      { min: 194, max: null, seconds: 65 },
    ],
  })
  assert.equal(data.avgHr, 163)
  assert.equal(data.maxHr, 195)
  assert.deepEqual(
    data.zones.map((z) => z.range),
    ['0–129', '130–161', '162–177', '178–193', '194+']
  )
  assert.deepEqual(
    data.zones.map((z) => z.percent),
    [1, 39, 28, 28, 4]
  )
  assert.deepEqual(
    data.zones.map((z) => z.sec),
    [13, 721, 504, 520, 65]
  )
})

test('no approximate stream-based heart rates or default max HR are substituted', () => {
  assert.equal(stravaHeartRate({ time: [0, 5], heartrate: [190, 200] }), null)
  const data = stravaHeartRate({
    source: 'strava',
    averageBpm: null,
    maxBpm: null,
    zones: [],
  })
  assert.equal(data.avgHr, null)
  assert.equal(data.maxHr, null)
  assert.equal(data.zones.length, 0)
  assert.deepEqual(zonePercentages([0, 0, 0, 0, 0]), [0, 0, 0, 0, 0])
  assert.equal(
    zonePercentages([1, 1, 1]).reduce((a, b) => a + b, 0),
    100
  )
})
