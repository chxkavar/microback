/* Full local application lifecycle through its DOM, with isolated transactional storage. */
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),M=require('./model.js'),P=require('./practice.js'),{JSDOM}=require('../test-deps.cjs')('jsdom');
const dom=new JSDOM('<div id="root"></div><div id="feedback"></div>',{runScripts:'outside-only',url:'http://127.0.0.1:4174/'}),w=dom.window,ctx=dom.getInternalVMContext(),rows=new Map(),copy=M.clone;let checks=0;const initial={id:'s',type:'session',profileId:'p',name:'Practice',description:'Original',status:'active',initialBalance:50000,datasetName:'Synthetic',datasetId:'d',datasetSettings:M.settings(),barCount:100,createdAt:'2026-11-11',updatedAt:'2026-11-11',revision:0,practiceMs:120000,state:{replay:{index:5},trades:[{pnl:50}],orders:[],position:null,drawings:[{k:'hl'}]},summary:{close:100}};
for(const r of [{id:'a',type:'account',email:'qa@example.test'},{id:'p',type:'profile',accountId:'a',name:'QA'},initial])rows.set(r.id,copy(r));let queue=Promise.resolve();const store={get:async id=>copy(rows.get(id)||null),put:async r=>rows.set(r.id,copy(r)),id:p=>p+'-'+Math.random().toString(36).slice(2),seed:async()=>{},list:async(type,p)=>copy([...rows.values()].filter(r=>(!type||r.type===type)&&(!p||r.profileId===p))),atomic:fn=>{const pending=queue.then(()=>{const r=fn(copy([...rows.values()]));for(const row of r.put||[])rows.set(row.id,copy(row));return r.value});queue=pending.catch(()=>{});return pending}};
w.scrollTo=()=>{};w.HTMLDialogElement.prototype.showModal=function(){this.open=true};w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'))};w.CalibrModel=M;w.CalibrPractice=P;w.CalibrStore=store;w.createCalibrLibrary=()=>({ADMIN:'chandradevp60@gmail.com',readable:(d,a)=>d?.profileId===a.profileId,ensureFolders:async()=>{},overview:async()=>({datasets:[]})});w.createCalibrLibraryUI=()=>({});w.createCalibrReports=()=>({render:async()=>{}});w.sessionStorage.setItem('calibr-account','a');w.sessionStorage.setItem('calibr-profile','p');vm.runInContext(fs.readFileSync('calibr/app.js','utf8'),ctx);
const tick=()=>new Promise(r=>setTimeout(r,5));async function until(fn){for(let n=0;n<100;n++){if(fn())return;await tick()}throw Error('Application did not reach the expected state.')}
function click(action){const button=w.document.querySelector('[data-action="'+action+'"]');assert.ok(button,action+' is available');button.click()}
async function confirm(action){click(action);await until(()=>w.document.querySelector('dialog'));w.document.querySelector('dialog form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await until(()=>!w.document.querySelector('dialog'));await until(()=>!w.CalibrApp.state.busy)}
async function submitFolder(action,field,value){
 click(action);
 await until(()=>w.document.querySelector('dialog form'));
 const form=w.document.querySelector('dialog form');
 form.elements.namedItem(field).value=value;
 form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
 await until(()=>!w.document.querySelector('dialog')&&!w.CalibrApp.state.busy);
}
function test(name,fn){fn();checks++;console.log('PASS',name)}
(async()=>{await until(()=>w.document.querySelector('.session-row'));
 await confirm('complete');test('Completing through Sessions keeps results and shows Review',()=>{assert.equal(rows.get('s').status,'completed');assert.equal(rows.get('s').state.trades[0].pnl,50);assert.match(w.document.querySelector('.session-actions').textContent,/Review/);assert.equal(w.document.querySelector('[data-action=reset]'),null)});
 await confirm('activate');test('Reactivation restores editing without resetting results',()=>{assert.equal(rows.get('s').status,'active');assert.equal(rows.get('s').practiceMs,120000);assert.ok(w.document.querySelector('[data-action=reset]'))});
 click('edit-session');await until(()=>w.document.querySelector('dialog'));const form=w.document.querySelector('dialog form');form.elements.name.value='Renamed practice';form.elements.description.value='A revised note';form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await until(()=>!w.document.querySelector('dialog'));await until(()=>!w.CalibrApp.state.busy);test('Editing changes metadata without changing the balance or replay',()=>{assert.equal(rows.get('s').name,'Renamed practice');assert.equal(rows.get('s').state.replay.index,5);assert.equal(rows.get('s').initialBalance,50000)});
 await confirm('delete-session');test('Deleting is recoverable and removes the session from the active list',()=>{assert.ok(rows.get('s').deletedAt);assert.equal(w.document.querySelector('.session-row'),null);assert.equal(rows.get('s').state.trades[0].pnl,50)});
 w.document.querySelector('[data-action=filter][data-id=deleted]').click();await until(()=>w.document.querySelector('[data-action=restore-session]'));click('restore-session');await until(()=>!rows.get('s').deletedAt);await until(()=>!w.CalibrApp.state.busy);w.document.querySelector('[data-action=filter][data-id=all]').click();await until(()=>w.document.querySelector('[data-action=reset]'));test('Recently deleted sessions can be restored with their full results',()=>{assert.equal(rows.get('s').name,'Renamed practice');assert.equal(rows.get('s').state.trades[0].pnl,50)});
 click('reset');await until(()=>w.document.querySelector('dialog'));w.document.querySelector('dialog [type=button]').click();await until(()=>!w.CalibrApp.state.busy);test('Cancelling reset preserves the entire saved state',()=>assert.equal(rows.get('s').state.trades[0].pnl,50));
 await confirm('reset');test('Confirmed reset clears results, drawings and practice time in the same session',()=>{const row=rows.get('s');assert.equal(row.id,'s');assert.equal(row.state,null);assert.equal(row.summary,null);assert.equal(row.practiceMs,0);assert.equal(row.initialBalance,50000);assert.equal(row.name,'Renamed practice');assert.equal(row.datasetId,'d')});

 const tab=id=>w.document.querySelector(`[data-action="filter"][data-id="${id}"]`);
 assert.equal(tab('deleted').nextElementSibling,tab('folders'));
 assert.equal(w.document.querySelector('.session-folders'),null);
 tab('folders').click();
 await until(()=>w.document.querySelector('.session-folders')&&!w.CalibrApp.state.busy);
 await submitFolder('new-session-folder','folderName','December practice');
 const folderId=rows.get('p').sessionFolders[0].id;
 test('Folders opens beside Recently deleted and creates a folder for the selected profile',()=>{
  assert.equal(w.document.querySelector('.session-row'),null);
  assert.equal(w.document.querySelector('.session-folder-option[aria-pressed=true]').dataset.id,folderId);
 });
 tab('all').click();
 await until(()=>w.document.querySelector('.session-row')&&!w.CalibrApp.state.busy);
 await confirm('complete');
 const completed=copy(rows.get('s'));
 await submitFolder('move-session','destination',folderId);
 tab('folders').click();
 await until(()=>w.document.querySelector('.session-folders .session-folder-controls')&&!w.CalibrApp.state.busy);
 test('A completed session can move into a folder without changing its saved record',()=>{
  assert.deepEqual(rows.get('s'),completed);
  assert.deepEqual(rows.get('p').sessionFolders[0].sessionIds,['s']);
  assert.match(w.document.querySelector('.session-folder-label').textContent,/December practice/);
 });
 await submitFolder('rename-session-folder','folderName','Winter practice');
 await confirm('remove-session-folder');
 test('Deleting a renamed folder moves its sessions to Unfiled and preserves their records',()=>{
  assert.deepEqual(rows.get('p').sessionFolders,[]);
  assert.equal(w.document.querySelector('.session-folder-option[aria-pressed=true]').dataset.id,'unfiled');
  assert.ok(w.document.querySelector('.session-row'));
  assert.deepEqual(rows.get('s'),completed);
 });
 tab('all').click();
 await until(()=>!w.document.querySelector('.session-folders')&&!w.CalibrApp.state.busy);
 await confirm('activate');
 click('new');await until(()=>w.document.querySelector('#new-session'));const create=w.document.querySelector('#new-session'),data={...M.sample(),id:null};w.CalibrApp.state.dataset=data;create.elements.name.value='Retry test';const originalAtomic=store.atomic;let attempts=0;store.atomic=async fn=>{if(++attempts===1)throw Error('Cloud connection timed out');return originalAtomic(fn)};create.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));create.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));await until(()=>!w.CalibrApp.state.starting);test('Failed session start keeps the form, re-enables retry and blocks duplicate submits',()=>{assert.equal(attempts,1);assert.equal(create.elements.name.value,'Retry test');assert.match(w.document.querySelector('#session-form-error').textContent,/timed out/);assert.equal(w.document.querySelector('#start-session').disabled,false)});store.atomic=originalAtomic;
 
 const originalRow=copy(rows.get('s'));rows.set('s',{...originalRow,datasetId:'missing-dataset',state:{trades:[{pnl:42}],replay:{index:12}}});rows.set('missing-dataset',{id:'missing-dataset',type:'dataset',profileId:'p',visibility:'session-only',sourceStorage:'browser',missingLocalFile:true,fileName:'original.csv',bars:{length:100}});store.restoreDataset=async()=>{throw Error('This CSV does not match the original file.')};const pendingOpen=w.CalibrApp.openSession('s');await until(()=>w.document.querySelector('dialog input[type=file]'));const input=w.document.querySelector('dialog input');Object.defineProperty(input,'files',{configurable:true,value:[{size:10,text:async()=>'wrong CSV'}]});input.dispatchEvent(new w.Event('change'));await until(()=>w.document.querySelector('dialog .form-error').textContent);test('Missing-file resume asks for the original CSV and keeps mismatches in the recovery dialog',()=>{assert.match(w.document.querySelector('dialog').textContent,/original.csv/);assert.match(w.document.querySelector('dialog .form-error').textContent,/does not match/);assert.equal(rows.get('s').state.replay.index,12);assert.equal(rows.get('s').state.trades[0].pnl,42)});w.document.querySelector('dialog [data-cancel]').click();await pendingOpen;test('Cancelling file recovery leaves the saved progress intact',()=>{assert.equal(w.document.querySelector('#workspace-frame'),null);assert.equal(rows.get('s').state.replay.index,12)});
 dom.window.close();console.log(checks+' application lifecycle checks passed.')})().catch(error=>{console.error(error);dom.window.close();process.exitCode=1});
