import test from 'node:test'
import assert from 'node:assert/strict'
import { camera } from '../src/art/camera'
import { compose, patternKey } from '../src/art/compose'
import { period, preset, usedDesign, validDesign } from '../src/art/design'
import { dragGesture, gesture, actionTime, curtain } from '../src/art/story'
import { catalog, classic, scenePreset, demoDesign, locate, seekScene, upgrade } from '../src/art/playlist'
import { readArtwork, standaloneDocument } from '../src/art/document'
import { normalize } from '../mac/validate'

const demo=demoDesign()
const art=demo.sequence![0]
const date=new Date('2026-01-02T09:41:00')
const frameAt=(t:number)=>locate(demo,t).design
const scene=(time:number)=>compose(frameAt(time),date,time)
test('six single presets can be composed, exported and imported without duplicate styles',()=>{
  assert.ok(validDesign(demo))
  assert.deepEqual(readArtwork(standaloneDocument(demo,23,'')),{design:demo,elapsed:23})
  assert.deepEqual(JSON.parse(normalize(JSON.stringify({design:demo,elapsed:23}))!).design,demo)
  assert.equal(new Set(catalog.map(i=>preset(i).layout)).size,catalog.length-1)
  const times=[0,20,40,60,80,100]
  assert.deepEqual(times.map(t=>frameAt(t).layout),['scatter','control','write','desktop','paint','time'])
  assert.equal(new Set(times.map(t=>patternKey(frameAt(t),date,t))).size,6)
  for(const [i,t] of times.entries()){
    const d=frameAt(t)
    assert.deepEqual(d,usedDesign({...scenePreset(classic[i],'16:10'),text:d.text}))
    assert.equal(seekScene(demo,i),t)
    assert.deepEqual(scene(t).map.data,scene(t+period(demo)).map.data)
    assert.equal(curtain(d,t).progress,1)
    assert.equal(curtain(d,t+10).progress,0)
    assert.equal(curtain(d,t+10.4).progress,0)
    assert.deepEqual(locate(demo,t),locate({...demo,speed:4},t/4))
  }
})
test('mixed durations, repeated scenes, individual speeds and restricted imports',()=>{
  const d={...demo,speed:2,sequence:[{...art,shot:12},{...art,shot:30},frameAt(40)]}
  assert.equal(period(d),31)
  assert.equal(locate(d,3).index,1)
  assert.equal(locate(d,18).index,2)
  assert.equal(locate(d,28).index,0)
  assert.deepEqual(locate(d,31),locate(d,0))
  assert.equal(seekScene(d,-1),23)
  assert.equal(seekScene(d,3),0)
  for(const sequence of [[],[demo],Array(25).fill(art),[{...art,actionRate:-1}],[{...art,shot:0}]]){
    assert.equal(validDesign({...demo,sequence}),false)
  }
  const single=usedDesign({...art,sequence:d.sequence,solo:true})
  assert.equal(single.sequence,undefined)
  assert.ok(validDesign(upgrade({...art,move:'story',preset:15})))
  assert.deepEqual(upgrade(preset(15)),preset(15))
})
test('opening tracking speed matches the recorded 320 by 200 preview',()=>{
  const frame=scene(0)
  const a=camera(art,frame,0,1.6),b=camera(art,frame,1,1.6)
  const dx=(b.x-a.x)*320/a.span
  assert.ok(dx*a.cos>26 && dx*a.cos<28)
  assert.ok(Math.abs(dx*a.sin*a.squash-(-8))<1)
  assert.equal(a.sin,b.sin)
  assert.deepEqual(a,camera(art,frame,120,1.6))
})
test('the actions change pixels independently of the camera and can be scrubbed backwards',()=>{
  for(const [before,after] of [[15,24],[34,44],[55,65],[74,86]]){
    // Freeze the independent sprite layer while scrubbing the action layer.
    const d={...frameAt(before),actors:{pointer:0,speaker:0,mac:0,caret:0}}
    const a=compose(d,date,before)
    const first=a.map.data.slice()
    const t=actionTime(frameAt(after),after)
    a.perform!(Math.floor(t*24)/24,date)
    assert.notDeepEqual(first,a.map.data)
    assert.deepEqual(a.map.data,compose(d,date,after).map.data)
    a.perform!(Math.floor(actionTime(frameAt(before),before)*24)/24,date)
    assert.deepEqual(a.map.data,first)
  }
})
test('live input overrides the scripted slider, selects text, draws and toggles the clock without changing exports',()=>{
  for(const t of [20,40,60,80,100]){
    const layout=frameAt(t).layout
    const a=scene(t)
    const first=a.map.data.slice()
    const g=gesture(layout,[77,80],a.placements?.[3]?{...a.placements[3]}:undefined)!
    dragGesture(g,[122,96])
    g.down=false
    a.perform!(10,date,g)
    assert.notDeepEqual(a.map.data,first)
    assert.deepEqual(scene(t).map.data,first)
    a.perform!(10,date)
    assert.deepEqual(a.map.data,first)
  }
  const finder=scene(60)
  const folder={...finder.placements![3]}
  const drag=gesture('desktop',[59,117],folder)!
  dragGesture(drag,[160,117])
  drag.down=false
  finder.perform!(10,date,drag)
  for(let y=folder.top;y<folder.top+folder.h;y++)for(let x=folder.left;x<folder.left+folder.w;x++)
    assert.equal(finder.map.data[finder.map.index(x,y)],0)
  assert.equal(gesture('control',[5,5]),undefined)
  const next=new Date(date.getTime()+1000)
  assert.notDeepEqual(scene(100).map.data,compose(frameAt(100),next,100).map.data)
})
test('text selection, simulated cursor, volume style and scene speed can change independently',()=>{
  const write=frameAt(40)
  const text={...write,showCursor:false}
  const draw=(d:typeof write,t:number)=>compose(d,date,t).map.data
  assert.notDeepEqual(draw(text,4),draw({...text,selectText:false},4))
  assert.notDeepEqual(draw(text,4),draw(write,4))
  assert.notDeepEqual(draw(text,17),draw({...text,actionRate:2},17))
  const control={...frameAt(20),actors:{mac:0,speaker:0},actionRate:0}
  assert.deepEqual(draw(control,0),draw(control,5))
  const speaker={...control,actors:{speaker:1}}
  assert.notDeepEqual(draw(speaker,1),draw({...speaker,volumeStyle:'meter'},1))
  assert.deepEqual(draw(control,1),draw({...control,volumeStyle:'meter'},1))
})
test('single exports omit parked scenes and playlist exports omit inactive draft content',()=>{
  const single={...preset(1),text:'draft only',sequence:demo.sequence,solo:true}
  assert.equal(readArtwork(standaloneDocument(single,0,''))?.design.sequence,undefined)
  assert.ok(!standaloneDocument({...single,solo:false},0,'').includes('draft only'))
  const old={...preset(0),move:'story',preset:15}
  const markup='<script id="art" type="application/json">'+JSON.stringify({design:old,elapsed:42})+'</script>'
  assert.equal(readArtwork(markup)?.design.sequence?.length,6)
})
