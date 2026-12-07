import { describe, expect, it } from 'vitest'
import { isTextEntryTarget } from '../focus'

describe('keystroke ownership', () => {
  it('lets text-entry fields keep their keys', () => {
    expect(isTextEntryTarget({ tagName: 'INPUT', type: 'text' })).toBe(true)
    // No type means "text", as the browser assumes.
    expect(isTextEntryTarget({ tagName: 'INPUT' })).toBe(true)
    expect(isTextEntryTarget({ tagName: 'input', type: 'NUMBER' })).toBe(true)
    expect(isTextEntryTarget({ tagName: 'INPUT', type: 'search' })).toBe(true)
    expect(isTextEntryTarget({ tagName: 'INPUT', type: 'email' })).toBe(true)
    expect(isTextEntryTarget({ tagName: 'TEXTAREA' })).toBe(true)
    expect(isTextEntryTarget({ tagName: 'SELECT' })).toBe(true)
    expect(isTextEntryTarget({ tagName: 'DIV', isContentEditable: true })).toBe(true)
  })

  it('lets notes play while a button-like control has focus', () => {
    // The original bug: clicking the "Computer keys" checkbox killed the keyboard.
    expect(isTextEntryTarget({ tagName: 'INPUT', type: 'checkbox' })).toBe(false)
    expect(isTextEntryTarget({ tagName: 'INPUT', type: 'radio' })).toBe(false)
    expect(isTextEntryTarget({ tagName: 'INPUT', type: 'range' })).toBe(false)
    expect(isTextEntryTarget({ tagName: 'INPUT', type: 'color' })).toBe(false)
    expect(isTextEntryTarget({ tagName: 'INPUT', type: 'file' })).toBe(false)
    expect(isTextEntryTarget({ tagName: 'BUTTON' })).toBe(false)
    expect(isTextEntryTarget({ tagName: 'DIV' })).toBe(false)
    expect(isTextEntryTarget({ tagName: 'CANVAS' })).toBe(false)
  })

  it('survives a missing target', () => {
    expect(isTextEntryTarget(null)).toBe(false)
    expect(isTextEntryTarget(undefined)).toBe(false)
    expect(isTextEntryTarget({})).toBe(false)
  })
})
