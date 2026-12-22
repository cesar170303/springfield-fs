import { describe, expect, it, vi } from 'vitest'
import { createBrowserVoteDraftStore } from './vote-draft-store'

const DRAFT = { userId: 'u1', matches: { 1: [{ playerId: 7, score: 7.5 }] } }

function fakeStorage() {
  const data = new Map()
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: (key) => data.delete(key),
  }
}

describe('borrador de la votación en el navegador', () => {
  it('devuelve lo que se guardó y, al borrarlo, null', () => {
    const store = createBrowserVoteDraftStore(fakeStorage())
    expect(store.load()).toBeNull()
    store.save(DRAFT)
    expect(store.load()).toEqual(DRAFT)
    store.clear()
    expect(store.load()).toBeNull()
  })

  it('un borrador ilegible es como no tener ninguno', () => {
    expect(createBrowserVoteDraftStore({ getItem: () => '{roto' }).load()).toBeNull()
  })

  it('si el navegador no deja guardar, se puede seguir votando', () => {
    const blocked = vi.fn(() => {
      throw new Error('SecurityError')
    })
    const store = createBrowserVoteDraftStore({ getItem: blocked, setItem: blocked, removeItem: blocked })
    expect(store.load()).toBeNull()
    expect(() => store.save(DRAFT)).not.toThrow()
    expect(() => store.clear()).not.toThrow()
  })
})
