(() => {
  const cfg = window.BIRTHDAY_CONFIG;
  const $ = s => document.querySelector(s);
  const ok = cfg.supabaseUrl?.startsWith('https://') && !cfg.supabaseUrl.includes('PASTE_');
  if (!ok) { $('#adminStatus').textContent = 'Configure Supabase in config.js first.'; return; }
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);

  const esc = (v='') => String(v).replace(/[&<>'"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
  const meta = row => row && typeof row.metadata === 'object' && row.metadata ? row.metadata : {};
  const fmt = v => v ? new Date(v).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}) : '—';
  const clock = v => v ? new Date(v).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}) : '—';
  const duration = sec => { sec=Number(sec)||0; const m=Math.floor(sec/60),s=sec%60; return m?`${m}m ${s}s`:`${s}s`; };
  const browser = ua => /Edg\//.test(ua)?'Edge':/OPR\//.test(ua)?'Opera':/CriOS|Chrome\//.test(ua)?'Chrome':/Firefox\//.test(ua)?'Firefox':/Safari\//.test(ua)?'Safari':'Browser';

  const labels={
    countdown_page_opened:'Countdown opened',birthday_page_opened:'Birthday page opened',private_invite_opened:'Private link opened',visitor_name_entered:'Name entered',visitor_name_skipped:'Name skipped',location_shared:'Location shared',location_not_shared:'Location not shared',surprise_opened:'Surprise opened',section_reached:'Section reached',section_time:'Section viewed',wish_capsule_revealed:'Wish revealed',candles_lit:'Candles lit',candles_blown:'Candles blown',gift_opened:'Gift opened',reply_typing_started:'Started typing a reply',reply_submitted:'Reply sent',voice_recording_started:'Voice recording started',voice_recording_stopped:'Voice recording stopped',music_played:'Music played',music_paused:'Music paused',scroll_milestone:'Scrolled',session_heartbeat:'Still active',page_hidden:'Left/tab hidden',page_visible:'Returned to page',session_ended:'Session ended'
  };
  const sections={wishSection:'Birthday wish',cakeSection:'Cake',giftsSection:'Gifts',replySection:'Reply'};
  function eventText(e){
    const m=meta(e), base=labels[e.event_name]||e.event_name.replaceAll('_',' ');
    if(e.event_name==='section_reached') return `${base}: ${sections[m.section]||m.section}`;
    if(e.event_name==='section_time') return `${sections[m.section]||m.section}: ${duration(m.seconds)}`;
    if(e.event_name==='gift_opened') return `${base}: ${m.gift||''}`;
    if(e.event_name==='scroll_milestone') return `${base} ${m.percent||0}%`;
    if(e.event_name==='visitor_name_entered') return `${base}: ${m.name||m.visitor_name||''}`;
    if(e.event_name==='voice_recording_stopped') return `${base}: ${duration(m.seconds)}`;
    return base;
  }

  function groupVisitors(events){
    const groups=new Map();
    events.filter(e=>e.event_name!=='owner_preview_opened'&&!meta(e).preview_requested).forEach(e=>{
      const m=meta(e),id=m.visitor_id||`legacy-${e.id}`;
      if(!groups.has(id)) groups.set(id,{id,events:[],first:e.created_at,last:e.created_at,name:'',privateInvite:false,device:m.device_type||'Unknown',ua:e.user_agent||'',timezone:m.timezone||'',screen:m.screen||'',location:null});
      const g=groups.get(id); g.events.push(e); g.privateInvite ||= Boolean(m.invite_valid); g.device=m.device_type||g.device; g.ua=e.user_agent||g.ua; g.timezone=m.timezone||g.timezone; g.screen=m.screen||g.screen;
      if(m.visitor_name) g.name=m.visitor_name; if(e.event_name==='visitor_name_entered'&&m.name) g.name=m.name;
      if(e.event_name==='location_shared') g.location={lat:m.latitude,lng:m.longitude,accuracy:m.accuracy_m};
      if(new Date(e.created_at)<new Date(g.first)) g.first=e.created_at; if(new Date(e.created_at)>new Date(g.last)) g.last=e.created_at;
    });
    return [...groups.values()].map(g=>{g.events.sort((a,b)=>new Date(a.created_at)-new Date(b.created_at));return g;}).sort((a,b)=>new Date(b.last)-new Date(a.last));
  }

  function step(g,label,test){return `<div class="journey-step ${test?'done':''}"><span>${label}</span><b>${test?'✓':'—'}</b></div>`;}
  function visitorCard(g,index){
    const has=n=>g.events.some(e=>e.event_name===n), reached=id=>g.events.some(e=>e.event_name==='section_reached'&&meta(e).section===id);
    const pageViews=g.events.filter(e=>['birthday_page_opened','countdown_page_opened'].includes(e.event_name)).length;
    const latestSession=Math.max(0,...g.events.map(e=>Number(meta(e).seconds)||0));
    const maxScroll=Math.max(0,...g.events.map(e=>Number(meta(e).max_scroll||meta(e).percent)||0));
    const active=Date.now()-new Date(g.last).getTime()<90000 && !['page_hidden','session_ended'].includes(g.events.at(-1)?.event_name);
    const title=g.name?esc(g.name):(g.privateInvite?'Private-link visitor':`Visitor ${index+1}`);
    const loc=g.location?`<a class="location-link" target="_blank" rel="noopener" href="https://www.google.com/maps?q=${g.location.lat},${g.location.lng}">📍 ${g.location.lat}, ${g.location.lng} (±${g.location.accuracy||'?'}m)</a>`:'📍 Not shared';
    const timeline=g.events.slice(-24).reverse().map(e=>`<div class="timeline-row"><time>${clock(e.created_at)}</time><span>${esc(eventText(e))}</span></div>`).join('');
    return `<article class="visitor-item">
      <div class="visitor-top"><div><strong class="visitor-name-title">${title}</strong><div class="visitor-badges">${g.privateInvite?'<span class="tracking-badge private">PRIVATE LINK</span>':'<span class="tracking-badge">NORMAL LINK</span>'}${active?'<span class="tracking-badge opened">ONLINE NOW</span>':''}</div></div><span class="visitor-device">${esc(g.device)} • ${browser(g.ua)}</span></div>
      <div class="visitor-meta-line"><span class="visitor-meta-pill">First: ${fmt(g.first)}</span><span class="visitor-meta-pill">Last: ${fmt(g.last)}</span><span class="visitor-meta-pill">Opens: ${pageViews}</span><span class="visitor-meta-pill">Time: ${duration(latestSession)}</span><span class="visitor-meta-pill">Scroll: ${maxScroll}%</span><span class="visitor-meta-pill">${esc(g.screen||'Unknown screen')}</span></div>
      <p class="privacy-note">${loc}${g.timezone?` • ${esc(g.timezone)}`:''}</p>
      <div class="journey-grid">
        ${step(g,'Name',Boolean(g.name))}${step(g,'Surprise',has('surprise_opened'))}${step(g,'Birthday wish',reached('wishSection'))}${step(g,'Cake',reached('cakeSection'))}${step(g,'Candles blown',has('candles_blown'))}${step(g,'Gifts',reached('giftsSection'))}${step(g,'Gift opened',has('gift_opened'))}${step(g,'Reply reached',reached('replySection'))}${step(g,'Typing started',has('reply_typing_started'))}${step(g,'Reply sent',has('reply_submitted'))}${step(g,'Music played',has('music_played'))}${step(g,'Location',Boolean(g.location))}
      </div>
      <details><summary>View activity timeline (${g.events.length})</summary><div class="timeline">${timeline}</div></details>
    </article>`;
  }

  async function load(){
    $('#replyList').innerHTML='<p class="empty-state">Loading replies…</p>'; $('#visitorList').innerHTML='<p class="empty-state">Loading visitor activity…</p>';
    const [{data:replies,error:re},{data:events,error:ee}]=await Promise.all([sb.from('birthday_replies').select('*').order('created_at',{ascending:false}),sb.from('birthday_events').select('*').order('created_at',{ascending:false}).limit(1500)]);
    if(re||ee){$('#adminStatus').textContent=(re||ee).message;return;}
    const clean=events.filter(e=>e.event_name!=='owner_preview_opened'&&!meta(e).preview_requested),visitors=groupVisitors(events),unread=replies.filter(r=>!r.is_read).length;
    $('#summary').textContent=`${visitors.length} visitor${visitors.length===1?'':'s'} • ${replies.length} repl${replies.length===1?'y':'ies'}`; $('#totalReplies').textContent=replies.length; $('#unreadReplies').textContent=unread; $('#totalViews').textContent=clean.filter(e=>['birthday_page_opened','countdown_page_opened'].includes(e.event_name)).length; $('#uniqueVisitors').textContent=visitors.length; const used=clean.some(e=>e.event_name==='private_invite_opened'); $('#inviteStatus').textContent=used?'Opened':'Not yet'; $('#inviteStatusCard').classList.toggle('positive',used); $('#lastSeen').textContent=visitors[0]?fmt(visitors[0].last):'—'; $('#surpriseOpens').textContent=clean.filter(e=>e.event_name==='surprise_opened').length;
    $('#visitorList').innerHTML=visitors.map(visitorCard).join('')||'<p class="empty-state">No public visitor activity yet.</p>';
    $('#replyList').innerHTML=replies.map(r=>`<article class="reply-item ${r.is_read?'read':''}" data-id="${r.id}" data-voice="${r.voice_path||''}"><small>${fmt(r.created_at)}${r.is_read?'<span class="read-badge">READ</span>':''}</small><p>${esc(r.message||'No text message')}</p><div class="admin-actions">${r.voice_path?'<button class="secondary-btn small-btn voice-btn">Play voice</button>':''}<button class="secondary-btn small-btn read-btn">${r.is_read?'Mark unread':'Mark read'}</button><button class="text-btn danger small-btn delete-btn">Delete</button></div></article>`).join('')||'<p class="empty-state">No replies yet.</p>';
    document.querySelectorAll('.voice-btn').forEach(b=>b.onclick=playVoice); document.querySelectorAll('.read-btn').forEach(b=>b.onclick=toggleRead); document.querySelectorAll('.delete-btn').forEach(b=>b.onclick=deleteReply);
  }
  async function playVoice(e){const c=e.target.closest('.reply-item'),{data,error}=await sb.storage.from('birthday-voice-replies').createSignedUrl(c.dataset.voice,300);if(error)return alert(error.message);new Audio(data.signedUrl).play();}
  async function toggleRead(e){const c=e.target.closest('.reply-item'),makeRead=!c.classList.contains('read'),{error}=await sb.from('birthday_replies').update({is_read:makeRead}).eq('id',c.dataset.id);if(error)return alert(error.message);load();}
  async function deleteReply(e){const c=e.target.closest('.reply-item');if(!confirm('Delete this reply permanently?'))return;if(c.dataset.voice)await sb.storage.from('birthday-voice-replies').remove([c.dataset.voice]);const{error}=await sb.from('birthday_replies').delete().eq('id',c.dataset.id);if(error)return alert(error.message);load();}
  $('#loginBtn').onclick=async()=>{const email=$('#adminEmail').value.trim(),password=$('#adminPassword').value;if(email!==cfg.adminEmail){$('#adminStatus').textContent='This email is not allowed.';return;}const{error}=await sb.auth.signInWithPassword({email,password});if(error){$('#adminStatus').textContent=error.message;return;}$('#loginBox').classList.add('hidden');$('#dashboard').classList.remove('hidden');load();};
  $('#refreshBtn').onclick=load; $('#logoutBtn').onclick=async()=>{await sb.auth.signOut();location.reload();};
  (async()=>{const{data}=await sb.auth.getSession();if(data.session&&data.session.user.email===cfg.adminEmail){$('#loginBox').classList.add('hidden');$('#dashboard').classList.remove('hidden');load();}})();
})();
