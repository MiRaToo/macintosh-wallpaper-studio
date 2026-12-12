import test from 'node:test'
import assert from 'node:assert/strict'
import { changeSpeed, motionFrame, nextSweep, PointerPulse, stepSpeed } from '../src/art/motion'
import { MOVES, preset, period, validDesign, type Move } from '../src/art/design'
import { fields } from '../src/art/effectMath'
import { standaloneDocument,readArtwork } from '../src/art/document'

test('speed changes preserve camera and sweep phase across all moves',()=>{
  for(const move of Object.keys(MOVES) as Move[]){
    const d={...preset(0),move}
    const loop=period(d)
    for(const speed of [.25,1,1.75,4]){
      const next={...d,speed}
      const at=loop*.3573
      const time=changeSpeed(d,at,speed)
      assert.ok(Math.abs(time/period(next)-at/loop)<1e-10)
      assert.ok(Math.abs(motionFrame(d,at).phase-motionFrame(next,time).phase)<1e-10)
      assert.equal(period(next)*speed,loop)
    }
  }
  assert.equal(stepSpeed(.25,-1),.25)
  assert.equal(stepSpeed(4,1),4)
  assert.equal(stepSpeed(.75,1),1)
})

test('automatic effects cycle and allow both source and shifted loop endpoints',()=>{
  for(const move of Object.keys(MOVES) as Move[])for(const effect of ['off','wave','dissolve'] as const){
    const d={...preset(1),move,effect}
    const loop=period(d)
    const start=nextSweep(d,0)
    assert.equal(motionFrame(d,0).effect,'off')
    assert.equal(motionFrame(d,loop).effect,'off')
    assert.equal(motionFrame(d,start+.2).effect,effect)
    for(const t of [0,loop*.172,loop*.652,loop*.915]){
      assert.equal(motionFrame(d,t).effect,motionFrame(d,t+loop).effect)
      assert.ok(Math.abs(motionFrame(d,t).phase-motionFrame(d,t+loop).phase)<1e-10)
    }
  }
})

test('pointer field follows motion, propagates after release and decays without changing the design',()=>{
  const p=new PointerPulse()
  const d=preset(0)
  assert.equal(p.sample(0),undefined)
  p.point(.4,.5,false,0)
  p.point(.44,.59,false,50)
  assert.equal(p.sample(70)?.x,.44)
  p.point(.75,.7,true,80)
  const hit=p.sample(80)!
  assert.equal(hit.power,1)
  assert.equal(fields(motionFrame({...d,pointer:'off'},0,hit)).power,0)
  assert.ok(fields(motionFrame({...d,pointer:'scatter'},0,hit)).power<0)
  const early=fields(motionFrame(d,0,hit))
  const late=fields(motionFrame(d,0,p.sample(900)))
  assert.ok(late.power<early.power && late.radius>early.radius)
  assert.equal(p.sample(1500),undefined)
  p.reset()
  assert.equal(p.sample(100),undefined)
})

test('legacy designs, playback settings and import validation',()=>{
  const legacy=preset(1)
  assert.ok(validDesign(legacy))
  const d={...legacy,speed:3.25,pointer:'scatter',effect:'wave'} as const
  assert.ok(validDesign(d))
  assert.deepEqual(readArtwork(standaloneDocument(d,.5,''))!.design,d)
  for(const invalid of [{pointer:'toString'},{effect:1},{speed:0},{speed:99}]){
    assert.equal(validDesign({...legacy,...invalid}),false)
  }
})
