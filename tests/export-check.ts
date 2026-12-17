import { PRESETS, RATIOS, preset, dimensions, period, flowing, type Design, type Ratio } from '../src/art/design'
import { addCue } from '../src/art/mouse'
import { newRegion, regions } from '../src/art/score'
import { classicSequence, seekScene } from '../src/art/playlist'
import { templatePath } from '../src/art/mouseTemplates'
import { Surface } from '../src/art/surface'
import { homeView, movieCamera } from '../src/art/camera'
import { letterIcon, textRows, fontRange, sizedText } from '../src/art/typography'
import { compose } from '../src/art/compose'
import { readArtworkFile } from '../src/art/document'
import { exportWallpaper, macAvailable, playerDocument, type Kind } from '../src/output'
import { localPixels, quantize, trimGlyph } from '../src/art/ink'
import { ALL_FORMATS, BlobSource, Input, VideoSampleSink } from 'mediabunny'

const report=document.querySelector('section')!
const media=document.querySelector('div')!
const button=document.querySelector('button')!
const job=new AbortController()
function line(s:string) {
  const p=document.createElement('p')
  p.textContent=s;report.appendChild(p)
  return p
}
const fixed=Date.UTC(2026,0,1,2,9)
const go=(design:Design,kind:Kind,longSide=1920,progress:((n:number)=>void)=()=>{})=>
  exportWallpaper({design,elapsed:0,kind,longSide,duration:8,now:fixed},job.signal,progress)
