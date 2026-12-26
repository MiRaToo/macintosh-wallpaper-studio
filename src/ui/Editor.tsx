import { useLayoutEffect, useRef } from 'react'
import { TrackPanel } from './Framing'
import { isLane, type Tools } from './trackTools'
import { join, transitions, type Focus, type Transition } from '../art/timeline'
import { sceneName } from '../art/playlist'
import { actionName } from './SceneActions'
import { SlidersHorizontal, ChevronDown, ChevronRight, Plus, RotateCcw, Shuffle, Check, Pencil, Image, Video, Gauge, Clapperboard, MousePointer2, Sparkles, Blend } from 'lucide-react'
import { shotLength, activeIds, elementOptions, hasText, LAYOUTS, PALETTES, selectedIcons, type Design, type Layout } from '../art/design'
import { pixelText } from '../art/typography'
import { Pixel, Range, Popup, FontSize, Toggle } from './parts'
import { type Edit } from '../state'
import { TimePixel } from './LiveIcons'
import { isDynamic } from '../art/actors'
import { Lens, Playback, WindowSpacing, type MotionChange } from './MotionControls'
import { Popover } from '@base-ui/react/popover'

type Props={
  tryMouseExample:()=>void;addMouseScene:()=>void;tracks?:Tools;focus:Focus;inspect:(key:Focus)=>void;frames?:Design[];index:number;previewJoin:()=>void
  design:Design; edit:Edit; reset:()=>void; randomize:()=>void
  palette:()=>void; library:(id?:string,dynamic?:boolean)=>void; motion:MotionChange
}
function LayoutControl({design,edit}:Pick<Props,'design'|'edit'>) {
  const canShuffle=design.layout==='scatter'||(design.layout==='grid'&&design.ids.length>1)||(design.layout==='focus'&&design.ids.length>2)
  const canCenter=design.x!==0||design.y!==0||!!Object.keys(design.offsets??{}).length
  function rearrange(){
    const ids=[...activeIds(design)]
    if(design.layout!=='scatter'){
      // Preserve a chosen subject in close-ups and vary its surroundings.
      const first=design.layout==='focus'?1:0
      for(let i=ids.length-1;i>first;i--){
        const j=first+Math.floor(Math.random()*(i-first))
        const current=ids[i]
        ids[i]=ids[j];ids[j]=current
      }
    }
    edit({layout:design.layout,ids:[...ids,...design.ids.slice(ids.length)],seed:1+Math.floor(Math.random()*1e7),offsets:{},x:0,y:0})
  }
  return <Popup label="预设" className="small-link" trigger={<>{LAYOUTS[design.layout]}<ChevronDown size={14}/></>}>
    <div className="choice-list">
      {Object.entries(LAYOUTS).map(([key,name])=><Popover.Close key={key} className="choice"
        onClick={()=>edit({layout:key as Layout,positionCount:key===design.layout?design.positionCount:undefined,x:0,y:0})}>
        {name}<small>{elementOptions(key as Layout,key===design.layout?activeIds(design).length:design.ids.length).label}</small>{design.layout===key&&<Check size={16}/>}
      </Popover.Close>)}
      {(canShuffle||canCenter)&&<div className="soft-line"/>}
      {canShuffle && <Popover.Close className="choice" onClick={rearrange} title="保留配色和图案，重新排列位置">
        <Shuffle size={15}/>重排所选图案
      </Popover.Close>}
      {canCenter && <Popover.Close className="choice" onClick={()=>edit({layout:design.layout,offsets:{},x:0,y:0})}>
        <RotateCcw size={15}/>恢复初始位置
      </Popover.Close>}
    </div>
  </Popup>
}

