import { readFile, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { macPackage } from '../src/art/macPackage'
import assert from 'node:assert/strict'
import { readArtworkFile } from '../src/art/document'
import { compose } from '../src/art/compose'
import { mouseExample } from '../src/art/example'
import { TRIPLE, period } from '../src/art/design'
import { demoDesign, scenePreset, seekScene } from '../src/art/playlist'

const app=await readFile('dist/index.html','utf8')
const player=await readFile('dist/Macintosh-Live.html','utf8')
const triple=await readFile('dist/Macintosh-Triple.html','utf8')
const mouse=await readFile('dist/Macintosh-Mouse.html','utf8')
const specimens=await readFile('dist/Macintosh-Type.html','utf8')
assert.ok(specimens.includes('href="./index.html"') && specimens.includes('原版转换'))
for (const page of [app,player,mouse,triple,specimens]) {
  assert.ok(page.includes('<!doctype html>'))
  assert.doesNotMatch(page,/<script\b[^>]*\bsrc\s*=/i)
  assert.doesNotMatch(page,/<link\b[^>]+href=["'](?!data:)/i)
  assert.doesNotMatch(page,/<(img|iframe|audio|video)\s+src=["'](?!data:|blob:)/i)
  assert.doesNotMatch(page,/@vite\/client|\/src\/main\.tsx|virtual:player/)
}
assert.ok(app.includes('third-party-notices'))
const exampleTriple=scenePreset(TRIPLE)
assert.deepEqual(await readArtworkFile(new File([triple],'Macintosh-Triple.html',{type:'text/html'})),
  {name:'一键三连',design:exampleTriple,elapsed:period(exampleTriple)*.88})
const actions=await readArtworkFile(new File([mouse],'Macintosh-Mouse.html',{type:'text/html'}))
const example=mouseExample()
assert.deepEqual(actions.design,example)
assert.equal(actions.elapsed,seekScene(example,0,0))
const file=new File([player],'Macintosh-Live.html',{type:'text/html'})
const parsed=await readArtworkFile(file)
const expected=demoDesign()
assert.deepEqual(parsed.design,expected)
assert.equal(parsed.elapsed,0)
const fixed=new Date('2026-01-02T09:41Z')
for(const [i,scene] of expected.sequence!.entries())assert.deepEqual(compose(parsed.design.sequence![i],fixed).map.data,compose(scene,fixed).map.data)
await assert.rejects(readArtworkFile(new File([app],'index.html')),/工坊导出/)
await assert.rejects(readArtworkFile(new File([''],'blank.html')),/工坊导出/)
console.log('All five HTML files are self-contained. The released player imports with identical settings and pixels.')

const saverPath='mac/build/Macintosh-Studio.saver.zip'
if(existsSync(saverPath)){
  const base=await readFile(saverPath)
  assert.ok(app.includes(base.toString('base64')),'Missing built-in Mac module')
  const path='dist/Macintosh-ScreenSaver.zip'
  await writeFile(path,macPackage(base,player))
  if(process.platform==='darwin'){
    execFileSync('/usr/bin/unzip',['-tq',path],{stdio:'inherit'})
    assert.equal(execFileSync('/usr/bin/unzip',['-p',path,'Macintosh-Live.html'],{encoding:'utf8'}),player)
  }
}
