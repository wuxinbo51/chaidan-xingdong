/* Shared global leaderboard adapter. Configure using project URL + PUBLIC publishable key only.
   Load a supported Supabase JS v2 client before this file. Never embed a secret/service_role key.
   No local score storage or offline leaderboard fallback. */
window.createGlobalLeaderboard = function({url,key,game,mode}) {
 if (!window.supabase || !url || !key) throw new Error('全服榜暂未配置');
 const db=window.supabase.createClient(url,key);
 let signing=null;
 async function rpc(name,args){const {data,error}=await db.rpc(name,args);if(error)throw error;return data}
 async function session(){
   const {data,error}=await db.auth.getSession();if(error)throw error;
   if(data.session)return data.session;
   if(!signing)signing=db.auth.signInAnonymously().then(({data,error})=>{if(error)throw error;return data.session}).finally(()=>{signing=null});
   return signing;
 }
 const board={p_game:game,p_mode:mode};
 return Object.freeze({
   async submit(nickname,score){
      const clean=String(nickname??'').trim();
      if(!clean||Array.from(clean).length>12)throw new Error('请输入1–12字昵称');
      if(!Number.isSafeInteger(score)||score<0)throw new Error('无效成绩');
      await session();
      return rpc('game_rank_submit',{...board,p_nickname:clean,p_score:score});
   },
   async list(offset=0,limit=50){return rpc('game_rank_list',{...board,p_offset:offset,p_limit:limit})},
   async me(){const {data,error}=await db.auth.getSession();if(error)throw error;if(!data.session)return null;const rows=await rpc('game_rank_me',board);return rows[0]??null}
 });
};
