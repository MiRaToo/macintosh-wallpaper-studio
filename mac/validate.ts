import { upgrade } from '../src/art/playlist'
// Bundled locally with the saver. JavaScriptCore receives JSON as a function
// argument, never as source code. Keep the editor's validation rules in sync.
import { usedDesign, validDesign } from '../src/art/design'

export function normalize(json: string): string | null {
  try {
    const {design:stored, elapsed} = JSON.parse(json)
    const design=upgrade(stored)
    if (!validDesign(design) || !Number.isFinite(elapsed) || elapsed < 0 || elapsed > 1e9) return null
    return JSON.stringify({design: usedDesign(design), elapsed})
  } catch { return null }
}
