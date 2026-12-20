const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const script = fs.readFileSync('index.html', 'utf8').match(/<script>([\s\S]*)<\/script>/)[1];
const elements = new Map(), writes = [];
function element(id) {
  if (!elements.has(id)) elements.set(id, {id, dataset:{}, style:{}, value:'', innerHTML:'', children:[],
    addEventListener(){}, setAttribute(){}, appendChild(p){this.children.push(p)}, scrollIntoView(){}});
  return elements.get(id);
}
let rows = [];
const document = {getElementById:element, addEventListener(){}, querySelectorAll:()=>rows,
  createElement:()=>({innerHTML:''})};
const localStorage = {getItem:()=>null,setItem(){}};
let fail = false, missing = false, offline = false;
const sb = {auth:{onAuthStateChange(){}}, from(table){
  return {
    select(){return { order:async()=>({data:[]}), then:r=>r({data:[]}) }},
    update(payload){return {eq(key,id){writes.push({table,key,id,payload}); return {select(){return {maybeSingle:async()=>{
      if (offline) throw Error('offline'); return fail ? {error:{message:'failure'}}
        : {data:missing ? null : {id,scores:payload.scores}};
    }}}}}}},
    insert(payload){writes.push({table,payload}); return {select(){return {single:async()=>({data:{id:'3'}})}}}}
  }
}};
const ctx = vm.createContext({document, localStorage, console, sbStub:sb,
  window:{}, setTimeout, confirm:()=>true});
vm.runInContext(script.replace(/const sb = .*;/, 'const sb = sbStub;').replace(/if \(sb\) pull\(\);/, ''),ctx);
const run = s=>vm.runInContext(s,ctx);
const same = (v,expected)=>assert.deepEqual(JSON.parse(JSON.stringify(v)),expected);
const performance = {uid:'1',dog:'Гарольд',class:'Дети',date:'2026-12-19',scores:[{judge:'Тест',score:14},{judge:'Судья',score:16}]};
function setupRows(score) {rows = [{querySelector:c=>({value:c==='.f-j'?'Тест':score})},
  {querySelector:c=>({value:c==='.f-j'?'Судья':'16'})}];}
(async ()=>{
  run('data = '+JSON.stringify([performance,{...performance,uid:'2'}])+'; state = {dog:"Гарольд",view:"date",sel:{date:"2026-12-19",uid:"2"}}');
  assert.equal(run('viewDate().includes("15.00")'), true);
  assert.equal(run('resultCard(data[1], "").includes("Редактировать оценки")'),false);
  run('setOwnerSession({user:{app_metadata:{},user_metadata:{dance_score_owner:true}}})');
  assert.equal(run('canEditScores'), false);
  run('setOwnerSession({user:{app_metadata:{dance_score_owner:true}}})');
  assert.match(run('viewDate()'), /data-edit="2"/);
  run('openForm({uid:"2"})');
  assert.equal(element('f-dog').disabled, true);
  assert.match(element('f-judges').children.at(-1).innerHTML,/value="16"/);
  setupRows('31');
  await run('saveForm()');
  assert.equal(writes.length,0);
  setupRows('20,5');
  fail = true;
  await run('saveForm()');
  assert.equal(element('form').style.display, 'block');
  assert.equal(run('data[1].scores[0].score'),14);
  fail = false; missing = true;
  await run('saveForm()');
  assert.match(element('f-msg').textContent,/Правка не сохранена/);
  offline = true;
  await run('saveForm()');
  assert.match(element('f-msg').textContent,/offline/);
  assert.equal(run('data[1].scores[0].score'),14);
  offline = false; missing = false;
  await run('saveForm()');
  same(writes.at(-1),{table:'performances',key:'id',id:'2',payload:{scores:[{judge:'Тест',score:20.5},{judge:'Судья',score:16}]}});
  assert.equal(run('data.length'),2);
  assert.equal(run('data[0].scores[0].score'),14);
  assert.match(element('app').innerHTML,/18.25/);
  assert.equal(element('form').style.display,'none');
  run('openForm({uid:"2"}); closeForm()');
  assert.equal(writes.length,4);
  run('setOwnerSession(null); openForm({cls:"Дети",date:"2026-12-19"})');
  assert.equal(element('f-dog').disabled, false);
  await run('saveForm()');
  assert.equal(writes.at(-1).payload.dog, 'Гарольд');
  assert.equal(run('data.length'),3);
  console.log('PASS: permissions, UUID, prefilling, validation, network/RLS errors, successful update, cancellation and new insert');
})().catch(err=>{console.error(err);process.exitCode=1;});
