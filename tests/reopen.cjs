// Tests a real Chrome process close/reopen, using only an isolated temporary profile.
const fs = require('node:fs/promises'),
  path = require('node:path'),
  { spawn } = require('node:child_process'),
  { pathToFileURL } = require('node:url'),
  assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..'),
  profile = path.join(__dirname, '.chrome-reopen-profile'),
  port = 9438;
const delay = (ms) => new Promise((r) => setTimeout(r, ms)),
  keepAlive = setInterval(() => {}, 1000);
let child, driver;
async function launch() {
  child = spawn(
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    [
      '--headless=new',
      '--disable-gpu',
      '--no-first-run',
      '--disable-background-networking',
      '--disable-sync',
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { windowsHide: true, stdio: 'ignore' }
  );
  let endpoint;
  for (let i = 0; i < 80; i++) {
    try {
      endpoint = await (
        await fetch(`http://127.0.0.1:${port}/json/version`)
      ).json();
      break;
    } catch {
      await delay(100);
    }
  }
  if (!endpoint) throw Error('Chrome unavailable');
  const ws = new WebSocket(endpoint.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  let seq = 0;
  const pending = new Map();
  ws.addEventListener('message', (event) => {
    const m = JSON.parse(event.data);
    if (m.id) {
      const p = pending.get(m.id);
      if (p) {
        pending.delete(m.id);
        m.error ? p.reject(Error(m.error.message)) : p.resolve(m.result);
      }
    }
  });
  const call = (method, params = {}, sessionId) =>
    new Promise((resolve, reject) => {
      const id = ++seq;
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
      setTimeout(() => {
        if (pending.has(id)) {
          pending.delete(id);
          reject(Error('Timeout ' + method));
        }
      }, 15000).unref();
    });
  const target = await call('Target.createTarget', {
      url: pathToFileURL(path.join(root, 'index.html')).href,
    }),
    { sessionId } = await call('Target.attachToTarget', {
      targetId: target.targetId,
      flatten: true,
    });
  const evaluate = async (expression) => {
    const r = await call(
      'Runtime.evaluate',
      {
        expression,
        replMode: true,
        awaitPromise: true,
        returnByValue: true,
        userGesture: true,
      },
      sessionId
    );
    if (r.exceptionDetails)
      throw Error(
        r.exceptionDetails.exception?.description || r.exceptionDetails.text
      );
    return r.result.value;
  };
  for (let i = 0; i < 60; i++) {
    if (
      await evaluate(
        '!!window.ST?.App && !!document.querySelector(".page-head,.focus")'
      )
    )
      break;
    await delay(100);
  }
  return { call, evaluate };
}
(async () => {
  driver = await launch();
  await driver.evaluate(`ST.UI.close();localStorage.clear();location.reload()`);
  await delay(500);
  await driver.evaluate(
    `await ST.Storage.commit('Fixture subject',()=>{ST.state.data.subjects=[{id:'reopen',name:'Recovery fixture',icon:'⌘',color:'#5c4ee5',order:0}];},{undo:false});await ST.Timer.start('reopen',{topic:'Restart test',note:'Preserved note'});await ST.Storage.active(()=>ST.state.active.start-=3600000);`
  );
  const before = await driver.evaluate(
    '({id:ST.state.active.id,start:ST.state.active.start})'
  );
  await driver.evaluate(`ST.Filters.set('activity',{mode:'period',range:'custom',from:'2026-11-01',to:'2026-11-30',subjects:['reopen'],dayFit:true},false);ST.Filters.set('patterns',{range:'90d',hourly:'total'},false);ST.Filters.set('progress',{comparison:'monthly',anchor:'2026-11-15'},false);`);
  await driver.call('Browser.close');
  await delay(700);
  driver = await launch();
  const after = await driver.evaluate(
    '({id:ST.state.active.id,start:ST.state.active.start,topic:ST.state.active.topic,note:ST.state.active.note,elapsed:Date.now()-ST.state.active.start,foreign:ST.state.foreign})'
  );
  assert.equal(after.id, before.id);
  assert.equal(after.start, before.start);
  assert.equal(after.topic, 'Restart test');
  assert.equal(after.note, 'Preserved note');
  assert(after.elapsed >= 3600000);
  assert.equal(after.foreign, true);
  assert.deepEqual(await driver.evaluate(`({activity:ST.Filters.get('activity').from,subjects:ST.Filters.get('activity').subjects,dayFit:ST.Filters.get('activity').dayFit,patterns:ST.Filters.get('patterns').range,hourly:ST.Filters.get('patterns').hourly,progress:ST.Filters.get('progress').anchor})`),{activity:'2026-11-01',subjects:['reopen'],dayFit:true,patterns:'90d',hourly:'total',progress:'2026-11-15'});
  await driver.evaluate(
    `ST.UI.close();await ST.Storage.active(()=>ST.state.active.owner=ST.Storage.instance,{takeover:true});await ST.Timer.end()`
  );
  assert.equal(
    await driver.evaluate(
      `ST.state.data.sessions.filter(r=>r.id===${JSON.stringify(before.id)}).length`
    ),
    1
  );
  await driver.call('Browser.close');
  await delay(700);
  driver = await launch();
  assert.equal(await driver.evaluate('ST.state.active'), null);
  assert.equal(
    await driver.evaluate(
      `ST.state.data.sessions.filter(r=>r.id===${JSON.stringify(before.id)}).length`
    ),
    1
  );
  await fs.writeFile(
    path.join(__dirname, 'artifacts', 'reopen-results.json'),
    JSON.stringify(
      {
        passed: true,
        checks: [
          'Full Chrome process restart preserves active ID, timestamp, topic and note',
          'Explicit takeover saves the recovered record once',
          'Second restart does not resurrect the finalized timer',
          'Activity, Patterns and Progress retain independent contexts across a full Chrome restart',
        ],
      },
      null,
      2
    )
  );
  console.log(
    'PASS Full Chrome restart, active recovery, and exactly-once finalization'
  );
})()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    clearInterval(keepAlive);
    if (driver)
      try {
        await driver.call('Browser.close');
      } catch {}
    child?.kill();
  });
