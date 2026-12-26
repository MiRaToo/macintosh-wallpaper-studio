import { validFraming, type Framing } from './framing'
import { validScore, type Score } from './score'
import { schedule, transitions, type Transition } from './timeline'
import { validCuts, type Cut } from './tracks'
import type { SceneEffect, PointerEffect } from './motion'
import type { LetterFace } from './typefaces'
import { BUILT_INS, BY_ID, type PixelIcon } from './icons'

export type Palette = {
  name: string
  light: string
  base: string
  ink: string
}
export const PALETTES: Palette[] = [
  { name: '鸢尾紫', light: '#b1a6ff', base: '#8176ec', ink: '#413595' },
  { name: '天空蓝', light: '#75c6ff', base: '#328df1', ink: '#074996' },
  { name: '薄荷绿', light: '#84e4bf', base: '#36bf94', ink: '#0c795d' },
  { name: '向日黄', light: '#ffde78', base: '#ffb12c', ink: '#a25800' },
  { name: '落日橙', light: '#ffab77', base: '#ff7345', ink: '#a33313' },
  { name: '蔷薇粉', light: '#ff9fc0', base: '#fa699b', ink: '#aa245f' },
  { name: '石墨灰', light: '#d0d1d5', base: '#aeafb7', ink: '#535361' },
  { name: '夜幕蓝', light: '#343456', base: '#12152d', ink: '#aaa6ff' },
  { name: '柠檬绿', light: '#d6e77e', base: '#a3c239', ink: '#566904' },
  { name: '珊瑚红', light: '#ff8c86', base: '#fb4e4c', ink: '#950d16' },
  { name: '暖白色', light: '#f7f6eb', base: '#dbd6c7', ink: '#656152' },
  { name: '葡萄紫', light: '#e8b4ff', base: '#b36be0', ink: '#66079d' },
]

export const RATIOS = {
  '16:9': [16, 9], '16:10': [16, 10], '21:9': [21, 9], '4:3': [4, 3],
  '1:1': [1, 1], '9:16': [9, 16], '9:19.5': [9, 19.5],
} as const
export type Ratio = keyof typeof RATIOS
export const aspect = (ratio: Ratio) => RATIOS[ratio][0] / RATIOS[ratio][1]
export const dimensions = (ratio: Ratio, longSide: number) => {
  const r = aspect(ratio)
  const shorter = Math.round(longSide * Math.min(r, 1/r) / 2) * 2
  return r < 1 ? [shorter, longSide] : [longSide, shorter]
}

export const LAYOUTS = {
  plain: '自由画布', scatter: '错落排列', grid: '整齐平铺', focus: '特写', hello: '欢迎窗口',
  time: '时钟', paint: '画板', control: '控制面板', write:'文稿', desktop:'桌面', patterns:'纹样', triple:'一键三连',
}
export type Layout = keyof typeof LAYOUTS

// Position names follow the renderer's item indices, not the order in which
// the buttons happen to be arranged. An empty list means a repeating wall.
export const POSITIONS: Record<Layout, readonly string[]> = {
  plain: [], scatter: [], grid: [],
  focus: ['主图','左上','右下','左下','右上','左侧','右侧'],
  hello: ['主图','右下角'],
  time: ['左上角','右下角'],
  paint: ['中间','左二','左一','右二','右一','反白格'],
  control: ['右上','左下','右下'],
  write: ['上格','中格','下格'],
  desktop: ['上中','左上','右上','左下','右下'],
  triple: ['点赞','投币','收藏'],
  patterns: ['上排三','下排二','上排一','下排四'],
}
export const TEXT_FIELDS:Partial<Record<Layout,string>> = {
  hello:'欢迎文字', write:'文稿内容', desktop:'桌面名称',
}

export function elementOptions(layout:Layout, count:number) {
  const positions=POSITIONS[layout]
  const limit=positions.length || Infinity
  const free=!positions.length
  const remaining=Math.max(0,limit-count)
  const canAdd=remaining>0
  const canRemove=count>(layout==='plain'?0:1) && (free || layout==='focus' || layout==='write')
  const label=free?'自由增删':canAdd?'可加 '+remaining+' 个':canRemove?'已满，可移除':'仅替换'
  return {limit,free,remaining,canAdd,canRemove,label,positions,field:TEXT_FIELDS[layout]}
}

