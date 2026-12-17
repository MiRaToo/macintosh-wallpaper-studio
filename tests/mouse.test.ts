import test from 'node:test'
import assert from 'node:assert/strict'
import { normalize } from '../mac/validate'
import { aspect, RATIOS, validDesign, type Ratio } from '../src/art/design'
import { readArtwork, standaloneDocument } from '../src/art/document'
import { classicSequence, demoDesign } from '../src/art/playlist'
import { compose } from '../src/art/compose'
import { MouseTake } from '../src/art/recordMouse'
import { MouseReplay, scenePoint, screenPoint, shotCamera } from '../src/art/mouseScene'
import { templatePath } from '../src/art/mouseTemplates'
import { activePath, addCue, cueAt, cueTime, cursorFrame, cursorPoint, doubleGap, enablePath, maxCues, pointerImpulse, retimeCue, setIntervalTime, slideCue, validMouse, type CursorPoint } from '../src/art/mouse'
import { activeControls, combine, keyTime, maxKeys, newRegion, overwrite, regions, removeKey, setCursorPoint, setKey, shiftKey, sliceRegion, trimRegion, validScore, type Region } from '../src/art/score'
import { keyframeExample, mouseExample } from '../src/art/example'

const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b)
function same(a:CursorPoint,b:CursorPoint){near(a.x,b.x);near(a.y,b.y)}
const A={x:10,y:30},B={x:85,y:60},C={x:48,y:15}
const path=setCursorPoint(setCursorPoint(newRegion('pointer',2,8),2,A),8,B)
const demo=demoDesign()
const eventTimes=(r:Region)=>r.mouse!.events.map(e=>[cueTime(r,e),cueTime(r,e,true)])

test('legacy pointer modes are still live-only until a path is enabled',()=>{
  const old=regions(demo.sequence!,undefined,'pointer')[0]
  assert.equal(validMouse(old),true)
  assert.equal(cursorFrame(old,4),undefined)
  assert.equal(activeControls({pointer:[old]},4).pointer,'operate')
  const next=enablePath(old)
  assert.equal(activePath(next),true)
  assert.equal(activePath(old),false)
  assert.equal(cursorFrame({...next,mouse:{events:[],hidden:true}},4),undefined)
  assert.equal(cursorFrame(next,next.end),undefined)
  assert.equal(cursorFrame(next,-.01),undefined)
})

test('position keys interpolate screen percentages and can hold at a destination while the response changes',()=>{
  same(cursorPoint(path,2),A)
  same(cursorPoint(path,5),{x:47.5,y:45})
  same(cursorPoint(path,8),B)
  const route=setCursorPoint(setCursorPoint(path,3,C),5,B)
  same(cursorPoint(route,2.5),{x:29,y:22.5})
  same(cursorPoint(route,6),B)
  const keyed=setKey(route,4,'scatter')
  same(keyed.keys[2].point!,cursorPoint(route,4))
  assert.equal(activeControls({pointer:[keyed]},3.99).pointer,'ripple')
  assert.equal(activeControls({pointer:[keyed]},4).pointer,'scatter')
  const moved=shiftKey(route,1,3.5)
  same(cursorPoint(moved,3.5),C)
  assert.deepEqual(setCursorPoint(moved,3.5,{x:180,y:-15}).keys[1].point,{x:100,y:0})
})

test('changing a click time does not move position keys, and seeking restores both presses of a double click',()=>{
  const withClick=addCue(path,3.35,'click')!
  const moved=retimeCue(withClick,0,4.82)
  assert.deepEqual(moved.keys,path.keys)
  assert.equal(cueAt(moved,3.35),-1)
  assert.equal(cueAt(moved,4.82),0)
  const both=addCue(moved,6.04,'double')!
  const second=6.04+doubleGap(both,1)
  for(const t of [4.82,6.04,second,4.82]){
    const frame=cursorFrame(both,t)!
    assert.ok(frame.down)
    near(frame.age,0)
    same(frame.hit!,cursorPoint(path,t))
    assert.equal(cursorFrame(both,t-.01)!.down,false)
    assert.equal(cursorFrame(both,t+.11)!.down,false)
  }
  same(cursorFrame(both,5.18)!.hit!,cursorPoint(path,4.82))
  assert.equal(cursorFrame(both,2.1)!.hit,undefined)
  assert.equal(addCue(both,4.82,'double')!.mouse!.events.length,2)
})

