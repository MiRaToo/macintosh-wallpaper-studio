import { test } from 'node:test'
import assert from 'node:assert/strict'
import { boardDimensions, camera, frameCorners, homeView, pointOnPlane, topCamera, zoomView } from '../src/art/camera'
import { compose, hit } from '../src/art/compose'
import { activeIds, aspect, elementOptions, LAYOUTS, preset, PRESETS, RATIOS, type Layout, type Ratio } from '../src/art/design'

const now=new Date('2026-01-02T09:41:08Z')
const art=PRESETS.map((_,i)=>preset(i))
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<.000001,a+' != '+b)

test('anchored editing zoom stays within limits and never moves the point beneath the cursor',()=>{
  for(const requested of [-.8,.8,1.5,2.5,7]){
    const initial={zoom:1.5,panX:-31,panY:59}
    const next=zoomView(initial,requested,-13,37)
    assert.ok(next.zoom>=.5 && next.zoom<=4)
    close(next.panX-13*initial.zoom/next.zoom,initial.panX-13)
    close(next.panY+37*initial.zoom/next.zoom,initial.panY+37)
  }
})

test('orthographic editing uses square cells with no rotation, perspective or mutation of the output camera',()=>{
  for(const d of art){
    const original=JSON.stringify(d)
    const sheet=compose(d,now)
    const ratio=aspect(d.ratio)
    const frame=camera(d,sheet,7.3,ratio)
    const base=topCamera(d.layout,sheet,frame,2,homeView,ratio)
    const zoom=topCamera(d.layout,sheet,frame,2,{zoom:2,panX:5,panY:-7},ratio)
    assert.equal(zoom.cos,1);assert.equal(zoom.sin,0);assert.equal(zoom.tilt,0);assert.equal(zoom.squash,1)
    close(base.span/2,zoom.span);close(zoom.x,base.x+5);close(zoom.y,base.y-7)
    for(const x of [-.4,.3])for(const y of [-.35,.03]){
      const pt=pointOnPlane(zoom,x,y)
      close(pt.x,x*zoom.span);close(pt.y,y*zoom.span)
    }
    assert.equal(original,JSON.stringify(d))
    assert.deepEqual(camera(d,sheet,7.3,ratio),frame)
  }
})

test('the tilted guide fits every paper ratio, and maps precisely back to the four exported corners',()=>{
  for(const initial of art){
    const sheet=compose(initial,now)
    for(const ratio of Object.keys(RATIOS) as Ratio[]){
      const d={...initial,ratio},out=aspect(ratio)
      for(const workspace of [1.33,1.96]){
        const frame=camera(d,sheet,0,out)
        const view=topCamera(d.layout,sheet,frame,workspace,{...homeView,guide:true},out)
        const corners=frameCorners(frame,out,view,workspace)
        for(const [i,[x,y]] of corners.entries()){
          assert.ok(x>=0 && x<=1 && y>=0 && y<=1,[d.layout,ratio,i,x,y].join(' '))
          const p=pointOnPlane(view,x-.5,(y-.5)/workspace)
          const expected=pointOnPlane(frame,i===0||i===3?-.5:.5,(i<2?-.5:.5)/out)
          close(p.x+view.x,expected.x+frame.x)
          close(p.y+view.y,expected.y+frame.y)
        }
      }
    }
  }
})

test('the entire top panel, including the next empty position, is clickable at default zoom',()=>{
  for(const initial of art){
    if(elementOptions(initial.layout,initial.ids.length).free)continue
    for(const ratio of Object.keys(RATIOS) as Ratio[]){
      const d={...initial,ratio},out=aspect(ratio),sheet=compose(d,now)
      const frame=camera(d,sheet,0,out)
      const [w,h]=boardDimensions(d.layout,sheet.span)
      const view=topCamera(d.layout,sheet,frame,w/h,homeView,out)
      for(const p of sheet.placements!){
        const x=p.left+(p.w-sheet.map.width)/2
        const y=p.top+(p.h-sheet.map.height)/2
        const u=(x-view.x)/view.span,v=(y-view.y)/view.span
        assert.ok(Math.abs(u)<.5 && Math.abs(v)*w/h<.5,d.layout+' '+p.id)
        const pt=pointOnPlane(view,u,v)
        assert.equal(hit(sheet,pt.x+view.x,pt.y+view.y)!.id,p.id)
      }
      const opt=elementOptions(d.layout,activeIds(d).length)
      assert.equal(!!sheet.vacancy,opt.canAdd)
      if(sheet.vacancy){
        assert.ok(Math.abs(sheet.vacancy.x)<w/2 && Math.abs(sheet.vacancy.y)<h/2)
        assert.equal(hit(sheet,sheet.vacancy.x,sheet.vacancy.y),undefined)
      }
    }
  }
})

test('add buttons correspond to real empty locations even after manually changing layouts',()=>{
  const pool=preset(0)
  for(const layout of Object.keys(LAYOUTS) as Layout[]){
    const {free,limit}=elementOptions(layout,0)
    if(free)continue
    for(let i=1;i<=limit;i++){
      const d={...pool,layout,ids:pool.ids.slice(0,i)}
      const {vacancy}=compose(d,now)
      assert.equal(!!vacancy,i<limit,layout)
      if(vacancy){
        const next=compose({...d,ids:pool.ids.slice(0,i+1)},now)
        const added=next.placements!.find(p=>p.id===pool.ids[i])!
        assert.ok(added)
        const x=added.left+(added.w-next.map.width)/2,y=added.top+(added.h-next.map.height)/2
        assert.ok(Math.hypot(x-vacancy.x,y-vacancy.y)<6,layout+'/'+i)
      }
    }
  }
})
