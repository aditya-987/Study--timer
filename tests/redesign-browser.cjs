/* Exercises real file:// UI with synthetic data in the existing isolated test context. */
module.exports=async function({evaluate,check,click,cdp,id,delay,artifacts}) {
  const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
  await evaluate(`ST.UI.close();window.redesignSnapshot=ST.U.clone(ST.state.data);window.redesignSettings=ST.U.clone(ST.state.settings);ST.state.active=null;ST.state.data={...ST.emptyData(),subjects:[{id:'math',name:'Mathematics',color:'#315d49',icon:'M',group:'Core',order:0},{id:'physics',name:'Physics',color:'#977541',icon:'P',group:'Science',order:1,archived:true}],groups:['Core','Science'],targets:[{subject:'',effective:'2026-11-01',daily:14400,weekly:100800},{subject:'math',effective:'2026-11-01',daily:7200,weekly:36000}],sessions:[]};for(let i=0;i<45;i++){let day=ST.U.addDays('2026-10-27',i);if(i%6===0)continue;for(let j=0;j<4;j++){const start=ST.U.dayStart(day)+(3+j*2)*3600000;ST.state.data.sessions.push({id:'fixture-'+i+'-'+j,type:j===1?'break':'study',subject:j<2?'math':'physics',start,end:start+(j===1?1800:5400)*1000,duration:j===1?1800:5400,topic:j===1?'':'Topic '+i,note:'A saved note',reason:j===1?'Meals':''});}}ST.invalidate();ST.state.settings.pageContexts=ST.Filters.normalize();ST.Filters.set('activity',{day:'2026-11-12',month:'2026-11-01'},false);ST.App.navigate('activity');`);
  await check('Four-page navigation and calendar preserve selection while browsing months',async()=>{
    assert.deepEqual(await evaluate('[...document.querySelectorAll(".nav button")].map(b=>b.textContent)'),['Overview','Activity','Patterns','Progress']);
    await click('[data-action="calendar-month"][data-delta="-1"]');
    assert.equal(await evaluate('ST.Filters.get("activity").day'),'2026-11-12');
    assert.match(await evaluate('document.querySelector(".selected-range").textContent'),/2026-11-12/);
    await click('.calendar [data-day="2026-10-27"]');
    assert.equal(await evaluate('ST.state.page'),'activity');
    assert.equal(await evaluate('document.querySelectorAll("[data-record]").length'),0);
    assert.match(await evaluate('document.querySelector(".timeline-ledger").textContent'),/No recorded sessions/);
  });
  await check('Period drill-down restores range, filters and visualization; page filters are independent',async()=>{
    await evaluate(`ST.Filters.set('activity',{mode:'period',range:'custom',from:'2026-11-01',to:'2026-11-30',subjects:['math'],view:'strips'});`);
    await click('.calendar [data-day="2026-10-28"]');
    await evaluate(`ST.Filters.set('activity',{subjects:['physics']});`);
    await click('[data-action="activity-back"]');
    assert.deepEqual(await evaluate('ST.Filters.get("activity").subjects'),['math']);
    assert.equal(await evaluate('ST.Filters.get("activity").to'),'2026-11-30');
    await evaluate(`ST.Filters.set('patterns',{range:'90d',subjects:['physics']},false);ST.App.navigate('patterns');ST.Filters.set('progress',{comparison:'monthly',anchor:'2026-11-15'},false);ST.App.navigate('progress');ST.App.navigate('activity');`);
    assert.equal(await evaluate('ST.Filters.get("activity").view'),'strips');
    assert.equal(await evaluate('ST.Filters.get("patterns").range'),'90d');
  });
  await check('Searchable subject picker, clear/all, archived subjects and group intersection',async()=>{
    await click('.subject-picker > summary');
    await evaluate(`const q=document.querySelector('[data-subject-search]');q.value='Physics';q.dispatchEvent(new Event('input',{bubbles:true}));`);
    assert.equal(await evaluate('document.querySelectorAll("[data-subject-option]:not([hidden])").length'),1);
    assert.match(await evaluate('document.querySelector(".subject-options").textContent'),/archived/);
    await click('[data-action="filter-none"]');
    assert.equal(await evaluate('ST.Analytics.summarize("2026-11-01","2026-11-30",ST.Filters.filter("activity")).study'),0);
    await evaluate(`ST.Filters.set('activity',{subjects:['math'],none:false,group:'Science'});`);
    assert.equal(await evaluate('ST.Analytics.summarize("2026-11-01","2026-11-30",ST.Filters.filter("activity")).study'),0);
    await evaluate(`ST.Filters.set('activity',{subjects:[],none:false,group:''});`);
  });
  await check('Weekly grid, daily strips, session drill-down and large-range pagination',async()=>{
    await evaluate(`ST.Activity.openPeriod('2026-11-02','2026-11-08');ST.Filters.set('activity',{view:'auto'});`);
    assert.equal(await evaluate('document.querySelectorAll(".week-column").length'),7);
    await evaluate(`ST.Storage.prefs({theme:'light'});ST.App.render();document.getElementById('toast').classList.remove('show');document.querySelector('.week-schedule').scrollIntoView({block:'center'});`);
    let shot=await cdp.call('Page.captureScreenshot',{format:'png'},id);await fs.writeFile(path.join(artifacts,'activity-week-grid.png'),Buffer.from(shot.data,'base64'));
    await click('.schedule-block');
    assert.equal(await evaluate('ST.Filters.get("activity").mode'),'day');
    assert.equal(await evaluate('document.getElementById("dialog").open'),true);
    await evaluate(`ST.UI.close();ST.Activity.openPeriod('2026-11-01','2026-11-30');ST.Filters.set('activity',{view:'auto'});`);
    assert.equal(await evaluate('document.querySelectorAll(".strip-track").length'),30);
    assert.equal(await evaluate(`(()=>{const panel=document.querySelector('.period-timeline');const scroll=panel.querySelector('.schedule-scroll');return Math.abs(panel.offsetHeight-830)<=1&&scroll.scrollHeight>scroll.clientHeight;})()`),true);
    const panelTop = await evaluate(`(()=>{const main=document.getElementById('main');main.focus({preventScroll:true});window.scrollTo(0,0);main.dispatchEvent(new KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}));return document.querySelector('.period-timeline').getBoundingClientRect().top-document.getElementById('header').getBoundingClientRect().bottom;})()`);
    assert(Math.abs(panelTop-10)<=1);
    assert.equal(await evaluate('document.activeElement.getAttribute("aria-label")'),'Timeline view');
    assert.equal(await evaluate(`document.querySelector('.period-timeline [data-field="type"]').getAttribute('aria-label')`),'Session type');
    await evaluate(`document.querySelector('.strips').closest('.schedule-scroll').scrollIntoView({block:'center'});`);
    shot=await cdp.call('Page.captureScreenshot',{format:'png'},id);await fs.writeFile(path.join(artifacts,'activity-strips.png'),Buffer.from(shot.data,'base64'));
    await evaluate(`ST.Activity.openPeriod('2020-01-01','2026-11-30');ST.Filters.set('activity',{view:'strips'});`);
    assert.equal(await evaluate('document.querySelectorAll(".strip-track").length'),31);
    await click('[data-action="activity-timeline-page"][data-delta="31"]');
    assert.equal(await evaluate('ST.Filters.get("activity").offset'),31);
    await evaluate(`ST.Filters.set('activity',{view:'charts'});`);
    assert.equal(await evaluate('document.querySelectorAll(".strip-track").length'),0);
    await click('.bar-column [data-action="period"]');
    assert.equal(await evaluate('ST.Filters.get("activity").mode'),'period');
  });
  await check('Changing dates within Activity Day preserves window scroll',async()=>{
    await evaluate(`ST.Activity.openDay('2026-11-12');window.scrollTo(0,450);`);
    const scroll = await evaluate('window.scrollY');
    assert(scroll>0);
    await click('[data-action="activity-step"][data-delta="1"]');
    assert.equal(await evaluate('ST.Filters.get("activity").day'),'2026-11-13');
    assert.equal(await evaluate('window.scrollY'),scroll);
    await click('.calendar [data-day="2026-11-12"]');
    assert.equal(await evaluate('window.scrollY'),scroll);
  });
  await check('Full day fits at 0.5× and timeline arrows share the selected day',async()=>{
    await evaluate(`ST.Activity.openDay('2026-11-12');ST.Storage.prefs({zoom:0.5});ST.Filters.set('activity',{dayFit:true,detail:'editor'});`);
    await click('.day-detail [data-action="fit"]');
    const fullDayFits = await evaluate(`(()=>{
      const scroll=document.getElementById('timeline-scroll'), track=document.getElementById('time-track');
      return scroll.scrollHeight===scroll.clientHeight && +track.dataset.start===ST.U.dayStart('2026-11-12') && +track.dataset.end===ST.U.dayStart('2026-11-13');
    })()`);
    assert.equal(fullDayFits,true);
    await click('.timeline-date-arrows [aria-label="Next day"]');
    assert.equal(await evaluate(`document.querySelector('.date-navigation [data-field="day"]').value`),'2026-11-13');
    await click('.timeline-date-arrows [aria-label="Previous day"]');
    assert.equal(await evaluate(`document.querySelector('.date-navigation [data-field="day"]').value`),'2026-11-12');
    await evaluate(`ST.Storage.prefs({zoom:1});`);
  });
  await check('Session history search and topics scope the grouped history; export inherits page context',async()=>{
    await evaluate(`ST.Activity.openPeriod('2026-11-01','2026-11-30');ST.Filters.set('activity',{query:'saved note',topic:'Topic 10',type:'study',subjects:['math'],group:'Core'});`);
    assert.equal(await evaluate('document.querySelectorAll(".history-day").length'),1);
    await evaluate(`document.querySelector('.session-history').open=true;const input=document.querySelector('[data-field="query"]');input.focus();input.value='no matching note';input.dispatchEvent(new Event('input',{bubbles:true}));`);
    await delay(300);
    assert.equal(await evaluate('document.querySelector(".session-history").open'),true);
    assert.equal(await evaluate('document.activeElement.dataset.field'),'query');
    assert.equal(await evaluate('document.querySelectorAll(".history-day").length'),0);
    await click('[data-action="csv"]');
    assert.equal(await evaluate('document.querySelector("[name=from]").value'),'2026-11-01');
    assert.equal(await evaluate('document.querySelector("[name=scope]").value'),'range');
    assert.equal(await evaluate('document.querySelector("[name=type]").value'),'study');
    await evaluate('ST.UI.close()');
  });
  await check('Single-day period uses its selected date; midnight/5 AM sessions are clipped in grid and strips',async()=>{
    await evaluate(`ST.Filters.set('activity',{mode:'period',range:'custom',from:'2026-11-12',to:'2026-11-12',day:'2026-10-01',view:'auto',type:'',subjects:[],group:'',query:'',topic:''});`);
    assert.equal(await evaluate('Number(document.getElementById("time-track").dataset.start)'),await evaluate('ST.U.dayStart("2026-11-12")'));
    await evaluate(`ST.state.data.sessions.push({id:'overnight-short-test',subject:'math',type:'study',start:new Date('2026-11-12T23:30:00').getTime(),end:new Date('2026-11-13T05:00:30').getTime(),duration:19830,topic:'Overnight',note:''});ST.invalidate();ST.Activity.openPeriod('2026-11-12','2026-11-13');ST.Filters.set('activity',{view:'week',fit:false});`);
    assert.equal(await evaluate('document.querySelectorAll(".schedule-block[data-id=overnight-short-test]").length'),2);
    assert.equal(await evaluate('[...document.querySelectorAll(".schedule-block[data-id=overnight-short-test]")].at(-1).style.top'),'0%');
    await evaluate(`ST.Filters.set('activity',{view:'strips'});`);
    assert.equal(await evaluate('[...document.querySelectorAll(".schedule-block[data-id=overnight-short-test]")].at(-1).style.left'),'0%');
    await evaluate(`ST.state.data.sessions=ST.state.data.sessions.filter(r=>r.id!=='overnight-short-test');ST.invalidate();`);
  });
  await check('Active study and break timers survive all page navigation; summary ticks do not rebuild charts',async()=>{
    await evaluate(`window.timerTestSnapshot=ST.state.active;ST.state.active={id:'live-view-test',subject:'math',type:'study',start:Date.now()-60000,owner:ST.Storage.instance,topic:'Live test',note:'',target:0};ST.Activity.openDay(ST.U.dayKey(Date.now()));window.calendarNode=document.querySelector('.calendar');window.chartTime=ST.state.active.start;ST.Timer.tick();`);
    assert.equal(await evaluate('document.querySelector(".calendar")===calendarNode'),true);
    for(const page of ['overview','activity','patterns','progress']){
      await evaluate(`ST.App.navigate('${page}');`);
      assert.equal(await evaluate('ST.state.active.start===chartTime'),true);
    }
    await evaluate(`ST.state.active.type='break';ST.App.navigate('activity');ST.Timer.tick();`);
    assert.equal(await evaluate('ST.state.active.type'),'break');
    assert.equal(await evaluate('ST.state.active.start===chartTime'),true);
    await evaluate(`ST.state.active=timerTestSnapshot;ST.App.render();`);
  });
  await check('Patterns display modes and Progress comparisons, goals and trend drill-down render',async()=>{
    await evaluate(`ST.Filters.set('patterns',{range:'custom',from:'2026-11-01',to:'2026-11-30',subjects:[],hourly:'total',distribution:'percent',allocation:'count',breakSort:'average'},false);ST.App.navigate('patterns');`);
    assert.equal(await evaluate('document.querySelectorAll(".hour-cell").length'),168);
    assert.match(await evaluate('document.querySelector(".hour-cell").title'),/total/);
    await evaluate(`ST.App.navigate('progress');ST.Filters.set('progress',{comparison:'weekly',anchor:'2026-11-12'});`);
    assert.equal(await evaluate('document.querySelectorAll(".comparison-ranges > div").length'),2);
    assert(await evaluate('document.querySelectorAll(".goal-day").length>0'));
    await evaluate(`const point=document.querySelector('.chart-svg [data-action="period"]');point.focus();point.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));`);
    assert.equal(await evaluate('ST.state.page'),'activity');
    assert.equal(await evaluate('ST.Filters.get("progress").anchor'),'2026-11-12');
  });
  await check('All analytics modes fit desktop and narrow screens in both themes',async()=>{
    await evaluate(`document.getElementById('toast').classList.remove('show');`);
    for(const theme of ['light','dark']){
      await evaluate(`ST.Storage.prefs({theme:'${theme}'});ST.Filters.set('activity',{query:'',topic:'',type:'',group:'',subjects:[],none:false},false);`);
      for(const width of [1440,1024,768,390,320]){
        await cdp.call('Emulation.setDeviceMetricsOverride',{width,height:950,deviceScaleFactor:1,mobile:false},id);
        for(const page of ['activity','patterns','progress']){
          await evaluate(`ST.App.navigate('${page}');`);
          assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,`${page} ${theme} ${width}`);
          if(width===1440||width===390){const shot=await cdp.call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},id);await fs.writeFile(path.join(artifacts,`${page}-${theme}-${width}.png`),Buffer.from(shot.data,'base64'));}
        }
        await evaluate(`ST.Activity.openDay('2026-11-12');`);
        assert.equal(await evaluate('document.documentElement.scrollWidth<=innerWidth'),true,`day ${theme} ${width}`);
        if(width===1440){const shot=await cdp.call('Page.captureScreenshot',{format:'png'},id);await fs.writeFile(path.join(artifacts,`activity-day-${theme}.png`),Buffer.from(shot.data,'base64'));}
      }
    }
  });
  await evaluate(`ST.state.data=redesignSnapshot;ST.state.settings=redesignSettings;ST.invalidate();ST.Storage.prefs({pageContexts:ST.Filters.normalize(redesignSettings.pageContexts)});ST.App.navigate('overview');`);
};
