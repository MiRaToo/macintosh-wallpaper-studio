import assert from 'node:assert/strict'
import test from 'node:test'
import { compose } from '../src/art/compose'
import { aspect, period, RATIOS, TRIPLE, validDesign, type Ratio } from '../src/art/design'
import { camera } from '../src/art/camera'
import { MouseReplay, screenPoint } from '../src/art/mouseScene'
import { templatePath } from '../src/art/mouseTemplates'
import { catalog, classic, interactive, scenePreset } from '../src/art/playlist'
import { regions } from '../src/art/score'
import { buttonX, pressButton, rowY, tripleState } from '../src/art/triple'

const now=new Date('2026-02-01T10:10:00')
const d=scenePreset(TRIPLE)

test('triple is a standalone interactive preset with a closed six-second loop',()=>{
  assert.ok(catalog.includes(TRIPLE)&&interactive.includes(TRIPLE)&&!classic.includes(TRIPLE))
  assert.ok(validDesign(d))
  assert.equal(period(d),6)
  const plane=compose(d,now)
  const at=(time:number)=>{
    plane.perform!(time,now)
    return plane.map.data.slice()
  }
  const idle=at(0),progress=at(7),activated=at(13)
  assert.notDeepEqual(progress,idle)
  assert.notDeepEqual(activated,progress)
  assert.deepEqual(at(20),idle)
  assert.deepEqual(at(7),progress)
  for(let i=0;i<3;i++){
    const x=buttonX(i,d.density)
    const sum=(data:Uint8Array)=>{
      let ink=0
      for(let y=rowY-16;y<=rowY+16;y++)for(let j=x-16;j<=x+16;j++)ink+=data[plane.map.index(j,y)]
      return ink
    }
    assert.ok(sum(activated)>sum(idle))
  }
})

test('a tap toggles only its own button, a one-second hold on like lights all three',()=>{
  const start=(i:number,t:number,prev?:ReturnType<typeof pressButton>)=>pressButton([buttonX(i,60),rowY],60,t,prev)!
  const like=start(0,1)
  assert.equal(tripleState({...like,time:1.6}).mask,0)
  assert.equal(tripleState({...like,time:2}).mask,7)
  assert.equal(tripleState({...like,time:4,up:2.3}).mask,7)
  const short={...like,up:1.3,time:2}
  assert.equal(tripleState(short).mask,1)
  const coin={...start(1,3,short),up:4.3,time:5}
  assert.equal(tripleState(coin).mask,3)
  assert.equal(tripleState({...start(0,6,coin),up:6.1,time:7}).mask,2)
  assert.equal(tripleState({...start(2,6,coin),up:6.1,time:7}).mask,7)
  assert.equal(pressButton([4,3],60,0),undefined)
})

test('all aspect ratios fit the window and replay a reversible hold from the mouse track',()=>{
  for(const ratio of Object.keys(RATIOS) as Ratio[]){
    const frame=scenePreset(TRIPLE,ratio),frames=[frame]
    const plane=compose(frame,now)
    const cam=camera(frame,plane,0,aspect(ratio))
    for(const xy of [[12,29],[214,139]] as [number,number][]){
      const p=screenPoint(plane,cam,aspect(ratio),xy)
      assert.ok(p.x>0&&p.x<100&&p.y>0&&p.y<100)
    }
    const r=templatePath(frames,undefined,regions(frames,undefined,'pointer')[0],0,'scene',now)!
    const score={pointer:[r]}
    assert.ok(validDesign({...d,sequence:frames,score}))
    const replay=new MouseReplay()
    assert.ok(replay.prepare(frames,score,0))
    assert.equal(tripleState(replay.sample(plane,4)!.triple!).mask,7)
    assert.equal(tripleState(replay.sample(plane,2)!.triple!).mask,0)
    assert.equal(tripleState(replay.sample(plane,3)!.triple!).mask,7)
    assert.equal(replay.sample(plane,1),undefined)
  }
})