export const MOVES = { wander: '轻柔漫游', slide: '自由平移', zoom: '缓慢推拉', tour:'旧版巡游', track:'经典运镜' }
export type Move = keyof typeof MOVES

export const actors = ['pointer','watch','clock','dog','mac','caret','speaker'] as const
export type Actor = typeof actors[number]
export type Design = {
  sequence?:Design[]
  score?:Score
  solo?:boolean
  cuts?:Cut[]
  framing?:Framing
  transition?:Transition
  transitionSeconds?:number
  actionRepeat?:number
  autoAction?:boolean
  actionIn?:number
  actionOut?:number
  paintText?:string
  strokes?:[number,number][][]
  volumeFrom?:number
  volumeTo?:number
  dragFrom?:number
  script?:boolean
  actionRate?:number
  showCursor?:boolean
  selectText?:boolean
  volumeStyle?:'wave'|'meter'

  slideAngle?:number
  slideReturn?:boolean
  windowGap?:number
  cameraSpeed?:number
  cameraOffset?:number
  watchMode?:'local'|'spin'
  actors?:Partial<Record<Actor,number>>
  ease?:number
  shot?:number
  preset: number
  layout: Layout
  palette: Palette
  ids: string[]
  /** Vacancies left after removing a position on a wall with more icons. */
  positionCount?: number
  custom: PixelIcon[]
  text: string
  letterFace?: LetterFace
  fontSize?: number
  ratio: Ratio
  size: number
  density: number
  angle: number
  strength: number
  gap: number
  relief: number
  seed: number
  move: Move
  speed: number
  effect?: SceneEffect
  pointer?: PointerEffect
  spectrum: boolean
  x: number
  y: number
  offsets?: Record<string,[number,number]>
  slots?: Record<string,{template:string;w:number;h:number}>
}
export type Preset = {
  name: string; color: number; ids: string; layout: Layout; angle: number
  seed?: number; size?: number; density?: number; text?: string; move?: Move
}
export const PRESETS: Preset[] = [
  { name:'经典图标', color:0, ids:'mac folder disk pointer heart watch note command dog mail spark', layout:'scatter', angle:-15 },
  { name:'你好，Mac', color:1, ids:'mac pointer', layout:'hello', angle:-12, text:'Hello, Macintosh!', move:'zoom' },
  { name:'像素花园', color:2, ids:'flower palm sprout cherry clover fly sun dog cat heart spark', layout:'scatter', seed:29, angle:14, density:65, size:108 },
  { name:'复古时钟', color:3, ids:'clock watch', layout:'time', angle:-14, move:'zoom' },
  { name:'心动瞬间', color:5, ids:'heart mail pointer spark chat note', layout:'focus', angle:12 },
  { name:'创意画板', color:4, ids:'mouse hand pen pointer flower star', layout:'paint', angle:-12 },
  { name:'控制面板', color:6, ids:'speaker mouse mac', layout:'control', angle:16, size:84 },
  { name:'月夜漫游', color:7, ids:'moon spark sun star cat globe', layout:'scatter', seed:721, angle:-8, size:90, density:45 },
  { name:'音乐时光', color:11, ids:'note speaker disk game heart star watch command', layout:'grid', angle:15, size:125, move:'slide' },
  { name:'好时光', color:8, ids:'game dog cat mouse bolt flag heart cherry disk smile', layout:'scatter', seed:7, angle:-18, density:72 },
  { name:'工作日', color:10, ids:'window mac coffee folder disk file mouse trash pointer watch pen', layout:'scatter', seed:912, angle:-14, size:112 },
  { name:'小小世界', color:9, ids:'globe spark star moon sun', layout:'focus', angle:-18, move:'zoom' },
  { name:'像素文稿', color:4, ids:'pen pointer', layout:'write', angle:16, text:'Hello, world!' },
  { name:'初代桌面', color:1, ids:'mac disk folder file trash', layout:'desktop', angle:-16, text:'Macintosh' },
  { name:'几何纹样', color:8, ids:'heart star note flower', layout:'patterns', angle:-16, move:'slide' },
  { name:'居中笑脸', color:0, ids:'mac', layout:'plain', angle:0 },
  { name:'空白画布', color:0, ids:'', layout:'plain', angle:0 },
  { name:'一键三连', color:5, ids:'thumb-up coin favorite', layout:'triple', angle:-18, size:90, density:85, move:'slide', text:'' },
]
export const TRIPLE=PRESETS.findIndex(p=>p.layout==='triple')
export const tripleHeading=288
export const tripleSpacing={min:24,max:160,initial:62}
export const START=PRESETS.findIndex(p=>p.layout==='plain'&&p.ids==='mac')
export const EMPTY=PRESETS.findIndex(p=>p.layout==='plain'&&!p.ids)

