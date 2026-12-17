import { useState } from 'react'
import MouseRecorder from './MouseRecorder'
import { CircleDot, Pause, ChevronLeft, ChevronRight, Eye, EyeOff, MousePointer2, Trash2 } from 'lucide-react'
import { basicPaths, sceneAction, type PathTemplate } from '../art/mouseTemplates'
import { activePath, cueBounds, cueLabels, cueTime, cursorPoint, doubleGap, enablePath, maxInterval, setIntervalTime, type MouseCue } from '../art/mouse'
import { POINTERS } from '../art/motion'
import { keyTime, maxKeys, sample } from '../art/score'
import type { MouseTab, Tools } from './trackTools'
import { NumberInput } from './NumberInput'
import { Range, Toggle } from './parts'

const tabs={path:'路径',events:'点击与拖动',reaction:'响应'}
const sec=(t:number)=>Number(t.toFixed(2))+'s'
function Responses({tools:t}:{tools:Tools}){
  const r=t.r!,end=t.k===r.keys.length-1
  const from=end?keyTime(r,r.keys[r.keys.length-2]):t.time
  const v=sample(r,from) as keyof typeof POINTERS
  const same=r.keys.every(k=>k.value===r.keys[0].value)
  const whole=same&&(end||t.k===0||r.keys.length===2)
  function choose(value:string){
    // The exclusive out point has no duration of its own. Editing it
    // updates the final visible interval instead of an unplayable key.
    if(end&&!whole)t.change({...r,keys:r.keys.map((k,i)=>i<r.keys.length-2?k:{...k,value})})
    else t.editKey(value,undefined,whole)
  }
  return <>
    <div className="binary mouse-modes">{Object.entries(POINTERS).map(([value,label])=>
      <button key={value} aria-pressed={v===value} onClick={()=>choose(value)}>{label}</button>)}</div>
    {t.mouseTab==='reaction'&&<><div className="row mouse-scope">
      <span>{whole?'整段响应':'从 '+sec(from)+(end?' 到出点':' 到下一帧')}</span>
      <button className="small-link" disabled={same} onClick={()=>t.editKey(v,undefined,true)}>应用到整段</button>
    </div>
    {r.mouse&&(v==='ripple'||v==='scatter')&&<>
      <div className="row mouse-scope">移动时响应<Toggle label="移动时响应" value={!!r.mouse.trail}
        onChange={trail=>t.change({...r,mouse:{...r.mouse!,trail}})}/></div>
      <Range label="响应强度" min={0} max={200} unit="%" value={r.mouse.strength??100}
        change={strength=>t.change({...r,mouse:{...r.mouse!,strength}},t.time,'strength')}/>
    </>}
    <small>{v==='operate'?'点按图案、时钟，拖动音量、文稿、画笔或桌面文件。':
      v==='off'?'关闭画面响应。用「路径」里的眼睛图标隐藏模拟鼠标。':'播放时移动真实鼠标，或在「点击与拖动」里添加定时响应。'}</small></>}
  </>
}
function Clicks({tools:t}:{tools:Tools}){
  const {time}=t,cue=t.playing?-1:t.cue,r=t.r!,list=r.mouse?.events??[],current=list[cue]
  const previous=list.findLastIndex(c=>cueTime(r,c)<time-1e-5)
  const next=list.findIndex(c=>cueTime(r,c)>time+1e-5)
  const drag=current?.type==='drag'
  function timing(up=false){
    const label=drag?up?'松开时间':'按下时间':'点击时间'
    return <label className="number-box">{label}
      <NumberInput label={label} unit="s" step={.01} value={cueTime(r,current,up)} {...cueBounds(r,cue,up)}
        change={n=>t.moveCue(r,cue,n,up?'up':'down')}/>
    </label>
  }
  return <>
    <div className="mouse-cue-bar">{(Object.keys(cueLabels) as MouseCue['type'][]).map(type=>
      <button key={type} title={'在播放头'+(current?'改成':'添加')+cueLabels[type]+(type==='click'?' · C':'')}
        aria-label={(current?'改为':'添加')+cueLabels[type]} aria-pressed={current?.type===type}
        onClick={()=>{if(current?.type!==type)t.addMouseCue(type,current?cueTime(r,current):t.playhead())}}>
        {current?'':'＋'}{cueLabels[type]}</button>)}</div>
    {list.length>0&&!t.playing&&<div className="mouse-event-picker">
      <button aria-label="上一个鼠标动作" disabled={previous<0} onClick={()=>t.selectCue(r,previous)}><ChevronLeft/></button>
      <select aria-label="选择鼠标动作" value={cue} onChange={e=>t.selectCue(r,Number(e.target.value))}>
        <option value={-1} disabled>{sec(time)} · 选择动作 ({list.length})</option>
        {list.map((c,i)=><option key={i} value={i}>{i+1} · {cueLabels[c.type]} {sec(cueTime(r,c))}{c.type==='drag'?' – '+sec(cueTime(r,c,true)):''}</option>)}
      </select>
      <button aria-label="下一个鼠标动作" disabled={next<0} onClick={()=>t.selectCue(r,next)}><ChevronRight/></button>
      <button aria-label="删除鼠标动作" title="删除选中的动作" disabled={!current} onClick={()=>t.removeCue()}><Trash2/></button>
    </div>}
    {current?<div className="framing-numbers axes mouse-times">
      {timing()}{drag?timing(true):current.type==='double'?<label className="number-box">双击间隔
        <NumberInput label="双击间隔" step={.01} unit="s" value={doubleGap(r,cue)}
          min={Math.min(.01,maxInterval(r,cue))} max={maxInterval(r,cue)}
          change={n=>t.change(setIntervalTime(r,cue,n),time,'interval'+cue)}/>
      </label>:<span>在路径上单击</span>}
    </div>:<small>移动播放头再添加动作。拖动沿路径从按下点移到松开点，可分别调整两端。</small>}
    {r.mouse&&<div className="row mouse-scope">点击光圈<Toggle label="点击光圈" value={r.mouse.feedback!==false}
      onChange={feedback=>t.change({...r,mouse:{...r.mouse!,feedback}})}/></div>}
  </>
}

