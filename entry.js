import './target-menu.js?v=1';
const params=new URLSearchParams(location.hash.slice(1));
if(params.has('share')){
 const token=params.get('share');
 history.replaceState(null,'',location.pathname+location.search);
 await import('./guest-entry.js?v=2').then(m=>m.openGuest(token));
}else{
 await import('./auth.js?v=20261221-share1');
}
