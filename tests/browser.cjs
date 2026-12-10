/* Real Chrome, file://, isolated profile. Uses built-in Node CDP; no test packages. */
const fs = require('node:fs/promises'),
  path = require('node:path'),
  { spawn } = require('node:child_process'),
  { pathToFileURL } = require('node:url'),
  assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'),
  artifacts = path.join(__dirname, 'artifacts'),
  profile = path.join(__dirname, '.chrome-profile'),
  port = 9437;
const delay = (ms) => new Promise((r) => setTimeout(r, ms));
class CDP {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.events = [];
    ws.addEventListener('message', (event) => {
      const m = JSON.parse(event.data);
      if (m.id) {
        const p = this.pending.get(m.id);
        this.pending.delete(m.id);
        m.error ? p.reject(Error(m.error.message)) : p.resolve(m.result);
      } else this.events.push(m);
    });
  }
  call(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      const id = ++this.id;
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params, sessionId }));
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(Error('CDP timeout ' + method));
        }
      }, 25000).unref();
    });
  }
}
let chrome, cdp;
const results = [];
const keepAlive = setInterval(() => {}, 1000);
(async () => {
  console.log('Starting isolated Chrome file tests');
  await fs.mkdir(artifacts, { recursive: true });
  chrome = spawn(
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-background-networking',
      '--disable-component-update',
      '--disable-sync',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { windowsHide: true, stdio: 'ignore' }
  );
  let version;
  for (let i = 0; i < 80; i++) {
    try {
      version = await (
        await fetch(`http://127.0.0.1:${port}/json/version`)
      ).json();
      break;
    } catch {
      await delay(100);
    }
  }
  console.log('Debugger ready', version?.Browser);
  if (!version) throw Error('Chrome debugger unavailable.');
  const ws = new WebSocket(version.webSocketDebuggerUrl);
  await new Promise((r, j) => {
    ws.addEventListener('open', r, { once: true });
    ws.addEventListener('error', j, { once: true });
  });
  cdp = new CDP(ws);
  const context = await cdp.call('Target.createBrowserContext');
  async function tab() {
    const { targetId } = await cdp.call('Target.createTarget', {
      url: 'about:blank',
      browserContextId: context.browserContextId,
    });
    const { sessionId } = await cdp.call('Target.attachToTarget', {
      targetId,
      flatten: true,
    });
    await cdp.call('Runtime.enable', {}, sessionId);
    await cdp.call('Page.enable', {}, sessionId);
    await cdp.call('Network.enable', {}, sessionId);
    return { targetId, sessionId };
  }
  const page = await tab(),
    id = page.sessionId;
  const evaluate = async (code, session = id) => {
    const r = await cdp.call(
      'Runtime.evaluate',
      {
        expression: code,
        awaitPromise: true,
        returnByValue: true,
        userGesture: true,
        replMode: true,
      },
      session
    );
    if (r.exceptionDetails)
      throw Error(
        r.exceptionDetails.exception?.description || r.exceptionDetails.text
      );
    return r.result.value;
  };
  async function load(session = id) {
    await cdp.call(
      'Page.navigate',
      { url: pathToFileURL(path.join(root, 'index.html')).href },
      session
    );
    for (let i = 0; i < 60; i++) {
      if (
        await evaluate(
          '!!window.ST?.App && !!document.querySelector(".page-head,.focus")',
          session
        )
      )
        return;
      await delay(100);
    }
    throw Error('Application did not load');
  }
  const click = (selector) =>
    evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const wait = () => delay(160);
  const check = async (name, fn) => {
    try {
      await fn();
      results.push({ name, passed: true });
      console.log('PASS', name);
    } catch (error) {
      results.push({ name, passed: false, error: error.message });
      console.error('FAIL', name, error.message);
    }
  };
  await cdp.call(
    'Emulation.setDeviceMetricsOverride',
    { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false },
    id
  );
  await load();
  await check(
    'Offline file application loads with no script errors or external requests',
    async () => {
      assert.equal(await evaluate('location.protocol'), 'file:');
      assert.equal(
        await evaluate('document.querySelector("h1").textContent'),
        'Your study day'
      );
      assert(!cdp.events.some((x) => x.method === 'Runtime.exceptionThrown'));
      assert(
        !cdp.events.some(
          (x) =>
            x.method === 'Network.requestWillBeSent' &&
            /^https?:/.test(x.params.request.url)
        )
      );
    }
  );
  await check('Create subjects through the actual dialog', async () => {
    await click('[data-action="add-subject"]');
    await evaluate(
      `document.querySelector('[name="name"]').value='DSA';document.querySelector('[name="group"]').value='Programming';document.querySelector('#dialog-form').requestSubmit()`
    );
    await wait();
    assert.equal(await evaluate('ST.state.data.subjects.length'), 1);
    await evaluate(
      `await ST.Storage.commit('Second subject',()=>ST.state.data.subjects.push({id:'backend',name:'Backend Engineering',icon:'▣',color:'#0f6e56',group:'Development',order:1}),{undo:false})`
    );
  });
  await check(
    'Start, navigate, break, switch and end without gaps or duplicate records',
    async () => {
      await click('[data-action="start"]');
      await wait();
      assert.equal(await evaluate('ST.state.active.type'), 'study');
      await evaluate(
        `await ST.Storage.active(()=>ST.state.active.start-=3600000)`
      );
      await click('[data-action="nav"][data-page="activity"]');
      assert(
        await evaluate('!!document.querySelector("#mini [data-live=elapsed]")')
      );
      await click('#mini [data-action="pause"]');
      await wait();
      assert.equal(await evaluate('ST.state.active.type'), 'break');
      await evaluate(`await ST.Timer.start('backend')`);
      assert.equal(await evaluate('ST.state.active.subject'), 'backend');
      assert.equal(await evaluate('ST.state.data.sessions.length'), 2);
      assert.equal(
        await evaluate(
          'ST.state.data.sessions.at(-1).end === ST.state.active.start'
        ),
        true
      );
      await evaluate('await ST.Timer.end()');
      assert.equal(await evaluate('ST.state.data.sessions.length'), 3);
      assert.equal(await evaluate('ST.state.active'), null);
    }
  );
  await check(
    'Refresh recovers active timestamps; ownership requires explicit takeover',
    async () => {
      await evaluate(
        `await ST.Timer.start('backend',{topic:'Networking',note:'TCP'});await ST.Storage.active(()=>ST.state.active.start-=7200000)`
      );
      const start = await evaluate('ST.state.active.start');
      await cdp.call('Page.reload', {}, id);
      await delay(400);
      assert.equal(await evaluate('ST.state.active.start'), start);
      assert.equal(await evaluate('ST.state.active.topic'), 'Networking');
      assert.equal(await evaluate('ST.state.foreign'), true);
      await evaluate(
        `await ST.Storage.active(()=>ST.state.active.owner=ST.Storage.instance,{takeover:true});ST.UI.close()`
      );
      await evaluate(
        `await ST.Storage.active(()=>ST.state.active.start=Date.now());await ST.Timer.end()`
      );
    }
  );
  await check(
    'Manual creation, split, forgotten break, merge, undo and overlap rejection',
    async () => {
      await evaluate(
        `var subject=ST.state.data.subjects[0].id;var start=new Date('2026-01-03T10:00:00').getTime();await ST.Sessions.save({id:'manual',type:'study',subject,start,end:start+7200000,topic:'Trees',note:'Balanced trees',reason:''});await ST.Sessions.split('manual',start+3600000);await ST.Sessions.merge('manual');await ST.Sessions.insertBreak('manual',start+1800000,start+2700000,'Snack / Water')`
      );
      assert.equal(
        await evaluate(
          `ST.state.data.sessions.filter(r=>r.start>=start&&r.end<=start+7200000).length`
        ),
        3
      );
      await evaluate('await ST.Sessions.undo()');
      assert.equal(
        await evaluate(
          `ST.state.data.sessions.find(r=>r.id==='manual').duration`
        ),
        7200
      );
      assert.equal(
        await evaluate(
          `await ST.Sessions.save({id:'bad',type:'break',subject,start:start+60000,end:start+120000,reason:'Rest'})`
        ),
        false
      );
      assert.equal(
        await evaluate(`ST.state.data.sessions.some(r=>r.id==='bad')`),
        false
      );
      await evaluate(`ST.Timeline.editor('manual')`);
      assert.equal(
        await evaluate('document.getElementById("dialog").open'),
        true
      );
      await click('[data-action="close"]');
    }
  );
  await check(
    'Import original backup preview and merge twice without duplicates',
    async () => {
      const raw = await fs.readFile(
        path.join(root, 'study-timer-backup-2026-12-08.json'),
        'utf8'
      );
      await evaluate(`ST.Backup.preview(${JSON.stringify(raw)})`);
      assert(
        await evaluate(
          'document.getElementById("dialog").textContent.includes("Preview JSON import")'
        )
      );
      await evaluate(`document.getElementById('dialog-form').requestSubmit()`);
      await wait();
      const first = await evaluate('ST.state.data.sessions.length');
      await evaluate(
        `ST.Backup.preview(${JSON.stringify(raw)});document.getElementById('dialog-form').requestSubmit()`
      );
      await wait();
      assert.equal(await evaluate('ST.state.data.sessions.length'), first);
      const oldCount = await evaluate('ST.state.data.sessions.length');
      await evaluate(
        `ST.Backup.preview('{"sessions":[{"type":"study","start":"bad"}],"subjects":[]}')`
      );
      assert.equal(await evaluate('ST.state.data.sessions.length'), oldCount);
    }
  );
  await check(
    'Monthly heatmap navigates to the correct daily timeline',
    async () => {
      await evaluate(`ST.Filters.set('activity',{month:'2026-11-01'},false);ST.App.navigate('activity')`);
      assert.equal(
        await evaluate('document.querySelectorAll(".calendar button").length'),
        30
      );
      await click('.calendar [data-day="2026-11-12"]');
      assert.equal(await evaluate('ST.state.day'), '2026-11-12');
      assert.equal(await evaluate('ST.state.page'), 'activity');
    }
  );
  await check(
    'Configurable shortcuts ignore typing; settings and themes work',
    async () => {
      await evaluate(
        `ST.App.navigate('overview');ST.Settings.open('appearance');document.querySelector('[name=theme]').value='dark';document.getElementById('dialog-form').requestSubmit()`
      );
      await wait();
      assert.equal(
        await evaluate('document.documentElement.dataset.theme'),
        'dark'
      );
      await evaluate(
        `document.getElementById('subject-search').focus();document.getElementById('subject-search').dispatchEvent(new KeyboardEvent('keydown',{key:'2',bubbles:true}))`
      );
      assert.equal(await evaluate('ST.state.page'), 'overview');
      await evaluate(
        `document.activeElement.blur();document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'2',bubbles:true}))`
      );
      assert.equal(await evaluate('ST.state.page'), 'activity');
    }
  );
  await check(
    'Two tabs synchronize and prevent independent timer control',
    async () => {
      await evaluate(`await ST.Timer.start('backend')`);
      const other = await tab();
      await load(other.sessionId);
      assert.equal(await evaluate('ST.state.foreign', other.sessionId), true);
      assert.equal(
        await evaluate('await ST.Timer.end()', other.sessionId),
        false
      );
      await evaluate(
        `ST.UI.close();await ST.Storage.active(()=>ST.state.active.owner=ST.Storage.instance,{takeover:true})`,
        other.sessionId
      );
      await wait();
      assert.equal(
        await evaluate('ST.state.active.owner===ST.Storage.instance'),
        false
      );
      await evaluate('await ST.Timer.end()', other.sessionId);
      await wait();
      await cdp.call('Target.closeTarget', { targetId: other.targetId });
    }
  );
  await check(
    'Desktop and narrow layouts, all charts and settings have no overflow',
    async () => {
      await evaluate(
        `ST.Storage.prefs({theme:'light',range:'all'});ST.UI.close();ST.App.navigate('overview')`
      );
      await cdp.call(
        'Emulation.setDeviceMetricsOverride',
        { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false },
        id
      );
      let shot = await cdp.call(
        'Page.captureScreenshot',
        { format: 'png' },
        id
      );
      await fs.writeFile(
        path.join(artifacts, 'overview-light.png'),
        Buffer.from(shot.data, 'base64')
      );
      await evaluate(`ST.App.navigate('patterns')`);
      assert.equal(
        await evaluate(
          'document.querySelectorAll(".analytics-grid > section").length'
        ),
        5
      );
      shot = await cdp.call(
        'Page.captureScreenshot',
        { format: 'png', captureBeyondViewport: true },
        id
      );
      await fs.writeFile(
        path.join(artifacts, 'patterns-light.png'),
        Buffer.from(shot.data, 'base64')
      );
      for (const width of [1440, 1024, 768, 390, 320]) {
        await cdp.call(
          'Emulation.setDeviceMetricsOverride',
          { width, height: 900, deviceScaleFactor: 1, mobile: false },
          id
        );
        for (const page of ['overview', 'activity', 'patterns', 'progress']) {
          await evaluate(`ST.App.navigate('${page}')`);
          assert.equal(
            await evaluate('document.documentElement.scrollWidth<=innerWidth'),
            true,
            `${page} overflows at ${width}`
          );
        }
      }
      await evaluate(
        `ST.Storage.prefs({theme:'dark'});ST.App.navigate('overview')`
      );
      shot = await cdp.call('Page.captureScreenshot', { format: 'png' }, id);
      await fs.writeFile(
        path.join(artifacts, 'overview-dark-narrow.png'),
        Buffer.from(shot.data, 'base64')
      );
    }
  );
  await require('./browser-extra.cjs')({
    evaluate,
    check,
    click,
    cdp,
    id,
    delay,
    artifacts,
    browserContextId: context.browserContextId,
  });
  await require('./redesign-browser.cjs')({evaluate, check, click, cdp, id, delay, artifacts});
  await check(
    '10,000 and 50,000-record analytics, rendering and actual quota failure',
    async () => {
      await cdp.call(
        'Emulation.setDeviceMetricsOverride',
        { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false },
        id
      );
      for (const count of [10000, 50000]) {
        const perf = await evaluate(
          `await (async()=>{ST.UI.close();ST.state.active=null;const base=new Date('2012-01-01T06:00:00').getTime();ST.state.data.sessions=Array.from({length:${count}},(_,i)=>{const start=base+Math.floor(i/10)*86400000+(i%10)*3600000;return {id:'perf-'+i,type:i%5===4?'break':'study',subject:'backend',start,end:start+1800000,duration:1800,topic:'Synthetic benchmark',note:'Isolated test data',reason:'Rest'};});ST.invalidate();const begin=performance.now();const all=ST.Analytics.summarize('2012-01-01',ST.U.dayKey(ST.state.data.sessions.at(-1).end));const analysis=performance.now()-begin;ST.Filters.set('patterns',{range:'all'},false);const beforeRender=performance.now();ST.App.navigate('patterns');const rendering=performance.now()-beforeRender;return {count:${count},analysisMs:analysis,renderMs:rendering,total:all.study};})()`
        );
        assert.equal(perf.total, count * 0.8 * 1800);
        console.log('  performance', JSON.stringify(perf));
        results.push({ name: `${count} performance`, passed: true, ...perf });
      }
      const previous = await evaluate(
        `localStorage.getItem(ST.Storage.K.data)`
      );
      const saved = await evaluate(
        `await ST.Storage.commit('Stress save',()=>{}, {undo:false})`
      );
      assert.equal(saved, false);
      assert.equal(await evaluate('ST.state.dirty'), true);
      assert.equal(
        await evaluate('ST.Backup.payload().data.sessions.length'),
        50000
      );
      assert.equal(
        await evaluate('localStorage.getItem(ST.Storage.K.data)'),
        previous
      );
    }
  );
  const errors = cdp.events
    .filter((x) => x.method === 'Runtime.exceptionThrown')
    .map(
      (x) =>
        x.params.exceptionDetails.exception?.description ||
        x.params.exceptionDetails.text
    );
  results.push({
    name: 'No uncaught browser exceptions',
    passed: errors.length === 0,
    errors,
  });
  await fs.writeFile(
    path.join(artifacts, 'browser-results.json'),
    JSON.stringify(
      { browser: version.Browser, protocol: 'file:', results },
      null,
      2
    )
  );
  console.log(
    `${results.filter((x) => x.passed).length}/${results.length} browser checks passed`
  );
  if (results.some((x) => !x.passed)) process.exitCode = 1;
})()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    clearInterval(keepAlive);
    if (cdp)
      try {
        await cdp.call('Browser.close');
      } catch {}
    if (chrome) chrome.kill();
  });
