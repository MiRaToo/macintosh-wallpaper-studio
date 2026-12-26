import test from 'node:test'
import assert from 'node:assert/strict'
import { normalize } from '../mac/validate'
import { validDesign } from '../src/art/design'
import { keyframeExample, mouseExample } from '../src/art/example'
import { allMarks, collect, deleteSelection, placeSelection, type Batch, type Mark, type Result, type Sheet } from '../src/art/keySelection'
import { cueTime, cursorFrame, cursorPoint, doubleGap } from '../src/art/mouse'
import { atRegion, keyTime, newRegion, regions, sample, validScore, type Region, type Score } from '../src/art/score'
import { lanes } from '../src/art/tracks'

const demo=mouseExample(),frames=demo.sequence!,original=demo.score!
function sheet(score:Score):Sheet{
  return Object.fromEntries(lanes.map(lane=>[lane,regions(frames,score,lane)])) as Sheet
}
const data=sheet(original),first=data.pointer[0]
const pick=(...marks:Mark[])=>collect(data,new Set(marks))!
const near=(x:number,y:number)=>assert.ok(Math.abs(x-y)<1e-6,x+' vs '+y)
function success(result:Result,total=30):Batch{
  if('error' in result)assert.fail(result.error)
  assert.ok(validScore(result.score,total))
  if(result.marks.size)assert.equal(collect(sheet(result.score),result.marks)?.count,result.marks.size)
  return result
}
const timed=(r:Region)=>r.keys.map(k=>Number(keyTime(r,k).toFixed(6)))

test('copy A → B, dwell and click as one repeatable selection without touching the original',()=>{
  const selection=pick(...allMarks(first))
  assert.equal(selection.count,4)
  const before=JSON.stringify(original)
  const copy=success(placeSelection(data,original,selection,30,10,'paste'))
  const path=copy.score.pointer![2]
  assert.deepEqual(timed(path),[10,13.5,15])
  near(cueTime(path,path.mouse!.events[0]),13.75)
  for(const t of [0,1.83,3.5,3.749,3.751,4.5]){
    assert.deepEqual(cursorFrame(path,t+10)?.down,cursorFrame(first,t)?.down)
    near(cursorPoint(path,t+10).x,cursorPoint(first,t).x)
  }
  assert.notEqual(path.keys[0],first.keys[0])
  assert.equal(JSON.stringify(original),before)
  const another=success(placeSelection(sheet(copy.score),copy.score,selection,30,25,'paste'))
  assert.deepEqual(timed(another.score.pointer!.at(-1)!),[25,28.5,30])
  assert.equal(validDesign({...demo,score:another.score}),true)
  assert.ok(normalize(JSON.stringify({design:{...demo,score:another.score},elapsed:0})))
})

test('retime part of a clip without shifting its unselected keys, then delete only that selection',()=>{
  const r=data.pointer[1],items=pick(r.keys[2],r.keys[3],r.mouse!.events[0])
  const moved=success(placeSelection(data,original,items,30,items.start+.08,'move'))
  const path=moved.score.pointer![1],cue=path.mouse!.events[0]
  for(let i=0;i<r.keys.length;i++)
    near(keyTime(path,path.keys[i]),keyTime(r,r.keys[i])+([2,3].includes(i)?.08:0))
  assert.deepEqual(cue.type,'drag')
  for(const up of [true,false])near(cueTime(path,cue,up),cueTime(r,r.mouse!.events[0],up)+.08)
  const next=sheet(moved.score)
  const deleted=success(deleteSelection(next,moved.score,collect(next,moved.marks)!))
  assert.equal(deleted.score.pointer![1].keys.length,r.keys.length-2)
  assert.equal(deleted.score.pointer![1].mouse!.events.length,0)
  assert.equal(deleted.score.pointer![2],data.pointer[2])
  assert.ok('error' in deleteSelection(data,original,pick(first.keys[0])))
})

test('copy a partial gesture into a different preset with the click after its last selected key',()=>{
  const selection=pick(first.keys[0],first.keys[1],first.mouse!.events[0])
  const output=success(placeSelection(data,original,selection,30,11,'paste'))
  const r=atRegion(output.score.pointer!,11)!
  assert.equal(r.mouse!.events[0].type,'click')
  near(cueTime(r,r.mouse!.events[0]),14.75)
  assert.deepEqual(cursorPoint(r,14.75),first.keys[1].point)
  assert.equal(cursorFrame(r,14.76)!.down,true)
  assert.equal(output.marks.size,3)
})

test('move a full region across a cut, leaving a gap and retaining both tails of overlapped clips',()=>{
  const moved=success(placeSelection(data,original,pick(...allMarks(first)),30,12,'move'))
  const list=moved.score.pointer!
  assert.equal(atRegion(list,1),undefined)
  assert.deepEqual(list.slice(1,4).map(r=>[r.start,r.end]),[[10,12],[12,17],[17,20]])
  assert.deepEqual(timed(list[2]),[12,15.5,17])
  const next=sheet(moved.score)
  const back=success(placeSelection(next,moved.score,collect(next,moved.marks)!,30,0,'move'))
  assert.deepEqual(timed(back.score.pointer![0]),[0,3.5,5])
})

