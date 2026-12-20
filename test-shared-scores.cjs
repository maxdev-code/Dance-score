const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const os=require('node:os');
const path=require('node:path');
const {execFile}=require('node:child_process');
const {promisify}=require('node:util');
const exec=promisify(execFile);
const edge=process.env.EDGE_PATH||'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const id='22222222-2222-4222-8222-222222222222';
const judgeName = "Тест: <A> & \"Б\" 'В'";
const original={id,dog:'Гарольд',class:'Мастер фристайл',date:'2026-12-12',scores:[{judge:judgeName,score:14}]};
const app=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
let overlay=null, writes=0, rejectWrite=false;
const fakeSupabase=`<script>
window.SUPABASE=location.search.includes('prototype=1') ? {url:'https://production.invalid',key:'prod'} : {url:location.origin,key:'fake',sharedPrototypeEdits:true};
window.SUPABASE_PROTOTYPE={url:location.origin,key:'fake'};
const read=async p=>{const r=await fetch(p);return r.json();};
window.supabase={createClient:(url)=>{if(url!==location.origin)throw Error('Prototype loaded the production config');return ({
 from(table){return {select(){
  if(table==='performances') return {order:()=>read('/performances')};
  if(table==='judges')return read('/judges');
  if(table==='dance_score_prototype_scores')return read('/overrides');
  throw Error('Unexpected read');
 }}},
 async rpc(method,payload){
  if(method!=='dance_score_set_prototype_scores')throw Error('Unexpected RPC');
  const r=await fetch('/rpc',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
  return r.json();
 }
});}};
localStorage.setItem('dd_local_score_edits_v1', JSON.stringify([['___ID___',[{judge:'Локальный судья',score:4}]]]));
</script>`.replace('___ID___',id);
const uiTest=`<script>
(async()=>{
 const phase=new URLSearchParams(location.search).get('phase');
 const judgeName=${JSON.stringify(judgeName)};
 await new Promise((resolve,reject)=>{
  const timer=setInterval(()=>{
   if(sharedState==='ready'&&data.length){clearInterval(timer);resolve();}
  },20);
  setTimeout(()=>{clearInterval(timer);reject(Error('Data did not load'));},4000);
 });
 const $=s=>document.querySelector(s), click=s=>$(s).click();
 const expect=(v,msg)=>{if(!v)throw Error(msg);};
 click('[data-dog="Гарольд"]');click('[data-view="date"]');click('[data-date]');click('[data-result]');
 const ball=()=>$('#app .avg b').textContent;
 if(phase==='write'){
  expect(ball()==='14.00','Local edits must not be imported');
  click('[data-edit]'); expect($('#f-date').disabled,'Canonical metadata is editable');
  $('.f-s').value='20,5';await saveForm();
  expect(ball()==='20.50','New shared score not displayed');
  expect($('#app').textContent.includes('Общие тестовые оценки'),'Score source is not shown');
 }else if(phase==='read'){
  expect(ball()==='20.50','Second profile did not receive shared score');
  expect($('#app li').textContent.includes(judgeName)&&!$('#app li a'),'Judge punctuation was not rendered as plain text in results');
  click('[data-edit]');
  expect($('.f-j').value===judgeName&&$('.f-j').selectedOptions[0].textContent===judgeName,'Judge punctuation was not preserved in the form');
  click('#f-cancel');
  click('[data-dog="Гарольд"]');click('[data-view="judge"]');
  expect($('[data-judge]').dataset.judge===judgeName&&$('[data-judge]').textContent.includes(judgeName)&&!$('[data-judge] a'),'Judge filter did not quote the attribute safely');
  click('[data-judge]');expect($('#app h3').textContent===judgeName,'Judge detail heading did not preserve punctuation');
  click('[data-dog="Гарольд"]');click('[data-view="date"]');click('[data-date]');click('[data-result]');
  expect(confirm('check')===true,'Missing test consent');
  click('[data-reset-scores]');
  const start=Date.now();
  while(ball()!=='14.00'&&Date.now()-start<2000)await new Promise(r=>setTimeout(r,20));
  expect(ball()==='14.00','Reset did not restore original');
 }else if(phase==='reject'){
  expect(ball()==='14.00','Canonical score missing');
  click('[data-edit]');$('.f-s').value='21';await saveForm();
  expect($('#form').style.display==='block'&&$('#f-msg').textContent.includes('Не удалось'),'Rejected write closed the form');
 }else expect(ball()==='14.00','First profile did not receive reset');
 document.body.dataset.test='PASS';
})().catch(err=>document.body.dataset.test=err.message);
</script>`;
function respond(res,value){res.writeHead(200,{'Content-Type':'application/json'});res.end(JSON.stringify(value));}
const server=http.createServer(async(req,res)=>{
  const p=new URL(req.url,'http://127.0.0.1').pathname;
  if(p==='/performances')return respond(res,{data:[original]});
  if(p==='/judges')return respond(res,{data:[]});
  if(p==='/overrides')return respond(res,{data:overlay?[{performance_id:id,scores:overlay}]:[]});
  if(p==='/rpc'&&req.method==='POST'){
    let raw='';for await(const chunk of req)raw+=chunk;
    const {p_performance_id,p_scores}=JSON.parse(raw);
    assert.equal(p_performance_id,id);
    if(rejectWrite)return respond(res,{error:{message:'unavailable'}});
    if(p_scores!==null)assert.deepEqual(p_scores,[{judge:judgeName,score:20.5}]);
    overlay=p_scores;writes++;
    return respond(res,{error:null});
  }
  if(p!=='/'){res.writeHead(404);res.end();return;}
  const body=app.replace(/<script src="[^"]+"><\/script>\s*<script src="config.js"><\/script>/,fakeSupabase)
    .replace('</body>','<script>window.confirm=()=>true;</script>'+uiTest+'</body>');
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(body);
});
(async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dance-shared-test-'));
  try{
    await new Promise(r=>server.listen(0,'127.0.0.1',r));
    const base='http://127.0.0.1:'+server.address().port;
    async function run(phase,profile,stage=false){
      const {stdout}=await exec(edge,['--headless=new','--disable-gpu','--disable-background-networking',
        '--no-first-run','--user-data-dir='+path.join(dir,profile),'--virtual-time-budget=7000','--dump-dom',base+'/?'+(stage?'prototype=1&':'')+'phase='+phase],
        {timeout:30000,maxBuffer:2e6});
      assert.match(stdout,/<body data-test="PASS"/,phase+': '+stdout.match(/<body[^>]*>/)?.[0]);
    }
    await run('write','browser-a');
    await run('read','browser-b');
    await run('after-reset','browser-a');
    await run('write','stage-a',true);
    await run('read','stage-b',true);
    rejectWrite=true;
    await run('reject','browser-b');
    assert.equal(writes,4);
    assert.equal(overlay,null);
    assert.deepEqual(original.scores,[{judge:judgeName,score:14}]);
    console.log('PASS: independent Edge profiles share scores and reset without changing originals; failed writes keep editor open');
  } finally {
    server.close();
    const resolved=fs.realpathSync(dir);
    assert.equal(path.dirname(resolved),fs.realpathSync(os.tmpdir()));
    assert.match(path.basename(resolved),/^dance-shared-test-[a-z0-9]+$/i);
    fs.rmSync(resolved,{recursive:true,force:true,maxRetries:8,retryDelay:250});
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