export function preset(index: number, ratio: Ratio = '16:9'): Design {
  const p = PRESETS[index]
  return {
    preset:index, layout:p.layout, palette:PALETTES[p.color], ids:p.ids?p.ids.split(' '):[], custom:[],
    ...(p.move==='slide'?{slideAngle:p.layout==='triple'?tripleHeading:180}:{}),
    ...(p.layout==='plain'?{cameraSpeed:0,effect:'off' as const}:{}),
    text:p.text ?? 'Hello, Macintosh!', ratio, size:p.size ?? 100, density:p.density ?? 60, angle:p.angle,
    strength:80, gap:7, relief:65, seed:p.seed ?? 0, move:p.move ?? 'wander',
    ...(p.layout==='triple'?{script:true,pointer:'operate' as const,shot:12,windowGap:tripleSpacing.initial,gap:4,relief:50,effect:'off' as const,transition:'cut' as const}:{}),
    speed:1, spectrum:false, x:0, y:0, offsets:{},slots:{},
  }
}
export const findIcon = (d: Design, id: string): PixelIcon => BY_ID[id] ?? d.custom.find(i => i.id === id) ?? BUILT_INS[0]
// Switching layouts does not discard the wall's remaining icons. Only the
// active positions are shown to the editor, rendered, saved and exported.
export function activeIds(d: Pick<Design,'ids'|'layout'|'positionCount'>) {
  const capacity=POSITIONS[d.layout].length
  const limit=Math.min(capacity,d.positionCount??capacity)
  return limit && d.ids.length>limit ? d.ids.slice(0,limit) : d.ids
}
export const selectedIcons = (d: Design) => activeIds(d).map(id => findIcon(d,id))
export function selectionPatch(d:Design,ids:string[]) {
  const selected=new Set(ids)
  const slots=Object.fromEntries(Object.entries(d.slots??{}).filter(([id])=>selected.has(id)))
  const offsets=Object.fromEntries(Object.entries(d.offsets??{}).filter(([key])=>selected.has(key.slice(0,key.lastIndexOf('-')))))
  return {ids,slots,offsets}
}

// A position picker fills one vacancy at a time, without replacing the
// subject. Free layouts use the multi-select library instead.
export function addToPosition(d:Design,id:string):Partial<Design>|undefined {
  const active=activeIds(d)
  const {canAdd,free,limit}=elementOptions(d.layout,active.length)
  if(free || !canAdd || active.includes(id))return
  const rest=d.ids.slice(active.length).filter(i=>i!==id)
  const positionCount=rest.length && active.length+1<limit?active.length+1:undefined
  return {ids:[...active,id,...rest],positionCount,x:0,y:0}
}

