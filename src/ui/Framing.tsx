import { useState } from 'react'
import { toast } from 'sonner'
import { Repeat, RotateCcw, ChevronLeft, ChevronRight, Copy, ClipboardPaste, ArrowLeftRight } from 'lucide-react'
import { type Design, shotLength } from '../art/design'
import { framingAt, setFraming, trimMove, type Framing as FramingData, type PoseKey, type FramingPoint, type Trim } from '../art/framing'
import { Range } from './parts'
import { clips } from '../art/tracks'

export type PreviewRange={index:number;start:number;end:number}
export type CameraTools={
  frame:Design;fraction:number;keyframe?:PoseKey;position:(key?:PoseKey)=>void
  commit:(frame:Design,at:number,group?:string)=>void
  preview:()=>void;looping:boolean
}

function NumberBox({name,value,change,min,max,unit,step=.1}:{name:string;value:number;change:(v:number)=>void;min:number;max:number;unit:string;step?:number}){
  const [draft,set]=useState<string>()
  function apply(next:number){
    if(Number.isFinite(next))change(Math.min(max,Math.max(min,Number(next.toFixed(3)))))
    set(undefined)
  }
  return <label className="number-box">{name}
    <span><input aria-label={name} inputMode="decimal" value={draft??Number(value.toFixed(2))}
      onFocus={e=>e.target.select()} onChange={e=>set(e.target.value)}
      onBlur={()=>{if(draft?.trim())apply(Number(draft));else set(undefined)}}
      onKeyDown={e=>{
        if(e.key==='Enter')e.currentTarget.blur()
        if(e.key==='Escape'){e.stopPropagation();set(undefined);e.currentTarget.select()}
        if(e.key==='ArrowUp'||e.key==='ArrowDown'){
          e.preventDefault()
          apply(value+(e.key==='ArrowUp'?1:-1)*step*(e.shiftKey?10:1))
        }
      }}/>{unit}</span>
  </label>
}

export function Framing({frame,fraction,keyframe,position,commit,preview,looping,copied,copy}:CameraTools & {copied?:FramingData;copy:(data:FramingData)=>void}){
  const {clip,data,start,end}=framingAt(frame,fraction)
  const length=shotLength(frame)
  const list=clips(frame,'move')
  const i=list.findIndex(item=>item.at===clip.at)
  const key=keyframe??'from'
  const point=data[key]
  const adjust=(change:Partial<FramingPoint>)=>{
    const d=setFraming(frame,fraction,{...data,[key]:{...point,...change}})
    commit(d,key==='from'?start:Math.min(end,clip.end-1e-7),'pose'+key+Object.keys(change)[0])
    position(key)
  }
  const trim=(mode:Trim,n:number)=>{
    position()
    const next=trimMove(frame,fraction,mode,n/length)
    const r=framingAt(next,fraction)
    commit(next,(r.start+r.end)/2,'motion'+mode)
  }
  const paste=(data:FramingData)=>{
    const next=setFraming(frame,fraction,data)
    const r=framingAt(next,fraction)
    commit(next,(r.start+r.end)/2)
  }
  const reset=()=>{
    position()
    commit(setFraming(frame,fraction),(clip.at+clip.end)/2)
  }
  return <div className="framing">
    <div className="row">
      <div className="clip-pager">
        {[-1,1].map(dir=>{
          const other=list[i+dir]
          return <button key={dir} aria-label={dir<0?'上一段运镜':'下一段运镜'} disabled={!other} onClick={()=>{
            position()
            commit(frame,(other.at+other.end)/2)
          }}>{dir<0?<ChevronLeft/>:<ChevronRight/>}</button>
        })}
        <span>运镜 {i+1}/{list.length}</span>
      </div>
      <button className="small-link" aria-pressed={looping} onClick={preview}><Repeat size={14}/>{looping?'停止循环':'循环选段'}</button>
    </div>
    <div className="framing-numbers">
      <NumberBox name="入点" value={start*length} min={clip.at*length} max={end*length} unit="s" change={n=>trim('start',n)}/>
      <NumberBox name="持续" value={(end-start)*length} min={.1} max={(clip.end-start)*length} unit="s" change={n=>trim('length',n)}/>
      <NumberBox name="出点" value={end*length} min={start*length} max={clip.end*length} unit="s" change={n=>trim('end',n)}/>
    </div>
    <div className="row">
      <div className="binary equal frame-keys">
        {(['from','to'] as const).map(k=><button key={k} aria-pressed={keyframe===k} onClick={()=>position(k)}>{k==='from'?'起点':'终点'}</button>)}
      </div>
      <button className="small-link" onClick={reset} title="还原选段的时长、偏移与缩放"><RotateCcw size={13}/>重置运镜</button>
    </div>
    <div className="framing-numbers" key={key}>
      <NumberBox name="水平 X" value={point.x} min={-500} max={500} unit="" step={1} change={x=>adjust({x})}/>
      <NumberBox name="垂直 Y" value={point.y} min={-500} max={500} unit="" step={1} change={y=>adjust({y})}/>
      <NumberBox name="缩放" value={point.zoom} min={25} max={400} unit="%" step={1} change={zoom=>adjust({zoom})}/>
    </div>
    <Range label="取景缩放" value={point.zoom} min={25} max={400} unit="%" change={zoom=>adjust({zoom})}/>
    <div className="frame-actions">
      <button title="交换起点和终点的偏移与缩放" onClick={()=>paste({...data,from:data.to,to:data.from})}><ArrowLeftRight/>互换首尾</button>
      <button title="复制首尾取景和相对时间" onClick={()=>{
        const {start,end,from,to}=data
        copy({start,end,from,to})
        toast.success('已复制取景和相对时间')
      }}><Copy/>复制取景</button>
      <button disabled={!copied} title="按当前片段长度等比粘贴，保留运动类型" onClick={()=>copied&&paste(copied)}><ClipboardPaste/>粘贴取景</button>
    </div>
    <small>点起点或终点，在预览中拖动取景。入点和出点按本幕计时，区间外保持首尾取景。</small>
  </div>
}
