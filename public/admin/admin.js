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
async function refresh(){if(!session)throw Error('No session');if(refreshing)return refreshing;const generation=epoch;refreshing=(async()=>{try{const d=await api('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:JSON.stringify({refresh_token:session.refresh_token})});if(generation!==epoch)throw Error('Signed out');adopt(d);if(!recovery)store();}catch(e){if(generation===epoch&&[400,401,403].includes(e.status)){clearSession();message('Session expired. Please sign in again.');}throw e;}finally{refreshing=null;}})();return refreshing;}
function message(value){status.textContent=value;}
function element(tag,value){const e=document.createElement(tag);e.textContent=value;return e;}
function clearSession(){epoch++;session=null;token='';recovery=false;prospectsCache=[];document.querySelector('#prospect-add').reset();document.querySelector('#password-login').reset();document.querySelector('#password-setup h2').textContent='Set or change password';try{sessionStorage.removeItem(storageKey);}catch{}document.querySelector('#password-setup').hidden=true;document.querySelector('#password-setup').reset();list.replaceChildren();document.querySelector('#prospects').replaceChildren();document.querySelector('#crm-stats').replaceChildren();document.querySelector('#crm-workspace').hidden=true;authPanel.hidden=false;logout.hidden=true;}
function configReady(){return typeof cfg.url==='string'&&cfg.url.startsWith('https://')&&typeof cfg.key==='string'&&cfg.key.length>10;}
async function api(path,options={}){
 if(!configReady())throw Error('Site configuration is unavailable.');
 if((path.startsWith('/rest/')||path==='/auth/v1/user')&&session&&session.expires_at*1000-Date.now()<90000)await refresh();
 const generation=epoch;
 const headers={apikey:cfg.key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...options.headers};
 const res=await fetch(cfg.url+path,{...options,headers,cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(generation!==epoch)throw Error('Session changed');
 if(!res.ok){const e=Error('Request failed ('+res.status+').');e.status=res.status;throw e;}
 const result=res.status===204?null:await res.json();if(generation!==epoch)throw Error('Session changed');return result;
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
  document.querySelector('#crm-workspace').hidden=false;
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
 adopt(data);message('Verifying founder access…');
 try{await loadLeads();store();authPanel.hidden=true;logout.hidden=false;document.querySelector('#password-setup').hidden=false;}
 catch(e){clearSession();throw e;}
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
 e.preventDefault();const button=passwordForm.querySelector('button');button.disabled=true;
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
 const button=setup.querySelector('button');button.disabled=true;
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
let prospectsCache=[];
const closedStage=s=>['Won','Lost','Do not contact'].includes(s);
function todayPhilippines(){return new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());}
function dateToday(){const pieces=new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const g=k=>pieces.find(p=>p.type===k).value;return g('year')+'-'+g('month')+'-'+g('day');}
function optionSelect(name,values,selected){const label=element('label',name.replaceAll('_',' '));const input=document.createElement('select');input.name=name;for(const v of values){const o=element('option',v);o.value=v;input.append(o);}input.value=selected||values[0];label.append(input);return label;}
function field(name,value,type='text',maximum){const label=element('label',name.replaceAll('_',' '));const input=type==='textarea'?document.createElement('textarea'):document.createElement('input');input.name=name;if(type!=='textarea')input.type=type;if(maximum)input.maxLength=maximum;if(type==='number'){input.min='0';input.max=name==='score'?'100':'1000000';input.step=name==='score'?'1':'0.01';}input.value=value??'';label.append(input);return label;}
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
 if(show.length===0){prospectList.append(element('p','No matching prospects yet. Add a clinic above to begin.'));return;}
 for(const p of show){
  const a=element('article','');
  const isDue=!closedStage(p.stage)&&p.next_follow_up&&p.next_follow_up<=now;
  if(isDue)a.classList.add('due');
  a.append(element('h3',(isDue?'⏰ Follow up: ':'')+p.business+' — '+p.stage));
  a.append(element('p',[p.niche,p.city,'Score '+p.score+'/100'].filter(Boolean).join(' · ')));
  if(p.website&&/^https:\/\//i.test(p.website)){const link=element('a','Website / public page');link.href=p.website;link.rel='noopener noreferrer';link.target='_blank';a.append(link);}
  if(p.contact_channel)a.append(element('p','Business contact: '+p.contact_channel));
  if(p.observed_issue)a.append(element('p','Observed: '+p.observed_issue));
  const f=element('form','');
  f.append(optionSelect('stage',pipelineStages,p.stage));
  f.append(field('score',p.score,'number'));
  f.append(field('last_contact',p.last_contact,'date'));
  f.append(field('next_follow_up',p.next_follow_up,'date'));
  f.append(field('quote_usd',p.quote_usd,'number'));
  f.append(field('notes',p.notes,'textarea',4000));
  const save=element('button','Save prospect');save.className='btn btn-primary';save.type='submit';
  const mark=element('button','Mark contacted today');mark.className='btn btn-ghost';mark.type='button';
  mark.addEventListener('click',()=>{f.elements.last_contact.value=dateToday();if(f.elements.stage.value==='Researching')f.elements.stage.value='Contacted';if(!f.elements.next_follow_up.value)f.elements.next_follow_up.value='';message('Contact date set; click Save prospect to store it.');});
  f.append(save,mark);
  f.addEventListener('submit',async e=>{
   e.preventDefault();if(!token)return;
   const d=Object.fromEntries(new FormData(f));
   const score=Number(d.score);
   if(!Number.isInteger(score)||score<0||score>100){message('Score must be a whole number between 0 and 100.');return;}
   const changes={stage:d.stage,score,last_contact:d.last_contact||null,next_follow_up:d.next_follow_up||null,quote_usd:d.quote_usd?Number(d.quote_usd):null,notes:d.notes||''};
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
  a.append(f);prospectList.append(a);
 }
}
async function loadProspects(){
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
  if(!data.business||!Number.isInteger(data.score)||data.score<0||data.score>100)throw Error('Invalid prospect');
  if(data.website&& !/^https:\/\//i.test(data.website))throw Error('Use an HTTPS website URL');
  const created=await api('/rest/v1/prospects?select=id',{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify(data)});
  if(!Array.isArray(created)||created.length!==1)throw Error('Not created');
  prospectForm.reset();await loadProspects();message('Outbound prospect saved.');
 }catch(error){message(error.message==='Use an HTTPS website URL'?'Enter a valid HTTPS business website URL.':'Unable to add prospect. Check details or permissions.');}
 finally{button.disabled=false;}
});
prospectFilter.addEventListener('change',renderProspects);
document.querySelector('#prospect-refresh').addEventListener('click',async()=>{
 if(!token)return;
 try{await loadProspects();message('Prospect tracker refreshed.');}catch{message('Unable to refresh tracker.');}
});

if(!configReady()){requestButton.disabled=true;message('CRM authentication is not configured.');}else{handleMagicLink();}
