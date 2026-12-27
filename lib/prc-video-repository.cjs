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
  async isRetired(id){return !!await one(db.from("song_practice_video_retirements").select("song_id").eq("song_id",id).maybeSingle());},
  listDue(cutoff,limit,cursor){
   let query=db.from("song_practice_videos").select("song_id,video_id,youtube_checked_at").lte("youtube_checked_at",cutoff);
   if(cursor){
    const id=cursor.song_id,at=cursor.youtube_checked_at;
    if(typeof at!=="string"||!/^[0-9T:.+Z-]+$/.test(at)||!Number.isFinite(Date.parse(at)))throw Error("invalid_cursor");
    if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw Error("invalid_cursor");
    query=query.or(`youtube_checked_at.gt.${at},and(youtube_checked_at.eq.${at},song_id.gt.${id})`);
   }
   return one(query.order("youtube_checked_at",{ascending:true}).order("song_id",{ascending:true}).limit(limit));
  },
  async refreshIfCurrent(row,date){
   const result=await one(db.from("song_practice_videos").update({youtube_checked_at:date,updated_at:date}).eq("song_id",row.song_id).eq("video_id",row.video_id).eq("youtube_checked_at",row.youtube_checked_at).select("song_id"));
   return result.length===1;
  },
  async retireIfCurrent(row){
   return await one(db.rpc("retire_song_practice_video",{p_song_id:row.song_id,p_video_id:row.video_id,p_checked_at:row.youtube_checked_at}))===true;
  },
  async insertFirst(row){
   await one(db.from("song_practice_videos").upsert(row,{onConflict:"song_id",ignoreDuplicates:true}));
   return getMapping(row.song_id);
  }
 };
}
module.exports={createRepository};
