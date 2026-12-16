import { useLayoutEffect, useRef } from 'react'
import { NumberInput } from './NumberInput'
import { toast } from 'sonner'
import { Repeat, ChevronLeft, ChevronRight, Copy, ClipboardPaste, ArrowLeftRight, RotateCcw, DiamondPlus, DiamondMinus, Trash2, Plus } from 'lucide-react'
import { MOVES } from '../art/design'
import { EFFECTS, POINTERS } from '../art/motion'
import { neutral, type FramingPoint } from '../art/framing'
import { keyBounds, keyTime, minTime, sample, type Region } from '../art/score'
import { names, type Tools } from './trackTools'
import { Range, Toggle } from './parts'

function NumberBox({name,value,change,min,max,unit,step=.1}:{name:string;value:number;change:(v:number)=>void;min:number;max:number;unit:string;step?:number}){
  return <label className="number-box">{name}
    <NumberInput label={name} {...{min,max,unit,step,value,change}}/>
  </label>
}

export function TrackPanel({tools:t,copied,copy}:{tools:Tools;copied?:Region;copy:(r:Region)=>void}){
  const {r,lane,time,k,list,i,inside}=t
  const keys=useRef<HTMLDivElement>(null)
  // Only scroll the key list, keeping the other controls stationary.
  useLayoutEffect(()=>{
    const list=keys.current,active=list?.children[k] as HTMLElement|undefined
    if(!list||!active)return
    const top=active.offsetTop,bottom=top+active.offsetHeight
    if(top<list.scrollTop)list.scrollTop=top
    else if(bottom>list.scrollTop+list.clientHeight)list.scrollTop=bottom-list.clientHeight
  },[k,r])
  const name=names[lane]
  if(!r)return <div className="framing">
    <div className="row"><h4>{name}轨道 · 空白</h4><small>{time.toFixed(2)} 秒</small></div>
    <button className="button" onClick={()=>t.add()}><Plus size={15}/>在播放头添加{name}</button>
    <small>{lane==='move'?'空白处保持临近的取景。':lane==='cameraSpeed'?'空白处以原速播放。':'空白处不启用'+name+'。'}可以把相邻片段拖到这里。</small>
  </div>
  const start=r.start,end=r.end,length=end-start
  const v=sample(r,time)
  const point=v as FramingPoint
  const adjust=(patch:Partial<FramingPoint>)=>t.editKey({...point,...patch},Object.keys(patch)[0]+k)
  const previous=r.keys.findLastIndex(p=>keyTime(r,p)<time-1e-5)
  const next=r.keys.findIndex(p=>keyTime(r,p)>time+1e-5)
  const simple=r.keys.length===2&&r.keys[0].value===r.keys[1].value
  const cross=t.spans.filter(s=>s.start<end&&s.end>start).length
  return <div className="framing track-settings">
    <div className="clip-settings">
      <div className="row">
        <div className="clip-pager">
          {[-1,1].map(dir=>{
            const c=list[i+dir]
            return <button key={dir} aria-label={(dir<0?'上一段':'下一段')+name} disabled={!c}
              onClick={()=>t.go(lane,(c.start+c.end)/2)}>{dir<0?<ChevronLeft/>:<ChevronRight/>}</button>
          })}
          <span>{name} {i+1}/{list.length}{cross>1?' · 跨 '+cross+' 幕':''}</span>
        </div>
        <button className="small-link" aria-pressed={!!t.loop} onClick={()=>t.preview(r)}><Repeat size={14}/>{t.loop?'停止循环':'循环选段'}</button>
      </div>
      <div className="framing-numbers">
        <NumberBox name="入点" value={start} min={0} max={Math.max(start,end-minTime)} unit="s" change={n=>t.trim(lane,r,'start',n)}/>
        <NumberBox name="持续" value={length} min={Math.min(length,minTime)} max={t.total-start} unit="s" change={n=>t.trim(lane,r,'length',n)}/>
        <NumberBox name="出点" value={end} min={Math.min(end,start+minTime)} max={t.total} unit="s" change={n=>t.trim(lane,r,'end',n)}/>
      </div>
      <div className="key-section">
        <div className="row">
          <div className="clip-pager">
            <button aria-label="上一关键帧" disabled={previous<0} onClick={()=>t.keyAt(lane,r,previous)}><ChevronLeft/></button>
            <button aria-label="下一关键帧" disabled={next<0} onClick={()=>t.keyAt(lane,r,next)}><ChevronRight/></button>
            <span>{k<0?'播放头':(k+1)+' / '+r.keys.length}</span>
          </div>
          <NumberInput label={inside?'关键帧位置':'播放头位置'} value={k<0?time:keyTime(r,r.keys[k])} {...keyBounds(r,k)} step={.1} unit="s"
            change={n=>inside?t.retimeKey(lane,r,k,n):t.go(lane,Math.min(end-1e-6,n))}/>
          <button className="small-link" title="K · 在播放头增删关键帧" disabled={k>=0&&!inside} onClick={()=>t.toggleKey()}>
            {inside?<DiamondMinus size={14}/>:<DiamondPlus size={14}/>}{inside?'删关键帧':'加关键帧'}
          </button>
        </div>
        <div className="key-ruler">
          <input aria-label="片段内定位" type="range" min={start} max={end} step={.01} value={time}
            onChange={e=>t.go(lane,Math.min(end-1e-6,e.currentTarget.valueAsNumber))}/>
          {r.keys.slice(1,-1).map((p,j)=><i key={j} style={{left:p.at*100+'%'}}/>)}
        </div>
        <div className="key-list" ref={keys}>
          {r.keys.map((p,j)=><button key={j} aria-pressed={k===j} onClick={()=>t.keyAt(lane,r,j)}
            title={keyTime(r,p).toFixed(2)+' 秒'}>{!j?'起点':j===r.keys.length-1?'终点':Number(keyTime(r,p).toFixed(2))+'s'}</button>)}
        </div>
      </div>
    </div>
    <div className="clip-values">
      {lane==='move'&&<>
        <div className="lens-mode row">
          <label htmlFor="movement">基础运动</label>
          <select id="movement" value={r.move} onChange={e=>t.change({...r,move:e.target.value as Region['move']})}>
            <option value="fixed">固定镜头</option>
            {Object.entries(MOVES).filter(([m])=>m!=='tour').map(([m,label])=><option key={m} value={m}>{label}</option>)}
          </select>
          {r.move==='slide'&&<div className="row">往返<Toggle label="往返" value={!!r.returning} onChange={returning=>t.change({...r,returning})}/></div>}
        </div>
        {r.move==='slide'&&<>
          <Range label="平移方向" unit="°" value={r.angle??180} min={0} max={360} change={angle=>t.change({...r,angle},time,'angle')}/>
        </>}
      </>}
      {lane==='effect'&&<div className="binary equal">{Object.entries(EFFECTS).map(([value,label])=>
        <button key={value} aria-pressed={r.effect===value} onClick={()=>t.change({...r,effect:value as Region['effect']})}>{label}</button>)}</div>}
      {lane==='move'&&<>
        <div className="framing-numbers axes">
          <NumberBox name="水平 X" value={point.x} min={-500} max={500} unit="" step={1} change={x=>adjust({x})}/>
          <NumberBox name="垂直 Y" value={point.y} min={-500} max={500} unit="" step={1} change={y=>adjust({y})}/>
        </div>
        <Range label="取景缩放" value={point.zoom} snap={false} min={25} max={400} unit="%" change={zoom=>adjust({zoom})}/>
        <Range label="缓入缓出" min={0} max={100} unit="%" value={r.ease??0} change={ease=>t.change({...r,ease},time,'ease')}/>
        <small>拖动上方滑块定位，按 K 加帧。点关键帧可在预览中拖动取景，帧间修改会自动加帧。</small>
      </>}
      {lane==='cameraSpeed'&&<>
        <Range label="镜头速度" value={Number((v as number).toFixed(2))} min={0} max={4} step={.05} unit="×"
          change={value=>t.editKey(value,'speed',simple&&k<0)}/>
        <svg viewBox="-3 -4 246 78" className="pace-plot" aria-label="片段速度曲线">
          <path d="M0 0H240V70H0Z M0 52.5H240 M120 0V70" stroke="#d7d9dd" fill="none"/>
          <polyline points={r.keys.map(p=>[p.at*240,70-(p.value as number)*17.5].join(',')).join(' ')} stroke="#18827d" strokeWidth="2" fill="none"/>
          {r.keys.map((p,j)=><circle key={j} cx={p.at*240} cy={70-(p.value as number)*17.5} r="3" fill={k===j?'#6858ce':'#18827d'}/>)}
        </svg>
        <small>速度控制基础运动。点起点、终点或添加中间帧可做变速，手动取景按关键帧时间到达。</small>
      </>}
      {lane==='effect'&&<>
        <Range label="扫过进度" min={0} max={100} unit="%" value={Number((v as number).toFixed(1))} change={value=>t.editKey(value,'phase')}/>
        <small>0% 到 100% 扫过全屏。添加中间帧可暂停或反向扫过。</small>
      </>}
      {lane==='pointer'&&<>
        <div className="binary">{Object.entries(POINTERS).map(([value,label])=>
          <button key={value} aria-pressed={v===value} onClick={()=>t.editKey(value,undefined,simple)}>{label}</button>)}</div>
        <small>加帧后可切换交互模式，保持到下一帧。点「循环选段」在播放中试用。</small>
      </>}
      <div className={'frame-actions'+(lane==='move'?' with-pose':'')}>
        <button title="复制本段参数和关键帧" aria-label={lane==='move'?'复制取景':'复制参数'} onClick={()=>{copy(r);toast.success('已复制'+name+'和关键帧')}}><Copy/>复制</button>
        <button title="粘贴参数和关键帧" aria-label={lane==='move'?'粘贴取景':'粘贴参数'} disabled={!copied} onClick={()=>copied&&t.change({...copied,start,end})}><ClipboardPaste/>粘贴</button>
        {lane==='move'&&<>
        <button aria-label="互换首尾" title="倒排取景关键帧" onClick={()=>t.change({...r,keys:r.keys.slice().reverse().map((p,j)=>{
          const curve=r.keys[r.keys.length-2-j]?.curve
          return {...p,at:1-p.at,curve:curve?[1-curve[1],1-curve[0]]:undefined}
        })})}><ArrowLeftRight/>反向</button>
        <button title="重置取景" aria-label="重置取景" onClick={()=>t.change({...r,keys:[{at:0,value:neutral},{at:1,value:neutral}]})}><RotateCcw/>重置</button>
        </>}
        <button aria-label="删除片段" title="删除片段" onClick={t.remove}><Trash2/>删除</button>
      </div>
    </div>
  </div>
}
