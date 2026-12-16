import {test} from 'node:test'
import assert from 'node:assert/strict'
import { camera } from '../src/art/camera'
import { activeIds, cameraChange, cameraLoop, cameraProgress, EMPTY, START, preset, removeFromPosition, validDesign, type Design } from '../src/art/design'
import { compose, hit } from '../src/art/compose'
import { localTime, digits, clockHands } from '../src/art/clock'
import { pose, animatedIcons, isDynamic } from '../src/art/actors'
import { BUILT_INS } from '../src/art/icons'
import { normalize } from '../mac/validate'
import { standaloneDocument,readArtwork } from '../src/art/document'
const now=new Date(2026,11,15,23,59,59)
test('default has exactly one upright, stationary centered Mac, without tile copies',()=>{
  const d=preset(START),p=compose(d,now)
  assert.deepEqual(activeIds(d),['mac'])
  assert.equal(p.single,true)
  assert.equal(p.placements!.length,1)
  const {left,top,w,h}=p.placements![0]
  assert.equal(2*left+w,p.map.width)
  assert.equal(2*top+h,p.map.height)
  assert.equal(hit(p,0,0)?.id,'mac')
  assert.equal(hit(p,p.map.width,0),undefined)
  assert.deepEqual(camera(d,p,0,16/9),camera(d,p,123,16/9))
  assert.notDeepEqual(compose(d,now,32/12).map.data,p.map.data)
})
test('last icon removal, blank import and native validation',()=>{
  const d=preset(START)
  for(const design of [preset(EMPTY),{...d,...removeFromPosition(d,'mac')}]){
    assert.ok(validDesign(design))
    assert.equal(compose(design).map.data.some(Boolean),false)
    const imported=readArtwork(standaloneDocument(design,1,''))!
    assert.deepEqual(imported.design.ids,[])
    assert.ok(normalize(JSON.stringify(imported)))
    assert.ok(!validDesign({...design,move:'tour'}))
  }
})
test('changing camera rate maintains position and actor timing, including 0×',()=>{
  for(const move of ['wander','slide','zoom','tour'] as const){
    const d={...preset(0),move}
    for(const rate of [0,.05,.5,1,1.75,4]){
      const at=149.1
      const next={...d,...cameraChange(d,at,rate)}
      assert.ok(validDesign(next))
      assert.ok(Math.abs(cameraProgress(d,at)-cameraProgress(next,at))<1e-10)
      assert.ok(Math.abs(cameraProgress(next,at+cameraLoop(next))-cameraProgress(next,at))<1e-10)
      assert.deepEqual(pose(d,now,at+3),pose(next,now,at+3))
      const one=cameraProgress(next,at+.1)-cameraProgress(next,at)
      assert.ok(Math.abs(one-.1*rate/cameraLoop(d))<1e-10)
    }
  }
})
test('real clocks cross midnight identically at every camera and animation speed',()=>{
  const later=new Date(+now+1000)
  assert.equal(localTime(now),'23:59')
  assert.equal(localTime(later),'00:00')
  assert.deepEqual(clockHands(later),[0,0,0])
  const draw=(d:Design,date:Date,t:number)=>animatedIcons(d,pose(d,date,t),date).map(i=>i.glyph)
  const d={...preset(START),ids:['clock','watch','digital']}
  assert.deepEqual(draw(d,later,0)[2],digits('00:00'))
  assert.deepEqual(draw(d,now,0),draw({...d,cameraSpeed:4,speed:4},now,43))
  draw(d,now,0).forEach((g,i)=>assert.notDeepEqual(g,draw(d,later,0)[i]))
})
test('library groups never overlap and custom pixels remain static',()=>{
  const groups=[true,false].map(live=>BUILT_INS.filter(i=>isDynamic(i.id)===live))
  assert.equal(groups[0].length,7)
  assert.equal(groups.flat().length,BUILT_INS.length)
  assert.ok(!isDynamic('custom-test'))
})
