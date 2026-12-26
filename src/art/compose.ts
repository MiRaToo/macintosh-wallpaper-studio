import { buttonX, labels, rowY, tripleTitle } from './triple'
import { digitData, digits, localTime, clockHands } from './clock'
import { Bitmap, fitGlyph, type Glyph } from './bitmap'
import { activeIds, aspect, type Design, type Layout, hasText, tourLayouts } from './design'
import { actionTime, performanceLayer, type Gesture } from './story'
import { type PixelIcon } from './icons'
import { pose, animatedIcons, type Pose } from './actors'
const mx=(id:string,f:Pose)=>id==='pointer'?f.dx:0
const my=(id:string,f:Pose)=>id==='pointer'?f.dy:0
import { ideographic, letterIcon, pixelText, sizedText, textRows } from './typography'
export { letterIcon, pixelText } from './typography'

export type Stop = { x:number; span:number; layout:Layout }
export type Placement = { key:string; id:string; left:number; top:number; w:number; h:number }
type Vacancy={x:number;y:number}
export type Plane = {
  perform?:(t:number,now:Date,g?:Gesture)=>boolean
  idle?: Bitmap
  padding?:number
  single?:boolean; map: Bitmap; span: number; travel: number; stops?:Stop[]; placements?:Placement[]; vacancy?:Vacancy }
type Stamp = [id: string, x: number, y: number]

function generator(seed: number) {
  let state = seed | 0
  return () => {
    state = state + 0x6d2b79f5 | 0
    let a = Math.imul(state ^ state >>> 15, 1 | state)
    a ^= a + Math.imul(a ^ a >>> 7, 61 | a)
    return ((a ^ a >>> 14) >>> 0) / 4294967296
  }
}

function bounds(glyph:Glyph,left:number,top:number,size=1) {
  return {left,top,w:size*glyph[0].length,h:size*glyph.length}
}

function stamp(map: Bitmap, glyph: Glyph, x: number, y: number, size = 1) {
  const left = Math.round(map.width / 2 + x - size * glyph[0].length / 2)
  const top = Math.round(map.height / 2 + y - size * glyph.length / 2)
  map.paste(glyph, left, top, size)
  return bounds(glyph,left,top,size)
}

// Keep hit testing in the same coordinates as the actual pixel artwork.
function track(placements:Placement[], id:string, box:ReturnType<typeof bounds>) {
  placements.push({id,key:id+'-'+placements.length,...box})
}

// First composition is art-directed. The packer fills the rest of the
// wrapping surface so that even very wide screens can pan over it.
const CLASSIC: Stamp[] = [
  ['mac',-9,0], ['pointer',15,6], ['heart',13,-18], ['folder',42,-9],
  ['disk',-43,6], ['watch',-37,-23], ['command',-16,33], ['dog',10,35],
  ['note',46,19], ['mail',-9,-36], ['spark',-65,-8], ['spark',-34,27],
  ['command',26,-36], ['heart',-53,35], ['spark',29,19],
  ['pointer',-60,-32], ['watch',69,10], ['disk',55,-39], ['folder',44,45],
  ['note',-34,-50], ['heart',-66,18], ['note',-5,54],
]

function fitIcon(item:PixelIcon,width:number,height:number){
  const {glyph,lettering}=item
  if(lettering && (glyph[0].length>width || glyph.length>height)){
    const fitted=letterIcon(lettering.text,lettering.face,lettering.stacked,width,height,lettering.fontSize)
    if(fitted.length)return fitted
  }
  return fitGlyph(glyph,width,height)
}

function inSlot(item:PixelIcon,d:Design) {
  const slot=d.slots?.[item.id]
  if(!slot)return item
  const {w,h}=slot
  const glyph=fitIcon(item,w,h)
  const b=new Bitmap(w,h)
  b.paste(glyph,Math.floor((w-glyph[0].length)/2),Math.floor((h-glyph.length)/2))
  return {...item,glyph:b.glyph(false)}
}