export function removeFromPosition(d:Design,id:string):Partial<Design>|undefined {
  const ids=activeIds(d)
  const o=elementOptions(d.layout,ids.length)
  if(!o.canRemove || !ids.includes(id) || (d.layout==='focus' && ids[0]===id))return
  const positionCount=ids.length<d.ids.length?ids.length-1:undefined
  return {...selectionPatch(d,d.ids.filter(item=>item!==id)),positionCount}
}
export function usedDesign(d:Design):Design {
  if(d.sequence && !d.solo){
    const sequence=d.sequence.map(item=>{
      const frame=usedDesign(item)
      if(!hasText(frame))frame.text=''
      return frame
    })
    return {...preset(EMPTY,d.ratio),speed:d.speed,text:'',sequence,...(d.score?{score:d.score}:{})}
  }
  const ids=activeIds(d)
  const result={...d,...selectionPatch(d,ids),custom:d.custom.filter(c=>ids.includes(c.id))}
  delete result.score
  delete result.sequence
  delete result.solo
  if(d.layout!=='paint'||!d.script){delete result.paintText;delete result.strokes}
  if(d.strokes?.length)delete result.paintText
  delete result.positionCount
  return result
}

// Swapping an icon keeps its place, including the positions of dragged copies.
export function substitute(d:Design,before:string,after:string):Partial<Design> {
  const old=findIcon(d,before)
  if(!activeIds(d).includes(before) || (before!==after && activeIds(d).includes(after)))return {}
  const exchange=(id:string)=>id===before?after:id===after?before:id
  const ids=d.ids.map(exchange)
  if(POSITIONS[d.layout].length){
    // Fixed positions set their own scale. No wall-sized placeholder
    // should survive on a changed icon when returning to a free layout.
    const patch=selectionPatch(d,ids.filter(id=>id!==before && id!==after))
    return {...patch,ids}
  }
  const slots={...d.slots}
  const slot=slots[before]??{template:before,w:old.glyph[0].length,h:old.glyph.length}
  delete slots[before]
  slots[after]=slot
  const offsets:Design['offsets']={}
  for(const [key,shift] of Object.entries(d.offsets??{})) {
    const index=key.lastIndexOf('-')
    offsets[key.slice(0,index)===before ? after+key.slice(index) : key]=shift
  }
  return {slots,offsets,ids}
}

export function randomDesign(previous: Design): Design {
  const pick = <T,>(array: T[]) => array[Math.floor(Math.random() * array.length)]
  const between = (a: number, b: number) => a + Math.round(Math.random() * (b-a))
  const palette = pick(PALETTES.filter(p => p.name !== previous.palette.name))
  const deck = [...BUILT_INS]
  const custom = previous.custom.filter(i => activeIds(previous).includes(i.id))
  const ids = custom.map(i => i.id)
  const length = between(8, 14)
  while (ids.length < length) ids.push(...deck.splice(between(0, deck.length - 1), 1).map(i => i.id))
  const choices:Layout[]=['scatter','scatter','scatter','scatter','grid','focus','hello','paint']
  const layout=pick(choices.filter(key=>elementOptions(key,0).limit>=custom.length))
  return {
    ...previous, ids:ids.slice(0,elementOptions(layout,0).limit), positionCount:undefined, palette, spectrum:false,
    layout,...(previous.layout==='plain'?{cameraSpeed:1,cameraOffset:0}:{}),
    size:between(87,120), density:between(44,78), angle:pick([-1,1]) * between(7,24),
    seed:between(1,10000000), x:0, y:0, preset:-1, offsets:{},slots:{},
  }
}

export const shotLength=(d:Design)=>d.shot??(d.move==='tour'?20:d.move==='slide'?90:32)
export const playlist=(d:Design)=>d.solo?undefined:d.sequence
export const period = (d:Design) => (playlist(d)?.reduce((sum,frame)=>sum+shotLength(frame),0)??(shotLength(d)*(d.move==='tour'?6:1)))/d.speed
export const cameraLoop=(d:Design)=>playlist(d)||d.cuts?.length||d.framing||d.script||d.move==='track'?period(d):period(d)/(d.cameraSpeed||1)
export const wrap=(n:number)=>n-Math.floor(n)
export const cameraPosition=(d:Design,seconds:number)=>(d.cameraOffset??0)+seconds/period(d)*(d.cameraSpeed??1)
export const cameraProgress=(d:Design,seconds:number)=>wrap(cameraPosition(d,seconds))
export const flowing=(d:Design)=>d.move==='slide' && d.layout!=='plain' && !d.slideReturn && d.slideAngle!==undefined
export function cameraChange(d:Design,seconds:number,cameraSpeed:number){
  const shift=cameraPosition(d,seconds)-seconds/period(d)*cameraSpeed
  const cameraOffset=flowing(d)?shift:wrap(shift)
  return {cameraSpeed,cameraOffset}
}
export const easing=(d:Design)=>d.ease??(d.move==='tour'?93:0)
export const progressAt=(p:number,ease:number)=>p-ease/100*Math.sin(p*2*Math.PI)/(2*Math.PI)
export const hasText = (d:Design) => d.move==='tour' || !!TEXT_FIELDS[d.layout]
export function tourLayouts(first: Layout) {
  const sequence:Layout[]=['hello','scatter','paint','time','desktop','patterns','write']
  return [first,...sequence.filter(layout=>layout!==first)].slice(0,6)
}

