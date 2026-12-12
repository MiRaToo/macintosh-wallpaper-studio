import { readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { build } from 'esbuild'

// The page argument must be the trusted output of our local studio build.
// Files selected by the end user go through MCSWallArtwork.importPage only.
const [player, resources] = process.argv.slice(2)
const page = await readFile(player, 'utf8')
if (!page.includes('<script id="art" type="application/json">') || !page.includes('<head>') || !page.includes('<body')) {
  throw new Error('Expected a bundled Macintosh Studio player')
}
const policy = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'"
const embedded = page.replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${policy}"><style>#controls{display:none!important}</style>`)
  .replace('<body', '<body data-screensaver')
await writeFile(join(resources, 'Player.html'), embedded, 'utf8')
await build({
  entryPoints: ['mac/validate.ts'], bundle: true, platform:'neutral', target:'safari16',
  format:'iife', globalName:'MCSValidator', minify:true, outfile:join(resources,'Validate.js'),
})
