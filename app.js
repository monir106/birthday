(() => {
  const cfg = window.BIRTHDAY_CONFIG;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  let supabaseClient = null;
  let audioBlob = null;
  let recorder = null;
  let chunks = [];
  let recordInterval = null;
  let recordSeconds = 0;
  let serverOffset = 0;
  let isUnlocked = false;
  let isPreviewMode = false;
  let countdownInterval = null;

  const hasSupabase = cfg.supabaseUrl?.startsWith('https://') && !cfg.supabaseUrl.includes('PASTE_') && cfg.supabaseAnonKey && !cfg.supabaseAnonKey.includes('PASTE_');
  if (hasSupabase) supabaseClient = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);

  function toast(msg){ const el=$('#toast'); el.textContent=msg; el.classList.add('show'); setTimeout(()=>el.classList.remove('show'),2600); }
  function showScreen(id){ $$('.screen').forEach(x=>x.classList.add('hidden')); $(id).classList.remove('hidden'); }
  function now(){ return new Date(Date.now()+serverOffset); }
  function pad(n){ return String(n).padStart(2,'0'); }

  function getOrCreateId(storage,key){
    try{
      let value=storage.getItem(key);
      if(!value){ value=crypto.randomUUID(); storage.setItem(key,value); }
      return value;
    }catch(e){ return crypto.randomUUID(); }
  }

  const visitorId=getOrCreateId(localStorage,'nijjuVisitorId');
  const sessionId=getOrCreateId(sessionStorage,'nijjuSessionId');
  const pageParams=new URLSearchParams(location.search);
  const suppliedInvite=pageParams.get('invite')||'';
  const validInvite=Boolean(cfg.inviteCode && suppliedInvite===cfg.inviteCode);
  const deviceType=/Mobi|Android|iPhone|iPad/i.test(navigator.userAgent)?'Mobile':'Desktop';

  function eventContext(){
    let referrer='Direct';
    try{ if(document.referrer) referrer=new URL(document.referrer).hostname; }catch(e){}
    return {
      visitor_id:visitorId,
      session_id:sessionId,
      invite_valid:validInvite,
      invite_label:validInvite?(cfg.inviteLabel||'Private invite'):'Normal link',
      device_type:deviceType,
      language:navigator.language||'',
      screen:`${screen.width}x${screen.height}`,
      referrer,
      local_time:new Date().toISOString()
    };
  }

  async function syncServerTime(){
    if(!supabaseClient) return;
    try{
      const {data,error}=await supabaseClient.rpc('get_server_time');
      if(error) throw error;
      const serverNow = new Date(data).getTime();
      serverOffset = serverNow - Date.now();
    }catch(e){ console.warn('Server time unavailable, using device time.',e); }
  }

  function stopCountdown(){
    if(countdownInterval){ clearInterval(countdownInterval); countdownInterval = null; }
  }

  function startCountdown(){
    stopCountdown();
    updateCountdown();
    countdownInterval = setInterval(updateCountdown,1000);
  }

  function updateCountdown(){
    const target = new Date(cfg.unlockAt).getTime();
    const diff = target - now().getTime();
    if(diff<=0){
      isUnlocked=true;
      stopCountdown();
      if(!document.querySelector('#experience:not(.hidden)')) showScreen('#welcomeScreen');
      return;
    }
    const d=Math.floor(diff/86400000), h=Math.floor(diff%86400000/3600000), m=Math.floor(diff%3600000/60000), s=Math.floor(diff%60000/1000);
    $('#days').textContent=pad(d); $('#hours').textContent=pad(h); $('#minutes').textContent=pad(m); $('#seconds').textContent=pad(s);
  }

  async function logEvent(eventName, metadata={}){
    if(!supabaseClient) return;
    try{
      await supabaseClient.from('birthday_events').insert({
        event_name:eventName,
        metadata:{...eventContext(),...metadata},
        user_agent:navigator.userAgent
      });
    }catch(e){ console.warn(e); }
  }

  function createStars(){
    const box=$('#stars'); for(let i=0;i<48;i++){ const s=document.createElement('span'); s.style.left=Math.random()*100+'%'; s.style.top=Math.random()*100+'%'; s.style.animationDelay=Math.random()*3+'s'; box.appendChild(s); }
  }

  function spawnHeart(){
    const layer=$('#floatingHearts'); if(!layer || $('#experience').classList.contains('hidden')) return;
    const h=document.createElement('span'); h.className='floating-heart'; h.textContent=Math.random()>.45?'♡':'♥';
    h.style.left=Math.random()*100+'%'; h.style.fontSize=(14+Math.random()*18)+'px'; h.style.animationDuration=(5+Math.random()*4)+'s';
    layer.appendChild(h); setTimeout(()=>h.remove(),9500);
  }

  function heartBurst(){
    for(let i=0;i<16;i++){ const h=document.createElement('span'); h.className='heart-burst'; h.textContent=i%2?'♡':'♥'; h.style.left='50%'; h.style.top='50%'; h.style.setProperty('--x',`${(Math.random()-.5)*280}px`); h.style.setProperty('--y',`${(Math.random()-.5)*240}px`); document.body.appendChild(h); setTimeout(()=>h.remove(),1100); }
  }

  setInterval(spawnHeart,1300);

  function setMusicState(playing){ $('#musicVisualizer').classList.toggle('playing',playing); $('#soundToggle').classList.toggle('playing',playing); $('#soundIcon').textContent=playing?'❚❚':'♫'; }

  function confettiBurst(){
    if(typeof confetti!=='function') return;
    confetti({particleCount:140,spread:85,origin:{y:.62}});
    setTimeout(()=>confetti({particleCount:70,spread:110,origin:{x:.2,y:.5}}),260);
    setTimeout(()=>confetti({particleCount:70,spread:110,origin:{x:.8,y:.5}}),480);
  }

  async function sha256(value){
    const data = new TextEncoder().encode(value);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
  }

  function enablePreview(){
    isPreviewMode = true;
    isUnlocked = true;
    sessionStorage.setItem('nijjuPreviewUnlocked','1');
    stopCountdown();
    $('#previewModal').classList.add('hidden');
    showScreen('#welcomeScreen');
    if(!document.querySelector('.preview-badge')){
      const badge=document.createElement('div');
      badge.className='preview-badge';
      badge.textContent='OWNER PREVIEW MODE';
      document.body.appendChild(badge);
    }
    logEvent('owner_preview_opened');
  }

  async function init(){
    createStars(); await syncServerTime();
    const params = pageParams;
    const previewRequested = params.get('preview') === '1';
    const previewAlreadyOpen = sessionStorage.getItem('nijjuPreviewUnlocked') === '1';
    const target = new Date(cfg.unlockAt).getTime();
    isUnlocked = now().getTime() >= target;

    setTimeout(()=>{
      const surpriseAlreadyOpen = sessionStorage.getItem('nijjuSurpriseOpened') === '1';
      if(previewRequested && previewAlreadyOpen){
        enablePreview();
        if(surpriseAlreadyOpen) showScreen('#experience');
        return;
      }
      if(previewRequested){
        showScreen('#lockedScreen');
        startCountdown();
        $('#previewModal').classList.remove('hidden');
        setTimeout(()=>$('#previewPassword').focus(),80);
        return;
      }
      if(isUnlocked){
        stopCountdown();
        showScreen(sessionStorage.getItem('nijjuSurpriseOpened') === '1' ? '#experience' : '#welcomeScreen');
      }
      else { showScreen('#lockedScreen'); startCountdown(); }
    },900);
    await logEvent(isUnlocked?'birthday_page_opened':'countdown_page_opened',{preview_requested:previewRequested});
    if(validInvite && !previewRequested){
      const firstInviteKey=`inviteOpened:${cfg.inviteCode}`;
      const firstOnThisBrowser=localStorage.getItem(firstInviteKey)!=='1';
      await logEvent('private_invite_opened',{first_on_browser:firstOnThisBrowser});
      try{ localStorage.setItem(firstInviteKey,'1'); }catch(e){}
    }
  }

  $('#previewUnlockBtn').addEventListener('click',async()=>{
    const value=$('#previewPassword').value;
    if(!value){ $('#previewError').textContent='Please enter the preview password.'; return; }
    const hash=await sha256(value);
    if(hash===cfg.previewPasswordHash){ $('#previewError').textContent=''; enablePreview(); }
    else{ $('#previewError').textContent='Incorrect password. Please try again.'; $('#previewPassword').select(); }
  });
  $('#previewPassword').addEventListener('keydown',e=>{ if(e.key==='Enter') $('#previewUnlockBtn').click(); });
  $('#previewCancelBtn').addEventListener('click',()=>{ location.href=location.pathname; });

  $('#openSurpriseBtn').addEventListener('click',async()=>{
    stopCountdown();
    sessionStorage.setItem('nijjuSurpriseOpened','1');
    const music=$('#bgMusic');
    try{
      music.volume=0.38;
      await music.play();
      setMusicState(true);
    }catch(e){ console.warn('Music starts after tapping the music button.',e); }
    showScreen('#experience'); confettiBurst(); await logEvent('surprise_opened',{identified_by:validInvite?'private_invite_link':'normal_link'});
    setTimeout(()=>$('#wishSection').scrollIntoView({behavior:'smooth'}),40);
  });

  $$('.next-btn').forEach(btn=>btn.addEventListener('click',()=>$('#'+btn.dataset.next).scrollIntoView({behavior:'smooth'})));
  $$('.progress-dot').forEach(btn=>btn.addEventListener('click',()=>$('#'+btn.dataset.target).scrollIntoView({behavior:'smooth'})));
  const observer=new IntersectionObserver(entries=>entries.forEach(e=>{ if(e.isIntersecting){ $$('.progress-dot').forEach(d=>d.classList.toggle('active',d.dataset.target===e.target.id)); $$('.mobile-nav-btn').forEach(d=>d.classList.toggle('active',d.dataset.target===e.target.id)); } }),{threshold:.55});
  $$('.story-section').forEach(s=>observer.observe(s));


  const premiumWishes = [
    "May this year bring calm days, kind people and beautiful progress.",
    "May every step ahead take you closer to something you truly deserve.",
    "May your smile stay effortless and your heart stay peaceful.",
    "May new beginnings surprise you in the best possible way. ✨"
  ];
  let wishIndex = 0;
  const revealWishBtn = $('#revealWishBtn');
  if(revealWishBtn){
    revealWishBtn.addEventListener('click', async()=>{
      $('#capsuleText').textContent = premiumWishes[wishIndex % premiumWishes.length];
      wishIndex++;
      $('#wishCapsule').classList.remove('revealed');
      void $('#wishCapsule').offsetWidth;
      $('#wishCapsule').classList.add('revealed');
      revealWishBtn.textContent = wishIndex >= premiumWishes.length ? 'Again' : 'Another';
      await logEvent('wish_capsule_revealed',{number:wishIndex});
    });
  }

  function updateScrollProgress(){
    const max=document.documentElement.scrollHeight-window.innerHeight;
    const pct=max>0?(window.scrollY/max)*100:0;
    const bar=$('#scrollProgress'); if(bar) bar.style.width=Math.min(100,Math.max(0,pct))+'%';
  }
  window.addEventListener('scroll',updateScrollProgress,{passive:true});
  window.addEventListener('resize',updateScrollProgress);

  $$('.mobile-nav-btn').forEach(btn=>btn.addEventListener('click',()=>$('#'+btn.dataset.target).scrollIntoView({behavior:'smooth'})));

  $('#lightCandlesBtn').addEventListener('click',async()=>{
    $('#candles').classList.remove('out'); $('#candles').classList.add('lit'); $('#blowCandlesBtn').disabled=false; $('#cakeMessage').textContent='Candles are glowing… now make a wish ✨'; await logEvent('candles_lit');
  });
  $('#blowCandlesBtn').addEventListener('click',async()=>{
    $('#candles').classList.remove('lit'); $('#candles').classList.add('out'); $('#blowCandlesBtn').disabled=true; $('#cakeMessage').textContent='May that wish find its way to you. Happy Birthday! 🎉'; confettiBurst(); await logEvent('candles_blown');
  });

  $$('.gift-item').forEach(g=>g.addEventListener('click',async()=>{
    g.classList.add('opened'); $('#giftMessage').textContent=g.dataset.message; await logEvent('gift_opened',{gift:g.querySelector('b').textContent});
  }));

  $('#replyText').addEventListener('input',e=>$('#charCount').textContent=e.target.value.length);

  function resetRecording(){
    audioBlob=null; chunks=[]; recordSeconds=0; $('#recordTimer').textContent='00:00'; $('#audioPreviewWrap').classList.add('hidden'); $('#audioPreview').removeAttribute('src'); $('#recordBtn').textContent='🎙️ Start Recording'; $('#recordBtn').classList.remove('recording');
  }

  $('#recordBtn').addEventListener('click',async()=>{
    if(recorder?.state==='recording'){ recorder.stop(); return; }
    if(!navigator.mediaDevices?.getUserMedia){ toast('Voice recording is not supported on this browser.'); return; }
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:true});
      const mimeType=MediaRecorder.isTypeSupported('audio/webm;codecs=opus')?'audio/webm;codecs=opus':'audio/webm';
      recorder=new MediaRecorder(stream,{mimeType}); chunks=[]; recordSeconds=0;
      recorder.ondataavailable=e=>{ if(e.data.size) chunks.push(e.data); };
      recorder.onstop=()=>{ clearInterval(recordInterval); stream.getTracks().forEach(t=>t.stop()); audioBlob=new Blob(chunks,{type:mimeType}); $('#audioPreview').src=URL.createObjectURL(audioBlob); $('#audioPreviewWrap').classList.remove('hidden'); $('#recordBtn').textContent='🎙️ Re-record'; $('#recordBtn').classList.remove('recording'); };
      recorder.start(); $('#recordBtn').textContent='⏹ Stop Recording'; $('#recordBtn').classList.add('recording');
      recordInterval=setInterval(()=>{ recordSeconds++; $('#recordTimer').textContent=`${pad(Math.floor(recordSeconds/60))}:${pad(recordSeconds%60)}`; if(recordSeconds>=60 && recorder.state==='recording') recorder.stop(); },1000);
    }catch(e){ toast('Microphone permission was not granted.'); }
  });

  $('#deleteRecordingBtn').addEventListener('click',resetRecording);

  async function uploadVoice(){
    if(!audioBlob) return null;
    const fileName=`reply-${crypto.randomUUID()}.webm`;
    const {error}=await supabaseClient.storage.from('birthday-voice-replies').upload(fileName,audioBlob,{contentType:audioBlob.type,upsert:false});
    if(error) throw error;
    return fileName;
  }

  $('#replyForm').addEventListener('submit',async e=>{
    e.preventDefault();
    const text=$('#replyText').value.trim();
    if(!text && !audioBlob){ toast('Please type a message or record a voice reply.'); return; }
    if(!supabaseClient){ $('#replyStatus').textContent='Supabase is not configured yet. Add your project URL and key in config.js.'; return; }
    const btn=$('#sendReplyBtn'); btn.disabled=true; btn.textContent='Sending…'; $('#replyStatus').textContent='';
    try{
      const voicePath=await uploadVoice();
      const {error}=await supabaseClient.from('birthday_replies').insert({recipient_name:cfg.recipientName,message:text||null,voice_path:voicePath,source:'birthday-site'});
      if(error) throw error;
      await logEvent('reply_submitted',{has_text:!!text,has_voice:!!voicePath});
      $('#replyForm').innerHTML=`<div class="success-card"><h3>Message sent 💌</h3><p>Thank you for leaving a little message. ✨</p></div>`;
      $('#successModal').classList.remove('hidden'); heartBurst(); confettiBurst();
    }catch(err){ console.error(err); $('#replyStatus').textContent='Could not send the reply. Please check the internet connection and try again.'; btn.disabled=false; btn.textContent='Send Reply ✨'; }
  });

  $('#soundToggle').addEventListener('click',async()=>{
    const music=$('#bgMusic');
    music.volume=0.38;
    if(music.paused){
      try{await music.play(); setMusicState(true); toast('Birthday music on 🎵');}
      catch(e){toast('Tap again to start the music.');}
    }
    else{music.pause(); setMusicState(false); toast('Music paused');}
  });

  $('#closeSuccessBtn').addEventListener('click',()=>$('#successModal').classList.add('hidden'));
  $('#successModal').addEventListener('click',e=>{ if(e.target.id==='successModal') $('#successModal').classList.add('hidden'); });
  $('#bgMusic').addEventListener('pause',()=>setMusicState(false));
  $('#bgMusic').addEventListener('play',()=>setMusicState(true));

  if('serviceWorker' in navigator && location.protocol.startsWith('http')){ window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{})); }


  // V8 cinematic intro and premium reveal motion
  const cinematicIntro = $('#cinematicIntro');
  if(cinematicIntro){
    const dismissIntro = () => cinematicIntro.classList.add('hide');
    window.addEventListener('load',()=>setTimeout(dismissIntro,1150),{once:true});
    cinematicIntro.addEventListener('click',dismissIntro);
    setTimeout(dismissIntro,2600);
  }

  const revealObserver = new IntersectionObserver(entries=>{
    entries.forEach(entry=>{
      if(entry.isIntersecting) entry.target.classList.add('section-visible');
    });
  },{threshold:.18});
  $$('.story-section').forEach(section=>revealObserver.observe(section));

  const premiumHero = document.querySelector('.premium-hero');
  if(premiumHero && matchMedia('(hover:hover) and (pointer:fine)').matches){
    premiumHero.addEventListener('pointermove',e=>{
      const r=premiumHero.getBoundingClientRect();
      const rx=((e.clientY-r.top)/r.height-.5)*-4;
      const ry=((e.clientX-r.left)/r.width-.5)*5;
      premiumHero.style.transform=`perspective(900px) rotateX(${rx}deg) rotateY(${ry}deg)`;
    });
    premiumHero.addEventListener('pointerleave',()=>premiumHero.style.transform='');
  }

  updateScrollProgress();
  init();
})();
