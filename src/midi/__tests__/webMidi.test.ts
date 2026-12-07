import { describe, expect, it, vi } from 'vitest'
import { MidiConnector } from '../webMidi'
import type { MidiAccessLike, MidiInputLike } from '../webMidi'
import type { MidiNoteEvent } from '../midiMessage'

class FakeInput implements MidiInputLike {
  id: string
  name: string | null
  state = 'connected'
  onmidimessage: ((event: { data: ArrayLike<number> | null }) => void) | null = null

  constructor(id: string, name: string | null) {
    this.id = id
    this.name = name
  }

  send(data: number[]): void {
    this.onmidimessage?.({ data })
  }
}

function fakeAccess(inputs: FakeInput[] = []) {
  const map = new Map<string, MidiInputLike>()
  for (const input of inputs) map.set(input.id, input)
  const access: MidiAccessLike = { inputs: map, onstatechange: null }
  const add = (input: FakeInput) => {
    map.set(input.id, input)
    access.onstatechange?.({})
  }
  const remove = (input: FakeInput) => {
    map.delete(input.id)
    access.onstatechange?.({})
  }
  return { access, add, remove }
}

describe('web midi connector', () => {
  it('reports support from the browser, which Node does not have', () => {
    expect(MidiConnector.isSupported()).toBe(false)
  })

  it('connects, lists devices and forwards note events', async () => {
    const { access } = fakeAccess([new FakeInput('a', 'K2500'), new FakeInput('b', '  ')])
    const notes: MidiNoteEvent[] = []
    const devices: string[][] = []
    const connector = new MidiConnector({
      onNote: (note) => notes.push(note),
      onDevices: (names) => devices.push(names),
      requestAccess: () => Promise.resolve(access),
    })

    await expect(connector.connect()).resolves.toBe(true)
    expect(connector.connected).toBe(true)
    expect(devices.at(-1)).toEqual(['K2500', 'b'])

    const input = access.inputs.get('a') as FakeInput
    input.send([0x90, 60, 100])
    input.send([0xb0, 1, 64]) // CC: ignored
    input.send([0x80, 60, 0])
    expect(notes).toEqual([
      { type: 'noteOn', note: 60, velocity: 100 / 127 },
      { type: 'noteOff', note: 60, velocity: 0 },
    ])
  })

  it('picks up a device that arrives later', async () => {
    const { access, add, remove } = fakeAccess()
    const devices: string[][] = []
    const notes: MidiNoteEvent[] = []
    const connector = new MidiConnector({
      onNote: (note) => notes.push(note),
      onDevices: (names) => devices.push(names),
      requestAccess: () => Promise.resolve(access),
    })
    await connector.connect()
    expect(devices.at(-1)).toEqual([])

    const late = new FakeInput('late', 'KeyStep')
    add(late)
    expect(devices.at(-1)).toEqual(['KeyStep'])
    late.send([0x90, 72, 64])
    expect(notes).toHaveLength(1)

    remove(late)
    expect(devices.at(-1)).toEqual([])
    late.send([0x90, 72, 64])
    expect(notes).toHaveLength(1)
  })

  it('stops listening on disconnect', async () => {
    const input = new FakeInput('a', 'K2500')
    const { access } = fakeAccess([input])
    const onNote = vi.fn()
    const devices: string[][] = []
    const connector = new MidiConnector({
      onNote,
      onDevices: (names) => devices.push(names),
      requestAccess: () => Promise.resolve(access),
    })
    await connector.connect()
    connector.disconnect()

    expect(connector.connected).toBe(false)
    expect(input.onmidimessage).toBeNull()
    expect(access.onstatechange).toBeNull()
    expect(devices.at(-1)).toEqual([])
    input.onmidimessage?.({ data: [0x90, 60, 100] })
    expect(onNote).not.toHaveBeenCalled()
  })

  it('reports a refused or failed request instead of throwing', async () => {
    const connector = new MidiConnector({
      onNote: () => {},
      requestAccess: () => Promise.reject(new Error('denied')),
    })
    await expect(connector.connect()).resolves.toBe(false)
    expect(connector.connected).toBe(false)
  })

  it('is idempotent', async () => {
    const requestAccess = vi.fn(() => Promise.resolve(fakeAccess().access))
    const connector = new MidiConnector({ onNote: () => {}, requestAccess })
    await connector.connect()
    await connector.connect()
    expect(requestAccess).toHaveBeenCalledTimes(1)
  })
})
