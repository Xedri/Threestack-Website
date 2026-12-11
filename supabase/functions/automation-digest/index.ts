Deno.serve(async(req)=>{
 const secret=Deno.env.get("FOUNDER_DIGEST_SECRET")||"",given=req.headers.get("x-digest-secret")||"";
 const out=(status:number,body:unknown)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
 if(req.method!=="POST")return out(405,{error:"method"});
 if(secret.length<32||given.length!==secret.length)return out(401,{error:"unauthorized"});
 let diff=0;for(let i=0;i<secret.length;i++)diff|=secret.charCodeAt(i)^given.charCodeAt(i);if(diff)return out(401,{error:"unauthorized"});
 const base=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");if(!base||!key)return out(503,{error:"configuration"});
 try{const r=await fetch(base+"/rest/v1/rpc/founder_digest_counts",{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:"{}",signal:AbortSignal.timeout(10000)});if(!r.ok)throw Error();return out(200,await r.json());}catch{return out(502,{error:"counts unavailable"});}
});