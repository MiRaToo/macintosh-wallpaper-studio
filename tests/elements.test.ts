import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Bitmap, fitGlyph } from '../src/art/bitmap'
import {
  activeIds,addToPosition,aspect,elementOptions,LAYOUTS,PRESETS,preset,randomDesign,RATIOS,
  removeFromPosition,selectedIcons,substitute,usedDesign,validDesign,type Design,type Layout,type Ratio,
} from '../src/art/design'
import { camera } from '../src/art/camera'
import { compose,hit,patternKey } from '../src/art/compose'
import { BUILT_INS, type PixelIcon } from '../src/art/icons'
import { readArtwork, standaloneDocument } from '../src/art/document'

const now=new Date('2026-01-02T09:41:08Z')
const designs=PRESETS.map((_,i)=>preset(i))
const custom:PixelIcon={id:'slot-test',group:'自制',name:'测试图案',
  glyph:new Bitmap(26,30).rect(0,0,26,30).rect(6,6,14,18).line(0,0,25,29).glyph()}
const opts=(d:Design)=>elementOptions(d.layout,activeIds(d).length)
const changed=(a:Uint8Array,b:Uint8Array)=>a.length!==b.length || a.some((bit,i)=>bit!==b[i])

test('preset filters report precisely the rooms that actually have space',()=>{
  const names=(test:(d:Design)=>boolean)=>designs.filter(test).map(d=>PRESETS[d.preset].name)
  assert.deepEqual(names(d=>opts(d).free),['经典图标','像素花园','月夜漫游','音乐时光','好时光','工作日','居中笑脸','空白画布'])
  assert.deepEqual(names(d=>opts(d).canAdd && !opts(d).free),['心动瞬间','小小世界','像素文稿'])
  assert.deepEqual(names(d=>!opts(d).canAdd),['你好，Mac','复古时钟','创意画板','控制面板','初代桌面','几何纹样','一键三连'])
  assert.deepEqual(names(d=>!!opts(d).field),['你好，Mac','像素文稿','初代桌面'])
  assert.deepEqual(designs.filter(d=>opts(d).canAdd && !opts(d).free).map(d=>opts(d).remaining),[1,2,1])
  assert.deepEqual(designs.filter(d=>!opts(d).canAdd).map(d=>opts(d).limit),[2,2,6,3,5,4,3])
})

test('every listed icon on all presets exists on the sheet, can be clicked, and changes pixels on replacement',()=>{
  for(const d of designs){
    const plane=compose(d,now)
    assert.deepEqual(activeIds(d),d.ids)
    assert.deepEqual(new Set(plane.placements!.map(p=>p.id)),new Set(d.ids))
    for(const id of d.ids) {
      const p=plane.placements!.find(p=>p.id===id)!
      assert.equal(hit(plane,p.left+(p.w-plane.map.width)/2,p.top+(p.h-plane.map.height)/2)?.id,id)
      const next={...d,...substitute(d,id,custom.id),custom:[custom]}
      assert.ok(validDesign(next))
      const result=compose(next,now)
      assert.ok(changed(plane.map.data,result.map.data),d.layout+'/'+id)
      assert.equal(result.placements!.filter(p=>p.id===custom.id).length,plane.placements!.filter(p=>p.id===id).length)
      if(!opts(d).canAdd)assert.equal(removeFromPosition(d,id),undefined)
    }
  }
})

test('filling a vacancy appends exactly one icon, preserves the subject and stops at the real limit',()=>{
  for(const initial of designs.filter(d=>!opts(d).free)){
    let d=initial
    const additions=['camera','game']
    assert.equal(addToPosition(d,d.ids[0]),undefined)
    while(opts(d).canAdd) {
      const id=additions.shift()!
      const patch=addToPosition(d,id)
      assert.ok(patch)
      const next={...d,...patch}
      assert.deepEqual(next.ids,[...d.ids,id])
      assert.ok(validDesign(next))
      assert.equal(opts(next).remaining,opts(d).remaining-1)
      assert.ok(changed(compose(d,now).map.data,compose(next,now).map.data))
      assert.deepEqual({...next,...removeFromPosition(next,id)}.ids,d.ids)
      if(next.layout==='focus') assert.equal(removeFromPosition(next,next.ids[0]),undefined)
      d=next
    }
    assert.equal(addToPosition(d,'cat'),undefined)
    assert.equal(d.ids.length,opts(d).limit)
    // All positions, including the last one added, must be in frame at t=0.
    for(const ratio of Object.keys(RATIOS) as Ratio[]) {
      const design={...d,ratio}, a=aspect(ratio), plane=compose(design,now)
      const c=camera(design,plane,0,a)
      for(const p of plane.placements!){
        const x=p.left+(p.w-plane.map.width)/2-c.x, y=p.top+(p.h-plane.map.height)/2-c.y
        const u=x*c.cos-y*c.sin, v=(x*c.sin+y*c.cos)*c.squash
        const span=c.span-v*c.tilt
        assert.ok(Math.abs(u/span)<.5 && Math.abs(v/span)*a<.5,[d.layout,ratio,p.id].join('/'))
        assert.equal(hit(plane,x+c.x,y+c.y)?.id,p.id)
      }
    }
  }
})

