'use strict';
const workspace=document.querySelector('#crm-workspace'),settings=document.querySelector('#password-setup');
let page='overview';
const titles={overview:'Overview',contacts:'Contacts',inbox:'Messaging inbox',pipeline:'Opportunities',tasks:'Follow-ups',teamtasks:'Tasks',projects:'Projects',onboarding:'Client onboarding',billing:'Proposals & invoices',search:'SEO & GEO',portal:'Client portal',finance:'Finance',inquiries:'Website inquiries',automation:'Automations',settings:'Settings',add:'Add prospect'};
function overview(){refreshTotals();const p=document.querySelector('#overview-pipeline'),d=document.querySelector('#overview-due');p.replaceChildren(element('h2','Opportunity pipeline'));d.replaceChildren(element('h2','Due follow-ups'));const max=Math.max(1,...pipelineStages.map(s=>prospectsCache.filter(x=>x.stage===s).length));for(const stage of pipelineStages){const n=prospectsCache.filter(x=>x.stage===stage).length,r=element('div',''),track=element('div',''),fill=element('div','');r.className='pipeline-meter';track.className='pipeline-track';fill.className='pipeline-fill';fill.style.width=(100*n/max)+'%';track.append(fill);r.append(element('span',stage),track,element('span',n));p.append(r);}const due=prospectsCache.filter(x=>!closedStage(x.stage)&&x.next_follow_up&&x.next_follow_up<=dateToday());if(!due.length)d.append(element('p','No due follow-ups among loaded prospects.'));for(const x of due.slice(0,10))d.append(element('p',x.business+' · '+x.next_follow_up));const b=element('button','View follow-ups');b.className='btn btn-ghost';b.onclick=()=>showPage('tasks');d.append(b);}
function showPage(next){if(workspace.hidden||!token||recovery)return;page=next;document.querySelector('#page-title').textContent=titles[next];const tracker=['contacts','pipeline','tasks'].includes(next);for(const el of workspace.querySelectorAll('[data-panel]'))el.hidden=el.dataset.panel!==(tracker?'tracker':next);document.querySelector('.crm-panels').hidden=!['add','automation'].includes(next);if(next!=='settings')settings.reset();settings.hidden=next!=='settings';if(next==='settings')document.querySelector('#settings-panel').append(settings);for(const b of workspace.querySelectorAll('.crm-nav button')){if(b.dataset.page===next)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}if(tracker){document.querySelector('#prospect-view').value=next==='pipeline'?'kanban':'table';document.querySelector('#prospect-filter').value=next==='tasks'?'due':'all';renderProspects();}if(next==='overview')overview();if(next==='teamtasks')loadAgencyTasks();if(next==='search')loadSearchChecks();if(next==='inbox')loadInbox();if(next==='portal')loadPortalAdmin();if(next==='finance')loadFinance();if(['projects','onboarding','billing'].includes(next))loadDelivery(next);window.scrollTo(0,0);}
workspace.querySelectorAll('[data-page]').forEach(b=>b.addEventListener('click',()=>showPage(b.dataset.page)));
new MutationObserver(()=>{if(workspace.hidden){document.querySelector('#recovery-slot').append(settings);page='overview';document.querySelector('#overview-totals').replaceChildren();document.querySelectorAll('.delivery-content').forEach(x=>x.replaceChildren());document.querySelector('#agency-task-content').replaceChildren();document.querySelector('#overview-pipeline').replaceChildren();document.querySelector('#overview-due').replaceChildren();}else showPage(page);}).observe(workspace,{attributes:true,attributeFilter:['hidden']});
new MutationObserver(()=>{if(!workspace.hidden&&page==='overview')overview();}).observe(document.querySelector('#crm-stats'),{childList:true});
new MutationObserver(()=>{if(!workspace.hidden&&!recovery&&page!=='settings'&&!settings.hidden)settings.hidden=true;}).observe(settings,{attributes:true,attributeFilter:['hidden']});

