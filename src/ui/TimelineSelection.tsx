import { useContext, useEffect, useMemo, useState, type PointerEvent as Down, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Repeat, ChevronDown, ClipboardPaste, Copy, Group, BoxSelect, Trash2, X } from 'lucide-react'
import { Popover } from '@base-ui/react/popover'
import { toast } from 'sonner'
import { allMarks, collect, deleteSelection, placeSelection, type Mark, type Result, type Selection, type Sheet } from '../art/keySelection'
import { clamp, roundTime } from '../art/timeline'
import { sceneName } from '../art/playlist'
import { NumericEdit } from './NumberInput'
import { Popup } from './parts'
import { names, type Tools } from './trackTools'

type Capture=(e:Down,move:(delta:number,event:PointerEvent)=>void,done:(cancel:boolean)=>void)=>void
type Box={left:number;top:number;width:number;height:number}
type Shift={delta:number;copy:boolean;x:number;y:number}
const empty=new Set<Mark>()
const seconds=(s:number)=>roundTime(s)+' 秒'
const summary=(s:Selection)=>{
  const tracks=new Set(s.parts.map(p=>names[p.lane]))
  const actions=s.parts.reduce((n,p)=>n+p.events.length,0)
  return [...tracks].join('、')+' · '+(s.count-actions)+' 帧'+(actions?' · '+actions+' 个动作':'')+' · '+seconds(s.end-s.start)
}