test('all four tracks share a time origin and scale, including multiple source regions and partial easing',()=>{
  const {score}=keyframeExample('16:9')
  const full=sheet(score)
  const set=new Set<Mark>([...full.move[1].keys.slice(0,3),full.cameraSpeed[0].keys[1],...full.effect[0].keys,full.pointer[0].keys[2]])
  const selection=collect(full,set)!
  assert.deepEqual([selection.start,selection.end,selection.count],[7,16,9])
  const copy=success(placeSelection(full,score,selection,60,42,'paste',2),60)
  const list=copy.score
  const lens=atRegion(list.move!,42)!
  assert.equal(lens.move,'fixed')
  assert.equal(lens.ease,80)
  assert.deepEqual(timed(lens),[42,49.56,54.42])
  assert.equal(sample(list.cameraSpeed![0],46),1.6)
  assert.equal(sample(list.pointer![0],52),'operate')
  const fx=atRegion(list.effect!,44)!
  assert.equal(fx.effect,'wave')
  assert.deepEqual(timed(fx),[44,47.52,50.72,60])
  assert.equal(copy.marks.size,9)
  const next=sheet(copy.score)
  const moved=success(placeSelection(next,list,collect(next,copy.marks)!,60,40,'move'),60)
  assert.equal(collect(sheet(moved.score),moved.marks)?.count,9)
})

test('drag intervals and double-click gaps survive fitting to another shot',()=>{
  const r:Region={...first,mouse:{events:[{at:.1,type:'double',interval:.22},{at:.3,type:'drag',end:.82}]}}
  const score={pointer:[r]},base=sheet(score)
  const selection=collect(base,new Set(allMarks(r)))!
  const scaled=success(placeSelection(base,score,selection,30,28,'paste',.4))
  const result=scaled.score.pointer![1]
  near(doubleGap(result,0),.088)
  near(cueTime(result,result.mouse!.events[1]),28.6)
  near(cueTime(result,result.mouse!.events[1],true),29.64)
  assert.ok('error' in placeSelection(base,score,selection,30,28,'paste'))
})

test('pasting one point in a gap builds an editable segment and does not touch unrelated tracks',()=>{
  const target:Score={pointer:[],effect:[]}
  const pasted=success(placeSelection(sheet(target),target,pick(first.keys[1]),30,2,'paste'))
  const r=pasted.score.pointer![0]
  assert.deepEqual(cursorPoint(r,2),first.keys[1].point)
  assert.equal(pasted.score.move,undefined)
  assert.deepEqual(pasted.score.effect,[])
})

test('pasting a group is atomic on mouse conflicts and key limits',()=>{
  const effects=newRegion('effect',0,5)
  const score={effect:[effects],pointer:original.pointer}
  const base=sheet(score)
  const s=collect(base,new Set([...effects.keys,first.mouse!.events[0]]))!
  assert.ok('error' in placeSelection(base,score,s,30,4,'paste'))
  assert.deepEqual(score.effect,[effects])
  const crowded={...newRegion('cameraSpeed',0,30),keys:Array.from({length:128},(_,i)=>({at:i/127,value:1}))}
  const full={cameraSpeed:[crowded]}
  assert.ok('error' in placeSelection(sheet(full),full,pick(data.cameraSpeed[0].keys[0]),30,10,'paste'))
  assert.equal(crowded.keys.length,128)
})

test('copy several adjoining gestures including recorded drags without confusing a shared boundary',()=>{
  const group=pick(...data.pointer.slice(0,3).flatMap(allMarks))
  const result=success(placeSelection(data,original,group,30,15,'paste'))
  assert.equal(result.marks.size,group.count)
  const full=sheet(result.score)
  const copied=collect(full,result.marks)!
  assert.equal(copied.parts.length,3)
  assert.deepEqual(copied.parts.map(p=>p.start),[15,20,25])
  assert.ok(copied.parts.every(p=>p.whole))
})

test('an overwrite that splits an earlier paste keeps the whole group selected for a second drag',()=>{
  const r=data.pointer
  const packet=pick(r[1].keys.at(-1)!,r[2].mouse!.events[0],r[3].keys[1],r[3].keys.at(-1)!)
  const result=success(placeSelection(data,original,packet,30,12.2,'move'))
  const next=sheet(result.score)
  const rebound=collect(next,result.marks)!
  near(rebound.start,12.2)
  assert.equal(rebound.count,4)
  const moved=success(placeSelection(next,result.score,rebound,30,12.3,'move'))
  assert.equal(moved.marks.size,4)
})

test('two selected boundary poses at the same time remain distinct inside a single destination',()=>{
  const a=first.keys.at(-1)!,b=data.pointer[1].keys[0]
  const target={pointer:[newRegion('pointer',0,30)]}
  const result=success(placeSelection(sheet(target),target,pick(a,b),30,8,'paste'))
  const [left,right]=result.score.pointer!
  near(left.end,right.start)
  assert.deepEqual(left.keys.at(-1)!.point,a.point)
  assert.deepEqual(right.keys[0].point,b.point)
  assert.equal(result.marks.size,2)
})
