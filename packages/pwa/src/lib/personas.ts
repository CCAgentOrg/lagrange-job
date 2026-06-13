import type { Persona } from './types'

const BASE_URLS = [
  'https://raw.githubusercontent.com/lagrange-job/lagrange-job/main/personas',
  '/personas', // local dev
]

/** Fetch all available personas from the registry. */
export async function fetchPersonas(): Promise<Persona[]> {
  const results: Persona[] = []
  for (const base of BASE_URLS) {
    try {
      const idx = await fetch(`${base}/index.json`).then(r => r.json())
      for (const id of (idx.ids as string[]) || []) {
        try {
          const p = await fetch(`${base}/${id}.json`).then(r => r.json())
          results.push(p)
        } catch { /* skip */ }
      }
      if (results.length > 0) return results
    } catch { /* try next */ }
  }
  // Fallback: embedded minimal list
  return []
}

/** Load a single persona by ID. */
export async function fetchPersona(id: string): Promise<Persona | null> {
  for (const base of BASE_URLS) {
    try {
      return await fetch(`${base}/${id}.json`).then(r => r.json())
    } catch { /* try next */ }
  }
  return null
}
