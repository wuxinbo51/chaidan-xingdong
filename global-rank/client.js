/* Online leaderboard. Only identity/settings are stored locally; scores live on the server. */
(function(){
"use strict";
const ENDPOINT="https://snipfqffnfhxiuehjxqh.supabase.co/functions/v1/game-rank";
let game,mode=()=> "campaign",nickname=null,dialog,offset=0,loadSeq=0,pending=null,posting=false,settlement=null,viewMode=null,identityDialog=null,onName=null,renameWork=null;
function get(k){try{return localStorage.getItem(k)}catch(_){return null}}
function put(k,v){try{localStorage.setItem(k,v)}catch(_){}}
const IDKEY="game-rank-guest-v2";
let token=get(IDKEY);
if(!/^[0-9a-f]{64}$/.test(token||"")){token=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,"0")).join("");put(IDKEY,token)}
const NAMEKEY="game-rank-nickname-v2", CONFIRMED="game-rank-name-confirmed-v1", DIRTY="game-rank-name-sync-v1";
let memoryName="",confirmed=false;
function cleanName(v){return Array.from(String(v??"").trim()).slice(0,12).join("")}
function validName(v){return !!v&&!/[\x00-\x1f\x7f]/.test(v)}
function getName(){return memoryName||get(NAMEKEY)||cleanName(nickname?.())||"玩家-"+token.slice(0,4).toUpperCase()}
function isConfirmed(){return confirmed||get(CONFIRMED)==="1"}
function applyName(n){memoryName=n;put(NAMEKEY,n);if(onName)onName(n)}
async function syncName(){
 if(renameWork)return renameWork;
 const n=get(DIRTY);if(!n)return true;
 renameWork=(async()=>{try{await request("rename",{nickname:n});if(get(DIRTY)===n)put(DIRTY,"");return true}catch(_){return false}finally{renameWork=null}})();
 return renameWork;
}
function saveName(value){
 const n=cleanName(value);if(!validName(n))return false;
 confirmed=true;put(CONFIRMED,"1");applyName(n);put(DIRTY,n);
 if(pending)pending.name=n;
 syncName().then(ok=>{if(dialog?.open){node("name").value=getName();if(ok)load();else toast("昵称已保存，联网后同步")}});return true;
}
function editName(first=false){
 if(identityDialog?.open)return;
 const d=document.createElement("dialog");identityDialog=d;d.id="gr-identity";
 d.style.cssText="box-sizing:border-box;width:min(92vw,420px);max-height:90dvh;overflow:auto;padding:24px;background:linear-gradient(155deg,#223e55,#102439);color:#edf7ff;border:1px solid #8fb1c7;border-radius:20px;font:15px system-ui;touch-action:pan-y;z-index:100000;text-align:center";
 d.innerHTML='<style>#gr-identity::backdrop{background:#071322ed}#gr-identity *{box-sizing:border-box;touch-action:manipulation}#gr-identity button,#gr-identity input{font:inherit;border-radius:10px;padding:12px;width:100%;min-width:0}#gr-identity input{background:#0c2236;border:1px solid #789bb5;color:white;text-align:center;user-select:text;-webkit-user-select:text}#gr-identity button{cursor:pointer;background:#284b66;color:#ecf8ff;border:1px solid #7199b8}#gr-identity button[data-n="confirm"]{background:#ffcd65;color:#362408;border-color:#ffdf9c;font-weight:800}#gr-identity button:disabled{opacity:.42;cursor:default}#gr-identity [hidden]{display:none!important}</style><div aria-hidden="true" style="font-size:36px;color:#ffd073">✦</div><h2 style="margin:10px 0;color:#ffd073">'+(first?'创建你的玩家身份':'修改玩家昵称')+'</h2><p style="color:#c6daea;font-size:13px;line-height:1.7">留下你的名字，挑战全服玩家！</p><form style="display:grid;gap:10px"><label for="gr-nickname" style="font-size:12px;text-align:left;color:#c8e2f4">玩家昵称 · 1–12 字</label><input id="gr-nickname" maxlength="12" autocomplete="off" autocapitalize="off" placeholder="输入你的昵称" required><button type="button" data-n="random">↻ 随机昵称</button><button type="submit" data-n="confirm">'+(first?'确认昵称 · 开始游戏':'保存昵称')+'</button><button type="button" data-n="cancel" '+(first?'hidden':'')+'>取消</button></form><p style="font-size:12px;color:#a6bfd3;margin-bottom:0">无需注册 · 四款游戏共用昵称 · 昵称将在排行榜公开</p>';
 const field=d.querySelector("input"),confirm=d.querySelector('[data-n="confirm"]'),form=d.querySelector("form");
 const initial=get(NAMEKEY)||cleanName(nickname?.());field.value=initial&&initial!=="玩家001"&&!/^玩家-[0-9A-F]{4}$/.test(initial)?initial:"";
 const update=()=>{confirm.disabled=!validName(cleanName(field.value))};field.addEventListener("input",update);
 d.querySelector('[data-n="random"]').onclick=()=>{const a=["星际旅者","追风少年","银河猎手","闪电队长","星尘飞行员","疾风先锋","极限挑战者","深空探险家"];field.value=a[Math.floor(Math.random()*a.length)]+String(Math.floor(Math.random()*90)+10);update()};
 d.querySelector('[data-n="cancel"]').onclick=()=>d.close();
 form.addEventListener("submit",e=>{e.preventDefault();if(saveName(field.value)){d.close();if(!first)toast("昵称已保存，原有成绩保留")}});
 d.addEventListener("cancel",e=>{if(first)e.preventDefault()});
 d.addEventListener("close",()=>{d.remove();if(identityDialog===d)identityDialog=null});
 (document.fullscreenElement||document.body).append(d);update();d.showModal();field.blur();
}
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
 try{await syncName();row.name=getName();await request("submit",{mode:row.mode,nickname:row.name,score:row.score});if(pending===row)pending=null;if(settlement===row)row.status="saved";toast("全服成绩已提交")}catch(_){if(settlement===row)row.status="failed";toast("全服成绩上传失败，可在排行榜重试")}finally{posting=false;if(dialog?.open)load();if(pending&&pending!==row)flush()}
}
function submit(score,name,options={}){
 if(!Number.isSafeInteger(score)||score<0)return;
 let clean=cleanName(getName())||"玩家";
 put("game-rank-nickname-v2",clean);
 const row={name:clean,score,mode:mode(),status:"uploading"};
 pending=row;
 if(options.auto!==false){settlement=row;setTimeout(()=>{if(settlement===row)open(true)},0)}
 return flush()
}
function makeDialog(){
 dialog=document.createElement("dialog");dialog.id="gr-dialog";
 dialog.style.cssText="box-sizing:border-box;width:min(92vw,460px);max-height:90dvh;overflow:auto;padding:18px;background:#142b43;color:#edf7ff;border:1px solid #7598b2;border-radius:16px;font:14px system-ui;touch-action:pan-y;z-index:99999";
 dialog.innerHTML='<style>#gr-dialog::backdrop{background:#07121cdd}#gr-dialog *{box-sizing:border-box;touch-action:pan-y}#gr-dialog button{border:1px solid #567f9c;border-radius:9px;background:#254863;color:#edf7ff;padding:9px;font:700 13px system-ui;cursor:pointer}#gr-dialog button:disabled{opacity:.45}#gr-dialog input{min-width:0;width:100%;background:#0e2336;color:#fff;border:1px solid #628ca8;border-radius:8px;padding:9px;font:14px system-ui}#gr-dialog .gr-line{display:flex;align-items:center;gap:8px}#gr-dialog .gr-line button{flex:0 0 auto}#gr-dialog [hidden]{display:none!important}#gr-dialog [data-gr="rows"]{max-height:32dvh;overflow-y:auto;overscroll-behavior:contain;-webkit-overflow-scrolling:touch}#gr-dialog [data-gr="continue"]{background:#ffd16e;color:#302109;border-color:#ffdd92;width:100%;margin-top:12px;font-size:15px;padding:12px}#gr-dialog .gr-row{display:grid;grid-template-columns:46px 1fr auto;align-items:center;gap:8px;padding:11px 7px;border-bottom:1px solid #31506a}#gr-dialog .gr-row.me{background:#225b52;border-radius:7px}#gr-dialog .gr-row strong{color:#ffcf6b}#gr-dialog .gr-row span{overflow-wrap:anywhere}#gr-dialog .gr-muted{font-size:12px;color:#b6d1e6}</style><div class="gr-line" style="justify-content:space-between"><b data-gr="title" style="font-size:23px;color:#ffcf70">🏆 全服排行榜</b><button data-gr="close">关闭</button></div><p class="gr-muted" data-gr="board"></p><section data-gr="summary" hidden style="background:linear-gradient(145deg,#264864,#10253a);border:1px solid #b98f52;border-radius:12px;padding:16px;text-align:center;margin:8px 0 12px"><div style="font-size:12px;color:#d2e6f4">本次通关成绩</div><strong data-gr="score" style="font-size:38px;color:#ffda82;display:block;line-height:1.4"></strong><div style="font-size:12px;color:#c0d9eb">当前全服排名（按个人最高分）</div><strong data-gr="rank" style="font-size:30px;color:#fff;display:block;line-height:1.5"></strong><div data-gr="best" style="font-size:13px;color:#cae8f3"></div><div data-gr="upload" style="font-size:12px;color:#ffd18a;margin-top:8px" aria-live="polite"></div></section><div class="gr-line"><input aria-label="玩家昵称" maxlength="12" placeholder="设置昵称" data-gr="name"><button data-gr="save">保存昵称</button></div><p data-gr="status" class="gr-muted" aria-live="polite"></p><div data-gr="mine" style="padding:10px;background:#24465d;border-radius:9px"></div><div data-gr="rows"></div><div class="gr-line" style="margin-top:12px;justify-content:space-between"><button data-gr="prev">上一页</button><button data-gr="refresh">刷新</button><button data-gr="next">下一页</button></div><button data-gr="retry" style="width:100%;margin-top:8px" hidden>重试提交成绩</button><p class="gr-muted">全服共享成绩 · 每个玩家每个模式仅保留最高分</p><button data-gr="continue" hidden>返回游戏结算 / 继续挑战</button>';
 dialog.addEventListener("click",e=>{const b=e.target.closest("button[data-gr]");if(!b)return;switch(b.dataset.gr){case"close":case"continue":dialog.close();break;case"save":{let n=cleanName(node("name").value);if(saveName(n))toast("昵称已保存，原有成绩保留");else toast("请输入有效昵称");break}case"prev":offset=Math.max(0,offset-50);load();break;case"next":offset+=50;load();break;case"refresh":load();break;case"retry":if(pending){pending.status="uploading";if(settlement===pending)node("upload").textContent="正在重新上传…";node("retry").disabled=true;flush()}break}});
 (document.fullscreenElement||document.body).append(dialog)
}
const node=k=>dialog.querySelector('[data-gr="'+k+'"]');
async function load(){
 const seq=++loadSeq, result=!node("summary").hidden?settlement:null, selectedMode=viewMode||mode();
 node("status").textContent="正在获取全服排名…";node("retry").hidden=!pending||pending.mode!==selectedMode;node("retry").disabled=posting;node("rows").textContent="";node("mine").textContent="";node("prev").disabled=true;node("next").disabled=true;
 if(result){node("rank").textContent="—";node("best").textContent="";node("upload").textContent=result.status==="saved"?"成绩已上传，正在确认排名…":result.status==="failed"?"本次成绩上传失败，请重试":"正在上传本次成绩…";if(posting&&result.status==="uploading")return;}
 try{const data=await request("list",{offset,mode:selectedMode});if(seq!==loadSeq)return;
 node("status").textContent="全服实时数据";node("mine").textContent=data.me?"我的排名："+data.me.rank+" · 最高分 "+data.me.score:"我的排名：还没有提交有效成绩";
 if(result){node("rank").textContent=data.me?"第 "+data.me.rank+" 名":"暂无排名";node("best").textContent=data.me?"个人最高分："+data.me.score:"尚无有效上榜成绩";node("upload").textContent=result.status==="saved"?"✓ 本次成绩已提交":result.status==="failed"?"上传失败 · 当前显示此前的有效排名":"本次成绩待确认";}
 if(!data.rows.length)node("rows").textContent=offset?"没有更多玩家了":"暂无玩家成绩，快来挑战第一名！";
 for(const r of data.rows){let row=document.createElement("div");row.className="gr-row"+(r.is_me?" me":"");const rank=document.createElement("b"),name=document.createElement("span"),score=document.createElement("strong");rank.textContent=r.rank<=3?["🥇","🥈","🥉"][r.rank-1]:String(r.rank);name.textContent=r.nickname+(r.is_me?"（我）":"");score.textContent=r.score;row.append(rank,name,score);node("rows").append(row)}
 node("prev").disabled=offset===0;node("next").disabled=data.rows.length<50;
 }catch(_){if(seq!==loadSeq)return;node("status").textContent="联网排行榜暂不可用，请刷新重试。";node("mine").textContent="未能获取线上成绩";node("prev").disabled=offset===0;if(result){node("rank").textContent="暂未获取";node("upload").textContent=result.status==="saved"?"成绩已提交，排名查询失败，请刷新":"成绩暂未确认，请重试"}}
 node("retry").hidden=!pending||pending.mode!==selectedMode;node("retry").disabled=posting
}
function open(showSettlement=false){
 if(!dialog)makeDialog();
 const result=showSettlement?settlement:null;viewMode=result?result.mode:mode();
 node("title").textContent=result?"🏆 通关结算":"🏆 全服排行榜";
 node("summary").hidden=!result;node("continue").hidden=!result;node("mine").hidden=!!result;
 if(result)node("score").textContent=result.score+(game==="gravity-courier"?" / 100":" 分");
 const parent=document.fullscreenElement||document.body;if(dialog.parentElement!==parent){if(dialog.open)dialog.close();parent.append(dialog)}
 node("name").value=getName();node("board").textContent=({defuse:"拆弹行动", "extreme-launch":"极限弹射", "sky-vanguard":"苍穹行动", "gravity-courier":"引力快递"}[game]||game)+" · "+({easy:"简单模式",hard:"挑战模式",timed:"计时挑战",campaign:"正式挑战"}[viewMode]||viewMode);
 offset=0;if(!dialog.open)dialog.showModal();load()
}
window.GameRank={configure(o){game=o.game;mode=typeof o.mode==="function"?o.mode:()=>o.mode||"campaign";nickname=typeof o.nickname==="function"?o.nickname:null;onName=typeof o.onName==="function"?o.onName:null;if(isConfirmed()){applyName(getName());if(get(DIRTY))syncName()}else editName(true)},submit,open,editName:()=>editName(!isConfirmed()),getName,saveName,isConfirmed};
window.addEventListener("storage",e=>{if(e.key===NAMEKEY&&validName(cleanName(e.newValue))){applyName(cleanName(e.newValue));if(dialog?.open)node("name").value=getName()}});
})();