function check(ok:unknown,message:string) {
  if(!ok)throw Error(message)
}
function sample(source:CanvasImageSource,w=150,h=94) {
  const canvas = document.createElement('canvas')
  canvas.width=w;canvas.height=h
  const c=canvas.getContext('2d')!
  c.drawImage(source,0,0,w,h)
  const data=c.getImageData(0,0,w,h).data
  let dark=255,light=0
  for(let i=0;i<data.length;i+=4){
    const v = (data[i]+data[i+1]+data[i+2])/3
    dark=Math.min(v,dark);light=Math.max(v,light)
    check(data[i+3]===255,'透明度为 '+data[i+3]+'，采样位置 '+i/4)
  }
  check(light-dark>25,'图像对比度过低或画布为空')
  return data
}
function difference(a:Uint8ClampedArray,b:Uint8ClampedArray) {
  return a.reduce((sum,v,i)=>sum+Math.abs(v-b[i]),0)/(a.length*.75)
}
const loaded=(e:HTMLElement,event:string)=>new Promise<void>((res,rej)=>{
  e.addEventListener(event,()=>res(),{once:true})
  e.addEventListener('error',()=>rej(Error('媒体加载失败')),{once:true})
})
async function test() {
  line('开始检查')
  const view=document.createElement('canvas')
  const layer=new Surface(view)
  for (let n=0; n<PRESETS.length;n++){
    const art=preset(n)
    layer.draw(art,960,540,0,new Date(fixed))
    const start=sample(view)
    layer.draw(art,960,540,period(art)/7,new Date(fixed))
    const second=sample(view)
    layer.draw(art,960,540,period(art),new Date(fixed))
    const end=sample(view)
    if(art.cameraSpeed!==0)check(difference(start,second)>1,'动画没有变化 '+n)
    if(flowing(art)){
      // Live one-way pans keep travelling past a period. The encoder
      // retraces that axis to close the recorded loop (see output.ts).
      layer.draw(art,960,540,period(art)+.001,new Date(fixed))
      check(difference(end,sample(view))<.5,'连续平移发生跳变 '+n)
      const movie={...art,...movieCamera(art,0)}
      layer.draw(movie,960,540,0,new Date(fixed))
      check(difference(start,sample(view))<.5,'平移导出起点偏移 '+n)
      layer.draw(movie,960,540,period(movie),new Date(fixed))
      check(difference(start,sample(view))<.5,'平移视频循环端点不同 '+n)
    }else check(difference(start,end)<.5,'循环端点不同 '+n)
    const plane=compose(art,new Date(fixed))
    layer.draw(art,960,540,0,new Date(fixed),homeView)
    const top=layer.current!
    check(top.tilt===0 && top.squash===1 && top.sin===0,'顶视图形变 '+n)
    if(art.ids.length)check(difference(start,sample(view))>1,'顶视图未切换 '+n)
    for(const item of plane.placements!){
      const x=(item.left+(item.w-plane.map.width)/2-top.x)/top.span
      const y=(item.top+(item.h-plane.map.height)/2-top.y)/top.span
      check(layer.pick(x,y)?.id===item.id,'顶视图点选错误 '+n+' '+item.id)
    }
    layer.draw(art,960,540,0,new Date(fixed))
    check(difference(start,sample(view))<.5,'退出顶视图后画面不同 '+n)
  }
  line('通过 '+layer.mode+' 渲染、'+PRESETS.length+' 套预设和动画首尾连续性检查')
  line('通过全部预设的顶视图点选和返回预览后的逐像素对照')
  const tour:Design={...preset(0),move:'tour',spectrum:true}
  const sheet=document.createElement('canvas')
  sheet.width=1800;sheet.height=1352
  sheet.style.width='100%'
  const tiles=sheet.getContext('2d')!
  media.appendChild(sheet)
  for(let i=0;i<12;i++) {
    const elapsed=period(tour)*i/12
    layer.draw(tour,900,506,elapsed,new Date(fixed))
    sample(view)
    tiles.drawImage(view,i%3*600,Math.floor(i/3)*338,600,338)
  }
  for(const ratio of Object.keys(RATIOS) as Ratio[]){
    const [w,h]=dimensions(ratio,640)
    layer.draw(tour,w,h,0,new Date(fixed))
    const first=sample(view)
    layer.draw(tour,w,h,period(tour)-.001,new Date(fixed))
    check(difference(first,sample(view))<.5,'巡游首尾跳动 '+ratio)
  }
  line('通过 6 个巡游场景和 7 种画幅的光谱循环检查')
  const fallback=document.createElement('canvas')
  fallback.getContext('2d')
  const alt=new Surface(fallback)
  alt.draw(preset(0),900,506)
  sample(fallback)
  alt.draw(tour,320,690,period(tour)/6,new Date(fixed))
  sample(fallback)
  alt.draw(preset(0),900,506)
  media.appendChild(fallback)
  line('通过 Canvas 2D 后备渲染')
  for(const surface of [layer,alt]){
    const still:Design={...preset(0),effect:'off'}
    const time=32/3*.37, now=new Date(fixed)
    const impulse={x:.45,y:.5,age:.13,power:1}
    const read=(d:Design,interactive=false,top=false)=>{
      surface.draw(d,840,472,time,now,top?homeView:undefined,interactive?impulse:undefined)
      return sample(surface.canvas,320,180)
    }
    const plain=read(still)
    for(const effect of ['wave','dissolve'] as const){
      const design={...still,effect}
      check(difference(plain,read(design))>1.1,'特效未生效 '+effect)
      check(difference(read(still,false,true),read(design,true,true))===0,'特效干扰编辑')
    }
    for(const pointer of ['ripple','scatter'] as const){
      check(difference(plain,read({...still,pointer},true))>.08,'鼠标反馈未生效 '+pointer)
    }
    check(difference(plain,read({...still,pointer:'off'},true))===0,'关闭互动后仍在移动')
    const r=newRegion('pointer',0,8)
    const click=addCue(r,3,'click')!
    const stamped=(withClick:boolean,seconds:number)=>{
      const edit={...still,sequence:[{...still,shot:8}],score:{pointer:[withClick?click:r]}}
      surface.draw(edit,640,360,seekScene(edit,0,seconds/8),now)
      return sample(surface.canvas,320,180)
    }
    check(difference(stamped(true,2.97),stamped(false,2.97))===0,'单击提前出现')
    check(difference(stamped(true,3.1),stamped(false,3.1))>.08,'定时单击未触发')
    const scenes=classicSequence('16:9')
    const pointer=regions(scenes,undefined,'pointer').map((region,i)=>templatePath(scenes,undefined,region,i*20+10,'scene')!)
    const program={...still,sequence:scenes,score:{pointer}}
    for(const [i,frame] of scenes.entries()){
      const state=(f:number)=>{
        surface.draw(program,640,360,seekScene(program,i,f),now)
        return surface.tile!.data.slice()
      }
      const before=state(.1),after=state(.83)
      check(before.some((n,j)=>n!==after[j]),'场景操作无效 '+frame.layout)
      state(.45)
      check(!state(.83).some((n,j)=>n!==after[j]),'重播结果不同 '+frame.layout)
      check(!state(.1).some((n,j)=>n!==before[j]),'倒拖未复位 '+frame.layout)
    }
    line('通过 '+surface.mode+' 定时单击、六幕互动和倒拖重播检查')
    line('通过 '+surface.mode+' 消散、波浪、指针反馈和顶视图隔离检查')
  }
  for(const [art,kind,side] of [[preset(0),'png',5120],[preset(1,'16:10'),'jpg',3840],[preset(2,'9:19.5'),'png',1920]] as const) {
    const out=await go(art,kind,side)
    const img=new Image()
    img.src=URL.createObjectURL(out.blob)
    await img.decode()
    const [w,h]=dimensions(art.ratio,side)
    check(img.naturalWidth===w && img.naturalHeight===h,'尺寸错误')
    check(out.blob.type.endsWith(kind==='png'?'png':'jpeg'),'图片格式错误')
    sample(img)
    const bytes = await localPixels(new File([out.blob],out.name,{type:out.blob.type}))
    check(trimGlyph(quantize(bytes,130,false,true)).length>0,'量化失败')
    line('通过 '+out.name+' 及像素转换')
    if(art.ratio==='9:19.5')img.style.width='84px'
    media.appendChild(img)
  }
  for(const face of ['classic','mono'] as const){
    for(const s of ['你好Mac','Hi','像素壁纸','HELLO','Mél','WAVY','像素壁纸家']){
      const max=fontRange(s,face,'icon').max
      for(const px of [7,max,32]){
        const icon=letterIcon(s,face,false,32,32,px)
        check(icon.length && icon.length<=32 && icon[0].length<=32,'指定字号图案越界 '+s)
      }
      const g=letterIcon(s,face)
      check(g.length && g.length<=32 && g[0].length<=32,'文字图案越界 '+s)
    }
    for(const s of ['欢迎使用 Macintosh！','我的像素壁纸'.repeat(4),'W'.repeat(24),'Hello, Macintosh!']){
      for(const area of ['hello','write','desktop'] as const){
        const {max}=fontRange(s,face,area)
        const result=sizedText(s,face,area,max)
        check(result && result.size===max && result.lines.length,'字号上限不匹配 '+s+' '+area)
      }
      const rows=textRows(s,122,16,15,face)
      check(rows.length>0 && rows.length<=3 && rows.every(g=>g.length && g.length<=16 && g[0].length<=122),'欢迎语越界 '+s)
    }
  }
  line('通过经典、等宽字形、中英文混排和字号上限检查')
  const lettering={text:'HELLO',face:'classic',stacked:false,fontSize:8} as const
  const custom=[{id:'hello-1',name:'字母',group:'自制' as const,glyph:letterIcon('HELLO','classic',false,32,32,8),lettering}]
  const design:Design={...preset(1),text:'你好，Mac！',letterFace:'mono',fontSize:18,spectrum:true,custom,ids:['mac','hello-1']}
  const title='月光电台 🌙'
  const named={design,name:'../'+title+'.zip',elapsed:0,longSide:1920,duration:8,now:fixed}
  if(macAvailable){
    const mac=await go({...design,speed:1.75,effect:'wave'},'mac')
    const text=await mac.blob.text()
    check(mac.blob.type==='application/zip' && text.includes('Macintosh-Studio.saver/Contents/MacOS/MacintoshStudio') &&
      text.includes('Macintosh-Live.html') && text.includes('"speed":1.75') && text.includes('"effect":"wave"'),'屏保 ZIP 缺少插件或设计')
    const archive=await exportWallpaper({...named,kind:'mac'},job.signal,()=>{})
    const zipText=await archive.blob.text()
    check(archive.name===title+'.zip' && zipText.includes(title+'.html') &&
      zipText.includes('<title>'+title+'</title>') && zipText.includes('"name":"'+title+'"'),'Mac 导出名称不一致')
    line('通过 Mac 屏保包、作品名称和所选动效设置检查')
  }
  const webpage=await exportWallpaper({...named,kind:'html'},job.signal,()=>{})
  const namedArt=await readArtworkFile(new File([webpage.blob],webpage.name))
  check(webpage.name===title+'.html' && namedArt.name===title,'动态网页未保留作品名称')
  const doc=playerDocument(design,0)
  const exported=await go(design,'html')
  const imported=await readArtworkFile(new File([exported.blob],exported.name,{type:'text/html'}))
  layer.draw(design,960,540,0,new Date(fixed))
  const initial=sample(view)
  layer.draw(preset(2),960,540,0,new Date(fixed))
  layer.draw(imported.design,960,540,imported.elapsed,new Date(fixed))
  check(difference(initial,sample(view))===0,'导入后渲染不同')
  line('通过动态网页导出、重新导入和逐像素对比')
  check(!/<script.*src=|<link.+href=/i.test(doc),'网页存在外部网络依赖')
  const attack=playerDocument({...design,text:'</script><img src=x onerror=0>'},1)
  check(!attack.includes('</script><img src=x'),'文字未转义')
  const frame=document.createElement('iframe')
  frame.height='180'
  frame.srcdoc=doc
  const ready=loaded(frame,'load')
  media.appendChild(frame)
  await ready
  const first=sample(frame.contentDocument!.querySelector('canvas')!)
  await new Promise(r=>setTimeout(r,550))
  const next=sample(frame.contentDocument!.querySelector('canvas')!)
  check(difference(first,next)>.1,'动态网页没有播放')
  line('通过独立动态网页加载、输入转义及动画检查')
  const cancel=new AbortController()
  let cancelled=false
  try {
    await exportWallpaper({design:tour,elapsed:0,kind:'video',longSide:1280,duration:1,now:fixed},
      cancel.signal,()=>cancel.abort())
  } catch(e) {
    cancelled=cancel.signal.aborted && e instanceof DOMException && e.name==='AbortError'
  }
  check(cancelled,'取消生成未及时生效')
  line('通过视频中途取消检查')
  await checkMovie(preset(0),8)
  await checkMovie(tour,30)
  line('自检全部通过')
}
async function checkMovie(design:Design,duration:number) {
  const status=line('编码中…')
  const out=await exportWallpaper({design,elapsed:0,kind:'video',longSide:1920,duration,now:fixed},job.signal,
    p=>status.textContent='正在生成 '+duration+' 秒 1080p 视频 '+Math.round(p*100)+'%')
  const video=document.createElement('video')
  video.controls=true
  video.muted=true
  video.loop=true
  const decoded=loaded(video,'loadeddata')
  video.src=URL.createObjectURL(out.blob)
  media.appendChild(video)
  await decoded
  check(video.videoWidth===1920 && video.videoHeight===1080 && Math.abs(video.duration-duration)<.05,'视频参数错误')
  // Verify actual samples decoded from the file. A background or occluded
  // <video> may not have a presented frame at the time of loadeddata.
  const input=new Input({formats:ALL_FORMATS,source:new BlobSource(out.blob)})
  const track=await input.getPrimaryVideoTrack()
  if (!track) throw Error('未找到视频轨道')
  const sink=new VideoSampleSink(track)
  async function at(n:number) {
    const decoded=await sink.getSample(n)
    if (!decoded) throw Error('无法解码 '+n+' 秒的视频帧')
    try { return sample(decoded.toCanvasImageSource()) }
    finally { decoded.close() }
  }
  const firstFrame=await at(0),middle=await at(duration/4),end=await at(duration-.01)
  if(design.move==='tour'){
    for(let i=1;i<6;i++)check(difference(firstFrame,await at(duration*i/6))>5,'巡游片段异常 '+i)
  }
  input.dispose()
  const travel=difference(firstFrame,middle),cut=difference(firstFrame,end)
  check(travel>2 && cut<travel*.55,'未检测到动画或有明显跳帧')
  status.textContent='通过 '+out.blob.type+' 视频编解码，1920 × 1080，'+video.duration+' 秒，'+Math.round(out.blob.size/1024)+' KB，首尾色差 '+cut.toFixed(2)+'，运动色差 '+travel.toFixed(2)
}
button.addEventListener('click',()=>{
  button.disabled=true
  test().catch(err=>{line('自检失败 '+err.message).className='error';console.error(err)})
})