test('a drag has two independent edges and can move as one interval without hitting the next action',()=>{
  const drag=addCue(addCue(setCursorPoint(path,4,C),2.5,'drag')!,7.5,'click')!
  assert.deepEqual(eventTimes(drag),[[2.5,4],[7.5,7.5]])
  assert.equal(addCue(drag,3.5,'click'),undefined)
  const trimmed=retimeCue(retimeCue(drag,0,5.5,true),0,3)
  assert.deepEqual(eventTimes(trimmed),[[3,5.5],[7.5,7.5]])
  assert.equal(cursorFrame(trimmed,2.99)!.down,false)
  assert.equal(cursorFrame(trimmed,5.49)!.down,true)
  assert.equal(cursorFrame(trimmed,5.5)!.down,false)
  same(cursorFrame(trimmed,5.5)!.hit!,cursorPoint(trimmed,5.5))
  const shifted=slideCue(trimmed,0,5)
  const [press,lift]=eventTimes(shifted)[0]
  near(lift-press,2.5)
  assert.ok(lift<7.5)
  assert.ok(validMouse(shifted))
  assert.equal(cueAt(shifted,lift),0)
})

test('splits, overlaps, joins and stretching retain positions, relative timing and partial easing',()=>{
  const r=addCue(addCue({...path,ease:90},2.75,'click')!,3.5,'drag')!
  const left=sliceRegion(r,2,4.1),right=sliceRegion(r,4.1,8)
  const joined=combine(left,right)
  const kept=overwrite([r],undefined,newRegion('pointer',3.2,5.9))
  assert.equal(kept.length,3)
  for(const region of [left,right,joined,kept[0],kept[2]]){
    assert.equal(validMouse(region),true)
    for(let t=region.start;t<region.end;t+=.037)same(cursorPoint(region,t),cursorPoint(r,t))
  }
  assert.deepEqual(eventTimes(joined),eventTimes(r))
  const stretched=trimRegion(joined,'length',24,52)
  near(eventTimes(stretched)[0][0],5)
  near(eventTimes(stretched)[1][0],8)
  same(cursorPoint(stretched,10),cursorPoint(r,4))
  const shifted=trimRegion(stretched,'move',26,52)
  near(eventTimes(shifted)[0][0],29)
  assert.equal(cursorFrame(shifted,33.5)!.down,true)
  assert.equal(validScore({pointer:[shifted]},52),true)
})

test('projected scene actions hit the same targets in moving, square and portrait frames, including backwards seeks',()=>{
  for(const ratio of Object.keys(RATIOS) as Ratio[]){
    const frames=classicSequence(ratio),list=regions(frames,undefined,'pointer')
    const plans=list.map((r,i)=>templatePath(frames,undefined,r,i*20+10,'scene')!)
    const score={pointer:plans},replay=new MouseReplay()
    assert.ok(validScore(score,120),ratio)
    for(const [i,d] of frames.entries()){
      const plane=compose(d),a=aspect(ratio),start=i*20
      const cam=shotCamera(frames,score,d,start,start+12,plane,a)
      const p=screenPoint(plane,cam,a,[91,82])
      assert.deepEqual(scenePoint(plane,cam,p.x/100-.5,(p.y/100-.5)/a).point,[91,82])
      assert.ok(replay.prepare(frames,score,i))
      const after=replay.sample(plane,start+17)!
      assert.ok(after,d.layout)
      assert.equal(after.down,false)
      if(d.layout==='control'){
        assert.deepEqual(after.start,[77,95])
        assert.deepEqual(after.point,[77,55])
      }
      if(d.layout==='desktop'){
        assert.equal(after.target?.id,'folder')
        assert.deepEqual(after.point,[160,117])
      }
      if(d.layout==='write')assert.ok(after.point[0]>after.start[0]+50)
      if(d.layout==='time')assert.equal(after.alternate,true)
      if(d.layout==='paint'){
        assert.ok(after.ink!.data.some(b=>b))
        assert.ok(after.ink!.data[after.ink!.index(97,101)])
      }
      const first=cueTime(plans[i],plans[i].mouse!.events[0])
      assert.equal(replay.sample(plane,first-.01),undefined)
      assert.ok(replay.sample(plane,first)!.down)
      assert.deepEqual(replay.sample(plane,start+17),after)
      assert.ok(replay.sample(plane,first+.05)!.down)
    }
  }
})

