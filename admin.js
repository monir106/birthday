(() => {
  const cfg = window.BIRTHDAY_CONFIG;
  const $ = (s) => document.querySelector(s);
  const ok = cfg.supabaseUrl?.startsWith('https://') && !cfg.supabaseUrl.includes('PASTE_');
  if (!ok) { $('#adminStatus').textContent = 'Configure Supabase in config.js first.'; return; }
  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey);

  function escapeHtml(v = '') {
    return String(v).replace(/[&<>'"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]));
  }
  function formatDate(value) {
    return value ? new Date(value).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '—';
  }
  function metadata(row) {
    return row && typeof row.metadata === 'object' && row.metadata ? row.metadata : {};
  }
  function visitorSummary(events) {
    const useful = events.filter(e => e.event_name !== 'owner_preview_opened' && !metadata(e).preview_requested);
    const groups = new Map();
    useful.forEach(e => {
      const m = metadata(e);
      const id = m.visitor_id || `legacy-${e.id}`;
      if (!groups.has(id)) groups.set(id, { id, events: [], privateInvite: false, device: m.device_type || 'Unknown', first: e.created_at, last: e.created_at, label: m.invite_label || 'Normal link' });
      const g = groups.get(id);
      g.events.push(e);
      g.privateInvite ||= Boolean(m.invite_valid);
      g.device = m.device_type || g.device;
      g.label = m.invite_label || g.label;
      if (new Date(e.created_at) < new Date(g.first)) g.first = e.created_at;
      if (new Date(e.created_at) > new Date(g.last)) g.last = e.created_at;
    });
    return [...groups.values()].sort((a,b) => new Date(b.last) - new Date(a.last));
  }

  async function load() {
    $('#replyList').innerHTML = '<p class="empty-state">Loading replies…</p>';
    $('#visitorList').innerHTML = '<p class="empty-state">Loading visitor activity…</p>';
    const [{ data: replies, error: replyError }, { data: events, error: eventError }] = await Promise.all([
      sb.from('birthday_replies').select('*').order('created_at', { ascending: false }),
      sb.from('birthday_events').select('*').order('created_at', { ascending: false }).limit(500)
    ]);
    if (replyError || eventError) { $('#adminStatus').textContent = (replyError || eventError).message; return; }

    const cleanEvents = events.filter(e => e.event_name !== 'owner_preview_opened' && !metadata(e).preview_requested);
    const visitors = visitorSummary(events);
    const unread = replies.filter(r => !r.is_read).length;
    const privateInviteEvents = cleanEvents.filter(e => e.event_name === 'private_invite_opened');
    const surpriseOpens = cleanEvents.filter(e => e.event_name === 'surprise_opened');
    const privateUsed = privateInviteEvents.length > 0;

    $('#summary').textContent = `${replies.length} repl${replies.length === 1 ? 'y' : 'ies'} received`;
    $('#totalReplies').textContent = replies.length;
    $('#unreadReplies').textContent = unread;
    $('#totalViews').textContent = cleanEvents.filter(e => ['birthday_page_opened','countdown_page_opened'].includes(e.event_name)).length;
    $('#uniqueVisitors').textContent = visitors.length;
    $('#inviteStatus').textContent = privateUsed ? 'Opened' : 'Not yet';
    $('#inviteStatusCard').classList.toggle('positive', privateUsed);
    $('#lastSeen').textContent = visitors[0] ? formatDate(visitors[0].last) : '—';
    $('#surpriseOpens').textContent = surpriseOpens.length;

    $('#visitorList').innerHTML = visitors.map((v, index) => {
      const pageViews = v.events.filter(e => ['birthday_page_opened','countdown_page_opened'].includes(e.event_name)).length;
      const openedSurprise = v.events.some(e => e.event_name === 'surprise_opened');
      const privateBadge = v.privateInvite ? '<span class="tracking-badge private">PRIVATE LINK</span>' : '<span class="tracking-badge">NORMAL LINK</span>';
      return `<article class="visitor-item">
        <div class="visitor-top"><div><strong>${v.privateInvite ? 'Likely intended recipient' : `Visitor ${index + 1}`}</strong><div class="visitor-badges">${privateBadge}${openedSurprise ? '<span class="tracking-badge opened">SURPRISE OPENED</span>' : ''}</div></div><span class="visitor-device">${escapeHtml(v.device)}</span></div>
        <div class="visitor-grid"><div><span>First open</span><b>${formatDate(v.first)}</b></div><div><span>Last seen</span><b>${formatDate(v.last)}</b></div><div><span>Page opens</span><b>${pageViews}</b></div><div><span>Activity events</span><b>${v.events.length}</b></div></div>
        <p class="privacy-note">Identification is based on the private invite link and browser ID, not a verified login.</p>
      </article>`;
    }).join('') || '<p class="empty-state">No public visitor activity yet.</p>';

    $('#replyList').innerHTML = replies.map(r => `<article class="reply-item ${r.is_read ? 'read' : ''}" data-id="${r.id}" data-voice="${r.voice_path || ''}"><small>${formatDate(r.created_at)}${r.is_read ? '<span class="read-badge">READ</span>' : ''}</small><p>${escapeHtml(r.message || 'No text message')}</p><div class="admin-actions">${r.voice_path ? '<button class="secondary-btn small-btn voice-btn">Play voice</button>' : ''}<button class="secondary-btn small-btn read-btn">${r.is_read ? 'Mark unread' : 'Mark read'}</button><button class="text-btn danger small-btn delete-btn">Delete</button></div></article>`).join('') || '<p class="empty-state">No replies yet.</p>';

    document.querySelectorAll('.voice-btn').forEach(b => b.addEventListener('click', playVoice));
    document.querySelectorAll('.read-btn').forEach(b => b.addEventListener('click', toggleRead));
    document.querySelectorAll('.delete-btn').forEach(b => b.addEventListener('click', deleteReply));
  }

  async function playVoice(e) {
    const card = e.target.closest('.reply-item');
    const { data, error } = await sb.storage.from('birthday-voice-replies').createSignedUrl(card.dataset.voice, 300);
    if (error) return alert(error.message);
    new Audio(data.signedUrl).play();
  }
  async function toggleRead(e) {
    const card = e.target.closest('.reply-item');
    const makeRead = !card.classList.contains('read');
    const { error } = await sb.from('birthday_replies').update({ is_read: makeRead }).eq('id', card.dataset.id);
    if (error) return alert(error.message);
    load();
  }
  async function deleteReply(e) {
    const card = e.target.closest('.reply-item');
    if (!confirm('Delete this reply permanently?')) return;
    const voice = card.dataset.voice;
    if (voice) await sb.storage.from('birthday-voice-replies').remove([voice]);
    const { error } = await sb.from('birthday_replies').delete().eq('id', card.dataset.id);
    if (error) return alert(error.message);
    load();
  }

  $('#loginBtn').onclick = async () => {
    const email = $('#adminEmail').value.trim(), password = $('#adminPassword').value;
    if (email !== cfg.adminEmail) { $('#adminStatus').textContent = 'This email is not allowed.'; return; }
    const { error } = await sb.auth.signInWithPassword({ email, password });
    if (error) { $('#adminStatus').textContent = error.message; return; }
    $('#loginBox').classList.add('hidden'); $('#dashboard').classList.remove('hidden'); load();
  };
  $('#refreshBtn').onclick = load;
  $('#logoutBtn').onclick = async () => { await sb.auth.signOut(); location.reload(); };
  (async () => {
    const { data } = await sb.auth.getSession();
    if (data.session && data.session.user.email === cfg.adminEmail) {
      $('#loginBox').classList.add('hidden'); $('#dashboard').classList.remove('hidden'); load();
    }
  })();
})();
