(() => {
  const cfg=self.BFLAB_PUSH_CONFIG, box=document.getElementById('maintenancePush');
  if(!cfg?.enabled||!cfg?.firebase||!cfg?.vapidKey||!box)return;
  const toggle=document.getElementById('pushToggle'), stateText=document.getElementById('pushState'), status=document.getElementById('pushStatus'), form=document.getElementById('pushForm'), usage=document.getElementById('pushUsage'), endpoint=window.BFLAB_LINKS?.rider;
  if(!/^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(endpoint||''))return;
  const STORE='bflab_push_device_1',PENDING='bflab_push_pending_v2',LINKED='bflab_push_linked_v2',BOUND='bflab_push_bound_v8';
  const valid=x=>/^[A-F0-9]{64}$/.test(x||'');
  const hex=bytes=>Array.from(bytes,v=>v.toString(16).padStart(2,'0')).join('');
  const read=k=>{try{return localStorage.getItem(k)}catch{return null}};
  const write=(k,v)=>{try{localStorage.setItem(k,v);return true}catch{return false}};
  const remove=k=>{try{localStorage.removeItem(k)}catch{}};
  const message=x=>{status.textContent=x};
  let pair='',busy=false,msgPromise,corePromise,workerPromise,tokenPromise,tokenAt=0,desired=null,prefsPromise,prefsSecret='',prefDoc=null;
  const hasDevice=()=>/^[a-f0-9]{64}$/.test(read(STORE)||'');
  const registered=()=>read(LINKED)==='yes'&&hasDevice();
  const bound=()=>read(BOUND)==='yes'&&hasDevice();
  const enabled=()=>registered()&&('Notification'in window)&&Notification.permission==='granted';
  function render(){const actual=enabled(),on=desired===null?actual:desired;toggle.setAttribute('aria-checked',String(on));toggle.disabled=busy;stateText.textContent=busy?(on?'켜는 중…':'끄는 중…'):actual?'켜짐':registered()?'꺼짐 · 기기 권한이 꺼져 있음':'꺼짐';form.hidden=on||(!valid(pair)&&!hasDevice());}
  function setBusy(v,next=null){busy=v;desired=next;render()}
  function pending(){try{const x=JSON.parse(read(PENDING)||'null');return x&&valid(x.code)&&Date.now()-x.at<1800000?x:null}catch{return null}}
  window.BFLAB_prepareRiderLink=url=>{
    try{const state=hex(crypto.getRandomValues(new Uint8Array(32))).toUpperCase();write(PENDING,JSON.stringify({code:state,at:Date.now()}));const u=new URL(url);u.searchParams.set('pushState',state);return u.toString()}catch{return url}
  };
  function loadPair(){
    const q=new URLSearchParams(location.hash.slice(1)),link=(q.get('pair')||'').toUpperCase(),result=q.get('push');
    if(valid(link)){pair=link;write(PENDING,JSON.stringify({code:pair,at:Date.now(),usage:q.get('usage')}))}
    else if(result){remove(PENDING);pair='';if(result==='on'){write(LINKED,'yes');message('정비 알림 연결 완료!')}else if(result==='off'){remove(LINKED);message('정비 알림을 껐어요.')}else message('연결이 만료됐습니다. 기사 화면에서 다시 연결해 주세요.')}
    else pair=pending()?.code||'';
    const u=q.get('usage')||pending()?.usage;if(['delivery','general'].includes(u))usage.value=u;
    if(q.has('pair')||q.has('push'))history.replaceState(null,'',location.pathname+location.search);
    box.hidden=false;render();
    if(!result&&!status.textContent)message(enabled()?'이 기기에서 정비 알림을 받습니다.':(pair||hasDevice())?'스위치를 켜면 알림 허용을 진행합니다.':'알림을 켜려면 정비접수에 로그인한 후 알림 설정을 열어 주세요.');
  }
  loadPair();window.addEventListener('pageshow',()=>{if(!busy)loadPair()});
  window.addEventListener('hashchange',()=>{if(!busy)loadPair()});
  function loadScript(src){return new Promise((res,rej)=>{const s=document.createElement('script');s.src=src;s.onload=res;s.onerror=rej;document.head.appendChild(s)})}
  function core(){return corePromise||=(async()=>{if(!window.firebase)await loadScript('https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js');if(!firebase.apps.length)firebase.initializeApp(cfg.firebase);return firebase})()}
  function messaging(){return msgPromise||=(async()=>{await core();if(!window.firebase.messaging)await loadScript('https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js');if(!firebase.apps.length)firebase.initializeApp(cfg.firebase);const m=firebase.messaging();m.onMessage(p=>message(p.notification?.title||'정비 알림이 도착했습니다.'));return m;})()}
  function version(worker){return new Promise(resolve=>{if(!worker)return resolve(false);const ch=new MessageChannel(),timer=setTimeout(()=>resolve(false),1000);ch.port1.onmessage=e=>{clearTimeout(timer);resolve(e.data==='v8')};worker.postMessage('BFLAB_PUSH_VERSION',[ch.port2])})}
  function worker(){if(!workerPromise)workerPromise=(async()=>{const existing=await navigator.serviceWorker.getRegistration('./');if(existing&&await version(existing.active))return existing;const reg=await navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'});try{await reg.update()}catch{}for(let i=0;i<6;i++){if(await version(reg.active))return reg;await new Promise(r=>setTimeout(r,600))}throw Error('앱 업데이트를 위해 새로고침 후 다시 연결해 주세요.')})().catch(e=>{workerPromise=null;throw e});return workerPromise}
  function getDeviceToken(){if(!tokenPromise||Date.now()-tokenAt>300000){tokenAt=Date.now();tokenPromise=Promise.all([worker(),messaging()]).then(([reg,m])=>m.getToken({vapidKey:cfg.vapidKey,serviceWorkerRegistration:reg})).catch(e=>{tokenPromise=null;throw e})}return tokenPromise}
  // The anonymous UID may only read/write its own hash-keyed boolean setting.
  // No plate, rider name, phone, FCM token or key is stored in Firestore.
  async function preference(secret){
    if(!/^[a-f0-9]{64}$/.test(secret||''))throw Error('device missing');
    if(prefsPromise&&prefsSecret===secret)return prefsPromise;
    prefsSecret=secret;prefDoc=null;
    prefsPromise=(async()=>{await core();
      await Promise.all([window.firebase.auth?Promise.resolve():loadScript('https://www.gstatic.com/firebasejs/10.13.2/firebase-auth-compat.js'),window.firebase.firestore?Promise.resolve():loadScript('https://www.gstatic.com/firebasejs/10.13.2/firebase-firestore-compat.js')]);
      const auth=firebase.auth();await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
      let user=await new Promise((resolve,reject)=>{let unsub=auth.onAuthStateChanged(u=>{unsub();resolve(u)},reject)});
      if(!user)user=(await auth.signInAnonymously()).user;
      if(!user||!user.isAnonymous)throw Error('device auth');
      const hash=hex(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(secret))));
      const ref=firebase.firestore().collection('devicePreferences').doc(hash);
      return {ref,uid:user.uid};
    })().catch(e=>{prefsPromise=null;throw e});return prefsPromise
  }
  async function writePreference(on,secret=read(STORE)){
    const {ref,uid}=await preference(secret);await ref.set({owner:uid,enabled:!!on,updatedAt:firebase.firestore.FieldValue.serverTimestamp()});prefDoc=!!on;
  }
  let migrationPromise;
  function syncPreference(){
    if(migrationPromise||!hasDevice()||(!registered()&&!bound()))return migrationPromise;
    const secret=read(STORE);
    migrationPromise=(async()=>{const {ref}=await preference(secret);const snap=await ref.get({source:'server'});
      if(snap.exists){const data=snap.data();prefDoc=data.enabled===true;if(!busy){if(prefDoc)write(LINKED,'yes');else remove(LINKED);render()}}
      else if(registered()&&!busy){await writePreference(true,secret);write(BOUND,'yes');}
      if(snap.exists)write(BOUND,'yes');
    })().catch(()=>{}).finally(()=>{migrationPromise=null});return migrationPromise
  }
  // Prepare authorized settings and existing FCM app ahead of the next tap.
  if(hasDevice()){syncPreference();preference(read(STORE)).catch(()=>{})}
  if('Notification'in window&&Notification.permission==='granted'&&'serviceWorker'in navigator&&(valid(pair)||hasDevice())){if(registered())getDeviceToken().catch(()=>{});else Promise.all([worker(),messaging()]).catch(()=>{})}
  function post(fields){return new Promise((resolve,reject)=>{
    const requestId=hex(crypto.getRandomValues(new Uint8Array(16)));
    const frame=document.createElement('iframe');frame.name='bflab_push_'+requestId;frame.hidden=true;frame.title='정비 알림 설정 연결';document.body.appendChild(frame);
    const f=document.createElement('form');f.method='POST';f.action=endpoint;f.target=frame.name;f.hidden=true;
    for(const [name,value] of Object.entries({...fields,inlineRequest:requestId})){const input=document.createElement('input');input.type='hidden';input.name=name;input.value=value;f.appendChild(input)}
    let timer;const cleanup=()=>{clearTimeout(timer);window.removeEventListener('message',receive);f.remove();frame.remove()};
    const receive=e=>{if(!/^https:\/\/(?:[a-z0-9-]+-)?script[.]googleusercontent[.]com$/.test(e.origin)&&e.origin!=='https://script.google.com')return;const d=e.data;if(!d||d.type!=='bflab-push-result'||d.requestId!==requestId||!['on','off','retry'].includes(d.state))return;cleanup();resolve(d.state)};
    window.addEventListener('message',receive);timer=setTimeout(()=>{cleanup();reject(Error('timeout'))},20000);document.body.appendChild(f);f.submit();
  })}
  async function enable(){
    if(busy)return;loadPair();if(!valid(pair)&&!hasDevice()){message('기사 화면에서 알림 설정을 다시 열어 주세요.');return;}
    if(!('Notification'in window)||!('serviceWorker'in navigator))return message('지원되는 브라우저에서 앱을 홈 화면에 추가해 주세요.');
    const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1),standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone===true;
    if(ios&&!standalone)return message('아이폰은 홈 화면에 설치한 비플랩 앱으로 돌아가 알림 받기를 눌러 주세요. 설치 전이라면 홈 화면에 추가 후 기사 화면에서 다시 연결해 주세요.');
    setBusy(true,true);message('알림을 연결하고 있어요.');
    try{const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();if(permission!=='granted')return message('알림은 선택 사항입니다. 원하시면 앱 설정에서 허용해 주세요.');
      if(migrationPromise)await migrationPromise;
      const currentSecret=read(STORE);
      if(bound()&&currentSecret){await writePreference(true,currentSecret);write(LINKED,'yes');remove(PENDING);pair='';message('정비 알림이 켜졌어요.');return;}
      message('기기 연결 중…');const token=await getDeviceToken();if(!token)throw Error('기기 연결 실패');
      const existing=read(STORE),secret=/^[a-f0-9]{64}$/.test(existing||'')?existing:hex(crypto.getRandomValues(new Uint8Array(32)));if(!write(STORE,secret))throw Error('기기 저장소를 허용해 주세요.');
      const code=pair;const result=await post({action:valid(code)?'pushSubscribe':'pushResubscribe',code,usage:usage.value,token,deviceSecret:secret,consent:'yes'});if(result!=='on')throw Error('connect failed');write(BOUND,'yes');await writePreference(true,secret);write(LINKED,'yes');remove(PENDING);pair='';message('정비 알림이 켜졌어요.');
    }catch(err){message(err?.message==='timeout'?'서버 응답을 확인하지 못했어요. 잠시 후 다시 시도해 주세요.':err?.message?.startsWith('앱 업데이트')?err.message:'알림 등록에 실패했어요. 네트워크와 알림 권한을 확인해 주세요.')}finally{setBusy(false)}
  }
  async function disable(){if(busy)return;const secret=read(STORE);if(!secret){return message('이 기기의 연결 기록이 없습니다.')}setBusy(true,false);message('알림을 끄고 있어요.');try{if(migrationPromise)await migrationPromise;try{await writePreference(false,secret);write(BOUND,'yes')}catch(e){const result=await post({action:'pushUnsubscribe',deviceSecret:secret});if(result!=='off')throw Error('disconnect failed');remove(BOUND)}remove(LINKED);remove(PENDING);pair='';message('정비 알림을 껐어요.');}catch(e){message('알림 끄기 결과를 확인하지 못했어요. 잠시 후 다시 시도해 주세요.')}finally{setBusy(false)}}
  toggle.addEventListener('click',()=>enabled()?disable():enable());
  form.addEventListener('submit',e=>{e.preventDefault();if(!enabled())enable()});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)render()});
})();
