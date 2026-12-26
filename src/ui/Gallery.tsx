import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowLeftRight, ChevronLeft, ChevronRight, CirclePlus } from 'lucide-react'
import { catalog, interactive, scenePreset } from '../art/playlist'
import { elementOptions, PRESETS } from '../art/design'
import { Still } from './parts'

const scenes=catalog.map(index=>{
  const p=PRESETS[index]
  const design=scenePreset(index)
  return {index,design,name:p.name,options:elementOptions(design.layout,design.ids.length)}
})
const groups=[
  {label:'全部',list:scenes},
  {label:'互动',list:scenes.filter(p=>interactive.includes(p.index))},
  {label:'可添加',list:scenes.filter(p=>p.options.canAdd)},

]

export default function Gallery({selected,count,select}:{selected:number;count:number;select:(index:number)=>void}) {
  const strip=useRef<HTMLDivElement>(null)
  const [group,filter]=useState(0)
  const list=groups[group].list
  const [limits,setLimits]=useState({start:true,end:false})
  const refresh=()=>{
    const el=strip.current!
    const start=el.scrollLeft<2, end=el.scrollLeft+el.clientWidth>=el.scrollWidth-2
    setLimits(s=>s.start===start && s.end===end ? s : {start,end})
  }
  useEffect(()=>{
    const resize=new ResizeObserver(refresh)
    resize.observe(strip.current!)
    return ()=>resize.disconnect()
  },[])
  useLayoutEffect(()=>{
    const el=strip.current!
    el.scrollTo({left:0,behavior:'instant'})
    refresh()
  },[group])
  useEffect(()=>{
    const el=strip.current!
    const active=el.children[list.findIndex(item=>item.index===selected)] as HTMLElement | undefined
    if(!active)return
    const left=active.offsetLeft, right=left+active.offsetWidth
    if(left<el.scrollLeft || right>el.scrollLeft+el.clientWidth) {
      el.scrollTo({left:left<el.scrollLeft?left-4:right-el.clientWidth+4})
    }
  },[selected,list])
  function move(dir:number) {
    const el=strip.current!
    const item=el.children[0] as HTMLElement, next=el.children[1] as HTMLElement
    if(!next)return
    const step=next.offsetLeft-item.offsetLeft
    const count=Math.max(1,Math.round(el.clientWidth/step))
    el.scrollBy({left:dir*count*step})
  }
  return <section className="gallery" aria-label="场景预设">
    <div className="row gallery-title">
      <h2>场景预设</h2>
      <div className="preset-filter" role="group" aria-label="按图案编辑方式筛选">
        {groups.map((g,i)=><button key={g.label} aria-label={g.label} aria-pressed={group===i}
          title={g.label+' · '+g.list.length+' 套预设，按初始状态筛选'} onClick={()=>filter(i)}>
          {g.label}<small aria-hidden>{g.list.length}</small>
        </button>)}
      </div>
      <div className="arrows">
        <button className="icon-button" title="上一组" aria-label="上一组预设" disabled={limits.start} onClick={()=>move(-1)}><ChevronLeft/></button>
        <button className="icon-button" title="下一组" aria-label="下一组预设" disabled={limits.end} onClick={()=>move(1)}><ChevronRight/></button>
      </div>
    </div>
    <div className="strip" ref={strip} onScroll={refresh}>
      {list.map(({name,index,design,options})=>{
        const o=selected===index?elementOptions(design.layout,count):options
        const full=!o.canAdd && o.canRemove
        const Symbol=o.canAdd?CirclePlus:ArrowLeftRight
        const triple=design.layout==='triple'
        const hint=triple?'B 站一键三连 · 长按点赞，同时投币和收藏':o.free?'可自由添加、编辑和移除图案':
          (o.canAdd?'还可添加 '+o.remaining+' 个图案':full?'位置已满，可编辑、替换或移除配图':o.limit+' 个固定位置，可编辑或替换图案')+
          (o.field?'，可修改'+o.field:'')
        return <button key={name} aria-label={name} aria-description={hint} title={hint}
          aria-pressed={selected===index} className="preset" onClick={()=>select(index)}>
          <span className="thumbnail"><Still design={design}/></span>
          <span className="preset-name">{name}</span>
          <span className={'preset-ability'+(o.canAdd?' addable':'')}>
            <Symbol size={12}/>{triple?'长按点赞':full?'已满':o.label}{o.field?' · 可改字':''}
          </span>
        </button>
      })}
    </div>
  </section>
}
