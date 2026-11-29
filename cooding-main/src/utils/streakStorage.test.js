import test from 'node:test'
import assert from 'node:assert/strict'

const memory = new Map()
globalThis.localStorage = {
  getItem: (key) => (memory.has(key) ? memory.get(key) : null),
  setItem: (key, value) => memory.set(key, String(value)),
  removeItem: (key) => memory.delete(key),
}

const { readStoredStreak, streakStorageKey, writeStoredStreak } = await import('../data/learningContent.js')

test('streak storage is scoped per user and survives a fresh read', () => {
  assert.equal(streakStorageKey('user-1'), 'loopwise-streak-v1:user-1')
  assert.equal(readStoredStreak('user-1'), null)
  writeStoredStreak('user-1', { count: 2, day: '2026-11-29' })
  assert.deepEqual(readStoredStreak('user-1'), { count: 2, day: '2026-11-29' })
  assert.equal(readStoredStreak('user-2'), null)
})

test('guest streaks are not persisted and bad data is ignored', () => {
  writeStoredStreak(null, { count: 3, day: '2026-11-29' })
  assert.equal(memory.has('loopwise-streak-v1:guest'), false)
  memory.set('loopwise-streak-v1:user-3', '{not json')
  assert.equal(readStoredStreak('user-3'), null)
})