// © 2026 GoElev8.ai | Aaron Bryant. All rights reserved. Unauthorized use prohibited.
//
// Flex Feed tab on /fuel/agent/me: the members-only Flex Crew feed from the
// Flex Fuel app, read here on the gym's website.
//
// Sign-in is the real Flex Fuel one: email → 6-digit code → a Flex Fuel
// session (kept in sessionStorage, so it ends when the tab closes). The step
// challenge password is never used for this. Nothing here is public: the
// server only answers signed-in Flex Fuel members who joined Flex Crew, and
// only these calls are allowed from this site (CORS on the Fuel API):
// signin, verify, refresh, me, feed, post (read) and post-cheer. Posting and
// commenting happen in the Flex Fuel app.

(function () {
  'use strict';

  const ORIGIN = 'https://fuel.theflexfacility.com';
  const API = ORIGIN + '/api/fuel/app';
  const APP_URL = ORIGIN + '/fuel/';
  const KEY = 'flexFeed:session';
  const REACTIONS = { muscle: '💪🏾', fire: '🔥', clap: '👏🏾' };

  const root = document.getElementById('feed');
  const appPane = document.getElementById('app');
  const tabs = Array.from(document.querySelectorAll('[data-tab]'));
  if (!root || !appPane || !tabs.length) return;

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Only https links from the Fuel API's storage go into src attributes.
  const safe = (u) => { try { const x = new URL(u); return x.protocol === 'https:' ? x.href : ''; } catch { return ''; } };
  const ss = {
    get() { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { return null; } },
    set(v) { try { v ? sessionStorage.setItem(KEY, JSON.stringify(v)) : sessionStorage.removeItem(KEY); } catch { /* private mode */ } },
  };
  function ago(at) {
    const m = (Date.now() - Date.parse(at)) / 60000;
    if (m < 60) return Math.max(1, Math.round(m)) + 'm';
    if (m < 60 * 24) return Math.round(m / 60) + 'h';
    return new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  function track(name) { try { if (typeof window.gtag === 'function') window.gtag('event', name, { feature: 'flex_feed' }); } catch { /* no GA */ } }

  const st = { session: ss.get(), email: '', step: 'email', busy: false, err: '', items: [], next: null, loaded: false, block: null };

  // ─── API ─────────────────────────────────────────────────────────
  async function call(action, opts, retried) {
    opts = opts || {};
    const headers = {};
    if (opts.body) headers['Content-Type'] = 'application/json';
    if (st.session && st.session.access_token && !opts.anon) headers.Authorization = 'Bearer ' + st.session.access_token;
    let r;
    try {
      r = await fetch(API + '?action=' + encodeURIComponent(action) + (opts.qs || ''), {
        method: opts.body ? 'POST' : 'GET', headers, body: opts.body ? JSON.stringify(opts.body) : undefined, credentials: 'omit', mode: 'cors',
      });
    } catch {
      throw Object.assign(new Error('You look offline. Check your connection and try again.'), { code: 'network' });
    }
    let data = null;
    try { data = await r.json(); } catch { /* not JSON */ }
    if (r.status === 401 && !retried && !opts.anon && st.session && st.session.refresh_token) {
      try {
        const x = await call('refresh', { body: { refresh_token: st.session.refresh_token }, anon: true }, true);
        st.session = x.session; ss.set(st.session);
        return call(action, opts, true);
      } catch { /* falls through to signed out */ }
    }
    if (!r.ok) {
      const e = new Error((data && data.message) || 'Something went wrong. Try again.');
      e.code = data && data.error; e.status = r.status;
      throw e;
    }
    return data;
  }

  // ─── Views ───────────────────────────────────────────────────────
  function signInView() {
    const codeStep = st.step === 'code';
    root.innerHTML = '<section><div class="card" style="text-align:center">' +
      '<span class="emblem lg" style="margin:0 auto 16px"><img src="/assets/fuel-agent/flex-logo-official.png" alt=""></span>' +
      '<h2>Flex Feed</h2>' +
      '<p class="muted">The Flex Crew feed: workouts, PRs and cheers from members of The Flex Facility. Members only.</p>' +
      '<form id="ffForm" class="ff-form" novalidate>' +
        (codeStep
          ? '<label class="ff-label" for="ffCode">Enter the 6-digit code we emailed to <b>' + esc(st.email) + '</b></label>' +
            '<input id="ffCode" class="ff-input" inputmode="numeric" autocomplete="one-time-code" maxlength="10" placeholder="123456" required>'
          : '<label class="ff-label" for="ffEmail">Your Flex Fuel email</label>' +
            '<input id="ffEmail" class="ff-input" type="email" autocomplete="email" placeholder="you@example.com" value="' + esc(st.email) + '" required>') +
        (st.err ? '<p class="ff-err" role="alert">' + esc(st.err) + '</p>' : '') +
        '<button class="btn primary wide" type="submit" ' + (st.busy ? 'disabled' : '') + '>' +
          (st.busy ? 'One sec…' : codeStep ? 'Sign in' : 'Email me a code') + '</button>' +
      '</form>' +
      (codeStep ? '<p class="small"><button type="button" class="linkbtn" id="ffBack">Use a different email</button></p>' : '') +
      '<p class="small muted" style="margin-top:14px">Not on Flex Fuel yet? <a href="' + APP_URL + '" target="_blank" rel="noopener">Open the Flex Fuel app</a></p>' +
      '</div></section>';
    const form = document.getElementById('ffForm');
    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (st.busy) return;
      st.err = '';
      if (codeStep) {
        const code = (document.getElementById('ffCode').value || '').replace(/\D/g, '');
        if (code.length < 6) { st.err = 'Enter the 6-digit code from the email.'; return signInView(); }
        st.busy = true; signInView();
        try {
          const x = await call('verify', { body: { email: st.email, code }, anon: true });
          st.session = x.session; ss.set(st.session); st.step = 'email'; track('flex_feed_signin');
          st.busy = false; return loadFeed(true);
        } catch (e) { st.err = e.message; }
      } else {
        const email = (document.getElementById('ffEmail').value || '').trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { st.err = 'Enter the email you use for Flex Fuel.'; st.email = email; return signInView(); }
        st.email = email; st.busy = true; signInView();
        try { await call('signin', { body: { email }, anon: true }); st.step = 'code'; }
        catch (e) { st.err = e.message; }
      }
      st.busy = false; signInView();
      const f = document.getElementById(st.step === 'code' ? 'ffCode' : 'ffEmail');
      if (f) f.focus();
    });
    const back = document.getElementById('ffBack');
    if (back) back.addEventListener('click', () => { st.step = 'email'; st.err = ''; signInView(); });
  }

  function blockedView(title, text) {
    root.innerHTML = '<section><div class="card" style="text-align:center"><h2>' + esc(title) + '</h2><p class="muted">' + esc(text) + '</p>' +
      '<div class="cta-stack"><a class="btn primary wide" href="' + APP_URL + '" target="_blank" rel="noopener">Open Flex Fuel</a>' +
      '<button class="btn ghost wide" type="button" id="ffOut">Sign out</button></div></div></section>';
    document.getElementById('ffOut').addEventListener('click', signOut);
  }

  function cheersHtml(it, interactive) {
    const keys = Object.keys(REACTIONS);
    return '<div class="ff-cheers">' + keys.map((k) => {
      const n = (it.cheers && it.cheers[k]) || 0;
      const mine = (it.my_cheers || []).indexOf(k) >= 0;
      if (!interactive) return n ? '<span class="ff-cheer" aria-label="' + n + ' ' + k + '">' + REACTIONS[k] + ' ' + n + '</span>' : '';
      return '<button type="button" class="ff-cheer" data-cheer="' + k + '" data-post="' + esc(it.id) + '" aria-pressed="' + mine + '" aria-label="' + (mine ? 'Remove ' : 'Send ') + k + '">' +
        REACTIONS[k] + (n ? ' ' + n : '') + '</button>';
    }).join('') + '</div>';
  }

  function avatar(it) {
    const u = safe(it.avatar_url);
    return u ? '<img class="ff-av" src="' + esc(u) + '" alt="" loading="lazy">' : '<span class="ff-av" aria-hidden="true">' + esc(it.initials || '·') + '</span>';
  }

  function itemHtml(it) {
    const head = '<div class="ff-head">' + avatar(it) + '<div class="ff-who"><b>' + esc(it.me ? 'You' : it.who) + '</b>' +
      (it.minor ? ' <span class="ff-minor" title="Under 18: their parent can see their interactions" aria-label="under 18">👪</span>' : '') +
      '<span class="small muted"> · ' + esc(ago(it.at)) + '</span></div></div>';
    if (it.type === 'card') {
      return '<article class="card ff-item">' + head + '<p class="ff-card-text">' + esc(it.text || '') + '</p>' + cheersHtml(it, false) + '</article>';
    }
    const thumb = safe(it.thumb_url), play = safe(it.play_url);
    const media = it.kind === 'video' && play
      ? '<video class="ff-media" controls playsinline preload="none"' + (thumb ? ' poster="' + esc(thumb) + '"' : '') + (it.muted ? ' muted' : '') + ' src="' + esc(play) + '"></video>'
      : thumb ? '<img class="ff-media" src="' + esc(thumb) + '" alt="' + esc(it.caption || 'Workout photo') + '" loading="lazy">' : '';
    return '<article class="card ff-item">' + head + media +
      (it.caption ? '<p class="ff-cap">' + esc(it.caption) + '</p>' : '') +
      (it.workout_label ? '<span class="pill">' + esc(it.workout_label) + '</span>' : '') +
      (it.tagged && it.tagged.length ? '<p class="small muted" style="margin:6px 0 0">with ' + it.tagged.map((t) => esc(t.name)).join(', ') + '</p>' : '') +
      cheersHtml(it, !it.me) +
      '<p class="small" style="margin:8px 0 0"><a href="' + APP_URL + '" target="_blank" rel="noopener">💬 ' + (it.comments || 0) + ' comment' + (it.comments === 1 ? '' : 's') + ' · open in Flex Fuel</a></p>' +
      '</article>';
  }

  function feedView() {
    root.innerHTML = '<section style="padding-top:10px">' +
      '<div class="ff-top"><div><p class="eyebrow">Flex Crew</p><h1 style="font-size:34px;margin-top:6px">Flex Feed</h1></div>' +
      '<a class="btn primary" href="' + APP_URL + '" target="_blank" rel="noopener">＋ Post</a></div>' +
      '<p class="small muted">Members only. Post and comment in the Flex Fuel app.</p>' +
      (st.items.length ? st.items.map(itemHtml).join('') : '<div class="card"><p class="muted" style="margin:0">Nothing here yet. Be the first to post a workout 💪🏾</p></div>') +
      (st.next ? '<div class="cta-stack" style="margin-top:14px"><button class="btn ghost wide" type="button" id="ffMore">Load more</button></div>' : '') +
      (st.err ? '<p class="ff-err" role="alert">' + esc(st.err) + '</p>' : '') +
      '</section>' +
      '<p class="small muted" style="text-align:center">Using a shared phone? <button type="button" class="linkbtn" id="ffOut">Sign out of the feed</button></p>';
    root.querySelectorAll('[data-cheer]').forEach((b) => b.addEventListener('click', () => cheer(b)));
    const more = document.getElementById('ffMore');
    if (more) more.addEventListener('click', () => loadFeed(false));
    document.getElementById('ffOut').addEventListener('click', signOut);
  }

  async function cheer(b) {
    const on = b.getAttribute('aria-pressed') !== 'true';
    b.disabled = true;
    try {
      const r = await call('post-cheer', { body: { post_id: b.dataset.post, reaction: b.dataset.cheer, on } });
      st.items = st.items.map((x) => (x.type === 'post' && x.id === r.post.id ? r.post : x));
      feedView();
    } catch (e) {
      b.disabled = false;
      if (e.status === 401) return signOut();
      st.err = e.message; feedView();
    }
  }

  async function loadFeed(fresh) {
    if (!st.session) return signInView();
    if (fresh) { st.items = []; st.next = null; root.innerHTML = '<section><div class="placeholder"><b>Loading the feed…</b></div></section>'; }
    st.err = '';
    try {
      const d = await call('feed', { qs: !fresh && st.next ? '&before=' + encodeURIComponent(st.next) : '' });
      st.items = fresh ? d.items : st.items.concat(d.items);
      st.next = d.next; st.loaded = true;
      feedView();
    } catch (e) {
      if (e.status === 401) return signOut();
      if (e.code === 'not_onboarded') return blockedView('Not a Flex Fuel member yet', 'That email isn\'t set up in Flex Fuel. Open the app to join, then come back.');
      if (e.code === 'not_in_crew') return blockedView('Join Flex Crew first', 'The feed is for members in Flex Crew. Open Flex Fuel, tap Crew and join, then come back.');
      if (e.code === 'crew_off') return blockedView('Flex Feed is coming soon', e.message);
      if (fresh) { root.innerHTML = '<section><div class="card"><p>' + esc(e.message) + '</p><button class="btn ghost" type="button" id="ffRetry">Try again</button></div></section>'; document.getElementById('ffRetry').addEventListener('click', () => loadFeed(true)); }
      else { st.err = e.message; feedView(); }
    }
  }

  async function signOut() {
    const s = st.session;
    st.session = null; ss.set(null); st.items = []; st.next = null; st.loaded = false; st.step = 'email'; st.err = '';
    signInView();
    if (s && s.access_token) { try { await fetch(API + '?action=signout', { method: 'POST', headers: { Authorization: 'Bearer ' + s.access_token }, credentials: 'omit' }); } catch { /* best effort */ } }
  }

  // ─── Tabs ────────────────────────────────────────────────────────
  function show(tab) {
    const feed = tab === 'feed';
    tabs.forEach((t) => { const on = t.dataset.tab === tab; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
    appPane.hidden = feed; root.hidden = !feed;
    if (feed) {
      if (location.hash !== '#feed') history.replaceState(null, '', location.pathname + location.search + '#feed');
      if (!st.loaded) (st.session ? loadFeed(true) : signInView());
    } else if (location.hash === '#feed') {
      history.replaceState(null, '', location.pathname + location.search);
    }
  }
  tabs.forEach((t) => {
    t.addEventListener('click', () => show(t.dataset.tab));
    t.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const i = tabs.indexOf(t), n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      n.focus(); show(n.dataset.tab);
    });
  });
  show(location.hash === '#feed' ? 'feed' : 'challenge');
})();
