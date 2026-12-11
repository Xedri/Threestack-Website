Deno.serve(async req=>{
const origin=Deno.env.get('SITE_ORIGIN')||'';const headers={'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Headers':'content-type, apikey','Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'};
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers});
if(!origin||req.headers.get('origin')!==origin)return reply(403,{error:'Forbidden'});
if(req.method==='OPTIONS')return new Response(null,{status:204,headers});if(req.method!=='POST')return reply(405,{error:'Method'});
try{const reader=req.body?.getReader();if(!reader)return reply(400,{error:'Missing body'});let raw='',size=0;const decoder=new TextDecoder();while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>12000){await reader.cancel();return reply(413,{error:'Too large'});}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();const b=JSON.parse(raw);const limits={name:120,email:254,phone:40,business:120,project:80,timeline:120,budget:100,goals:1000};const row:Record<string,string>={};for(const [k,max] of Object.entries(limits)){const v=b[k]??'';if(typeof v!=='string'||v.length>max)return reply(400,{error:'Invalid fields'});row[k]=v.trim();}
if(!row.name||!/^\S+@\S+\.\S+$/.test(row.email)||!row.project||b.consent!=='on'||typeof b.token!=='string'||!b.token||b.token.length>2048||b.pricing_region!=='INTL'||typeof b.display_currency!=='string'||! /^[A-Z]{3}$/.test(b.display_currency))return reply(400,{error:'Invalid fields'});row.pricing_region='INTL';row.display_currency=b.display_currency;
const secret=Deno.env.get('TURNSTILE_SECRET'),key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),url=Deno.env.get('SUPABASE_URL');if(!secret||!key||!url)return reply(503,{error:'Unavailable'});
const check=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret,response:b.token}),signal:AbortSignal.timeout(8000)});const verdict=await check.json();if(!verdict.success||verdict.hostname!==new URL(origin).hostname||verdict.action!=='inquiry')return reply(403,{error:'Verification failed'});
const h=await crypto.subtle.sign('HMAC',await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']),new TextEncoder().encode(row.email.toLowerCase()));const hash=Array.from(new Uint8Array(h),x=>x.toString(16).padStart(2,'0')).join('');
const auth={apikey:key,Authorization:'Bearer '+key,'Content-Type':'application/json'};const limit=await fetch(url+'/rest/v1/rpc/consume_inquiry_limit',{method:'POST',headers:auth,body:JSON.stringify({p_hash:hash}),signal:AbortSignal.timeout(5000)});if(!limit.ok)return reply(503,{error:'Unavailable'});if(await limit.json()!==true)return reply(429,{error:'Too many inquiries'});
const res=await fetch(url+'/rest/v1/leads?select=id',{method:'POST',headers:{...auth,Prefer:'return=representation'},body:JSON.stringify(row),signal:AbortSignal.timeout(5000)});if(!res.ok)return reply(503,{error:'Unavailable'});const result=await res.json();const leadId=result?.[0]?.id;
if(typeof leadId!=='string')return reply(503,{error:'Unavailable'});
// A notification is best-effort. The lead was already committed and must be acknowledged.
const resendKey=Deno.env.get('RESEND_API_KEY');
if(resendKey){
  try{
    const notify=await fetch('https://api.resend.com/emails',{
      method:'POST',
      headers:{
        Authorization:'Bearer '+resendKey,
        'Content-Type':'application/json',
        'Idempotency-Key':'threestack-lead-'+leadId
      },
      body:JSON.stringify({
        from:'ThreeStack Lead Alerts <onboarding@resend.dev>',
        to:['echanocedrick@gmail.com'],
        subject:'New ThreeStack website inquiry',
        text:'A new customer inquiry was received and saved successfully.\\nInquiry ID: '+leadId+'\\nOpen the private CRM: https://threestack-website.echanocedrick.workers.dev/admin/\\n\\nSign in as an authorized founder to view customer details.'
      }),
      signal:AbortSignal.timeout(6500)
    });
    if(!notify.ok){
      console.warn('Lead notification not accepted by Resend; status:',notify.status,'lead:',leadId);
    }else{
      console.info('Lead notification accepted by Resend for lead:',leadId);
    }
  }catch(error){
    console.warn('Lead notification request failed; lead saved:',leadId,'error:',error instanceof Error?error.name:'unknown');
  }
}else{
  console.warn('Lead notification skipped: RESEND_API_KEY missing; lead saved:',leadId);
}
return reply(201,{id:leadId});
}catch{return reply(400,{error:'Unable to process inquiry'});}
});