export default function Editor({tryMouseExample,addMouseScene,tracks,focus,inspect,frames,index,previewJoin,design:d,edit,reset,randomize,palette,library,motion}:Props) {
  const panels={preset:'画面',move:'镜头',cameraSpeed:'速度',action:'动作',pointer:'互动',effect:'特效',transition:'转场'}
  const symbols={preset:Image,move:Video,cameraSpeed:Gauge,action:Clapperboard,pointer:MousePointer2,effect:Sparkles,transition:Blend}
  const panel=focus
  const aside=useRef<HTMLElement>(null)
  useLayoutEffect(()=>{if(aside.current)aside.current.scrollTop=0},[focus,isLane(focus)?-1:index])
  const current=frames?.[index]
  const length=shotLength(d)
  const boundary=frames&&join(frames,index)
  const from=(d.actionIn??0)*length,to=(d.actionOut??1)*length
  const label=(t:number)=>Number(t.toFixed(2))+' 秒'
  const icons=selectedIcons(d)
  const o=elementOptions(d.layout,icons.length)
  const plain=d.layout==='plain'
  const special=['hello','time','paint','control','desktop','write'].includes(d.layout)
  const contentName=o.field??'欢迎文字'
  const face=d.letterFace??'classic'
  const nextPosition=o.positions[icons.length]
  const hint=o.canAdd?'点按图案查看设置，点 + 添加到「'+nextPosition+'」。':
    d.layout==='time'?'点按角标查看设置或替换，时间跟随本机。':
    o.canRemove?'点按图案查看设置、替换或移除配图。':'位置固定，点按图案查看设置或替换。'
  const activeColor=PALETTES.findIndex(p=>p.name===d.palette.name)
  return <aside ref={aside} className="editor" aria-label="自定义壁纸">
    <div className="inspector-head">
      <div className="row editor-heading">
        <h2>
          <span className="scene-symbol" style={{background:'linear-gradient(155deg,'+d.palette.light+','+d.palette.base+')',color:d.palette.ink}}>
            {icons[0]?<Pixel glyph={icons[0].glyph} size={17}/>:<Plus size={15}/>}
          </span>
          <span>{current?(index+1)+' · '+sceneName(current):sceneName(d)}</span>
        </h2>
        {panel==='preset'?<button className="small-link" onClick={reset}><RotateCcw size={15}/>重置画面</button>:
          <small className="property-time">{tracks&&isLane(focus)?'全局 · '+label(tracks.total):label(length)}</small>}
      </div>
      <div className="property-tabs" role="group" aria-label="属性分类">
        {(Object.keys(panels) as (keyof typeof panels)[]).filter(key=>frames||key!=='transition').map(key=>{
          const Symbol=symbols[key]
          return <button key={key} aria-label={key==='cameraSpeed'?'速度与曲线':key==='move'?'运镜与取景':undefined}
            aria-pressed={panel===key} onClick={()=>inspect(key)}><Symbol aria-hidden size={14}/>{panels[key]}</button>
        })}
      </div>
    </div>
    {panel==='preset'?<div className={'design-sections'+(d.layout==='triple'?' triple-settings':'')}>
    <Range label={frames?'预设时长':'单圈时长'} min={1} max={600} step={.1} unit=" 秒" value={length} change={shot=>motion({shot})}/>
    <section className="color-group">
      <div className="row"><h3>主题配色</h3>
        <button className="small-link" onClick={palette} aria-label="配色与质感" title="配色与质感">{d.spectrum?'光谱循环':d.palette.name}<ChevronRight size={14}/></button>
      </div>
      <div className="palette">
        {PALETTES.slice(0,7).map((p,i)=><button key={p.name} aria-label={p.name} title={p.name} aria-pressed={i===activeColor&&!d.spectrum}
          style={{background:'linear-gradient(160deg,'+p.light+','+p.base+')'}}
          onClick={()=>edit({palette:p,spectrum:false})}/>)}
        <button className="spectrum" aria-label="自定义颜色" title="自定义颜色与像素质感" onClick={palette} aria-pressed={d.spectrum||activeColor<0||activeColor>=7}>
          <Plus size={16} strokeWidth={2.3}/>
        </button>
      </div>
    </section>
    <div className="rule"/>
    <section className="element-group">
      <div className="row">
        <h3>图案元素<small className="element-count">{o.free?'自由增删':icons.length+' / '+o.limit}</small></h3>
        {o.free ? <button className="small-link" onClick={()=>library()}>图案库<ChevronRight size={14}/></button> :
          <span className={'element-status'+(o.canAdd?' addable':'')} role="status">
            {o.canAdd?'还可添加 '+o.remaining+' 个':o.canRemove?'已满，可替换或移除':'仅可替换'}
          </span>}
      </div>
      {[true,false].map(dynamic=>{
        const group=icons.filter(item=>isDynamic(item.id)===dynamic)
        if(!group.length&&!o.canAdd)return null
        const more=group.length>5 && o.free
        const name=dynamic?'动态图案':'静态图案'
        return <div className="chosen-section" key={name} role="group" aria-label={'已选'+name}>
          <span>{name}</span>
          <div className={'element-grid'+(o.free?'':' positioned')+(d.layout==='focus'?' close-up':'')}>
            {(more?group.slice(0,4):group).map(item=>{
              const pos=o.positions[icons.indexOf(item)]
              const action=dynamic?'设置'+item.name+'动作':'编辑'+item.name
              return <button key={item.id} aria-label={action} aria-description={pos}
                title={(pos?pos+' · ':'') +action} onClick={()=>library(item.id)}>
                {['clock','watch','digital','speaker'].includes(item.id)?<TimePixel id={item.id} design={d}/>:<Pixel glyph={item.glyph}/>}
                {dynamic?<SlidersHorizontal aria-hidden className="tile-edit" size={10}/>:<Pencil aria-hidden className="tile-edit" size={10}/>}
                {!o.free&&<small>{pos}</small>}
              </button>
            })}
            {more&&<button className="extra-count" onClick={()=>library(undefined,dynamic)} aria-label={'更多已选'+name}>+{group.length-4}</button>}
            {o.canAdd&&<button className="add-tile" onClick={()=>library(undefined,dynamic)} title={o.free?'添加'+name:'添加到「'+nextPosition+'」'}
              aria-label={'添加'+name} aria-description={nextPosition}><Plus size={17}/>{!o.free&&<small>{nextPosition}</small>}</button>}
          </div>
        </div>
      })}
      {d.layout==='triple'?<p className="element-note">点按图标可替换或改像素。播放时长按点赞 1 秒触发三连。</p>:
        <p className="element-note">{o.free?'点按动态图案调动作，点按静态图案改像素。':hint}</p>}
      {hasText(d) && <>
      <div className="greeting">
        <input className="text-field" aria-label={contentName} maxLength={24} placeholder={'输入'+contentName} value={d.text}
          onChange={e=>edit({text:e.target.value},'greeting')}/>
        <Popup className="face-picker" label="英文字形" trigger={<><Pixel glyph={pixelText('Aa',32,13,face)} size={21}/><ChevronDown size={13}/></>}>
          <div className="choice-list">
            {(['classic','mono'] as const).map(f=><Popover.Close className="choice" key={f} aria-pressed={face===f}
              onClick={()=>edit({letterFace:f})}>
              <Pixel glyph={pixelText('Aa',32,13,f)} size={24}/>{f==='classic'?'经典像素':'等宽像素'}
              {face===f&&<Check size={15}/>}
            </Popover.Close>)}
          </div>
        </Popup>
      </div>
      <FontSize text={d.text} face={face} area={d.layout==='desktop'||d.layout==='write'?d.layout:'hello'}
        value={d.fontSize} change={fontSize=>edit({fontSize},'fontSize')}/>
      </>}
    </section>
    <div className="rule"/>
    <section className="adjustments">
      <div className="row"><h3>{d.layout==='triple'?'窗口与图标':'画面布局'}</h3><LayoutControl design={d} edit={edit}/></div>
      {icons.length>0&&<>
      {d.layout==='triple'&&(frames||d.move==='slide'&&!d.slideReturn)&&<WindowSpacing design={d} change={windowGap=>edit({windowGap},'windowGap')}/>}
      <Range label={d.layout==='triple'?'窗口大小':'图案大小'} min={55} max={175} value={d.size} unit="%" change={size=>edit({size},'size')}/>
      {(!plain||icons.length>1)&&<Range label={d.layout==='triple'?'图标间距':special ? '图案位置' : '排列密度'} min={10} max={100} value={d.density} unit="%" change={density=>edit({density},'density')}/>}
      <Range label="倾斜角度" step={.5} min={-45} max={45} value={d.angle} unit="°" change={angle=>edit({angle},'angle')}/>
      </>}
    </section>
    <button className="button random" onClick={randomize}><Shuffle size={17}/>随机生成</button>
    </div>:<section className={'motion-panel editor-motion panel-'+panel} key={panel}>
      {tracks&&isLane(focus)&&<TrackPanel tools={tracks} copied={tracks.clipboard.clips[focus]} copy={tracks.copyClip}/>}
      {!current&&(panel==='move'||panel==='cameraSpeed')&&<Lens design={d} change={motion} section={panel==='move'?'move':'speed'}/>}
      {panel==='action'&&actionName(d)&&<div className="motion-group action-time">
        <div className="row"><h4>幕内动作区间</h4><small>{label(to-from)}</small></div>
        <Range label="开始" min={0} max={Math.max(0,to-.1)} step={.1} unit=" 秒" value={Number(from.toFixed(2))}
          change={t=>motion({actionIn:t/length})}/>
        <Range label="结束" min={Math.min(length,from+.1)} max={length} step={.1} unit=" 秒" value={Number(to.toFixed(2))}
          change={t=>motion({actionOut:t/length})}/>
      </div>}
      {panel==='action'&&!actionName(d)&&!icons.some(i=>isDynamic(i.id))&&<small>从图案库添加动态图案，或选择文稿、画板、桌面和控制面板来编辑场景动作。</small>}
      {(panel==='action'||(!current&&(panel==='effect'||panel==='pointer')))&&<Playback design={d} change={motion} section={panel}/>}
      {!frames&&panel==='pointer'&&<>
        <button className="create-path" onClick={addMouseScene}><Plus size={14}/>将本幕加入编排，编辑鼠标路径</button>
        <button className="small-link" title="打开 30 秒编排，可撤销" onClick={tryMouseExample}>打开鼠标示例</button>
      </>}
      {current&&panel==='effect'&&<div className="row spectrum-row">本幕光谱循环<Toggle label="光谱循环" value={d.spectrum} onChange={spectrum=>motion({spectrum})}/></div>}
      {panel==='transition'&&boundary&&frames&&<>
        <div className="row"><h4>接到{index===frames.length-1?'开头':'下一幕'}</h4><button className="small-link" onClick={previewJoin}>试播转场</button></div>
        <small>{sceneName(d)} → {sceneName(frames[(index+1)%frames.length])}</small>
        <div className="motion-cameras">
          {Object.entries(transitions).map(([k,name])=><button key={k} aria-pressed={k===boundary.kind}
            onClick={()=>motion({transition:k as Transition})}>{name}</button>)}
        </div>
        {boundary.kind!=='cut'&&<Range label="转场时长" min={.1} max={boundary.max} value={Number(boundary.duration.toFixed(2))}
          step={.1} unit=" 秒" change={transitionSeconds=>motion({transitionSeconds})}/>}
        <small>转场以接缝为中心，前后各占一半。预设换序时，结尾转场会随它移动。</small>
      </>}
    </section>}
  </aside>
}
