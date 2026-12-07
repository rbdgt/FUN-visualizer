// src/hooks/useIsNarrow.ts
import { useEffect, useState } from 'react'

/** Tailwind's `lg` breakpoint: below it the shell stacks into one column. */
export const NARROW_QUERY = '(max-width: 1023px)'

function matches(query: string): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  return window.matchMedia(query).matches
}

/**
 * True while the layout is the single-column stack.
 *
 * The panels only offer a collapse toggle here: in the wide layouts each pane has its own
 * scrollbar, so collapsing would hide controls for no benefit (and could strand them, since
 * the chevron is only rendered in this mode). Media queries are not unit tested - there is no
 * `matchMedia` in Node - so this stays a thin, obvious wrapper.
 */
export function useIsNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => matches(NARROW_QUERY))

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const query = window.matchMedia(NARROW_QUERY)
    const update = () => setNarrow(query.matches)
    update()
    query.addEventListener('change', update)
    return () => query.removeEventListener('change', update)
  }, [])

  return narrow
}
