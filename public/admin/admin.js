'use strict';
const cfg=window.TS_CONFIG||{};
const requestForm=document.querySelector('#request-code');
const verifyForm=document.querySelector('#verify-code');
const authPanel=document.querySelector('#auth-panel');
const status=document.querySelector('#status');
const list=document.querySelector('#leads');
const logout=document.querySelector('#logout');
const emailInput=document.querySelector('#founder-email');
const codeInput=document.querySelector('#login-code');
const requestButton=requestForm.querySelector('[type=submit]');
const verifyButton=verifyForm.querySelector('[type=submit]');
let token='',pendingEmail='',lastSent=0;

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
  if(Date.now()-lastSent<60000){message('Please wait at least one minute before requesting another code.');return;}
  requestButton.disabled=true;message('Requesting a code…');
  try{
    // create_user:false is vital: do not allow the CRM to register arbitrary accounts.
    await api('/auth/v1/otp',{method:'POST',body:JSON.stringify({email,create_user:false})});
    lastSent=Date.now();pendingEmail=email;codeInput.value='';
    requestForm.hidden=true;verifyForm.hidden=false;
    document.querySelector('#code-instructions').textContent='Enter the six-digit code sent to '+email+'. Check spam if needed.';
    message('If this email is eligible, a code has been sent. Enter it below.');
    codeInput.focus();
  }catch{message('Unable to send a code. Check the email address, then retry.');}
  finally{requestButton.disabled=false;}
});

verifyForm.addEventListener('submit',async event=>{
  event.preventDefault();
  const code=codeInput.value.trim();
  if(!/^\d{6}$/.test(code)){message('Enter the six-digit code from your email.');return;}
  verifyButton.disabled=true;message('Verifying code…');
  try{
    const result=await api('/auth/v1/verify',{method:'POST',body:JSON.stringify({email:pendingEmail,token:code,type:'email'})});
    if(!result?.access_token)throw Error('Missing session.');
    token=result.access_token;
    await loadLeads();
    verifyForm.reset();authPanel.hidden=true;logout.hidden=false;
  }catch(error){
    const wasAuthorized=Boolean(token);
    if(wasAuthorized){
      try{await api('/auth/v1/logout',{method:'POST'});}catch{}
      clearSession();requestForm.hidden=false;verifyForm.hidden=true;
      message('This email account is not authorized to access ThreeStack CRM, or the session could not be loaded.');
    }else{
      message('Code invalid or expired. Verify the six digits or request a new code.');
    }
  }finally{verifyButton.disabled=false;}
});

document.querySelector('#change-email').addEventListener('click',()=>{
  pendingEmail='';verifyForm.reset();verifyForm.hidden=true;requestForm.hidden=false;
  message('Enter an authorized founder email to request a code.');emailInput.focus();
});
logout.addEventListener('click',async()=>{
  try{if(token)await api('/auth/v1/logout',{method:'POST'});}catch{}
  clearSession();pendingEmail='';verifyForm.hidden=true;requestForm.hidden=false;
  message('Signed out.');emailInput.focus();
});
if(!configReady()){requestButton.disabled=true;message('CRM authentication is not configured. Contact ThreeStack support.');}