test('layout changes retain unused wall icons locally and never serialize hidden content',()=>{
  const wall={...preset(0),ids:[...preset(0).ids,custom.id],custom:[custom]}
  const layout:Layout='focus'
  const first={...wall,layout}
  const removed={...first,...removeFromPosition(first,'folder')}
  assert.equal(activeIds(removed).length,6)
  assert.deepEqual(activeIds(removed),activeIds(first).filter(id=>id!=='folder'))
  assert.equal(opts(removed).remaining,1)
  const filled={...removed,...addToPosition(removed,'dog')}
  assert.ok(validDesign(filled))
  assert.equal(activeIds(filled).at(-1),'dog')
  assert.equal(new Set(filled.ids).size,wall.ids.length-1)
  const next={...filled,...substitute(filled,'pointer','command')}
  assert.ok(validDesign(next))
  assert.equal(activeIds(next).includes('command'),true)
  assert.ok(next.ids.includes('pointer'))
  assert.equal(activeIds({...next,layout:'grid',positionCount:undefined}).length,wall.ids.length-1)
  for(const move of ['tour','wander'] as const){
    const d={...removed,move}
    const page=standaloneDocument(d,0,'')
    assert.ok(!page.includes(custom.id) && !page.includes('positionCount'))
    const loaded=readArtwork(page)!.design
    assert.deepEqual(loaded,{...usedDesign(d),text:move==='tour'?d.text:''})
    assert.equal(patternKey(loaded,now,0),patternKey(d,now,0))
    assert.deepEqual(compose(loaded,now).map.data,compose(d,now).map.data)
  }
  for(const positionCount of [-1,0,.5,8,Infinity]) assert.equal(validDesign({...first,positionCount}),false)
})

test('every layout handles a short selection with no fake or repeated slots',()=>{
  for(const layout of Object.keys(LAYOUTS) as Layout[]){
    let d:Design={...preset(0),layout,ids:['mac']}
    if(opts(d).free)continue
    for(let i=1;i<=opts(d).limit;i++) {
      const layer=compose(d,now)
      assert.equal(layer.placements!.length,i,layout)
      assert.deepEqual(new Set(layer.placements!.map(p=>p.id)),new Set(d.ids))
      if(opts(d).canAdd)d={...d,...addToPosition(d,BUILT_INS[i].id)}
    }
  }
  const legacy=preset(14)
  legacy.ids.push('command')
  assert.equal(selectedIcons(legacy).length,4)
  assert.equal(usedDesign(legacy).ids.length,4)
  assert.deepEqual(substitute(legacy,'command','dog'),{})
})

test('free layouts still place a complete library even at minimum density',()=>{
  for(const layout of ['scatter','grid'] as const){
    const d={...preset(0),layout,ids:BUILT_INS.map(i=>i.id),density:10}
    const plane=compose(d,now)
    assert.deepEqual(new Set(plane.placements!.map(p=>p.id)),new Set(d.ids))
  }
  const twoPixels=new Bitmap(32,32).dot(0,0).dot(31,31).glyph()
  assert.ok(fitGlyph(twoPixels,9,8).some(line=>line.includes('#')))
})

test('random designs respect capacity and include all selected handmade icons',()=>{
  const own=Array.from({length:8},(_,i)=>({...custom,id:'mine-'+i}))
  for(const count of [0,1,3,6,8]){
    const d={...preset(0),ids:['mac',...own.slice(0,count).map(i=>i.id)],custom:own}
    for(let i=0;i<30;i++) {
      const next=randomDesign(d)
      assert.ok(validDesign(next))
      assert.equal(activeIds(next).length,next.ids.length)
      assert.equal(usedDesign(next).custom.length,count)
    }
  }
})
