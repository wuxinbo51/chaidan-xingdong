/* Online leaderboard. Only identity/settings are stored locally; scores live on the server. */
(function(){
"use strict";
const ENDPOINT="https://snipfqffnfhxiuehjxqh.supabase.co/functions/v1/game-rank";
let game,mode=()=> "campaign",nickname=null,dialog,offset=0,loadSeq=0,pending=null,posting=false;
function get(k){try{return localStorage.getItem(k)}catch(_){return null}}
function put(k,v){try{localStorage.setItem(k,v)}catch(_){}}
const IDKEY="game-rank-guest-v2";
let token=get(IDKEY);
if(!/^[0-9a-f]{64}$/.test(token||"")){token=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,"0")).join("");put(IDKEY,token)}
function getName(){return (nickname&&nickname())||get("game-rank-nickname-v2")||"玩家-"+token.slice(0,4).toUpperCase()}
async function request(action,params={}){
 const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),12000);
 try{const r=await fetch(ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action,game,mode:mode(),token,...params}),signal:ctrl.signal});
 const data=await r.json();if(!r.ok)throw new Error(data.error||"Network error");return data}finally{clearTimeout(timer)}
}
function toast(message){
 let el=document.getElementById("gr-toast");if(!el){el=document.createElement("div");el.id="gr-toast";el.style.cssText="position:fixed;left:50%;bottom:8%;transform:translateX(-50%);padding:10px 15px;border:1px solid #76a8c8;border-radius:10px;background:#10263e;color:#fff;font:600 13px system-ui;z-index:99999;pointer-events:none";(document.fullscreenElement||document.body).append(el)}
 el.textContent=message;el.hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>{el.hidden=true},3200)
}
async function flush(){
 if(posting||!pending)return;posting=true;const row=pending;
 try{await request("submit",{mode:row.mode,nickname:row.name,score:row.score});if(pending===row)pending=null;toast("全服成绩已提交");if(dialog?.open)load()}catch(_){toast("全服成绩上传失败，可在排行榜重试")}finally{posting=false}
}
function submit(score,name){
 if(!Number.isSafeInteger(score)||score<0)return;
 let clean=Array.from(String(name||getName()).trim()).slice(0,12).join("")||"玩家";
 put("game-rank-nickname-v2",clean);
 pending={name:clean,score,mode:mode()};
 return flush()
}
function makeDialog(){
 dialog=document.createElement("dialog");dialog.id="gr-dialog";
 dialog.style.cssText="box-sizing:border-box;width:min(92vw,460px);max-height:90dvh;overflow:auto;padding:18px;background:#142b43;color:#edf7ff;border:1px solid #7598b2;border-radius:16px;font:14px system-ui;touch-action:pan-y;z-index:99999";
 dialog.innerHTML='<style>#gr-dialog::backdrop{background:#07121cdd}#gr-dialog *{box-sizing:border-box;touch-action:pan-y}#gr-dialog button{border:1px solid #567f9c;border-radius:9px;background:#254863;color:#edf7ff;padding:9px;font:700 13px system-ui;cursor:pointer}#gr-dialog button:disabled{opacity:.45}#gr-dialog input{min-width:0;width:100%;background:#0e2336;color:#fff;border:1px solid #628ca8;border-radius:8px;padding:9px;font:14px system-ui}#gr-dialog .gr-line{display:flex;align-items:center;gap:8px}#gr-dialog .gr-line button{flex:0 0 auto}#gr-dialog .gr-row{display:grid;grid-template-columns:46px 1fr auto;align-items:center;gap:8px;padding:11px 7px;border-bottom:1px solid #31506a}#gr-dialog .gr-row.me{background:#225b52;border-radius:7px}#gr-dialog .gr-row strong{color:#ffcf6b}#gr-dialog .gr-row span{overflow-wrap:anywhere}#gr-dialog .gr-muted{font-size:12px;color:#b6d1e6}</style><div class="gr-line" style="justify-content:space-between"><b style="font-size:23px;color:#ffcf70">🏆 全服排行榜</b><button data-gr="close">关闭</button></div><p class="gr-muted" data-gr="board"></p><div class="gr-line"><input aria-label="玩家昵称" maxlength="12" placeholder="设置昵称" data-gr="name"><button data-gr="save">保存昵称</button></div><p data-gr="status" class="gr-muted" aria-live="polite"></p><div data-gr="mine" style="padding:10px;background:#24465d;border-radius:9px"></div><div data-gr="rows"></div><div class="gr-line" style="margin-top:12px;justify-content:space-between"><button data-gr="prev">上一页</button><button data-gr="refresh">刷新</button><button data-gr="next">下一页</button></div><button data-gr="retry" style="width:100%;margin-top:8px" hidden>重试提交成绩</button><p class="gr-muted">全服共享成绩 · 每个玩家每个模式仅保留最高分</p>';
 dialog.addEventListener("click",e=>{const b=e.target.closest("button[data-gr]");if(!b)return;switch(b.dataset.gr){case"close":dialog.close();break;case"save":{let n=dialog.querySelector('[data-gr="name"]').value.trim();if(n){put("game-rank-nickname-v2",n);toast("昵称已保存，下次提交生效")}break}case"prev":offset=Math.max(0,offset-50);load();break;case"next":offset+=50;load();break;case"refresh":load();break;case"retry":flush();break}});
 (document.fullscreenElement||document.body).append(dialog)
}
const node=k=>dialog.querySelector('[data-gr="'+k+'"]');
async function load(){
 const seq=++loadSeq;node("status").textContent="正在获取全服排名…";node("retry").hidden=!pending;node("rows").textContent="";node("mine").textContent="";node("prev").disabled=true;node("next").disabled=true;
 try{const data=await request("list",{offset});if(seq!==loadSeq)return;
 node("status").textContent="全服实时数据";node("mine").textContent=data.me?"我的排名："+data.me.rank+" · 最高分 "+data.me.score:"我的排名：还没有提交有效成绩";
 if(!data.rows.length)node("rows").textContent=offset?"没有更多玩家了":"暂无玩家成绩，快来挑战第一名！";
 for(const r of data.rows){let row=document.createElement("div");row.className="gr-row"+(r.is_me?" me":"");const rank=document.createElement("b"),name=document.createElement("span"),score=document.createElement("strong");rank.textContent=r.rank<=3?["🥇","🥈","🥉"][r.rank-1]:String(r.rank);name.textContent=r.nickname+(r.is_me?"（我）":"");score.textContent=r.score;row.append(rank,name,score);node("rows").append(row)}
 node("prev").disabled=offset===0;node("next").disabled=data.rows.length<50;
 }catch(_){if(seq!==loadSeq)return;node("status").textContent="联网排行榜暂不可用，请刷新重试。";node("mine").textContent="未能获取线上成绩";node("prev").disabled=offset===0}
 node("retry").hidden=!pending
}
function open(){
 if(!dialog)makeDialog();
 const parent=document.fullscreenElement||document.body;if(dialog.parentElement!==parent){if(dialog.open)dialog.close();parent.append(dialog)}
 node("name").value=getName();node("board").textContent=({defuse:"拆弹行动", "extreme-launch":"极限弹射", "sky-vanguard":"苍穹行动", "gravity-courier":"引力快递"}[game]||game)+" · "+({easy:"简单模式",hard:"挑战模式",timed:"计时挑战",campaign:"正式挑战"}[mode()]||mode());
 offset=0;if(!dialog.open)dialog.showModal();load()
}
window.GameRank={configure(o){game=o.game;mode=typeof o.mode==="function"?o.mode:()=>o.mode||"campaign";nickname=typeof o.nickname==="function"?o.nickname:null},submit,open};
})();
