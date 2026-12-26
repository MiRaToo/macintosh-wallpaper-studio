import { useRef, useState, type PointerEvent } from 'react'
import { Pencil, RotateCcw, Undo2 } from 'lucide-react'
import { activeIds, findIcon, type Design } from '../art/design'
import type { Point } from '../art/bitmap'
import { Modal, Range, SaveCancel, Toggle } from './parts'
import type { MotionChange } from './MotionControls'

const names={triple:'一键三连',write:'逐字输入',control:'音量滑块',desktop:'拖放图标',paint:'画板书写'}
export const actionName=(d:Design)=>(names as Partial<Record<Design['layout'],string>>)[d.layout]

function StrokeEditor({design,close,save}:{design:Design;close:()=>void;save:(strokes:Point[][])=>void}){
  const [paths,set]=useState<Point[][]>(design.strokes??[])
  const drawing=useRef<number|undefined>(undefined)
  const count=paths.reduce((n,p)=>n+p.length,0)
  function point(e:PointerEvent<SVGSVGElement>):Point{
    const box=e.currentTarget.getBoundingClientRect()
    return [47+Math.min(159,Math.max(0,Math.round((e.clientX-box.left)*159/box.width))),
      31+Math.min(95,Math.max(0,Math.round((e.clientY-box.top)*95/box.height)))]
  }
  return <Modal title="录制笔迹" open close={close} className="stroke-editor">
    <div className="dialog-scroll">
      <svg viewBox="46 30 161 97" aria-label="手绘区域" className="stroke-paper"
        onPointerDown={e=>{
          if(!e.isPrimary||e.button!==0||paths.length>=100||count>=4096)return
          e.currentTarget.setPointerCapture(e.pointerId)
          drawing.current=e.pointerId
          set([...paths,[point(e)]])
        }}
        onPointerMove={e=>{
          if(e.pointerId!==drawing.current)return
          const p=point(e)
          set(old=>{
            const path=old.at(-1)
            if(!path||old.reduce((n,s)=>n+s.length,0)>=4096)return old
            const [x,y]=path.at(-1)!
            if(x===p[0]&&y===p[1])return old
            return [...old.slice(0,-1),[...path,p]]
          })
        }}
        onLostPointerCapture={()=>{drawing.current=undefined}}>
        {paths.map((line,i)=><polyline key={i} fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round"
          points={[line[0],...line].map(p=>p.join(',')).join(' ')}/>)}
      </svg>
      <div className="row">
        <button className="small-link" disabled={!paths.length} onClick={()=>set(paths.slice(0,-1))}><Undo2 size={14}/>撤销一笔</button>
        <small>{paths.length} / 100 笔 · {count} / 4096 点</small>
        <button className="small-link" disabled={!paths.length} onClick={()=>set([])}>清空</button>
      </div>
      <p className="element-note">用鼠标或触控笔绘制，播放时按落笔顺序重现。</p>
    </div>
    <SaveCancel close={close} save={()=>save(paths)} disabled={!paths.length} text="使用笔迹"/>
  </Modal>
}

export function SceneActions({design:d,change}:{design:Design;change:MotionChange}){
  const [recording,record]=useState(false)
  const name=actionName(d)
  if(!name||d.move==='tour')return null
  return <div className="motion-group action-settings">
    <div className="row"><h4>{name}</h4>
      {d.script&&d.autoAction!==false&&<button className="small-link" onClick={()=>change({script:true},true)}><RotateCcw size={13}/>试播动作</button>}
      <Toggle label={name} value={!!d.script&&d.autoAction!==false} onChange={autoAction=>change({autoAction,script:true},autoAction)}/>
    </div>
    {d.layout==='triple'&&<small>播放时长按点赞 1 秒触发三连，短按可分别切换点赞、投币和收藏。仅在画面内模拟。</small>}
    {d.script&&d.autoAction!==false&&<>
      {d.layout==='paint'&&<>
        <label className="action-text">书写内容
          <input className="text-field" aria-label="书写内容" placeholder="输入要写的文字" maxLength={32}
            value={d.strokes?.length?'':d.paintText??'hello'}
            onChange={e=>change({paintText:e.target.value,strokes:undefined})}/>
        </label>
        <div className="row">
          <button className="small-link" onClick={()=>record(true)}><Pencil size={14}/>{d.strokes?.length?'编辑笔迹 · '+d.strokes.length+' 笔':'录制笔迹'}</button>
          <button className="small-link" onClick={()=>change({paintText:undefined,strokes:undefined})}>恢复 hello</button>
        </div>
        {recording&&<StrokeEditor design={d} close={()=>record(false)} save={strokes=>{record(false);change({strokes,paintText:undefined},true)}}/>}
      </>}
      {d.layout==='write'&&<>
        <label className="action-text">文稿内容
          <input className="text-field" aria-label="文稿内容" maxLength={24} value={d.text} onChange={e=>change({text:e.target.value})}/>
        </label>
        <div className="row">输入后框选<Toggle label="输入后框选" value={d.selectText!==false} onChange={selectText=>change({selectText})}/></div>
      </>}
      {d.layout==='control'&&<>
        <Range label="起始音量" min={0} max={100} unit="%" value={d.volumeFrom??8} change={volumeFrom=>change({volumeFrom})}/>
        <Range label="目标音量" min={0} max={100} unit="%" value={d.volumeTo??86} change={volumeTo=>change({volumeTo})}/>
      </>}
      {d.layout==='desktop'&&<label className="action-text">拖至废纸篓
        <select value={d.dragFrom??3} onChange={e=>change({dragFrom:Number(e.target.value)})}>
          {activeIds(d).slice(0,4).map((id,i)=><option key={id} value={i}>{findIcon(d,id).name}</option>)}
        </select>
      </label>}
      <Range label="重复次数" min={1} max={100} value={d.actionRepeat??1} unit=" 次" change={actionRepeat=>change({actionRepeat})}/>
      <Range label="动作速度" min={0} max={4} step={.25} unit="×" value={d.actionRate??1} change={actionRate=>change({actionRate})}/>
      <div className="row">模拟指针<Toggle label="模拟指针" value={d.showCursor!==false} onChange={showCursor=>change({showCursor})}/></div>
    </>}
  </div>
}