function scatter(d: Design, now:Date, f:Pose, scale=1): Plane {
  const map = new Bitmap(Math.round(120*scale)*2,Math.round(96*scale)*2,true)
  const blocked = new Bitmap(map.width,map.height,true)
  const rand = generator(d.seed || 1120)
  const gap = Math.max(2, Math.round(2 + (100-d.density)**1.5 * .024))
  const items = animatedIcons(d,f,now).map(item=>inSlot(item,d))
  const template=(item:PixelIcon)=>d.slots?.[item.id]?.template??item.id
  const byTemplate=new Map(items.map(item=>[template(item),item]))
  const counts = new Map<string, number>()
  const placements:Placement[]=[]
  const left = new Set(d.ids)
  const classic = d.seed === 0
  function place({glyph,id}: PixelIcon, x: number, y: number, fixed = false) {
    const w = glyph[0].length, h = glyph.length
    const l = map.width/2 + x - Math.floor(w/2), t = map.height/2 + y - Math.floor(h/2)
    // The tour joins different pictures horizontally. Leave an uncut margin
    // at both ends of this panel instead of wrapping icons onto its far side.
    if(d.move==='tour' && (l<7 || l+w>map.width-7))return false
    if (!fixed) {
      for (let j = t; j < t + h; j++)
        for (let i = l; i < l + w; i++)
          if (blocked.data[blocked.index(i,j)]) return false
    }
    blocked.fill(l - gap, t - gap, w + 2 * gap, h + 2 * gap)
    // Reserve the original rectangle, then translate the stamp. Dragging
    // one copy must not rearrange the other icons in a generated wall.
    const index=counts.get(id)??0
    counts.set(id,index+1)
    const key=id+'-'+index
    const [ox,oy]=d.offsets?.[key]??[0,0]
    const dx=ox+Math.max(-3,mx(id,f)),dy=oy+my(id,f)
    placements.push({key,id,left:l+dx,top:t+dy,w,h})
    const x0=d.move==='tour'?Math.max(3,Math.min(map.width-w-3,l+dx)):l+dx
    map.paste(glyph, x0, t+dy)
    return true
  }

  // The first icon is the user's subject. Reserve its space before
  // placing any default decorations, even on a packed classic desktop.
  const priority = items[0]
  const customized = classic && template(priority) !== 'mac'
  if (customized) {
    place(priority,-5,0,true)
    left.delete(priority.id)
  }
  if (classic) {
    const factor = d.density >= 60 ? 1 - (d.density - 60) * .0025 : 1 + (60 - d.density) * .012
    for (const [id,x,y] of CLASSIC) {
      const item=byTemplate.get(id)
      if (!item || (customized && item===priority)) continue
      if (place(item, Math.round(x * factor), Math.round(y * factor), !customized)) left.delete(item.id)
    }
  }
  // Prefer empty spots near the centre for new additions. Demand a clear
  // rectangle, including across both tile seams, before stamping anything.
  for (const item of items) {
    if(!left.has(item.id)) continue
    for (let attempt = 0; attempt < 1100; attempt++) {
      const scale = Math.min(1, .1 + attempt / 780)
      const x = Math.round((rand() - .5) * map.width * scale)
      const y = Math.round((rand() - .5) * map.height * scale)
      if (place(item, x, y)) {
        left.delete(item.id)
        break
      }
    }
  }
  // A sparse layout or a large selection can exhaust the initial tile.
  // Grow the repeating sheet before using spare space for copies.
  if(left.size && map.width<1400)return scatter(d,now,f,scale*1.4)
  for (let i=0; i<1350; i++) {
    const item = items[Math.floor(rand() * items.length)]
    const x = Math.floor((rand()-.5)*map.width), y = Math.floor((rand()-.5)*map.height)
    place(item, x, y)
  }
  return {map, span:116, travel:1, placements}
}

export function hit(plane:Plane,x:number,y:number):Placement|undefined {
  const { map, placements }=plane
  if(!placements)return
  const startX=x+map.width/2, startY=y+map.height/2
  if(plane.single&&(startX<0||startY<0||startX>=map.width||startY>=map.height))return
  const wrap=(v:number,n:number)=>((v%n)+n)%n
  for(let i=placements.length-1;i>=0;i--) {
    const item=placements[i]
    if(wrap(startX-item.left,map.width)<item.w && wrap(startY-item.top,map.height)<item.h) return item
  }
}

