import test from 'node:test'
import assert from 'node:assert/strict'
import { clipCamera } from '../src/art/camera'
import { compose } from '../src/art/compose'
import { shotLength, validDesign, type Design } from '../src/art/design'
import { demoDesign, scenePreset, sceneSeconds } from '../src/art/playlist'
import { readArtwork, standaloneDocument } from '../src/art/document'
import { framingAt, mergeMove, setFraming, splitMove, trimMove } from '../src/art/framing'
import { editAt } from '../src/art/tracks'
import { normalize } from '../mac/validate'

const framing={start:.2,end:.8,from:{x:-2,y:8,zoom:90},to:{x:10,y:-6,zoom:150}}
const scene:Design={...scenePreset(5),shot:40,framing}
const plane=compose(scene)
function lens(d:Design,t:number){
  return clipCamera(d,plane,sceneSeconds(d,t*shotLength(d)),1.6,t)
}
function close(a:number,b:number){
  assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b)
}
test('a retimed move holds its two poses outside the edited interval',()=>{
  assert.deepEqual(lens(scene,.1),lens(scene,.2))
  assert.deepEqual(lens(scene,.9),lens(scene,.8))
  assert.notEqual(lens(scene,.1).x,lens(scene,.8).x)
  for(const cameraSpeed of [0,.5,1,2]){
    const d={...scene,cameraSpeed}
    const base=lens({...d,framing:undefined},.99999999)
    const end=lens(d,.9)
    close(end.x,base.x+10)
    close(end.y,base.y-6)
    close(end.span,base.span/1.5)
  }
})
test('the speed curve eases manual keyframes even on a fixed lens',()=>{
  const fixed={...scene,cameraSpeed:0}
  const curved={...fixed,ease:100}
  assert.ok(lens(curved,.35).x<lens(fixed,.35).x)
  assert.deepEqual(lens(curved,.85),lens(fixed,.85))
})
test('trims stay inside the selected segment, retain duration on drag and scale with the shot',()=>{
  const d:Design={...scene,cuts:[{at:.5,lane:'move',value:'slide'}]}
  const a=trimMove(d,.3,'move',.47)
  const r=framingAt(a,.3)
  close(r.start,.2)
  close(r.end,.5)
  const b=trimMove(a,.6,'start',.6)
  const c=trimMove(b,.7,'length',.25)
  close(framingAt(c,.7).end,.85)
  assert.deepEqual(framingAt(c,.3),r)
  close(framingAt({...c,shot:80},.7).end*80,68)
  close(framingAt(trimMove(c,.7,'end',0),.7).end,.6025)
  assert.deepEqual(framingAt(editAt(c,.7,{move:'zoom'}),.7).data,framingAt(c,.7).data)
  assert.deepEqual(setFraming(c,.7).framing,a.framing)
})
test('splitting in holds, motion or a speed plateau preserves the rendered camera path',()=>{
  const varied:Design={...scene,cuts:[{at:.3,lane:'cameraSpeed',value:0},{at:.5,lane:'cameraSpeed',value:1.5}]}
  assert.deepEqual(lens(varied,.31),lens(varied,.49))
  for(const d of [scene,varied,{...varied,ease:80}])for(const cut of [.1,.25,.4,.7,.91]){
    const next=splitMove(d,cut)
    const merged=mergeMove(next,cut)
    assert.ok(validDesign(next)&&validDesign(merged))
    for(let i=0;i<1200;i++){
      const a=lens(d,i/1200),b=lens(next,i/1200)
      const c=lens(merged,i/1200)
      close(a.x,c.x)
      close(a.span,c.span)
      for(const k of ['x','y','span','cos','sin'] as const)close(a[k],b[k])
    }
  }
})
test('editable HTML and Mac import preserve poses and reject invalid intervals or offsets',()=>{
  const d={...demoDesign(),sequence:[splitMove(scene,.4),scene]}
  const art=readArtwork(standaloneDocument(d,12,''))
  assert.ok(art)
  assert.deepEqual(art.design.sequence?.[0].framing,d.sequence[0].framing)
  assert.deepEqual(art.design.sequence?.[0].cuts,d.sequence[0].cuts)
  assert.deepEqual(JSON.parse(normalize(JSON.stringify(art))!).design,art.design)
  for(const patch of [{start:NaN},{start:.9},{end:1.1},{source:[1,0]},{to:{...framing.to,zoom:0}},{from:{...framing.from,x:600}}]){
    const invalid={...framing,...patch}
    assert.equal(validDesign({...scene,framing:invalid}),false)
    assert.equal(validDesign({...scene,cuts:[{lane:'move',at:.6,value:'zoom',framing:invalid}]}),false)
  }
})