export default function MousePanel({tools:t}:{tools:Tools}){
  const r=t.r!,tab=t.mouseTab,point=cursorPoint(r,t.time)
  const [recording,record]=useState<number>()
  const visible=activePath(r)
  const {frame}=t.spans.find(s=>s.start<=t.time&&t.time<s.end)!
  return <>
    <div className="mouse-tabs">
      {(Object.keys(tabs) as MouseTab[]).map(key=>
        <button key={key} aria-pressed={tab===key} onClick={()=>t.setMouseTab(key)}>{tabs[key]}</button>)}
      {r.mouse&&<button title={visible?'隐藏模拟鼠标和动作':'显示模拟鼠标和动作'} aria-label="显示模拟鼠标" aria-pressed={visible}
        onClick={()=>t.change({...r,mouse:{...r.mouse!,hidden:visible}})}>{visible?<Eye/>:<EyeOff/>}</button>}
    </div>
    {recording!==undefined&&<MouseRecorder tools={t} start={recording} close={()=>record(undefined)}/>}
    {tab==='path'&&<div className="mouse-presets">
      <select aria-label="套用本幕鼠标动作" title="替换本幕选区的路径和点击，可撤销" value=""
        onChange={e=>t.applyPath(e.target.value as PathTemplate)}>
        <option value="" disabled>{r.mouse?'替换本幕路径…':'套用本幕动作…'}</option>
        <option value="scene">{sceneAction(frame.layout)}</option>
        {Object.entries(basicPaths).map(([kind,label])=><option key={kind} value={kind}>{label}</option>)}
      </select>
      {visible&&<button className="hold-point" aria-label="停留到此处" title="H · 保持上一个位置到当前时刻"
        disabled={!t.playing&&t.k>=0} onClick={()=>t.holdPoint()}><Pause/>停留</button>}
      <button onClick={()=>{const at=t.playhead();t.go('pointer',at);record(at)}} title="从播放头开始录制，保存前可回放"><CircleDot/>录制鼠标</button>
    </div>}
    {tab==='events'?<Clicks tools={t}/>:tab==='reaction'?<Responses tools={t}/>:!visible?<>
      <button className="create-path" onClick={()=>t.change(enablePath(r))}><MousePointer2 size={14}/>{r.mouse?'显示鼠标路径':'添加鼠标路径'}</button>
      {!r.mouse&&<Responses tools={t}/>}
    </>:<>
      <div className="framing-numbers axes">
        {(['x','y'] as const).map(axis=>{
          const name='指针 '+axis.toUpperCase()
          return <label className="number-box" key={axis}>{name}
            <NumberInput label={name} unit="%" min={0} max={100} step={.1} value={point[axis]}
              change={n=>t.placePoint({...point,[axis]:n},t.time,axis+t.time)}/>
          </label>
        })}
      </div>
      <Range label="缓入缓出" min={0} max={100} unit="%" value={r.ease??0} change={ease=>t.change({...r,ease},t.time,'ease')}/>
      <Range label="指针大小" min={50} max={250} unit="%" value={r.mouse!.size??100}
        change={size=>t.change({...r,mouse:{...r.mouse!,size}},t.time,'size')}/>
      <small>{r.keys.length===maxKeys?'关键帧已满，可移动或删除已有节点。':'拖动预览中的 A、B 点。移动播放头，点画面增加途经点。'}</small>
    </>}
  </>
}