// One copy of each chosen item. Each ID keeps its own drag offset.
function plain(d:Design,now:Date,f:Pose):Plane{
  const items=animatedIcons(d,f,now)
  const step=Math.round(36+(100-d.density)*.16)
  const rows=Math.max(1,Math.ceil(Math.sqrt(items.length/1.7)))
  const columns=Math.max(1,Math.ceil(items.length/rows))
  const map=new Bitmap(Math.max(320,step*(columns+2)*2),Math.max(320,step*(rows+2)*2),true)
  const placements:Placement[]=[]
  const span=Math.max(146,step*(columns+.6),step*rows*1.65)
  items.forEach(({id,glyph},i)=>{
    const key=id+'-0'
    const [ox,oy]=d.offsets?.[key]??[0,0]
    const col=i%columns,row=Math.floor(i/columns)
    const n=Math.min(columns,items.length-row*columns)
    const x=step*(col-(n-1)/2)+ox+mx(id,f)
    const y=step*(row-(rows-1)/2)+oy+my(id,f)
    placements.push({id,key,...stamp(map,glyph,Math.max(19-map.width/2,Math.min(map.width/2-19,x)),Math.max(19-map.height/2,Math.min(map.height/2-19,y)))})
  })
  return {map,span,travel:1,placements,single:true}
}

function grid(d: Design,now:Date,f:Pose): Plane {
  const items = animatedIcons(d,f,now).map(item=>inSlot(item,d))
  const placements:Placement[]=[]
  const cell = Math.max(10,...items.map(i => Math.max(i.glyph.length, i.glyph[0].length))) + Math.round(4 + (100 - d.density)*.28)
  let count = Math.max(4,Math.ceil(Math.sqrt(items.length)))
  if(d.move==='tour'){
    if(count%2===0)count++
  }
  const map = new Bitmap(cell*count,cell*count,true)
  const start = Math.floor(count / 2)
  for (let j=-start;j<count-start;j++)
    for (let i=-start;i<count-start;i++) {
      const k = ((i + j*count) % items.length + items.length) % items.length
      track(placements,items[k].id,stamp(map, items[k].glyph, i*cell+mx(items[k].id,f), j*cell+my(items[k].id,f)))
    }
  return {map, span:128, travel:1,placements}
}

function focus(d: Design,now:Date,f:Pose): Plane {
  // Leave enough native pixels for fine outlines on the small satellites.
  const map = new Bitmap(288,320,true)
  const placements:Placement[]=[]
  const [hero,...icons] = animatedIcons(d,f,now)
  const heroSize = hero.lettering?.fontSize ? 32 : Math.max(hero.glyph.length, hero.glyph[0].length)
  const size = Math.min(40,Math.max(1,Math.round(58/heroSize)))
  track(placements,hero.id,stamp(map,hero.glyph,mx(hero.id,f),my(hero.id,f),size))
  const span = Math.max(154,Math.round(2.85*size*heroSize))
  const margin = (60-d.density)*.17
  const rand = generator(d.seed || 322)
  let vacancy:Vacancy|undefined
  const around = [[-1,-1],[1,1],[-1,1],[1,-1],[-1,0],[1,0]]
  around.forEach(([x,y],i) => {
    if (i>icons.length) return
    const limit=Math.min(32,Math.round(span*.16))
    const glyph = icons[i]?fitIcon(icons[i],limit,limit):['#']
    const dx = Math.max(span*(y===0?.36:.28) + margin, (hero.glyph[0].length * size + glyph[0].length)*.5 + 4)
    const dy = Math.max(limit+2,span*.175 + margin)
    const cx=Math.round(x*dx+rand()*3-1.5),cy=Math.round(y*dy)
    if(!icons[i])vacancy={x:cx,y:cy}
    else track(placements,icons[i].id,stamp(map,glyph,cx+mx(icons[i].id,f),cy+my(icons[i].id,f)))
  })
  return {map,span,travel:.65,placements,vacancy}
}

