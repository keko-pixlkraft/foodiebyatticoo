const query=new URLSearchParams(location.search);
if(query.has('salesSession')||query.get('restaurant')==='aurel-house'){
 await import('/app.js');
}else{
 document.documentElement.dataset.connected='true';
 document.documentElement.dataset.online='true';
 const theme=document.createElement('link');
 theme.rel='stylesheet';theme.href='/studio.css';document.head.append(theme);
 await import('/bridge.js');
}
