import { Bitmap, type Glyph } from '../src/art/bitmap'
import { centerGlyph } from '../src/art/ink'
import { compose } from '../src/art/compose'
import { preset, PRESETS } from '../src/art/design'
import { letterIcon, pixelText, ideographic } from '../src/art/typography'

// Preserve the previous renderer here only for side-by-side visual regression checks.
function previous(text:string,width:number,size:number) {
  const b=new Bitmap(width,size+4)
  const c=document.createElement('canvas')
  c.width=width;c.height=b.height
  const ctx=c.getContext('2d')!
  ctx.font=ideographic(text)?'400 '+size+'px "PingFang SC","Microsoft YaHei",sans-serif':'bold '+size+'px "Geneva","Arial",sans-serif'
  ctx.textBaseline='middle'
  ctx.fillText(text,0,Math.round(c.height/2),width)
  const a=ctx.getImageData(0,0,width,b.height).data
  for(let i=0;i<b.data.length;i++)b.data[i]=Number(a[4*i+3]>(ideographic(text)?98:100))
  return b.glyph()
}
function originalMark(s:string) {
  const chars=Array.from(s.trim())
  if(!ideographic(s))return previous(s,32,chars.length<=2?23:15)
  if(chars.length<=2)return previous(s,32,chars.length===1?28:16)
  const b=new Bitmap(32,32)
  const split=Math.ceil(chars.length/2)
  for(const [i,row] of [chars.slice(0,split),chars.slice(split)].entries()){
    const g=previous(row.join(''),32,15)
    if(g.length)b.paste(g,Math.floor((32-g[0].length)/2),Math.floor((16-g.length)/2)+16*i)
  }
  return b.glyph()
}
function paint(g:Glyph,zoom:number,canvas=document.createElement('canvas'),grid=false){
  canvas.width=g[0].length*zoom;canvas.height=g.length*zoom
  const c=canvas.getContext('2d')!
  c.fillStyle=grid?'#4d407f':'#282432'
  g.forEach((line,y)=>[...line].forEach((p,x)=>{if(p==='#')c.fillRect(zoom*x,zoom*y,zoom,zoom)}))
  if(grid){
    c.fillStyle='#6951a719'
    for(let i=1;i<32;i++){
      c.fillRect(i*zoom,0,1,canvas.height)
      c.fillRect(0,i*zoom,canvas.width,1)
    }
  }
  return canvas
}
const input=document.querySelector('input')!
const examples=document.querySelectorAll('button')
function show(){
  const text=input.value.trim()
  const boards=document.querySelectorAll<HTMLCanvasElement>('#marks canvas')
  const samples=[originalMark(text),letterIcon(text),letterIcon(text,'mono')]
  samples.forEach((g,i)=>paint(centerGlyph(g),8,boards[i],true))
  examples.forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===text)))
}
input.oninput=show
examples.forEach(b=>b.onclick=()=>{input.value=b.textContent!;show()})
show()

function specimen(label:string,g:Glyph,z:number){
  const s=document.createElement('span')
  s.textContent=label
  document.querySelector('#lines')!.append(s,paint(g,z))
}
const hello='Hello, Macintosh!'
specimen('原版',previous(hello,118,14),6)
specimen('经典',pixelText(hello,118,14),6)
specimen('等宽',pixelText(hello,118,14,'mono'),6)
specimen('大写',pixelText('ABCDEFGHIJKLMNOPQRSTUVWXYZ',260,13),3)
specimen('小写',pixelText('abcdefghijklmnopqrstuvwxyz',260,13),3)
specimen('混排',pixelText('你好，Mac!  ·  1984  ·  Il1i O0  ·  glyphs',260,15),3)
for(const layout of ['hello','write','desktop']){
  const i=PRESETS.findIndex(p=>p.layout===layout)
  const b=compose(preset(i)).map
  const fig=document.createElement('figure'),cap=document.createElement('figcaption')
  cap.textContent=PRESETS[i].name
  fig.append(paint(b.glyph(false),1),cap)
  document.querySelector('#words')!.append(fig)
}
