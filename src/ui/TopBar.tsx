import { Check, Grid2X2, Minus, Plus, Scan } from 'lucide-react'
import { scrubHint, useScrub } from './NumberInput'
import { homeView, zoomView, type TopView } from '../art/camera'

type Props = {
  view:TopView; change:(next:TopView)=>void
  frame:boolean; showFrame:(show:boolean)=>void
  close:()=>void; movable:boolean; tour:boolean
}
export default function TopBar({view,change,frame,showFrame,close,movable,tour}:Props){
  const hint=tour?'编辑巡游起始场景':movable?'拖动图案排布，点按编辑':'点按图案编辑或替换'
  const scrub=useScrub({min:50,max:400,step:1,value:view.zoom*100,change:n=>change(zoomView(view,n/100)),format:n=>'顶视图 '+Math.round(n)+'%'})
  const zoom=(by:number)=>change(zoomView(view,view.zoom+by))
  return <div className="top-tools" role="group" aria-label="顶视图工具">
    <div className="top-intro">
      <Grid2X2 size={16}/><strong>顶视图</strong><span>{hint}</span>
    </div>
    <div className="top-actions">
      <button className="frame-toggle" aria-pressed={frame} aria-label="显示取景框"
        onClick={()=>showFrame(!frame)} title={tour?'显示巡游起始场景的取景范围':'显示壁纸中的实际取景范围'}>
        <Scan size={17}/><span>取景框</span>
      </button>
      <div className="view-zoom">
        <button aria-label="缩小视图" title="缩小顶视图 (−)" disabled={view.zoom<=.5} onClick={()=>zoom(-.25)}>
          <Minus size={16}/>
        </button>
        <button aria-label="还原顶视图" {...scrub} className="drag-value" title={scrubHint+' · 单击复位缩放与平移 (0)'} onClick={()=>change(homeView)}>
          {Math.round(view.zoom*100)}%
        </button>
        <button aria-label="放大视图" title="放大顶视图 (+)" disabled={view.zoom>=4} onClick={()=>zoom(.25)}>
          <Plus size={16}/>
        </button>
      </div>
      <button className="end-top" aria-label="返回预览" title="返回壁纸预览 (Esc)" onClick={close}>
        <Check size={15}/><span>返回预览</span>
      </button>
    </div>
  </div>
}
