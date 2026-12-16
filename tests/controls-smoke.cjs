const {_electron:electron}=require('playwright-core');
const assert=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs/promises');
(async()=>{
 let reloads=0;const server=require('node:http').createServer((request,response)=>{reloads++;if(request.url==='/pixel.svg'){response.writeHead(200,{'content-type':'image/svg+xml'});response.end('<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="80" height="80" fill="green"/></svg>');return;}response.writeHead(200,{'content-type':'text/html'});response.end('<!doctype html><title>Controls fixture</title><body style="margin:30px;font:18px sans-serif"><span id="selection">needle fixture</span><p>needle needle</p><a id="link" href="/next">Example link</a><p><input id="edit" value="Editable text"></p><img id="picture" width="80" height="80" src="/pixel.svg"></body>');});await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const baseURL='http://127.0.0.1:'+server.address().port;
 const env={...process.env};delete env.ELECTRON_RUN_AS_NODE;
 const app=await require('./test-profile.cjs').launch(electron,{args:[path.resolve('.'),'--user-data-dir='+path.resolve('artifacts','controls-profile-'+Date.now())],env});
 try{
 const page=await app.firstWindow(),errors=[];page.on('pageerror',error=>errors.push(error.message));await page.waitForSelector('.tab');
 // Session.fetch has no owning tab: its request must still pass through security without throwing.
 assert.equal(await app.evaluate(async({session},url)=>{const response=await session.fromPartition('persist:nocturne').fetch(url);return response.ok&&(await response.text()).includes('Controls fixture');},baseURL+'/background'),true);
 await app.evaluate(({Menu,BrowserWindow})=>{global.__menus=[];
  const build=Menu.buildFromTemplate.bind(Menu);Menu.buildFromTemplate=template=>{global.__menus.push(template);const menu=build(template);menu.popup=()=>{};return menu;};
 });
 await page.evaluate(url=>window.browser.command('navigate',url),baseURL+'/start');await page.waitForFunction(()=>document.querySelector('.tab.active').textContent.includes('Controls fixture'));
 const getWC=()=>app.evaluate(({webContents},base)=>webContents.getAllWebContents().find(w=>w.getURL().startsWith(base)).id,baseURL);
 let wcId=await getWC();
 async function rootKey(keyCode,modifiers=[]){await app.evaluate(({BrowserWindow},{keyCode,modifiers})=>{const wc=BrowserWindow.getAllWindows()[0].webContents;wc.focus();wc.sendInputEvent({type:'keyDown',keyCode,modifiers});wc.sendInputEvent({type:'keyUp',keyCode,modifiers});},{keyCode,modifiers});}
 async function key(keyCode,modifiers=[]){await app.evaluate(({webContents},{wcId,keyCode,modifiers})=>{const wc=webContents.fromId(wcId);wc.focus();wc.sendInputEvent({type:'keyDown',keyCode,modifiers});wc.sendInputEvent({type:'keyUp',keyCode,modifiers});},{wcId,keyCode,modifiers});}
 await key('F12');for(let i=0;i<40;i++){if(await app.evaluate(({webContents},id)=>{const w=webContents.fromId(id);return w.isDevToolsOpened()&&!!w.devToolsWebContents&&w.devToolsWebContents.listenerCount('before-input-event')>0;},wcId))break;await page.waitForTimeout(200);}assert.equal(await app.evaluate(({webContents},id)=>webContents.fromId(id).isDevToolsOpened(),wcId),true);
 await app.evaluate(({webContents},id)=>{const tools=webContents.fromId(id).devToolsWebContents;tools.focus();tools.sendInputEvent({type:'keyDown',keyCode:'F12'});tools.sendInputEvent({type:'keyUp',keyCode:'F12'});},wcId);
 for(let i=0;i<25;i++){if(!await app.evaluate(({webContents},id)=>webContents.fromId(id).isDevToolsOpened(),wcId))break;await page.waitForTimeout(100);}assert.equal(await app.evaluate(({webContents},id)=>webContents.fromId(id).isDevToolsOpened(),wcId),false);
 await key('F',['control']);await page.waitForSelector('#page-find:not([hidden])');await page.locator('#page-find-query').fill('needle');await page.waitForFunction(()=>document.getElementById('page-find-count').textContent.endsWith('/ 3'));await page.locator('#page-find-next').click();await page.keyboard.press('Escape');await page.locator('#page-find').waitFor({state:'hidden'});
 await key('+',['control']);assert((await app.evaluate(({webContents},id)=>webContents.fromId(id).getZoomFactor(),wcId))>1);await key('0',['control']);assert.equal(await app.evaluate(({webContents},id)=>webContents.fromId(id).getZoomFactor(),wcId),1);
 const loads=reloads;await key('F5',['control']);await page.waitForTimeout(150);assert(reloads>loads);
 await key('T',['control']);await page.waitForFunction(()=>document.querySelectorAll('.tab').length===2);await rootKey('Tab',['control','shift']);await page.waitForFunction(()=>document.querySelector('.tab.active').textContent.includes('Controls fixture'));
 await page.evaluate(()=>window.browser.command('settings-update',{backgroundTabs:true}));
 await rootKey('W',['control']);await page.waitForFunction(()=>document.querySelectorAll('.tab').length===1);await rootKey('T',['control','shift']);await page.waitForFunction(()=>document.querySelectorAll('.tab').length===2&&document.querySelector('.tab.active').textContent.includes('Controls fixture'));wcId=await getWC();
 async function context(selector,select=false){await app.evaluate(({webContents},{wcId,selector,select})=>{const wc=webContents.fromId(wcId);wc.executeJavaScript('(()=>{const el=document.querySelector('+JSON.stringify(selector)+');'+(select?'const range=document.createRange();range.selectNodeContents(el);getSelection().removeAllRanges();getSelection().addRange(range);':'')+'const a=el.getBoundingClientRect();return {x:Math.round(a.x+a.width/2),y:Math.round(a.y+a.height/2)};})()').then(({x,y})=>{wc.sendInputEvent({type:'mouseDown',button:'right',x,y,clickCount:1});wc.sendInputEvent({type:'mouseUp',button:'right',x,y,clickCount:1});});},{wcId,selector,select});await page.waitForTimeout(120);return app.evaluate(()=>global.__menus.at(-1).map(({id,enabled,label})=>({id,enabled,label})));}
 let menu=await context('#selection',true);assert(menu.some(item=>item.id==='search-selection'));assert(menu.some(item=>item.id==='copy-text-link'));
 await app.evaluate(({webContents},id)=>{webContents.fromId(id).inspectElement=(x,y)=>{global.__inspected={x,y};};},wcId);await app.evaluate(()=>global.__menus.at(-1).find(item=>item.id==='inspect').click());await page.waitForTimeout(50);assert.equal(await app.evaluate(()=>Number.isFinite(global.__inspected?.x)),true);
 menu=await context('#link');assert(menu.some(item=>item.id==='open-link'));assert(menu.some(item=>item.id==='save-link'));
 menu=await context('#edit');assert(menu.some(item=>item.id==='paste'));assert(menu.some(item=>item.id==='undo'));
 menu=await context('#picture');assert(menu.some(item=>item.id==='save-image'));assert(menu.some(item=>item.id==='copy-image'));
 const screenshot=path.resolve('artifacts','controls-page.png');await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file});},screenshot);await page.evaluate(()=>window.browser.command('browser-action','screenshot'));assert((await fs.stat(screenshot)).size>100);
 const saved=path.resolve('artifacts','controls-page.html');await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:file});},saved);await page.evaluate(()=>window.browser.command('browser-action','save-page'));assert((await fs.readFile(saved,'utf8')).includes('needle fixture'));
 await key('U',['control']);await page.waitForTimeout(200);assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().filter(window=>window.getParentWindow()).every(window=>window.webContents.getLastWebPreferences().sandbox)),true);await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().filter(window=>window.getParentWindow()).forEach(window=>window.close()));
 await key('J',['control']);await page.waitForSelector('#downloads-panel:not([hidden])');await rootKey('Escape');await page.locator('#downloads-panel').waitFor({state:'hidden'});
 await key('H',['control']);await page.waitForSelector('#history-section:not([hidden])');
 await rootKey('Escape');
 await app.evaluate(async ({webContents},id)=>{
  global.__fullscreenCloseErrors=[];
  process.on('uncaughtException',error=>global.__fullscreenCloseErrors.push(error.message));
  await webContents.fromId(id).executeJavaScript('document.body.requestFullscreen()',true);
 },wcId);
 assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isFullScreen()),true);
 await key('Tab',['control']);
 await page.waitForFunction(()=>!document.querySelector('.tab.active').textContent.includes('Controls fixture'));
 assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isFullScreen()),false);
 await rootKey('Tab',['control','shift']);
 await page.waitForFunction(()=>document.querySelector('.tab.active').textContent.includes('Controls fixture'));
 await app.evaluate(({webContents},id)=>webContents.fromId(id).executeJavaScript('document.body.requestFullscreen()',true),wcId);
 await key('W',['control']);
 await page.waitForFunction(()=>document.querySelectorAll('.tab').length===1,null,{timeout:5000});
 assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isFullScreen()),false);
 assert.deepEqual(await app.evaluate(()=>global.__fullscreenCloseErrors),[]);
 assert.deepEqual(errors,[]);console.log('PASS: real F12 open/close, including DevTools focus; native page find; zoom; hard reload; new/switch/close/reopen tabs; real text/link/input/image context menus; inspect; PNG and HTML saving; inert sandboxed source viewer; downloads and history shortcuts');
 }catch(error){console.error('CHECK FAILED',error);throw error;}finally{await app.evaluate(({webContents})=>{for(const wc of webContents.getAllWebContents())if(wc.isDevToolsOpened())wc.closeDevTools();}).catch(()=>{});await app.close();await new Promise(resolve=>server.close(resolve));}
})().catch(error=>{console.error(error);process.exitCode=1;});
