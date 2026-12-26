import assert from 'node:assert/strict'
import test from 'node:test'
import { compose } from '../src/art/compose'
import { aspect, period, RATIOS, TRIPLE, validDesign, type Ratio } from '../src/art/design'
import { activePanel, camera, clipCamera, movieCamera, scoreCamera, turnSlide } from '../src/art/camera'
import { MouseReplay, scenePoint, screenPoint } from '../src/art/mouseScene'
import { templatePath } from '../src/art/mouseTemplates'
import { catalog, classic, interactive, scenePreset } from '../src/art/playlist'
import { regions } from '../src/art/score'
import { buttonX, buttons, pressButton, rowY, tripleSlot, tripleState, tripleTitle } from '../src/art/triple'

const now=new Date('2026-02-01T10:10:00')
const d=scenePreset(TRIPLE)

test('triple is a standalone interactive preset with a closed twelve-second loop',()=>{
  assert.ok(catalog.includes(TRIPLE)&&interactive.includes(TRIPLE)&&!classic.includes(TRIPLE))
  assert.ok(validDesign(d))
  assert.equal(period(d),12)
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

test('button silhouettes stay aligned without single-pixel tips in either state',()=>{
  for(const {idle,lit} of buttons){
    assert.equal(idle.length,lit.length)
    for(const [i,row] of idle.entries()){
      assert.equal(row.indexOf('#'),lit[i].indexOf('#'))
      assert.equal(row.lastIndexOf('#'),lit[i].lastIndexOf('#'))
    }
  }
  for(const glyph of [tripleTitle,...buttons.flatMap(b=>[b.idle,b.lit])]){
    for(const [y,row] of glyph.entries())for(let x=0;x<row.length;x++)if(row[x]==='#'){
      const sides=[row[x-1],row[x+1],glyph[y-1]?.[x],glyph[y+1]?.[x]]
      assert.ok(sides.filter(s=>s==='#').length>=2,`protruding pixel at ${x},${y}`)
    }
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

test('the default slides diagonally upward at constant speed through the handoff',()=>{
  assert.equal(d.move,'slide')
  assert.equal(d.slideAngle,288)
  assert.ok(!d.slideReturn)
  assert.deepEqual(movieCamera(d,2),{})
  for(const ratio of Object.keys(RATIOS) as Ratio[]){
    const frame=scenePreset(TRIPLE,ratio),plane=compose(frame,now),ar=aspect(ratio)
    const at=(i:number)=>camera(frame,plane,i*period(frame)/300,ar)
    const center=(i:number,panel:number)=>screenPoint(plane,activePanel(at(i),panel),ar,[112,81])
    const first=center(0,0),next=center(0,1),last=center(300,1)
    const rise=(next.y-first.y)/300,right=(first.x-next.x)/300
    assert.ok(rise>0&&right>0)
    assert.ok(Math.abs(right*ar/rise-Math.tan(Math.PI/10))<1e-8)
    assert.deepEqual(last,first)
    for(let i=0;i<=300;i++){
      const cam=at(i)
      assert.ok(Math.abs(center(i,0).x-first.x-right*i)<1e-8)
      assert.ok(Math.abs(center(i,0).y-first.y+rise*i)<1e-8)
      let visible=0
      for(const panel of [-1,0,1,2])for(let slot=0;slot<3;slot++){
        const p=screenPoint(plane,activePanel(cam,panel),ar,[buttonX(slot,d.density),rowY])
        if(p.x<0||p.x>100||p.y<0||p.y>100)continue
        visible++
        const hit=scenePoint(plane,cam,p.x/100-.5,(p.y/100-.5)/ar)
        assert.equal(hit.panel,panel)
        assert.equal(tripleSlot(hit.point,d.density),slot)
      }
      assert.ok(visible>0)
    }
  }
})

test('window gap changes only the distance between windows and keeps legacy spacing',()=>{
  const plane=compose(d,now),ar=aspect(d.ratio)
  const pitch=(windowGap?:number)=>{
    const cam=camera({...d,windowGap},plane,0,ar)
    return Math.hypot(cam.repeat!.x,cam.repeat!.y)
  }
  assert.equal(pitch(),pitch(24))
  assert.ok(pitch(d.windowGap)-pitch()>35)
  assert.ok(Math.abs(pitch(160)-pitch(24)-136)<1e-8)
  assert.ok(validDesign({...d,windowGap:undefined}))
  for(const windowGap of [0,23,161,Infinity,NaN])assert.ok(!validDesign({...d,windowGap}))
})

test('steering the scrolling window keeps its current position and can switch to a return path',()=>{
  const plane=compose(d,now),ratio=aspect(d.ratio)
  const at=(frame:typeof d,t:number)=>camera(frame,plane,t,ratio)
  const old=at(d,23)
  const turned={...d,...turnSlide(d,23,0)}
  const next=at(turned,23)
  assert.ok(Math.hypot(next.x-old.x,next.y-old.y)<1e-8)
  const point=(t:number)=>screenPoint(plane,at(turned,t),ratio,[112,81])
  assert.ok(point(23.1).x>point(23).x)
  assert.ok(Math.abs(point(23.1).y-point(23).y)<1e-8)
  assert.equal(at({...d,slideReturn:true},0).repeat,undefined)
})

test('saved classic orbits still keep the tilted window on screen and clickable in every crop',()=>{
  for(const ratio of Object.keys(RATIOS) as Ratio[]){
    const frame={...scenePreset(TRIPLE,ratio),move:'track' as const},plane=compose(frame,now),ar=aspect(ratio)
    const duration=period(frame),at=(t:number)=>camera(frame,plane,t,ar)
    const start=at(0)
    assert.ok(start.sin<0)
    assert.deepEqual(at(duration),start)
    let prev=start
    for(let i=1;i<=300;i++){
      const cam=at(duration*i/300)
      const distance=Math.hypot(cam.x-prev.x,cam.y-prev.y)
      assert.ok(distance>.1&&distance<1,`${ratio} step ${i} moved ${distance}`)
      prev=cam
      for(const x of [12,214])for(const y of [29,139]){
        const p=screenPoint(plane,cam,ar,[x,y])
        assert.ok(p.x>1&&p.x<99&&p.y>1&&p.y<99)
      }
      for(let j=0;j<3;j++){
        const p=screenPoint(plane,cam,ar,[buttonX(j,frame.density),rowY])
        const {point}=scenePoint(plane,cam,p.x/100-.5,(p.y/100-.5)/ar)
        assert.equal(tripleSlot(point,frame.density),j)
      }
    }
  }
})

test('speed cuts and the editable camera track can pause and resume the upward slide',()=>{
  const plane=compose(d,now),ar=aspect(d.ratio)
  const fixed={move:regions([d],undefined,'move').map(r=>({...r,move:'fixed' as const}))}
  const still=scoreCamera([d],fixed,0,d,plane,ar)
  const {repeat,...centered}=camera(d,plane,0,ar)
  assert.ok(repeat)
  assert.deepEqual(still,centered)
  assert.deepEqual(scoreCamera([d],fixed,3,d,plane,ar),still)
  const frame={...d,cuts:[{lane:'cameraSpeed' as const,at:.25,value:0},{lane:'cameraSpeed' as const,at:.5,value:2}]}
  const frames=[frame],score={cameraSpeed:regions(frames,undefined,'cameraSpeed')}
  for(const [f,travel] of [[0,0],[.25,.25],[.4,.25],[.5,.25],[.75,.75],[.9,1.05]]){
    const expected=camera(d,plane,(.5+travel)*period(d),ar)
    const clip=clipCamera(frame,plane,(.5+f)*period(d),ar,f)
    const edited=scoreCamera(frames,score,f*period(d),frame,plane,ar)
    for(const cam of [clip,edited])assert.ok(Math.hypot(cam.x-expected.x,cam.y-expected.y)<1e-6)
  }
})

test('the mouse track can seek through a hold on the moving Like button',()=>{
  for(const ratio of Object.keys(RATIOS) as Ratio[]){
    const frame=scenePreset(TRIPLE,ratio),frames=[frame]
    const plane=compose(frame,now)
    const r=templatePath(frames,undefined,regions(frames,undefined,'pointer')[0],0,'scene',now)!
    const score={pointer:[r]}
    assert.ok(validDesign({...d,sequence:frames,score}))
    const replay=new MouseReplay()
    assert.ok(replay.prepare(frames,score,0))
    assert.equal(tripleState(replay.sample(plane,6)!.triple!).mask,7)
    assert.equal(tripleState(replay.sample(plane,3.5)!.triple!).mask,0)
    assert.equal(tripleState(replay.sample(plane,4.5)!.triple!).mask,7)
    assert.equal(replay.sample(plane,1),undefined)
  }
})