function frame(b: Bitmap, x: number, y: number, w: number, h: number, title: string | Glyph = '') {
  b.fill(x+2,y+2,w,h).fill(x,y,w,h,'clear').rect(x,y,w,h)
  b.rect(x+3,y+3,7,7)
  for (let j = 2; j <= 10; j+=2) b.fill(x+13,y+j,w-16,1)
  b.fill(x+1,y+12,w-2,1)
  if (title) {
    const glyph = typeof title==='string'?pixelText(title, w - 44, 11):title
    if (glyph.length) {
      const l = x + Math.floor((w-glyph[0].length)/2)
      b.fill(l-4,y+1,glyph[0].length+8,11,'clear')
        .paste(glyph,l, y+Math.floor((13-glyph.length)/2))
    }
  }
}

function patternBook(d:Design,now:Date,f:Pose) {
  const b=new Bitmap(180,140,true)
  const icons=animatedIcons(d,f,now)
  const placements:Placement[]=[]
  let vacancy:Vacancy|undefined
  const pitch=Math.round(7+(100-d.density)*.12)
  b.fill(0,0,180,140,'check').fill(0,22,180,96,'clear').fill(0,25,180,1).fill(0,114,180,1)
  for(let y=0;y<2;y++)for(let x=0;x<4;x++) {
    const i=y*4+x, l=x*45, t=y*42+28
    b.rect(l,t,46,43)
    for(let r=1;r<42;r++)for(let c=1;c<45;c++) {
      const dx=(c+pitch/2)%pitch-pitch/2,dy=(r+pitch/2)%pitch-pitch/2
      const z=Math.abs(dx)+Math.abs(dy)
      const ink=[(r+c)%pitch<2,
        Math.round(z)===Math.floor(pitch/2),
        (r+c*2)%pitch===0 || (r-c*2)%pitch===0,
        dx*dx+dy*dy<pitch*1.4,
        Math.round(Math.sqrt(dx*dx+dy*dy))===Math.floor(pitch*.45),
        (c+Math.floor(r/pitch)*pitch/2)%(pitch*2)===0 || r%pitch===0,
        (r+c)%pitch<3 || (r-c+pitch*6)%pitch<2,
        (((r/pitch)|0)+((c/pitch)|0))%2===1]
      if(ink[i])b.dot(l+c,t+r)
    }
  }
  for(const [i,x,y] of [[0,112,49],[1,67,91],[2,22,49],[3,157,91]]) {
    if(i===icons.length)vacancy={x:x-b.width/2,y:y-b.height/2}
    if(!icons[i])continue
    const g=icons[i].glyph
    const w=g[0].length,h=g.length
    const l=x-Math.floor(w/2)+mx(icons[i].id,f),t=y-Math.floor(h/2)+my(icons[i].id,f)
    b.fill(l-3,t-3,w+6,h+6,'clear').paste(g,l,t)
    track(placements,icons[i].id,bounds(g,l,t))
  }
  if(d.move==='tour')b.line(179,28,179,112)
  return {map:b,span:171,travel:.8,placements,vacancy}
}

function pasteBadge(b:Bitmap, g:Glyph,x:number,y:number,margin=2){
  const w=g[0].length, h=g.length
  const l=x-Math.floor(w/2), t=y-Math.floor(h/2)
  b.fill(l-margin,t-margin,w+2*margin,h+2*margin,'clear').paste(g,l,t)
  return bounds(g,l,t)
}

