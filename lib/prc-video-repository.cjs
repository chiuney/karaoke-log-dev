"use strict";
// Inject an authenticated server-only Supabase client. Never import in browser.
function createRepository(client){
 const db=client.schema("karaoke_v13");
 async function one(query){
  const {data,error}=await query;
  if(error)throw new Error("repository_unavailable");
  return data;
 }
 const getMapping=id=>one(db.from("song_practice_videos").select("song_id,video_id,youtube_checked_at").eq("song_id",id).maybeSingle());
 return {
  getSong:id=>one(db.from("songs").select("id,title,artist").eq("id",id).maybeSingle()),
  getMapping,
  async insertFirst(row){
   await one(db.from("song_practice_videos").upsert(row,{onConflict:"song_id",ignoreDuplicates:true}));
   return getMapping(row.song_id);
  }
 };
}
module.exports={createRepository};
