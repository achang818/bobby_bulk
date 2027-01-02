import { describe, expect, it, vi } from 'vitest'
import { action } from '../domain/cloud-sync'

vi.mock('@supabase/supabase-js', () => ({ createClient: () => ({}) }))

describe('sync checkpoint', () => {
  const base = { user: 'one', revision: 3, digest: 'saved' }
  it('requires an explicit first copy and a new choice on account changes', () => {
    expect(action(null, 'one', 'saved', 0)).toBe('choose')
    expect(action(null, 'one', 'saved', 3)).toBe('choose')
    expect(action(base, 'two', 'changed', 3)).toBe('choose')
  })
  it('sends changes only against the known version', () => {
    expect(action(base, 'one', 'changed', 3)).toBe('upload')
    expect(action(base, 'one', 'saved', 3)).toBe('current')
  })
  it('pulls a newer version only when local history has not changed', () => {
    expect(action(base, 'one', 'saved', 4)).toBe('download')
    expect(action(base, 'one', 'changed', 4)).toBe('choose')
  })
  it('pauses if the cloud version was reset or removed', () => {
    expect(action(base, 'one', 'saved', 0)).toBe('choose')
    expect(action(base, 'one', 'saved', 2)).toBe('choose')
  })
})
