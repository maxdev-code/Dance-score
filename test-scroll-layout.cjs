const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const {pathToFileURL} = require('node:url');
const candidates = [process.env.EDGE_PATH, 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'];
const edge = candidates.find(p=>p&&fs.existsSync(p));
assert.ok(edge,'Set EDGE_PATH to a Chromium or Edge executable');
const dir = fs.mkdtempSync(path.join(os.tmpdir(),'dance-geometry-'));
try {
  const rows=Array.from({length:22},(_,i)=>({
    uid:i+1,dog:'Гарольд',class:'Мастер фристайл',date:'2026-12-'+String(i+1).padStart(2,'0'),
    scores:[{judge:'Судья '+(i+1),score:24+i/10}]
  }));
  const original=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
  const fixture=original.replace(/<script src="[^"]+"><\/script>\s*<script src="config.js"><\/script>/,
    '<script>localStorage.setItem("dd_data_v1",'+JSON.stringify(JSON.stringify(rows))+');</script>')
    .replace('</body>',`<script>
      const click=selector=>document.querySelector(selector).click();
      const measure=()=>({x:document.querySelector('.site').getBoundingClientRect().x,
        siteWidth:document.querySelector('.site').getBoundingClientRect().width,
        resultsWidth:document.querySelector('#results-panel').getBoundingClientRect().width,
        sidebarX:document.querySelector('.participants-panel').getBoundingClientRect().x,
        resultsX:document.querySelector('#results-panel').getBoundingClientRect().x,
        width:document.documentElement.clientWidth, fullWidth:innerWidth,
        noOverflow:document.documentElement.scrollWidth<=document.documentElement.clientWidth,
        height:document.documentElement.scrollHeight, viewportHeight:innerHeight});
      click('[data-dog="Гарольд"]'); const overview=measure();
      click('[data-view="date"]'); const dates=measure();
      click('[data-dog="Гарольд"]'); click('[data-view="judge"]'); const judgeGeometry=measure();
      const value={overview,dates,judges:judgeGeometry};
      if(parent!==window)parent.postMessage(value,'*');
      else document.body.dataset.geometry=JSON.stringify(value);
    </script></body>`);
  const file=path.join(dir,'fixture.html');
  fs.writeFileSync(file,fixture);
  const mobile=path.join(dir,'mobile.html');
  fs.writeFileSync(mobile,`<!doctype html><body><script>
    addEventListener('message',e=>document.body.dataset.geometry=JSON.stringify(e.data));
    </script><iframe style="width:393px;height:740px;border:0" src="fixture.html"></iframe></body>`);
  function run(target){
    const p=spawnSync(edge,['--headless=new','--disable-gpu','--disable-background-networking',
      '--force-device-scale-factor=1','--no-first-run','--user-data-dir='+path.join(dir,'profile'),
      '--virtual-time-budget=1300','--window-size=1180,930','--dump-dom',pathToFileURL(target).href],
      {encoding:'utf8',timeout:30000});
    assert.equal(p.status,0,p.error?.message||p.stderr);
    const attr=p.stdout.match(/<body[^>]* data-geometry="([^"]+)"/);
    assert.ok(attr,'Browser did not report geometry');
    return JSON.parse(attr[1].replaceAll('&quot;','"'));
  }
  const desktop=run(file),phone=run(mobile);
  console.log(JSON.stringify({desktop,phone}));
  assert.ok(desktop.overview.height<=desktop.overview.viewportHeight,'Desktop overview should fit without scrolling');
  for(const view of ['dates','judges']){
    assert.ok(desktop[view].height>desktop[view].viewportHeight,view+' should require scrolling');
    for(const key of ['x','sidebarX','resultsX','siteWidth','resultsWidth']) assert.equal(desktop[view][key],desktop.overview[key],view+' shifted '+key);
    assert.equal(phone[view].fullWidth,393);
    assert.ok(phone[view].noOverflow,view+' overflows on mobile');
  }
  assert.ok(phone.overview.noOverflow);
} finally {
  const resolved = fs.realpathSync(dir);
  assert.equal(path.dirname(resolved),fs.realpathSync(os.tmpdir()));
  assert.match(path.basename(resolved),/^dance-geometry-[a-z0-9]+$/i);
  fs.rmSync(resolved,{recursive:true,force:true,maxRetries:8,retryDelay:250});
}
