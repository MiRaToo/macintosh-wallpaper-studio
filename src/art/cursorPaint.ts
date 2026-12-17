import { BY_ID } from './icons'
import type { CursorFrame } from './mouse'

// Screen-space cursors share a small hard-edged atlas across the two
// renderers. Every sprite has a white outline and a pressed variant.
export type CursorIcon='arrow'|'text'|'pen'
const glyphs={
  arrow:BY_ID.pointer.glyph,
  text:['###.###','...#...',...Array<string>(13).fill('...#...'),'...#...','###.###'],
  pen:BY_ID.pen.glyph
}
const icons:CursorIcon[]=['arrow','text','pen']
export const tileSize=24,atlasWidth=tileSize*icons.length,atlasHeight=tileSize*2
let atlas:Uint8Array<ArrayBuffer>|undefined
export function cursorPixels(){
  if(atlas)return atlas
  const data=new Uint8Array(atlasWidth*atlasHeight*4)
  for(const [n,icon] of icons.entries()){
    const glyph=glyphs[icon]
    for(let row=0;row<2;row++){
      for(let y=-1;y<=glyph.length;y++)for(let x=-1;x<=glyph[0].length;x++){
        const filled=glyph[y]?.[x]==='#'
        let visible=filled
        if(!filled)for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(glyph[y+j]?.[x+i]==='#')visible=true
        if(!visible)continue
        const index=((y+1+row*tileSize)*atlasWidth+n*tileSize+x+1)*4
        data.fill(filled!==!!row?22:255,index,index+3)
        data[index+3]=255
      }
    }
  }
  return atlas=data
}
export function cursorPaint(frame:CursorFrame,icon:CursorIcon,width:number,height:number){
  const unit=Math.min(width,height)
  const pitch=Math.max(.5,unit/310*frame.size/100)*(frame.down ? .9 : 1)
  const glyph=glyphs[icon]
  const dx=icon==='text'?glyph[0].length/2:0
  const dy=icon==='text'?glyph.length/2:icon==='pen'?glyph.length-1:0
  const x=frame.x*width/100-(dx+1)*pitch,y=frame.y*height/100-(dy+1)*pitch
  const sprite=icons.indexOf(icon)+(frame.down?icons.length:0)
  const progress=Math.min(1,frame.age/.36)
  const opacity=frame.feedback&&frame.hit?(1-progress*progress)*.95:0
  const ringX=(frame.hit?.x??0)*width/100,ringY=(frame.hit?.y??0)*height/100
  const radius=unit*(.012+.057*progress*(2-progress))
  return {x,y,pitch,sprite,ringX,ringY,radius,opacity}
}
export type CursorPaint=ReturnType<typeof cursorPaint>

let sheet:HTMLCanvasElement|undefined
export function paintClassicCursor(ctx:CanvasRenderingContext2D,c:CursorPaint){
  if(!sheet){
    sheet=document.createElement('canvas')
    sheet.width=atlasWidth;sheet.height=atlasHeight
    const pixels=new Uint8ClampedArray(cursorPixels().buffer)
    sheet.getContext('2d')!.putImageData(new ImageData(pixels,atlasWidth,atlasHeight),0,0)
  }
  ctx.save()
  if(c.opacity){
    ctx.beginPath()
    ctx.arc(c.ringX,c.ringY,c.radius,0,2*Math.PI)
    ctx.globalAlpha=c.opacity*.6
    ctx.strokeStyle='#17171d'
    ctx.lineWidth=Math.max(2,c.pitch*1.8)
    ctx.stroke()
    ctx.globalAlpha=c.opacity
    ctx.strokeStyle='white'
    ctx.lineWidth=Math.max(1,c.pitch)
    ctx.stroke()
  }
  ctx.globalAlpha=1
  ctx.imageSmoothingEnabled=false
  ctx.drawImage(sheet,c.sprite%3*tileSize,Math.floor(c.sprite/3)*tileSize,tileSize,tileSize,c.x,c.y,c.pitch*tileSize,c.pitch*tileSize)
  ctx.restore()
}
