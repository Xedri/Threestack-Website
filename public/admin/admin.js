'use strict';
const cfg=window.TS_CONFIG||{};
const requestForm=document.querySelector('#request-code');
const authPanel=document.querySelector('#auth-panel');
const status=document.querySelector('#status');
const list=document.querySelector('#leads');
const logout=document.querySelector('#logout');
const emailInput=document.querySelector('#founder-email');
const requestButton=requestForm.querySelector('[type=submit]');
let token='',lastSent=0,session=null,refreshing=null,epoch=0,recovery=false;
const storageKey='ts-crm-session-v2';
const store=()=>{try{sessionStorage.setItem(storageKey,JSON.stringify(session));}catch{}};
function adopt(data){if(!data.access_token||!data.refresh_token)throw Error('Invalid session');session={access_token:data.access_token,refresh_token:data.refresh_token,expires_at:Number(data.expires_at)||Math.floor(Date.now()/1000)+Number(data.expires_in||3600)};token=session.access_token;}
async function refresh(){if(!session)throw Error('No session');if(refreshing)return refreshing;const generation=epoch;refreshing=(async()=>{try{const d=await api('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:session.refresh_token})});if(generation!==epoch)throw Error('Signed out');adopt(d);if(!recovery)store();}catch(e){if(generation===epoch&&[400,401,403].includes(e.status)){clearSession();message('Session expired. Please sign in again.');}throw e;}finally{if(generation===epoch)refreshing=null;}})();return refreshing;}
function message(value){status.textContent=value;}
function element(tag,value){const e=document.createElement(tag);e.textContent=value;return e;}
function clearSession(){epoch++;refreshing=null;session=null;token='';recovery=false;prospectsCache=[];founderDirectory=[];document.querySelector('#prospect-summary').replaceChildren();document.querySelector('#prospect-search').value='';document.querySelector('#csv-file').value='';document.querySelector('#prospect-add').reset();document.querySelector('#password-login').reset();document.querySelector('#password-setup h2').textContent='Set or change password';try{sessionStorage.removeItem(storageKey);}catch{}document.querySelector('#password-setup').hidden=true;document.querySelector('#password-setup').reset();list.replaceChildren();document.querySelector('#prospects').replaceChildren();document.querySelector('#crm-stats').replaceChildren();document.querySelector('#crm-workspace').hidden=true;authPanel.hidden=false;logout.hidden=true;}
function configReady(){return typeof cfg.url==='string'&&cfg.url.startsWith('https://')&&typeof cfg.key==='string'&&cfg.key.length>10;}
async function api(path,options={}){
 if(!configReady())throw Error('Site configuration is unavailable.');
 const generation=epoch;
 if((path.startsWith('/rest/')||path==='/auth/v1/user')&&session&&session.expires_at*1000-Date.now()<90000)await refresh();
 if(generation!==epoch)throw Error('Session changed');
 const headers={apikey:cfg.key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...options.headers};
 const res=await fetch(cfg.url+path,{...options,headers,cache:'no-store',signal:options.signal||AbortSignal.timeout(15000)});
 if(generation!==epoch)throw Error('Session changed');
 if(!res.ok){const e=Error('Request failed ('+res.status+').');e.status=res.status;throw e;}
 const raw=await res.text();const result=raw?JSON.parse(raw):null;if(generation!==epoch)throw Error('Session changed');return result;
}
async function loadLeads(){
  // The actual authorization boundary is Supabase RLS; no public role can read these tables.
  const members=await api('/rest/v1/founders?select=user_id&limit=1');
  if(!Array.isArray(members)||members.length===0)throw Error('This account is not an authorized founder.');
  const rows=await api('/rest/v1/leads?select=*&order=created_at.desc&limit=100');
  list.replaceChildren();
  for(const row of rows){
    const article=element('article','');
    article.append(element('h2',String(row.name||'Inquiry')+' — '+String(row.project||'Project')));
    article.append(element('p',[row.email,row.phone,row.business,row.budget,row.pricing_region,row.display_currency,row.timeline,row.goals].filter(Boolean).join(' | ')));
    const form=element('form','');
    for(const [field,values] of [['status',['New','Contacted','Qualified','Proposal sent','Negotiation','Won','Lost']],['follow_up',null],['notes',null]]){
      const label=element('label',field.replace('_',' '));
      const input=document.createElement(values?'select':field==='notes'?'textarea':'input');
      input.name=field;
      if(values){for(const v of values){const option=element('option',v);option.value=v;input.append(option);}}
      else if(field==='follow_up')input.type='date';
      input.value=row[field]||'';
      label.append(input);form.append(label);
    }
    const save=element('button','Save changes');save.className='btn btn-primary';save.type='submit';form.append(save);
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(!token)return;
      save.disabled=true;
      try{
        const changes=Object.fromEntries(new FormData(form));
        changes.follow_up=changes.follow_up||null;
        const result=await api('/rest/v1/leads?id=eq.'+encodeURIComponent(row.id)+'&select=id',{
          method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(changes)
        });
        if(!Array.isArray(result)||result.length!==1)throw Error('No lead was updated.');
        message('Changes saved.');
      }catch{message('Unable to save. Check your connection or sign in again.');}
      finally{save.disabled=false;}
    });
    article.append(form);list.append(article);
  }
  message(rows.length+' recent inquiries loaded (maximum 100).');
  try{await loadProspects();}catch{message('Inquiries loaded. Prospect tracker temporarily unavailable; refresh or try signing in again.');}
}

requestForm.addEventListener('submit',async event=>{
 event.preventDefault();
 const email=emailInput.value.trim().toLowerCase();
 if(!emailInput.checkValidity()||!email)return;
 if(Date.now()-lastSent<60000){message('Please wait at least one minute before requesting another link.');return;}
 requestButton.disabled=true;message('Requesting a sign-in link…');
 try{
  // Do not create users: founder accounts must be invited separately.
  const redirect=new URL('admin/',new URL('../',window.location.href)).href;
  await api('/auth/v1/otp?redirect_to='+encodeURIComponent(redirect),{
   method:'POST',body:JSON.stringify({email,create_user:false})
  });
  lastSent=Date.now();
  message('If the email is eligible, a sign-in link has been sent. Check your inbox and open the link in this browser.');
 }catch(e){
  message(e.status===429?'Email limit reached. Wait about an hour before requesting another link, or use password sign-in if configured.':'Unable to request a link. Try again later.');
 }finally{requestButton.disabled=false;}
});
async function enter(data){
 adopt(data);const generation=epoch;message('Verifying founder access…');
 try{await loadLeads();if(generation!==epoch||!token)throw Error('Session changed');store();authPanel.hidden=true;logout.hidden=false;document.querySelector('#crm-workspace').hidden=false;document.querySelector('#password-setup').hidden=true;}
 catch(e){if(generation===epoch)clearSession();throw e;}
}
logout.addEventListener('click',async()=>{
 const old=token;clearSession();
 try{if(old)await api('/auth/v1/logout?scope=local',{method:'POST',headers:{Authorization:'Bearer '+old}});message('Signed out.');}catch{message('Local session cleared. Server sign-out could not be confirmed.');}
 emailInput.focus();
});
async function handleMagicLink(){
 const fragment=new URLSearchParams(location.hash.slice(1));
 const access=fragment.get('access_token'),error=fragment.get('error');
 if(access||error)history.replaceState(null,'',location.pathname+location.search);
 try{
 if(error)throw Error('Link expired');
 if(access){if(fragment.get('token_type')!=='bearer')throw Error('Invalid link');const data={access_token:access,refresh_token:fragment.get('refresh_token'),expires_in:fragment.get('expires_in'),expires_at:fragment.get('expires_at')};if(fragment.get('type')==='recovery'){clearSession();adopt(data);recovery=true;const members=await api('/rest/v1/founders?select=user_id&limit=1');if(!members.length)throw Error('Not authorized');authPanel.hidden=true;logout.hidden=false;document.querySelector('#password-setup').hidden=false;document.querySelector('#password-setup h2').textContent='Reset your password';message('Enter a new password to complete recovery.');}else await enter(data);return;}
 let saved;try{saved=JSON.parse(sessionStorage.getItem(storageKey)||'null');}catch{}
 if(saved){adopt(saved);if(session.expires_at*1000-Date.now()<90000)await refresh();await enter(session);}
 }catch{clearSession();message('Unable to restore founder session. Sign in again when ready.');}
}
const passwordForm=document.querySelector('#password-login');
passwordForm.addEventListener('submit',async e=>{
 e.preventDefault();const button=passwordForm.querySelector('[type=submit]');button.disabled=true;
 message('Signing in…');try{const d=Object.fromEntries(new FormData(passwordForm));await enter(await api('/auth/v1/token?grant_type=password',{method:'POST',body:JSON.stringify({email:d.email.trim().toLowerCase(),password:d.password})}));}
 catch(e){message(e.status===429?'Too many attempts. Wait before trying again.':'Sign-in failed. Check credentials or use your email link.');}
 finally{passwordForm.reset();button.disabled=false;}
});
const recoveryForm=document.querySelector('#recovery-form');
recoveryForm.addEventListener('submit',async e=>{
 e.preventDefault();const button=recoveryForm.querySelector('button');
 if(Date.now()-lastSent<60000){message('Wait at least one minute before requesting another email.');return;}
 button.disabled=true;lastSent=Date.now();message('Requesting password reset…');
 try{await api('/auth/v1/recover?redirect_to='+encodeURIComponent(new URL('./',location.href).href),{method:'POST',body:JSON.stringify({email:recoveryForm.elements.email.value.trim().toLowerCase()})});message('If eligible, a password reset link has been sent. Check your email.');}
 catch(e){message(e.status===429?'Email rate limit reached. Wait before requesting another reset.':'Unable to request password reset. Check your connection and try again.');}
 finally{button.disabled=false;}
});
const setup=document.querySelector('#password-setup');
setup.addEventListener('submit',async e=>{
 e.preventDefault();if(!token)return;const d=Object.fromEntries(new FormData(setup));if(d.password!==d.confirm||d.password.length<12){message('Use matching passwords of at least 12 characters.');return;}
 const button=setup.querySelector('[type=submit]');button.disabled=true;
 try{if(session.expires_at*1000-Date.now()<90000)await refresh();const members=await api('/rest/v1/founders?select=user_id&limit=1');if(!members.length)throw Error('Not authorized');await api('/auth/v1/user',{method:'PUT',body:JSON.stringify({password:d.password})});if(recovery){const old=token;clearSession();try{await api('/auth/v1/logout?scope=global',{method:'POST',headers:{Authorization:'Bearer '+old}});message('Password reset. Sign in with your new password.');}catch{message('Password reset. Other sessions could not be revoked; sign in again.');}}else message('Password saved. You can use password sign-in next time.');}
 catch{message('Password update failed. A fresh email sign-in may be required.');}
 finally{setup.reset();button.disabled=false;}
});
setInterval(()=>{if(session&&session.expires_at*1000-Date.now()<90000)refresh().catch(()=>{});},30000);


const prospectList=document.querySelector('#prospects');
const prospectStats=document.querySelector('#crm-stats');
const prospectForm=document.querySelector('#prospect-add');
const prospectFilter=document.querySelector('#prospect-filter');
const pipelineStages=['Researching','Contacted','Replied','Qualified','Proposal sent','Negotiation','Won','Lost','Do not contact'];
let prospectsCache=[],founderDirectory=[];
const closedStage=s=>['Won','Lost','Do not contact'].includes(s);
function todayPhilippines(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function dateToday(){const pieces=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const g=k=>pieces.find(p=>p.type===k).value;return g('year')+'-'+g('month')+'-'+g('day');}
function optionSelect(name,values,selected){const label=element('label',name.replaceAll('_',' '));const input=document.createElement('select');input.name=name;for(const v of values){const o=element('option',v);o.value=v;input.append(o);}input.value=selected||values[0];label.append(input);return label;}
function field(name,value,type='text',maximum){const label=element('label',name.replaceAll('_',' '));const input=type==='textarea'?document.createElement('textarea'):document.createElement('input');input.name=name;if(type!=='textarea')input.type=type;if(maximum)input.maxLength=maximum;if(type==='number'){input.min='0';input.max=name==='score'?'100':'1000000';input.step=name==='score'?'1':'0.01';}input.value=value??'';label.append(input);return label;}
function attachHistory(article,p){
 const panel=element('details','');panel.className='history-panel';panel.append(element('summary','Activity & communication history'));
 const list=element('div','');list.setAttribute('aria-live','polite');
 const form=element('form','');form.append(optionSelect('channel',['Call','Email','Messenger','Meeting','Internal note','Other'],'Internal note'));
 const body=field('body','','textarea',4000);body.querySelector('textarea').required=true;form.append(body);
 const save=element('button','Log communication');save.type='submit';save.className='btn btn-primary';form.append(save);
 const refresh=element('button','Refresh history');refresh.type='button';refresh.className='btn btn-ghost';
 const name=id=>id?(founderDirectory.find(x=>x.user_id===id)?.display_name||'Founder'):'Unassigned / system';
 let generation=0;
 async function load(){const seq=++generation;list.textContent='Loading history…';try{
 const id=encodeURIComponent(p.id);
 const [events,notes]=await Promise.all([api('/rest/v1/prospect_activity?prospect_id=eq.'+id+'&select=*&order=created_at.desc&limit=50'),api('/rest/v1/prospect_communications?prospect_id=eq.'+id+'&select=*&order=created_at.desc&limit=50')]);
 if(seq!==generation||!article.isConnected)return;
 list.replaceChildren();const rows=[...events,...notes].sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
 if(!rows.length)list.append(element('p','No recorded history yet.'));
 for(const row of rows){const item=element('div','');item.className='history-entry';item.append(element('strong',row.kind||row.channel));item.append(element('p',new Date(row.created_at).toLocaleString('en-PH',{timeZone:'Asia/Manila'})+' · '+name(row.actor_id)));if(row.body)item.append(element('p',row.body));else if(row.detail){const fmt=v=>row.kind==='Founder changed'?name(v):v==null?'None':String(v);item.append(element('p',Object.hasOwn(row.detail,'from')?fmt(row.detail.from)+' → '+fmt(row.detail.to):fmt(row.detail.to)));}list.append(item);}
 }catch{if(seq===generation&&article.isConnected)list.textContent='Unable to load history. Try Refresh history.';}}
 panel.addEventListener('toggle',()=>{if(panel.open&&token&&!recovery)load();});refresh.onclick=load;
 form.addEventListener('submit',async e=>{e.preventDefault();if(!token||recovery)return;const d=Object.fromEntries(new FormData(form));if(!d.body.trim())return;save.disabled=true;try{await api('/rest/v1/prospect_communications',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify({prospect_id:p.id,channel:d.channel,body:d.body.trim()})});form.reset();await load();message('Communication recorded.');}catch{message('Unable to record communication.');}finally{save.disabled=false;}});
 panel.append(element('p','Manual log only. No message is sent. Latest 50 activities and 50 communications.'),form,refresh,list);article.append(panel);
}

function renderProspects(){
 prospectList.replaceChildren();prospectStats.replaceChildren();
 const now=dateToday();
 const due=prospectsCache.filter(p=>!closedStage(p.stage)&&p.next_follow_up&&p.next_follow_up<=now);
 const active=prospectsCache.filter(p=>!closedStage(p.stage));
 const won=prospectsCache.filter(p=>p.stage==='Won');
 for(const text of ['Total prospects: '+prospectsCache.length,'Active: '+active.length,'Due today/overdue: '+due.length,'Proposals: '+prospectsCache.filter(p=>p.stage==='Proposal sent').length,'Won: '+won.length]){
  const el=element('span',text);prospectStats.append(el);
 }
 let show=prospectsCache;
 if(prospectFilter.value==='due')show=due;
 else if(prospectFilter.value==='active')show=active;
 else if(prospectFilter.value==='won')show=won;
 const q=document.querySelector('#prospect-search').value.trim().toLowerCase();show=show.filter(p=>[p.business,p.city,p.niche,p.stage,p.contact_channel].join(' ').toLowerCase().includes(q));renderSummary(show);
 if(show.length===0){prospectList.append(element('p','No matching prospects. Add a business prospect or change your filters.'));return;}
 for(const p of show){
  const a=element('article','');a.id='prospect-'+p.id;a.hidden=true;
  const isDue=!closedStage(p.stage)&&p.next_follow_up&&p.next_follow_up<=now;
  if(isDue)a.classList.add('due');
  a.append(element('h3',(isDue?'⏰ Follow up: ':'')+p.business+' — '+p.stage));
  a.append(element('p',[p.niche,p.city,'Score '+p.score+'/100'].filter(Boolean).join(' · ')));
  if(p.website&&/^https:\/\//i.test(p.website)){const link=element('a','Website / public page');link.href=p.website;link.rel='noopener noreferrer';link.target='_blank';a.append(link);}
  if(p.contact_channel)a.append(element('p','Business contact: '+p.contact_channel));
  if(p.observed_issue)a.append(element('p','Observed: '+p.observed_issue));
  const f=element('form','');
  f.append(optionSelect('stage',p.stage==='Do not contact'?['Do not contact']:pipelineStages,p.stage));if(p.stage==='Do not contact')a.append(element('p','Do not contact — outreach is prohibited.'));
  const owner=element('label','Assigned founder'),picker=document.createElement('select');picker.name='owner_id';const none=element('option','Unassigned');none.value='';picker.append(none);for(const member of founderDirectory){const opt=element('option',member.display_name);opt.value=member.user_id;picker.append(opt);}if(p.owner_id&&!founderDirectory.some(m=>m.user_id===p.owner_id)){const opt=element('option','Existing founder');opt.value=p.owner_id;picker.append(opt);}picker.value=p.owner_id||'';owner.append(picker);f.append(owner);
  f.append(field('score',p.score,'number'));addScorecard(f,p.score);
  f.append(field('last_contact',p.last_contact,'date'));
  f.append(field('next_follow_up',p.next_follow_up,'date'));
  f.append(field('quote_usd',p.quote_usd,'number'));
  f.append(field('notes',p.notes,'textarea',4000));
  const save=element('button','Save prospect');save.className='btn btn-primary';save.type='submit';
  const mark=element('button','Mark contacted today');mark.className='btn btn-ghost';mark.type='button';mark.disabled=closedStage(p.stage);
  mark.addEventListener('click',()=>{f.elements.last_contact.value=dateToday();if(f.elements.stage.value==='Researching')f.elements.stage.value='Contacted';const days={'Contacted':3,'Replied':2,'Qualified':2,'Proposal sent':3,'Negotiation':2}[f.elements.stage.value];if(days){const date=new Date(dateToday()+'T12:00:00Z');date.setUTCDate(date.getUTCDate()+days);f.elements.next_follow_up.value=date.toISOString().slice(0,10);}message('Contact date set; click Save prospect to store it.');});
  f.append(save,mark);
  f.addEventListener('submit',async e=>{
   e.preventDefault();if(!token||recovery)return;
   const d=Object.fromEntries(new FormData(f));
   const score=Number(d.score);
   if(!Number.isInteger(score)||score<0||score>100){message('Score must be a whole number between 0 and 100.');return;}
   const changes={owner_id:d.owner_id||null,stage:d.stage,score,last_contact:d.last_contact||null,next_follow_up:d.next_follow_up||null,quote_usd:d.quote_usd?Number(d.quote_usd):null,notes:d.notes||''};
   // Let the database trigger recompute stage-based reminders unless explicitly supplied.
   if(d.stage!==p.stage && (!d.next_follow_up || d.next_follow_up===p.next_follow_up))changes.next_follow_up=null;
   if(changes.quote_usd!==null&&(!Number.isFinite(changes.quote_usd)||changes.quote_usd<0)){message('Invalid quote amount.');return;}
   save.disabled=true;
   try{
    const rows=await api('/rest/v1/prospects?id=eq.'+encodeURIComponent(p.id)+'&select=id',{method:'PATCH',headers:{Prefer:'return=representation'},body:JSON.stringify(changes)});
    if(!Array.isArray(rows)||rows.length!==1)throw Error('Not saved');
    await loadProspects();message('Prospect updated successfully.');
   }catch{message('Could not update prospect. Check authorization and try again.');}
   finally{save.disabled=false;}
  });
  a.append(f);attachHistory(a,p);prospectList.append(a);
 }
}
async function loadProspects(){
 founderDirectory=await api('/rest/v1/founder_directory?select=user_id,display_name&order=display_name');
 const rows=await api('/rest/v1/prospects?select=*&order=updated_at.desc&limit=200');
 if(!Array.isArray(rows))throw Error('Tracker unavailable');
 prospectsCache=rows;renderProspects();
}
prospectForm.addEventListener('submit',async e=>{
 e.preventDefault();if(!token)return;
 const button=prospectForm.querySelector('[type=submit]');button.disabled=true;
 try{
  const data=Object.fromEntries(new FormData(prospectForm));
  data.business=data.business.trim();data.score=Number(data.score);
  if(data.business.length<2||!Number.isInteger(data.score)||data.score<0||data.score>100)throw Error('Invalid prospect');
  if(data.website&& !/^https:\/\//i.test(data.website))throw Error('Use an HTTPS website URL');
  await loadProspects();
  if(prospectsCache.some(p=>duplicateKey(p)===duplicateKey(data)))throw Error('Duplicate business and city');
  const created=await api('/rest/v1/prospects?select=id',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(data)});
  if(!Array.isArray(created)||created.length!==1)throw Error('Not created');
  prospectForm.reset();await loadProspects();message('Outbound prospect saved.');
 }catch(error){message((error.status===409||error.message==='Duplicate business and city')?'A matching business and city already exists.':error.message==='Use an HTTPS website URL'?'Enter a valid HTTPS business website URL.':'Unable to add prospect. Check details or permissions.');}
 finally{button.disabled=false;}
});
prospectFilter.addEventListener('change',renderProspects);
document.querySelector('#prospect-refresh').addEventListener('click',async()=>{
 if(!token)return;
 try{await loadProspects();message('Prospect tracker refreshed.');}catch{message('Unable to refresh tracker.');}
});


const duplicateKey=p=>[p.business,p.city].map(v=>String(v||'').trim().toLowerCase().replace(/\s+/g,' ')).join('|');
function addScorecard(form,initial){
 const d=element('details','');d.className='scorecard';d.append(element('summary','Qualification scorecard (optional calculator)'));
 const fields=[['Website need',30],['Customer inquiry friction',25],['Business activity',20],['Decision-maker access',15],['Commercial fit',10]];
 const inputs=fields.map(([name,max])=>{const l=element('label',name+' / '+max);const i=document.createElement('input');i.type='number';i.min=0;i.max=max;i.step=1;i.value=0;l.append(i);d.append(l);return i;});
 const b=element('button','Apply calculated score');b.type='button';b.className='btn btn-ghost';b.onclick=()=>{if(inputs.every(i=>i.checkValidity()&&i.value!=='')){form.elements.score.value=inputs.reduce((n,i)=>n+Number(i.value),0);message('Score calculated. Save the prospect to retain the total.');}else message('Check scorecard limits.');};d.append(b,element('p','Only the total is saved; component values are not stored.'));form.append(d);
}
function renderSummary(rows){
 const root=document.querySelector('#prospect-summary');root.replaceChildren();
 const open=p=>{const a=document.getElementById('prospect-'+p.id);if(a){a.hidden=false;a.scrollIntoView({block:'start'});a.querySelector('select')?.focus();}};
 if(document.querySelector('#prospect-view').value==='kanban'){
 const board=element('div','');board.className='crm-board';
 for(const stage of pipelineStages){const col=element('section','');col.className='crm-column';const items=rows.filter(p=>p.stage===stage);col.append(element('h3',stage+' ('+items.length+')'));for(const p of items){const a=element('article','');a.append(element('strong',p.business),element('p','Score '+p.score+'/100'));const b=element('button','Open / move');b.className='btn btn-ghost';b.onclick=()=>open(p);a.append(b);col.append(a);}board.append(col);}root.append(board);
 }else{const wrap=element('div','');wrap.className='crm-table-wrap';const table=element('table','');const head=table.createTHead().insertRow();for(const t of ['Business','City','Stage','Score','Follow-up','Action'])head.append(element('th',t));const body=table.createTBody();for(const p of rows){const r=body.insertRow();for(const v of [p.business,p.city,p.stage,p.score,p.next_follow_up||'—'])r.insertCell().textContent=v;const b=element('button','Edit');b.className='btn btn-ghost';b.onclick=()=>open(p);r.insertCell().append(b);}wrap.append(table);root.append(wrap);}
}
const csvCols=['business','niche','city','website','contact_channel','observed_issue','score','stage'];
function parseCsv(text){let rows=[],row=[],v='',quoted=false;for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'&&text[i+1]==='"'){v+='"';i++;}else if(c==='"')quoted=false;else v+=c;}else if(c==='"'&&v==='')quoted=true;else if(c===','){row.push(v);v='';}else if(c==='\n'){row.push(v.replace(/\r$/,''));rows.push(row);row=[];v='';}else v+=c;}if(quoted)throw Error('Unclosed CSV quote');if(v||row.length){row.push(v.replace(/\r$/,''));rows.push(row);}return rows.filter(r=>r.some(Boolean));}
function csvCell(v){let t=String(v??'');if(/^[\s]*[=+@-]/.test(t)||/^[\t\r]/.test(t))t="'"+t;return '"'+t.replaceAll('"','""')+'"';}
document.querySelector('#csv-export').onclick=()=>{if(!token||recovery)return;const blob=new Blob([csvCols.join(',')+'\r\n'+prospectsCache.map(p=>csvCols.map(k=>csvCell(p[k])).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='threestack-prospects.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
document.querySelector('#csv-import').onclick=async()=>{if(!token||recovery)return;const b=document.querySelector('#csv-import'),file=document.querySelector('#csv-file').files[0];if(!file||file.size>500000){message('Choose a CSV under 500 KB.');return;}b.disabled=true;const generation=epoch;try{const rows=parseCsv((await file.text()).replace(/^\uFEFF/,''));const headers=rows.shift()||[];if(!headers.includes('business')||headers.some(k=>!csvCols.includes(k))||new Set(headers).size!==headers.length||rows.length>100)throw Error('Invalid CSV headers or more than 100 rows');await loadProspects();const seen=new Set(prospectsCache.map(duplicateKey));let batch=[],skipped=0;for(const row of rows){if(row.length!==headers.length)throw Error('CSV column count mismatch');const d=Object.fromEntries(headers.map((k,i)=>[k,row[i].trim()]));d.score=Number(d.score||0);d.stage=d.stage||'Researching';if(!d.business||d.business.length<2||d.business.length>150||!Number.isInteger(d.score)||d.score<0||d.score>100||!pipelineStages.includes(d.stage)||(d.website&&!/^https:\/\//i.test(d.website)))throw Error('Invalid business, score, stage or website');if(seen.has(duplicateKey(d))){skipped++;continue;}seen.add(duplicateKey(d));batch.push(d);}if(!batch.length){message('No new rows; '+skipped+' duplicates skipped.');return;}if(generation!==epoch||!confirm('Import '+batch.length+' prospects and skip '+skipped+' duplicates?'))return;await api('/rest/v1/prospects',{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify(batch)});await loadProspects();message('Imported '+batch.length+' prospects; skipped '+skipped+'.');}catch(e){message('Import failed: '+e.message);}finally{b.disabled=false;}};
document.querySelector('#prospect-search').oninput=renderProspects;document.querySelector('#prospect-view').onchange=renderProspects;addScorecard(prospectForm,0);

if(!configReady()){requestButton.disabled=true;message('CRM authentication is not configured.');}else{handleMagicLink();}
