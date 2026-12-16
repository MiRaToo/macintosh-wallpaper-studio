import { Bitmap, type Glyph } from './bitmap'
import { cuts, condensed, terminal, type Letter, type LetterFace } from './typefaces'

export type Lettering = { text: string; face: LetterFace; stacked: boolean; fontSize?:number }
export const ideographic=(text:string)=>/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(text)

const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter():null
function characters(text:string){
  const str=text.normalize('NFC').trim().replace(/[！-～]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0))
  return segmenter ? Array.from(segmenter.segment(str),s=>s.segment) : [...str]
}

// Unmapped characters (including Chinese) get their own square. Rasterize
// at 4×, retaining thin local peaks that would vanish at a flat threshold.
const otherLetters=new Map<string,Letter>()
function systemLetter(char:string,em:number,cap:number):Letter {
  const key=[char,em,cap].join('/')
  const cached=otherLetters.get(key)
  if(cached)return cached
  const missing=(cap===10?cuts.classic:cuts.small).get('?')!
  if(typeof document==='undefined')return missing
  const canvas=document.createElement('canvas')
  const scale=4, side=em+6, cjk=ideographic(char)
  canvas.width=canvas.height=side*scale
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  if(!ctx)return missing
  ctx.font=(cjk?'400 ':'600 ')+em*scale+'px "PingFang SC","Microsoft YaHei",sans-serif'
  ctx.textAlign='center'
  ctx.textBaseline='alphabetic'
  const baseline=3+Math.round(em*.86)
  ctx.fillText(char,canvas.width/2,baseline*scale)
  const {data}=ctx.getImageData(0,0,canvas.width,canvas.height)
  const alpha=new Float32Array(side*side)
  for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++)
    alpha[(y>>2)*side+(x>>2)]+=data[4*(y*canvas.width+x)+3]/(255*scale*scale)
  const solid=cjk ? .57 : .42, thin=cjk ? .3 : .2
  const b=new Bitmap(side,side)
  let top=side
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    const i=y*side+x, a=alpha[i]
    const peak=(d:number)=>a>alpha[i-d] && a>=alpha[i+d] && (!cjk || a-Math.min(alpha[i-d],alpha[i+d])>.16)
    if(a>=solid || (a>=thin && (peak(1)||peak(side)))){
      b.dot(x,y)
      top=Math.min(top,y)
    }
  }
  const bits=b.glyph()
  const letter=bits.length?{bits,top:cap+top-baseline}:missing
  if(otherLetters.size>=384)otherLetters.clear()
  otherLetters.set(key,letter)
  return letter
}

type Metrics={cap:7|9|10;mono:boolean;em:number;size?:number}

// Snap glyph edges to the destination grid. Never filter neighbouring
// letters together. A 1px vertical or horizontal stroke always survives.
function enlarge(letter:Letter,cap:number,size:number):Letter{
  if(cap===size)return letter
  const {bits,top}=letter
  const scale=size/cap
  const edge=(n:number)=>Math.round(n*scale)
  const width=Math.floor(bits[0].length*scale)
  const height=edge(top+bits.length)-edge(top)
  const rows=Array.from({length:height},(_,y)=>{
    const src=bits[Math.floor((y+.5)*bits.length/height)]
    return Array.from({length:width},(_,x)=>src[Math.floor((x+.5)*src.length/width)]).join('')
  })
  return {bits:rows,top:edge(top)}
}
type Cell=Letter & {advance:number; inset:number; char:string}
function typeset(chars:string[],{cap,mono,em,size=cap}:Metrics):Cell[]{
  const spacing=Math.max(1,Math.round(size/cap))
  const pitch=Math.floor(5*size/cap)+spacing
  const cut=mono?terminal:cap===10?cuts.classic:cap===9?condensed:cuts.small
  return chars.map(char=>{
    if(/\s/u.test(char))return {bits:[],top:0,inset:0,advance:mono?pitch:Math.round(size*.4),char}
    const native=cut.get(char)
    const {bits,top}=native?enlarge(native,cap,size):systemLetter(char,em,size)
    const width=bits[0].length
    const advance=mono?Math.max(pitch,width+spacing):width+spacing
    return {bits,top,advance,char,inset:Math.floor((advance-spacing-width)/2)}
  })
}
const measure=(cells:Cell[])=>Math.max(0,cells.reduce((n,c)=>n+c.advance,0)-1)
function print(cells:Cell[]):Glyph {
  if(!cells.length)return []
  const top=Math.min(...cells.map(c=>c.top))
  const bottom=Math.max(...cells.map(c=>c.top+c.bits.length))
  const b=new Bitmap(measure(cells),bottom-top)
  let x=0
  for(const c of cells){
    b.paste(c.bits,x+c.inset,c.top-top)
    x+=c.advance
  }
  return b.glyph()
}

function metrics(size:number,face:LetterFace):Metrics{
  return {cap:face==='mono'||size<=10?7:10,mono:face==='mono',em:Math.min(size,15)}
}

