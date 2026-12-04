// Public list endpoint, submissions require possession of a high-entropy guest token.
// No service-role credential is ever sent to a browser. Browser-supplied scores are provisional.
const allowed = new Set(["defuse:timed","extreme-launch:easy","extreme-launch:hard","sky-vanguard:campaign","gravity-courier:campaign"]);
const origin = "https://wuxinbo51.github.io";
const headers = {"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"content-type, apikey, authorization, x-client-info","Vary":"Origin","Content-Type":"application/json","Cache-Control":"no-store"};
const response = (data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers});
const hash = async(token:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(token)))).map(x=>x.toString(16).padStart(2,"0")).join("");
async function rpc(name:string,args:Record<string,unknown>){
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!key)throw new Error("Backend configuration unavailable");
 const r=await fetch(url+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(args)});
 if(!r.ok)throw new Error("Database request failed");return await r.json();
}
Deno.serve(async req=>{
 if(req.headers.get("origin")&&req.headers.get("origin")!==origin)return response({error:"Origin not allowed"},403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(req.method!=="POST")return response({error:"Method not allowed"},405);
 try{
  const raw=await req.text();if(raw.length>2048)return response({error:"Request too large"},413);
  const b=JSON.parse(raw);if(!b||!allowed.has(b.game+":"+b.mode))return response({error:"Unknown leaderboard"},400);
  const token=typeof b.token==="string"&&/^[0-9a-f]{64}$/.test(b.token)?b.token:null;
  const base={p_game:b.game,p_mode:b.mode,p_hash:token?await hash(token):null};
  if(b.action==="list"){
   const offset=Number.isSafeInteger(b.offset)?Math.max(0,Math.min(100000,b.offset)):0;
   const rows=await rpc("game_rank_guest_list",{...base,p_offset:offset,p_limit:50});
   const me=token?await rpc("game_rank_guest_me",base):[];
   return response({rows,me:me[0]??null});
  }
  if(b.action==="submit"){
   if(!token||typeof b.nickname!=="string"||!Number.isSafeInteger(b.score)||b.score<0)return response({error:"Invalid score or player"},400);
   const name=b.nickname.trim();if(!name||Array.from(name).length>12||/[\x00-\x1f\x7f]/.test(name))return response({error:"Invalid nickname"},400);
   const ok=await rpc("game_rank_guest_submit",{...base,p_nickname:name,p_score:b.score});
   return ok?response({ok:true}):response({error:"Please retry after 3 seconds"},429);
  }
  return response({error:"Unknown action"},400);
 }catch(_){return response({error:"Leaderboard temporarily unavailable"},503)}
});
