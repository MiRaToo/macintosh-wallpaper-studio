import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { Check, Eraser, FlipHorizontal2, ImagePlus, Pencil, Redo2, Trash2, Undo2, Type } from 'lucide-react'
import { isDynamic } from '../art/actors'
import { type PixelIcon } from '../art/icons'
import { type Glyph, type Point } from '../art/bitmap'
import { ideographic, letterIcon, pixelText, type Lettering } from '../art/typography'
import type { LetterFace } from '../art/typefaces'
import { centerGlyph, DRAW_SIZE as N, localPixels, quantize, stroke, trimGlyph } from '../art/ink'
import { uniqueId } from '../state'
import { Pixel, Range, Toggle, FontSize } from './parts'

type Props={
  source?:PixelIcon
  cancel:()=>void
  complete:(icon:PixelIcon,hero?:boolean)=>void
  canPromote?:boolean
  swap?:()=>void
  remove?:()=>void
}

type Brush = { start:Glyph; prev:Point; id:number; erase:boolean }
export default function PixelEditor(props:Props) {
  if(props.source&&isDynamic(props.source.id))return null
  return <StaticPixelEditor {...props}/>
}

function StaticPixelEditor({source,cancel,complete,swap,remove,canPromote}:Props) {
  const [glyph,set]=useState<Glyph>(()=>centerGlyph(source?.glyph))
  const [name,label]=useState(source?.name??'我的图案')
  const [undo,back]=useState<Glyph[]>([]), [redo,forward]=useState<Glyph[]>([])
  const [eraser,erase]=useState(false)
  const [photo,setPhoto]=useState<ImageData|null>(null)
  const [threshold,setThreshold]=useState(134)
  const [inverted,invert]=useState(false),[dither,setDither]=useState(false)
  const [typing,textMode]=useState(false), [letters,type]=useState('')
  const [face,setFace]=useState<LetterFace>('classic')
  const [stacked,stack]=useState(false)
  const [fontSize,setFontSize]=useState<number>()
  // Only pristine text boards can be re-typeset. Drawing creates a new
  // bitmap, undoing back to the original board restores its text settings.
  const [origins]=useState(()=>new WeakMap<Glyph,Lettering>(source?.lettering?[[glyph,source.lettering]]:[]))
  const [error,warn]=useState('')
  const [cell,focusCell]=useState<Point>([0,0])
  const paint=useRef<Brush|null>(null)
  const input=useRef<HTMLInputElement>(null)
  const canvas=useRef<HTMLCanvasElement>(null)
  const canStack=letters.trim().length>1 && !ideographic(letters)
  const lettering=typing?{text:letters.trim(),face,fontSize,stacked:canStack&&stacked}:photo?undefined:origins.get(glyph)
  const shown = photo?quantize(photo,threshold,inverted,dither):typing ? centerGlyph(letterIcon(letters,face,canStack&&stacked,N,N,fontSize)) : glyph
  const trimmed = trimGlyph(shown)

  useEffect(()=>{
    const c=canvas.current?.getContext('2d')
    if(!c)return
    c.clearRect(0,0,640,640)
    c.fillStyle='#212125'
    shown.forEach((row,y)=>{
      for(let x=0;x<row.length;x++) if(row[x]==='#') c.fillRect(x*20,y*20,20,20)
    })
    c.fillStyle='#91919c40'
    for(let i=1;i<N;i++) {
      c.fillRect(i*20,0,1,640)
      c.fillRect(0,i*20,640,1)
    }
  },[shown])
  function commit(next:Glyph,before=glyph) {
    if(next.join('')===before.join('') && (!origins.has(next)||origins.get(next)===origins.get(before))){
      set(before)
      return
    }
    back(h=>[...h.slice(-59),before]);forward([]);set(next)
  }
  function undoStroke(){
    if(!undo.length)return
    set(undo.at(-1)!);back(undo.slice(0,-1));forward([glyph,...redo])
  }
  function redoStroke(){
    if(!redo.length)return
    set(redo[0]);forward(redo.slice(1));back([...undo,glyph])
  }
  function position(e:ReactPointerEvent<HTMLCanvasElement>):Point {
    const b=e.currentTarget.getBoundingClientRect()
    const bound=(n:number)=>Math.min(N-1,Math.max(0,Math.floor(n*N)))
    return [bound((e.clientX-b.left)/b.width),bound((e.clientY-b.top)/b.height)]
  }
  function start(e:ReactPointerEvent<HTMLCanvasElement>){
    if(!e.isPrimary || paint.current || typing || photo)return
    e.currentTarget.setPointerCapture(e.pointerId)
    const p=position(e)
    paint.current={start:glyph,prev:p,id:e.pointerId,erase:e.button===2 || eraser}
    set(stroke(glyph,p,p,paint.current.erase));focusCell(p)
  }
  function move(e:ReactPointerEvent<HTMLCanvasElement>){
    const b=paint.current
    if(!b || b.id!==e.pointerId)return
    const p=position(e)
    const from=b.prev
    if(p[0]===from[0] && p[1]===from[1])return
    set(old=>stroke(old,from,p,b.erase));b.prev=p;focusCell(p)
  }
  function stop(e:ReactPointerEvent<HTMLCanvasElement>){
    if(paint.current?.id!==e.pointerId)return
    commit(glyph,paint.current.start);paint.current=null
  }
  function finish(hero=false) {
    if(!trimmed.length)return
    if(source && lettering===source.lettering && name===source.name && trimmed.join('/')===source.glyph.join('/'))return complete(source,hero)
    const autoName=lettering && (name==='我的图案'||name===source?.lettering?.text)
    complete({
      id:source?.group==='自制'?source.id:uniqueId(),
      name:autoName?lettering.text:name.trim().slice(0,16)||'我的图案',
      group:'自制',glyph:trimmed,lettering,
    },hero)
  }
  async function load(file?:File) {
    if(!file)return
    warn('')
    try {
      const data = await localPixels(file)
      setPhoto(data); textMode(false);invert(false);setThreshold(134);setDither(false)
      if(!trimGlyph(quantize(data,134,false,false)).length) invert(true)
    } catch(e) {warn((e as Error).message)}
  }
  function beginText(){
    const original=origins.get(glyph)
    type(original?.text??'')
    setFace(original?.face??'classic')
    stack(original?.stacked??false)
    setFontSize(original?.fontSize)
    textMode(true)
  }
  function leaveConversion(save:boolean) {
    if(save){
      if(lettering)origins.set(shown,lettering)
      commit(shown)
    }
    textMode(false);setPhoto(null);type('')
  }
  return <>
    <div className="dialog-scroll art-scroll" onKeyDown={e=>{
      if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z' && !(e.target instanceof HTMLInputElement)){
        e.preventDefault(); e.shiftKey?redoStroke():undoStroke()
      }
    }}>
      <div className="art-space">
        <div>
          <div className="paint-grid">
            <canvas width={640} height={640} ref={canvas} tabIndex={0}
              aria-label="32 × 32 像素画板。用方向键移动，空格涂抹，删除键擦除"
              onPointerDown={start} onPointerMove={move} onPointerUp={stop} onPointerCancel={stop}
              onLostPointerCapture={stop} onContextMenu={e=>e.preventDefault()}
              onKeyDown={e=>{
                if(typing||photo)return
                const [x,y]=cell
                if(e.key.startsWith('Arrow')) {
                  e.preventDefault()
                  focusCell([Math.max(0,Math.min(31,x+(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0))),
                    Math.max(0,Math.min(31,y+(e.key==='ArrowDown'?1:e.key==='ArrowUp'?-1:0)))])
                }
                if([' ','Backspace','Delete'].includes(e.key)) {
                  e.preventDefault()
                  commit(stroke(glyph,cell,cell,e.key===' ' ? eraser:true))
                }
              }}/>
            <span className="focus-cell" style={{left:cell[0]*100/N+'%',top:cell[1]*100/N+'%'}}/>
          </div>
          <div className="tools">
            <button className="icon-button" disabled={!!photo||typing} aria-label="画笔" title="画笔" aria-pressed={!eraser} onClick={()=>erase(false)}><Pencil/></button>
            <button className="icon-button" disabled={!!photo||typing} aria-label="橡皮擦" title="橡皮擦" aria-pressed={eraser} onClick={()=>erase(true)}><Eraser/></button>
            <span/>
            <button className="icon-button" aria-label="撤销笔画" title="撤销笔画" disabled={!undo.length||!!photo||typing} onClick={undoStroke}><Undo2/></button>
            <button className="icon-button" aria-label="重做笔画" title="重做笔画" disabled={!redo.length||!!photo||typing} onClick={redoStroke}><Redo2/></button>
            <button className="icon-button" aria-label="水平翻转" title="水平翻转" disabled={!!photo||typing} onClick={()=>commit(glyph.map(s=>[...s].reverse().join('')))}><FlipHorizontal2/></button>
            <button className="icon-button" aria-label="清空画板" title="清空画板" disabled={!!photo||typing||!trimmed.length} onClick={()=>commit(centerGlyph())}><Trash2/></button>
          </div>
        </div>
        <div className="art-inspector">
          <div className="art-result">
            <div><Pixel glyph={trimmed} size={38}/></div>
            <label>图案名称<input className="text-field" value={name} maxLength={16} aria-label="图案名称" onChange={e=>label(e.target.value)}/></label>
          </div>
          {photo || typing ? <>
            {photo && <>
              <Range label="明暗阈值" min={1} max={255} value={threshold} change={setThreshold}/>
              <div className="row">反相<Toggle label="反相" value={inverted} onChange={invert}/></div>
              <div className="row">点阵抖动<Toggle label="点阵抖动" value={dither} onChange={setDither}/></div>
            </>}
            {typing && <>
              <label className="field-label">文字内容<input className="text-field" aria-label="文字内容" value={letters} maxLength={5} onChange={e=>type(e.target.value)} placeholder="输入 1 至 5 个字" autoFocus/></label>
              <div className="field-label">英文字形
                <div className="binary letter-options" role="group" aria-label="英文字形">
                  {(['classic','mono'] as const).map(f=><button key={f} aria-pressed={face===f} onClick={()=>setFace(f)}>
                    <Pixel glyph={pixelText('Aa',32,13,f)} size={22}/>{f==='classic'?'经典':'等宽'}
                  </button>)}
                </div>
              </div>
              <FontSize text={letters} face={face} area={canStack&&stacked?'stacked':'icon'} value={fontSize} change={setFontSize}/>
              {canStack && <div className="row">分成两行<Toggle label="分成两行" value={stacked} onChange={stack}/></div>}
            </>}
            <div className="conversion">
              <button className="small-link" onClick={()=>leaveConversion(false)}>放弃转换</button>
              <button className="button secondary" disabled={!trimmed.length} onClick={()=>leaveConversion(true)}><Check size={16}/>继续绘制</button>
            </div>
          </> : <>
            <p className="muted">在 32 × 32 网格上绘制，或将图片和文字转换为像素图案。</p>
            <input type="file" hidden accept="image/jpeg,image/png,image/webp,image/avif,image/gif,image/bmp" ref={input}
              onChange={e=>{load(e.currentTarget.files?.[0]);e.currentTarget.value=''}}/>
            <button className="button secondary" onClick={()=>input.current?.click()}><ImagePlus size={17}/>导入图片</button>
            <button className="button secondary" onClick={beginText}><Type size={17}/>{origins.has(glyph)?'编辑文字':'生成文字'}</button>
            {error && <p className="error" role="alert">{error}</p>}
            {source&& <div className="icon-links">
              <button className="small-link" onClick={swap}>从图案库替换</button>
              {canPromote && <button className="small-link" title="以此图案为中心重新排列" disabled={!trimmed.length} onClick={()=>finish(true)}>设为主图</button>}
            </div>}
          </>}
        </div>
      </div>
    </div>
    <div className="dialog-footer">
      {remove && <button className="small-link danger" onClick={remove}>移除图案</button>}
      <span className="filler"/>
      <button className="button secondary" onClick={cancel}>取消</button>
      <button className="button primary" disabled={!trimmed.length} onClick={()=>finish()}>{source?'应用图案':'添加图案'}</button>
    </div>
  </>
}