// The windows and the user-supplied one-bit icons share one integer grid.
function desk(d: Design, now: Date, f:Pose): Plane {
  const b = new Bitmap(224,168,true)
  const items = animatedIcons(d,f,now)
  const placements:Placement[]=[]
  const g = (i: number) => items[i].glyph
  const record=(i:number,box:ReturnType<typeof bounds>)=>track(placements,items[i].id,box)
  let vacancy:Vacancy|undefined
  const markVacancy=(i:number,x:number,y:number)=>{
    if(i===items.length)vacancy={x:x-b.width/2,y:y-b.height/2}
  }
  const px = Math.round((d.density - 60)*.32)
  const setting=d.fontSize && (d.layout==='write'||d.layout==='hello'||d.layout==='desktop')
    ? sizedText(d.text,d.letterFace,d.layout,d.fontSize) : undefined
  if(d.layout==='triple'){
    frame(b,12,29,200,108,tripleTitle)
    // A classic zoom box balances the close box across the striped title bar.
    b.fill(199,30,12,11,'clear').rect(202,32,7,7).rect(202,32,4,4)
    for(let i=0;i<3;i++){
      const x=buttonX(i,d.density)
      markVacancy(i,x,rowY)
      if(!items[i])continue
      const glyph=fitIcon(items[i],31,31)
      const left=x-Math.floor(glyph[0].length/2),top=rowY-Math.floor(glyph.length/2)
      record(i,bounds(glyph,left,top))
      b.paste(glyph,left,top).paste(labels[i],x-16,109)
    }
    return {map:b,span:239,travel:.42,placements,vacancy,single:true}
  }
  if (d.layout==='write') {
    b.fill(0,0,224,168,'check').fill(0,0,224,19,'clear').fill(0,19,224,1)
    b.paste(pixelText('File   Edit   Search   Format',200,12),11,4)
    frame(b,13,26,197,137,'MacWrite')
    b.rect(14,39,195,20)
    for(let i=0;i<46;i++) {
      const length=i%8===0?8:i%4===0?5:2
      b.line(19+i*4,57-length,19+i*4,57)
    }
    for(let i=1;i<6;i++)b.paste(digitData[i],20+32*i,41)
    b.line(47,60,47,161,'check').line(48,60,48,161)
    for(let i=0;i<3;i++){
      b.rect(19,65+33*i,23,28,1)
      markVacancy(i,30,79+33*i)
      if(!items[i])continue
      const glyph=fitIcon(items[i],19,22)
      record(i,pasteBadge(b,glyph,30+Math.round(mx(items[i].id,f)/3),79+33*i+Math.round(my(items[i].id,f)/2),0))
    }
    const lines=setting?.lines??textRows(d.text,132,17,14,d.letterFace)
    const start=58+Math.round(px*.4)
    let y=setting?Math.min(79,149-setting.height):79
    for(const [i,line] of lines.entries()){
      b.paste(line,start,y)
      if(i===lines.length-1){
        const caret=start+(line[0]?.length??0)+2
        if(f.caret)b.fill(caret,y-2,2,setting?line.length+4:lines.length===1?21:16)
      }else y+=setting?line.length+setting.gap:18
    }
    const firstRule=setting?Math.max(110,y+lines.at(-1)!.length+8):110+10*(lines.length-1)
    for(let row=150;row>=firstRule;row-=10)b.fill(58,row,row===150?78:132,3,'light')
    return {map:b,span:219,travel:.9,placements,vacancy}
  }

  if(d.layout==='desktop') {
    b.fill(0,0,224,168,'check')
    frame(b,8,3,205,158,'Finder')
    const count = Math.min(items.length,5)
    const status = count + (count===1?' item':' items') + '        128K in disk'
    b.fill(9,33,203,1).fill(9,35,203,1).paste(pixelText(status,184,10),14,19)
    const labels=[d.text,'System','Untitled',d.script?'Folder':'Notes','Trash']
    for(const [i,x,y] of [[0,110,57],[1,44,57],[2,176,57],[3,59,117],[4,160,117]]) {
      const cx=x+(i===0?0:(x<110?1:-1)*Math.round(px*.42))
      markVacancy(i,cx,y)
      if(!items[i])continue
      const icon=g(i),w=icon[0].length,h=icon.length
      const title=i===0 && setting?setting.lines[0]:pixelText(labels[i],54,10,i===0?d.letterFace:'classic')
      const left=cx-Math.floor(w/2)+mx(items[i].id,f), top=y-Math.floor(h/2)+my(items[i].id,f)
      const selected=i===0&&!d.script
      if(selected)b.fill(left-2,top-2,w+4,h+4).paste(icon,left,top,1,'clear')
      else b.paste(icon,left,top)
      record(i,bounds(icon,left,top))
      if(title.length) {
        const tx=cx-Math.floor(title[0].length/2)
        b.fill(tx-3,y+19,title[0].length+6,Math.max(14,title.length+4),selected?'ink':'clear')
        b.paste(title,tx,y+21,1,selected?'clear':'ink')
      }
    }
    return {map:b,span:191,travel:.85,placements,vacancy}
  }

  if (d.layout === 'hello') {
    b.fill(0,0,224,168,'check')
    const cjk=ideographic(d.text)
    const lines=setting?.lines??textRows(d.text,cjk?122:118,cjk?16:14,cjk?15:12,d.letterFace)
    const extra=setting?Math.max(0,Math.ceil((setting.height-21)/2)):lines.length===3?10:0
    const h=77+2*extra, top=46-extra
    b.fill(44,top+3,140,h).fill(41,top,140,h,'clear').rect(41,top,140,h).rect(43,top+2,136,h-4)
    const glyph = g(0)
    if(setting){
      // Keep the icon above the text, growing the window for larger lines.
      const start=top+Math.round((h+38-setting.height)/2)
      const iconCenter=Math.round((top+start)/2)
      record(0,stamp(b,glyph,mx(items[0].id,f),iconCenter-b.height/2+my(items[0].id,f)))
      let y=start
      for(const line of lines){
        b.paste(line,Math.round((b.width-line[0].length)/2),y)
        y+=line.length+setting.gap
      }
    }else{
      record(0,stamp(b,glyph,mx(items[0].id,f),my(items[0].id,f)+(!lines[0]?.length?0:lines.length===1?-9:-14-extra)))
      lines.forEach((message,i)=>{
        if(message.length)stamp(b,message,0,lines.length===1?19:11+i*16-extra)
      })
    }
    if (items.length>1) {
      const second=fitIcon(items[1],21,21)
      const half=Math.floor(second[0].length/2)
      const rightEdge=112+Math.ceil((lines[0]?.[0]?.length??0)/2)
      const x=Math.max(173-half,177-px-half,lines.length>1?173:rightEdge+2)-mx(items[1].id,f)
      const y=109+extra+Math.round(px*.28)+my(items[1].id,f)
      // Keep the corner pointer outlined. Letters need the paper to
      // continue through their counters, even outside the window.
      if(items[1].lettering)b.fill(x-1,y-1,second[0].length+2,second.length+2,'clear')
      else for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)
        b.paste(second,x+dx,y+dy,1,'clear')
      b.paste(second,x,y)
      record(1,bounds(second,x,y))
    }
    markVacancy(1,Math.max(173,177-px,lines.length>1?181:0),117+extra+Math.round(px*.28))
    return {map:b,span:175+extra,travel:.52,placements,vacancy}
  }

  if (d.layout === 'time') {
    b.fill(0,0,224,168,'light')
    frame(b,46,54,132,61,'Clock')
    const cx=75, cy=90
    b.circle(cx,cy,19)
    for (let i=0; i<12; i++) {
      const a = Math.PI * i / 6
      b.dot(cx+Math.round(Math.sin(a)*16),cy-Math.round(Math.cos(a)*16))
    }
    const hand = (unit: number, length: number) => {
      const a = (unit * 2 - .5) * Math.PI
      b.line(cx,cy,cx+Math.round(Math.cos(a)*length),cy+Math.round(Math.sin(a)*length))
    }
    const [hour,minute]=clockHands(now)
    hand(hour,10)
    hand(minute,15)
    if(f.second>=0)hand(f.second/60,17)
    b.fill(cx-1,cy-1,3,3)
    b.paste(digits(localTime(now)),105,83,2)
    record(0,pasteBadge(b,fitIcon(items[0],22,22),43+Math.floor(px/2)+mx(items[0].id,f),48+my(items[0].id,f)))
    if (items.length>1) record(1,pasteBadge(b,fitIcon(items[1],22,22),181-Math.floor(px/2)+mx(items[1].id,f),120+my(items[1].id,f)))
    markVacancy(1,181-Math.floor(px/2),120)
    return {map:b,span:182,travel:.55,placements,vacancy}
  }

  if(d.layout === 'paint') {
    b.fill(0,0,224,168,'check')
    frame(b,9,12,203,131,'Paint')
    if(d.script){
      b.fill(10,26,201,116,'clear')
      for(let i=0;i<6;i++){
        const top=28+i*18
        b.rect(12,top,31,19)
        markVacancy(i,27,top+9)
        if(items[i])record(i,stamp(b,fitIcon(items[i],24,15),27-112,top+9-84))
      }
      b.rect(45,29,164,100)
      for(let i=0;i<10;i++)b.rect(46+i*16,131,17,9).fill(47+i*16,132,15,7,(['light','dark','check','ink','clear'] as const)[i%5])
      return {map:b,span:202,travel:1.25,placements,vacancy}
    }
    for(let i=0;i<10;i++) {
      const x=14+i*19
      b.rect(x,29,20,18)
      if (i%4) b.fill(x+1,30,18,16,i%2?'light':'check')
    }
    b.fill(10,50,201,1).fill(10,104,201,1)
    for (let i=0; i<5;i++) {
      const x=12+i*39
      b.rect(x,50,40,55)
      const index=[2,1,0,3,4][i]
      markVacancy(index,x+20,77+Math.round(px*.54))
      if(items[index]) {
        const glyph = g(index)
        const z = !items[index].lettering?.fontSize && Math.max(glyph[0].length, glyph.length) <= 17 ? 2 : 1
        record(index,stamp(b,glyph,x+20-112+Math.round(mx(items[index].id,f)/2),-7+Math.round(px*.54)+my(items[index].id,f),z))
      }
      b.rect(x,104,40,36).fill(x+2,106,36,32,i===1?'ink':i%2?'light':'check')
      if(i===1 && items[5]) {
        const image=g(5)
        const left=x+Math.floor((40-image[0].length)/2)+mx(items[5].id,f),top=105+Math.floor((34-image.length)/2)+my(items[5].id,f)
        b.paste(image,left,top,1,'clear')
        record(5,bounds(image,left,top))
      }
    }
    markVacancy(5,71,122)
    return {map:b,span:202,travel:1.25,placements,vacancy}
  }

  b.fill(0,0,224,168,'check')
  frame(b,28,15,171,131,'Control Panel')
  b.rect(42,36,57,99,1).rect(109,36,78,99,1)
  b.fill(71,43,12,61,'check').rect(70,42,14,63)
  for (let i=0;i<6;i++) {
    b.paste(digitData[5-i],51,44+10*i)
    b.fill(61,47+i*10,6,1)
  }
  const level = 75 - px
  b.fill(61,level,32,10,'clear').rect(61,level,32,10,1).fill(63,level+7,28,1)
  if(items[1])record(1,stamp(b,fitIcon(items[1],32,23),-42+mx(items[1].id,f),35+my(items[1].id,f)))
  record(0,stamp(b,g(0),36+mx(items[0].id,f),-20+my(items[0].id,f),!items[0].lettering?.fontSize && Math.max(g(0).length,g(0)[0].length)<23 ? 2:1))
  b.fill(120,95,56,1)
  if(items[2])record(2,stamp(b,fitGlyph(g(2),32,30),37+mx(items[2].id,f),31+my(items[2].id,f)))
  markVacancy(1,70,119)
  markVacancy(2,149,115)
  return {map:b,span:145,travel:.94,placements,vacancy}
}