// Stored drafts are untrusted. Validate the complete shape before rendering.
function validFontSize(n?:number){
  return n===undefined || (Number.isInteger(n) && n>=7 && n<=32)
}
function validIcon(c:PixelIcon) {
  if (!c || typeof c!=='object' || typeof c.id!=='string' || !/^[a-z0-9-]{1,60}$/i.test(c.id) ||
      c.id in BY_ID || typeof c.name!=='string' || c.name.length>32 || c.group!=='自制') return false
  const l=c.lettering
  if(l!==undefined && (!l || typeof l.text!=='string' || !l.text.trim() || l.text.length>5 ||
    !validFontSize(l.fontSize) || (l.face!=='classic' && l.face!=='mono') || typeof l.stacked!=='boolean'))return false
  const g=c.glyph
  return Array.isArray(g) && g.length>0 && g.length<=32 &&
    g.every(row=>typeof row==='string' && /^[.#]{1,32}$/.test(row) && row.length===g[0].length) &&
    g.some(row=>row.includes('#'))
}
export function validDesign(value: unknown): value is Design {
  if (!value || typeof value !== 'object') return false
  const d = value as Design
  const between=(n:number,min:number,max:number)=>Number.isFinite(n)&&n>=min&&n<=max
  if((d.transition!==undefined&&(typeof d.transition!=='string'||!Object.hasOwn(transitions,d.transition)))||
     (d.transitionSeconds!==undefined&&!between(d.transitionSeconds,.1,600))||
     (d.actionRepeat!==undefined&&(!Number.isInteger(d.actionRepeat)||!between(d.actionRepeat,1,100)))||
     (d.autoAction!==undefined&&typeof d.autoAction!=='boolean'))return false
  if(d.framing!==undefined&&!validFraming(d.framing))return false
  if(d.cuts!==undefined&&(!validCuts(d.cuts)||d.move==='tour'))return false
  if(!between(d.actionIn===undefined?0:d.actionIn,0,1)||!between(d.actionOut===undefined?1:d.actionOut,0,1)||
    (d.actionIn??0)>=(d.actionOut??1))return false
  if(d.paintText!==undefined&&(typeof d.paintText!=='string'||d.paintText.length>32))return false
  if(d.strokes!==undefined&&(!Array.isArray(d.strokes)||d.strokes.length>100||
    !d.strokes.every(line=>Array.isArray(line)&&line.length>0&&line.length<=4096&&line.every(p=>Array.isArray(p)&&p.length===2&&
      p.every(Number.isInteger)&&between(p[0],47,206)&&between(p[1],31,126)))||
    d.strokes.reduce((n,line)=>n+line.length,0)>4096))return false
  if([d.volumeFrom,d.volumeTo].some(n=>n!==undefined&&!between(n,0,100))||
     (d.dragFrom!==undefined&&(!Number.isInteger(d.dragFrom)||!between(d.dragFrom,0,3))))return false
  if(d.sequence!==undefined && (!Array.isArray(d.sequence)||!d.sequence.length||d.sequence.length>24||
    !d.sequence.every(frame=>frame && frame.sequence===undefined && frame.solo===undefined && frame.move!=='tour' && validDesign(frame))))return false
  if(d.score!==undefined&&(!d.sequence||!validScore(d.score,schedule(d.sequence).total)))return false
  if([d.solo,d.script,d.showCursor,d.selectText].some(v=>v!==undefined && typeof v!=='boolean') ||
    (d.actionRate!==undefined&&!between(d.actionRate,0,4)) ||
    (d.volumeStyle!==undefined&&!['wave','meter'].includes(d.volumeStyle)))return false
  if((d.cameraSpeed!==undefined&&!between(d.cameraSpeed,0,4)) ||
    (d.slideAngle!==undefined&&!between(d.slideAngle,0,360)) ||
    (d.windowGap!==undefined&&!between(d.windowGap,tripleSpacing.min,tripleSpacing.max)) ||
    (d.slideReturn!==undefined&&typeof d.slideReturn!=='boolean') ||
    (d.cameraOffset!==undefined&&!between(d.cameraOffset,-1e10,1e10)) ||
    (d.watchMode!==undefined && d.watchMode!=='local' && d.watchMode!=='spin'))return false
  if(d.actors!==undefined && (!d.actors || typeof d.actors!=='object' || Array.isArray(d.actors) ||
    !Object.entries(d.actors).every(([key,n])=>actors.includes(key as Actor) && between(n,0,4) && (key!=='clock'||n===0||n===1))))return false
  if((d.shot!==undefined && !between(d.shot,1,600)) || (d.ease!==undefined && !between(d.ease,0,100)))return false
  if(![d.x,d.y].every(n=>between(n,-1e7,1e7)) || !Number.isSafeInteger(d.seed) ||
    !Number.isInteger(d.preset) || !between(d.preset,-1,PRESETS.length-1) ||
    (d.effect!==undefined && !['off','dissolve','wave'].includes(d.effect)) ||
    (d.pointer!==undefined && !['off','ripple','scatter','operate'].includes(d.pointer)) ||
    !between(d.size,40,220) || !between(d.speed,.1,4) || !between(d.angle,-90,90) ||
    !between(d.gap,0,50) || ![d.strength,d.relief,d.density].every(n=>between(n,0,100)) ||
    !validFontSize(d.fontSize) || (d.letterFace!==undefined && d.letterFace!=='classic' && d.letterFace!=='mono') ||
    typeof d.spectrum!=='boolean' || typeof d.text!=='string' || d.text.length>80 ||
    typeof d.ratio!=='string' || typeof d.layout!=='string' || typeof d.move!=='string' ||
    !Object.hasOwn(RATIOS,d.ratio) || !Object.hasOwn(LAYOUTS,d.layout) || !Object.hasOwn(MOVES,d.move) ||
    !d.palette || typeof d.palette.name!=='string' || d.palette.name.length>24 ||
    ![d.palette.light,d.palette.base,d.palette.ink].every(c => typeof c==='string' && /^#[\da-f]{6}$/i.test(c))) return false
  const shifts=d.offsets??{}, slots=d.slots??{}
  if(typeof shifts!=='object' || Array.isArray(shifts) || !Object.values(shifts).every(v=>
    Array.isArray(v)&&v.length===2&&v.every(n=>Number.isInteger(n)&&between(n,-1e7,1e7))))return false
  if(typeof slots!=='object' || Array.isArray(slots) || !Object.values(slots).every(s=>s &&
    typeof s.template==='string' && [s.w,s.h].every(n=>Number.isInteger(n)&&between(n,1,32))))return false
  if(!Array.isArray(d.custom) || !d.custom.every(validIcon) || !Array.isArray(d.ids) || (!d.ids.length && (d.layout!=='plain'||d.move==='tour')))return false
  if(d.positionCount!==undefined && (!Number.isInteger(d.positionCount) ||
    !between(d.positionCount,1,Math.min(POSITIONS[d.layout].length,d.ids.length))))return false
  const own=new Set(d.custom.map(c=>c.id))
  return own.size===d.custom.length && new Set(d.ids).size===d.ids.length &&
    d.ids.every(id=>typeof id==='string' && (Object.hasOwn(BY_ID,id)||own.has(id)))
}
