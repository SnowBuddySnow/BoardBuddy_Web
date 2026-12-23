// Local synthetic browser boundary only. No staging/production credentials or writes.
import { chromium, webkit } from 'playwright';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdirSync, writeFileSync } from 'node:fs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const origin='http://127.0.0.1:5175';
const assert=(ok,message)=>{if(!ok)throw Error(message);};
let server;const completed=[];
try {
  let ready=false;try{ready=(await fetch(origin)).ok;}catch{}
  if(!ready){server=spawn(process.execPath,['scripts/dev/onboarding-preview.mjs'],{cwd:root,stdio:'ignore'});for(let i=0;i<100;i++){try{if((await fetch(origin)).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}}
  assert(ready,'Local fixture not ready');mkdirSync(`${root}/output/playwright`,{recursive:true});
  for(const [name,engine,widths] of [['chromium',chromium,[320,390,768,1440]],['webkit',webkit,[390]]]){
    const browser=await engine.launch({headless:true,...(name==='chromium'&&!process.env.CI?{channel:'chrome'}:{})});
    try{for(const width of widths){
      await fetch(`${origin}/__preview/season-manager`,{method:'POST'});
      const context=await browser.newContext({viewport:{width,height:1000},serviceWorkers:'block'});
      await context.addInitScript(()=>{localStorage.setItem('autoLogin', 'true'); localStorage.setItem('accessToken','synthetic-active');localStorage.setItem('accountId','99101');localStorage.setItem('boardbuddy_captain_onboarding_v1:99101','completed');});
      const page=await context.newPage();page.setDefaultTimeout(15000);const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
      await page.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
      const fits=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name}/${width} page overflow`);
      await page.goto(`${origin}/?view=operations_center`);
      // Desktop widths also list these destinations in the sidebar nav once ops data loads; always click the page card.
      const opsCard=name=>page.locator('#main-content').getByRole('button',{name,exact:typeof name==='string'});
      await opsCard('시즌방 설정').click();
      const field=page.getByRole('spinbutton',{name:'첫 숙박일까지의 일수',exact:true});
      const savedLead=(await field.inputValue())==='7'?'1':'7';await field.fill(savedLead);
      await page.getByRole('img',{name:/^예약 일정 달력\. .*예약 가능 일자/}).waitFor();
      await page.getByRole('button',{name:'이미지로 저장',exact:true}).waitFor();
      assert(await page.getByRole('combobox',{name:'취소 마감 기준일'}).locator('option').count()===9,'All supported cutoff values remain editable');
      await fits();await page.screenshot({path:`${root}/output/playwright/approved-policy-${name}-${width}.png`});
      await page.getByRole('button',{name:'설정 저장',exact:true}).click();await page.getByText('시즌방 설정을 저장했습니다.',{exact:true}).waitFor();
      console.log(`${name}/${width}: policy saved`);
      await page.reload();await page.getByRole('spinbutton',{name:'첫 숙박일까지의 일수',exact:true}).waitFor();
      assert(await page.getByRole('spinbutton',{name:'첫 숙박일까지의 일수',exact:true}).inputValue()===savedLead,'Saved policy survives revisit');
      await page.getByRole('button',{name:'뒤로 가기',exact:true}).click();
      await opsCard(/^이용 현황(, |$)/).click(); // the card name gains a badge suffix when work is pending
      const heads=page.locator('th[data-day-col]');await heads.first().waitFor();assert(await heads.count()===42,'Initial full six weeks');
      const first=await heads.first().getAttribute('data-day-col');
      await page.getByRole('button',{name:'다음 6주 불러오기',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('th[data-day-col]').length===84);
      assert(await heads.first().getAttribute('data-day-col')===first,'Appending preserves earlier dates');
      assert(await page.locator('input[type="month"]').count()===0,'No separate month jump input');
      const monthLabels=page.getByRole('group',{name:'월',exact:true}).getByRole('button');
      const monthTarget=await monthLabels.nth(1).textContent();
      await monthLabels.nth(1).click();
      assert(await heads.count()===84,'Month label jump preserves the loaded date range');
      assert(await page.locator('.sh-matrix-scroller').evaluate(node=>node.scrollLeft>0),`Month label ${monthTarget} moves the table`);
      assert(await heads.evaluateAll(nodes=>nodes.every((n,i)=>!i||(new Date(`${n.dataset.dayCol}T12:00:00Z`)-new Date(`${nodes[i-1].dataset.dayCol}T12:00:00Z`))===86400000)),'Continuous days across month/year boundary');
      await page.getByRole('button',{name:'이전 6주 불러오기',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('th[data-day-col]').length===126);
      const dates=await heads.evaluateAll(nodes=>nodes.map(n=>n.dataset.dayCol));assert(new Set(dates).size===126,'Prepend deduplicates dates');
      console.log(`${name}/${width}: 126 days`);
      let failNext=true;
      await page.route('**/__scenario_api/crews/17/season-house/matrix?*',async route=>{if(failNext){failNext=false;return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({code:503,message:'가상 구간 조회 실패',data:null})});}return route.continue();});
      await page.getByRole('searchbox',{name:'크루원 또는 게스트 검색'}).fill('김민수');
      await page.getByRole('button',{name:'다음 6주 불러오기',exact:true}).click();
      await page.getByRole('button',{name:'실패 구간 재시도',exact:true}).waitFor();
      assert(await heads.count()===126,'Failure retains last valid table');
      await page.getByRole('button',{name:'실패 구간 재시도',exact:true}).click();
      await page.waitForFunction(()=>document.querySelectorAll('th[data-day-col]').length===168,null,{timeout:15000});
      assert(await page.getByRole('searchbox',{name:'크루원 또는 게스트 검색'}).inputValue()==='김민수','Range retry keeps filter');
      await page.getByRole('searchbox',{name:'크루원 또는 게스트 검색'}).fill('');
      await fits();await page.screenshot({path:`${root}/output/playwright/approved-matrix-${name}-${width}.png`});
      await page.getByRole('button',{name:'기간별 이용 요약',exact:true}).click();await page.getByRole('region',{name:'기간별 이용 요약',exact:true}).waitFor();
      await page.getByText(/집계 기간:/).waitFor();await fits();
      await page.goto(`${origin}/?view=crew_permissions`);await page.getByRole('heading',{name:'멤버·권한 관리',exact:true}).waitFor();
      await page.getByRole('button',{name:/ 크루에서 내보내기$/}).first().click();
      await page.getByRole('dialog').getByText(/미래 숙박 예약·대기가 없어/).waitFor();
      await page.getByRole('textbox',{name:'내보내기 사유'}).fill('가상 테스트 소속 종료');
      await page.getByRole('button',{name:'내보내기',exact:true}).click();await page.getByRole('dialog').waitFor({state:'detached'});
      await page.goto(`${origin}/?view=my_reservations&date=2027-01-12`);
      await page.getByRole('heading',{name:'나의 달력',exact:true}).waitFor();await page.getByText('2027.01.12',{exact:true}).waitFor();
      assert(await page.locator('input[type="month"]').count()===0,'No separate personal month input');
      await page.getByRole('button',{name:'이전 달',exact:true}).click();await page.getByText('2026.12.01',{exact:true}).waitFor();
      await page.getByRole('button',{name:'다음 달',exact:true}).click();await page.getByText('2027.01.01',{exact:true}).waitFor();
      await page.getByRole('button',{name:'2027년 1월 12일',exact:true}).click();
      await page.getByText('2027.01.12',{exact:true}).waitFor();
      await page.screenshot({path:`${root}/output/playwright/approved-personal-calendar-${name}-${width}.png`});
      await page.getByRole('button',{name:'크루 달력 →',exact:true}).click();await page.getByRole('button',{name:'2027년 1월 12일',exact:true}).waitFor();
      assert(new URL(page.url()).searchParams.get('date')==='2027-01-12','Personal to crew calendar keeps selected date');
      await page.reload();await page.getByRole('button',{name:'2027년 1월 12일',exact:true}).waitFor();
      assert(errors.length===0,`${name}/${width} runtime errors: ${errors.join('; ')}`);
      console.log(`${name}/${width}: completed`);
      completed.push(`${name}/${width}: policy save/reload, continuous 168-day matrix and failed-chunk retry, period summary, removal, date handoff/reload`);
      await context.close();
    }}finally{await browser.close();}
  }
  writeFileSync(`${root}/output/playwright/approved-operations.json`,JSON.stringify({completed},null,2));console.log(completed.join('\n'));
}finally{server?.kill();}
