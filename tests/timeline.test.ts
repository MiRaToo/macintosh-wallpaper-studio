import test from 'node:test'
import assert from 'node:assert/strict'
import { period, validDesign, type Design } from '../src/art/design'
import { demoDesign, locate, scenePreset, seekScene } from '../src/art/playlist'
import { atJoin, atTime, join, projectTime, reorder, resize, schedule, trimBoundary } from '../src/art/timeline'
import { actionPhase, resolveClips } from '../src/art/tracks'
import { readArtwork, standaloneDocument } from '../src/art/document'
import { normalize } from '../mac/validate'

const frames:Design[]=[
  {...scenePreset(5),shot:5.1,transition:'cut'},
  {...scenePreset(12),shot:132.6,transition:'fade',transitionSeconds:3,actionIn:.1,actionOut:.9,actionRepeat:2,
   cuts:[{lane:'cameraSpeed',at:.25,value:0},{lane:'effect',at:.75,value:'wave'}]},
  {...scenePreset(6),shot:10.3,transition:'vertical',transitionSeconds:2},
]
const program={...demoDesign(),sequence:frames,speed:1.75}

test('the global ruler and the saved player time agree across fractional edits and loops',()=>{
  assert.equal(schedule(frames).total,148)
  assert.equal(period(program),148/1.75)
  for(const t of [0,1,5.1,31.2,70,137.7,142,147.99]){
    const {index,fraction}=atTime(frames,t)
    const elapsed=seekScene(program,index,fraction)
    const pos=locate(program,elapsed)
    assert.equal(pos.index,index)
    assert.ok(Math.abs(pos.local/frames[index].shot!-fraction)<1e-8)
    assert.ok(Math.abs(projectTime(frames,elapsed,program.speed)-t)<1e-7)
    assert.equal(locate(program,elapsed+period(program)).index,index)
  }
})
test('all tracks move and rescale with their parent, and trim boundaries stay ordered',()=>{
  const moved=reorder(frames,1,0)
  assert.equal(moved[0],frames[1])
  assert.equal(moved[0].transition,'fade')
  const short=resize(moved[0],4.6)
  assert.equal(short.shot,4.6)
  assert.equal(resolveClips(short,.3).cameraSpeed,0)
  assert.equal(resolveClips(short,.76).effect,'wave')
  const trimmed=trimBoundary(short,'cameraSpeed',1,.6).frame
  assert.equal(resolveClips(trimmed,.5).cameraSpeed,undefined)
  assert.equal(resolveClips(trimmed,.7).cameraSpeed,0)
  assert.equal(short.cuts![0].at,.25)
  assert.ok(validDesign(trimBoundary(short,'action',0,1).frame))
  assert.equal(resize(short,0).shot,1)
  assert.equal(resize(short,620).shot,600)
})
test('the outgoing join controls both sides, including the loop back to the first preset',()=>{
  assert.equal(atJoin(frames,0,5.09),undefined)
  assert.equal(atJoin(frames,1,.01),undefined)
  const before=atJoin(frames,1,132.6-.75)!
  const after=atJoin(frames,2,.75)!
  assert.equal(before.opacity,.5)
  assert.equal(after.opacity,before.opacity)
  assert.equal(before.weight,after.weight)
  assert.equal(atJoin(frames,2,0)?.opacity,0)
  assert.equal(atJoin(frames,0,0)?.ramp?.dy,1)
  assert.equal(atJoin(frames,2,10)?.ramp?.dy,-1)
  assert.equal(join([frames[1],resize(frames[0],1)],0).duration,1)
})
test('a 120-second event can run once or repeat in a custom window',()=>{
  const d={...frames[1],shot:120,actionIn:.25,actionOut:.75}
  const phase=(seconds:number)=>actionPhase(d,seconds/120*20)
  assert.equal(phase(20),0)
  assert.equal(phase(45),10)
  assert.equal(phase(60),0)
  assert.equal(phase(75),10)
  assert.equal(phase(95),20)
  assert.equal(actionPhase({...d,autoAction:false},12),0)
  assert.equal(actionPhase({...d,actionRepeat:1},10),10)
})
test('portable projects retain all joins, durations and action settings',()=>{
  const art=readArtwork(standaloneDocument(program,20,''))
  assert.ok(art)
  assert.deepEqual(art.design.sequence?.map(f=>f.transition),['cut','fade','vertical'])
  assert.equal(art.design.sequence?.[1].actionRepeat,2)
  assert.deepEqual(JSON.parse(normalize(JSON.stringify(art))!).design,art.design)
  for(const patch of [{transition:'bogus'},{transitionSeconds:0},{actionRepeat:0},{actionRepeat:1.2},{shot:601},{shot:.9},{autoAction:1}]){
    assert.equal(validDesign({...program,sequence:[{...frames[1],...patch}]}),false)
  }
})
