import test from 'node:test'
import assert from 'node:assert/strict'
import {camera, movieCamera, switchPath, turnSlide} from '../src/art/camera'
import {preset, START, cameraChange, cameraLoop, validDesign, type Design} from '../src/art/design'
import {compose} from '../src/art/compose'
import {readArtwork, standaloneDocument} from '../src/art/document'
import {normalize} from '../mac/validate'
const base:Design={...preset(0),move:'slide',cameraSpeed:1,slideAngle:0,ease:0}
const plane=compose(base)
const at=(d:Design,time:number)=>camera(d,plane,time,16/9)
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)
const delta=(diff:number,size:number)=>diff-Math.round(diff/size)*size

test('all 360 directions follow the visible arrow even on a tilted sheet',()=>{
  for(const angle of [-45,-15,0,15,45]){
    for(let slideAngle=0;slideAngle<=360;slideAngle++){
      const d={...base,angle,slideAngle}
      const a=at(d,0),b=at(d,1)
      const dx=a.x-b.x,dy=a.y-b.y
      const x=dx*a.cos-dy*a.sin, y=(dx*a.sin+dy*a.cos)*a.squash
      const heading=slideAngle*Math.PI/180
      close(x,224/cameraLoop(d)*Math.cos(heading))
      close(y,224/cameraLoop(d)*Math.sin(heading))
    }
  }
})
test('a continuous slide has no jump after one or more full intervals, even on speed changes and turns',()=>{
  const d={...base,slideAngle:137}
  const time=cameraLoop(d)*4
  const before=at(d,time-.000001),a=at(d,time)
  assert.ok(Math.hypot(a.x-before.x,a.y-before.y)<.00002)
  for(const patch of [cameraChange(d,time,0),cameraChange(d,time,2.5),turnSlide(d,time,313)]){
    const next={...d,...patch}
    assert.ok(validDesign(next))
    const b=at(next,time)
    close(delta(a.x-b.x,plane.map.width),0)
    close(delta(a.y-b.y,plane.map.height),0)
    if(next.cameraSpeed===0)assert.deepEqual(at(next,time+50),b)
  }
})
test('free canvas returns, and looping movie starts at the live composition',()=>{
  const d:Design={...base,slideAngle:61}
  const e={...preset(START),move:'slide' as const,cameraSpeed:1,slideAngle:61}
  const p=compose(e)
  assert.deepEqual(camera(e,p,0,1.7),camera(e,p,cameraLoop(e),1.7))
  assert.notDeepEqual(camera(e,p,0,1.7),camera(e,p,cameraLoop(e)*.25,1.7))
  const movie={...d,...movieCamera(d,134.1)}
  const first=at(movie,0)
  close(first.x,at(d,134.1).x)
  close(first.y,at(d,134.1).y)
  assert.deepEqual(first,at(movie,cameraLoop(movie)))
})
test('HTML and native artwork round trips keep the direction and return mode',()=>{
  const design={...base,slideAngle:267,slideReturn:true}
  const art=readArtwork(standaloneDocument(design,4.5,'','方向测试'))!
  assert.equal(art.design.slideAngle,267)
  assert.equal(JSON.parse(normalize(JSON.stringify(art))!).design.slideReturn,true)
  for(const patch of [{slideAngle:'3'},{slideAngle:-2},{slideAngle:361},{slideReturn:1},{slideAngle:Infinity}])assert.ok(!validDesign({...design,...patch}))
})
test('old horizontal projects can switch paths without jumping, then steer in any direction',()=>{
  const time=195.7
  let d:Design={...base,slideAngle:undefined}
  for(const returning of [true,false,true]){
    const start=at(d,time)
    d={...d,...switchPath(d,time,returning,start)}
    assert.ok(validDesign(d))
    const result=at(d,time)
    close(start.x,result.x)
    close(start.y,result.y)
    assert.equal(d.slideAngle,180)
    assert.equal(d.slideReturn,returning)
  }
})