test('scene templates honor the global camera and leave both tails of a crossing interaction intact',()=>{
  const {sequence,score}=keyframeExample('16:9')
  const old=score.pointer![0]
  const r=templatePath(sequence,score,old,24,'scene')!
  assert.deepEqual([r.start,r.end],[12,30])
  const pointer=overwrite([old],undefined,r)
  assert.deepEqual(pointer.map(k=>[k.start,k.end]),[[0,12],[12,30],[30,60]])
  const replay=new MouseReplay(),plane=compose(sequence[1])
  assert.ok(replay.prepare(sequence,{...score,pointer},1))
  const drag=replay.sample(plane,27)!
  assert.deepEqual(drag.start,[71,76])
  assert.deepEqual(drag.point,[153,49])
  const click=templatePath(sequence,score,old,3,'click')!
  const stamp=cueTime(click,click.mouse!.events[0])
  same(cursorFrame(click,stamp)!,click.keys.at(-1)!.point!)
})

test('recording keeps pauses, exact down/up times and corners, and caps dense freehand input',()=>{
  const rec=new MouseTake(path,2.25)
  rec.add(0,A,'move')
  rec.add(.5,A,'down')
  rec.add(.56,A,'up')
  rec.add(1,A,'down')
  for(let i=1;i<2500;i++)rec.add(1+.001*i,{x:10+i*.02,y:50+35*Math.sin(i*.07)},'move')
  rec.add(3.5,C,'up')
  rec.add(3.7,B,'move')
  const result=rec.finish(4)!
  assert.ok(validMouse(result))
  assert.equal(result.start,2.25)
  assert.equal(result.end,6.25)
  assert.ok(result.keys.length<=maxKeys)
  assert.deepEqual(result.mouse!.events,[{at:.125,type:'click'},{at:.25,type:'drag',end:.875}])
  same(cursorPoint(result,3),A)
  same(cursorPoint(result,5.75),C)
  same(cursorPoint(result,6.25),B)
  assert.ok(result.keys.some(k=>keyTime(result,k)===3.25))
  assert.equal(new MouseTake(path,2).finish(3),undefined)
})

test('HTML round trips and the screensaver validator preserve timed interactions and reject malformed paths',()=>{
  const r=addCue(addCue(path,3,'click')!,4,'drag')!
  const program={...demo,score:{pointer:[r]}}
  const file=readArtwork(standaloneDocument(program,2,''))!
  assert.deepEqual(file.design.score,program.score)
  assert.deepEqual(JSON.parse(normalize(JSON.stringify(file))!).design.score,program.score)
  const damaged=[null,{}, {events:[null]}, {events:[],size:2},{events:[],hidden:'yes'}, {events:[],feedback:1},
    {events:[{at:.4,type:'exec'}]}, {events:[{at:-.4,type:'click'}]},{events:[{at:1,type:'double'}]},
    {events:[{at:.4,type:'drag',end:.4}]},{events:[{at:.4,type:'drag',end:1.1}]},
    {events:[{at:.4,type:'drag',end:.7},{at:.6,type:'click'}]},
    {events:Array.from({length:maxCues+1},(_,i)=>({at:i/(maxCues+1),type:'click'}))}]
  for(const mouse of damaged){
    const bad={...program,score:{pointer:[{...r,mouse}]}}
    assert.equal(validDesign(bad),false)
    assert.equal(normalize(JSON.stringify({design:bad,elapsed:2})),null)
  }
  for(const point of [{x:-1,y:10},{x:0,y:101},null,undefined,{x:NaN,y:70}]){
    assert.equal(validDesign({...program,score:{pointer:[{...r,keys:[{...r.keys[0],point},r.keys[1]]}]}}),false)
  }
})