let taskRequest=0;
async function loadAgencyTasks(){
 const root=document.querySelector('#agency-task-content'),seq=++taskRequest;
 root.textContent='Loading tasks…';
 try{
 const [rows,me,members]=await Promise.all([api('/rest/v1/agency_tasks?select=*&order=due_date.asc,id.asc&limit=500'),api('/auth/v1/user'),api('/rest/v1/founder_directory?select=user_id,display_name&order=display_name')]);
 if(seq!==taskRequest||workspace.hidden||page!=='teamtasks')return;
 root.replaceChildren();
 const priorities=['Low','Medium','High','Urgent'],statuses=['To do','In progress','Completed'];
 function selectIds(label,key,options,value){const l=element('label',label),s=document.createElement('select');s.name=key;for(const [id,name] of options){const o=element('option',name);o.value=id;s.append(o);}if(value&&!options.some(x=>x[0]===value)){const o=element('option','Existing linked record');o.value=value;s.append(o);}s.value=value||'';l.append(s);return l;}
 function taskForm(t){const f=element('form','');f.className='agency-task-form';const title=field('title',t?.title||'','text',180);title.querySelector('input').required=true;const due=field('due_date',t?.due_date||dateToday(),'date');due.querySelector('input').required=true;
 f.append(title,field('description',t?.description||'','textarea',4000),selectIds('Assigned founder','owner_id',[['','Unassigned'],...members.map(m=>[m.user_id,m.display_name])],t?t.owner_id:me.id),selectIds('Linked prospect','prospect_id',[['','None'],...prospectsCache.map(p=>[p.id,p.business])],t?.prospect_id),due,optionSelect('priority',priorities,t?.priority||'Medium'),optionSelect('status',statuses,t?.status||'To do'));
 const b=element('button',t?'Save task':'Create task');b.type='submit';b.className='btn btn-primary';f.append(b);
 f.onsubmit=async e=>{e.preventDefault();if(!token||recovery)return;const d=Object.fromEntries(new FormData(f));d.title=d.title.trim();if(!d.title)return;d.owner_id=d.owner_id||null;d.prospect_id=d.prospect_id||null;b.disabled=true;try{const result=await api('/rest/v1/agency_tasks'+(t?'?id=eq.'+encodeURIComponent(t.id)+'&select=id':'?select=id'),{method:t?'PATCH':'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(d)});if(result?.length!==1)throw Error('Not saved');message('Task saved.');if(page==='teamtasks'&&!workspace.hidden)await loadAgencyTasks();}catch{message('Unable to save task.');}finally{b.disabled=false;}};return f;}
 const add=element('details','');add.append(element('summary','+ Create task'),taskForm(null));root.append(add);
 const filter=selectIds('Show','task_filter',[['all','Team tasks'],['mine','My tasks'],['due','Due / overdue'],['completed','Completed']],'all');const results=element('div','');root.append(filter,results);
 function render(){results.replaceChildren();const v=filter.querySelector('select').value;const visible=rows.filter(t=>v==='mine'?t.owner_id===me.id:v==='due'?t.status!=='Completed'&&t.due_date<=dateToday():v==='completed'?t.status==='Completed':true);results.append(element('p',visible.length+' tasks shown (up to 500 loaded).'));for(const t of visible){const a=element('article','');a.append(element('h3',t.title),element('p',t.priority+' · '+t.status+' · Due '+t.due_date+(t.status!=='Completed'&&t.due_date<dateToday()?' · OVERDUE':'')),element('p',members.find(m=>m.user_id===t.owner_id)?.display_name||'Unassigned / unavailable'));if(t.completed_at)a.append(element('p','Completed '+new Date(t.completed_at).toLocaleString('en-PH',{timeZone:'Asia/Manila'})));const edit=element('details','');edit.append(element('summary','Edit task'),taskForm(t));a.append(edit);results.append(a);}}
 filter.querySelector('select').onchange=render;render();
 }catch{if(seq===taskRequest&&!workspace.hidden)root.textContent='Unable to load tasks. Reopen Tasks to retry.';}
}

let deliverySeq=0;
async function loadDelivery(mode){
 const root=document.querySelector('#delivery-'+mode),seq=++deliverySeq;
 root.textContent='Loading…';
 const tables={projects:'agency_projects',onboarding:'agency_onboarding',billing:'agency_billing'};
 const table=tables[mode];
 try{
 const [projects,rows,members]=await Promise.all([api('/rest/v1/agency_projects?select=id,title,client_name&order=title&limit=500'),api('/rest/v1/'+table+'?select=*&order=created_at.desc&limit=500'),api('/rest/v1/founder_directory?select=user_id,display_name')]);
 if(seq!==deliverySeq||workspace.hidden||page!==mode)return;
 root.replaceChildren();
 function pick(label,key,opts,value,required=false){const l=element('label',label),s=document.createElement('select');s.name=key;s.required=required;for(const [id,name] of opts){const o=element('option',name);o.value=id;s.append(o);}if(value&&!opts.some(x=>x[0]===value)){const o=element('option','Existing record');o.value=value;s.append(o);}s.value=value||'';l.append(s);return l;}
 function formFor(t){const f=element('form','');f.className='agency-task-form';
 const input=(key,value,type='text',max=180,required=false)=>{const l=field(key,value??'',type,max);if(required)l.querySelector('input,textarea').required=true;return l;};
 if(mode==='projects'){f.append(input('title',t?.title,'text',180,true),input('client_name',t?.client_name,'text',180,true),pick('Founder','owner_id',[['','Unassigned'],...members.map(m=>[m.user_id,m.display_name])],t?.owner_id),pick('Prospect','prospect_id',[['','None'],...prospectsCache.map(p=>[p.id,p.business])],t?.prospect_id),optionSelect('status',['Planning','In progress','Client review','Delivered','On hold','Cancelled'],t?.status||'Planning'),input('due_date',t?.due_date,'date'),input('scope',t?.scope,'textarea',4000));}
 else {f.append(pick('Project','project_id',[['','Choose project'],...projects.map(p=>[p.id,p.title+' · '+p.client_name])],t?.project_id,true));
 if(mode==='onboarding')f.append(input('title',t?.title,'text',180,true),optionSelect('status',['Pending','Received','Approved','Not applicable'],t?.status||'Pending'),input('notes',t?.notes,'textarea',4000));
 else {const kind=optionSelect('kind',['Proposal','Invoice'],t?.kind||'Proposal'),status=optionSelect('status',['Draft','Sent','Accepted','Declined','Paid','Void'],t?.status||'Draft');const sync=()=>{const k=kind.querySelector('select').value,s=status.querySelector('select');const allowed=k==='Proposal'?['Draft','Sent','Accepted','Declined']:['Draft','Sent','Paid','Void'];for(const o of s.options)o.disabled=!allowed.includes(o.value);if(!allowed.includes(s.value))s.value='Draft';};kind.querySelector('select').onchange=sync;f.append(input('reference',t?.reference,'text',80,true),kind,input('amount',t?.amount,'number',180,true),optionSelect('currency',['USD','PHP'],t?.currency||'USD'),status,input('due_date',t?.due_date,'date'),input('notes',t?.notes,'textarea',4000));f.elements.amount.min='0';f.elements.amount.step='0.01';sync();}}
 const b=element('button',t?'Save changes':'Create record');b.type='submit';b.className='btn btn-primary';f.append(b);f.onsubmit=async e=>{e.preventDefault();if(!token||recovery)return;const d=Object.fromEntries(new FormData(f));for(const k of ['owner_id','prospect_id','due_date'])if(k in d)d[k]=d[k]||null;if('amount'in d)d.amount=Number(d.amount);b.disabled=true;try{const res=await api('/rest/v1/'+table+(t?'?id=eq.'+encodeURIComponent(t.id)+'&select=id':'?select=id'),{method:t?'PATCH':'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(d)});if(res?.length!==1)throw Error('Not saved');message('Record saved.');if(page===mode&&!workspace.hidden)loadDelivery(mode);}catch{message('Unable to save. Check required fields and unique reference.');}finally{b.disabled=false;}};return f;}
 const add=element('details','');add.append(element('summary','+ Create '+(mode==='projects'?'project':mode==='onboarding'?'checklist item':'proposal or invoice record')),formFor(null));root.append(add,element('p',rows.length+' records shown (up to 500).'));
 for(const t of rows){const a=element('article','');a.append(element('h3',t.title||t.reference),element('p',[t.client_name||projects.find(p=>p.id===t.project_id)?.title,t.kind,t.status,t.amount==null?'':t.currency+' '+t.amount,t.due_date?'Due '+t.due_date:''].filter(Boolean).join(' · ')));const edit=element('details','');edit.append(element('summary','Edit record'),formFor(t));a.append(edit);if(mode==='billing'){const print=element('button','Print / save PDF');print.type='button';print.className='btn btn-ghost';print.onclick=()=>printBilling(t,projects.find(p=>p.id===t.project_id));a.append(print);}root.append(a);}
 }catch{if(seq===deliverySeq&&!workspace.hidden)root.textContent='Unable to load records. Reopen this page to retry.';}
}

document.querySelector('#export-business-data').addEventListener('click',async()=>{
 if(!token||recovery||workspace.hidden)return;
 if(!confirm('Download confidential business records to this device? Store the file securely.'))return;
 const button=document.querySelector('#export-business-data'),generation=epoch;button.disabled=true;
 const tables=['leads','prospects','founder_directory','prospect_activity','prospect_communications','agency_tasks','agency_projects','agency_onboarding','agency_billing','agency_expenses','client_portal_updates','agency_search_checks'];
 try{
 const data={format:'threestack-business-export-v1',exported_at:new Date().toISOString(),tables:{}};
 for(const table of tables){
 const key=table==='founder_directory'?'user_id':'id';let cursor=null;const rows=[];
 while(true){
 if(generation!==epoch||!token)throw Error('Session changed');
 const batch=await api('/rest/v1/'+table+'?select=*&order='+key+'.asc&limit=500'+(cursor?'&'+key+'=gt.'+encodeURIComponent(cursor):''));
 if(!Array.isArray(batch))throw Error('Invalid export response');
 if(!batch.length)break;
 const next=batch[batch.length-1][key];if(!next||next===cursor)throw Error('Pagination failed');
 rows.push(...batch);cursor=next;
 if(rows.length>100000)throw Error('Export safety limit reached');
 }
 data.tables[table]=rows;
 message('Exported '+table+' ('+rows.length+' records)…');
 }
 if(generation!==epoch||!token)throw Error('Session changed');
 const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='threestack-business-'+dateToday()+'.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);message('Business export prepared. Keep the downloaded file confidential.');
 }catch{if(generation===epoch)message('Export failed. No partial file was downloaded.');}finally{button.disabled=false;}
});

let totalsSeq=0;
async function refreshTotals(){
 const root=document.querySelector('#overview-totals'),seq=++totalsSeq,generation=epoch;
 root.textContent='Loading database totals…';
 const today=dateToday();
 const queries=[['All prospects','prospects',''],['Won prospects','prospects','&stage=eq.Won'],['Due prospect follow-ups','prospects','&stage=not.in.(Won,Lost,Do%20not%20contact)&next_follow_up=lte.'+today],['Website inquiries','leads',''],['Open tasks','agency_tasks','&status=neq.Completed'],['Overdue tasks','agency_tasks','&status=neq.Completed&due_date=lt.'+today],['Active projects','agency_projects','&status=not.in.(Delivered,Cancelled)'],['Pending onboarding','agency_onboarding','&status=eq.Pending'],['Unpaid sent invoices','agency_billing','&kind=eq.Invoice&status=eq.Sent']];
 async function count(table,filter){
 if(session&&session.expires_at*1000-Date.now()<90000)await refresh();
 if(generation!==epoch||!token)throw Error('Session changed');
 const res=await fetch(cfg.url+'/rest/v1/'+table+'?select=id'+filter,{method:'HEAD',headers:{apikey:cfg.key,Authorization:'Bearer '+token,Prefer:'count=exact',Range:'0-0'},cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!res.ok||generation!==epoch)throw Error('Count unavailable');
 const m=(res.headers.get('content-range')||'').match(/\/(\d+)$/);if(!m)throw Error('Missing exact count');return Number(m[1]);
 }
 const results=await Promise.allSettled(queries.map(q=>count(q[1],q[2])));
 if(seq!==totalsSeq||generation!==epoch||workspace.hidden||page!=='overview')return;
 root.replaceChildren(element('h2','Database totals'));
 const grid=element('div','');grid.className='crm-stats';for(let i=0;i<queries.length;i++){const a=element('article','');a.append(element('h3',results[i].status==='fulfilled'?String(results[i].value):'Unavailable'),element('p',queries[i][0]));grid.append(a);}root.append(grid,element('p','Exact counts at refresh time. Pipeline and follow-up previews below use loaded records.'));
 const b=element('button','Refresh totals');b.type='button';b.className='btn btn-ghost';b.onclick=refreshTotals;root.append(b);
}

let financeSeq=0;
async function loadFinance(){
 const root=document.querySelector('#finance-content'),seq=++financeSeq;
 root.textContent='Loading finance…';
 try{
 const [totals,rows]=await Promise.all([api('/rest/v1/rpc/agency_finance_totals',{method:'POST',body:'{}'}),api('/rest/v1/agency_expenses?select=*&order=expense_date.desc,id.asc&limit=500')]);
 if(seq!==financeSeq||workspace.hidden||page!=='finance')return;
 root.replaceChildren(element('p','All-time recorded amounts. Paid invoices less paid expenses; not a bank balance or tax report.'));
 for(const t of totals){const a=element('article','');a.append(element('h3',t.currency),element('p','Recorded revenue: '+t.revenue+' · Outstanding: '+t.outstanding),element('p','Paid expenses: '+t.expenses+' · Net recorded cash: '+t.net));root.append(a);}
 function expenseForm(t){const f=element('form','');f.className='agency-task-form';f.append(field('title',t?.title||'','text',180),field('amount',t?.amount??'','number'),optionSelect('currency',['PHP','USD'],t?.currency||'PHP'),field('expense_date',t?.expense_date||dateToday(),'date'),optionSelect('category',['Software','Marketing','Hosting','Contractors','Operations','Other'],t?.category||'Operations'),optionSelect('status',['Paid','Planned','Void'],t?.status||'Paid'),field('notes',t?.notes||'','textarea',4000));for(const k of ['title','amount','expense_date'])f.elements[k].required=true;f.elements.amount.min='0.01';f.elements.amount.step='0.01';const b=element('button',t?'Save expense':'Record expense');b.type='submit';b.className='btn btn-primary';f.append(b);f.onsubmit=async e=>{e.preventDefault();if(!token||recovery||workspace.hidden)return;const d=Object.fromEntries(new FormData(f));d.amount=Number(d.amount);b.disabled=true;try{const r=await api('/rest/v1/agency_expenses'+(t?'?id=eq.'+encodeURIComponent(t.id)+'&select=id':'?select=id'),{method:t?'PATCH':'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(d)});if(r?.length!==1)throw Error('Not saved');message('Expense saved.');if(page==='finance'&&!workspace.hidden)loadFinance();}catch{message('Unable to save expense.');}finally{b.disabled=false;}};return f;}
 const add=element('details','');add.append(element('summary','+ Record expense'),expenseForm(null));root.append(add,element('p',rows.length+' expenses shown (latest 500).'));
 for(const t of rows){const a=element('article',''),d=element('details','');a.append(element('h3',t.title),element('p',[t.expense_date,t.currency+' '+t.amount,t.category,t.status].join(' · ')));d.append(element('summary','Edit expense'),expenseForm(t));a.append(d);root.append(a);}
 }catch{if(seq===financeSeq&&!workspace.hidden)root.textContent='Unable to load finance. Reopen Finance to retry.';}
}

function printBilling(t,p){
 if(!token||recovery||workspace.hidden||page!=='billing')return;
 const win=window.open('','_blank');if(!win){message('Allow popups to print the document.');return;}
 win.opener=null;const doc=win.document;doc.title='ThreeStack '+t.kind+' '+t.reference;
 const style=doc.createElement('style');style.textContent='body{font:15px system-ui;color:#182332;max-width:760px;margin:48px auto;padding:24px}h1{font-size:36px}h2{font-size:24px}p{white-space:pre-wrap;overflow-wrap:anywhere}header{border-bottom:2px solid #182332;padding-bottom:20px}section{margin:30px 0}button{padding:10px 18px}@media print{button{display:none}body{margin:0;padding:12mm}}';doc.head.append(style);
 const add=(parent,tag,value)=>{const n=doc.createElement(tag);n.textContent=value;parent.append(n);return n;};
 const header=doc.createElement('header');doc.body.append(header);add(header,'h1','ThreeStack');add(header,'p','Website development & digital services');add(header,'p','threestack344@gmail.com');
 const section=doc.createElement('section');doc.body.append(section);add(section,'h2',t.kind+' · '+t.reference);add(section,'p','Status: '+t.status);add(section,'p','Prepared for: '+(p?.client_name||'Client not available'));add(section,'p','Project: '+(p?.title||'Project not available'));add(section,'p','Amount: '+t.currency+' '+Number(t.amount).toFixed(2));if(t.due_date)add(section,'p','Due date: '+t.due_date);add(section,'p','Prepared on: '+dateToday());add(section,'h3','Client-facing details');const notes=doc.createElement('textarea');notes.placeholder='Enter scope, terms or payment instructions intended for the client. Internal CRM notes are not included.';notes.style.cssText='width:100%;min-height:120px';section.append(notes);const output=add(section,'p','');output.hidden=true;add(section,'p',t.kind==='Invoice'?'Commercial billing statement — not an official tax invoice.':'Proposal subject to agreed scope and terms.');const b=add(doc.body,'button','Print / Save as PDF');b.onclick=()=>{output.textContent=notes.value;output.hidden=false;notes.hidden=true;win.print();notes.hidden=false;output.hidden=true;};
}

let portalSeq=0;
async function loadPortalAdmin(){
 const root=document.querySelector('#portal-content'),seq=++portalSeq,gen=epoch;root.replaceChildren(element('p','Loading shared updates…'));
 const current=()=>seq===portalSeq&&gen===epoch&&page==='portal'&&!workspace.hidden&&token&&!recovery;
 try{const rows=await api('/rest/v1/client_portal_updates?select=*&order=created_at.desc&limit=500');if(!current())return;root.replaceChildren(element('p','Create client accounts in Supabase first. Copy the exact Authentication user UUID. Only published updates are visible to that account.'));
 const formFor=(r)=>{const f=document.createElement('form');const fields={};for(const [key,label,type] of [['client_user_id','Client authentication UUID','text'],['project_title','Client-facing project title','text'],['milestone','Milestone','text'],['progress','Progress (0–100)','number'],['client_message','Client-facing update','textarea'],['due_date','Target date','date'],['published','Publish to client','checkbox']]){if(r&&key==='client_user_id')continue;const l=element('label',label),n=document.createElement(type==='textarea'?'textarea':'input');if(type!=='textarea')n.type=type;if(type==='checkbox')n.checked=!!r?.[key];else n.value=r?.[key]??(key==='progress'?0:'');if(['client_user_id','project_title','milestone','progress'].includes(key))n.required=true;if(key==='progress'){n.min=0;n.max=100;n.step=1;}if(key==='client_message')n.maxLength=4000;if(['project_title','milestone'].includes(key))n.maxLength=180;l.append(n);f.append(l);fields[key]=n;}
 const b=element('button',r?'Save update':'Create update');b.type='submit';b.className='btn';f.append(b);f.onsubmit=async e=>{e.preventDefault();if(!current())return;const body={};for(const [k,n] of Object.entries(fields))body[k]=n.type==='checkbox'?n.checked:k==='progress'?Number(n.value):k==='due_date'?n.value||null:n.value.trim();if(body.published&&!confirm('Publish this client-facing information to the specified account?'))return;b.disabled=true;try{const saved=await api('/rest/v1/client_portal_updates'+(r?'?id=eq.'+r.id:''),{method:r?'PATCH':'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(body)});if(!Array.isArray(saved)||saved.length!==1)throw Error('Not saved');if(current())loadPortalAdmin();}catch(e){if(current())message('Unable to save client update. Verify the account UUID and fields.');}finally{b.disabled=false;}};return f;};
 root.append(formFor(null));for(const r of rows){const a=element('article','');a.append(element('h3',r.project_title+' · '+r.milestone),element('p',r.client_user_id+' · '+r.progress+'% · '+(r.published?'Published':'Draft')));const d=element('details','');d.append(element('summary','Edit / unpublish'),formFor(r));a.append(d);root.append(a);}
 }catch(e){if(current())root.replaceChildren(element('p','Unable to load portal updates.'));}
}

let searchSeq=0;
async function loadSearchChecks(){
 const root=document.querySelector('#search-content'),seq=++searchSeq,gen=epoch;const current=()=>seq===searchSeq&&gen===epoch&&page==='search'&&!workspace.hidden&&token&&!recovery;
 root.replaceChildren(element('p','Loading audits…'));
 try{const rows=await api('/rest/v1/agency_search_checks?select=*&order=checked_on.desc,id.asc&limit=500');if(!current())return;root.replaceChildren(element('p','Manual audit records — not live search analytics. Record evidence before marking a check Verified.'));
 const stats=element('p',rows.length+' loaded checks · '+rows.filter(r=>r.status==='Verified').length+' verified · '+rows.filter(r=>r.status==='To do'||r.status==='In progress').length+' open');root.append(stats);
 const types=['Technical SEO','On-page SEO','Local SEO','Content','GEO visibility','Search performance'],states=['To do','In progress','Verified','Not applicable'];
 function formFor(r){const f=document.createElement('form'),fields={};for(const [k,label,type,options] of [['website','Website HTTPS URL','url'],['check_type','Category','select',types],['title','Audit check','text'],['checked_on','Check date','date'],['status','Status','select',states],['evidence','Evidence / measured results','textarea'],['next_action','Next action','textarea']]){const l=element('label',label),n=document.createElement(type==='select'?'select':type==='textarea'?'textarea':'input');if(options){for(const v of options){const o=element('option',v);o.value=v;n.append(o);}}else if(type!=='textarea')n.type=type;n.value=r?.[k]??(k==='website'?'https://threestack-website.echanocedrick.workers.dev/':k==='checked_on'?dateToday():options?options[0]:'');n.required=['website','title','checked_on'].includes(k);if(k==='website')n.maxLength=600;if(k==='title')n.maxLength=180;if(type==='textarea')n.maxLength=4000;l.append(n);f.append(l);fields[k]=n;}const b=element('button',r?'Save check':'Add audit check');b.type='submit';b.className='btn';f.append(b);f.onsubmit=async e=>{e.preventDefault();if(!current())return;const body=Object.fromEntries(Object.entries(fields).map(([k,n])=>[k,n.value.trim()]));if(!body.website.startsWith('https://')||body.status==='Verified'&&!body.evidence){message('Use an HTTPS URL and provide evidence for verified checks.');return;}b.disabled=true;try{const saved=await api('/rest/v1/agency_search_checks'+(r?'?id=eq.'+r.id:''),{method:r?'PATCH':'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(body)});if(!Array.isArray(saved)||saved.length!==1)throw Error('Not saved');if(current())loadSearchChecks();}catch{if(current())message('Unable to save audit check.');}finally{b.disabled=false;}};return f;}
 root.append(formFor(null));const filter=document.createElement('select');for(const v of ['All categories',...types]){const o=element('option',v);o.value=v;filter.append(o);}filter.setAttribute('aria-label','Filter audit category');root.append(filter);const list=element('div','');root.append(list);function render(){list.replaceChildren();for(const r of rows.filter(r=>filter.value==='All categories'||r.check_type===filter.value)){const a=element('article','');a.append(element('h3',r.title),element('p',r.website+' · '+r.check_type+' · '+r.status+' · '+r.checked_on));const d=element('details','');d.append(element('summary','Evidence and next action'),formFor(r));a.append(d);list.append(a);}if(!list.children.length)list.append(element('p','No audit checks in this category.'));}filter.onchange=render;render();
 }catch{if(current())root.replaceChildren(element('p','Unable to load audit checks.'));}
}

let inboxSeq=0;
async function loadInbox(){
 const root=document.querySelector('#inbox-content'),seq=++inboxSeq,startEpoch=epoch;
 const current=()=>seq===inboxSeq&&epoch===startEpoch&&!workspace.hidden&&page==='inbox';
 root.textContent='Loading conversations…';
 try{
 const rows=await api('/rest/v1/crm_conversations?select=id,prospect_id,recipient_email,status,ai_enabled,opted_out,outreach_permission,created_at&order=created_at.desc,id.desc&limit=200');
 if(!current())return;
 // Health is advisory UI state; crm-founder and database enforce the actual dispatch locks.
 const health=await api('/functions/v1/crm-founder',{method:'POST',body:JSON.stringify({action:'health'})}).catch(()=>null);
 if(!current())return;
 const internalTestReady=health?.ok===true&&health.founder_verified===true&&health.live_enabled===true&&health.dispatch_ready===true&&health.test_only===true&&health.test_recipient_configured===true&&health.ai_ready===false;
 root.replaceChildren();
 const refresh=element('button','Refresh inbox');refresh.type='button';refresh.className='btn btn-ghost';refresh.onclick=loadInbox;root.append(refresh);
 const compose=element('details','');compose.append(element('summary','+ Compose initial email'));
 const form=element('form','');const pick=document.createElement('select');pick.required=true;const blank=element('option','Select a prospect');blank.value='';pick.append(blank);
 for(const p of prospectsCache.filter(p=>!closedStage(p.stage))){const o=element('option',p.business);o.value=p.id;pick.append(o);}
 const label=element('label','Prospect');label.append(pick);
 const email=field('recipient','','email',254),subject=field('subject','','text',300),body=field('message','','textarea',20000);
 const note=element('p','Create a conversation record with permission evidence. Subject and message remain unsaved drafts. No email will be sent.');
 const permission=element('label','');const check=document.createElement('input');check.type='checkbox';permission.append(check,document.createTextNode(' I have verified permission to contact this recipient.'));
 const evidence=field('permission_evidence','','textarea',2000);
 const preview=element('button','Preview draft');preview.type='button';preview.className='btn btn-ghost';
 const output=element('div','');output.setAttribute('aria-live','polite');
 preview.onclick=()=>{output.replaceChildren();if(!current())return;const p=prospectsCache.find(p=>p.id===pick.value);const to=email.querySelector('input'),sub=subject.querySelector('input'),msg=body.querySelector('textarea'),ev=evidence.querySelector('textarea');if(!p||!to.value.trim()||!to.checkValidity()||!sub.value.trim()||!msg.value.trim()||!check.checked||!ev.value.trim()){output.textContent='Select a prospect, enter a valid email, subject, message and permission evidence.';return;}const text=element('p',msg.value);text.style.whiteSpace='pre-wrap';text.style.overflowWrap='anywhere';output.append(element('h3','Draft preview — not sent'),element('p','To: '+to.value),element('p','Subject: '+sub.value),text);};
 form.onsubmit=e=>e.preventDefault();form.oninput=()=>output.replaceChildren();
 pick.onchange=()=>{const p=prospectsCache.find(p=>p.id===pick.value);const contact=p?.contact_channel||'';email.querySelector('input').value=/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(contact)?contact:'';check.checked=false;evidence.querySelector('textarea').value='';output.replaceChildren();};
 const create=element('button','Create conversation');create.type='button';create.className='btn btn-ghost';
 create.onclick=async()=>{if(!current())return;const p=prospectsCache.find(p=>p.id===pick.value),to=email.querySelector('input'),ev=evidence.querySelector('textarea');if(!p||closedStage(p.stage)||!to.value.trim()||!to.checkValidity()||!check.checked||!ev.value.trim()){output.textContent='Select an eligible prospect, enter a valid email and confirm permission with evidence.';return;}create.disabled=true;try{if(session&&session.expires_at*1000-Date.now()<90000)await refresh();if(!current())return;const result=await api('/functions/v1/crm-founder',{method:'POST',body:JSON.stringify({action:'create-conversation',prospect_id:p.id,recipient_email:to.value.trim(),permission_confirmed:true,permission_evidence:ev.value.trim()})});if(!current())return;if(result?.ok!==true)throw Error('Not created');output.textContent='Conversation created. No email sent. Refresh inbox and expand its draft conversation to prepare delivery.'; }catch(e){if(current())output.textContent=e.status===409?'Conversation blocked or already exists. Refresh inbox to check.':'Unable to confirm creation. Refresh inbox before retrying.';}finally{create.disabled=false;}};
 form.append(label,email,subject,body,permission,evidence,note,preview,create,output);compose.append(form);root.append(compose);
 const search=document.createElement('input');search.placeholder='Search business or email';search.setAttribute('aria-label','Search conversations');root.append(search);
 const list=element('div','');root.append(list);
 let threadSeq=0;
 function render(){threadSeq++;list.replaceChildren();const q=search.value.toLowerCase().trim();const visible=rows.filter(c=>(c.recipient_email+' '+(prospectsCache.find(p=>p.id===c.prospect_id)?.business||'')).toLowerCase().includes(q));list.append(element('p',visible.length+' conversations shown · latest 200 loaded'));
 for(const c of visible){const d=element('details','');const name=prospectsCache.find(p=>p.id===c.prospect_id)?.business||c.recipient_email;d.append(element('summary',name+' · '+c.status));d.append(element('p',c.recipient_email+' · '+(c.opted_out?'Opted out':c.ai_enabled?'AI enabled':'AI disabled')+' · '+(c.outreach_permission?'Permission recorded':'Permission not recorded')));const controls=element('div',''),feedback=element('p','');feedback.setAttribute('aria-live','polite');for(const [action,label] of [['disable_ai','Disable AI'],['takeover','Take over'],['resume','Authorize AI resume']]){const b=element('button',label);b.type='button';b.className='btn btn-ghost';b.disabled=action==='resume'&&(c.opted_out||!c.outreach_permission||!['active','human_takeover','awaiting_verification'].includes(c.status));b.onclick=async()=>{if(!current())return;if(action==='resume'&&!confirm('Authorize automated replies for this conversation?'))return;b.disabled=true;try{if(session&&session.expires_at*1000-Date.now()<90000)await refresh();if(!current())return;const result=await api('/functions/v1/crm-founder',{method:'POST',body:JSON.stringify({action:'control-conversation',conversation_id:c.id,control:action,approved:true})});if(!current())return;if(!result?.ok)throw Error('Not saved');await loadInbox();}catch(e){if(current())feedback.textContent=e.status===503?'AI integration is not ready.':'Unable to confirm change. Refresh inbox before retrying.';}finally{b.disabled=false;}};controls.append(b);}d.append(controls,feedback);
  // Existing drafts must be sent from their actual conversation ID, never by creating another record.
  // Browser-side internal QA allowlist; server-side CRM_TEST_ONLY remains authoritative.
  if(c.status==='draft'){
   const qaRecipient=c.recipient_email.trim().toLowerCase()==='echanocedrick@gmail.com';
   const eligible=qaRecipient&&c.outreach_permission===true&&c.opted_out!==true&&c.ai_enabled!==true;
   const section=element('section','');
   section.append(element('h3','Initial email for this draft'));
   if(!eligible){
    section.append(element('p','Sending unavailable: this conversation is not an eligible internal QA draft.'));
   }else{
    const subjectField=field('subject','','text',300),messageField=field('message','','textarea',20000);
    const subjectInput=subjectField.querySelector('input'),messageInput=messageField.querySelector('textarea');
    subjectInput.required=true;messageInput.required=true;
    const permissionLabel=element('label','');
    const permissionCheck=document.createElement('input');permissionCheck.type='checkbox';
    permissionLabel.append(permissionCheck,document.createTextNode(' I authorize one internal test email to '+c.recipient_email+'.'));
    const preview=element('button','Preview email');preview.type='button';preview.className='btn btn-ghost';
    const sendButton=element('button',internalTestReady?'Send one internal test email':'Sending locked');
    sendButton.type='button';sendButton.className='btn btn-primary';sendButton.disabled=!internalTestReady;
    const state=element('p',internalTestReady?'Internal QA safeguards are active. No email is sent until you confirm.':'Sending is locked. Keep server safeguards in place; reload Messaging after the controlled test gates are enabled.');
    state.setAttribute('aria-live','polite');
    preview.onclick=()=>{
     const subj=subjectInput.value.trim(),msg=messageInput.value.trim();
     if(!subj||!msg){state.textContent='Enter both a subject and message before previewing.';return;}
     state.replaceChildren(element('h4','Draft preview — not sent'),element('p','To: '+c.recipient_email),element('p','Subject: '+subj));
     const content=element('p',msg);content.style.whiteSpace='pre-wrap';content.style.overflowWrap='anywhere';state.append(content);
    };
    let attempted=false;
    sendButton.onclick=async()=>{
     if(attempted||!internalTestReady||!current())return;
     const subj=subjectInput.value.trim(),msg=messageInput.value.trim();
     if(!subj||!msg||subj.length>300||msg.length>20000||!permissionCheck.checked){
      state.textContent='Enter a subject and message, then explicitly authorize the internal test.';return;
     }
     if(!confirm('Send ONE email to '+c.recipient_email+' from this exact draft? Do not resend even if delivery times out.'))return;
     attempted=true;sendButton.disabled=true;subjectInput.readOnly=true;messageInput.readOnly=true;permissionCheck.disabled=true;
     state.textContent='One dispatch request submitted. Do not retry or refresh during delivery.';
     try{
      if(session&&session.expires_at*1000-Date.now()<90000)await refresh();
      if(!current())return;
      const receipt=await api('/functions/v1/crm-founder',{
       method:'POST',
       body:JSON.stringify({action:'reserve-send',approved:true,conversation_id:c.id,subject:subj,message:msg}),
       signal:AbortSignal.timeout(105000)
      });
      if(!current())return;
      if(receipt?.sent===true){
       state.textContent=receipt.crm_synced===true?'Gmail reported delivery and CRM sync. Verify Gmail Sent and refresh inbox.':'Gmail reported delivery, but CRM reconciliation is required. Do not resend.';
      }else{
       state.textContent='Delivery not confirmed. Check Gmail Sent and CRM claims before any further action. Do not resend.';
      }
     }catch(e){
      if(current())state.textContent=e.status===409?'Dispatch blocked or already reserved. Do not resend; check the CRM claim.':'Delivery uncertain or sending locked. Do not resend. Reconcile Gmail Sent and CRM claims.';
     }
    };
    section.append(subjectField,messageField,permissionLabel,preview,sendButton,state);
   }
   d.append(section);
  }
  const thread=element('div','');d.append(thread);d.ontoggle=async()=>{if(!d.open||!current())return;const n=++threadSeq;for(const other of list.querySelectorAll('details'))if(other!==d)other.open=false;thread.textContent='Loading messages…';try{const messages=await api('/rest/v1/crm_messages?select=id,direction,message_text,message_timestamp,delivery_status&conversation_id=eq.'+encodeURIComponent(c.id)+'&order=message_timestamp.desc,id.desc&limit=100');if(!current()||n!==threadSeq||!d.open)return;thread.replaceChildren(element('p','Latest '+messages.length+' messages'));for(const m of messages.reverse()){const a=element('article','');const body=element('p',m.message_text);body.style.whiteSpace='pre-wrap';body.style.overflowWrap='anywhere';a.append(element('h3',m.direction==='inbound'?'Customer':'ThreeStack'),element('p',new Date(m.message_timestamp).toLocaleString('en-PH',{timeZone:'Asia/Manila'})+' · '+m.delivery_status),body);thread.append(a);}}catch{if(current()&&n===threadSeq&&d.open)thread.textContent='Unable to load messages. Reopen conversation to retry.';}};list.append(d);}
 if(!visible.length)list.append(element('p','No matching conversations. Email sending is not enabled yet.'));}
 search.oninput=render;render();
 }catch{if(current())root.textContent='Unable to load inbox. Reopen Messaging to retry.';}
}
