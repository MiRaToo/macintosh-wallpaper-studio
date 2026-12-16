import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compose } from '../src/art/compose'
import { actors, preset, validDesign, period, progressAt, type Design } from '../src/art/design'
import { standaloneDocument,readArtwork } from '../src/art/document'
import { normalize } from '../mac/validate'
import { pose } from '../src/art/actors'
import { livelyPackage } from '../src/art/macPackage'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'

const now=new Date(2026,11,15,11,47,19)
const stop=Object.fromEntries(actors.map(k=>[k,0]))
for(const id of actors)test('animated pixels and pause • '+id,()=>{
  const d:Design={...preset(id==='speaker'?6:id==='caret'?12:id==='clock'?3:0),actors:{...stop,[id]:1}}
  const at=(time:number,play:boolean)=>compose(play?d:{...d,actors:stop},new Date(+now+Math.round(time*1000)),time).map.data
  const t=id==='mac'?period(d)/12:id==='dog'?.3:1.7
  assert.notDeepEqual(at(0,true),at(t,true))
  assert.deepEqual(at(0,false),at(t,false))
  assert.deepEqual(pose(d,now,0),pose(d,now,period(d)))
})
test('bounded easing, scene duration, old drafts and trusted Mac importer',()=>{
  const d:Design={...preset(0),actors:{dog:2,watch:0},move:'tour',shot:27,ease:72,speed:1.5}
  assert.equal(period(d),108)
  for(const ease of [0,70,100])for(let i=1;i<=100;i++)assert.ok(progressAt(i/100,ease)>=progressAt((i-1)/100,ease))
  for(const patch of [{ease:-1},{shot:0},{actors:{dog:5}},{actors:{clock:.5}},{actors:{other:1}},{actors:null}])assert.equal(validDesign({...d,...patch}),false)
  assert.ok(validDesign(preset(0)))
  const art=readArtwork(standaloneDocument(d,1,'','我的屏保'))!
  assert.deepEqual(JSON.parse(normalize(JSON.stringify(art))!).design,d)
})
test('Windows archive has a relative Web entry and retains artwork settings',t=>{
  const d={...preset(0),actors:{dog:2},ease:30}
  const html=standaloneDocument(d,1,'','我的屏保')
  const archive=livelyPackage(html,'我的屏保',new Uint8Array([255,216,255,217]))
  const dir=mkdtempSync(tmpdir()+'/studio-test-')
  const file=dir+'/win-test.zip'
  t.after(()=>{unlinkSync(file);rmdirSync(dir)})
  writeFileSync(file,archive)
  execFileSync('unzip',['-tq',file])
  const read=(name:string)=>execFileSync('unzip',['-p',file,name],{encoding:'utf8'})
  const info=JSON.parse(read('LivelyInfo.json'))
  assert.equal(info.Type,1)
  assert.equal(info.Title,'我的屏保')
  assert.equal(info.FileName,'index.html')
  const page=read(info.FileName)
  assert.ok(page.includes('<body data-screensaver>'))
  assert.deepEqual(readArtwork(page),readArtwork(html))
})