// Menu labels step down to the small cut before adding an ellipsis. Never
// shrink just the horizontal axis, even on a very long Finder filename.
export function pixelText(text:string,maxWidth=130,fontSize=13,face:LetterFace='classic'):Glyph{
  const chars=characters(text)
  let style=metrics(fontSize,face)
  let cells=typeset(chars,style)
  if(measure(cells)>maxWidth && fontSize>10){
    style=metrics(10,face)
    cells=typeset(chars,style)
  }
  if(measure(cells)>maxWidth){
    const end=typeset(['…'],style)
    while(cells.length && measure([...cells,...end])>maxWidth)cells.pop()
    if(measure(end)>maxWidth)return []
    cells.push(...end)
  }
  return print(cells)
}

// Choose balanced line breaks by actual advances. Prefer breaking on spaces
// and keep closing punctuation with its word. Greetings are at most 24 chars.
function wrap(cells:Cell[],width:number,maxRows:number):Cell[][]|undefined {
  if(measure(cells)<=width)return [cells]
  const best=new Map<number,{cost:number;lines:Cell[][]}>()
  best.set(0,{cost:0,lines:[]})
  for(let i=0;i<cells.length;i++){
    const before=best.get(i)
    if(!before||before.lines.length===maxRows)continue
    for(let j=i+1;j<=cells.length;j++){
      const line=cells.slice(i,j)
      const slack=width-measure(line)
      if(slack<0)break
      if(!line.at(-1)!.bits.length)continue
      let next=j
      while(next<cells.length&&!cells[next].bits.length)next++
      const current=cells[j-1].char, following=cells[next]?.char??''
      const splitWord=next===j && /[a-z0-9]/i.test(current)&&/[a-z0-9]/i.test(following)
      const punct=/^[，。？！,.!?、)\]]/u.test(following)
      const cost=before.cost+slack*slack+width*width*(punct ? 1.4 : splitWord ? .65 : 0)
      if(cost<(best.get(next)?.cost??Infinity))best.set(next,{cost,lines:[...before.lines,line]})
    }
  }
  return best.get(cells.length)?.lines
}
export function textRows(text:string,width:number,font:number,small:number,face:LetterFace='classic'):Glyph[]{
  const chars=characters(text)
  const hasCJK=ideographic(text)
  // Room for a double-size small cut on a single MacWrite line.
  if(font>=17&&!hasCJK){
    const large=print(typeset(chars,metrics(9,face)))
    if(large.length && large.length<=9 && large[0].length*2<=width)
      return [new Bitmap(large[0].length*2,large.length*2).paste(large,0,0,2).glyph(false)]
  }
  const full=typeset(chars,metrics(font,face))
  if(measure(full)<=width)return [print(full)]
  for(const size of [small,13,10]){
    const lines=wrap(typeset(chars,metrics(size,face)),width,3)
    if(lines)return lines.map(print)
  }
  return [pixelText(text,width,10,face)]
}

function markParts(chars:string[],count:number){
  let split=count===1?chars.length:Math.ceil(chars.length/2)
  if(count===2 && chars.some(ideographic)){
    // Keep the word together in a mixed mark such as “你好Mac”.
    for(let i=1;i<chars.length;i++){
      if(ideographic(chars[i])!==ideographic(chars[i-1]) && Math.abs(i-chars.length/2)<=1){
        split=i
        break
      }
    }
  }
  return [chars.slice(0,split),chars.slice(split)].filter(s=>s.length)
}

// Fit the entire mark to its destination. When an icon moves from the
// drawing board to a small toolbar, typeset it again at native resolution.
function autoIcon(text:string,face:LetterFace,stacked:boolean,width:number,height:number){
  const chars=characters(text)
  if(!chars.length)return {glyph:[],size:10}
  const cjk=ideographic(text)
  const mono=face==='mono'
  const rows=chars.length>1&&(stacked||(cjk&&chars.length>2))?[2,1]:[1,2]
  for(const count of rows){
    if(count>chars.length)continue
    const parts=markParts(chars,count)
    const styles:Metrics[]=cjk
      ? [...(chars.length===1?[29,24,20]:[]),15,13,11,10,9,8].map(em=>({...metrics(em,face),em}))
      : mono?[metrics(10,face)]:[metrics(14,face),{cap:9,mono:false,em:12},metrics(10,face)]
    let best:Glyph=[],score=0,size=0
    for(const style of styles){
      const lines=parts.map(s=>print(typeset(s,style))).filter(g=>g.length)
      if(!lines.length)continue
      const w=Math.max(...lines.map(g=>g[0].length))
      const gap=2
      const h=lines.reduce((n,g)=>n+g.length,0)+gap*(lines.length-1)
      const zoom=Math.min(Math.floor(width/w),Math.floor(height/h),Math.floor(height/style.cap),cjk?1:4)
      const value=zoom*(cjk?style.em:style.cap===10?11:style.cap)
      if(value<=score)continue
      const b=new Bitmap(w*zoom,h*zoom)
      let y=0
      for(const g of lines){
        b.paste(g,Math.floor((w-g[0].length)*zoom/2),y,zoom)
        y+=(g.length+gap)*zoom
      }
      best=b.glyph()
      score=value
      size=(cjk?style.em:style.cap)*zoom
      if(cjk)break
    }
    if(best.length)return {glyph:best,size}
  }
  return {glyph:[],size:7}
}

