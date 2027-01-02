import {ISOLATED_ORIGIN,FIXTURE_ID,FIXTURE_EMAIL,isFixtureUser,isolatedAuthFetch} from './prc-isolated-email/auth.js';
export function createComparisonAuth({createClient,fetchImpl=fetch,now=Date.now,onRevoke=()=>{}}){
 let current=null,generation=0,timer;
 function revoke(){generation++;current=null;clearTimeout(timer);onRevoke();}
 const allowed=()=>!!current&&current.expiresAt>now()/1000;
 async function login(password){
  revoke();const g=generation;
  const client=createClient(ISOLATED_ORIGIN,'sb_publishable_6RS2uJrk9yi5CL-dT1Ddgw_TxKoONtt',{auth:{flowType:'pkce',persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:isolatedAuthFetch(fetchImpl)}});
  const {data,error}=await client.auth.signInWithPassword({email:FIXTURE_EMAIL,password});
  const s=data?.session;
  if(error||!isFixtureUser(data?.user)||!isFixtureUser(s?.user)||!s.access_token||!Number.isFinite(s.expires_at)||s.expires_at<=now()/1000)throw Error('AUTH_DENIED');
  const u=await client.auth.getUser();if(u.error||!isFixtureUser(u.data?.user))throw Error('AUTH_DENIED');
  const f=await client.rpc('get_my_features');if(f.error||!Array.isArray(f.data)||!f.data.includes('singing_practice'))throw Error('AUTH_DENIED');
  const flags=await client.rpc('list_feature_flags');if(flags.error||!Array.isArray(flags.data)||!flags.data.some(x=>x.feature_key==='singing_practice'&&typeof x.release_status==='string'&&x.release_status!=='off'))throw Error('AUTH_DENIED');
  if(g!==generation||s.expires_at<=now()/1000)throw Error('AUTH_EXPIRED');
  current={client,expiresAt:s.expires_at};timer=setTimeout(revoke,Math.min(2147483647,Math.max(0,s.expires_at*1000-now())));
 }
 async function logout(){const c=current?.client;revoke();if(c)await c.auth.signOut({scope:'local'});}
 return Object.freeze({allowed,login,logout,revoke});
}