// A portrait export, a full-screen display and a thumbnail can have
// different aspect ratios, even when they share one design.
function paperHeight(ratio:number) {
  return ratio < .8 ? 768 : ratio < 1.2 ? 400 : ratio < 1.5 ? 304 : 168
}

function composeScene(d: Design, now: Date, seconds: number, ratio:number): Plane {
  const f=pose(d,now,seconds)
  switch(d.layout) {
    case 'plain': return plain(d,now,f)
    case 'scatter': return scatter(d,now,f)
    case 'grid': return grid(d,now,f)
    case 'focus': return focus(d,now,f)
    case 'patterns': return patternBook(d,now,f)
    default: {
      const scene=desk(d,now,f)
      const b=scene.map, height=paperHeight(ratio)
      if(scene.single||height===b.height)return scene
      const map=new Bitmap(b.width,height,true)
      map.fill(0,0,map.width,height,d.layout==='time'?'light':'check')
      map.data.set(b.data,(height-b.height)/2*b.width)
      const placements=scene.placements?.map(p=>({...p,top:p.top+(height-b.height)/2}))
      return {...scene,map,placements}
    }
  }
}

// Build one continuous print for the screen saver. The camera crosses
// the joins at full speed instead of cutting between separate canvases.
export function compose(d: Design, now = new Date(), seconds = 0, ratio=aspect(d.ratio)): Plane {
  if(d.script&&d.move!=='tour'){
    const base=composeScene(d,now,seconds,16/9)
    // Adjacent windows wait their turn without a duplicate pointer or burst.
    if(d.layout==='triple'){
      base.idle=base.map
      base.map=new Bitmap(base.idle.width,base.idle.height,true)
    }
    const perform=performanceLayer(d,base)
    const height=!base.single&&base.map.height===168?paperHeight(ratio):base.map.height
    const padding=(height-base.map.height)/2
    const map=padding?new Bitmap(base.map.width,height,true):base.map
    if(padding){
      map.fill(0,0,map.width,height,d.layout==='time'?'light':'check')
      map.data.set(base.map.data,padding*map.width)
    }
    const update=(time:number,instant:Date,g?:Gesture)=>{
      const changed=perform(time,instant,g)
      if(changed && padding)map.data.set(base.map.data,padding*map.width)
      return changed
    }
    update(Math.floor(actionTime(d,seconds)*24)/24,now)
    const placements=padding?base.placements?.map(p=>({...p,top:p.top+padding})):base.placements
    return {...base,map,placements,padding,perform:update}
  }
  if(d.move!=='tour') return composeScene(d,now,seconds,ratio)
  const layouts = tourLayouts(d.layout)
  const source=activeIds(d)
  const scenes = layouts.map(layout=>{
    let ids=source
    if(layout==='hello' && d.layout!=='hello' && ids.includes('pointer')) {
      ids=Array.from(new Set([ids[0],'pointer',...ids]))
    }
    const text=layout==='desktop' && d.layout!=='desktop' ? 'Macintosh' : d.text
    return composeScene({...d,layout,ids,positionCount:undefined,text},now,seconds,ratio)
  })
  const width=scenes.reduce((w,s)=>w+s.map.width,0)
  const height=Math.max(192,...scenes.map(s=>s.map.height))
  const map = new Bitmap(width,height,true)
  const stops:Stop[]=[]
  let x=0
  const jitter=generator(1984)
  scenes.forEach(({map:b,span},i)=>{
    stops.push({x:x+b.width/2-width/2,layout:layouts[i],span})
    const layout=layouts[i]
    const softEdge=layout==='scatter'||layout==='grid'||layout==='focus'||layout==='time'
    for(let y=0;y<height;y++){
      const row=b.index(0,y-Math.floor((height-b.height)/2))
      map.data.set(b.data.subarray(row,row+b.width),y*width+x)
      if(softEdge) {
        const depth=layout==='time'?22:16
        for(let col=0;col<depth;col++){
          const weight=(1-col/depth)**2
          if(jitter()<weight && (col+y)%2===0)map.dot(x+col,y)
          if(jitter()<weight && (col+y)%2===1)map.dot(x+b.width-1-col,y)
        }
      }
    }
    x+=b.width
  })
  return {map,stops,travel:1,span:scenes[0].span}
}

const designKeys = new WeakMap<Design,string>()
export function patternKey(d: Design, now: Date, seconds: number, ratio=aspect(d.ratio)) {
  // Cache the static portion of the texture key by design identity.
  let key=designKeys.get(d)
  if(!key) {
    const ids=activeIds(d)
    key=JSON.stringify([d.layout,ids,d.seed,d.density,hasText(d)?[d.text,d.letterFace,d.fontSize]:'',d.move==='tour',d.script,d.actionRate,d.autoAction,d.actionRepeat,d.actionIn,d.actionOut,d.paintText,d.strokes,d.volumeFrom,d.volumeTo,d.dragFrom,d.selectText,d.showCursor,d.actors,d.volumeStyle,d.offsets,d.slots,
      d.custom.filter(c=>ids.includes(c.id)).map(c=>[c.id,c.glyph,c.lettering])])
    designKeys.set(d,key)
  }
  const minute=d.layout === 'time' || d.move==='tour'||d.ids.some(id=>['watch','clock','digital'].includes(id)) ? localTime(now) : ''
  const blink=d.layout === 'hello' && d.move!=='tour' && d.ids[0]==='mac' && pose(d,now,seconds).blink
  return [paperHeight(ratio),minute,blink,key].join('|')
}
