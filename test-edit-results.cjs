const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const script = fs.readFileSync('index.html', 'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
const perf = {uid:'1',dog:'Гарольд',class:'Дети',date:'2026-12-19',scores:[{judge:'Тест',score:14},{judge:'Судья',score:16}]};
const live = JSON.stringify([perf,{...perf,uid:'2'}]);
const cache = new Map([['dd_data_v1',live]]);
let rows = [], writes = [];
function start(){
  const nodes = new Map(), listeners = new Map();
  function element(id) {
    if (!nodes.has(id)) nodes.set(id,{style:{},value:'',children:[],innerHTML:'',addEventListener(){},
      scrollIntoView(){},appendChild(p){this.children.push(p)}});
    return nodes.get(id);
  }
  const sb = {auth:{onAuthStateChange(){}},from(table){return {
    update(){throw Error('Local edit must never update Supabase')},
    insert(payload){writes.push({table,payload}); return {select(){return {single:async()=>({data:{id:'3'}})}}}}
  }}};
  const ctx=vm.createContext({document:{getElementById:element,addEventListener:(name,f)=>listeners.set(name,f),querySelectorAll:()=>rows,
    createElement:()=>({innerHTML:''})},console,window:{},setTimeout,sbStub:sb,
    localStorage:{getItem:k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v)}});
  vm.runInContext(script.replace(/const sb = .*;/, 'const sb = sbStub;').replace(/if \(sb\) pull\(\);/, ''),ctx);
  return {element,run:s=>vm.runInContext(s,ctx),click(dataset){listeners.get('click')({target:{closest:s=>s==='button'?{dataset}:null}})}};
}
function scores(score) {rows=[{querySelector:c=>({value:c==='.f-j'?'Тест':score})},{querySelector:c=>({value:c==='.f-j'?'Судья':'16'})}];}
(async()=>{
  let t=start();
  t.run('state={dog:"Гарольд",view:"date",sel:{date:"2026-12-19",uid:"2"}}; render();');
  assert.match(t.run('viewDate()'), /data-edit="2"/);
  t.click({edit:'2'});
  assert.equal(t.element('results-panel').hidden,true);
  assert.equal(t.element('f-date').disabled,true);
  assert.match(t.element('f-judges').children.at(-1).innerHTML,/value="16"/);
  scores('31'); await t.run('saveForm()');
  assert.match(t.element('f-msg').textContent,/от 0 до 30/);
  assert.equal(t.run('perfTotal(data[1])'),15);
  t.run('closeForm()');
  assert.equal(t.element('results-panel').hidden,false);
  assert.match(t.element('app').innerHTML,/data-edit="2"/);
  assert.equal(t.run('perfTotal(data[1])'),15);
  t.click({edit:'2'}); scores('20,5'); await t.run('saveForm()');
  assert.match(t.element('app').innerHTML,/18.25/);
  assert.equal(t.element('results-panel').hidden,false);
  assert.match(t.element('app').innerHTML,/только в этом браузере/i);
  assert.equal(t.run('perfTotal(data[0])'),15);
  assert.equal(t.run('data[1].scores[0].score'),14);
  assert.equal(cache.get('dd_data_v1'),live);
  assert.equal(writes.length,0);
  t=start();
  assert.equal(t.run('perfTotal(data[1])'),18.25);
  t.click({resetScores:'2'});
  assert.equal(t.run('perfTotal(data[1])'),15);
  t=start();
  assert.equal(t.run('perfTotal(data[1])'),15);
  t.run('openForm({cls:"Дети",date:"2026-12-19"})');
  assert.equal(t.element('f-date').disabled,false);
  assert.equal(t.element('results-panel').hidden,false);
  await t.run('saveForm()');
  assert.equal(writes.length,1);
  assert.equal(writes[0].table,'performances');
  assert.equal(t.run('data.length'),3);
  assert.doesNotMatch(fs.readFileSync('index.html','utf8'),/owner-login|signInWithPassword/);
  console.log('PASS: no login, exact ID, validation/cancel, isolated local edits, reload/reset and unchanged new insert');
})().catch(err=>{console.error(err);process.exitCode=1;});