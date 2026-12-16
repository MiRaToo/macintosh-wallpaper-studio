import test from 'node:test'
import assert from 'node:assert/strict'
import { bounded, scrubber } from '../src/ui/scrub'
import { keyBounds, keyTime, newRegion, setKey, shiftKey } from '../src/art/score'

test('vertical movement accumulates small deltas and respects the field step',()=>{
  const angle=scrubber(0,{min:-45,max:45,step:.5})
  assert.equal(angle(1,false,false),0)
  assert.equal(angle(2,false,false),.5)
  assert.equal(angle(-9,false,false),-1)
  assert.equal(angle(6,false,false),0)
  assert.equal(bounded(.1+.2,0,1),.3)
})

test('changing speed mid-drag affects only subsequent movement',()=>{
  const pan=scrubber(-40,{min:-500,max:500,step:1})
  assert.equal(pan(20,false,false),-30)
  assert.equal(pan(10,true,false),20)
  assert.equal(pan(-10,false,true),19)
  assert.equal(pan(-10,false,false),14)
})

test('reversing at a boundary works without dragging back from overshoot',()=>{
  const v=scrubber(1,{min:.25,max:4,step:.25})
  assert.equal(v(500,true,false),4)
  assert.equal(v(-3,false,false),3.75)
  assert.equal(v(-500,true,false),.25)
  assert.equal(v(3,false,false),.5)
})

test('a round trip restores the exact unrounded value and does not create a phantom edit',()=>{
  const original=10+1/3
  const seconds=scrubber(original,{min:0,max:600,step:.1})
  assert.equal(seconds(3,false,true),original)
  assert.equal(seconds(15,false,true),10.433)
  assert.equal(seconds(-18,false,true),original)
})

test('scrubbing and typing a key position respect both neighbouring keys',()=>{
  const r=setKey(setKey(setKey(newRegion('cameraSpeed',4,14),6),8),11)
  const bounds=keyBounds(r,2)
  assert.deepEqual(bounds,{min:6.01,max:10.99})
  const time=scrubber(8,{...bounds,step:.1})
  const later=shiftKey(r,2,90)
  assert.equal(time(450,true,false),keyTime(later,later.keys[2]))
  assert.equal(time(-3,false,false),10.89)
  const earlier=shiftKey(r,2,0)
  assert.equal(time(-450,true,false),keyTime(earlier,earlier.keys[2]))
  assert.deepEqual(keyBounds(r,-1),{min:4,max:14})
})
