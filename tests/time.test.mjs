import assert from 'node:assert/strict'
import test from 'node:test'
import dayjs from 'dayjs'
import { formatDateTime, formatDate, formatTime, parseDateTime } from '../src/utils/time.ts'

const timestamp = Date.parse('2026-01-01T00:30:00Z')

test('preserves browser rendering and treats integer strings as milliseconds', () => {
  for (const millis of [timestamp, 0, -1]) {
    const expected = dayjs(millis).format('YYYY-MM-DD HH:mm:ss')
    for (const value of [millis, String(millis), new Date(millis)]) {
      assert.equal(formatDateTime(value), expected)
      assert.equal(formatDate(value), expected.slice(0, 10))
      assert.equal(formatTime(value), expected.slice(11))
    }
  }
})

test('explicit zones are scoped to one call, including midnight and DST transitions', () => {
  assert.equal(formatDateTime(timestamp, 'Asia/Shanghai'), '2026-01-01 08:30:00')
  assert.equal(formatDate(timestamp, 'America/New_York'), '2025-12-31')
  assert.equal(formatTime(timestamp, 'America/New_York'), '19:30:00')
  assert.equal(formatTime(0, 'UTC'), '00:00:00')
  assert.equal(formatTime(Date.parse('2026-03-08T06:59:59Z'), 'America/New_York'), '01:59:59')
  assert.equal(formatTime(Date.parse('2026-03-08T07:00:00Z'), 'America/New_York'), '03:00:00')
  assert.equal(formatTime(timestamp, 'Asia/Kathmandu'), '06:15:00')
  assert.equal(formatDateTime(timestamp, 'Unknown/Zone'), dayjs(timestamp).format('YYYY-MM-DD HH:mm:ss'))
  assert.equal(formatTime(timestamp, 'Asia/Kathmandu'), '06:15:00')
  assert.equal(formatDateTime(timestamp), dayjs(timestamp).format('YYYY-MM-DD HH:mm:ss'))
})

test('does not invent an instant for empty, invalid or legacy local text', () => {
  for (const value of [null, undefined, false, [], '', ' ', '2026-01-01', '2026-01-01 00:30:00',
    '1e3', '1.2', NaN, Infinity, 8640000000000001, new Date(NaN)]) {
    for (const format of [formatDateTime, formatDate, formatTime]) {
      assert.equal(format(value, 'UTC'), '')
    }
  }
})

test('parses instants once and resolves local inputs in their source zone', () => {
  for (const value of [timestamp, String(timestamp), new Date(timestamp),
    '2026-01-01T00:30:00Z', '2025-12-31T19:30:00-05:00']) {
    assert.equal(parseDateTime(value, 'Asia/Shanghai'), timestamp)
  }
  assert.equal(parseDateTime('2025-12-31 19:30:00', 'America/New_York'), timestamp)
  assert.equal(parseDateTime('2026-01-01T06:15:00.123', 'Asia/Kathmandu'), timestamp + 123)
  assert.equal(parseDateTime('1969-12-31T23:59:59.999', 'UTC'), -1)
  assert.equal(parseDateTime('1970-01-01T00:00', 'UTC'), 0)
  assert.equal(parseDateTime(formatDateTime(timestamp)), timestamp)
  assert.equal(parseDateTime('2026-11-01T01:30:00-05:00') - parseDateTime('2026-11-01T01:30:00-04:00'), 3600000)
})

test('strict local parsing rejects ambiguous, missing and invalid times', () => {
  for (const value of ['2026-03-08T02:30', '2026-11-01 01:30:00', '2026-02-29 00:00:00',
    '2026-02-30T12:30:00Z', '2026-01-01T24:00', '2026-01-01', '', '1e3', null, undefined, Infinity]) {
    assert.throws(() => parseDateTime(value, 'America/New_York'), RangeError)
  }
  assert.throws(() => parseDateTime('2026-04-05T01:45', 'Australia/Lord_Howe'), RangeError)
  assert.throws(() => parseDateTime('2026-01-01T00:30', 'Unknown/Zone'), RangeError)
})
