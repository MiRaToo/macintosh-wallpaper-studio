import test from 'node:test'
import assert from 'node:assert/strict'
import { clipCamera } from '../src/art/camera'
import { compose } from '../src/art/compose'
import { validDesign, type Design } from '../src/art/design'
import { scenePreset, demoDesign } from '../src/art/playlist'
import { readArtwork, standaloneDocument } from '../src/art/document'
import { drawing, gesture, insidePaper } from '../src/art/story'
import { actionPhase, clipMotion, clips, editAt, lensTravel, resolveClips } from '../src/art/tracks'
import { normalize } from '../mac/validate'

const day=new Date('2026-03-10T09:20:30Z')
const scene:Design={...scenePreset(5),paintText:'Studio 26',actionIn:.15,actionOut:.85,cuts:[
  {at:.2,lane:'cameraSpeed',value:0},{at:.4,lane:'cameraSpeed',value:2},
  {at:.5,lane:'effect',value:'wave'},{at:.6,lane:'move',value:'zoom'},
  {at:.7,lane:'pointer',value:'scatter'},
]}
test('the same four tracks resolve after seeks in either direction',()=>{
  assert.ok(validDesign(scene))
  assert.equal(resolveClips(scene,.6).move,'zoom')
  assert.equal(resolveClips(scene,.7).pointer,'scatter')
  assert.equal(resolveClips(scene,.56).pointer,'operate')
  assert.equal(resolveClips(scene,.199).cameraSpeed,undefined)
  const changed=editAt(scene,.5,{cameraSpeed:.75,effect:'dissolve',paintText:'test'})
  assert.equal(clips(changed,'cameraSpeed')[2].value,.75)
  assert.equal(resolveClips(changed,.5).effect,'dissolve')
  assert.equal(resolveClips(changed,.33).cameraSpeed,0)
  assert.equal(resolveClips(scene,.5).effect,'wave')
  const fx=clipMotion(resolveClips(scene,.75),0,.75)
  assert.equal(fx.effect,'wave')
  assert.equal(fx.phase,.5)
  assert.equal(fx.pointer,'scatter')
  assert.equal(actionPhase(scene,2),0)
  assert.equal(actionPhase(scene,10),10)
  assert.equal(actionPhase(scene,18),20)
})
test('a speed cut holds the exact camera position and resumes continuously',()=>{
  assert.equal(lensTravel(scene,.4),.2)
  assert.ok(Math.abs(lensTravel(scene,.5)-.4)<1e-9)
  for(const move of ['wander','zoom','track','slide'] as const){
    const d={...scene,move,slideAngle:37}
    const plane=compose(d,day)
    const lens=(f:number)=>clipCamera(d,plane,(f+.5)*20,1.6,f)
    assert.deepEqual(lens(.2),lens(.397))
    assert.deepEqual(lens(.2),lens(.4))
    assert.notDeepEqual(lens(.4),lens(.51))
  }
})
test('typed content, hand-drawn paths and control endpoints affect deterministic pixels',()=>{
  const image=(d:Design)=>compose({...d,showCursor:false},day,6).map.data
  assert.notDeepEqual(image(scene),image({...scene,paintText:'hello'}))
  assert.notDeepEqual(image(scene),image({...scene,paintText:'new text'}))
  assert.ok(drawing({...scene,paintText:'工作室'}).steps.length>0)
  const drawn:Design={...scene,strokes:[[[60,70],[90,100]],[[120,100],[150,70]]]}
  const ink=image(drawn)
  assert.equal(ink[224*85+75],1)
  assert.equal(ink[224*100+105],0)
  const volume=scenePreset(6)
  assert.notDeepEqual(image({...volume,volumeTo:15}),image({...volume,volumeTo:90}))
  assert.notDeepEqual(image(scenePreset(13)),image({...scenePreset(13),dragFrom:2}))
})
test('the pencil appears inside the paper during travel, before the first downstroke',()=>{
  const d=scenePreset(5)
  const frame=compose(d,day)
  const blank=compose({...d,showCursor:false},day)
  frame.perform!(4.9,day)
  blank.perform!(4.9,day)
  assert.ok(gesture('paint',[27,73])?.ink)
  assert.equal(insidePaper([46,90]),false)
  assert.equal(insidePaper([47,90]),true)
  // At 4.9 s, the tip is at (55,93). Check the sloping edge of the
  // pencil to its upper right rather than the old downward-pointing arrow.
  const tipX=55,tipY=93
  assert.equal(blank.map.data[224*tipY+tipX],0)
  assert.equal(frame.map.data[224*tipY+tipX],1)
  assert.equal(frame.map.data[224*(tipY-17)+tipX+13],1)
})
test('HTML and the Mac validator retain clips and reject malformed tracks and paths',()=>{
  const d={...demoDesign(),sequence:[scene,{...scene,strokes:[[[50,60],[110,40]] as [number,number][]]}]}
  const art=readArtwork(standaloneDocument(d,12,''))
  assert.ok(art)
  assert.deepEqual(art.design.sequence?.[0].cuts,scene.cuts)
  assert.equal(art.design.sequence?.[0].paintText,scene.paintText)
  assert.equal(art.design.sequence?.[1].paintText,undefined)
  assert.deepEqual(JSON.parse(normalize(JSON.stringify(art))!).design,art.design)
  for(const patch of [
    {cuts:[{lane:'move',at:.4,value:'tour'}]},{cuts:[{lane:'speed',at:.1,value:1}]},
    {cuts:[{lane:'cameraSpeed',at:0,value:2}]},{cuts:[{lane:'cameraSpeed',at:.4,value:5}]},
    {cuts:[scene.cuts![1],scene.cuts![0]]},{cuts:Array(33).fill(scene.cuts![0])},
    {strokes:[[[300,4]]]},{strokes:[[]]},{actionIn:.9,actionOut:.4},{dragFrom:4},{volumeFrom:200},
  ])assert.equal(validDesign({...scene,...patch}),false)
})
