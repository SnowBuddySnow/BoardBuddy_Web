import { chromium, webkit } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
import { installOnboardingBoundary } from './onboarding-browser-boundary.mjs';
const root = fileURLToPath(new URL('../../', import.meta.url));
const origin = 'http://127.0.0.1:5193';
const assert = (ok, message) => { if (!ok) throw Error(message); };
let server; const completed = [];
try {
  server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5193', '--strictPort'], { cwd: root, stdio: 'ignore', env: { ...process.env, BOARDBUDDY_VITE_CACHE_DIR: 'node_modules/.vite-captain-test', VITE_API_BASE_URL: `${origin}/__scenario_api`, VITE_EVENTS_ENABLED: 'true', VITE_KAKAO_JAVASCRIPT_KEY: '' } });
  let ready = false;
  for (let i=0;i<100;i++) { if (server.exitCode != null) throw Error('Fixture exited'); try { if ((await fetch(origin)).ok) { ready=true;break; } } catch {} await new Promise(resolve=>setTimeout(resolve,100)); }
  assert(ready,'Fixture not ready'); mkdirSync(`${root}/output/playwright`,{recursive:true});
  for (const [name, engine, widths] of [['chromium', chromium, [320,390,1440]], ['webkit', webkit, [390]]]) {
    const browser = await engine.launch({headless:true,...(!process.env.CI && name==='chromium'?{channel:'chrome'}:{})});
    try { for (const width of widths) {
      const context = await browser.newContext({viewport:{width,height:844},serviceWorkers:'block'});
      await context.addInitScript(()=>{localStorage.setItem('accountId','99101');localStorage.setItem('autoLogin', 'true'); localStorage.setItem('accessToken','synthetic-active');localStorage.setItem('boardbuddy_captain_onboarding_v1:99101','completed');});
      const page = await context.newPage(); page.setDefaultTimeout(15000);
      const state = await installOnboardingBoundary(page,{origin});state.approved=true;state.role='CREW_CAPTAIN';
      let attempts=0;
      await page.route('**/__scenario_api/crews/17/season-house/members/102/notes', route => route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({code:200,data:[]})}));
      await page.route('**/__scenario_api/crews/17/captain/transfer',async route=>{
        assert(route.request().method()==='POST','Transfer method');assert(route.request().postDataJSON().targetAccountId===99102,'Wrong target');
        attempts++;if(attempts===1)return route.fulfill({status:409,contentType:'application/json',body:JSON.stringify({code:409,message:'역할을 다시 확인해 주세요.',data:null})});
        state.role='CREW_MANAGER';return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({code:200,message:'Transferred',data:null})});
      });
      await page.route('**/__scenario_api/operations/crews/17/members',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify({code:200,data:[{membershipId:101,accountId:99101,displayName:'가상 회원',crewRole:state.role},{membershipId:102,accountId:99102,displayName:'가상 부원',crewRole:attempts>1?'CREW_CAPTAIN':'CREW_MEMBER'}]})}));
      const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth && [...document.querySelectorAll('dialog[open]')].every(el=>el.scrollWidth<=el.clientWidth)),`${name}/${width} overflow`);
      await page.goto(`${origin}/?view=crew_permissions`);
      await page.getByRole('button',{name:'가상 부원 상세 보기',exact:true}).click();
      const sheet=page.getByRole('dialog');await sheet.getByRole('button',{name:'크루장 넘기기',exact:true}).click();
      await sheet.getByText('가상 부원님에게 크루장을 넘길까요?',{exact:true}).waitFor(); await fits();assert(attempts===0,'Transferred before confirmation');
      await sheet.getByRole('button',{name:'취소',exact:true}).click();assert(attempts===0,'Cancel sent request');
      await sheet.getByRole('button',{name:'크루장 넘기기',exact:true}).click();
      await sheet.getByRole('button',{name:'확인하고 넘기기',exact:true}).click();
      await sheet.getByRole('alert').filter({hasText:'역할을 다시 확인해 주세요.'}).waitFor(); assert(state.role==='CREW_CAPTAIN','Failure changed role');
      await page.screenshot({path:`${root}/output/playwright/captain-transfer-${name}-${width}.png`});await fits();
      await sheet.getByRole('button',{name:'확인하고 넘기기',exact:true}).click();
      await page.getByRole('status').filter({hasText:'크루장을 넘겼어요.'}).waitFor();
      assert(await page.getByRole('button',{name:/매니저 지정|매니저 해제/}).count()===0,'Former captain can assign roles');
      await page.getByRole('button',{name:'가상 부원 상세 보기',exact:true}).click();
      assert(await page.getByRole('button',{name:'크루장 넘기기',exact:true}).count()===0,'Former captain can transfer');
      await page.reload();await page.getByRole('button',{name:'가상 부원 상세 보기',exact:true}).click();
      assert(await page.getByRole('button',{name:'크루장 넘기기',exact:true}).count()===0,'Reload revived old role');
      assert(state.errors.length===0,JSON.stringify(state.errors));assert(state.unknown.length===0,JSON.stringify(state.unknown));
      completed.push({browser:name,width,attempts,role:state.role});await context.close();
    }} finally {await browser.close();}
  }
  writeFileSync(`${root}/output/playwright/captain-transfer-results.json`,JSON.stringify(completed,null,2));console.log(JSON.stringify(completed));
} finally {if(server && server.exitCode==null) {server.kill('SIGTERM');await new Promise(resolve=>server.once('exit',resolve));}}
