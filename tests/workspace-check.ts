export {}
const button=document.querySelector('button')!
const report=document.querySelector('output')!
const screens=[[1366,768],[1280,630],[1024,900],[1440,900]]
const pause=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))

async function check(frame:HTMLIFrameElement){
  frame.width='1366'
  frame.height='768'
  frame.srcdoc='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><body><div id="root"></div></body></html>'
  const loaded=new Promise<void>(resolve=>frame.onload=()=>resolve())
  document.body.append(frame)
  await loaded
  const win=frame.contentWindow as Window & typeof globalThis
  const doc=win.document
  // Install storage in this realm before loading the editor. Never touch the
  // real draft, even on a failed assertion or when the test page is closed.
  const storage=new Map<string,string>()
  Object.defineProperty(win,'localStorage',{value:{
    getItem:(k:string)=>storage.get(k)??null,
    setItem:(k:string,v:string)=>storage.set(k,v),
    removeItem:(k:string)=>storage.delete(k)
  }})
  const script=doc.createElement('script')
  script.type='module'
  script.src='/src/main.tsx'
  doc.body.append(script)
  const el=(selector:string)=>doc.querySelector<HTMLElement>(selector)
  async function until(selector:string){
    const deadline=performance.now()+10000
    while(!el(selector)){
      if(performance.now()>deadline)throw Error('找不到 '+selector)
      await pause()
    }
  }
  async function click(name:string){
    const b=Array.from(doc.querySelectorAll('button')).find(b=>b.getAttribute('aria-label')===name||b.textContent?.trim()===name)
    if(!b)throw Error('找不到「'+name+'」')
    b.click()
    await pause()
  }
  async function seek(seconds:number){
    const slider=el('.ruler input')!
    const set=Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value')!.set!
    set.call(slider,String(seconds))
    slider.dispatchEvent(new win.Event('input',{bubbles:true}))
    await pause()
  }
  let count=0
  await until('.editor')
  for(const name of ['画面','镜头','速度','动作','互动','特效']){
    await click(name)
    if(name==='速度'&&!el('.pace-curve'))throw Error('单幕速度曲线没有展开')
  }
  await click('跨幕示例')
  await until('.clip-editor')
  for(const mode of ['左右分栏','通栏时间轴','竖屏预览']){
    await click('工作区布局')
    await until('.layout-picker')
    await click(mode)
    await click('工作区布局')
    for(const [width,height] of screens){
      frame.width=String(width)
      frame.height=String(height)
      await pause()
      const info=mode+'  '+width+' × '+height
      const pane=el('.editor')!
      function verify(name:string){
        const root=doc.documentElement
        if(root.scrollWidth>width+1||root.scrollHeight>height+1||
           pane.scrollWidth>pane.clientWidth+1||pane.scrollHeight>pane.clientHeight+1){
          throw Error(info+' 的「'+name+'」超出可见区域，属性栏需 '+pane.scrollHeight+' px，可用 '+pane.clientHeight+' px')
        }
        count++
      }
      await seek(10.78)
      for(const name of ['画面','镜头','速度','动作','互动','特效','转场']){
        await click(name)
        verify(name)
      }
      await seek(35)
      await click('动作')
      verify('音量动作')
      await seek(48)
      await click('画面')
      verify('文稿画面')
      report.value+=info+'  通过\n'
    }
  }
  report.value+='通过 '+count+' 项布局检查'
}

button.onclick=async()=>{
  const frame=document.createElement('iframe')
  button.disabled=true
  report.value=''
  try{await check(frame)}
  catch(error){report.value+=String(error)}
  finally{frame.remove();button.disabled=false}
}
