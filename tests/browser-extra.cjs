module.exports = async function ({
  evaluate,
  check,
  click,
  cdp,
  id,
  delay,
  artifacts,
  browserContextId,
}) {
  const fs = require('node:fs/promises'),
    path = require('node:path');
  await check(
    'Focus view and every settings category fit narrow windows',
    async () => {
      await evaluate(`ST.UI.close();await ST.Timer.start('backend')`);
      for (const width of [390, 320]) {
        await cdp.call(
          'Emulation.setDeviceMetricsOverride',
          { width, height: 900, deviceScaleFactor: 1, mobile: false },
          id
        );
        await evaluate(`ST.state.focus=true;ST.App.render()`);
        if (
          !(await evaluate('document.documentElement.scrollWidth<=innerWidth'))
        )
          throw Error(`Focus overflows at ${width}`);
        for (const section of [
          'appearance',
          'targets',
          'timer',
          'timeline',
          'reasons',
          'shortcuts',
          'data',
          'backup',
          'about',
        ]) {
          await evaluate(`ST.Settings.open('${section}')`);
          if (
            !(await evaluate(
              `document.getElementById('dialog').scrollWidth<=document.getElementById('dialog').clientWidth+1`
            ))
          )
            throw Error(`${section} settings overflow at ${width}`);
        }
        await evaluate('ST.UI.close()');
      }
      await evaluate('await ST.Timer.end()');
      await cdp.call(
        'Emulation.setDeviceMetricsOverride',
        { width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false },
        id
      );
    }
  );
  const mouse = (type, x, y, buttons = 0) =>
    cdp.call(
      'Input.dispatchMouseEvent',
      {
        type,
        x,
        y,
        button: type === 'mouseMoved' ? 'none' : 'left',
        buttons,
        clickCount: type === 'mouseMoved' ? 0 : 1,
      },
      id
    );
  const rect = (selector) =>
    evaluate(
      `(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height};})()`
    );
  await check(
    'Real pointer click, drag, resize and empty-space creation',
    async () => {
      await evaluate(
        `ST.UI.close();ST.Filters.set('activity',{day:'2026-01-03',mode:'day',detail:'editor'},false);ST.state.timeline.fit=false;ST.Storage.prefs({timelineView:'day',zoom:1});ST.App.navigate('activity')`
      );
      let r = await rect('[data-record="manual"]');
      await mouse('mousePressed', r.x + 60, r.y + 25, 1);
      await mouse('mouseReleased', r.x + 60, r.y + 25);
      await delay(80);
      if (!(await evaluate('document.getElementById("dialog").open')))
        throw Error('Physical click did not open the session editor');
      await click('[data-action="close"]');
      const before = await evaluate(
        'ST.state.data.sessions.find(r=>r.id==="manual").start'
      );
      r = await rect('[data-record="manual"]');
      await mouse('mousePressed', r.x + 60, r.y + 30, 1);
      await mouse('mouseMoved', r.x + 60, r.y + 50, 1);
      await mouse('mouseReleased', r.x + 60, r.y + 50);
      await delay(180);
      if (
        (await evaluate(
          'ST.state.data.sessions.find(r=>r.id==="manual").start'
        )) !==
        before + 20 * 60000
      )
        throw Error('Drag did not snap to a 20-minute move');
      const end = await evaluate(
        'ST.state.data.sessions.find(r=>r.id==="manual").end'
      );
      r = await rect('[data-record="manual"]');
      await mouse('mousePressed', r.x + 60, r.y + r.height - 2, 1);
      await mouse('mouseMoved', r.x + 60, r.y + r.height + 13, 1);
      await mouse('mouseReleased', r.x + 60, r.y + r.height + 13);
      await delay(180);
      if (
        (await evaluate(
          'ST.state.data.sessions.find(r=>r.id==="manual").end'
        )) !==
        end + 15 * 60000
      )
        throw Error('Resize did not add 15 minutes');
      await evaluate(`document.getElementById('timeline-scroll').scrollTop=0`);
      const track = await evaluate(
        `(()=>{const r=document.getElementById('time-track').getBoundingClientRect();return{x:r.x,y:r.y,width:r.width};})()`
      );
      await mouse('mousePressed', track.x + track.width - 3, track.y + 120, 1);
      await mouse('mouseMoved', track.x + track.width - 3, track.y + 150, 1);
      await mouse('mouseReleased', track.x + track.width - 3, track.y + 150);
      await delay(100);
      if (!(await evaluate('document.getElementById("dialog").open')))
        throw Error('Empty-space drag did not create a session dialog');
      await evaluate(`document.getElementById('dialog-form').requestSubmit()`);
      await delay(180);
      if (
        !(await evaluate(
          `ST.state.data.sessions.some(r=>r.start===ST.U.dayStart('2026-01-03')+120*60000&&r.end===ST.U.dayStart('2026-01-03')+150*60000)`
        ))
      )
        throw Error('Dragged session was not saved');
    }
  );
  await check(
    'Conversion, archiving and undo retain history and metadata',
    async () => {
      await evaluate(
        `ST.Timeline.editor('manual');document.querySelector('[name=type]').value='break';document.querySelector('[name=reason]').value='Rest';document.getElementById('dialog-form').requestSubmit()`
      );
      await delay(180);
      if (
        (await evaluate(
          'ST.state.data.sessions.find(r=>r.id==="manual").type'
        )) !== 'break'
      )
        throw Error('Conversion failed');
      await evaluate('await ST.Sessions.undo()');
      if (
        (await evaluate(
          'ST.state.data.sessions.find(r=>r.id==="manual").note'
        )) !== 'Balanced trees'
      )
        throw Error('Conversion lost notes');
      await evaluate(`await ST.Subjects.archive('backend')`);
      if (
        !(await evaluate(
          `ST.subject('backend').archived&&ST.state.data.sessions.some(r=>r.subject==='backend')`
        ))
      )
        throw Error('Archive removed history');
      await evaluate('await ST.Sessions.undo()');
    }
  );
  await check('Final breaks can be saved or discarded explicitly', async () => {
    const before = await evaluate(
      'ST.state.data.sessions.filter(r=>r.type==="break").length'
    );
    await evaluate(
      `await ST.Timer.start('backend');await ST.Timer.pause();ST.Timer.endDialog();document.getElementById('dialog-form').requestSubmit()`
    );
    await delay(160);
    if (
      (await evaluate(
        'ST.state.data.sessions.filter(r=>r.type==="break").length'
      )) !==
      before + 1
    )
      throw Error('Final break was not saved');
    await evaluate(
      `await ST.Timer.start('backend');await ST.Timer.pause();ST.Timer.endDialog()`
    );
    await click('[data-action="discard-break"]');
    await delay(160);
    if (
      (await evaluate(
        'ST.state.data.sessions.filter(r=>r.type==="break").length'
      )) !==
      before + 1
    )
      throw Error('Discard saved the final break');
  });
  await check(
    'Timer ticks write neither history nor active state and targets do not stop it',
    async () => {
      await evaluate(
        `await ST.Timer.start('backend',{target:.01});ST.App.navigate('overview');window.tickWrites=[];window.originalSetItem=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===ST.Storage.K.data||k===ST.Storage.K.active)tickWrites.push(k);return originalSetItem.call(this,k,v)};`
      );
      await delay(1300);
      if ((await evaluate('tickWrites.length')) !== 0)
        throw Error('A display tick saved runtime data');
      if (!(await evaluate('!!ST.state.active')))
        throw Error('Target stopped the session');
      if (!(await evaluate('document.title.includes("Backend Engineering")')))
        throw Error('Tab title was not updated');
      await evaluate(
        `Storage.prototype.setItem=originalSetItem;await ST.Timer.end()`
      );
    }
  );
  await check(
    'Actual JSON and CSV downloads; manual backup success requires confirmation',
    async () => {
      const folder = path.join(artifacts, 'downloads');
      await fs.mkdir(folder, { recursive: true });
      await cdp.call('Browser.setDownloadBehavior', {
        behavior: 'allow',
        downloadPath: folder,
        browserContextId,
        eventsEnabled: true,
      });
      const before = await evaluate('ST.state.settings.lastBackup');
      await evaluate('ST.Backup.exportJSON()');
      let json;
      for (let i = 0; i < 30; i++) {
        const files = await fs.readdir(folder);
        json = files.find(
          (f) => f.startsWith('study-timer-backup-') && f.endsWith('.json')
        );
        if (json) break;
        await delay(100);
      }
      if (!json) throw Error('JSON download did not complete');
      const exported = JSON.parse(
        await fs.readFile(path.join(folder, json), 'utf8')
      );
      if (exported.schemaVersion !== 3 || !exported.data.sessions.length)
        throw Error('Downloaded JSON is incomplete');
      if ((await evaluate('ST.state.settings.lastBackup')) !== before)
        throw Error('Export request falsely claimed success');
      await evaluate(
        `ST.Backup.confirmDownload();document.getElementById('dialog-form').requestSubmit()`
      );
      await delay(80);
      if (!(await evaluate('ST.state.settings.lastBackup>0')))
        throw Error('Explicit confirmation was not recorded');
      await evaluate(
        `ST.Backup.csvDialog();document.getElementById('dialog-form').requestSubmit()`
      );
      let csv;
      for (let i = 0; i < 30; i++) {
        const files = await fs.readdir(folder);
        csv = files.find(
          (f) => f.startsWith('study-timer-sessions-') && f.endsWith('.csv')
        );
        if (csv) break;
        await delay(100);
      }
      if (!csv) throw Error('CSV download did not complete');
      const text = await fs.readFile(path.join(folder, csv), 'utf8');
      if (
        text.charCodeAt(0) !== 0xfeff ||
        !text.includes('Session ID') ||
        !text.includes('Duration seconds')
      )
        throw Error('CSV encoding or fields are incorrect');
    }
  );
  await check(
    'Linked backup logic: serialized writes, latest revision, external changes and failures (mock handle)',
    async () => {
      await evaluate(
        `window.savedPickers={open:window.showOpenFilePicker,save:window.showSaveFilePicker};window.backupFixture={text:'',permission:'granted',writes:0,fail:false};window.mockHandle={name:'isolated-test.json',queryPermission:async()=>backupFixture.permission,requestPermission:async()=>backupFixture.permission,getFile:async()=>({text:async()=>backupFixture.text}),createWritable:async()=>{let next;return {write:async text=>{if(backupFixture.fail)throw Error('simulated disk error');next=text;await new Promise(r=>setTimeout(r,50));},close:async()=>{backupFixture.text=next;backupFixture.writes++},abort:async()=>{}}}};window.showOpenFilePicker=async()=>[mockHandle];window.showSaveFilePicker=async()=>mockHandle;await ST.Backup.connect(false)`
      );
      if ((await evaluate('backupFixture.writes')) !== 1)
        throw Error('Initial backup did not complete');
      await evaluate(
        `window.firstBackup=ST.state.settings.lastBackup;window.backupPromise=ST.Backup.backupNow();await ST.Storage.commit('Queued fixture note',()=>ST.state.data.sessions[0].note='Newest queued note',{undo:false});await ST.Backup.backupNow();await backupPromise`
      );
      if (
        !(await evaluate(
          `JSON.parse(backupFixture.text).data.sessions.some(r=>r.note==='Newest queued note')`
        ))
      )
        throw Error('Queued backup missed latest data');
      const stamp = await evaluate('ST.state.settings.lastBackup');
      await evaluate(
        `window.goodBackupText=backupFixture.text;backupFixture.text+=' ';await ST.Backup.backupNow()`
      );
      if (
        !(await evaluate(`ST.Backup.status().status.includes('File changed')`))
      )
        throw Error('External edit was overwritten');
      if ((await evaluate('ST.state.settings.lastBackup')) !== stamp)
        throw Error('Rejected write changed success timestamp');
      await evaluate(
        `backupFixture.text=goodBackupText;backupFixture.fail=true;await ST.Backup.backupNow()`
      );
      if (!(await evaluate(`ST.Backup.status().status.includes('failed')`)))
        throw Error('Write error was not reported');
      if ((await evaluate('ST.state.settings.lastBackup')) !== stamp)
        throw Error('Failed write changed success timestamp');
      await evaluate(
        `backupFixture.fail=false;backupFixture.permission='denied';await ST.Backup.backupNow()`
      );
      if (
        !(await evaluate(`ST.Backup.status().status.includes('not granted')`))
      )
        throw Error('Permission denial not reported');
      await evaluate(
        `backupFixture.permission='granted';window.oldSessions=ST.state.data.sessions;ST.state.data.sessions=[];await ST.Backup.backupNow();ST.state.data.sessions=oldSessions;ST.invalidate()`
      );
      if (
        !(await evaluate(`ST.Backup.status().status.includes('empty history')`))
      )
        throw Error('Empty history could overwrite populated backup');
      await evaluate(
        `await ST.Backup.disconnect();ST.UI.close();window.showOpenFilePicker=savedPickers.open;window.showSaveFilePicker=savedPickers.save`
      );
    }
  );
};
