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
function clearSession(){token='';list.replaceChildren();authPanel.hidden=false;logout.hidden=true;}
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
