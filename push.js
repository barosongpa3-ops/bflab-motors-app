(() => {
  const cfg=self.BFLAB_PUSH_CONFIG, box=document.getElementById('maintenancePush');
  if(!cfg?.enabled||!cfg?.firebase||!cfg?.vapidKey||!box)return;
  const status=document.getElementById('pushStatus'), form=document.getElementById('pushForm'), usage=document.getElementById('pushUsage'), endpoint=window.BFLAB_LINKS?.rider;
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint||''))return;
  const STORE='bflab_push_device_1',PENDING='bflab_push_pending_v2',LINKED='bflab_push_linked_v2';
  const valid=x=>/^[A-F0-9]{64}$/.test(x||'');
  const hex=bytes=>Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
  const read=k=>{try{return localStorage.getItem(k)}catch{return null}};
  const write=(k,v)=>{try{localStorage.setItem(k,v);return true}catch{return false}};
  const remove=k=>{try{localStorage.removeItem(k)}catch{}};
  const message=x=>{status.textContent=x};
  let pair='',busy=false,msgPromise;
  function pending(){try{const x=JSON.parse(read(PENDING)||'null');return x&&valid(x.code)&&Date.now()-x.at<1800000?x:null}catch{return null}}
  window.BFLAB_prepareRiderLink=url=>{
    try{const state=hex(crypto.getRandomValues(new Uint8Array(32))).toUpperCase();write(PENDING,JSON.stringify({code:state,at:Date.now()}));const u=new URL(url);u.searchParams.set('pushState',state);return u.toString()}catch{return url}
  };
  function loadPair(){
    const q=new URLSearchParams(location.hash.slice(1)),link=(q.get('pair')||'').toUpperCase(),result=q.get('push');
    if(valid(link)){pair=link;write(PENDING,JSON.stringify({code:pair,at:Date.now(),usage:q.get('usage')}))}
    else if(result){remove(PENDING);pair='';if(result==='on'){write(LINKED,'yes');message('정비 알림 연결 완료!')}else if(result==='off'){remove(LINKED);remove(STORE);message('정비 알림을 껐어요.')}else message('연결이 만료됐습니다. 기사 화면에서 다시 연결해 주세요.')}
    else pair=pending()?.code||'';
    const u=q.get('usage')||pending()?.usage;if(['delivery','general'].includes(u))usage.value=u;
    if(q.has('pair')||q.has('push'))history.replaceState(null,'',location.pathname+location.search);
    form.hidden=!valid(pair);box.hidden=false;
    if(!result&&!status.textContent)message(read(LINKED)==='yes'?'알림 연결됨. 설정에서 끌 수 있어요.':pair?'기사 화면에서 알림 연결을 선택하셨다면 아래 버튼으로 허용해 주세요.':'정비접수에서 로그인 후 알림 받기를 선택해 주세요.');
  }
  loadPair();window.addEventListener('pageshow',()=>{if(!busy)loadPair()});
  window.addEventListener('hashchange',()=>{if(!busy)loadPair()});
  function loadScript(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=rej;document.head.appendChild(s)})}
  function messaging(){return msgPromise||=(async()=>{if(!window.firebase)await loadScript('https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js');if(!window.firebase.messaging)await loadScript('https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js');if(!firebase.apps.length)firebase.initializeApp(cfg.firebase);const m=firebase.messaging();m.onMessage(p=>message(p.notification?.title||'정비 알림이 도착했습니다.'));return m;})()}
  function version(worker){return new Promise(resolve=>{if(!worker)return resolve(false);const ch=new MessageChannel(),timer=setTimeout(()=>resolve(false),1000);ch.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data==='v4')};worker.postMessage('BFLAB_PUSH_VERSION',[ch.port2])})}
  async function worker(){const reg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});try{await reg.update()}catch{}for(let i=0;i<6;i++){if(await version(reg.active))return reg;await new Promise(r=>setTimeout(r,600))}throw Error('앱 업데이트를 위해 새로고침 후 다시 연결해 주세요.')}
  function post(fields){const f=document.createElement('form');f.method='POST';f.action=endpoint;f.target='_self';for(const [name,value] of Object.entries(fields)){const input=document.createElement('input');input.type='hidden';input.name=name;input.value=value;f.appendChild(input)}document.body.append(f);f.submit()}
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(busy)return;loadPair();if(!valid(pair))return message('기사 화면에서 다시 연결해 주세요.');
    if(!('Notification'in window)||!('serviceWorker'in navigator))return message('지원되는 브라우저에서 앱을 홈 화면에 추가해 주세요.');
    const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1),standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
    if(ios&&!standalone)return message('아이폰은 홈 화면에 설치한 비플랩 앱으로 돌아가 알림 받기를 눌러 주세요. 설치 전이라면 홈 화면에 추가 후 기사 화면에서 다시 연결해 주세요.');
    busy=true;
    try{const permission=await Notification.requestPermission();if(permission!=='granted')return message('알림은 선택 사항입니다. 원하시면 앱 설정에서 허용해 주세요.');
      message('기기 연결 중…');const reg=await worker(),m=await messaging(),token=await m.getToken({vapidKey:cfg.vapidKey,serviceWorkerRegistration:reg});if(!token)throw Error('기기 연결 실패');
      const existing=read(STORE),secret=/^[a-f0-9]{64}$/.test(existing||'')?existing:hex(crypto.getRandomValues(new Uint8Array(32)));if(!write(STORE,secret))throw Error('기기 저장소를 허용해 주세요.');
      const code=pair;remove(PENDING);post({action:'pushSubscribe',code,usage:usage.value,token,deviceSecret:secret,consent:'yes'});
    }catch(err){message(err?.message?.startsWith('앱 업데이트')?err.message:'알림 등록에 실패했습니다. 네트워크와 알림 권한을 확인해 주세요.')}finally{busy=false}
  });
  document.getElementById('pushDisable').addEventListener('click',async()=>{if(busy)return;const secret=read(STORE);if(!secret){return message('이 기기의 연결 기록이 없습니다. 기기 설정에서 알림을 끌 수 있어요.')}busy=true;try{const m=await messaging();await m.deleteToken()}catch{}post({action:'pushUnsubscribe',deviceSecret:secret})});
})();
