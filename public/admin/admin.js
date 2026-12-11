'use strict';
const cfg=window.TS_CONFIG||{};
const requestForm=document.querySelector('#request-code');
const authPanel=document.querySelector('#auth-panel');
const status=document.querySelector('#status');
const list=document.querySelector('#leads');
const logout=document.querySelector('#logout');
const emailInput=document.querySelector('#founder-email');
const requestButton=requestForm.querySelector('[type=submit]');
let token='',lastSent=0;
function message(value){status.textContent=value;}
function element(tag,value){const e=document.createElement(tag);e.textContent=value;return e;}
function clearSession(){token='';list.replaceChildren();document.querySelector('#prospects').replaceChildren();document.querySelector('#crm-stats').replaceChildren();document.querySelector('#crm-workspace').hidden=true;authPanel.hidden=false;logout.hidden=true;}
function configReady(){return typeof cfg.url==='string'&&cfg.url.startsWith('https://')&&typeof cfg.key==='string'&&cfg.key.length>10;}
async function api(path,options={}){
 if(!configReady())throw Error('Site configuration is unavailable.');
 const headers={apikey:cfg.key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{}),...options.headers};
 const res=await fetch(cfg.url+path,{...options,headers,cache:'no-store',signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw Error('Request failed ('+res.status+').');
 return res.status===204?null:res.json();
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
 }catch{
  message('Unable to request a link. Try again later or contact the site administrator.');
 }finally{requestButton.disabled=false;}
});
logout.addEventListener('click',async()=>{
 try{if(token)await api('/auth/v1/logout',{method:'POST'});}catch{}
 clearSession();message('Signed out.');emailInput.focus();
});
async function handleMagicLink(){
 // Supabase's default magic-link template returns a session in the URL fragment.
 // Strip sensitive data from browser history immediately before any network requests.
 const fragment=new URLSearchParams(window.location.hash.slice(1));
 const access=fragment.get('access_token');
 const returnedError=fragment.get('error');
 if(access||returnedError){
  window.history.replaceState(null,'',window.location.pathname+window.location.search);
 }
 if(returnedError){message('This sign-in link expired or could not be verified. Request a new link.');return;}
 if(!access)return;
 if(fragment.get('token_type')!=='bearer'){message('Invalid sign-in response. Request a new link.');return;}
 token=access;
 message('Verifying founder access…');
 try{
  await loadLeads();
  authPanel.hidden=true;logout.hidden=false;
 }catch{
  try{await api('/auth/v1/logout',{method:'POST'});}catch{}
  clearSession();
  message('This account is not an authorized founder, or the session could not be loaded. Try again.');
 }
}
if(!configReady()){requestButton.disabled=true;message('CRM authentication is not configured. Contact ThreeStack support.');}
else{handleMagicLink();}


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
  if(p.website){const link=element('a','Website / public page');link.href=p.website;link.rel='noopener noreferrer';link.target='_blank';a.append(link);}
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