test('fullscreen resizing retains the original scene target and projects the pointer back onto it',()=>{
  const frames=classicSequence('16:9'),list=regions(frames,undefined,'pointer')
  const pointer=list.map((r,i)=>templatePath(frames,undefined,r,i*20+10,'scene')!)
  const replay=new MouseReplay()
  for(const [i,r] of pointer.entries()){
    const d=frames[i],score={pointer}
    replay.prepare(frames,score,i)
    const events=r.mouse!.events
    const t=cueTime(r,events[events.length-1])
    const expected=replay.sample(compose(d),t)!.start
    for(const ratio of [16/10,4/3,1,9/16]){
      const plane=compose(d,undefined,0,ratio)
      const cam=shotCamera(frames,score,d,i*20,t,plane,ratio)
      const shown=replay.fit(cursorFrame(r,t)!,plane,t,ratio,cam,false)
      const position=scenePoint(plane,cam,shown.x/100-.5,(shown.y/100-.5)/ratio)
      assert.deepEqual(position.point,expected)
      assert.deepEqual(replay.sample(plane,t)!.start,expected)
      same(shown,shown.hit!)
    }
  }
})

test('moving a held endpoint keeps its delayed click on target unless moving just one key',()=>{
  const r=mouseExample().score!.pointer![0]
  const press=cueTime(r,r.mouse!.events[0])
  const moved=setCursorPoint(r,r.end,C,true)
  same(cursorPoint(moved,press),C)
  same(cursorPoint(moved,keyTime(moved,moved.keys[1])),C)
  const shifted=setCursorPoint(moved,press,A,true)
  assert.equal(shifted.keys.length,r.keys.length)
  same(cursorPoint(shifted,r.end),A)
  const separate=setCursorPoint(shifted,r.end,B)
  same(cursorPoint(separate,3.5),A)
  same(cursorPoint(separate,r.end),B)
  assert.deepEqual(eventTimes(separate),eventTimes(r))
})

test('moving fields, click feedback and live input can be tuned without changing button state',()=>{
  const r={...path,mouse:{events:[],strength:50,trail:true,feedback:false}}
  assert.equal(pointerImpulse(r,2,cursorFrame(r,2)),undefined)
  const travel=pointerImpulse(r,5,cursorFrame(r,5))!
  assert.ok(travel.power>0&&travel.power<=.5)
  const scheduled=addCue(r,4.7,'click')!
  const frame=cursorFrame(scheduled,4.72)!
  assert.ok(frame.down&&!frame.feedback)
  const impulse=pointerImpulse(scheduled,4.72,frame)!
  same({x:100*impulse.x,y:100*impulse.y},cursorPoint(scheduled,4.7))
  near(impulse.power,.5)
  const live={x:.55,y:.2,age:0,power:.6}
  near(pointerImpulse(scheduled,4.72,frame,live)!.power,.3)
  assert.ok(!validMouse({...r,mouse:{...r.mouse,strength:201}}))
})

test('custom double-click timing survives cutting through the space between presses',()=>{
  const pair=setIntervalTime(addCue(path,4,'double')!,0,.35)
  near(doubleGap(pair,0),.35)
  assert.equal(cursorFrame(pair,4.2)!.down,false)
  assert.equal(cursorFrame(pair,4.35)!.down,true)
  const left=sliceRegion(pair,2,4.2),right=sliceRegion(pair,4.2,8)
  assert.equal(left.mouse!.events[0].type,'click')
  assert.equal(right.mouse!.events[0].type,'click')
  near(cueTime(right,right.mouse!.events[0]),4.35)
  assert.equal(validMouse({...path,mouse:{events:[{at:.2,type:'double',interval:-.1}]}}),false)
})

test('switching reactions on an eased path does not introduce a second acceleration',()=>{
  const original={...path,ease:85}
  const split=setKey(original,3.9,'scatter')
  const restored=removeKey(split,1)
  for(let t=2;t<8;t+=.013){
    same(cursorPoint(original,t),cursorPoint(split,t))
    same(cursorPoint(original,t),cursorPoint(restored,t))
  }
})
