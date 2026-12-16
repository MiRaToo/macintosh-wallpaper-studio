import player from 'virtual:player'
import saver from 'virtual:saver'
import { livelyPackage, macPackage } from './art/macPackage'
import { artworkName } from './art/artworkName'
import { standaloneDocument } from './art/document'
import { playlist, dimensions, cameraLoop, cameraProgress, shotLength, type Design } from './art/design'
import { movieCamera } from './art/camera'
import { Surface } from './art/surface'

export const macAvailable=!!saver
export type Kind = 'png'|'jpg'|'html'|'video'|'mac'|'windows'
export type OutputFile = { blob:Blob; name:string }
export type ExportJob = {
  design:Design; elapsed:number; now:number; longSide:number; kind:Kind; duration:number; name?:string
}

let outputSurface:Surface|undefined
const createSurface=()=>outputSurface??=new Surface(document.createElement('canvas'))
function drawForExport(surface:Surface,d:Design,width:number,height:number,time:number,now:Date){
  surface.draw(d,width,height,time,now)
  if(!surface.complete || surface.canvas.width!==width || surface.canvas.height!==height) {
    throw Error('画布空间不足，请选择较小的分辨率。')
  }
}

export function playerDocument(design: Design,elapsed:number,name?:string) {
  return standaloneDocument(design,elapsed,player,name)
}

export async function exportWallpaper(job:ExportJob, signal:AbortSignal, progress:(n:number)=>void):Promise<OutputFile> {
  signal.throwIfAborted()
  const name=artworkName(job.name)
  if(job.kind==='mac'){
    const data=Uint8Array.from(atob(saver),c=>c.charCodeAt(0))
    const zip=macPackage(data,playerDocument(job.design,job.elapsed,name),name)
    return {blob:new Blob([zip],{type:'application/zip'}),name:(name||'Macintosh-ScreenSaver')+'.zip'}
  }
  if(job.kind==='html'){
    return {blob:new Blob([playerDocument(job.design,job.elapsed,name)],{type:'text/html;charset=utf-8'}),name:(name||'Macintosh-Live')+'.html'}
  }
  const surface=createSurface()
  try {
    if(job.kind==='windows'){
      drawForExport(surface,job.design,480,270,job.elapsed,new Date(job.now))
      const thumbnail=Uint8Array.from(atob(surface.canvas.toDataURL('image/jpeg',.9).split(',')[1]),c=>c.charCodeAt(0))
      const title=name||'Macintosh'
      const zip=livelyPackage(playerDocument(job.design,job.elapsed,title),title,thumbnail)
      return {blob:new Blob([zip],{type:'application/zip'}),name:title+'.zip'}
    }
    return await renderFile(surface,job,signal,progress)
  } finally {
    // Release the large export framebuffer as soon as it is safe to do so.
    surface.canvas.width=surface.canvas.height=1
  }
}

async function renderFile(surface:Surface,job:ExportJob,signal:AbortSignal,progress:(n:number)=>void):Promise<OutputFile> {
  const {design,elapsed,now,longSide,kind,duration}=job
  const [width,height]=dimensions(design.ratio,longSide)
  const name='Macintosh-'+width+'x'+height
  const instant=new Date(now)
  drawForExport(surface,design,width,height,elapsed,instant)
  signal.throwIfAborted()
  if(kind!=='video') {
    const blob=await new Promise<Blob>((resolve,reject)=>surface.canvas.toBlob(b=>b?resolve(b):reject(Error('图片生成失败，请降低分辨率。')),
      kind==='jpg'?'image/jpeg':'image/png',.98))
    return {blob,name:name+'.'+kind}
  }

  const {BufferTarget,CanvasSource,Mp4OutputFormat,WebMOutputFormat,Output,canEncodeVideo}=await import('mediabunny')
  const fps=30
  // Avoid multi-gigabyte intermediate buffers for slow 4K orbits.
  const bitrate=Math.round(Math.min(width*height*5.6,256*1024*1024*8/duration))
  let codec:'avc'|'vp9'|'vp8'|undefined
  for (const c of ['avc','vp9','vp8'] as const) {
    if(await canEncodeVideo(c,{width,height,bitrate,frameRate:fps})) {
      codec=c;break
    }
  }
  if(!codec) throw Error('当前浏览器无法编码此尺寸的视频。请降低分辨率，或选择动态网页。')
  const mp4=codec==='avc'
  const output=new Output({
    format:mp4? new Mp4OutputFormat({fastStart:'reserve'}):new WebMOutputFormat(),
    target:new BufferTarget(),
  })
  const stream = new CanvasSource(surface.canvas,{codec,bitrate,keyFrameInterval:2})
  // Fit sprite repeats to one camera orbit only in encoded loops.
  const loop=cameraLoop(design)
  const timed=playlist(design)||design.cuts?.length||design.framing||design.script||design.move==='track'
  const movie=timed?design:{...design,shot:shotLength(design)/(design.cameraSpeed||1),
    cameraSpeed:design.cameraSpeed===0?0:1,cameraOffset:cameraProgress(design,elapsed),...movieCamera(design,elapsed)}
  const count=Math.max(1,Math.round(duration*fps))
  output.addVideoTrack(stream,{frameRate:fps,maximumPacketCount:count+2})
  try {
    await output.start()
    // Render one full mathematical orbit, never the duplicate final frame.
    // Freeze the clock on video exports so its minute hand also loops cleanly.
    for(let i=0;i<count;i++) {
      signal.throwIfAborted()
      drawForExport(surface,movie,width,height,(timed?elapsed:0)+i/count*loop,instant)
      await stream.add(i/fps,1/fps)
      if(i%5===0) {
        progress((i+1)/count)
        await new Promise(resolve=>setTimeout(resolve,0))
      }
    }
    signal.throwIfAborted()
    await output.finalize()
    progress(1)
    if(!output.target.buffer) throw Error('未能写入视频，请重新尝试。')
    return {blob:new Blob([output.target.buffer],{type:mp4?'video/mp4':'video/webm'}),name:name+(mp4?'.mp4':'.webm')}
  } catch(e) {
    if(output.state==='started') await output.cancel().catch(()=>{})
    throw e
  }
}
