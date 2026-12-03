// Capture the actual embedded desktop UI, with local sample documents and no external requests.
import {createServer} from 'node:http'
import {readFile,mkdir} from 'node:fs/promises'
import {resolve,extname} from 'node:path'
import {pathToFileURL} from 'node:url'
import {boardBounds,transformItem} from '../web/src/whiteboardModel.js'
const {chromium}=await import(process.env.MAMBO_PLAYWRIGHT_MODULE?pathToFileURL(process.env.MAMBO_PLAYWRIGHT_MODULE).href:'playwright-core')
const output=resolve(process.argv[2]||'web/public/utilities-previews'),root=resolve('desktop/dist')
await mkdir(output,{recursive:true})
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.png':'image/png','.woff2':'font/woff2','.svg':'image/svg+xml'}
const server=createServer(async(req,res)=>{
 const pathname=new URL(req.url,'http://localhost').pathname
 const file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname))
 if(!file.startsWith(root+'/'))return res.writeHead(403).end()
 try{res.setHeader('Content-Type',types[extname(file)]||'application/octet-stream');res.end(await readFile(file))}catch{res.writeHead(404).end()}
})
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
const origin='http://127.0.0.1:'+server.address().port
let browser
try{
 browser=await chromium.launch({executablePath:process.env.MAMBO_CHROME||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']})
 const context=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1})
 await context.addInitScript(()=>{window.mamboDistribution='store';window.mamboUpdateSession='preview';localStorage.setItem('mambo.language','en')})
 await context.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort())
 const page=await context.newPage(),errors=[]
 page.on('pageerror',error=>errors.push(error.message))
 await page.goto(origin+'/#/tools/whiteboard')
 await page.locator('.whiteboard-canvas').waitFor()
 const template=JSON.parse(await readFile(new URL('../branding/preview/whiteboard.mambo-board',import.meta.url),'utf8'))
 const bounds=boardBounds(template.items),scale=.75
 // Preserve every supplied stroke and its colors; only position/scale the complete artwork.
 const artwork=template.items.map(item=>transformItem(item,[scale,0,0,scale,110-bounds.x*scale,80-bounds.y*scale]))
 const items=[...artwork,
  {kind:'table',id:'table',x:130,y:400,width:420,height:180,color:'#85c9ed',lineWidth:3,rows:3,columns:5},
  {kind:'text',id:'code',x:640,y:405,width:490,height:180,text:'for (int i = 0; i < n; ++i) {\n    dp[i] = solve(i);\n}',color:'#6adbbc',fontSize:25,fontFamily:'Consolas'},
 ]
 await page.locator('.whiteboard input[type=file]').setInputFiles({name:'ideas.mambo-board',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({format:'mambo-whiteboard',version:1,items}))})
 await page.evaluate(()=>document.fonts.ready)
 await page.waitForTimeout(1000)
 await page.screenshot({path:output+'/whiteboard.png'})
 await page.goto(origin+'/#/tools/graph')
 await page.locator('[data-vertex]').first().click()
 await page.locator('.graph-toolbar button:has(svg)').last().click()
 await page.locator('.graph-toolbar button[aria-controls="graph-tool-data"]').click()
 await page.waitForTimeout(1200)
 await page.screenshot({path:output+'/graph.png'})
 await page.goto(origin+'/#/tools/workspace')
 await page.locator('.problem-tools-area .whiteboard-canvas').waitFor()
 await page.locator('.problem-tools-area .graph-canvas').waitFor()
 await page.locator('.whiteboard-zoom button').last().click()
 if(await page.locator('.graph-data').isVisible())await page.locator('.graph-data .icon-btn').click()
 await page.waitForTimeout(1200)
 await page.screenshot({path:output+'/workspace.png'})
 if(errors.length)throw new Error(errors.join('\n'))
 console.log('Captured Whiteboard, Graph Editor and workspace previews: '+output)
}finally{await browser?.close();server.close()}
