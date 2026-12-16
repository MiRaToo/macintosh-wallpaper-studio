import test from 'node:test'
import assert from 'node:assert/strict'
import { keyframeExample } from '../src/art/example'
import { compose } from '../src/art/compose'
import { scoreCamera } from '../src/art/camera'
import { validDesign, usedDesign, type Design } from '../src/art/design'
import { demoDesign, seekScene } from '../src/art/playlist'
import { keyTime, regions, sample, atRegion, newRegion, setKey, shiftKey, trimRegion, overwrite,
  combine, sliceRegion, fitScore, travel, activeControls, type Region, type Score } from '../src/art/score'
import { projectTime, reorder, resize } from '../src/art/timeline'
import { standaloneDocument, readArtwork } from '../src/art/document'
import { normalize } from '../mac/validate'
import { lanes } from '../src/art/tracks'

const program=demoDesign(),frames=program.sequence!
const move=setKey(setKey({...newRegion('move',12,52),ease:85},16,{x:10,y:8,zoom:160}),35,{x:28,y:-5,zoom:75})
const speed=setKey(newRegion('cameraSpeed',10,42),21,2)
const effect=setKey(newRegion('effect',18,26),23,90)
const pointer=setKey(newRegion('pointer',15,39),24,'scatter')
const score:Score={move:[move],cameraSpeed:[speed],effect:[effect],pointer:[pointer]}
function close(a:number,b:number){assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b)}
test('legacy designs keep their original scene timings until a lane is edited',()=>{
  const old:Design={...frames[0],framing:{start:.2,end:.8,from:{x:0,y:0,zoom:100},to:{x:5,y:5,zoom:90}},
    cuts:[{at:.5,lane:'effect',value:'wave'}]}
  const seq=[frames[1],old]
  assert.equal(regions(seq,undefined,'move')[1].start,24)
  assert.equal(regions(seq,undefined,'move')[1].end,36)
  assert.equal(regions(seq,undefined,'effect')[2].start,30)
  assert.equal(usedDesign({...program,sequence:seq}).score,undefined)
})
test('global seconds survive scene boundaries, different playback rates and reordering',()=>{
  for(const rate of [.25,1,2,4]){
    const elapsed=seekScene({...program,speed:rate},1,.2)
    close(projectTime(frames,elapsed,rate),24)
  }
  const reordered=reorder(frames,0,5)
  for(const lane of lanes){
    const r=score[lane]![0]
    assert.equal(atRegion(regions(reordered,score,lane),19),r)
    assert.equal(atRegion(regions(reordered,score,lane),21),r)
    assert.equal(atRegion(score[lane]!,r.end),undefined)
  }
  assert.equal(activeControls(score,19).pointer,'ripple')
  assert.equal(activeControls(score,24).pointer,'scatter')
  assert.equal(activeControls(score,40).pointer,'off')
  assert.equal(activeControls(score,40).effect,'off')
  close(sample(effect,20) as number,36)
})
test('moving, stretching and retiming preserve all keys and clamp to the project',()=>{
  for(const lane of lanes){
    const r=score[lane]![0]
    const moved=trimRegion(r,'move',70,120)
    const stretched=trimRegion(moved,'end',150,120)
    assert.equal(stretched.start,70)
    assert.equal(stretched.end,120)
    assert.deepEqual(stretched.keys,r.keys)
    assert.deepEqual(sample(stretched,keyTime(stretched,r.keys[1])),r.keys[1].value)
    const shifted=shiftKey(stretched,1,82)
    close(keyTime(shifted,shifted.keys[1]),82)
    assert.equal(shiftKey(r,0,5),r)
    assert.ok(shiftKey(r,1,r.end).keys[1].at<r.keys[2].at)
  }
})
test('overwriting the middle retains both tails including partial easing curves',()=>{
  const inserted=newRegion('move',20,30)
  const out=overwrite([move],undefined,inserted)
  assert.deepEqual(out.map(r=>[r.start,r.end]),[[12,20],[20,30],[30,52]])
  assert.ok(validDesign({...program,score:{move:out}}))
  for(let j=0;j<1200;j++){
    const t=12+j/30
    if(t>=20&&t<30)continue
    const original=sample(move,t),result=sample(atRegion(out,t)!,t)
    if(typeof original!=='object'||typeof result!=='object')assert.fail()
    close(result.zoom,original.zoom)
    close(result.x,original.x)
  }
})
test('speed ramps integrate continuously and splitting a pan retains the exact framing',()=>{
  close(travel([speed],10,42),48)
  close(travel([speed],0,50),66)
  const base=frames[0],plane=compose(base)
  const pan:Region={...move,move:'wander'}
  const a=sliceRegion(pan,12,22),b=sliceRegion(pan,22,52)
  const camera=(list:Region[],t:number)=>scoreCamera(frames,{...score,move:list},t,base,plane,1.6)
  for(let j=0;j<1200;j++){
    const t=12+j/30,ref=camera([pan],t)
    for(const r of [[a,b],[combine(a,b)]]){
      const result=camera(r,t)
      close(ref.x,result.x);close(ref.y,result.y);close(ref.span,result.span)
    }
  }
  assert.deepEqual(camera([pan],52),camera([pan],58))
})
test('shortening the whole program clips only out-of-range content and appending seeds new end clips',()=>{
  const cut=fitScore(score,[frames[0],resize(frames[1],8)],frames)!
  for(const lane of lanes)assert.ok(cut[lane]!.every(c=>c.end<=28))
  assert.equal(cut.move![0].end,28)
  const extended=fitScore(score,[...frames,frames[0]],frames)!
  assert.equal(extended.move!.at(-1)?.start,120)
  assert.equal(extended.move!.at(-1)?.end,140)
})
test('offline HTML, favorites and Mac validator retain the score, bad keys and overlaps are rejected',()=>{
  const d={...program,score}
  const art=readArtwork(standaloneDocument(d,16,''))
  assert.ok(art)
  assert.deepEqual(art.design.score,score)
  assert.deepEqual(JSON.parse(normalize(JSON.stringify(art))!).design.score,score)
  assert.deepEqual(usedDesign(d).score,score)
  for(const patch of [{move:[move,move]},{move:[{...move,start:-2}]},{pointer:[speed]},
    {cameraSpeed:[{...speed,keys:speed.keys.slice().reverse()}]},{effect:[{...effect,effect:'unknown'}]},
    {effect:[{...effect,end:121}]},{move:[setKey(move,20,{x:0,y:0,zoom:0})]},
    {move:[{...move,keys:null}]},{move:[{...move,source:[2,1]}]}, {invalid:[]}]){
    assert.equal(validDesign({...d,score:patch}),false)
  }
})

test('built-in example opens directly on a six-key shot crossing three presets',()=>{
  const sample=keyframeExample('16:10')
  assert.ok(validDesign({...program,...sample}))
  const shot=atRegion(sample.score.move!,10.8)!
  assert.equal(shot.keys.length,6)
  assert.equal(shot.start,7)
  assert.equal(shot.end,34)
})
