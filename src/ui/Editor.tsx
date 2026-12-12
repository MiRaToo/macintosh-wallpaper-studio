import { ChevronDown, ChevronRight, Plus, RotateCcw, Shuffle, Check, Pencil } from 'lucide-react'
import { activeIds, elementOptions, hasText, LAYOUTS, MOVES, PALETTES, selectedIcons, type Design, type Layout } from '../art/design'
import { pixelText } from '../art/typography'
import { Pixel, Range, Popup, FontSize } from './parts'
import { type Edit } from '../state'
import { MotionControls, SpeedControl, type MotionChange } from './MotionControls'
import { EFFECTS } from '../art/motion'
import { Popover } from '@base-ui/react/popover'

type Props={
  design:Design; edit:Edit; reset:()=>void; randomize:()=>void
  palette:()=>void; library:(id?:string)=>void; motion:MotionChange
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
  return <Popup label="图案布局" className="small-link" trigger={<>{LAYOUTS[design.layout]}<ChevronDown size={14}/></>}>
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

export default function Editor({design:d,edit,reset,randomize,palette,library,motion}:Props) {
  const icons=selectedIcons(d)
  const o=elementOptions(d.layout,icons.length)
  const more=icons.length>11
  const visible=more ? icons.slice(0,10) : icons.slice(0,11)
  const special=['hello','time','paint','control','desktop','write'].includes(d.layout)
  const contentName=o.field??'欢迎文字'
  const face=d.letterFace??'classic'
  const nextPosition=o.positions[icons.length]
  const hint=o.canAdd?'点按图案可编辑，点 + 添加到「'+nextPosition+'」。':
    d.layout==='time'?'点按角标可编辑或替换，时间跟随本机。':
    o.canRemove?'点按图案可编辑、替换或移除配图。':'位置固定，点按图案可编辑或替换。'
  const activeColor=PALETTES.findIndex(p=>p.name===d.palette.name)
  return <aside className="editor" aria-label="自定义壁纸">
    <div className="row editor-heading">
      <h2>自定义</h2>
      <button className="small-link" onClick={reset}><RotateCcw size={15}/>重置</button>
    </div>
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
      <div className={'element-grid'+(o.free?'':' positioned')+(d.layout==='focus'?' close-up':'')}>
        {visible.map((item,i)=><button key={item.id} aria-label={'编辑'+item.name} aria-description={o.positions[i]}
          title={(o.positions[i]?o.positions[i]+' · ':'')+'编辑或替换'+item.name} onClick={()=>library(item.id)}>
          <Pixel glyph={item.glyph}/>
          <Pencil aria-hidden className="tile-edit" size={10}/>
          {!o.free && <small>{o.positions[i]}</small>}
        </button>)}
        {more && <button className="extra-count" onClick={()=>library()} aria-label="更多已选图案">+{icons.length-10}</button>}
        {o.canAdd && <button className="add-tile" onClick={()=>library()} title={o.free?'添加图案、导入图片或绘制像素':'添加到「'+nextPosition+'」'}
          aria-label="添加图案" aria-description={nextPosition}><Plus size={21}/>{!o.free&&<small>{nextPosition}</small>}</button>}
      </div>
      {!o.free && <p className="element-note">{hint}</p>}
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
      <Range label="图案大小" min={55} max={175} value={d.size} unit="%" change={size=>edit({size},'size')}/>
      <Range label={special ? '图案位置' : '排列密度'} min={10} max={100} value={d.density} unit="%" change={density=>edit({density},'density')}/>
      <Range label="倾斜角度" min={-45} max={45} value={d.angle} unit="°" change={angle=>edit({angle},'angle')}/>
    </section>
    <div className="rule"/>
    <section className="mode-controls">
      <div className="row">
        <h3>布局方式</h3>
        <LayoutControl design={d} edit={edit}/>
      </div>
      <div className="row">
        <h3>屏保动效</h3>
        <Popup label="设置动态效果" className="small-link"
          trigger={<>{MOVES[d.move]}{d.effect!=='off'&&' · '+EFFECTS[d.effect??'dissolve']}<ChevronDown size={14}/></>}>
          <MotionControls design={d} change={motion}/>
        </Popup>
      </div>
      <SpeedControl design={d} change={motion}/>
    </section>
    <button className="button random" onClick={randomize}><Shuffle size={17}/>随机生成</button>
  </aside>
}