export function useTimelineSelection(t:Tools,grid:RefObject<HTMLDivElement|null>,scale:number,capture:Capture){
  const begin=useContext(NumericEdit)
  const {frames,score}=t
  const sheet=useMemo(():Sheet=>({move:t.items('move'),cameraSpeed:t.items('cameraSpeed'),
    effect:t.items('effect'),pointer:t.items('pointer')}),[frames,score])
  const [picked,setPicked]=useState<{score:Tools['score'];frames:Tools['frames'];marks:Set<Mark>;batch:boolean}>()
  const {packet:clipboard,store}=t.clipboard
  const [armed,arm]=useState(false)
  const [box,setBox]=useState<Box>()
  const [shift,setShift]=useState<Shift>()
  const [fit,setFit]=useState(false)
  useEffect(()=>setFit(false),[clipboard])
  const marks=picked?.frames===frames&&picked.score===score?picked.marks:empty
  const selection=useMemo(()=>collect(sheet,marks),[sheet,marks])
  const batch=picked?.batch&&selection
  const bindings:Mark[]=[]
  function marker(m:Mark){
    return {'data-mark':bindings.push(m)-1,'data-picked':marks.has(m)||undefined}
  }
  function clear(){setPicked(undefined);arm(false)}
  function choose(set:Set<Mark>,group=true){
    setPicked(set.size?{frames,score,marks:set,batch:group}:undefined)
  }
  function focus(s:Selection,at=s.start){
    const part=s.parts[0]
    if(part.lane==='pointer')t.setMouseTab(part.keys.length?'path':'events')
    t.go(part.lane,clamp(at,0,t.total-1e-6))
  }
  function selectClip(){
    if(!t.r)return
    const set=new Set(allMarks(t.r))
    choose(set)
    arm(false)
    focus(collect(sheet,set)!)
  }
  function copy(cut=false){
    const packet=selection??(t.r&&collect(sheet,new Set(allMarks(t.r))))
    if(!packet)return
    if(cut&&!apply(deleteSelection(sheet,score,packet)))return
    store(packet)
    toast((cut?'已剪切':'已复制')+summary(packet),{id:'keys'})
  }
  function apply(result:Result){
    if('error' in result){toast.warning(result.error,{id:'keys'});return false}
    const edit=begin(()=>{})
    t.write(result.score)
    const updated={...sheet,...result.score}
    const next=collect(updated,result.marks)
    if(next)focus(next,result.time)
    else t.go(result.lane,clamp(result.time,0,t.total-1e-6))
    edit.finish(false)
    // Retain exactly the new marks for a second drag or a repeat paste.
    setPicked(next?{frames,score:result.score,marks:result.marks,batch:true}:undefined)
    arm(false)
    return true
  }
  function paste(time:number,length?:number){
    if(!clipboard)return
    const duration=clipboard.end-clipboard.start
    const factor=length&&duration>0?length/duration:1
    if(apply(placeSelection(sheet,score,clipboard,t.total,time,'paste',factor)))
      toast('已粘贴到 '+seconds(time)+' · '+clipboard.count+' 项',{id:'keys'})
  }
  function move(s:Selection,delta:number,copy=false){
    const time=clamp(s.start+delta,0,t.total-(s.end-s.start))
    if(Math.abs(time-s.start)<1e-7)return
    apply(placeSelection(sheet,score,s,t.total,time,copy?'paste':'move'))
  }
  function slide(e:Down,packet:Selection){
    let delta=0
    const duplicate=e.altKey
    capture(e,(seconds,event)=>{
      delta=Math.abs(seconds*scale)<2?0:roundTime(seconds)
      if(!event.shiftKey&&delta){
        // Both ends of the group can snap to a preset boundary.
        let closest=Math.min(.25,5/scale)
        for(const at of [...t.spans.map(span=>span.start),t.total])for(const from of [packet.start,packet.end]){
          const dist=Math.abs(at-from-seconds)
          if(dist<closest){closest=dist;delta=at-from}
        }
      }
      delta=clamp(delta,-packet.start,t.total-packet.end)
      setShift({delta,copy:duplicate,x:clamp(event.clientX,88,innerWidth-88),y:Math.max(40,event.clientY)})
    },cancel=>{
      setShift(undefined)
      if(!cancel)move(packet,delta,duplicate)
    })
  }
  function marquee(e:Down,hit:Mark|undefined){
    const el=grid.current!,rect=el.getBoundingClientRect()
    const x=e.clientX-rect.left,y=e.clientY-rect.top
    const add=e.shiftKey||e.ctrlKey||e.metaKey
    const initial=add?marks:empty
    const hits=Array.from(el.querySelectorAll<HTMLElement>('[data-mark]'),node=>{
      const b=node.getBoundingClientRect()
      const pad=node.classList.contains('mouse-drag')?0:b.width/2
      return {mark:bindings[Number(node.dataset.mark)],left:b.left-rect.left+pad,right:b.right-rect.left-pad,y:b.top-rect.top+b.height/2}
    })
    let found:Set<Mark>|undefined
    capture(e,(delta,event)=>{
      const dx=delta*scale,dy=event.clientY-e.clientY
      if(!found&&Math.hypot(dx,dy)<3)return
      const left=Math.min(x,x+dx),top=Math.min(y,y+dy),width=Math.abs(dx),height=Math.abs(dy)
      setBox({left,top,width,height})
      found=new Set(initial)
      for(const p of hits)if(p.left<=left+width+3&&p.right>=left-3&&p.y>=top-4&&p.y<=top+height+4)found.add(p.mark)
      choose(found)
    },cancel=>{
      setBox(undefined)
      if(cancel){setPicked(picked);return}
      if(!found&&hit){
        found=new Set(initial)
        if(found.has(hit))found.delete(hit)
        else found.add(hit)
      }
      choose(found??new Set(initial))
      if(found?.size){
        arm(false)
        focus(collect(sheet,found)!)
      }else if(!found&&!add){
        const row=(e.target as HTMLElement).closest<HTMLElement>('[data-lane]')
        if(row)t.go(row.dataset.lane as Tools['lane'],clamp(x/scale,0,t.total-1e-6))
      }
    })
  }
  function down(e:Down){
    if(e.button!==0||!e.isPrimary)return
    if(document.activeElement instanceof HTMLInputElement)document.activeElement.blur()
    const node=e.target as HTMLElement
    const row=node.closest('[data-lane]')
    if(!row){
      if(node===grid.current){marquee(e,undefined);return}
      if(!node.closest('.ruler'))clear()
      return
    }
    const button=node.closest<HTMLElement>('[data-mark]')
    const hit=button?bindings[Number(button.dataset.mark)]:undefined
    if(hit&&batch&&marks.has(hit)&&!e.metaKey&&!e.ctrlKey&&!e.shiftKey&&!armed){
      slide(e,batch)
      return
    }
    if(armed||e.ctrlKey||e.metaKey||hit&&e.shiftKey||node===row){
      marquee(e,hit)
      return
    }
    if(hit)choose(new Set([hit]),false)
    else clear()
  }
  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.defaultPrevented||e.isComposing||e.altKey||box||shift||document.querySelector(':is([role=dialog],.popover):not([data-ending-style])')||
        (e.target instanceof HTMLElement&&e.target.closest('input:not([type=range]),textarea,select,[contenteditable]')))return
      const cmd=e.ctrlKey||e.metaKey
      let action:(()=>void)|undefined
      if(cmd&&!e.shiftKey){
        if(e.code==='KeyA'&&t.r)action=selectClip
        if(e.code==='KeyC'&&(selection||t.r)&&!window.getSelection()?.toString())action=()=>copy()
        if(e.code==='KeyX'&&batch)action=()=>copy(true)
        if(e.code==='KeyV'&&clipboard)action=()=>paste(t.playhead())
      }else if(!cmd){
        if(e.code==='KeyB')action=()=>arm(!armed)
        if(e.key==='Escape'&&(armed||selection))action=clear
        if(batch&&(e.key==='Backspace'||e.key==='Delete'))action=()=>apply(deleteSelection(sheet,score,batch))
        if(batch&&['ArrowLeft','ArrowRight'].includes(e.key))action=()=>move(batch,(e.shiftKey?.1:.01)*(e.key==='ArrowLeft'?-1:1))
      }
      if(!action)return
      e.preventDefault()
      e.stopPropagation()
      if(!e.repeat||e.key.startsWith('Arrow'))action()
    }
    window.addEventListener('keydown',key,true)
    return ()=>window.removeEventListener('keydown',key,true)
  })
  const buttons=<>
    <button aria-label="框选关键帧" className="box-tool" title="B · 拖出选框，可跨轨道。Shift 加选" aria-pressed={armed}
      onClick={()=>arm(!armed)}><BoxSelect/><span>框选</span></button>
    {(t.r||batch)&&<button aria-label="选整段" title="选中当前片段全部关键帧和鼠标动作 · ⌘A" disabled={!t.r}
      onClick={selectClip}><Group/><span>选整段</span></button>}
    {batch&&<button className="picked-count" title={summary(batch)+' · 循环预览选区'} aria-label={t.loop?'停止循环选区':'循环预览选区'}
      aria-pressed={!!t.loop} disabled={batch.end<=batch.start}
      onClick={()=>t.preview({start:batch.start,end:batch.end})}><Repeat/>已选 {batch.count} 项</button>}
    <button aria-label="复制关键帧" title={'复制'+(selection?'选中项':'整段关键帧和动作')+' · ⌘C'} disabled={!selection&&!t.r}
      onClick={()=>copy()}><Copy/><span>复制</span></button>
    {clipboard&&<div className="paste-keys">
      <button aria-label="粘贴到播放头" title={'粘贴到播放头 · ⌘V · '+summary(clipboard)}
        onClick={()=>paste(t.playhead())}><ClipboardPaste/><span>粘贴</span></button>
      <Popup label="粘至预设" side="top" trigger={<ChevronDown/>} popupClass="paste-menu">
        <div className="paste-head">
          <strong>粘至预设开头</strong>
          <small>{summary(clipboard)}</small>
          {clipboard.end>clipboard.start&&<div className="binary equal">
            <button aria-pressed={!fit} onClick={()=>setFit(false)}>原时长</button>
            <button aria-pressed={fit} onClick={()=>setFit(true)}>适配时长</button>
          </div>}
          <small>{fit?'按比例缩放整组选区':'保留时间间隔，允许跨幕'} · 同轨重叠会覆盖</small>
        </div>
        {t.spans.map(s=><Popover.Close key={s.index} className="choice"
          disabled={!fit&&s.start+clipboard.end-clipboard.start>t.total+1e-7}
          onClick={()=>paste(s.start,fit?s.length:undefined)}>
          <span>{s.index+1} · {sceneName(s.frame)}</span><small>{seconds(s.length)}</small>
        </Popover.Close>)}
      </Popup>
    </div>}
    {batch&&<>
      <button aria-label="删除选中项" title="删除选中项 · Delete" onClick={()=>apply(deleteSelection(sheet,score,batch))}><Trash2/></button>
      <button aria-label="取消选择" title="取消选择 · Esc" onClick={clear}><X/></button>
    </>}
  </>
  const overlay=<>
    {box&&<div className="key-marquee" style={box}/>}
    {shift&&batch&&createPortal(<div className="batch-readout" style={{left:shift.x,top:shift.y}}>
      {shift.copy?'复制':'移动'} {shift.delta>=0?'+':''}{seconds(shift.delta)} · {seconds(batch.start+shift.delta)}
    </div>,document.body)}
  </>
  return {buttons,overlay,marker,down,batch,clear,armed,box,shift,marks}
}
