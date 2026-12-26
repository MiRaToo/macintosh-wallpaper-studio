import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { build } from 'esbuild'
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { standaloneDocument } from './src/art/document'
import { TRIPLE } from './src/art/design'
import { mouseExample } from './src/art/example'
import { demoDesign, scenePreset, scenePreviewStart, seekScene } from './src/art/playlist'

function thirdPartyNotices() {
  const lock=JSON.parse(readFileSync('package-lock.json','utf8')) as {
    packages:Record<string,{version:string;dev?:boolean;resolved?:string}>
  }
  const notices=[]
  for(const [path,entry] of Object.entries(lock.packages)){
    if(!path || entry.dev || path.includes('/@types/') || path.endsWith('/csstype'))continue
    const file=readdirSync(path).find(s=>/^license(\.|$)/i.test(s))
    if(!file)continue
    const name=path.replace('node_modules/','')
    const source=name==='mediabunny'?'\nUnmodified source code (npm package, MPL 2.0)\n'+entry.resolved+'\n':''
    notices.push(name+' '+entry.version+'\n'+source+readFileSync(resolve(path,file),'utf8'))
  }
  return notices.join('\n\n').replace(/<\/script/gi,'<\\/script')
}

let player=''
let release=false

export default defineConfig({
  base: './',
  plugins:[
    viteSingleFile(),
    {
      name:'wallpaper-player',
      configResolved(config){release=config.command==='build'},
      transformIndexHtml:{
        order:'pre',
        handler(html,ctx) {
          const icon=readFileSync('src/icon.svg').toString('base64')
          const page=html.replace('./src/icon.svg','data:image/svg+xml;base64,'+icon)
          if(ctx.server)return page
          return page.replace('</body>','<script type="text/plain" id="third-party-notices">\n'+thirdPartyNotices()+'</script>\n</body>')
        }
      },
      resolveId(id) {return ['virtual:player','virtual:saver'].includes(id) ? '\0'+id : undefined},
      async load(id) {
        const native=id==='\0virtual:saver'
        if(!native && id!=='\0virtual:player')return
        const archive=resolve('mac/build/Macintosh-Studio.saver.zip')
        if(native && (!release || process.platform!=='darwin')){
          if(!release)this.addWatchFile(archive)
          return 'export default '+JSON.stringify(existsSync(archive)?readFileSync(archive).toString('base64'):'')
        }
        const bundle = await build({
          entryPoints:['src/player.ts'],bundle:true,minify:true,platform:'browser',target:'es2020',
          format:'iife',write:false,metafile:true
        })
        for (const file of Object.keys(bundle.metafile.inputs)) this.addWatchFile(resolve(file))
        player=bundle.outputFiles[0].text
        if(native){
          execFileSync('/bin/sh',['mac/build.sh','-'],{
            input:standaloneDocument(demoDesign(),0,player),stdio:['pipe','inherit','inherit']
          })
          return 'export default '+JSON.stringify(readFileSync(archive).toString('base64'))
        }
        return 'export default ' + JSON.stringify(player)
      },
      async writeBundle({dir}){
        if(!dir||!player)return
        const demo=standaloneDocument(demoDesign(),0,player)
        writeFileSync(resolve(dir,'Macintosh-Live.html'),demo)
        const triple=scenePreset(TRIPLE)
        writeFileSync(resolve(dir,'Macintosh-Triple.html'),standaloneDocument(triple,scenePreviewStart(triple),player,'一键三连'))
        const mouse=mouseExample()
        writeFileSync(resolve(dir,'Macintosh-Mouse.html'),standaloneDocument(mouse,seekScene(mouse,0,0),player,'鼠标互动 · 六幕示例'))
        // Keep the old renderer isolated in the comparison page. The
        // editor and standalone player ship only the native bitmap cuts.
        const sheet=await build({
          entryPoints:['tests/typography-check.ts'],bundle:true,minify:true,platform:'browser',
          target:'es2022',format:'iife',write:false
        })
        const html=readFileSync('tests/typography.html','utf8')
          .replace('href="/"','href="./index.html"')
          .replace('<script type="module" src="./typography-check.ts"></script>',()=>'<script>'+sheet.outputFiles[0].text+'</script>')
        writeFileSync(resolve(dir,'Macintosh-Type.html'),html)
      },
    },
  ],
  build:{
    target:'es2022',
    chunkSizeWarningLimit:1600,
    rollupOptions:{
      onwarn(warning,warn) {
        // The browser-only bundle does not need React server directives.
        if(warning.code==='MODULE_LEVEL_DIRECTIVE' && warning.message.includes('use client')) return
        warn(warning)
      },
    },
  },
})
