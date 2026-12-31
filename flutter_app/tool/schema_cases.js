// 用網頁版 data.js（PR 6）算出測試的期望值：node tool/schema_cases.js test/fixtures/schema_cases.json
const S = {}; const src=require('child_process').execSync(`git -C ${__dirname}/../.. show origin/claude/project-thread-zaskok:data.js`).toString();
const m={exports:{}}; new Function('module','window',src.replace("typeof window === 'undefined'","true"))(m,undefined);
const X=m.exports.StarwishSchema;
let seed=7; const rnd=()=>{seed=(seed*1103515245+12345)&0x7fffffff;return seed/0x7fffffff}; const ri=n=>Math.floor(rnd()*n);
const clone=x=>JSON.parse(JSON.stringify(x));
const orderCases=[],sortCases=[],applyCases=[],docIds=[];
for(let c=0;c<60;c++){const n=ri(9);const items=[];for(let i=0;i<n;i++)items.push({id:String(i),order:rnd()<.35?null:(ri(12)*(rnd()<.3?0.5:512))});
 orderCases.push({in:clone(items),out:clone(X.assignOrder(clone(items))).map(i=>i.order)});
 sortCases.push({in:clone(items),out:X.sortByOrder(clone(items)).map(i=>i.id)});}
orderCases.push((()=>{const it=[{id:'a',order:1},{id:'b',order:null},{id:'c',order:1.0000001}];return{in:clone(it),out:X.assignOrder(clone(it)).map(i=>i.order)}})());
const T=i=>`2026-12-31T00:00:0${i}.000Z`;
const app=require('child_process').execSync(`git -C ${__dirname}/../.. show origin/claude/project-thread-zaskok:app.js`).toString();
const migrate=new Function(app.slice(app.indexOf('function migrateTodo'),app.indexOf('function makeStarterTodos'))+';return migrateTodo')();
const base=(id,i)=>migrate({id,summary:'s'+ri(3),completed:rnd()<.3,priority:rnd()<.5?ri(9)+1:null,created:T(0),lastModified:T(i)});
for(let c=0;c<200;c++){const cloud=[],local=[],pending={};
 for(let i=0;i<4;i++){const id='t'+i;const hasC=rnd()<.7,hasL=rnd()<.7;
  if(hasC){const d=base(id,ri(9));const ch={all:T(ri(9))};if(rnd()<.5)ch.summary=T(ri(9));if(rnd()<.3)ch.completed=T(ri(9));cloud.push({...d,changedAt:ch});}
  if(hasL)local.push(base(id,ri(9)));
  const r=rnd();if(r<.25)pending[id]={at:T(ri(9)),rev:'r'+i,del:true};else if(r<.5)pending[id]={at:T(ri(9)),rev:'r'+i,fields:null};else if(r<.8)pending[id]={at:T(ri(9)),rev:'r'+i,fields:['summary','completed','priority'].filter(()=>rnd()<.6)};}
 const p=clone(pending);const out=X.applyPending(clone(cloud),clone(local),p,migrate);
 applyCases.push({cloud,local,pending,out:X.stable(out),pendingOut:X.stable(p)});}
const migrations=[{id:1,text:'x'},{id:'a',summary:'',text:'b',completed:true},{id:2,summary:'q',categories:['a',1,null],valarm:[{trigger:'-PT0M'},{x:1},null],priority:0,parentId:0,order:'5'},{id:'z',summary:'s',due:'',location:'l',exdate:['1'],percentComplete:40,status:'IN-PROCESS',visibility:'PUBLIC'}].map(i=>({in:{created:T(1),lastModified:T(1),...i},out:X.stable(migrate({created:T(1),lastModified:T(1),...i}))}));
for(const id of ['a/b','a%b','.','..','__x__','中文/%',5])docIds.push([id,X.docId(id)]);
require('fs').writeFileSync(process.argv[2] || `${__dirname}/../test/fixtures/schema_cases.json`,JSON.stringify({orderCases,sortCases,applyCases,migrations,docIds}));
