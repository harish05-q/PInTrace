import assert from 'node:assert/strict';
import {relay} from './relay.mjs';
import {spawn} from 'node:child_process';
import {existsSync} from 'node:fs';
import {mkdir,mkdtemp,rm,writeFile} from 'node:fs/promises';

import {join,resolve} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';

const base=process.env.PINTRACE_WEB_URL || 'http://127.0.0.1:3000';
const chrome=process.env.CHROME_PATH || [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/chromium','/usr/bin/google-chrome',
].find(existsSync);
assert(chrome,'Set CHROME_PATH to a Chromium browser executable');

const output=process.env.PINTRACE_SCREENSHOTS || 'docs/screenshots';
await mkdir(output,{recursive:true});
await mkdir('data',{recursive:true});
const profile=await mkdtemp(join(output,'pintrace-browser-'));
const useRelay=process.env.PINTRACE_BROWSER_RELAY === '1';
const child=spawn(chrome,[...(process.env.PINTRACE_CHROMIUM_NO_SANDBOX === '1' ? ['--no-sandbox'] : []),'--headless=new','--disable-gpu','--no-first-run','--disable-background-networking',
  '--disable-default-apps','--remote-debugging-port=0','--user-data-dir='+resolve(profile),'about:blank'],
  {stdio:['ignore','ignore','pipe'],windowsHide:true});
