import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Bitmap, fitGlyph } from '../src/art/bitmap'
import { BUILT_INS, type PixelIcon } from '../src/art/icons'
import { PRESETS, RATIOS, MOVES, aspect, preset, period, dimensions, randomDesign, substitute, validDesign, type Design, type Move, type Ratio } from '../src/art/design'
import { compose, hit, patternKey, type Plane } from '../src/art/compose'
import { camera, colors, pointOnPlane } from '../src/art/camera'
import { centerGlyph, quantize, stroke, trimGlyph } from '../src/art/ink'

const now=new Date('2026-01-02T09:41:08Z')
const own:PixelIcon={id:'user-art',name:'自绘',group:'自制',glyph:new Bitmap(32,32).rect(0,0,32,32).line(0,0,31,31).glyph()}
const allRatios=Object.keys(RATIOS) as Ratio[]
const designs=PRESETS.map((_,n)=>preset(n))

test('all built-in drawings are unique editable one-bit sprites',()=>{
  assert.equal(new Set(BUILT_INS.map(i=>i.id)).size,BUILT_INS.length)
  assert.equal(new Set(BUILT_INS.map(i=>i.glyph.join('|'))).size,BUILT_INS.length)
  for(const {id,glyph:g} of BUILT_INS) {
    assert.ok(g.length>0 && g.length<=32 && g[0].length<=32,id)
    assert.ok(g.every(s=>s.length===g[0].length && /^[#.]+$/.test(s)),id)
    assert.ok(g.some(s=>s.includes('#')),id)
    assert.deepEqual(trimGlyph(centerGlyph(g)),g,id)
    assert.ok(fitGlyph(g,19,22).some(s=>s.includes('#')),id)
  }
})

test('the drawing grid fills a fast brush stroke and erases only requested pixels',()=>{
  const grid=centerGlyph()
  const line=stroke(grid,[0,0],[31,31],false)
  const erased=stroke(line,[6,6],[12,12],true)
  assert.equal(trimGlyph(grid).length,0)
  assert.equal(line.join('').replaceAll('.','').length,32)
  assert.equal(erased.join('').replaceAll('.','').length,25)
  assert.equal(erased[5][5],'#')
  assert.equal(erased[9][9],'.')
  assert.equal(erased[13][13],'#')
})

test('transparent backgrounds stay clear under inversion and ordered dithering',()=>{
  const data=new Uint8ClampedArray([0,0,0,0, 0,0,0,255, 255,255,255,255, 100,100,100,100])
  const image={width:4,height:1,data}
  assert.deepEqual(quantize(image,127,false,false),['.#..'])
  assert.deepEqual(quantize(image,127,true,false),['..#.'])
  assert.equal(quantize(image,255,true,true)[0][0],'.')
  const gray=new Uint8ClampedArray(4*4*4).fill(128)
  for(let i=3;i<gray.length;i+=4) gray[i]=255
  const dither=quantize({width:4,height:4,data:gray},128,false,true)
  assert.equal(dither.join('').replaceAll('.','').length,8)
})

test('only the empty canvas has no ink in its repeatable one-bit image',()=>{
  for(const d of designs){
    assert.ok(validDesign(JSON.parse(JSON.stringify(d))),d.layout)
    const a=compose(d,now), b=compose(structuredClone(d),now)
    assert.deepEqual(a.map.data,b.map.data)
    assert.deepEqual(new Set(a.map.data),new Set(d.ids.length?[0,1]:[0]))
    assert.ok(a.map.repeat)
    assert.equal(a.map.index(-1,-1),a.map.width*a.map.height-1)
  }
})

function noOverlap(plane:Plane) {
  const pixels=new Uint16Array(plane.map.data.length)
  const entries=plane.placements!
  for(let i=0;i<entries.length;i++){
    const {left,top,w,h,key}=entries[i]
    for(let y=top;y<top+h;y++)for(let x=left;x<left+w;x++){
      const p=plane.map.index(x,y)
      if(pixels[p])assert.fail(key+' overlaps '+entries[pixels[p]-1].key)
      pixels[p]=i+1
    }
  }
}

test('packing has no collisions at every supported density, even over repeat boundaries',()=>{
  for(let density=10;density<=100;density++) noOverlap(compose({...preset(0),density}))
  for(const d of designs.filter(p=>p.layout==='scatter')){
    for(const density of [10,23,60,79,100])noOverlap(compose({...d,density}))
  }
})

test('moving one copy leaves every other slot in place, including across a tile seam',()=>{
  const d=preset(0), base=compose(d)
  const first=base.placements![0]
  const dx=base.map.width-first.left-2,dy=base.map.height-first.top-2
  const moved=compose({...d,offsets:{[first.key]:[dx,dy]}})
  assert.deepEqual(base.placements!.slice(1),moved.placements!.slice(1))
  assert.deepEqual(moved.placements![0],{...first,left:first.left+dx,top:first.top+dy})
  const single={...moved,placements:[moved.placements![0]]}
  for(const k of [-1,0,1])assert.equal(hit(single,(k+.5)*base.map.width,-base.map.height/2)?.key,first.key)
  assert.equal(hit(single,0,0),undefined)
})

test('edits and replacements preserve the location, order and offsets of all instances',()=>{
  for(const n of [0,2,7]) {
    const d=preset(n), id=d.ids[2]
    d.offsets={[id+'-0']:[2,3]}
    const first=compose(d)
    const next={...d,...substitute(d,id,own.id),custom:[own]}
    assert.ok(validDesign(next))
    const second=compose(next)
    const coords=({placements}:Plane)=>placements!.map(({left,top,w,h})=>[left,top,w,h])
    assert.deepEqual(coords(first),coords(second))
    assert.equal(next.ids[2],own.id)
    assert.deepEqual(next.offsets?.[own.id+'-0'],[2,3])
    assert.ok(second.placements?.some(item=>item.id===own.id))
    assert.notDeepEqual(first.map.data,second.map.data)
  }
})

test('a newly drawn primary icon appears in the centre of a crowded classic scene',()=>{
  const d=preset(0)
  const plane=compose({...d,custom:[own],ids:[own.id,...d.ids]})
  assert.equal(hit(plane,0,0)?.id,own.id)
  noOverlap(plane)
})

test('all image and video dimensions are even and preserve orientation',()=>{
  for(const ratio of allRatios)for(const longSide of [1280,1920,2560,3840,5120]) {
    const [w,h]=dimensions(ratio,longSide)
    assert.equal(Math.max(w,h),longSide)
    assert.equal(w%2+h%2,0)
    assert.ok(Math.abs(w/h-aspect(ratio))<.004)
  }
  assert.deepEqual(dimensions('16:10',3840),[3840,2400])
  assert.deepEqual(dimensions('9:19.5',1920),[886,1920])
})

test('portrait windows have a single central panel, with continuous patterned margins',()=>{
  for(const d of designs.filter(p=>['time','hello','write','desktop','paint','control'].includes(p.layout))) {
    const wide=compose(d,now,0,16/9).map
    const tall=compose(d,now,0,9/19.5).map
    const pad=(tall.height-wide.height)/2
    assert.ok(pad>=200)
    assert.deepEqual(tall.data.subarray(pad*tall.width,(pad+wide.height)*tall.width),wide.data)
    assert.deepEqual(tall.data.subarray(0,pad*tall.width),tall.data.slice(-pad*tall.width))
    assert.notEqual(patternKey(d,now,0,16/9),patternKey(d,now,0,9/19.5))
  }
})

test('camera and spectrum close seamlessly for each animation and supported aspect ratio',()=>{
  for(const move of Object.keys(MOVES) as Move[]) for(const ratio of allRatios) {
    const d:Design={...preset(0,ratio),move,speed:1.75,spectrum:true}
    const plane=compose(d,now)
    const tick=(time:number)=>camera(d,plane,time,aspect(ratio))
    const loop=period(d),start=tick(0),end=tick(loop-1e-6)
    assert.deepEqual(start,tick(loop))
    assert.deepEqual(colors(d,0),colors(d,loop))
    const dx=end.x-start.x
    assert.ok(Math.abs(dx-Math.round(dx/plane.map.width)*plane.map.width)<.001,move)
    assert.ok(Math.abs(end.y-start.y)<.001 && Math.abs(end.sin-start.sin)<.001,move)
    assert.ok(Math.abs(end.span-start.span)<.001)
    assert.notDeepEqual(start,tick(loop*.25))
    assert.deepEqual(pointOnPlane(start,0,0),{x:0,y:0})
    if(move==='tour'){
      assert.equal(plane.stops?.length,6)
      plane.stops!.forEach((s,i)=>assert.ok(Math.abs(tick(loop*i/6).x-s.x)<.0001))
    }
  }
})

test('the clock refreshes once a minute and the welcome face blinks on its loop',()=>{
  const d=preset(3), next=new Date(now.getTime()+60000)
  assert.equal(patternKey(d,now,0),patternKey(d,new Date(now.getTime()+30000),1))
  assert.notEqual(patternKey(d,now,0),patternKey(d,next,1))
  assert.notDeepEqual(compose(d,now).map.data,compose(d,next).map.data)
  const welcome=preset(1)
  assert.notDeepEqual(compose(welcome,now).map.data,compose(welcome,now,period(welcome)/12).map.data)
  assert.deepEqual(compose(welcome,now).map.data,compose(welcome,now,period(welcome)).map.data)
})

test('randomizing retains the selected personal assets, ratio and a different palette',()=>{
  const d=preset(0,'16:10')
  d.ids.push(own.id)
  d.custom=[own]
  for(let n=0;n<50;n++){
    const next=randomDesign(d)
    assert.ok(validDesign(next))
    assert.notEqual(next.palette.name,d.palette.name)
    assert.equal(next.ratio,d.ratio)
    assert.equal(next.ids[0],own.id)
    assert.deepEqual(next.custom,d.custom)
  }
})

test('invalid or incomplete saved designs cannot break the renderer',()=>{
  const d=preset(0)
  for(const invalid of [null,false,'',{},[],42])assert.equal(validDesign(invalid),false)
  for(const partial of [
    {ratio:'3:5'},{layout:'__proto__'},{move:'fly'},{speed:0},{size:Infinity},{x:NaN},{spectrum:[]},
    {ids:[]},{ids:['toString']},{ids:['mac','mac']},{ids:[own.id]},{palette:{...d.palette,base:'red'}},
    {custom:[null]},{custom:[{...own,glyph:['x']}]},{custom:[{...own,glyph:['.']}]},
    {custom:[{...own,glyph:['##','#']}]},{custom:[{...own,id:'mac'}]},{offsets:{a:[1,1.5]}},
    {slots:{mac:null}},{slots:{mac:{template:'heart',w:1e9,h:0}}}
  ])assert.equal(validDesign({...d,...partial}),false,JSON.stringify(partial))
})

test('an offline animation round-trips only the icons and text it actually uses', async()=>{
  const {standaloneDocument,readArtwork}=await import('../src/art/document')
  const hidden={...own,id:'hidden-art',name:'not selected'}
  const design={...preset(1),text:'你好！</script> & Hello',ids:[own.id,'pointer'],custom:[own,hidden]}
  const src=standaloneDocument(design,8.625,'/* stand-alone player */')
  assert.ok(!src.includes('hidden-art'))
  assert.ok(!src.includes('你好！</script>'))
  assert.deepEqual(readArtwork(src),{design:{...design,custom:[own]},elapsed:8.625})
  assert.equal(readArtwork('<p>unrelated web page</p>'),undefined)
  assert.equal(readArtwork(src.replace('"elapsed":8.625','"elapsed":-1')),undefined)
  assert.equal(readArtwork(src.replace('"size":100','"size":null')),undefined)
  assert.equal(readArtwork(src.slice(0,src.indexOf('"elapsed"'))),undefined)
  const unused=standaloneDocument({...preset(0),text:'hidden text'},5,'')
  assert.ok(!unused.includes('hidden text'))
})
