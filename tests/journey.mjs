// Functional simulation checks bypass GPU draws; scene captures are verified separately.
import {chromium} from '@playwright/test';
import fs from 'node:fs/promises';
await fs.mkdir('artifacts',{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',headless:true,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:960,height:600},deviceScaleFactor:.6});
page.setDefaultTimeout(60000);
const results=[],errors=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
await page.addInitScript(()=>{for(const context of [WebGLRenderingContext,WebGL2RenderingContext])for(const name of ['drawElements','drawArrays','drawElementsInstanced','drawArraysInstanced'])if(context.prototype[name])context.prototype[name]=()=>{};});
const state=()=>page.evaluate(()=>window.__flight.getState());
function assert(value,message){if(!value)throw Error(message)}
async function check(name,run){try{const detail=await run();results.push({name,pass:true,detail});console.log('PASS '+name+' '+JSON.stringify(detail??{}));}catch(e){results.push({name,pass:false,error:e.message});console.log('FAIL '+name+' '+e.message)}}
await page.goto(process.env.TEST_BASE_URL || 'http://localhost:3000',{waitUntil:'networkidle'});
await page.waitForFunction(()=>document.documentElement.dataset.ready==='true');
await page.locator('#start').click();
await check('first wind charm pickup',async()=>{
 await page.waitForFunction(()=>window.__flight.getState().travel>=52,null,{timeout:60000});
 const s=await state();assert(s.chapter===0,'unexpected chapter');assert(s.collected===1,'default path did not collect first charm exactly once');assert(await page.locator('#collected').textContent()==='1','HUD score mismatch');return s;
});
await check('restarting preserves score without duplicate pickup',async()=>{
 await page.keyboard.press('r');const restart=await state();assert(restart.collected===1,'restart lost charm');assert(restart.travel<2,'restart failed');
 await page.keyboard.down('Shift');await page.waitForFunction(()=>window.__flight.getState().travel>=55,null,{timeout:60000});await page.keyboard.up('Shift');
 const s=await state();assert(s.collected===1,'first ring awarded twice after restart');return {restart,revisited:s};
});
await check('final chapter finishes',async()=>{
 await page.locator('#chapter-menu').click();await page.locator('.chapter-card').nth(5).click();await page.keyboard.down('Shift');
 await page.waitForFunction(()=>window.__flight.getState().mode==='complete',null,{timeout:90000});await page.keyboard.up('Shift');
 const s=await state();assert(s.chapter===5,'wrong completion chapter');assert(s.travel>=270,'completed too early');assert(s.paused,'finish dialog should pause');assert(await page.locator('#finish-dialog').isVisible(),'finish dialog hidden');assert(Number(await page.locator('#finish-score').textContent())===s.collected,'finish score mismatch');return s;
});
await check('Escape dismisses finish without restarting or reopening',async()=>{
 await page.keyboard.press('Escape');const a=await state();assert(a.mode==='complete','mode changed on dismiss');assert(!a.paused,'dismiss should unpause state');
 await page.waitForTimeout(2500);const b=await state();assert(b.mode==='complete','completion mode did not persist');assert(a.travel===b.travel,'flight advanced after completion');assert(!(await page.locator('#finish-dialog').isVisible()),'finish dialog reopened');return {dismissed:a,after:b};
});
await check('home starts a fresh adventure after completion',async()=>{
 await page.locator('#home').click();assert((await state()).mode==='welcome','home not reachable');await page.locator('#start').click();const s=await state();assert(s.mode==='play'&&s.chapter===0,'fresh start failed');assert(s.collected===0,'fresh adventure retained score');return s;
});
await fs.writeFile('artifacts/collection-finish-results.json',JSON.stringify({results,errors,rendering:'WebGL draw calls bypassed for simulation assertions; visual validation done separately.'},null,2));
console.log('RESULT '+JSON.stringify({passed:results.filter(r=>r.pass).length,failed:results.filter(r=>!r.pass),errors}));
await browser.close();

process.exitCode=results.some(r=>!r.pass)||errors.length?1:0;
