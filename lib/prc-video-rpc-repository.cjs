"use strict";
// Public invoker RPC with service_role-only EXECUTE; private schema stays unexposed.
function createRpcRepository(client){
 async function call(p_action,args={}){
  const {data,error}=await client.rpc("prc_video_mapping",{p_action,...args});
  if(error)throw Error("repository_unavailable");
  return data;
 }
 function keys(row){return {p_song_id:row.song_id,p_video_id:row.video_id,p_checked_at:row.youtube_checked_at};}
 return {
  getMapping:id=>call("mapping",{p_song_id:id}),
  isRetired:id=>call("retired",{p_song_id:id}),
  insertFirst:row=>call("insert_first",keys(row)),
  listDue:(cutoff,limit,cursor)=>call("due",{p_cutoff:cutoff,p_limit:limit,...(cursor?{p_cursor_id:cursor.song_id,p_cursor_at:cursor.youtube_checked_at}:{})}),
  refreshIfCurrent:(row,date)=>call("refresh",{...keys(row),p_new_checked_at:date}),
  retireIfCurrent:row=>call("retire",keys(row))
 };
}
module.exports={createRpcRepository};
