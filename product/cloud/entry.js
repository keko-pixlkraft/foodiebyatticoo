const query=new URLSearchParams(location.search);
if(location.hostname==='cala-luma-foodie.vercel.app'&&!query.has('salesSession')&&!query.get('restaurant')){
 query.set('restaurant','cala-luma');
 history.replaceState(null,'',location.pathname+'?'+query+location.hash);
}
if(query.has('salesSession')){
 const result=await fetch('/local/sales-access',{cache:'no-store'});
 if(result.ok)await import('/app.js');
 else document.getElementById('app').textContent='Presentation unavailable. Sign in to the sales demo again.';
}else if(query.get('restaurant')==='aurel-house'){
 await import('/app.js');
}else{
 document.documentElement.dataset.connected='true';
 document.documentElement.dataset.online='true';
 const theme=document.createElement('link');
 theme.rel='stylesheet';theme.href='/studio.css';document.head.append(theme);
 await import('/bridge.js');
}