if(process.env.PINTRACE_BROWSER_LOGS)child.stderr.pipe(process.stderr);else child.stderr.resume();
const commands=new Map(), errors=[];
let sequence=0, ws, currentPath;
async function retry(fn, description, timeout=25000){
  const deadline=Date.now()+timeout;
  let last;
  while(Date.now()<deadline){
    try{if(await fn())return;}catch(e){last=e;}
    await delay(130);
  }
  throw new Error('Timed out: '+description+(last?' ('+last.message+')':''));
}
function call(method,params={}){
  const id=++sequence;
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>{commands.delete(id);reject(new Error('CDP timeout: '+method));},20000);
    commands.set(id,{resolve,reject,timer});
    ws.send(JSON.stringify({id,method,params}));
  });
}
async function js(expression){
  const r=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
  return r.result.value;
}
const ready=expression=>retry(()=>js('Boolean('+expression+')'),expression);
const getText=(selector,text)=>'Array.from(document.querySelectorAll('+JSON.stringify(selector)+')).find(e=>e.textContent.trim().includes('+JSON.stringify(text)+'))';
async function click(selector,text){
  const target=text?getText(selector,text):'document.querySelector('+JSON.stringify(selector)+')';
  await ready('Boolean(('+target+') && !('+target+').disabled)');
  await js('('+target+').click()');
}
async function navigate(path){
  currentPath=path;
  await call('Page.navigate',{url:base+path});
  await ready('location.pathname === '+JSON.stringify(path)+' && document.readyState==="complete" && !!document.querySelector("h1")');
}
async function size(width,height,mobile=false){
  await call('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
  await delay(220);
}
async function screenshot(name,full=false){
  await delay(220);
  const viewport=(await call('Page.getLayoutMetrics')).cssContentSize;
  const settings=full?{captureBeyondViewport:true,clip:{x:0,y:0,width:viewport.width,height:viewport.height,scale:1}}:{};
  const shot=await call('Page.captureScreenshot',{format:'png',...settings});
  await writeFile(join(output,name+'.png'),Buffer.from(shot.data,'base64'));
}
const assertLayout=async()=>assert(await js('document.documentElement.scrollWidth <= innerWidth+1'),'Page has horizontal overflow');

try{
  const {readFile}=await import('node:fs/promises');
  let pages;
  await retry(async()=>{
    const port=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0];
    pages=await fetch('http://127.0.0.1:'+port+'/json/list').then(r=>r.json());
    return pages.some(p=>p.type==='page');
  },'Chromium remote debugging');
  ws=new WebSocket(pages.find(p=>p.type==='page').webSocketDebuggerUrl);
  await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
  ws.onmessage=event=>{
    const msg=JSON.parse(event.data);
    if(msg.method==='Runtime.exceptionThrown')errors.push(currentPath+': '+(msg.params.exceptionDetails.exception?.description||msg.params.exceptionDetails.text));
    if(msg.method==="Fetch.requestPaused")void relay(call,base,msg.params);
    if(!msg.id)return;
    const command=commands.get(msg.id);
    if(!command)return;
    commands.delete(msg.id);clearTimeout(command.timer);
    if(msg.error)command.reject(new Error(msg.error.message));else command.resolve(msg.result);
  };
  await call('Page.enable');await call('Runtime.enable');
  if(useRelay)await call('Fetch.enable',{patterns:[{urlPattern:base+'/*'}]});
  await size(1440,1000);
  await navigate('/');
  await ready('document.querySelector("canvas").width > 200');
  await click('.scene-controls button','Failure injection');
  await ready('document.querySelector(".scene-controls button:nth-child(2)").getAttribute("aria-pressed")==="true"');
  await click('.scene-controls button','Evidence review');
  await ready('document.querySelector(".scene-controls button:last-child").getAttribute("aria-pressed")==="true"');
  await assertLayout();await screenshot('landing-desktop');
  await click('.hero-actions a','Open workspace');
  await ready('location.pathname==="/workspace" && document.querySelector(".incident-link")');
  await assertLayout();await screenshot('overview-desktop');
  await click('a','New simulation');
  await ready('location.pathname.endsWith("/simulate") && document.querySelector("select:not([disabled])")');
  await click('button','Run simulation');
  await ready('document.querySelector(".result-row a")?.textContent.includes("Investigate")');
  await screenshot('simulation-desktop');
  await click('.result-row a','Investigate');
  await click('button','Run investigation');
  await ready('document.querySelector(".rca h2")?.textContent.includes("Order database write failed")');
  await ready('document.querySelectorAll(".stages .green").length===4');
  assert(await js('document.querySelectorAll(".hypotheses details").length')>=3);
  await assertLayout();await screenshot('investigation-desktop');
  await click('.rca .ref');
  await ready('document.querySelector("dialog").open && document.querySelector("dialog pre")');
  await screenshot('evidence-desktop');
  await call('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await call('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
  await ready('!document.querySelector("dialog").open');
  const investigation=await js('location.pathname');
  await navigate('/workspace/simulate');
  await ready('!!document.querySelector("input[value=incomplete]")');
  await click('input[value=incomplete]');
  await click('button','Run simulation');
  await ready('!!document.querySelector(".result-row a")');
  await click('.result-row a');
  await click('button','Run investigation');
  await ready('document.querySelector(".rca h2")?.textContent==="Insufficient evidence"');
  await navigate('/workspace/research');
  await ready('document.querySelector(".dataset")?.textContent.includes("240 synthetic incidents")');
  await screenshot('research-desktop');
  await click('#prediction-inspector tbody button');
  await ready('!!document.querySelector(".prediction-detail")');
  assert.equal(await js('fetch("/api/research/export/csv").then(r=>r.status)'),200);
  await size(390,844,true);
  await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await navigate('/');
  await assertLayout();await screenshot('landing-mobile');
  await navigate(investigation);
  await ready('!!document.querySelector(".rca.verified")');
  await assertLayout();await screenshot('investigation-mobile');
  await navigate('/workspace');
  await ready('!!document.querySelector(".incident-link")');
  await assertLayout();await screenshot('overview-mobile');
  await navigate('/workspace/simulate');
  await ready('!!document.querySelector("select:not([disabled])")');
  await assertLayout();await screenshot('simulation-mobile');
  await navigate('/workspace/research');
  await ready('!!document.querySelector(".dataset")');
  await assertLayout();await screenshot('research-mobile');
  await size(820,1024,true);
  await navigate(investigation);
  await ready('!!document.querySelector(".rca.verified")');
  await assertLayout();await screenshot('investigation-tablet');
  assert.deepEqual(errors,[],'Unexpected browser runtime errors');
  console.log('Passed Chromium E2E: landing interaction, overview, simulation, verified and abstained RCA, evidence inspection, persisted report, benchmark, CSV export, desktop and mobile layouts.');
}finally{
  ws?.close();child.kill();
  await delay(300);
  await rm(profile,{recursive:true,force:true,maxRetries:4,retryDelay:150}).catch(()=>{});
}
