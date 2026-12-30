// Functional simulation checks bypass GPU draws; scene captures are verified separately.
import {chromium} from '@playwright/test';
import fs from 'node:fs/promises';
await fs.mkdir('artifacts',{recursive:true});
const results=[], errors=[];
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const ctx=await browser.newContext({viewport:{width:960,height:600},deviceScaleFactor:.6});
const page=await ctx.newPage();page.setDefaultTimeout(60000);
page.on('pageerror',e=>errors.push({surface:'desktop',message:e.message}));
page.on('console',m=>{if(m.type()==='error')errors.push({surface:'desktop',message:m.text()})});
const state=()=>page.evaluate(()=>window.__flight.getState());
async function check(name,fn){try{const detail=await fn();results.push({name,pass:true,detail});console.log('PASS '+name+' '+JSON.stringify(detail??{}));}catch(e){results.push({name,pass:false,error:e.message});console.log('FAIL '+name+' '+e.message)}}
function assert(b,message){if(!b)throw Error(message)}
await page.addInitScript(()=>{for(const context of [WebGLRenderingContext,WebGL2RenderingContext])for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'])if(context.prototype[name])context.prototype[name]=()=>{};});
await page.goto(process.env.TEST_BASE_URL || 'http://localhost:3000',{waitUntil:'networkidle',timeout:60000});
await page.waitForFunction(()=>document.documentElement.dataset.ready==='true',{timeout:60000});
await check('welcome loads',async()=>{assert((await state()).mode==='welcome','mode');assert(await page.locator('#start').isVisible(),'start button');return await state()});

await check('start flight',async()=>{await page.locator('#start').click();await page.waitForFunction(()=>window.__flight.getState().travel>.2);const s=await state();assert(s.mode==='play','play mode');assert(await page.locator('#chapter-name').isVisible(),'hud visible');return s});

await check('steer right and rise',async()=>{const a=await state();await page.keyboard.down('d');await page.keyboard.down('w');await page.waitForFunction(({x,y})=>{const s=window.__flight.getState();return s.x>x+.7&&s.y>y+.5},a,{timeout:20000});await page.keyboard.up('d');await page.keyboard.up('w');const b=await state();return {xBefore:a.x,xAfter:b.x,yBefore:a.y,yAfter:b.y}});
await check('steer left and dive',async()=>{const a=await state();await page.keyboard.down('a');await page.keyboard.down('s');await page.waitForFunction(({x,y})=>{const s=window.__flight.getState();return s.x<x-.5&&s.y<y-.4},a,{timeout:20000});await page.keyboard.up('a');await page.keyboard.up('s');return await state()});
await check('boost increases speed',async()=>{await page.keyboard.down('Shift');await page.waitForFunction(()=>window.__flight.getState().speed>16,{timeout:20000});const s=await state();await page.keyboard.up('Shift');return {speed:s.speed}});
await check('pause freezes travel',async()=>{await page.locator('#pause').click();const a=await state();await page.waitForTimeout(1600);const b=await state();assert(b.paused,'paused');assert(a.travel===b.travel,'travel advanced while paused');return {before:a.travel,after:b.travel}});
await check('resume flight',async()=>{const a=await state();await page.locator('#resume').click();await page.waitForFunction(t=>window.__flight.getState().travel>t+.3,a.travel);assert(!(await state()).paused,'still paused');return await state()});
await check('restart chapter',async()=>{await page.keyboard.press('r');await page.waitForTimeout(50);const s=await state();assert(s.travel<2,'restart did not reset travel');assert(s.collected===0,'unexpected charms');return s});
await check('cinematic toggles',async()=>{await page.keyboard.press('c');assert((await state()).mode==='cinematic','cinematic mode');assert(await page.locator('#cinema-caption').isVisible(),'cinema caption');assert(!(await page.locator('#chapter-name').isVisible()),'hud still visible');await page.locator('#take-controls').click();assert((await state()).mode==='play','returned to play');return await state()});
await check('help pauses and dismisses',async()=>{await page.locator('#help').click();assert(await page.locator('#help-dialog').isVisible(),'help visible');assert((await state()).paused,'help should pause');await page.locator('.close-help').click();assert(!(await state()).paused,'help resume');return {dismissed:true}});
for(let i=0;i<6;i++)await check('select chapter '+(i+1),async()=>{await page.locator('#chapter-menu').click();await page.locator('.chapter-card').nth(i).click();await page.waitForFunction(c=>window.__flight.getState().chapter===c,i,{timeout:60000});await page.waitForTimeout(200);const s=await state();assert(!s.paused,'chapter paused');assert(s.mode==='play','chapter mode');return s});
await check('pause keyboard and escape',async()=>{await page.keyboard.press('p');assert((await state()).paused,'P pause');await page.keyboard.press('Escape');assert(!(await state()).paused,'Escape resumes');return {ok:true}});
await page.locator('#pause').click();

const mobile=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:.6,isMobile:true,hasTouch:true});
const mp=await mobile.newPage();mp.setDefaultTimeout(60000);
mp.on('pageerror',e=>errors.push({surface:'mobile',message:e.message}));
mp.on('console',m=>{if(m.type()==='error')errors.push({surface:'mobile',message:m.text()})});
await mp.addInitScript(()=>{for(const context of [WebGLRenderingContext,WebGL2RenderingContext])for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'])if(context.prototype[name])context.prototype[name]=()=>{};});
await mp.goto(process.env.TEST_BASE_URL || 'http://localhost:3000',{waitUntil:'networkidle',timeout:60000});
await mp.waitForFunction(()=>document.documentElement.dataset.ready==='true',{timeout:60000});
await check('mobile welcome layout',async()=>{const measures=await mp.evaluate(()=>({scroll:document.documentElement.scrollWidth,inner:innerWidth,start:document.querySelector('#start').getBoundingClientRect().toJSON(),watch:document.querySelector('#watch').getBoundingClientRect().toJSON()}));assert(measures.scroll<=measures.inner,'horizontal overflow');assert(measures.watch.right<=measures.inner,'watch out of viewport');return measures});
await mp.locator('#start').tap();
const ms=()=>mp.evaluate(()=>window.__flight.getState());
await check('mobile controls displayed',async()=>{assert(await mp.locator('#joystick').isVisible(),'joystick');assert(await mp.locator('#touch-boost').isVisible(),'boost');assert(!(await mp.locator('.control-strip').isVisible()),'keyboard strip visible');return await ms()});
const cdp=await mobile.newCDPSession(mp);
await check('mobile touch joystick steers and rises',async()=>{const r=await mp.locator('#joystick').boundingBox();const a=await ms();await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2+25,y:r.y+r.height/2-25,id:1}]});await mp.waitForFunction(({x,y})=>{const s=window.__flight.getState();return s.x>x+.4&&s.y>y+.3},a,{timeout:20000});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});return {before:a,after:await ms()}});
await check('mobile boost',async()=>{const r=await mp.locator('#touch-boost').boundingBox();await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:r.x+r.width/2,y:r.y+r.height/2,id:2}]});await mp.waitForFunction(()=>window.__flight.getState().speed>16,{timeout:20000});await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});return await ms()});
await check('mobile map fits viewport and closes',async()=>{await mp.locator('#chapter-menu').tap();const sizes=await mp.evaluate(()=>{const d=document.querySelector('#map-dialog');return {rect:d.getBoundingClientRect().toJSON(),columns:getComputedStyle(document.querySelector('.chapter-grid')).gridTemplateColumns}});assert(sizes.rect.width<=390,'map width');assert(sizes.rect.top>=0,'map top clipped');await mp.locator('#map-dialog .close-dialog').tap();assert(!(await ms()).paused,'map stayed paused');return sizes});
await fs.writeFile('artifacts/flight-test-results.json',JSON.stringify({results,errors},null,2));
console.log('RESULT '+JSON.stringify({passed:results.filter(x=>x.pass).length,failed:results.filter(x=>!x.pass),errors}));
await browser.close();

process.exitCode=results.some(r=>!r.pass)||errors.length?1:0;
