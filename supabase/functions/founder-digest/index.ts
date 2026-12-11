const env=(k:string)=>Deno.env.get(k)||"";
Deno.serve(async(req)=>{
 const reply=(status:number)=>new Response(null,{status});
 if(req.method!=="POST")return reply(405);
 const secret=env("FOUNDER_DIGEST_SECRET"),given=req.headers.get("x-digest-secret")||"";
 if(secret.length<32||given.length!==secret.length)return reply(401);
 let diff=0;for(let i=0;i<secret.length;i++)diff|=secret.charCodeAt(i)^given.charCodeAt(i);if(diff)return reply(401);
 const base=env("SUPABASE_URL"),key=env("SUPABASE_SERVICE_ROLE_KEY"),resend=env("RESEND_API_KEY");if(!base||!key||!resend)return reply(503);
 const headers={apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"};
 const day=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Manila",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const today=new Date(day+"T00:00:00Z");if(!Number.isFinite(today.getTime()))return reply(500);
 const next=new Date(today.getTime()+3*86400000).toISOString().slice(0,10);
 const rest=(path:string,opts:RequestInit={})=>fetch(base+"/rest/v1/"+path,{...opts,headers:{...headers,...opts.headers},signal:AbortSignal.timeout(12000)});
 async function count(path:string){const r=await rest(path,{method:"HEAD",headers:{Prefer:"count=exact",Range:"0-0"}});const n=r.headers.get("content-range")?.match(/\/(\d+)$/);if(!r.ok||!n)throw Error("count");return Number(n[1]);}
 try{
 const counts=await Promise.all([count("agency_tasks?select=id&status=neq.Completed&due_date=lt."+day),count("agency_tasks?select=id&status=neq.Completed&due_date=eq."+day),count("prospects?select=id&stage=not.in.(Won,Lost,Do%20not%20contact)&next_follow_up=lte."+day),count("agency_tasks?select=id&status=neq.Completed&due_date=gt."+day+"&due_date=lte."+next)]);
 const claim=await rest("founder_digest_runs",{method:"POST",headers:{Prefer:"return=minimal"},body:JSON.stringify({digest_date:day,status:"Sending"})});if(claim.status===409)return reply(204);if(!claim.ok)return reply(500);
 let sent=false;try{const r=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:"Bearer "+resend,"Content-Type":"application/json","Idempotency-Key":"threestack-digest-"+day},body:JSON.stringify({from:"ThreeStack Reminders <onboarding@resend.dev>",to:["echanocedrick@gmail.com"],subject:"ThreeStack daily digest — "+day,text:"Overdue tasks: "+counts[0]+"\nTasks due today: "+counts[1]+"\nProspect follow-ups due: "+counts[2]+"\nTasks due next 3 days: "+counts[3]+"\n\nCRM: https://threestack-website.echanocedrick.workers.dev/admin/"}),signal:AbortSignal.timeout(10000)});sent=r.ok;}catch{}
 const saved=await rest("founder_digest_runs?digest_date=eq."+day,{method:"PATCH",body:JSON.stringify({status:sent?"Sent":"Failed"})});return reply(sent&&saved.ok?204:502);
 }catch{return reply(500);}
});