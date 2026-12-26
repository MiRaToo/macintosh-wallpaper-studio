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
    const b=Array.from(doc.querySelectorAll<HTMLButtonElement>('button')).filter(b=>!b.closest('.preset-filter')).find(b=>b.getAttribute('aria-label')===name||b.textContent?.trim()===name)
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
  function field(name:string){
    const input=doc.querySelector<HTMLInputElement>('input[aria-label="'+name+'"]')
    if(!input)throw Error('找不到数值「'+name+'」')
    return input
  }
  async function setNumber(name:string,value:number){
    const input=field(name)
    input.focus()
    Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value')!.set!.call(input,String(value))
    input.dispatchEvent(new win.Event('input',{bubbles:true}))
    await pause()
    input.blur()
    await pause()
    if(Math.abs(Number(field(name).value)-value)>.001)throw Error(name+' 未正确保存')
  }
  let count=0
  await until('.editor')
  await click('预设总览')
  await until('.preset-browser')
  const query=field('搜索预设或配色')
  Object.getOwnPropertyDescriptor(win.HTMLInputElement.prototype,'value')!.set!.call(query,'B站')
  query.dispatchEvent(new win.Event('input',{bubbles:true}))
  await pause()
  const results=doc.querySelectorAll<HTMLButtonElement>('.scene-picker>button')
  if(results.length!==1||results[0].getAttribute('aria-label')!=='一键三连')throw Error('预设搜索结果有误')
  results[0].click()
  await pause()
  await setNumber('窗口间距数值',94)
  await click('镜头')
  if(field('窗口间距数值').value!=='94'||field('画面方向数值').value!=='288')throw Error('镜头与画面设置不同步')
  await click('向上')
  if(field('画面方向数值').value!=='270')throw Error('方向快捷键错误')
  await click('恢复默认方向')
  await click('恢复默认间距')
  if(field('画面方向数值').value!=='288'||field('窗口间距数值').value!=='62')throw Error('三连默认值恢复失败')
  report.value+='通过预设搜索、相邻窗口间距和方向复位检查\n'
  for(const name of ['画面','镜头','速度','动作','互动','特效']){
    await click(name)
    if(name==='速度'&&!el('.pace-curve'))throw Error('单幕速度曲线没有展开')
  }
  await click('跨幕示例')
  await until('.clip-editor')
  await click('画面')
  const width=()=>doc.querySelectorAll('.scene-tile')[1].getBoundingClientRect().width
  const before=width()
  for(const length of [22,8,12]){
    await setNumber('预设时长数值',length)
    if(Math.abs(width()-before)>.1)throw Error('修改预设时长改变了标尺的比例')
  }
  report.value+='通过预设延长、缩短与时间轴比例检查\n'
  await click('互动')
  await click('添加鼠标路径')
  await click('起点')
  await setNumber('指针 X',10)
  await click('终点')
  await setNumber('指针 X',90)
  await seek(10)
  const x=field('指针 X').value
  await click('点击与拖动')
  await click('添加单击')
  await setNumber('点击时间',8.35)
  await seek(10)
  await click('路径')
  if(field('指针 X').value!==x)throw Error('点击动作改变了路径')
  await click('点击与拖动')
  await click('添加拖动')
  await setNumber('松开时间',11.75)
  await setNumber('按下时间',10.78)
  if(!el('.mouse-marker.click')||!el('.mouse-drag'))throw Error('时间轴缺少鼠标动作标记')
  report.value+='通过路径、独立点击和拖动时刻检查\n'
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
        if(name==='互动'){
          for(const tab of ['路径','响应','点击与拖动']){
            await click(tab)
            verify(tab)
          }
          await click('路径')
        }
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
  await click('跨幕示例')
  await click('选整段')
  const picked=()=>doc.querySelectorAll('.key-dot[data-picked]').length
  if(picked()!==6)throw Error('未选中跨幕运镜的 6 个关键帧')
  await click('复制关键帧')
  await click('粘至预设')
  await until('.paste-menu .choice')
  await click('适配时长')
  doc.querySelectorAll<HTMLButtonElement>('.paste-menu .choice')[3].click()
  // Cmd-Z must work immediately, even while the menu is fading out.
  await pause()
  const key=(code:string)=>el('.clip-grid')!.dispatchEvent(new win.KeyboardEvent('keydown',{
    key:code.slice(3).toLowerCase(),code,metaKey:true,bubbles:true,cancelable:true
  }))
  const start=()=>parseFloat(el('.lane-move .picked-span')!.style.left)
  if(picked()!==6||Math.abs(start()-70)>.01)throw Error('粘贴没有对齐到第四幕')
  key('KeyZ')
  await pause()
  if(picked()||doc.querySelectorAll('.lane-move .region').length!==3)throw Error('批量粘贴撤销失败')
  report.value+='\n通过整段运镜选择、适配预设和撤销检查'
}

button.onclick=async()=>{
  const frame=document.createElement('iframe')
  button.disabled=true
  report.value=''
  try{await check(frame)}
  catch(error){report.value+=String(error)}
  finally{frame.remove();button.disabled=false}
}