export type TextArea='hello'|'write'|'desktop'|'icon'|'stacked'
export type Setting={lines:Glyph[];stops:number[][];size:number;gap:number;height:number}
const areas={
  hello:{w:122,h:66,max:32},write:{w:132,h:72,max:32},
  desktop:{w:54,h:17,max:14},icon:{w:32,h:32,max:32},stacked:{w:32,h:32,max:32},
}

// Test the same line breaks and grid sizes for the control, preview and
// export. Keep the filename on one line, with the Finder ellipsis.
function layoutAt(chars:string[],face:LetterFace,area:TextArea,size:number,width:number,height:number):Setting|undefined{
  const mark=area==='icon'||area==='stacked'
  const mono=face==='mono'
  const cap=mono||size<9?7:size===9?9:10
  const style:Metrics={cap,mono,em:size,size}
  const gap=mark?2:Math.max(3,Math.round(size*.2))
  function arrange(style:Metrics){
    let rows:Cell[][]|undefined
    if(mark){
      const two=chars.length>1 && (area==='stacked'||(chars.length>2&&chars.some(ideographic)))
      rows=markParts(chars,two?2:1).map(part=>typeset(part,style))
    }else{
      const cells=typeset(chars,style)
      if(area==='desktop'){
        if(measure(cells)>width){
          const end=typeset(['…'],style)
          while(cells.length && measure([...cells,...end])>width)cells.pop()
          cells.push(...end)
        }
        rows=[cells]
      }else rows=wrap(cells,width,3)
    }
    if(!rows)return
    const lines=rows.map(print).filter(g=>g.length)
    if(!lines.length||lines.some(g=>g[0].length>width))return
    const h=lines.reduce((sum,g)=>sum+g.length,0)+gap*(lines.length-1)
    if(h<=height){
      const stops=rows.filter(row=>row.some(c=>c.bits.length)).map(row=>{
        let x=0
        return row.map(c=>x+=c.advance)
      })
      return {lines,stops,size,gap,height:h}
    }
  }
  const narrow:Metrics={...style,cap:9}
  if(mark)return arrange(style)??(cap===10?arrange(narrow):undefined)
  // Prefer the condensed cut to orphaning a letter or dropping the
  // end of a filename. Long unspaced text can still use all three rows.
  const words=area==='desktop'?[chars]:chars.join('').split(/\s+/).map(characters)
  const fits=(m:Metrics)=>words.every(word=>measure(typeset(word,m))<=width)
  if(fits(style))return arrange(style)
  if(cap===10 && fits(narrow))return arrange(narrow)??arrange(style)
  if(area!=='desktop' && size>7 && words.length>1 && words.some(word=>{
    if(!/^[a-z0-9'!?,.-]+$/i.test(word.join('')))return false
    return measure(typeset(word,cap===10?narrow:style))>width
      && measure(typeset(word,metrics(7,face)))<=width
  }))return
  return arrange(style)
}

export function sizedText(text:string,face:LetterFace='classic',area:TextArea,requested:number,
  width=areas[area].w,height=areas[area].h):Setting|undefined{
  const chars=characters(text)
  if(!chars.length)return
  for(let size=Math.min(requested,areas[area].max);size>=7;size--){
    const setting=layoutAt(chars,face,area,size,width,height)
    if(setting)return setting
  }
}

// Derive a practical upper bound for the current words. Only recompute
// when the field, typeface, or destination changes, not on slider motion.
export function fontRange(text:string,face:LetterFace,area:TextArea){
  const {w,h,max}=areas[area]
  const chars=characters(text)
  if(!chars.length)return {min:7,max,auto:10}
  const mark=area==='icon'||area==='stacked'
  let auto:number
  if(mark)auto=autoIcon(text,face,area==='stacked',w,h).size
  else if(area==='desktop')auto=ideographic(text)?10:7
  else if(ideographic(text))auto=15
  else if(area==='write' && measure(typeset(chars,metrics(9,face)))*2<=w)auto=14
  else auto=face==='mono'?7:10
  let low=7,high=max
  while(low<high){
    const mid=Math.ceil((low+high)/2)
    if(layoutAt(chars,face,area,mid,w,h))low=mid
    else high=mid-1
  }
  return {min:7,max:low,auto:Math.min(low,auto)}
}

export function letterIcon(text:string,face:LetterFace='classic',stacked=false,width=32,height=32,fontSize?:number):Glyph{
  if(fontSize!==undefined){
    const area=stacked?'stacked':'icon'
    const setting=sizedText(text,face,area,fontSize,width,height)
    if(setting){
      const {lines,gap,height:h}=setting
      const b=new Bitmap(width,h)
      let y=0
      for(const g of lines){
        b.paste(g,Math.floor((width-g[0].length)/2),y)
        y+=g.length+gap
      }
      return b.glyph()
    }
  }
  return autoIcon(text,face,stacked,width,height).glyph
}
