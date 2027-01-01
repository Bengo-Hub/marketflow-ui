/*!
 * Vera — Codevertex AI embeddable widget v3.2
 *
 * Usage:
 *   <script src="https://marketflow.codevertexafrica.com/widget/chat.js"
 *           data-tenant="my-tenant"
 *           data-mode="platform|tenant"
 *           data-api-url="https://marketflowai.codevertexafrica.com"
 *           data-whatsapp="254712345678"
 *           data-phone="+254712345678"
 *           data-call-url=""
 *           data-primary-color="#EC4899"
 *           data-accent-color="#7C3AED"
 *           data-widget-title="Vera"
 *           async></script>
 *
 * Modes:
 *   platform  — Codevertex-wide AI; answers about all services + Digitika courses
 *   tenant    — Tenant-specific AI; uses tenant KB + optional product catalog
 */
(function () {
  'use strict';
  if (window.__veraLoaded) return;
  window.__veraLoaded = true;

  var script = document.currentScript;

  // ── Allowed API hosts — data-api-url must match to prevent data exfiltration ──
  var ALLOWED_API_HOSTS = ['marketflowai.codevertexafrica.com'];
  function validateApiUrl(url) {
    try {
      var p = new URL(url);
      if (ALLOWED_API_HOSTS.indexOf(p.hostname) === -1) {
        console.warn('[vera] Unauthorized data-api-url — using default');
        return 'https://marketflowai.codevertexafrica.com';
      }
      return url.replace(/\/$/, '');
    } catch (e) { return 'https://marketflowai.codevertexafrica.com'; }
  }

  // ── Sanitize / validate all data attributes ──────────────────────────────────
  var _rawApiUrl   = (script && script.dataset.apiUrl) || 'https://marketflowai.codevertexafrica.com';
  var apiURL       = validateApiUrl(_rawApiUrl);

  // Enum-validate mode — only 'platform' or 'tenant' are valid
  var _rawMode     = (script && script.dataset.mode) || 'tenant';
  var mode         = (_rawMode === 'platform' || _rawMode === 'tenant') ? _rawMode : 'tenant';

  // Tenant slug — alphanumeric + hyphens only, max 64 chars
  var _rawTenant   = (script && script.dataset.tenant) || 'codevertex';
  var tenantSlug   = /^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]?$/.test(_rawTenant) ? _rawTenant : 'codevertex';

  var businessType = (script && script.dataset.businessType) || '';
  // Colours go straight into the widget's CSS, so only a plain hex colour is accepted.
  function safeColor(c, fallback) { return /^#[0-9a-fA-F]{3,8}$/.test(c || '') ? c : fallback; }
  var primaryColor = safeColor(script && script.dataset.primaryColor, '#EC4899');
  // One brand colour unless the page names a second: a two-hue default clashed with tenant colours.
  var accentColor  = safeColor(script && script.dataset.accentColor, primaryColor);
  var widgetTitle  = (script && script.dataset.widgetTitle)  || 'Vera';
  // Contact details end up in links: digits for WhatsApp, digits and + for a phone,
  // and only an https call link (a javascript: link would run on click).
  var waNumber     = ((script && script.dataset.whatsapp)    || '').replace(/[^0-9]/g, '');
  var phoneNumber  = ((script && script.dataset.phone)       || '').replace(/[^0-9+]/g, '');
  var callUrl      = (script && script.dataset.callUrl)      || '';
  if (!/^https:\/\/[^\s"'<>\\]+$/i.test(callUrl) || callUrl.length > 1000) callUrl = '';
  var emailAddress = (script && script.dataset.email)        || '';
  var subtitle     = (script && script.dataset.subtitle)     || '';
  // The business logo (Sprint 7). Only a plain https link is used; it is set as an <img> src
  // through the DOM, never through innerHTML.
  var logoUrl      = (script && script.dataset.logoUrl)      || '';
  if (!/^https:\/\/[^\s"'<>()\\]+$/i.test(logoUrl) || logoUrl.length > 1000) logoUrl = '';
  var themeMode    = (script && script.dataset.theme)        || 'auto';
  var autoOpen     = script && script.dataset.autoopen === 'true';

  // Persona — a locked label forwarded to the backend so it can enforce the
  // correct system prompt for this embed. Must be alphanumeric+hyphens only.
  var _rawPersona = (script && script.dataset.persona) || '';
  var persona = /^[a-z0-9][a-z0-9-]{0,62}[a-z0-9]?$/.test(_rawPersona) ? _rawPersona : '';

  // Authenticated user context — these come from the SSO dashboard session
  // (VeraWidget.tsx) where the host page has a verified JWT. On public pages
  // these are empty. NOTE: data attributes here are informational for UX pre-fill
  // only (e.g. defaulting the name field in a support ticket form); they are NOT
  // used for authentication — the backend ignores them. The backend derives user
  // identity from the JWT in the Authorization header, not from these values.
  var authUserID    = (script && script.dataset.userId)    || '';
  var authUserEmail = (script && script.dataset.userEmail) || '';
  var authUserName  = (script && script.dataset.userName)  || '';
  var authUserRole  = (script && script.dataset.userRole)  || '';

  // OTP endpoints for a signed-in host page (the SSO dashboard passes its session
  // endpoints) — only accepted when they share the same origin as the host page. A
  // cross-origin OTP endpoint would let an attacker route verification codes through
  // their server. Without them, visitors verify through the API host's public codes.
  var otpSendEndpoint   = '';
  var otpVerifyEndpoint = '';
  (function () {
    var rawSend   = (script && script.dataset.otpSendEndpoint)   || '';
    var rawVerify = (script && script.dataset.otpVerifyEndpoint) || '';
    if (!rawSend || !rawVerify) return;
    try {
      var sendOrigin   = new URL(rawSend,   window.location.origin).origin;
      var verifyOrigin = new URL(rawVerify, window.location.origin).origin;
      if (sendOrigin === window.location.origin && verifyOrigin === window.location.origin) {
        otpSendEndpoint   = rawSend;
        otpVerifyEndpoint = rawVerify;
      } else {
        console.warn('[vera] OTP endpoints rejected — cross-origin');
      }
    } catch (e) { /* invalid URL — leave endpoints empty */ }
  }());
  var otpBaseURL = otpSendEndpoint
    ? (otpSendEndpoint.startsWith('http') ? '' : window.location.origin)
    : '';

  var waHref   = waNumber    ? 'https://wa.me/' + waNumber  : '';
  var callHref = callUrl    || (phoneNumber ? 'tel:' + phoneNumber : '');
  var emailHref = emailAddress ? 'mailto:' + emailAddress : '';

  // Dynamic subtitle — explicit override > niche default. subtitleText is HTML: the page's
  // subtitle (the tenant's name) and the title are escaped before they go into it. A subtitle that
  // only repeats the title says "Online" instead.
  var subtitleText = subtitle && subtitle === widgetTitle ? 'Online' : escHTML(subtitle) || (
    businessType === 'flp'            ? 'Forever Living &middot; Online'   :
    businessType === 'codevertex'     ? 'Codevertex Africa &middot; Online' :
    businessType === 'cafe'           ? escHTML(widgetTitle) + ' &middot; Online' :
    businessType === 'marketflow-crm' ? 'MarketFlow CRM &middot; Online'   :
                                        escHTML(widgetTitle) + ' &middot; Online'
  );

  // Who speaks for a business (owner, 1 January 2027): a person from it, "Herine from Health &
  // Glow", or Vera from the business; never the business itself ("I'm Herine Health & Glow").
  // marketflow-api works it out. Our own pages pass it, widget-config brings it to every other
  // site, and until it is here it is Vera from the business. Codevertex's own assistant and the
  // one a signed-in team sees stay Vera.
  var forBusiness  = mode === 'tenant' && !authUserID && tenantSlug !== 'codevertex';
  var businessName = subtitle || (widgetTitle === 'Vera' ? '' : widgetTitle);
  var speakerName  = forBusiness ? 'Vera' : widgetTitle;
  var speakerLine  = forBusiness && businessName ? 'Vera from ' + businessName : speakerName;
  function setSpeaker(name, line) {
    if (!forBusiness || typeof name !== 'string' || typeof line !== 'string') return false;
    name = name.trim(); line = line.trim();
    if (!name || name.length > 60 || line.indexOf(name) !== 0 || line.length > 200) return false;
    speakerName = name;
    speakerLine = line;
    return true;
  }
  setSpeaker(script && script.dataset.speaker, script && script.dataset.speakerLine);
  function askLabel() { return 'Ask ' + (speakerName === 'Vera' ? widgetTitle : speakerName) + ' anything…'; }

  // Session history
  var SESSION_KEY   = 'vera_session_' + tenantSlug;
  var HISTORY_KEY   = 'vera_history_' + tenantSlug;
  var TURNS_KEY     = 'vera_turns_' + tenantSlug;
  var sessionID     = null;
  // [{q, a, t}] last 5 pairs, persisted with the session (chatStore below). t is the pair's position in the
  // server-stored conversation (0-based), so a delete can name it; undefined if never stored.
  var chatHistory   = [];
  var turnCount     = 0; // answers the server has stored for this session
  // One conversation per visitor, not per tab (owner, 8 December 2026: one thread per chat, one
  // summary email): the session lives in localStorage, shared by every tab of the site, and ends
  // after 30 quiet minutes, the same quiet time after which MarketFlow emails the conversation.
  var ACTIVE_KEY    = 'vera_active_' + tenantSlug;
  var FORM_KEY      = 'vera_form_' + tenantSlug;
  var IDLE_MS       = 30 * 60 * 1000;
  var chatStore = (function () {
    try { localStorage.setItem('vera_probe', '1'); localStorage.removeItem('vera_probe'); return localStorage; } catch { }
    try { return sessionStorage; } catch { return null; }
  })();
  function storeGet(k) { try { return chatStore ? chatStore.getItem(k) : null; } catch { return null; } }
  function storeSet(k, v) {
    try {
      if (!chatStore) return;
      chatStore.setItem(k, v);
      chatStore.setItem(ACTIVE_KEY, String(Date.now()));
    } catch { }
  }
  function storeDel(k) { try { if (chatStore) chatStore.removeItem(k); } catch { } }
  var lastActive = parseInt(storeGet(ACTIVE_KEY) || '0', 10) || 0;
  if (lastActive && Date.now() - lastActive > IDLE_MS) {
    storeDel(SESSION_KEY); storeDel(HISTORY_KEY); storeDel(TURNS_KEY); storeDel(ACTIVE_KEY); storeDel(FORM_KEY);
  }
  // A form the visitor closed or sent is not offered again in this conversation: a "no" is a no, and
  // nobody types their number twice. The server hears it too (no_form), so no answer points to one.
  var formSettled = storeGet(FORM_KEY) === '1';
  function settleForm() { formSettled = true; storeSet(FORM_KEY, '1'); }
  sessionID = storeGet(SESSION_KEY);
  try {
    var _h = storeGet(HISTORY_KEY);
    if (_h) chatHistory = JSON.parse(_h);
    turnCount = parseInt(storeGet(TURNS_KEY) || '0', 10) || 0;
  } catch { }

  function saveHistory() {
    chatHistory = chatHistory.slice(-5);
    storeSet(HISTORY_KEY, JSON.stringify(chatHistory));
    storeSet(TURNS_KEY, String(turnCount));
  }

  // ── Client-side rate limiting ─────────────────────────────────────────────
  // 10 messages per 60 s sliding window + 2 s minimum gap between messages.
  var MSG_LIMIT      = 10;
  var MSG_WINDOW_MS  = 60_000;
  var MSG_COOLDOWN_MS = 2_000;
  var MAX_MSG_LENGTH = 800;
  var msgTimestamps  = [];

  function isRateLimited() {
    var now = Date.now();
    msgTimestamps = msgTimestamps.filter(function (t) { return now - t < MSG_WINDOW_MS; });
    if (msgTimestamps.length >= MSG_LIMIT) return true;
    if (msgTimestamps.length > 0 && now - msgTimestamps[msgTimestamps.length - 1] < MSG_COOLDOWN_MS) return true;
    return false;
  }

  // Form submission guard — max 3 form submissions per widget session to prevent spam.
  var formSubmitCount = 0;
  var FORM_SUBMIT_LIMIT = 3;

  // ── Host + Shadow DOM ────────────────────────────────────────────
  var host = document.createElement('div');
  host.id = 'vera-root';
  host.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:2147483647;font-family:inherit';
  document.body.appendChild(host);
  var shadow = host.attachShadow({ mode: 'open' });

  // ── CSS ──────────────────────────────────────────────────────────
  var css = '\
*,*::before,*::after{box-sizing:border-box;margin:0;padding:0}\
:host{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif}\
\
.fab{\
  width:60px;height:56px;border-radius:22px 22px 6px 22px;border:none;cursor:pointer;\
  background:linear-gradient(135deg,' + primaryColor + ',' + accentColor + ');\
  box-shadow:0 4px 20px rgba(0,0,0,.28);\
  display:flex;align-items:center;justify-content:center;\
  transition:transform .2s,box-shadow .2s;position:relative\
}\
.fab:hover{transform:scale(1.06);box-shadow:0 6px 24px rgba(0,0,0,.35)}\
.fab:active{transform:scale(.97)}\
.fab .avatar{\
  width:36px;height:36px;border-radius:12px;overflow:hidden;\
  background:rgba(255,255,255,.18);border:2px solid rgba(255,255,255,.5);\
  display:flex;align-items:center;justify-content:center;\
  font-weight:700;font-size:16px;color:#fff;letter-spacing:-.5px\
}\
.fab .close-icon{font-size:18px;color:#fff;line-height:1}\
.fab .pulse{\
  position:absolute;top:2px;right:2px;width:12px;height:12px;\
  border-radius:50%;background:#22c55e;border:2px solid #fff\
}\
.fab .pulse::after{\
  content:"";position:absolute;inset:-3px;border-radius:50%;\
  border:2px solid #22c55e;animation:pulse-ring 2s ease-out infinite\
}\
@keyframes pulse-ring{0%{opacity:.8;transform:scale(1)}100%{opacity:0;transform:scale(1.8)}}\
\
.greeting{\
  position:absolute;bottom:68px;right:0;\
  background:#fff;border-radius:14px;padding:12px 16px;\
  box-shadow:0 6px 24px rgba(0,0,0,.15);\
  font-size:13px;color:#374151;width:max-content;max-width:240px;\
  animation:slideUp .3s ease-out;cursor:pointer;\
  border:1px solid #f3f4f6\
}\
.greeting::after{\
  content:"";position:absolute;bottom:-6px;right:22px;\
  width:12px;height:12px;background:#fff;transform:rotate(45deg);\
  border-right:1px solid #f3f4f6;border-bottom:1px solid #f3f4f6\
}\
\
.panel{\
  position:fixed;top:12px;bottom:12px;right:12px;width:min(480px,calc(100vw - 24px));\
  background:#fff;border-radius:20px;z-index:2147483646;\
  box-shadow:0 16px 48px rgba(0,0,0,.18),0 2px 8px rgba(0,0,0,.08);\
  display:none;flex-direction:column;overflow:hidden;\
  border:1px solid rgba(0,0,0,.06)\
}\
.panel.open{display:flex;animation:slideUp .25s ease-out}\
@media(max-width:640px){\
  .panel{inset:0;top:0;right:0;bottom:0;left:0;width:100%;height:100%;height:100dvh;border-radius:0;border:0}\
  .fab{bottom:16px;right:16px}\
}\
@keyframes slideUp{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}\
\
.hdr{\
  background:linear-gradient(135deg,' + primaryColor + ',' + accentColor + ');\
  color:#fff;padding:14px 16px;display:flex;align-items:center;gap:10px;flex-shrink:0\
}\
.hdr-avatar{\
  width:38px;height:38px;border-radius:50%;\
  background:rgba(255,255,255,.2);border:2px solid rgba(255,255,255,.5);\
  display:flex;align-items:center;justify-content:center;\
  font-weight:800;font-size:16px;flex-shrink:0\
}\
.hdr-info{flex:1;min-width:0}\
.hdr-name{font-weight:700;font-size:14px;display:flex;align-items:center;gap:6px}\
.hdr-dot{width:7px;height:7px;border-radius:50%;background:#4ade80;flex-shrink:0}\
.hdr-sub{font-size:11px;opacity:.85;margin-top:1px}\
.hdr-actions{display:flex;gap:5px;align-items:center}\
.hdr-btn{\
  background:rgba(255,255,255,.15);border:none;border-radius:50%;\
  width:30px;height:30px;cursor:pointer;color:#fff;font-size:15px;\
  display:flex;align-items:center;justify-content:center;flex-shrink:0;\
  transition:background .15s;text-decoration:none\
}\
.hdr-btn:hover{background:rgba(255,255,255,.28)}\
.hdr-contacts{display:flex;gap:6px;align-items:center}\
.hdr-btn.hdr-call,.hdr-btn.hdr-wa{position:relative;width:34px;height:34px;overflow:visible}\
.hdr-btn.hdr-wa{background:#25D366}\
.hdr-btn.hdr-wa:hover{background:#1ebe5b}\
.hdr-btn.hdr-call{background:rgba(255,255,255,.24)}\
.hdr-call::before,.hdr-call::after{content:"";position:absolute;inset:0;border-radius:50%;border:2px solid rgba(255,255,255,.75);animation:vwave 2.4s ease-out infinite;pointer-events:none}\
.hdr-call::after{animation-delay:1.2s}\
.hdr-call svg{animation:vring 2.4s ease-in-out infinite}\
@keyframes vwave{0%{transform:scale(1);opacity:.85}100%{transform:scale(1.9);opacity:0}}\
@keyframes vring{0%,55%,100%{transform:rotate(0)}60%{transform:rotate(-16deg)}65%{transform:rotate(14deg)}70%{transform:rotate(-10deg)}75%{transform:rotate(8deg)}80%{transform:rotate(0)}}\
.wa-pop{position:absolute;top:-9px;right:-11px;display:flex;gap:2px;align-items:center;padding:3px 4px;border-radius:8px 8px 8px 2px;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transform-origin:0 100%;animation:vpop 3.2s ease-in-out infinite}\
.wa-pop i{width:3px;height:3px;border-radius:50%;background:#25D366;animation:vdot 1s ease-in-out infinite}\
.wa-pop i:nth-child(2){animation-delay:.15s}.wa-pop i:nth-child(3){animation-delay:.3s}\
@keyframes vpop{0%,55%,100%{transform:scale(0);opacity:0}62%{transform:scale(1.15);opacity:1}68%,92%{transform:scale(1);opacity:1}}\
@keyframes vdot{0%,100%{transform:translateY(0)}50%{transform:translateY(-2px)}}\
.csheet{position:absolute;left:12px;right:12px;top:70px;z-index:5;background:#fff;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.18);padding:10px;max-height:60%;overflow:auto}\
.csheet[hidden]{display:none}\
.csheet-hd{display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:13px;color:#111827;padding:2px 4px 8px}\
.csheet-x{background:none;border:0;font-size:16px;cursor:pointer;color:#6b7280;width:28px;height:28px}\
.crow{display:flex;align-items:center;gap:8px;padding:8px 4px;border-top:1px solid #f1f5f9}\
.crow-name{flex:1;min-width:0;font-size:13px;color:#111827;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\
.crow a{font-size:12px;font-weight:600;text-decoration:none;padding:6px 10px;border-radius:999px;white-space:nowrap}\
.crow .c-call{background:#eef2ff;color:#3730a3}\
.crow .c-wa{background:#dcfce7;color:#166534}\
.review-ask{margin:8px 0;padding:12px;border-radius:14px;background:#fffbeb;border:1px solid #fde68a;font-size:13px;color:#78350f;line-height:1.45}\
.review-actions{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}\
.review-go{background:#f59e0b;color:#fff;text-decoration:none;font-weight:700;padding:7px 12px;border-radius:999px}\
.review-no{background:none;border:0;color:#92400e;cursor:pointer;font-size:12px;text-decoration:underline}\
@media (prefers-reduced-motion:reduce){.hdr-call::before,.hdr-call::after{display:none}.hdr-call svg,.wa-pop,.wa-pop i{animation:none}.wa-pop{transform:none;opacity:1}.panel.open{animation:none}}\
\
.body{flex:1;overflow-y:auto;padding:12px 14px;background:#f8fafc;scroll-behavior:smooth}\
.body::-webkit-scrollbar{width:4px}\
.body::-webkit-scrollbar-track{background:transparent}\
.body::-webkit-scrollbar-thumb{background:#e2e8f0;border-radius:4px}\
\
.welcome{text-align:center;padding:18px 10px 8px;color:#6b7280}\
.welcome-icon{\
  width:52px;height:52px;border-radius:50%;margin:0 auto 10px;\
  background:linear-gradient(135deg,' + primaryColor + '22,' + accentColor + '22);\
  display:flex;align-items:center;justify-content:center;\
  font-weight:800;font-size:22px;color:' + primaryColor + '\
}\
.welcome-title{font-size:15px;font-weight:700;color:#111827;margin-bottom:4px}\
.welcome-sub{font-size:13px;color:#9ca3af;margin-bottom:14px;line-height:1.5}\
.faqs{display:flex;flex-wrap:wrap;gap:5px;justify-content:center}\
.faq{\
  font-size:12px;padding:5px 11px;border-radius:20px;\
  border:1px solid #e5e7eb;background:#fff;color:#374151;\
  cursor:pointer;transition:all .15s;white-space:nowrap\
}\
.faq:hover{border-color:' + primaryColor + ';color:' + primaryColor + ';background:' + primaryColor + '0d}\
\
.msg{\
  max-width:84%;margin-bottom:8px;padding:9px 13px;\
  border-radius:16px;line-height:1.55;font-size:13px;word-break:break-word\
}\
.msg a{color:' + accentColor + ';text-decoration:underline;text-underline-offset:2px}\
.msg a.bare{word-break:break-all}\
.msg img{display:block;max-width:100%;height:auto;border-radius:8px;margin:4px 0}\
.msg .img-off{font-style:italic;color:#6b7280}\
.msg strong,.msg b{font-weight:600}\
.msg em,.msg i{font-style:italic}\
.msg p{margin:0 0 8px}\
.msg > :last-child{margin-bottom:0}\
.msg .h{font-weight:700;font-size:13.5px;margin:10px 0 4px}\
.msg > .h:first-child{margin-top:0}\
.msg ul,.msg ol{padding-left:18px;margin:4px 0 8px}\
.msg li{margin-bottom:3px;padding-left:2px}\
.msg li::marker{color:' + primaryColor + '}\
.msg code{background:#f1f5f9;padding:1px 5px;border-radius:4px;font-size:12px;font-family:ui-monospace,Menlo,Consolas,monospace}\
.msg pre{background:#f1f5f9;border-radius:8px;padding:8px 10px;margin:6px 0 8px;overflow-x:auto}\
.msg pre code{background:none;padding:0;font-size:11.5px;white-space:pre}\
.msg blockquote{margin:6px 0 8px;padding:2px 0 2px 10px;border-left:3px solid ' + primaryColor + '66;color:#4b5563}\
.msg hr{border:0;border-top:1px solid #e5e7eb;margin:10px 0}\
.msg del{opacity:.7}\
.msg .tbl{overflow-x:auto;margin:6px 0 8px;border:1px solid #e5e7eb;border-radius:10px;-webkit-overflow-scrolling:touch}\
.msg table{border-collapse:collapse;width:100%;font-size:12px;line-height:1.4}\
.msg th,.msg td{padding:6px 8px;text-align:left;vertical-align:top;border-bottom:1px solid #eef0f3;min-width:72px}\
.msg th{background:#f8fafc;font-weight:600;white-space:nowrap}\
.msg tbody tr:last-child td{border-bottom:0}\
.bot:has(.tbl){max-width:100%}\
.msg-tools{display:flex;justify-content:flex-end;margin:6px -4px -4px 0}\
.tool{\
  display:inline-flex;align-items:center;gap:4px;border:none;background:none;\
  color:#9ca3af;font:inherit;font-size:11px;padding:4px 6px;border-radius:8px;cursor:pointer;\
  min-height:28px;transition:color .15s,background .15s\
}\
.tool:hover,.tool:focus-visible{color:#dc2626;background:#fef2f2}\
.tool.armed{color:#dc2626;background:#fef2f2;font-weight:600}\
.hdr-btn.armed{background:rgba(255,255,255,.4);box-shadow:0 0 0 2px #fff inset}\
.hdr-btn[hidden]{display:none}\
:host(.dark) .tool{color:#64748b}\
:host(.dark) .tool:hover,:host(.dark) .tool.armed{color:#fca5a5;background:#3b1d24}\
.user{\
  background:linear-gradient(135deg,' + primaryColor + ',' + accentColor + ');\
  color:#fff;margin-left:auto;border-bottom-right-radius:4px\
}\
.user a{color:#fff}\
.bot{\
  background:#fff;color:#111827;\
  border:1px solid #e5e7eb;border-bottom-left-radius:4px;\
  box-shadow:0 1px 3px rgba(0,0,0,.05)\
}\
\
.typing{\
  background:#fff;border:1px solid #e5e7eb;border-bottom-left-radius:4px;\
  padding:10px 14px;display:inline-flex;align-items:center;gap:6px;\
  max-width:130px;border-radius:16px;margin-bottom:8px;\
  box-shadow:0 1px 3px rgba(0,0,0,.05)\
}\
.typing-text{font-size:12px;color:#9ca3af}\
.dots{display:flex;gap:3px}\
.dots span{\
  width:6px;height:6px;border-radius:50%;\
  background:' + primaryColor + ';opacity:.6;\
  animation:bounce .8s infinite ease-in-out\
}\
.dots span:nth-child(2){animation-delay:.15s}\
.dots span:nth-child(3){animation-delay:.3s}\
@keyframes bounce{0%,80%,100%{transform:translateY(0)}40%{transform:translateY(-5px)}}\
\
.chips{display:flex;flex-wrap:wrap;gap:5px;margin:2px 0 8px}\
.chip{\
  font-size:12px;padding:5px 11px;border-radius:16px;\
  border:1px solid ' + primaryColor + '55;background:' + primaryColor + '0a;\
  color:' + primaryColor + ';text-decoration:none;cursor:pointer;\
  transition:all .15s;display:inline-flex;align-items:center;gap:4px\
}\
.chip:hover{background:' + primaryColor + ';color:#fff}\
\
.card{\
  display:flex;gap:10px;padding:10px;\
  border:1px solid #e5e7eb;border-radius:12px;\
  background:#fff;margin-bottom:6px;max-width:88%;\
  box-shadow:0 1px 4px rgba(0,0,0,.05)\
}\
.card img{width:52px;height:52px;border-radius:8px;object-fit:cover;flex-shrink:0}\
.card .cb{flex:1;min-width:0}\
.card .ct{font-weight:600;font-size:12px;color:#111827}\
.card .cm{font-size:11px;color:#6b7280;margin:2px 0 6px}\
.card .cc-link{\
  display:inline-block;\
  background:linear-gradient(135deg,' + primaryColor + ',' + accentColor + ');\
  color:#fff;font-size:11px;padding:4px 10px;border-radius:12px;text-decoration:none\
}\
\
.vera-form{\
  background:#f8fafc;border:1px solid #e5e7eb;border-radius:14px;\
  padding:14px;margin-bottom:8px;max-width:94%\
}\
.vera-form .vf-title{font-weight:700;font-size:13px;color:#111827;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center}\
.vera-form .vf-close{background:none;border:none;cursor:pointer;color:#9ca3af;font-size:16px;line-height:1}\
.vera-form input,.vera-form textarea,.vera-form select{\
  width:100%;border:1px solid #e5e7eb;border-radius:8px;\
  padding:8px 10px;font-size:12px;outline:none;\
  font-family:inherit;transition:border .15s;margin-bottom:6px;\
  background:#fff;color:#111827\
}\
.vera-form textarea{resize:none}\
.vera-form input:focus,.vera-form textarea:focus,.vera-form select:focus{border-color:' + primaryColor + '}\
.vera-form .vf-row{display:flex;gap:6px}\
.vera-form .vf-row input{flex:1}\
.vera-form .vf-submit{\
  background:linear-gradient(135deg,' + primaryColor + ',' + accentColor + ');\
  color:#fff;border:none;border-radius:20px;\
  padding:9px 18px;font-size:12px;font-weight:700;\
  cursor:pointer;width:100%;transition:opacity .15s\
}\
.vera-form .vf-submit:hover{opacity:.9}\
.vera-form .vf-submit:disabled{opacity:.4;cursor:not-allowed}\
.vera-form .vf-title{align-items:flex-start;gap:8px}\
.vera-form .vf-intro{font-size:12.5px;line-height:1.5;color:#4b5563;margin:-4px 0 10px}\
.vera-form .vf-label{display:block;font-size:12px;font-weight:600;color:#374151;margin:0 0 4px}\
.vera-form .vf-note{font-size:11px;color:#6b7280;margin:8px 0 0;text-align:center}\
.vera-form .vf-note a{color:inherit;text-decoration:underline}\
.vera-form button:focus-visible,.vera-video button:focus-visible,.vera-call .vc-go:focus-visible{outline:2px solid ' + primaryColor + ';outline-offset:2px}\
\
.vera-video{border:1px solid #e5e7eb;border-radius:14px;overflow:hidden;background:#fff;margin-bottom:8px;max-width:94%}\
.vera-video .vv-play{display:block;position:relative;width:100%;aspect-ratio:16/9;padding:0;border:0;cursor:pointer;background:linear-gradient(135deg,' + primaryColor + ',' + accentColor + ')}\
.vera-video .vv-play img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}\
.vera-video .vv-icon{position:absolute;left:50%;top:50%;width:52px;height:52px;margin:-26px 0 0 -26px;border-radius:50%;background:rgba(255,255,255,.94);box-shadow:0 2px 10px rgba(0,0,0,.3);transition:transform .15s}\
.vera-video .vv-icon::after{content:"";position:absolute;left:20px;top:15px;border-style:solid;border-width:11px 0 11px 17px;border-color:transparent transparent transparent ' + primaryColor + '}\
.vera-video .vv-play:hover .vv-icon{transform:scale(1.06)}\
.vera-video .vv-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:9px 12px;font-size:12px;font-weight:600;color:#111827}\
.vera-video .vv-foot a{font-weight:500;color:#6b7280;white-space:nowrap}\
\
.vera-call{display:flex;justify-content:space-between;align-items:center;gap:12px;border:1px solid #e5e7eb;border-radius:14px;background:#fff;padding:12px;margin-bottom:8px;max-width:94%}\
.vera-call .ct{font-weight:600;font-size:12.5px;line-height:1.35;color:#111827}\
.vera-call .cm{font-size:11.5px;line-height:1.4;color:#6b7280;margin-top:2px}\
.vera-call .vc-go{flex-shrink:0;display:inline-flex;align-items:center;min-height:36px;padding:0 14px;border:0;border-radius:18px;background:linear-gradient(135deg,' + primaryColor + ',' + accentColor + ');color:#fff;font-family:inherit;font-size:12px;font-weight:700;text-decoration:none;cursor:pointer}\
@media (max-width:640px){.vera-form input,.vera-form textarea,.vera-form select{font-size:16px}.vera-video .vv-play .vv-icon{transition:none}}\
\
.inp{\
  display:flex;padding:10px 12px;border-top:1px solid #f1f5f9;\
  background:#fff;gap:8px;align-items:center;flex-shrink:0\
}\
.inp input{\
  flex:1;border:1.5px solid #e5e7eb;border-radius:22px;\
  padding:9px 16px;font-size:13px;outline:none;transition:border .15s;\
  font-family:inherit;background:#f8fafc;color:#111827\
}\
.inp input:focus{border-color:' + primaryColor + ';background:#fff}\
.inp input::placeholder{color:#9ca3af}\
.inp button{\
  background:linear-gradient(135deg,' + primaryColor + ',' + accentColor + ');\
  color:#fff;border:none;border-radius:50%;\
  width:36px;height:36px;cursor:pointer;\
  display:flex;align-items:center;justify-content:center;\
  flex-shrink:0;transition:opacity .15s,transform .1s\
}\
.inp button:hover{opacity:.9}\
.inp button:active{transform:scale(.95)}\
.inp button:disabled{opacity:.35;cursor:not-allowed}\
.send-icon{width:15px;height:15px;fill:#fff}\
\
.powered{text-align:center;padding:5px;font-size:10px;color:#cbd5e1;background:#fff;border-top:1px solid #f1f5f9}\
.powered a{color:#94a3b8;text-decoration:none}\
.powered a:hover{color:' + primaryColor + '}\
\
:host(.dark) .panel{background:#1e2535;border-color:rgba(255,255,255,.06)}\
:host(.dark) .body{background:#131c2e}\
:host(.dark) .bot{background:#2a3448;color:#f1f5f9;border-color:#374357}\
:host(.dark) .msg code,:host(.dark) .msg pre{background:#1b2436}\
:host(.dark) .msg .tbl{border-color:#374357}\
:host(.dark) .msg th{background:#232d40}\
:host(.dark) .msg th,:host(.dark) .msg td{border-bottom-color:#374357}\
:host(.dark) .msg blockquote{color:#cbd5e1}\
:host(.dark) .msg hr{border-top-color:#374357}\
:host(.dark) .typing{background:#2a3448;border-color:#374357}\
:host(.dark) .typing-text{color:#94a3b8}\
:host(.dark) .greeting{background:#1e2535;color:#e2e8f0;border-color:#374357}\
:host(.dark) .greeting::after{background:#1e2535;border-color:#374357}\
:host(.dark) .inp{background:#1e2535;border-top-color:#374357}\
:host(.dark) .inp input{background:#131c2e;color:#f1f5f9;border-color:#374357}\
:host(.dark) .inp input::placeholder{color:#64748b}\
:host(.dark) .powered{background:#1e2535;border-top-color:#374357;color:#475569}\
:host(.dark) .powered a{color:#64748b}\
:host(.dark) .welcome{color:#94a3b8}\
:host(.dark) .welcome-title{color:#f1f5f9}\
:host(.dark) .welcome-sub{color:#64748b}\
:host(.dark) .welcome-icon{background:' + primaryColor + '22}\
:host(.dark) .faq{background:#2a3448;color:#cbd5e1;border-color:#374357}\
:host(.dark) .faq:hover{background:' + primaryColor + '1a}\
:host(.dark) .vera-form{background:#2a3448;border-color:#374357}\
:host(.dark) .vera-form input,:host(.dark) .vera-form textarea,:host(.dark) .vera-form select{background:#131c2e;color:#f1f5f9;border-color:#374357}\
:host(.dark) .vera-form .vf-title{color:#f1f5f9}\
:host(.dark) .vera-form .vf-intro,:host(.dark) .vera-form .vf-label{color:#cbd5e1}\
:host(.dark) .vera-form .vf-note,:host(.dark) .vera-call .cm,:host(.dark) .vera-video .vv-foot a{color:#94a3b8}\
:host(.dark) .vera-video,:host(.dark) .vera-call{background:#2a3448;border-color:#374357}\
:host(.dark) .vera-video .vv-foot,:host(.dark) .vera-call .ct{color:#f1f5f9}\
:host(.dark) .card{background:#2a3448;border-color:#374357}\
:host(.dark) .card .ct{color:#f1f5f9}\
:host(.dark) .card .cm{color:#94a3b8}\
:host(.dark) .body::-webkit-scrollbar-thumb{background:#374357}\
';

  var styleEl = document.createElement('style');
  styleEl.textContent = css;
  shadow.appendChild(styleEl);

  // ── Dark / light mode ────────────────────────────────────────────
  function isDarkHost() {
    if (themeMode === 'dark') return true;
    if (themeMode === 'light') return false;
    // auto: check host page class first, then system preference
    var htmlEl = document.documentElement;
    if (htmlEl.classList.contains('dark') || htmlEl.getAttribute('data-theme') === 'dark') return true;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  function applyTheme() {
    if (isDarkHost()) { host.classList.add('dark'); }
    else              { host.classList.remove('dark'); }
  }
  applyTheme();

  // React to host-page theme class changes (Tailwind dark mode toggle, etc.)
  if (window.MutationObserver) {
    new MutationObserver(applyTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-theme'] });
  }
  // React to OS-level dark mode changes
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) { mq.addEventListener('change', applyTheme); }
    else if (mq.addListener)  { mq.addListener(applyTheme); } // Safari <14 fallback
  }

  // ── FAB ─────────────────────────────────────────────────────────
  var fabInitial = escHTML(widgetTitle.charAt(0).toUpperCase());
  var fab = document.createElement('button');
  fab.className = 'fab';
  fab.setAttribute('aria-label', 'Chat with ' + widgetTitle); // setAttribute takes plain text
  // Puts the logo in an avatar circle; a logo that fails to load falls back to the initial.
  function showLogo(el) {
    if (!logoUrl || !el) return;
    var img = document.createElement('img');
    img.alt = '';
    img.src = logoUrl;
    // The launcher is a speech bubble (owner, 2026-11-28), so the logo sits in a rounded square.
    img.style.cssText = 'width:100%;height:100%;border-radius:10px;object-fit:cover;background:#fff';
    img.onerror = function () { el.textContent = widgetTitle.charAt(0).toUpperCase(); };
    el.textContent = '';
    el.appendChild(img);
  }
  fab.innerHTML = '<div class="avatar">' + fabInitial + '</div><div class="pulse"></div>';
  shadow.appendChild(fab);
  showLogo(fab.querySelector('.avatar'));

  // ── Greeting bubble ──────────────────────────────────────────────
  var greeting = document.createElement('div');
  greeting.className = 'greeting';
  greeting.style.display = 'none';
  shadow.appendChild(greeting);

  // Greeting bubble text, persona-aware. data-brand names who the assistant speaks for in
  // platform mode (MarketFlow's own landing says MarketFlow); other platform pages keep the
  // Codevertex default.
  // Not named brandName: that var would shadow the hoisted brandName() below (answers then threw).
  // Never "AI" in how the assistant introduces itself (owner, 8 December 2026): "Vera from
  // Codevertex Africa", or the person who speaks for the business (setSpeaker).
  var greetingBrand = ((script && script.dataset.brand) || 'Codevertex Africa').slice(0, 40);
  function greetingLine() {
    return 'Hi! I\'m ' + (mode === 'platform' ? widgetTitle + ' from ' + greetingBrand : speakerLine) + '. How can I help?';
  }
  greeting.textContent = greetingLine();

  // data-wait-consent="true": the page shows the shared cookie notice, so the greeting waits for
  // the visitor's choice (the cv_cookie_consent cookie, or the cv:cookie-consent event) instead
  // of covering the notice on a phone.
  var waitConsent = !!(script && script.dataset.waitConsent === 'true');
  function consentChosen() {
    return document.cookie.split(';').some(function (c) { return c.trim().indexOf('cv_cookie_consent=') === 0; });
  }
  function showGreeting() {
    if (panelOpen) return;
    if (autoOpen) { openPanel(); return; }
    greeting.style.display = 'block';
    setTimeout(function () { greeting.style.display = 'none'; }, 8000);
  }
  var greetingTimer = setTimeout(function () {
    if (panelOpen) return;
    if (waitConsent && !consentChosen()) {
      window.addEventListener('cv:cookie-consent', function () { setTimeout(showGreeting, 1200); }, { once: true });
      return;
    }
    showGreeting();
  }, 2500);

  // ── FAQ chips ────────────────────────────────────────────────────
  var platformFaqs      = ['What is MarketFlow?', 'Tell me about Digitika courses', 'How does ordering work?', 'Get support'];
  // The direct-selling list stays with Forever Living pages; any other business gets neutral
  // actions until it sets its own (data-quick-actions).
  var flpFaqs           = ['What products do you offer?', 'How does the business work?', 'How can I join?', 'Book a call'];
  var tenantFaqs        = ['What do you offer?', 'Prices and how to order', 'Send us a message', 'Report a problem'];
  var cafeFaqs          = ['View our menu', 'Book a table', 'Upcoming events', 'Opening hours'];
  var marketflowCrmFaqs = ['What is MarketFlow CRM?', 'CRM features', 'Request a demo', 'Pricing & plans'];
  var faqList = mode === 'platform' ? platformFaqs
    : businessType === 'flp'            ? flpFaqs
    : businessType === 'cafe'           ? cafeFaqs
    : businessType === 'marketflow-crm' ? marketflowCrmFaqs
    : tenantFaqs;

  // A site's own quick actions (owner, 2026-11-28: the generic "Book a call" list did not fit
  // Hadia). data-quick-actions="Label|Label>/path|Label>https://..." : up to 5, each a question
  // sent to Vera, or a link when ">" names a same-site path or an https page.
  var faqLinks = {};
  (function () {
    var raw = (script && script.dataset.quickActions) || '';
    if (!raw) return;
    var list = [];
    raw.split('|').forEach(function (item) {
      var parts = item.split('>');
      var label = (parts[0] || '').trim().slice(0, 60);
      var href = (parts.slice(1).join('>') || '').trim();
      if (!label || list.length >= 5) return;
      // A same-site path ("/search", not "//host"), an anchor on this page ("#booking"), or https.
      if (href && !/^\/(?!\/)[^\s"'<>\\]*$/.test(href) && !/^#[A-Za-z0-9_-]+$/.test(href) &&
          !/^https:\/\/[^\s"'<>\\]+$/i.test(href)) href = '';
      if (href.length > 500) href = '';
      list.push(label);
      if (href) faqLinks[label] = href;
    });
    if (list.length) faqList = list;
  })();

  var faqHTML = faqList.map(function (q) {
    return '<button class="faq" data-q="' + escAttr(q) + '">' + escHTML(q) + '</button>';
  }).join('');

  // Header action buttons: the business's contacts (rendered by renderContacts), clear, close.
  var hdrActions = '<span class="hdr-contacts" id="vera-contacts"></span>';
  hdrActions += '<button class="hdr-btn" id="vera-clear" aria-label="Clear chat" title="Clear chat" hidden>' +
    '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>' +
    '</button>';
  hdrActions += '<button class="hdr-btn" id="vera-close" aria-label="Close">&#x2715;</button>';

  // ── Header contacts (owner, 7 December 2026) ─────────────────────
  // Every number the business lists: the page's own data-whatsapp and data-phone first, then its
  // support line and each outlet from widget-config. One number: the buttons call or open
  // WhatsApp at once. Several: they open a short list to pick from. The call button sends out
  // waves and the WhatsApp button pops a typing bubble, so both read as live ways to reach a
  // person; nothing moves for visitors who ask for less motion.
  var contactList = [];
  function digitsOf(v) { return String(v || '').replace(/[^0-9]/g, ''); }
  function addContact(c) {
    var wa = digitsOf(c.whatsapp);
    var tel = String(c.phone || '').replace(/[^0-9+]/g, '');
    if (wa.length < 7) wa = '';
    if (digitsOf(tel).length < 7) tel = '';
    if (!wa && !tel) return;
    var key = digitsOf(tel) + '|' + wa;
    for (var i = 0; i < contactList.length; i++) { if (contactList[i].key === key) return; }
    if (contactList.length >= 8) return;
    contactList.push({ key: key, label: String(c.label || '').slice(0, 80), wa: wa, tel: tel });
  }
  if (waNumber || phoneNumber) addContact({ label: subtitle || widgetTitle, whatsapp: waNumber, phone: phoneNumber });

  var WA_ICON = '<svg width="17" height="17" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.16-.17.2-.35.22-.64.08-.3-.15-1.26-.47-2.39-1.48-.88-.79-1.48-1.76-1.65-2.06-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.18.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.61-.92-2.21-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.07.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.7.63.71.22 1.36.19 1.87.12.57-.09 1.76-.72 2-1.41.25-.7.25-1.29.18-1.41-.08-.13-.28-.2-.57-.35M12.05 21.79a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.65-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.88 9.89-9.88 2.64 0 5.12 1.03 6.99 2.9a9.83 9.83 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.89 9.88m8.41-18.3A11.82 11.82 0 0 0 12.05 0C5.5 0 .16 5.34.16 11.89c0 2.1.55 4.14 1.59 5.95L.06 24l6.3-1.65a11.88 11.88 0 0 0 5.68 1.45h.01c6.55 0 11.89-5.34 11.89-11.89 0-3.18-1.24-6.16-3.48-8.41Z"/></svg>';
  var CALL_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="#fff" aria-hidden="true"><path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1C10.61 21 3 13.39 3 4c0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z"/></svg>';

  function renderContacts() {
    var box = shadow.getElementById('vera-contacts');
    if (!box) return;
    var firstWa = null, firstTel = null, waCount = 0, telCount = 0;
    for (var i = 0; i < contactList.length; i++) {
      if (contactList[i].wa) { waCount++; if (!firstWa) firstWa = contactList[i]; }
      if (contactList[i].tel) { telCount++; if (!firstTel) firstTel = contactList[i]; }
    }
    var html = '';
    if (firstWa) {
      var waLabel = waCount > 1 ? 'WhatsApp us: choose a number' : 'WhatsApp us';
      html += waCount > 1
        ? '<button type="button" class="hdr-btn hdr-wa" data-sheet="wa" aria-label="' + waLabel + '" title="' + waLabel + '">'
        : '<a class="hdr-btn hdr-wa" href="' + escAttr('https://wa.me/' + firstWa.wa) + '" target="_blank" rel="noreferrer" aria-label="' + waLabel + '" title="' + waLabel + '">';
      html += WA_ICON + '<span class="wa-pop" aria-hidden="true"><i></i><i></i><i></i></span>' + (waCount > 1 ? '</button>' : '</a>');
    } else if (emailHref) {
      html += '<a class="hdr-btn" href="' + escAttr(emailHref) + '" title="Email us" aria-label="Email us">' +
        '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m2 4 10 9 10-9"/></svg></a>';
    }
    if (firstTel || callUrl) {
      var callLabel = telCount > 1 ? 'Call us: choose a number' : 'Call us';
      if (telCount > 1) {
        html += '<button type="button" class="hdr-btn hdr-call" data-sheet="call" aria-label="' + callLabel + '" title="' + callLabel + '">' + CALL_ICON + '</button>';
      } else {
        var href = callUrl || ('tel:' + firstTel.tel);
        html += '<a class="hdr-btn hdr-call" href="' + escAttr(href) + '"' + (callUrl ? ' target="_blank" rel="noreferrer"' : '') +
          ' aria-label="' + callLabel + '" title="' + callLabel + '">' + CALL_ICON + '</a>';
      }
    }
    box.innerHTML = html;
  }

  function openContactSheet() {
    var sheet = shadow.getElementById('vera-csheet');
    if (!sheet) return;
    var rows = contactList.map(function (c) {
      return '<div class="crow"><span class="crow-name">' + escHTML(c.label || 'Call us') + '</span>' +
        (c.tel ? '<a class="c-call" href="' + escAttr('tel:' + c.tel) + '">Call</a>' : '') +
        (c.wa ? '<a class="c-wa" href="' + escAttr('https://wa.me/' + c.wa) + '" target="_blank" rel="noreferrer">WhatsApp</a>' : '') +
        '</div>';
    }).join('');
    sheet.innerHTML = '<div class="csheet-hd"><span>Reach us</span><button type="button" class="csheet-x" aria-label="Close contacts">&#x2715;</button></div>' + rows;
    sheet.hidden = false;
    var x = sheet.querySelector('.csheet-x');
    if (x) x.focus();
  }
  shadow.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target : null;
    if (!t) return;
    if (t.closest('[data-sheet]')) { e.preventDefault(); openContactSheet(); return; }
    if (t.closest('.csheet-x')) { shadow.getElementById('vera-csheet').hidden = true; }
  });

  // ── "Rate us on Google" (owner, 7 December 2026) ──────────────────
  // For a business with a Google review link in its SSO settings (widget-config review_url): asked
  // at the end of a helpful chat (the visitor says thanks or goodbye after two answers) or after
  // the fifth answer, and at most once in 60 days per browser, so it never nags.
  var reviewURL = '';
  var reviewName = '';
  var answersThisChat = 0;
  var REVIEW_KEY = 'vera_review_' + tenantSlug;
  var REVIEW_GAP = 60 * 24 * 3600 * 1000;
  var CHAT_DONE = /\b(thanks|thank you|thank u|thx|asante|bye|goodbye|that'?s all|that helps|that helped|perfect|great help)\b/i;
  function reviewAllowed() {
    try {
      var v = Number(localStorage.getItem(REVIEW_KEY) || 0);
      return !v || Date.now() - v > REVIEW_GAP;
    } catch (e) { return false; }
  }
  function afterAnswer() {
    answersThisChat++;
    if (!reviewURL || !reviewAllowed() || shadow.querySelector('.review-ask')) return;
    var done = CHAT_DONE.test(lastVisitorText || '');
    if (!(done && answersThisChat >= 2) && answersThisChat < 5) return;
    try { localStorage.setItem(REVIEW_KEY, String(Date.now())); } catch (e) { return; }
    var box = shadow.getElementById('vera-body');
    if (!box) return;
    var ask = document.createElement('div');
    ask.className = 'review-ask';
    ask.innerHTML = '<div>Glad I could help. Would you rate <strong>' + escHTML(reviewName || widgetTitle) +
      '</strong> on Google? It takes a minute and helps others find us.</div>' +
      '<div class="review-actions"><a class="review-go" href="' + escAttr(reviewURL) + '" target="_blank" rel="noreferrer">Rate on Google</a>' +
      '<button type="button" class="review-no">Not now</button></div>';
    ask.querySelector('.review-no').addEventListener('click', function () { ask.remove(); });
    box.appendChild(ask);
  }

  // ── Panel ────────────────────────────────────────────────────────
  var panel = document.createElement('div');
  panel.className = 'panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', widgetTitle + ' chat');

  var welcomeHTML = [
    '  <div class="welcome" id="vera-welcome">',
    '    <div class="welcome-icon">' + escHTML(widgetTitle.charAt(0).toUpperCase()) + '</div>',
    '    <div class="welcome-title">Hello! I\'m ' + escHTML(speakerLine) + '</div>',
    // The line above names the business already.
    '    <div class="welcome-sub">' + (speakerLine === speakerName ? subtitleText + '<br>' : '') + 'Ask me anything.</div>',
    '    <div class="faqs" id="vera-faqs">' + faqHTML + '</div>',
    '  </div>',
  ].join('');

  panel.innerHTML = [
    '<div class="hdr">',
    '  <div class="hdr-avatar">' + fabInitial + '</div>',
    '  <div class="hdr-info">',
    '    <div class="hdr-name"><span class="hdr-dot"></span>' + escHTML(widgetTitle) + '</div>',
    '    <div class="hdr-sub">' + subtitleText + '</div>',
    '  </div>',
    '  <div class="hdr-actions">' + hdrActions + '</div>',
    '</div>',
    '<div class="csheet" id="vera-csheet" role="dialog" aria-label="Contacts" hidden></div>',
    '<div class="body" id="vera-body">',
    welcomeHTML,
    '</div>',
    '<form class="inp" id="vera-form">',
    '  <input id="vera-input" placeholder="' + escAttr(askLabel()) + '" autocomplete="off" aria-label="Message" />',
    '  <button type="submit" aria-label="Send">',
    '    <svg class="send-icon" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path d="M2 21l21-9L2 3v7l15 2-15 2v7z"/></svg>',
    '  </button>',
    '</form>',
    '<div class="powered" hidden>Powered by <a href="https://codevertexafrica.com" target="_blank" rel="noreferrer">Codevertex</a></div>',
  ].join('');
  shadow.appendChild(panel);
  renderContacts();
  showLogo(panel.querySelector('.hdr-avatar'));
  showLogo(panel.querySelector('.welcome-icon'));
  applyWhiteLabel(panel.querySelector('.powered'));

  // applyWhiteLabel keeps "Powered by Codevertex" off for a tenant whose plan includes white label
  // (the Business plan, as on the /p, /f and /book pages). The server decides from the plan, so a
  // page cannot turn the badge off on its own. The badge starts hidden so a white label site never
  // flashes it, and shows on any other answer or a failure. A reply slower than 4 seconds shows it
  // meanwhile; the answer, when it comes, still decides.
  function applyWhiteLabel(badge) {
    if (!badge) return;
    var timer = setTimeout(function () { badge.hidden = false; }, 4000);
    fetch(apiURL + '/api/v1/public/widget-config?tenant=' + encodeURIComponent(tenantSlug))
      .then(function (r) { return r.ok ? r.json() : {}; })
      .then(function (cfg) {
        clearTimeout(timer);
        badge.hidden = !!(cfg && cfg.white_label === true);
        if (cfg && Array.isArray(cfg.contacts)) {
          cfg.contacts.forEach(function (c) { if (c && typeof c === 'object') addContact(c); });
          renderContacts();
        }
        if (cfg && typeof cfg.review_url === 'string' && /^https:[/][/][^\s"'<>]+$/i.test(cfg.review_url) && cfg.review_url.length <= 1000) {
          reviewURL = cfg.review_url;
        }
        if (cfg && typeof cfg.name === 'string') reviewName = cfg.name.slice(0, 80);
        if (cfg && cfg.assistant && setSpeaker(cfg.assistant.name, cfg.assistant.line)) {
          greeting.textContent = greetingLine();
          var hello = shadow.querySelector('.welcome-title');
          if (hello) hello.textContent = 'Hello! I\'m ' + speakerLine;
          var box = shadow.getElementById('vera-input');
          if (box) box.placeholder = askLabel();
        }
        // The assistant on the business's own website needs a plan with it (owner, 2026-12-03);
        // MarketFlow's own pages (/p and the rest) always keep it. Only an explicit false hides it.
        if (cfg && cfg.site_chat === false && !/(^|\.)codevertexafrica\.com$/i.test(location.hostname)) {
          fab.hidden = true;
          panel.hidden = true;
          return;
        }
        // A page that passes no logo shows the tenant's own (owner, 2026-11-28: Codevertex and
        // Urban Loft showed the initial). Same https-only rule as data-logo-url.
        var fromProfile = cfg && typeof cfg.logo_url === 'string' ? cfg.logo_url : '';
        if (!logoUrl && /^https:\/\/[^\s"'<>()\\]+$/i.test(fromProfile) && fromProfile.length <= 1000) {
          logoUrl = fromProfile;
          showLogo(fab.querySelector('.avatar'));
          showLogo(panel.querySelector('.hdr-avatar'));
          showLogo(panel.querySelector('.welcome-icon'));
        }
      })
      .catch(function () { clearTimeout(timer); badge.hidden = false; });
  }

  var panelOpen = false;

  var historyRestored = false;
  function restoreHistory() {
    if (historyRestored || chatHistory.length === 0) return;
    historyRestored = true;
    removeWelcome();
    chatHistory.forEach(function (pair) {
      appendMsg('user', escHTML(pair.q));
      addTools(appendMsg('bot', md(pair.a)), pair);
    });
  }

  function openPanel() {
    panelOpen = true;
    panel.classList.add('open');
    restoreHistory();
    fab.innerHTML = '<div class="close-icon">&#x2715;</div>';
    var inp = shadow.getElementById('vera-input');
    if (inp) inp.focus();
  }
  function closePanel() {
    panelOpen = false;
    panel.classList.remove('open');
    fab.innerHTML = '<div class="avatar">' + fabInitial + '</div><div class="pulse"></div>';
    showLogo(fab.querySelector('.avatar'));
  }

  fab.addEventListener('click', function () {
    greeting.style.display = 'none';
    clearTimeout(greetingTimer);
    if (panelOpen) { closePanel(); } else { openPanel(); }
  });
  greeting.addEventListener('click', function () {
    greeting.style.display = 'none';
    openPanel();
  });
  shadow.getElementById('vera-close').addEventListener('click', function () { closePanel(); });
  // A button on the host page opens the chat: <button data-vera-open>Chat with us</button>.
  document.addEventListener('click', function (e) {
    var opener = e.target && e.target.closest ? e.target.closest('[data-vera-open]') : null;
    if (!opener) return;
    e.preventDefault();
    greeting.style.display = 'none';
    clearTimeout(greetingTimer);
    if (!panelOpen) openPanel();
  });

  // FAQ chip clicks (delegated on the panel, since a cleared chat redraws the welcome block)
  panel.addEventListener('click', function (e) {
    if (!e.target.closest('#vera-faqs')) return;
    var btn = e.target.closest('.faq');
    if (!btn) return;
    var q = btn.dataset.q;

    // A site's own quick action that is a link opens the page.
    if (faqLinks[q]) {
      if (faqLinks[q].charAt(0) === '#') {
        var target = document.getElementById(faqLinks[q].slice(1));
        if (target) { closePanel(); target.scrollIntoView({ behavior: 'smooth' }); return; }
      }
      window.location.href = faqLinks[q];
      return;
    }

    // Cafe quick actions — navigate directly without an AI round-trip
    if (businessType === 'cafe') {
      if (q === 'View our menu') {
        window.location.href = '/menu';
        return;
      }
      if (q === 'Upcoming events') {
        window.location.href = '/events';
        return;
      }
      if (q === 'Book a table') {
        if (typeof window.__openTableBooking === 'function') {
          window.__openTableBooking();
          closePanel();
        } else {
          window.location.href = '/events?tab=reserve';
        }
        return;
      }
      // 'Opening hours' falls through to sendMessage
    }

    sendMessage(q);
  });

  var body    = shadow.getElementById('vera-body');
  var form    = shadow.getElementById('vera-form');
  var input   = shadow.getElementById('vera-input');
  var sending = false;

  function scrollBottom() { body.scrollTop = body.scrollHeight; }

  function removeWelcome() {
    var w = body.querySelector('#vera-welcome');
    if (w) w.remove();
  }

  function appendMsg(role, html) {
    removeWelcome();
    var d = document.createElement('div');
    d.className = 'msg ' + (role === 'user' ? 'user' : 'bot');
    d.innerHTML = html;
    body.appendChild(d);
    scrollBottom();
    syncClearButton();
    return d;
  }

  // ── Delete and clear ─────────────────────────────────────────────
  // marketflow-ai (84d29f9) empties the stored session or drops one stored turn. The call is
  // fire and forget: a failure still leaves this browser's copy removed.
  function eraseOnServer(path) {
    if (!sessionID) return;
    try {
      fetch(apiURL + '/api/v1/public/chat/sessions/' + encodeURIComponent(sessionID) + path, {
        method: 'DELETE',
        headers: { 'X-Tenant-ID': tenantSlug },
      }).catch(function () {});
    } catch (e) { /* ignore */ }
  }

  var clearBtn = shadow.getElementById('vera-clear');
  function syncClearButton() {
    if (clearBtn) clearBtn.hidden = !body.querySelector('.msg');
  }

  // A two-tap confirm: the first tap arms the button for three seconds.
  function armed(btn, label) {
    if (btn.dataset.armed === '1') return true;
    btn.dataset.armed = '1';
    var prev = btn.getAttribute('aria-label');
    btn.classList.add('armed');
    btn.setAttribute('aria-label', label);
    btn.title = label;
    setTimeout(function () {
      btn.dataset.armed = '';
      btn.classList.remove('armed');
      btn.setAttribute('aria-label', prev);
      btn.title = prev;
    }, 3000);
    return false;
  }

  // Removes one exchange: the question above the answer, the answer, and the cards,
  // chips or forms that came with it (everything up to the next question).
  function removeExchange(bubble, entry) {
    var q = bubble.previousElementSibling;
    while (q && !(q.classList.contains('msg') && q.classList.contains('user'))) q = q.previousElementSibling;
    var n = bubble.nextElementSibling;
    while (n && !(n.classList.contains('msg') && n.classList.contains('user'))) {
      var next = n.nextElementSibling;
      n.remove();
      n = next;
    }
    if (q) q.remove();
    bubble.remove();
    if (entry) {
      var t = entry.t;
      if (typeof t === 'number') {
        eraseOnServer('/turns/' + t);
        turnCount = Math.max(0, turnCount - 1);
        chatHistory.forEach(function (p) { if (typeof p.t === 'number' && p.t > t) p.t -= 1; });
      }
      chatHistory = chatHistory.filter(function (p) { return p !== entry; });
      saveHistory();
    }
    if (!body.querySelector('.msg')) body.innerHTML = welcomeHTML;
    syncClearButton();
  }

  // addTools puts a delete button under an answer. entry is its chatHistory pair, or null.
  function addTools(bubble, entry) {
    var tools = document.createElement('div');
    tools.className = 'msg-tools';
    var del = document.createElement('button');
    del.type = 'button';
    del.className = 'tool';
    del.setAttribute('aria-label', 'Delete this question and answer');
    del.title = 'Delete';
    del.innerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg><span>Delete</span>';
    del.addEventListener('click', function () {
      if (!armed(del, 'Tap again to delete')) { del.querySelector('span').textContent = 'Tap again'; setTimeout(function () { var s = del.querySelector('span'); if (s) s.textContent = 'Delete'; }, 3000); return; }
      removeExchange(bubble, entry);
    });
    tools.appendChild(del);
    bubble.appendChild(tools);
  }

  if (clearBtn) {
    clearBtn.addEventListener('click', function () {
      if (sending || !armed(clearBtn, 'Tap again to clear the chat')) return;
      eraseOnServer('');
      sessionID = null;
      chatHistory = [];
      turnCount = 0;
      storeDel(SESSION_KEY); storeDel(HISTORY_KEY); storeDel(TURNS_KEY); storeDel(ACTIVE_KEY); storeDel(FORM_KEY);
      formSettled = false;
      formSubmitCount = 0;
      body.innerHTML = welcomeHTML;
      syncClearButton();
      input.focus();
    });
  }

  function showTyping(label) {
    var d = document.createElement('div');
    d.className = 'typing';
    d.innerHTML = '<span class="typing-text">' + escHTML(label || 'Thinking') + '</span><div class="dots"><span></span><span></span><span></span></div>';
    body.appendChild(d);
    scrollBottom();
    return d;
  }

  // ── Dynamic in-chat form builder ─────────────────────────────────
  // onSubmit(data, ctl) receives the trimmed values. ctl.done() removes the form; ctl.fail(msg)
  // keeps it open with the visitor's input, shows msg and re-enables the button, so a failed
  // submit can be retried instead of being reported as sent.
  function buildForm(config, onSubmit) {
    var wrap = document.createElement('div');
    wrap.className = 'vera-form';

    var titleBar = document.createElement('div');
    titleBar.className = 'vf-title';
    titleBar.innerHTML = escHTML(config.title) + '<button class="vf-close" aria-label="Close">&#x2715;</button>';
    titleBar.querySelector('.vf-close').addEventListener('click', function () {
      wrap.remove();
      if (!config.help) settleForm();
      appendMsg('bot', md("No problem! Is there anything else I can help with?"));
    });
    wrap.appendChild(titleBar);
    // What the visitor gets for the details, right under the title.
    if (config.intro) {
      var intro = document.createElement('p');
      intro.className = 'vf-intro';
      intro.textContent = config.intro;
      wrap.appendChild(intro);
    }

    var fields = {};
    config.fields.forEach(function (f) {
      var el;
      if (f.type === 'select') {
        el = document.createElement('select');
        var defaultOpt = document.createElement('option');
        defaultOpt.value = '';
        defaultOpt.textContent = f.placeholder || f.label + '…';
        el.appendChild(defaultOpt);
        (f.options || []).forEach(function (opt) {
          var o = document.createElement('option');
          o.value = opt;
          o.textContent = opt;
          el.appendChild(o);
        });
      } else if (f.type === 'textarea') {
        el = document.createElement('textarea');
        el.placeholder = f.placeholder || f.label;
        el.rows = 3;
      } else if (f.type === 'checkbox') {
        // A tick, read through .checked (see the submit handler). f.checked: ticked from the start.
        var row = document.createElement('label');
        row.style.cssText = 'display:flex;gap:8px;align-items:flex-start;font-size:12px;line-height:1.4;margin:2px 0 8px;cursor:pointer';
        el = document.createElement('input');
        el.type = 'checkbox';
        el.checked = !!f.checked;
        el.style.cssText = 'width:auto;margin-top:2px';
        var txt = document.createElement('span');
        txt.textContent = f.label;
        row.appendChild(el);
        row.appendChild(txt);
        el.id = 'vf-' + f.name;
        wrap.appendChild(row);
        fields[f.name] = el;
        return;
      } else {
        el = document.createElement('input');
        el.type = f.type || 'text';
        el.placeholder = f.placeholder || f.label + (f.required ? ' *' : '');
      }
      el.id = 'vf-' + f.name;
      el.setAttribute('aria-label', f.label);
      if (f.autocomplete) el.autocomplete = f.autocomplete;
      // A question stays readable while it is answered; a placeholder disappears.
      if (f.showLabel) {
        var lab = document.createElement('label');
        lab.className = 'vf-label';
        lab.htmlFor = el.id;
        lab.textContent = f.label;
        wrap.appendChild(lab);
      }
      if (f.maxLength) el.maxLength = f.maxLength;
      // Pre-fill with default value when provided (signed-in user data, or details the
      // visitor already typed in the chat)
      if (f.defaultValue) {
        el.value = f.defaultValue;
        // Lock pre-filled auth fields to prevent accidental override
        if (f.name === 'email' && authUserEmail && f.defaultValue === authUserEmail) {
          el.readOnly = true;
          el.style.opacity = '0.7';
          el.title = 'Verified email from your account';
        }
      }
      wrap.appendChild(el);
      fields[f.name] = el;
    });

    var errorEl = document.createElement('p');
    errorEl.setAttribute('role', 'alert');
    errorEl.style.cssText = 'font-size:12px;color:#b91c1c;margin:0 0 6px;display:none;line-height:1.4';
    wrap.appendChild(errorEl);

    var label = config.submitLabel || 'Submit →';
    var submitBtn = document.createElement('button');
    submitBtn.className = 'vf-submit';
    submitBtn.textContent = label;
    var ctl = {
      done: function () { wrap.remove(); },
      fail: function (msg) {
        errorEl.textContent = msg || 'That did not go through. Please try again.';
        errorEl.style.display = 'block';
        submitBtn.disabled = false;
        submitBtn.textContent = label;
        scrollBottom();
      },
    };
    submitBtn.addEventListener('click', function () {
      var data = {};
      var missing = [];
      config.fields.forEach(function (f) {
        var val = f.type === 'checkbox' ? (fields[f.name].checked ? 'yes' : '') : (fields[f.name].value || '').trim();
        if (f.required && !val) { missing.push(f.label); }
        data[f.name] = val;
      });
      if (missing.length) {
        ctl.fail('Please fill in: ' + missing.join(', '));
        return;
      }
      if (data.phone !== undefined && data.phone && !validPhone(data.phone)) {
        ctl.fail('Please check the phone number, like 0712 345 678 or +254 712 345 678.');
        return;
      }
      if (data.email !== undefined && data.email && !EMAIL_RE.test(data.email)) {
        ctl.fail('Please check the email address.');
        return;
      }
      errorEl.style.display = 'none';
      submitBtn.disabled = true;
      submitBtn.textContent = 'Submitting…';
      onSubmit(data, ctl);
    });
    wrap.appendChild(submitBtn);
    // The WhatsApp box is ticked from the start, and silence is no consent in Kenya's Data Protection
    // Act (section 2, General Regulations 4(4)(a)). So the button says what sending agrees to.
    var privacy = config.privacy && /^https?:\/\//.test(config.privacy)
      ? ' <a href="' + escAttr(config.privacy) + '" target="_blank" rel="noreferrer">Privacy policy</a>' : '';
    if (privacy || fields.whatsapp_consent) {
      var note = document.createElement('p');
      note.className = 'vf-note';
      note.innerHTML = (fields.whatsapp_consent
        ? 'By sending, you agree that we contact you about this, on WhatsApp too while the box is ticked.'
        : 'Only used to answer you.') + privacy;
      wrap.appendChild(note);
    }

    body.appendChild(wrap);
    scrollBottom();
    return wrap;
  }

  var EMAIL_RE = /^[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]{2,}$/;

  // validPhone matches marketflow-api's leads.ValidPhone: a Kenyan number starting with 0 has 10
  // digits, any other 9 to 15, with optional spaces, dashes, dots, brackets and a leading +.
  function validPhone(raw) {
    var p = (raw || '').trim();
    var plus = p.charAt(0) === '+';
    if (plus) p = p.slice(1);
    if (!p || !/^[0-9 ().-]+$/.test(p)) return false;
    var d = p.replace(/[^0-9]/g, '');
    if (!plus && d.charAt(0) === '0') return d.length === 10;
    return d.length >= 9 && d.length <= 15;
  }

  // postForm sends a form to this widget's API host, which forwards it to the service that
  // owns the record (auth-api, ticketing-api or marketflow-api). It resolves to
  // {ok, status, data}; a network error resolves with status 0, never throws.
  function postForm(path, payload, extraHeaders) {
    var headers = { 'Content-Type': 'application/json', 'X-Tenant-ID': tenantSlug };
    if (extraHeaders) Object.keys(extraHeaders).forEach(function (k) { headers[k] = extraHeaders[k]; });
    return fetch(apiURL + '/api/v1/public' + path, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify(payload),
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        return { ok: r.ok, status: r.status, data: d || {} };
      });
    }).catch(function () { return { ok: false, status: 0, data: {} }; });
  }

  // formFailure turns a failed postForm result into words for the visitor.
  function formFailure(res) {
    if (res.status === 429) return 'Too many requests just now. Please wait a minute and try again.';
    if (res.status === 0) return 'That did not reach us. Check your connection and try again.';
    var msg = res.data && (res.data.error && res.data.error.message || res.data.message || res.data.error);
    if (res.status >= 400 && res.status < 500 && typeof msg === 'string' && msg.length < 160) return msg;
    return 'That did not go through on our side. Please try again, or reach us on WhatsApp.';
  }

  function contactChips() {
    var chips = [];
    if (waHref) chips.push({ label: '💬 WhatsApp us', href: waHref });
    if (emailHref) chips.push({ label: '✉️ Email us', href: emailHref });
    return chips;
  }

  // splitName gives marketflow-api's lead fields from one "full name" box.
  function splitName(full) {
    var parts = (full || '').trim().split(/\s+/);
    return { first: parts.shift() || '', last: parts.join(' ') };
  }

  // The utm_* tags and ad click ids the visit came with (the same keys as the /p and /f pages,
  // src/lib/visit-attribution.ts), each capped at 256. The landing page's tags are kept for the
  // browser tab, so a visitor who moves on to another page before chatting is still attributed.
  var ATTRIBUTION_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term',
    'fbclid', 'gclid', 'wbraid', 'gbraid', 'ttclid'];
  var ATTRIBUTION_STORE = 'mf_widget_attribution';
  function visitAttribution() {
    var out = {};
    try {
      var params = new URLSearchParams(window.location.search);
      ATTRIBUTION_KEYS.forEach(function (k) {
        var v = (params.get(k) || '').trim();
        if (v) out[k] = v.slice(0, 256);
      });
      if (Object.keys(out).length) {
        window.sessionStorage.setItem(ATTRIBUTION_STORE, JSON.stringify(out));
        return out;
      }
      var kept = JSON.parse(window.sessionStorage.getItem(ATTRIBUTION_STORE) || '{}');
      ATTRIBUTION_KEYS.forEach(function (k) {
        if (typeof kept[k] === 'string' && kept[k]) out[k] = kept[k].slice(0, 256);
      });
    } catch (e) { /* storage blocked: the current page's tags only */ }
    return out;
  }
  visitAttribution();

  // sendLead posts a lead, call request or message to marketflow-api's lead capture for this
  // tenant. Extra answers travel in `answers`, which the lead keeps as qualification answers.
  // The visit's attribution goes with it (owner decision 2026-11-30 #4).
  function sendLead(data, source, opts, ctl, onDone) {
    var name = splitName(data.name);
    var payload = {
      email: data.email || '',
      phone: data.phone || '',
      first_name: name.first,
      last_name: name.last,
      source: source,
      lead_type: (opts && opts.leadType) || 'customer',
      answers: (opts && opts.answers) || {},
      // The lead's own WhatsApp consent tick; follow-ups use WhatsApp only when it is true.
      whatsapp_consent: data.whatsapp_consent === 'yes',
    };
    // The box was ticked when the form opened, so an empty one is the visitor's "no".
    if (data.whatsapp_consent !== undefined) payload.whatsapp_preselected = true;
    if (opts && opts.interest) payload.interest = opts.interest;
    // What the visitor typed before the form, and the chat itself: marketflow-api reads both, so
    // an applicant is never saved as a lead, and links a real lead to its chat.
    var said = visitorTurns.join('\n');
    if (said.length > VISITOR_TEXT_MAX) said = said.slice(said.length - VISITOR_TEXT_MAX);
    if (said) payload.message = said;
    if (sessionID) payload.session_id = sessionID;
    var from = visitAttribution();
    Object.keys(from).forEach(function (k) { payload[k] = from[k]; });
    postForm('/leads', payload).then(function (res) {
      if (!res.ok) { ctl.fail(formFailure(res)); return; }
      ctl.done();
      formSubmitCount++;
      settleForm();
      onDone();
    });
  }

  // ── Next step under an answer ─────────────────────────────────────
  // The server names it (marketflow-ai internal/rag/closing.go, Next): the short form that fits the
  // question, a video that plays here and a call. Its texts belong to the business's type.
  // Ticked from the start (owner, 31 December 2026): a visitor who wants WhatsApp easily misses an
  // empty box, and one who does not unticks it.
  function whatsAppBox() {
    return { name: 'whatsapp_consent', type: 'checkbox', label: 'OK to contact me on WhatsApp', checked: true };
  }

  function contactFields() {
    return [
      { name: 'name',  type: 'text',  label: 'Your name',        required: true, maxLength: 120, autocomplete: 'name', defaultValue: authUserName || '' },
      { name: 'phone', type: 'tel',   label: 'Phone / WhatsApp', required: true, maxLength: 32, autocomplete: 'tel', defaultValue: typedPhone() },
      { name: 'email', type: 'email', label: 'Email',            required: true, maxLength: 254, autocomplete: 'email', defaultValue: authUserEmail || '' },
      whatsAppBox(),
    ];
  }

  function showNextForm(f) {
    var ask = f.ask || {};
    var options = Array.isArray(ask.options) ? ask.options : [];
    var fields = contactFields();
    if (ask.label) {
      fields.unshift({
        name: 'ask', type: options.length ? 'select' : 'text', label: ask.label, showLabel: true, maxLength: 300,
        placeholder: ask.placeholder || (options.length ? 'Choose one' : ' '), options: options,
        defaultValue: !options.length || options.indexOf(f.value) !== -1 ? f.value || '' : '',
      });
    }
    buildForm({ title: f.title, intro: f.benefit, submitLabel: f.button, privacy: f.privacy, fields: fields }, function (data, ctl) {
      var answers = { step: f.key };
      if (data.ask) answers[ask.name === 'time' ? 'time' : 'wants'] = data.ask;
      sendLead(data, 'vera_widget_next', { answers: answers }, ctl, function () {
        appendMsg('bot', md((f.done || 'Thank you! It comes to you on {phone}.').replace('{phone}', '**' + data.phone + '**')));
        if (waHref) renderActionChips([{ label: '💬 WhatsApp us', href: waHref }]);
      });
    });
  }

  // playable reads a YouTube or Vimeo address; anything else opens as a link.
  function playable(url) {
    var yt = /^https?:\/\/(?:(?:www\.|m\.)?youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})(?![\w-])/.exec(url || '');
    if (yt) {
      return { src: 'https://www.youtube-nocookie.com/embed/' + yt[1] + '?autoplay=1&rel=0&playsinline=1',
        still: 'https://i.ytimg.com/vi/' + yt[1] + '/hqdefault.jpg', page: 'https://www.youtube.com/watch?v=' + yt[1], site: 'YouTube' };
    }
    var vm = /^https?:\/\/(?:www\.|player\.)?vimeo\.com\/(?:video\/)?(\d{6,12})(?!\d)/.exec(url || '');
    if (vm) return { src: 'https://player.vimeo.com/video/' + vm[1] + '?autoplay=1', still: '', page: 'https://vimeo.com/' + vm[1], site: 'Vimeo' };
    return null;
  }

  // showVideo puts the video under the answer, ready to play. The player loads on a tap only, so a
  // visitor who does not watch costs no data. One that is playing stays where it is.
  function showVideo(v) {
    var old = body.querySelector('.vera-video');
    if (old && old.querySelector('iframe')) return;
    if (old) old.remove();
    var title = v.title || 'See how it works';
    var p = playable(v.url);
    if (!p) {
      if (/^https:\/\//.test(v.url || '')) renderActionChips([{ label: '▶ ' + title, href: v.url }]);
      return;
    }
    var card = document.createElement('div');
    card.className = 'vera-video';
    card.innerHTML =
      '<button type="button" class="vv-play" aria-label="Play video: ' + escAttr(title) + '">' +
      (p.still ? '<img src="' + escAttr(p.still) + '" alt="">' : '') + '<span class="vv-icon" aria-hidden="true"></span></button>' +
      '<div class="vv-foot"><span>' + escHTML(title) + '</span><a href="' + escAttr(p.page) + '" target="_blank" rel="noreferrer">Open on ' + p.site + '</a></div>';
    var btn = card.querySelector('.vv-play');
    var still = btn.querySelector('img');
    if (still) still.addEventListener('error', function () { still.remove(); });
    btn.addEventListener('click', function () {
      var frame = document.createElement('iframe');
      frame.className = 'vv-play';
      frame.title = title;
      frame.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
      frame.allowFullscreen = true;
      // YouTube refuses to play (error 153) on a page that sends no referrer.
      frame.referrerPolicy = 'strict-origin-when-cross-origin';
      frame.src = p.src;
      btn.replaceWith(frame);
      frame.focus();
    });
    body.appendChild(card);
    scrollBottom();
  }

  // showCall is the "Book a call" button: the business's booking page, else the call form.
  function showCall(c) {
    var old = body.querySelector('.vera-call');
    if (old) old.remove();
    var card = document.createElement('div');
    card.className = 'vera-call';
    var title = c.title || 'Book a call';
    card.innerHTML = '<div><div class="ct">' + escHTML(title) + '</div><div class="cm">A short one-to-one call, at a time that suits you.</div></div>';
    var go;
    if (/^https?:\/\//.test(c.url || '')) {
      go = document.createElement('a');
      go.href = c.url;
      go.target = '_blank';
      go.rel = 'noreferrer';
    } else {
      go = document.createElement('button');
      go.type = 'button';
      go.addEventListener('click', function () { if (!shadow.querySelector('.vera-form')) openCallForm(title); });
    }
    go.className = 'vc-go';
    go.textContent = c.label || 'Book a call';
    card.appendChild(go);
    body.appendChild(card);
    scrollBottom();
  }

  function openCallForm(title) {
    var topicOptions = businessType === 'flp'
      ? ['Product questions', 'How the business works', 'Getting started', 'Something else']
      : businessType === 'codevertex'
      ? ['Software Development', 'AI / Analytics', 'Digitika Training', 'Platform Demo', 'General Inquiry']
      : ['Product / service demo', 'Business consultation', 'Partnership enquiry', 'General Inquiry'];
    buildForm({
      title: title || 'Book a call',
      submitLabel: 'Book my call',
      fields: contactFields().concat([
        { name: 'time',  type: 'text',   label: 'Preferred date & time', placeholder: 'e.g. Tuesday 2pm EAT', maxLength: 80 },
        { name: 'topic', type: 'select', label: 'Topic', options: topicOptions },
      ]),
    }, function (data, ctl) {
      sendLead(data, 'vera_widget_booking', {
        answers: { wants: 'call', preferred_time: data.time, topic: data.topic },
      }, ctl, function () {
        appendMsg('bot', md('Your call request is in. We\'ll reach you on **' + (data.phone) + '** to confirm the time.' +
          (waHref || callHref ? '\n\nNeed to talk now?' : '')));
        var chips = [];
        if (waHref) chips.push({ label: '💬 WhatsApp now', href: waHref });
        if (callHref) chips.push({ label: '📞 Call now', href: callHref });
        renderActionChips(chips);
      });
    });
  }

  function openJoinForm() {
    buildForm({
      title: 'Join the business',
      submitLabel: 'Show me how to start',
      fields: contactFields().concat([
        { name: 'country', type: 'text', label: 'Country', placeholder: 'e.g. Kenya', maxLength: 60 },
        { name: 'goal', type: 'select', label: 'Main goal', options: ['Extra income', 'Full-time business', 'Personal use & discounts', 'Just exploring'] },
      ]),
    }, function (data, ctl) {
      sendLead(data, 'vera_widget_flp', {
        leadType: 'recruit', interest: 'business_opportunity',
        answers: { country: data.country, goal: data.goal },
      }, ctl, function () {
        appendMsg('bot', md('Thank you! We will reach you on **' + (data.phone) + '** and walk you through getting started.' +
          (waHref ? '\n\nYou can also message us now:' : '')));
        if (waHref) renderActionChips([{ label: '💬 WhatsApp us', href: waHref }]);
      });
    });
  }

  // ── Email verification before a support ticket ───────────────────
  // ticketing-api opens a public ticket only for a verified email: the code goes to the
  // address, and the verified code comes back as an otp_token that the ticket carries.
  // A signed-in dashboard passes its own same-origin endpoints (data-otp-*-endpoint);
  // everyone else verifies through this widget's API host (auth-api's public codes).
  function showOTPVerification(email, onVerified) {
    var wrap = document.createElement('div');
    wrap.className = 'vera-form';

    var sent = false;
    var sending = false;

    var titleEl = document.createElement('div');
    titleEl.className = 'vf-title';
    titleEl.innerHTML = 'Verify your email<button class="vf-close" aria-label="Close">&#x2715;</button>';
    titleEl.querySelector('.vf-close').addEventListener('click', function () {
      wrap.remove();
      appendMsg('bot', md('Verification cancelled. Let me know if you\'d like to try again.'));
    });
    wrap.appendChild(titleEl);

    var infoEl = document.createElement('p');
    infoEl.style.cssText = 'font-size:12px;color:#6b7280;margin-bottom:8px;line-height:1.5';
    infoEl.textContent = 'We\'ll send a one-time code to ' + email + ' to verify your email before creating the ticket.';
    wrap.appendChild(infoEl);

    var otpInput = document.createElement('input');
    otpInput.type = 'text';
    otpInput.inputMode = 'numeric';
    otpInput.autocomplete = 'one-time-code';
    otpInput.placeholder = 'Enter 6-digit code';
    otpInput.setAttribute('aria-label', 'Verification code');
    otpInput.maxLength = 6;
    otpInput.style.letterSpacing = '4px';
    otpInput.style.textAlign = 'center';
    otpInput.style.fontSize = '20px';
    otpInput.style.display = 'none';
    wrap.appendChild(otpInput);

    var errorEl = document.createElement('p');
    errorEl.setAttribute('role', 'alert');
    errorEl.style.cssText = 'font-size:11px;color:#b91c1c;margin-bottom:4px;display:none';
    wrap.appendChild(errorEl);

    var sendBtn = document.createElement('button');
    sendBtn.className = 'vf-submit';
    sendBtn.textContent = 'Send verification code →';
    wrap.appendChild(sendBtn);

    body.appendChild(wrap);
    scrollBottom();

    function showError(msg) {
      errorEl.textContent = msg;
      errorEl.style.display = 'block';
    }

    // Signed-in hosts use their own session endpoints; the rest use the public codes.
    function call(step, payload) {
      if (otpSendEndpoint) {
        var url = otpBaseURL + (step === 'send' ? otpSendEndpoint : otpVerifyEndpoint);
        return fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify(payload),
        }).then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (d) {
            return { ok: r.ok, status: r.status, data: d || {} };
          });
        }).catch(function () { return { ok: false, status: 0, data: {} }; });
      }
      if (step === 'send') payload.tenant_slug = tenantSlug;
      return postForm('/otp/' + step, payload);
    }

    sendBtn.addEventListener('click', function () {
      if (sending) return;
      errorEl.style.display = 'none';

      if (!sent) {
        sending = true;
        sendBtn.disabled = true;
        sendBtn.textContent = 'Sending…';
        call('send', { email: email }).then(function (res) {
          sending = false;
          sendBtn.disabled = false;
          if (!res.ok) {
            sendBtn.textContent = 'Retry sending code';
            showError(formFailure(res));
            return;
          }
          sent = true;
          otpInput.style.display = 'block';
          otpInput.focus();
          sendBtn.textContent = 'Verify code →';
          infoEl.textContent = 'Code sent to ' + email + '. It expires in 10 minutes.';
        });
        return;
      }

      var code = otpInput.value.trim();
      if (!/^\d{6}$/.test(code)) {
        showError('Please enter the 6-digit code from the email.');
        return;
      }
      sending = true;
      sendBtn.disabled = true;
      sendBtn.textContent = 'Verifying…';
      call('verify', { email: email, otp: code }).then(function (res) {
        sending = false;
        sendBtn.disabled = false;
        var token = res.data && res.data.otp_token;
        if (!res.ok || !token) {
          sendBtn.textContent = 'Verify code →';
          showError(res.ok ? 'We could not verify the code. Please request a new one.' : formFailure(res));
          return;
        }
        wrap.remove();
        onVerified(token);
      });
    });

    // Allow pressing Enter in the OTP field to submit
    otpInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); sendBtn.click(); }
    });
  }

  // Integration request types and modes, as auth-api stores them. auth-api accepts any
  // lowercase request_type, so a new choice needs no backend change; keep this list in step
  // with integrationTypes in marketflow-ai (internal/rag/integration_form.go) and the
  // request_integration tool's enum. arduino_iot is no longer offered (it read as "IoT" for
  // everything); old prefills of it fall back to plc_automation in marketflow-ai.
  var INTEGRATION_TYPES = [
    ['etims_integration', 'KRA eTIMS invoices from my POS, ERP or accounting system'],
    ['payments_integration', 'M-Pesa, Airtel Money or card payments'],
    ['notifications_integration', 'Sending SMS, WhatsApp or email from my system'],
    ['sso_integration', 'Sign in with a Codevertex account (SSO)'],
    ['api_integration', 'My app or website talking to your POS, stock or orders'],
    ['data_import', 'Moving my products, customers or records from another system'],
    ['printing_hardware', 'Barcode, label or receipt printers'],
    ['truload_weighing', 'Weighbridges and number-plate cameras'],
    ['camera_systems', 'CCTV and security cameras'],
    ['plc_automation', 'Machines, sensors and PLCs'],
    ['other_integration', 'Another integration, or not sure'],
  ];
  var INTEGRATION_MODES = [
    ['self_serve', 'My own developers (no fee)'],
    ['assisted', 'Codevertex’s team (one-time fee applies)'],
  ];
  function labelFor(pairs, value) {
    for (var i = 0; i < pairs.length; i++) if (pairs[i][0] === value) return pairs[i][1];
    return '';
  }
  function valueFor(pairs, label) {
    for (var i = 0; i < pairs.length; i++) if (pairs[i][1] === label) return pairs[i][0];
    return '';
  }
  // Set once an integration request is saved, so the form does not open again this session.
  var integrationSent = false;

  // ── Intent → form mapping ────────────────────────────────────────
  // ACCOUNT_HELP is a visitor who already has an account, registry or order with the business and
  // cannot reach it. They are a customer, never a lead: they get help, not a lead form (owner,
  // 7 December 2026: a registry owner asking for help was saved as a new lead).
  var lastVisitorText = '';
  // The visitor's last turns go with a lead form, so marketflow-api can tell an applicant from a
  // buyer even when the form says nothing (22 Dec 2026: an attachment seeker became a course lead).
  var visitorTurns = [];
  var VISITOR_TURNS = 3;
  var VISITOR_TEXT_MAX = 1000;
  // Someone asking for an attachment, an internship or a job never gets a form (owner, 22 Dec
  // 2026): Vera says whether an intake is open and where to apply. The server's "applicant" intent
  // decides; this catches the plain asks when no intent came back. "The attachment" stays a file.
  var APPLICANT = /\b(industrial|student|school|college|ict|it|computer science|engineering) attachments?\b|\b(apply|applying|application|looking|seeking|searching|request(ing)?|need|want|get|offer|take)( for| an| a| any| my){0,3} attachments?\b|\battachments? (for|of) (\w+ )?(\d+|one|two|three|four|five|six|a few) (months?|weeks?)\b|\b(internships?|attachee)\b|\b(nataka|natafuta|naomba|nafasi ya) attachment/i;
  var ACCOUNT_HELP = /\b(can'?t|cannot|can not|unable to|not able to|couldn'?t|failing to|fail to)\s+(access|log ?in|sign ?in|open|see|find|reach|get into|edit|manage)\b|\b(problem|issue|trouble|stuck) (with|on|in) my (registry|account|order|reservation|gift ?list|wishlist|booking|subscription)\b|\bforgot (my )?(password|pin)\b|\blocked out\b|\b(log ?in|sign ?in) (problem|issue|error)\b/i;

  // What a visitor asks for in plain words, whole words only: "learn" once matched "earn" and
  // opened the join form. A call and a message are asked before the help ticket: three visitors
  // who pressed "Book a call" got a "Get help" form with an email code (29 Dec 2026) and left.
  var CALL_ASK = /\b(book a (call|meeting|demo|session)|(schedule|arrange|set ?up) (a|an) (call|meeting|demo|appointment)|a demo|(call|phone|ring) me|give me a call|meeting with|nipigie)\b/;
  var CONTACT_ASK = /\b(contact (you|your team|someone|sales)|get in touch|(talk|speak) (to|with) (someone|a person|a human|sales|your team)|reach (you|your team)|leave a message|send (you |us )?a message)\b/;
  var PROBLEM = /\b(ticket|report an?|not working|does(n'?t| not) work|problem|issue|complain(t|ing)?|refund|broken|damaged|error)\b/;
  var JOIN_ASK = /\b(join(ing)?|sign(ing)? up|(start|begin)(ing)? (a|my|my own|the|this|your|forever) (forever )?business|becom(e|ing) (a|an) \w+|business opportunity|distributor|fbo|earn(ing)?|interested in (the|this|your) business|kujiunga|najiunga|nijiunge)\b/;

  // The phone number the visitor already typed in the chat, so a form does not ask for it again.
  function typedPhone() {
    for (var i = visitorTurns.length - 1; i >= 0; i--) {
      var m = visitorTurns[i].match(/(?:\+\d|\b0|\b254)[\d\s-]{8,14}\d\b/);
      if (m) return m[0].trim();
    }
    return '';
  }

  function maybeShowForm(text, meta) {
    // Forms follow what the visitor asked (their own words) and the server's intent, never words
    // in the answer: an answer that says "contact us" or "call" opened a lead form for people who
    // had only asked a question.
    var t = (lastVisitorText || '').toLowerCase();
    var intent = (meta && meta.intent) || '';
    if (intent === 'unclear') return; // nobody could read the message, so no form fits it
    if (intent === 'applicant' || (!intent && APPLICANT.test(t))) return; // an applicant gets no form
    if (!intent && ACCOUNT_HELP.test(t)) intent = 'support_request';
    var serverForm = (meta && meta.form) || null;
    var next = (meta && meta.next) || null;
    if (next && next.video) showVideo(next.video);
    if (next && next.call) showCall(next.call);
    if (shadow.querySelector('.vera-form')) return; // only one form at a time
    // Enforce per-session form submission limit to prevent lead/ticket spam.
    if (formSubmitCount >= FORM_SUBMIT_LIMIT) return;

    // Integration interest: eTIMS, payments, messaging, SSO, APIs, printers, weighing, cameras
    // and PLCs. These are Codevertex integrations, so the form belongs to the Codevertex
    // assistant only. The server sends `form` with the details the visitor already typed; the visitor checks
    // them and submits, and auth-api saves the request and alerts the team.
    var codevertexWidget = mode === 'platform' || businessType === 'codevertex';
    var integrationAsked = (serverForm && serverForm.kind === 'integration') ||
      intent === 'integration_interest' ||
      t.includes('etims') || t.includes('kra pin') || t.includes('fiscal') ||
      t.includes('truload') || t.includes('weighbridge') || t.includes('weighing') ||
      t.includes('plc') || t.includes('arduino') || t.includes('camera integration') ||
      t.includes('iot integration') || t.includes('iot automation');
    if (codevertexWidget && integrationAsked && !integrationSent) {
      var pre = (serverForm && serverForm.prefill) || {};
      buildForm({
        title: 'Request an integration',
        submitLabel: 'Submit request →',
        fields: [
          { name: 'request_type', type: 'select', label: 'What do you want to connect?',
            options: INTEGRATION_TYPES.map(function (p) { return p[1]; }), required: true,
            defaultValue: labelFor(INTEGRATION_TYPES, pre.request_type) },
          { name: 'name',  type: 'text',  label: 'Your name', required: true, maxLength: 120,
            defaultValue: pre.requester_name || authUserName || '' },
          { name: 'email', type: 'email', label: 'Email', required: true, maxLength: 254,
            defaultValue: pre.requester_email || authUserEmail || '' },
          { name: 'phone', type: 'text',  label: 'Phone (optional)', maxLength: 32,
            defaultValue: pre.requester_phone || '' },
          { name: 'company', type: 'text', label: 'Company name (optional)', maxLength: 160,
            defaultValue: pre.company_name || '' },
          { name: 'mode', type: 'select', label: 'Who will do the integration?',
            options: INTEGRATION_MODES.map(function (p) { return p[1]; }),
            defaultValue: labelFor(INTEGRATION_MODES, pre.integration_mode) },
          { name: 'notes', type: 'textarea', label: 'Anything else we should know?', maxLength: 2000,
            defaultValue: pre.notes || '' },
        ],
      }, function (data, ctl) {
        postForm('/integration-requests', {
          request_type: valueFor(INTEGRATION_TYPES, data.request_type) || 'other_integration',
          integration_mode: valueFor(INTEGRATION_MODES, data.mode) || 'assisted',
          requester_name: data.name,
          requester_email: data.email,
          requester_phone: data.phone,
          company_name: data.company,
          notes: data.notes,
        }).then(function (res) {
          if (!res.ok) { ctl.fail(formFailure(res)); return; }
          ctl.done();
          formSubmitCount++;
          integrationSent = true;
          appendMsg('bot', md('Thanks, **' + (data.name) + '**. Your request is in (' + (data.request_type) +
            '). We reply to **' + (data.email) + '** within one business day.'));
          if (waHref) renderActionChips([{ label: '💬 WhatsApp us', href: waHref }]);
        });
      });
      return;
    }

    // Support / escalate, all niches. The visitor verifies their email, then marketflow-ai's
    // /public/support sends the request where it belongs: a Codevertex platform ticket for a
    // technical problem, a ticket in the business's own queue when its plan includes ticketing,
    // or an email and WhatsApp notice to the business's team. The server words the answer
    // (`message`) and never promises a reply time the business has not set. A business with the
    // routing off answers as the old ticket route did (ticket_number only).
    // Someone who only wants a call or a person leaves a number instead, unless they name a problem.
    var hasProblem = ACCOUNT_HELP.test(t) || PROBLEM.test(t);
    var asksCall = !hasProblem && (intent === 'book_call' || CALL_ASK.test(t));
    var asksPerson = !hasProblem && !asksCall &&
      (intent === 'contact_request' || CONTACT_ASK.test(t) || (intent === 'escalate' && !codevertexWidget));
    var asksToJoin = businessType === 'flp' && (intent === 'recruitment' || JOIN_ASK.test(t));
    var asksHelp = intent === 'escalate' || intent === 'support_request' || intent === 'owner_help' || intent === 'account_help' ||
      ACCOUNT_HELP.test(t) || t.includes('ticket') || t.includes('report a') || t.includes('not working');
    if (asksHelp && !asksCall && !asksPerson && !(asksToJoin && !hasProblem)) {
      var ticketFields = [
        { name: 'name',  type: 'text',     label: 'Your name',          required: true, maxLength: 120,
          defaultValue: authUserName || '' },
        { name: 'email', type: 'email',    label: 'Email',               required: true, maxLength: 254,
          defaultValue: authUserEmail || '' },
        { name: 'phone', type: 'text',     label: 'Phone or WhatsApp (optional)', maxLength: 32 },
        { name: 'issue', type: 'textarea', label: 'Describe your issue', required: true, maxLength: 4000 },
        { name: 'priority', type: 'select', label: 'Priority', options: ['Low', 'Medium', 'High (urgent)'] },
      ];
      buildForm({
        title: 'Get help',
        submitLabel: 'Send →',
        fields: ticketFields,
        help: true, // closing it says nothing about an offer
      }, function (data, ctl) {
        ctl.done();
        showOTPVerification(data.email, function (token) {
          var firstLine = data.issue.split('\n')[0];
          var subject = firstLine.length > 90 ? firstLine.slice(0, 87) + '...' : firstLine;
          postForm('/support', {
            name: data.name,
            phone: data.phone || '',
            subject: subject,
            description: data.issue,
            priority: data.priority || '',
            page: window.location.href.split('#')[0].slice(0, 500),
          }, { 'X-OTP-Token': token }).then(function (res) {
            if (!res.ok) {
              appendMsg('bot', md('Your email is verified, but your request did not go through: ' + formFailure(res) +
                ' You can also reach us directly:'));
              renderActionChips(contactChips());
              return;
            }
            var d = res.data || {};
            if (d.route === 'contact_only') {
              appendMsg('bot', md(d.message || 'I could not pass this on right now. You can reach us directly:'));
              var chips = [];
              if (d.contact && d.contact.email) chips.push({ label: '✉️ Email ' + d.contact.email, href: 'mailto:' + d.contact.email });
              if (d.contact && d.contact.whatsapp) {
                var digits = String(d.contact.whatsapp).replace(/[^0-9]/g, '');
                if (digits) chips.push({ label: '💬 WhatsApp', href: 'https://wa.me/' + digits });
              }
              renderActionChips(chips.length ? chips : contactChips());
              return;
            }
            formSubmitCount++;
            if (d.message) {
              appendMsg('bot', md(d.message));
              return;
            }
            appendMsg('bot', md('Ticket **' + (d.ticket_number || '') + '** created. The reply comes to **' +
              (data.email) + '**.'));
            if (waHref) renderActionChips([{ label: '💬 WhatsApp for urgent help', href: waHref }]);
          });
        });
      });
      return;
    }

    // The form the answer points to ("fill in the short form below") wins over the ones guessed
    // from words here.
    if (next && next.form && next.form.key !== 'confirm' && !asksCall && !formSettled) {
      showNextForm(next.form);
      return;
    }

    // FLP: Join the Business / recruitment
    // A question about how it works ("How does the business work?") is answered first, without a form.
    if (asksToJoin && !asksCall) {
      // Someone who closed or sent a form gets a button they can press, not the form again.
      if (formSettled) renderActionChips([{ label: 'Join the business', onclick: function () { if (!shadow.querySelector('.vera-form')) openJoinForm(); } }]);
      else openJoinForm();
      return;
    }

    // Codevertex: course enrollment interest. A lead for the Digitika team, who confirm the
    // cohort and payment; the enrollment itself is made on the website. "apply for" and
    // "register" are not enrolling: "To apply for an attachment" opened this form (22 Dec 2026).
    if ((businessType === 'codevertex' || businessType === '') &&
        (intent === 'course_inquiry' || t.includes('enroll') || t.includes('enrol ') || t.includes('sign up for'))) {
      buildForm({
        title: 'Course Enrollment',
        submitLabel: 'Submit Enrollment →',
        fields: [
          { name: 'name',  type: 'text',  label: 'Full name',        required: true, maxLength: 120 },
          { name: 'email', type: 'email', label: 'Email',             required: true, maxLength: 254 },
          { name: 'phone', type: 'text',  label: 'Phone / WhatsApp',  required: true, maxLength: 32 },
          whatsAppBox(),
          { name: 'experience', type: 'select', label: 'Experience level', options: ['Complete Beginner', 'Some Basics', 'Intermediate', 'Advanced'] },
          { name: 'howHeard', type: 'select', label: 'How did you hear about us?', options: ['Social Media', 'WhatsApp', 'Referral', 'Google Search', 'Other'] },
        ],
      }, function (data, ctl) {
        sendLead(data, 'vera_widget_enrollment', {
          answers: { experience: data.experience, how_heard: data.howHeard, wants: 'course_enrollment' },
        }, ctl, function () {
          appendMsg('bot', md('Thanks! The payment and cohort details come to **' + (data.email) + '**.'));
          var chips = [{ label: '🎓 View all courses', href: 'https://codevertexafrica.com/digitika' }];
          if (waHref) chips.push({ label: '💬 WhatsApp us', href: waHref });
          renderActionChips(chips);
        });
      });
      return;
    }

    // Book a call / meeting — all niches (with niche-appropriate topics)
    if (asksCall) {
      openCallForm();
      return;
    }

    // Generic contact / message — all niches
    if (asksPerson) {
      buildForm({
        title: 'Send a Message',
        submitLabel: 'Send Message →',
        fields: [
          { name: 'name',    type: 'text',     label: 'Your name',    required: true, maxLength: 120 },
          { name: 'email',   type: 'email',    label: 'Email',         required: true, maxLength: 254 },
          // Email AND phone on every sign-up (owner, 2026-12-01).
          { name: 'phone',   type: 'tel',      label: 'Phone / WhatsApp', required: true, maxLength: 32, defaultValue: typedPhone() },
          { name: 'message', type: 'textarea', label: 'Your message',  required: true, maxLength: 2000 },
        ],
      }, function (data, ctl) {
        sendLead(data, 'vera_widget_contact', {
          answers: { wants: 'message', message: data.message },
        }, ctl, function () {
          appendMsg('bot', md('Message received! We\'ll respond to **' + (data.email) + '**.'));
          if (waHref) renderActionChips([{ label: '💬 WhatsApp for a faster reply', href: waHref }]);
        });
      });
      return;
    }

    // "I'll confirm that for you": where the answer should go.
    if (next && next.form && !formSettled) showNextForm(next.form);
  }

  // ── Markdown renderer ────────────────────────────────────────────
  // Block level: paragraphs, headings, bullet and numbered lists, tables,
  // quotes, fenced code and rules. Everything is escaped first; only http(s)
  // links become anchors. Safe to call on a half-streamed answer: an
  // unfinished table or list simply renders as text until it completes.

  // Images in answers load only from our own hosts: the API host, the media host and this page.
  // Any other image shows its label as plain text, so no request goes to a host the answer named.
  var IMAGE_HOSTS = ['media.codevertexafrica.com'];
  function allowedImage(url) {
    try {
      var u = new URL(url, window.location.href);
      if (u.origin === window.location.origin && (u.protocol === 'https:' || u.protocol === 'http:')) return true;
      if (u.protocol !== 'https:') return false;
      return u.host === new URL(apiURL).host || IMAGE_HOSTS.indexOf(u.hostname) !== -1;
    } catch (e) { return false; }
  }

  // inline renders one line: code spans, images, links, bold, italic, strikethrough.
  function inline(text) {
    var keep = [];
    function hold(html) { keep.push(html); return '\x00' + (keep.length - 1) + '\x00'; }
    var s = String(text)
      .replace(/`([^`]+)`/g, function (_, c) { return hold('<code>' + escHTML(c) + '</code>'); })
      .replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g, function (_, alt, url) {
        if (allowedImage(url)) {
          return hold('<img src="' + escAttr(url) + '" alt="' + escAttr(alt) + '" loading="lazy" referrerpolicy="no-referrer" />');
        }
        return hold('<span class="img-off">' + escHTML(alt || 'image') + '</span>');
      })
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, function (_, label, url) {
        return hold('<a href="' + escAttr(url) + '" target="_blank" rel="noreferrer">' + escHTML(label) + '</a>');
      })
      .replace(/(https?:\/\/[^\s<>)\]"]+)/g, function (url) {
        var clean = url.replace(/[.,;:!?)]+$/, '');
        var label = clean.length > 46 ? clean.replace(/^https?:\/\//, '').slice(0, 36) + '…' : clean;
        return hold('<a href="' + escAttr(clean) + '" target="_blank" rel="noreferrer" class="bare">' + escHTML(label) + '</a>') + url.slice(clean.length);
      });
    s = escHTML(s)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/__(.+?)__/g, '<strong>$1</strong>')
      .replace(/(^|[^*\w])\*(?!\s)([^*]+?)\*(?![*\w])/g, '$1<em>$2</em>')
      .replace(/(^|[\s(])_(?!\s)([^_]+?)_(?=[\s).,!?:;]|$)/g, '$1<em>$2</em>')
      .replace(/~~(.+?)~~/g, '<del>$1</del>');
    return s.replace(/\x00(\d+)\x00/g, function (_, i) { return keep[+i]; });
  }

  var TABLE_RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
  function cells(row) {
    return row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (c) { return c.trim(); });
  }

  // The prompts are written for Vera; on a business's site a reply's "Vera" reads as the person who
  // speaks for it (setSpeaker; marketflow-ai internal/speaker has the same rule for WhatsApp and
  // direct messages). "Aloe Vera" (an FLP product) is left alone.
  // Done here because every reply, streamed, cached or fixed, is rendered through md().
  function brandName(text) {
    if (!text) return text;
    // The assistant never calls itself an AI assistant on screen (owner, 8 December 2026), even
    // when a reply was written before that rule.
    text = String(text).replace(/\b(an?|your|the)\s+(business\s+)?AI\s+assistant\b/gi, '$1 $2assistant')
      .replace(/\bAI\s+assistant\b/gi, 'assistant');
    // The business's own name is set aside first, so a "Vera" inside it stays.
    var held = '\uE000', names = forBusiness ? [reviewName, businessName].filter(Boolean) : [];
    names.sort(function (a, b) { return b.length - a.length; });
    names.forEach(function (n, i) { text = text.split(n).join(held + i + held); });
    if (speakerName !== 'Vera') {
      text = text.replace(/(aloe[\s-]+)?\bVera\b/gi, function (m, aloe) { return aloe || m !== 'Vera' ? m : speakerName; });
    }
    names.forEach(function (n, i) {
      var h = held + i + held;
      // "Herine from Herine Health & Glow" is "Herine from Health & Glow".
      if (speakerLine !== speakerName) {
        [' from ', ', from ', ' at ', ' of '].forEach(function (w) { text = text.split(speakerName + w + h).join(speakerLine); });
      }
      text = text.split(h).join(n);
    });
    return text;
  }

  function md(text) {
    if (!text) return '';
    text = brandName(text);
    var lines = String(text).replace(/\r\n?/g, '\n').split('\n');
    var out = [];
    var para = [];
    function flush() {
      if (para.length) out.push('<p>' + para.map(inline).join('<br>') + '</p>');
      para = [];
    }
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i];
      var m;
      if (/^\s*```/.test(line)) {
        flush();
        var code = [];
        for (i++; i < lines.length && !/^\s*```/.test(lines[i]); i++) code.push(lines[i]);
        out.push('<pre><code>' + escHTML(code.join('\n')) + '</code></pre>');
        continue;
      }
      if (!line.trim()) { flush(); continue; }
      // The rule row must have a cell per header, so a half-streamed "|---" stays text.
      if (line.indexOf('|') !== -1 && i + 1 < lines.length && TABLE_RULE.test(lines[i + 1]) &&
          cells(lines[i + 1]).length >= cells(line).length) {
        flush();
        var head = cells(line);
        var aligns = cells(lines[i + 1]).map(function (c) {
          return /^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : '';
        });
        var html = '<div class="tbl"><table><thead><tr>' + head.map(function (c, k) {
          return '<th' + (aligns[k] ? ' style="text-align:' + aligns[k] + '"' : '') + '>' + inline(c) + '</th>';
        }).join('') + '</tr></thead><tbody>';
        for (i += 2; i < lines.length && lines[i].indexOf('|') !== -1 && lines[i].trim(); i++) {
          var row = cells(lines[i]);
          html += '<tr>' + head.map(function (_, k) {
            return '<td' + (aligns[k] ? ' style="text-align:' + aligns[k] + '"' : '') + '>' + inline(row[k] || '') + '</td>';
          }).join('') + '</tr>';
        }
        i--;
        out.push(html + '</tbody></table></div>');
        continue;
      }
      if ((m = line.match(/^\s{0,3}(#{1,6})\s+(.*)$/))) {
        flush();
        out.push('<p class="h">' + inline(m[2].replace(/\s+#+\s*$/, '')) + '</p>');
        continue;
      }
      if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); out.push('<hr>'); continue; }
      if (/^\s*>/.test(line)) {
        flush();
        var quote = [];
        for (; i < lines.length && /^\s*>/.test(lines[i]); i++) quote.push(lines[i].replace(/^\s*>\s?/, ''));
        i--;
        out.push('<blockquote>' + md(quote.join('\n')) + '</blockquote>');
        continue;
      }
      var bullet = /^\s*[-*+•]\s+(.*)$/;
      var number = /^\s*(\d+)[.)]\s+(.*)$/;
      if (bullet.test(line) || number.test(line)) {
        flush();
        var ordered = number.test(line);
        var re = ordered ? number : bullet;
        var start = ordered ? parseInt(line.match(number)[1], 10) : 1;
        var items = [];
        for (; i < lines.length; i++) {
          var l = lines[i];
          if (re.test(l)) { items.push(l.match(re)[ordered ? 2 : 1]); continue; }
          // An indented line continues the item above; a blank line followed by another item keeps the list going.
          if (items.length && /^\s{2,}\S/.test(l) && !bullet.test(l) && !number.test(l)) { items[items.length - 1] += ' ' + l.trim(); continue; }
          if (!l.trim() && i + 1 < lines.length && re.test(lines[i + 1])) continue;
          break;
        }
        i--;
        var tag = ordered ? 'ol' : 'ul';
        out.push('<' + tag + (ordered && start !== 1 ? ' start="' + start + '"' : '') + '>' +
          items.map(function (it) { return '<li>' + inline(it) + '</li>'; }).join('') + '</' + tag + '>');
        continue;
      }
      para.push(line.trim());
    }
    flush();
    return out.join('');
  }

  // ── Action chips ─────────────────────────────────────────────────
  function renderActionChips(chips) {
    if (!chips || !chips.length) return;
    var row = document.createElement('div');
    row.className = 'chips';
    chips.forEach(function (c) {
      if (c.onclick) {
        var btn = document.createElement('button');
        btn.className = 'chip';
        btn.textContent = c.label;
        btn.addEventListener('click', c.onclick);
        row.appendChild(btn);
      } else {
        var a = document.createElement('a');
        a.className = 'chip';
        a.href = c.href;
        a.target = '_blank';
        a.rel = 'noreferrer';
        a.textContent = c.label;
        row.appendChild(a);
      }
    });
    body.appendChild(row);
    scrollBottom();
  }

  // Smart chips from API response
  function extractChips(text, meta) {
    var chips = [];
    var intent = (meta && meta.intent) || '';
    var urlRe = /https?:\/\/[^\s"')>]+/g;
    var match;
    while ((match = urlRe.exec(text)) !== null) {
      var u = match[0].replace(/[.,;:!?)]+$/, '');
      if (/wa\.me/.test(u))                              chips.push({ label: '💬 WhatsApp', href: u });
      else if (/cal(endar)?\.|calendly/.test(u))         chips.push({ label: '📅 Book a call', href: u });
      else if (/digitika|codevertex.*course/i.test(u))   chips.push({ label: '🎓 View courses', href: u });
      else if (/books\.codevertex|\/pay/.test(u))        chips.push({ label: '💳 Pay now', href: u });
    }
    if (intent === 'course_inquiry') {
      chips.push({ label: '🎓 Browse courses', href: 'https://codevertexafrica.com/digitika' });
    }
    if (intent === 'service_inquiry') {
      chips.push({ label: '🚀 Request demo', href: 'https://codevertexafrica.com/contact' });
    }
    // Tenant-configured shortcuts
    if (waHref && !chips.some(function (c) { return c.href === waHref; })) {
      if (intent === 'escalate' || intent === 'support_request') {
        chips.push({ label: '💬 WhatsApp for urgent help', href: waHref });
      }
    }
    var seen = {};
    return chips.filter(function (c) {
      var k = c.href || c.label;
      if (seen[k]) return false;
      seen[k] = true;
      return true;
    });
  }

  // ── Response renderer ────────────────────────────────────────────
  function renderAnswer(text, meta) {
    var bubble = appendMsg('bot', md(text));
    finishAnswer(text, meta);
    return bubble;
  }

  // finishAnswer puts the cards, the next step and the chips under a finished answer. Product codes
  // and case credits are the business's own bookkeeping: no customer sees them (owner, 31 December 2026).
  function finishAnswer(text, meta) {
    if (meta && Array.isArray(meta.courses)) {
      meta.courses.slice(0, 2).forEach(function (c) {
        var card = document.createElement('div');
        card.className = 'card';
        card.innerHTML =
          '<div class="cb"><div class="ct">' + escHTML(c.name || c.title) + '</div>' +
          '<div class="cm">' + escHTML(c.duration || '') + (c.mode ? ' &middot; ' + escHTML(c.mode) : '') + '</div>' +
          (c.price ? '<div class="cm" style="font-weight:700;color:' + primaryColor + '">KSh ' + escHTML(String(c.price)) + '</div>' : '') +
          '<a class="cc-link" href="' + escAttr(safeUrl(c.enroll_url || 'https://codevertexafrica.com/digitika')) + '" target="_blank" rel="noreferrer">View course &rarr;</a>' +
          '</div>';
        body.appendChild(card);
      });
    }

    if (meta && Array.isArray(meta.products)) {
      meta.products.slice(0, 3).forEach(function (p) {
        var card = document.createElement('div');
        card.className = 'card';
        card.innerHTML =
          (p.image_url ? '<img src="' + escAttr(p.image_url) + '" alt="" loading="lazy" />' : '') +
          '<div class="cb"><div class="ct">' + escHTML(p.name || 'Product') + '</div>' +
          (p.price ? '<div class="cm">' + escHTML(p.price) + '</div>' : '') +
          (p.buy_url ? '<a class="cc-link" target="_blank" rel="noreferrer" href="' + escAttr(safeUrl(p.buy_url)) + '">Order online &rarr;</a>' : '') +
          '</div>';
        body.appendChild(card);
      });
    }

    afterAnswer();
    // A form already open stays the only one; the links of this answer come as chips then.
    var open = shadow.querySelector('.vera-form');
    maybeShowForm(text, meta);
    if (open) renderActionChips(extractChips(text, meta));
    scrollBottom();
  }

  // remember stores a completed answer as the session's next turn and gives its bubble a delete button.
  function remember(bubble, q, a) {
    var entry = { q: q, a: a, t: turnCount++ };
    chatHistory.push(entry);
    saveHistory();
    addTools(bubble, entry);
  }

  // ── Escape helpers ────────────────────────────────────────────────
  function escHTML(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function escAttr(s) { return escHTML(s); }

  // safeUrl blocks javascript: and data: URLs that could execute code in card links.
  function safeUrl(url) {
    if (!url) return '#';
    try {
      var p = new URL(url);
      if (p.protocol === 'javascript:' || p.protocol === 'data:' || p.protocol === 'vbscript:') return '#';
      return url;
    } catch (e) {
      // Relative URL — allow it
      if (url.startsWith('/') || url.startsWith('./') || url.startsWith('../')) return url;
      return '#';
    }
  }

  // ── Prompt-injection guard ───────────────────────────────────────
  // Patterns that try to override the AI persona or system prompt.
  // Blocked client-side so the backend never sees them; the backend enforces
  // the same restriction via X-Widget-Persona, but defence-in-depth matters.
  var INJECTION_PATTERNS = [
    /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions?|prompts?|context)/i,
    /you\s+are\s+now\s+(a\s+|an\s+)?(?!helpful)/i,
    /forget\s+(that\s+you\s+are|your\s+(instructions?|persona|role|identity))/i,
    /act\s+as\s+(if\s+you\s+are|a\s+different|an?\s+)/i,
    /pretend\s+(to\s+be|you\s+are|you\'?re)/i,
    /your\s+new\s+(instructions?|role|persona|identity|task)\s+(are?|is|:)/i,
    /from\s+now\s+on\s+(you\s+are|ignore|act|respond)/i,
    /system\s*:\s*(you\s+are|ignore|your\s+role)/i,
    /\[system\]/i,
    /jailbreak/i,
    /DAN\s+mode/i,
    /do\s+anything\s+now/i,
  ];

  function isInjectionAttempt(text) {
    return INJECTION_PATTERNS.some(function (re) { return re.test(text); });
  }

  // ── Send message (SSE streaming) ─────────────────────────────────
  // ── Account owner check (plan A5/C3, 10 December 2026) ───────────
  // data-owner-verify="true" (Hadia): a visitor who asks about their own account proves the phone
  // or email they registered with, by a code the business's own product sends. The token that
  // comes back rides on each chat message for 30 minutes, so Vera can answer about their account.
  // A signed-in host page can hand over its own token with
  // window.dispatchEvent(new CustomEvent('vera:owner-token', {detail: {token, expires_in}})).
  var ownerVerifyOn = !!(script && script.dataset.ownerVerify === 'true');
  var OWNER_KEY = 'vera_owner_' + tenantSlug;
  var OWNER_QUESTION = /\bmy\s+(registry|registries|list|gifts?|account|payouts?|withdrawals?|reservations?|contributions?|event|wedding|page|link)\b/i;
  function ownerToken() {
    try {
      var kept = JSON.parse(window.sessionStorage.getItem(OWNER_KEY) || 'null');
      if (kept && typeof kept.t === 'string' && kept.exp > Date.now()) return kept.t;
      window.sessionStorage.removeItem(OWNER_KEY);
    } catch { }
    return '';
  }
  function setOwnerToken(token, expiresIn) {
    var secs = Math.min(Math.max(parseInt(expiresIn, 10) || 1800, 60), 1800);
    try { window.sessionStorage.setItem(OWNER_KEY, JSON.stringify({ t: token, exp: Date.now() + secs * 1000 - 30000 })); } catch { }
  }
  window.addEventListener('vera:owner-token', function (e) {
    var d = (e && e.detail) || {};
    if (typeof d.token === 'string' && d.token && d.token.length < 512) setOwnerToken(d.token, d.expires_in);
  });

  function showOwnerVerify(question) {
    var wrap = document.createElement('div');
    wrap.className = 'vera-form';
    var challenge = '', contact = {}, busy = false;

    var titleEl = document.createElement('div');
    titleEl.className = 'vf-title';
    titleEl.innerHTML = 'Check it is your account<button class="vf-close" aria-label="Close">&#x2715;</button>';
    titleEl.querySelector('.vf-close').addEventListener('click', function () { wrap.remove(); });
    wrap.appendChild(titleEl);

    var infoEl = document.createElement('p');
    infoEl.style.cssText = 'font-size:12px;color:#6b7280;margin-bottom:8px;line-height:1.5';
    infoEl.textContent = 'To talk about your own account, enter the phone number or email you signed up with. We will send you a code.';
    wrap.appendChild(infoEl);

    var contactInput = document.createElement('input');
    contactInput.type = 'text';
    contactInput.autocomplete = 'username';
    contactInput.placeholder = 'Phone number or email';
    contactInput.setAttribute('aria-label', 'Phone number or email');
    contactInput.maxLength = 254;
    wrap.appendChild(contactInput);

    var codeInput = document.createElement('input');
    codeInput.type = 'text';
    codeInput.inputMode = 'numeric';
    codeInput.autocomplete = 'one-time-code';
    codeInput.placeholder = 'Enter 6-digit code';
    codeInput.setAttribute('aria-label', 'Verification code');
    codeInput.maxLength = 6;
    codeInput.style.cssText = 'letter-spacing:4px;text-align:center;font-size:20px;display:none';
    wrap.appendChild(codeInput);

    var errorEl = document.createElement('p');
    errorEl.setAttribute('role', 'alert');
    errorEl.style.cssText = 'font-size:11px;color:#b91c1c;margin-bottom:4px;display:none';
    wrap.appendChild(errorEl);

    var btn = document.createElement('button');
    btn.className = 'vf-submit';
    btn.textContent = 'Send code →';
    wrap.appendChild(btn);
    body.appendChild(wrap);
    scrollBottom();
    contactInput.focus();

    function fail(msg) { errorEl.textContent = msg; errorEl.style.display = 'block'; }

    btn.addEventListener('click', function () {
      if (busy) return;
      errorEl.style.display = 'none';
      if (!challenge) {
        var v = contactInput.value.trim();
        if (v.indexOf('@') !== -1) {
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { fail('Please check the email address.'); return; }
          contact = { email: v };
        } else {
          if (!validPhone(v)) { fail('Please check the phone number.'); return; }
          contact = { phone: v };
        }
        busy = true; btn.disabled = true; btn.textContent = 'Sending…';
        postForm('/owner-verify/start', contact).then(function (res) {
          busy = false; btn.disabled = false;
          if (!res.ok || !res.data.challenge_id) { btn.textContent = 'Send code →'; fail(formFailure(res)); return; }
          challenge = res.data.challenge_id;
          contactInput.disabled = true;
          codeInput.style.display = 'block';
          codeInput.focus();
          btn.textContent = 'Check code →';
          infoEl.textContent = contact.phone
            ? 'If an account uses that number, a code is on its way on WhatsApp.'
            : 'If an account uses that email, a code is on its way.';
        });
        return;
      }
      var code = codeInput.value.trim();
      if (!/^\d{6}$/.test(code)) { fail('Please enter the 6-digit code.'); return; }
      busy = true; btn.disabled = true; btn.textContent = 'Checking…';
      var payload = { challenge_id: challenge, code: code };
      Object.keys(contact).forEach(function (k) { payload[k] = contact[k]; });
      postForm('/owner-verify/check', payload).then(function (res) {
        busy = false; btn.disabled = false;
        if (!res.ok || !res.data.owner_token) { btn.textContent = 'Check code →'; fail(formFailure(res)); return; }
        setOwnerToken(res.data.owner_token, res.data.expires_in);
        wrap.remove();
        var name = typeof res.data.first_name === 'string' ? res.data.first_name.slice(0, 40) : '';
        appendMsg('bot', md('Thanks' + (name ? ' ' + name : '') + ', that is your account. Let me look at it now.'));
        if (question) sendMessage(question);
      });
    });
    [contactInput, codeInput].forEach(function (el) {
      el.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); btn.click(); }
      });
    });
  }

  async function sendMessage(q) {
    q = (q || '').trim();
    if (!q || sending) return;
    lastVisitorText = q;
    visitorTurns.push(q);
    if (visitorTurns.length > VISITOR_TURNS) visitorTurns.shift();

    // Client-side guards (message length + rate limit + injection)
    if (q.length > MAX_MSG_LENGTH) {
      appendMsg('bot', md('Message too long. Please keep messages under ' + MAX_MSG_LENGTH + ' characters.'));
      return;
    }
    if (isRateLimited()) {
      appendMsg('bot', md('Please wait a moment before sending another message.'));
      return;
    }
    if (isInjectionAttempt(q)) {
      // md() escapes its input, so the title goes in as plain text.
      appendMsg('bot', md("I'm here to help with questions about **" + (businessName || widgetTitle) + "**, and I can't change my role or take on another one."));
      return;
    }
    msgTimestamps.push(Date.now());

    sending = true;
    var sendBtn = form.querySelector('button[type="submit"]');
    if (sendBtn) sendBtn.disabled = true;
    input.value = '';

    appendMsg('user', escHTML(q));
    var typingEl = showTyping(speakerName + ' is thinking');

    try {
      var chatHeaders = {
        'Content-Type': 'application/json',
        'X-Tenant-ID': tenantSlug,
        'X-Widget-Mode': mode,
      };
      if (persona) chatHeaders['X-Widget-Persona'] = persona;

      var res = await fetch(apiURL + '/api/v1/public/chat', {
        method: 'POST',
        headers: chatHeaders,
        body: JSON.stringify({
          question: q,
          session_id: sessionID,
          stream: true,
          business_type: businessType,
          // Where the visit came from, so a meeting the assistant books keeps it.
          attribution: visitAttribution(),
          // A verified account owner's token (showOwnerVerify), when there is one.
          owner_token: ownerToken() || undefined,
          no_form: formSettled || undefined,
        }),
      });

      if (!res.ok) throw new Error('HTTP ' + res.status);

      var contentType = res.headers.get('Content-Type') || '';
      var isSSE = contentType.indexOf('text/event-stream') !== -1;

      if (!isSSE || !res.body) {
        // Fallback: non-streaming JSON response
        if (typingEl.parentNode) body.removeChild(typingEl);
        var data = await res.json();
        if (data.session_id) {
          sessionID = data.session_id;
          storeSet(SESSION_KEY, sessionID);
        }
        var answer = (data.result && data.result.response) || data.response || '';
        var meta   = (data.result && data.result.meta) || data.meta || {};
        // The intent and any prefilled form ride beside the result on the JSON path.
        if (data.result && data.result.intent && !meta.intent) meta.intent = data.result.intent;
        if (data.form) meta.form = data.form;
        if (data.result && data.result.next) meta.next = data.result.next;
        if (answer) {
          remember(renderAnswer(answer, meta), q, answer);
        } else {
          addTools(appendMsg('bot', md("I didn't get a response. Please try again.")), null);
        }
        return;
      }

      // SSE: stream tokens into a live bubble
      if (typingEl.parentNode) body.removeChild(typingEl);

      var botBubble = document.createElement('div');
      botBubble.className = 'msg bot';
      body.appendChild(botBubble);
      scrollBottom();

      var accumulated = '';
      var finalMeta   = null;
      var reader      = res.body.getReader();
      var decoder     = new TextDecoder();
      var buffer      = '';

      while (true) {
        var chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });

        // Parse SSE lines from buffer
        var lines = buffer.split('\n');
        buffer = lines.pop(); // keep incomplete last line

        for (var i = 0; i < lines.length; i++) {
          var line = lines[i].trim();
          if (!line.startsWith('data:')) continue;
          var raw = line.slice(5).trim();
          if (raw === '[DONE]') { reader.cancel(); break; }
          try {
            var evt = JSON.parse(raw);
            if (evt.type === 'meta') {
              finalMeta = evt.data;
              if (evt.data && evt.data.session_id) {
                sessionID = evt.data.session_id;
                storeSet(SESSION_KEY, sessionID);
              }
            } else if (evt.type === 'next') {
              // The finished answer made a promise, so the form to send it to comes last.
              if (!finalMeta) finalMeta = {};
              finalMeta.next = evt.data;
            } else if (evt.type === 'replace' && evt.content) {
              accumulated = evt.content;
              botBubble.innerHTML = md(accumulated);
              scrollBottom();
            } else if (evt.type === 'delta' && evt.content) {
              accumulated += evt.content;
              botBubble.innerHTML = md(accumulated);
              scrollBottom();
            } else if (evt.session_id) {
              sessionID = evt.session_id;
              storeSet(SESSION_KEY, sessionID);
            }
          } catch { /* non-JSON line — ignore */ }
        }
      }

      // Finalize bubble with full rendered markdown
      if (accumulated) {
        botBubble.innerHTML = md(accumulated);
        remember(botBubble, q, accumulated);
        if (finalMeta) finishAnswer(accumulated, finalMeta);
      } else {
        botBubble.innerHTML = md("I didn't get a response. Please try again.");
        addTools(botBubble, null);
      }
      scrollBottom();
      // A question about the visitor's own account, not yet verified: offer the owner check.
      if (ownerVerifyOn && OWNER_QUESTION.test(q) && !ownerToken() && !shadow.querySelector('.vera-form')) {
        showOwnerVerify(q);
      }

    } catch (err) {
      if (typingEl.parentNode) body.removeChild(typingEl);
      var fallbackChips = [];
      if (waHref) fallbackChips.push({ label: '💬 WhatsApp us', href: waHref });
      if (callHref) fallbackChips.push({ label: '📞 Call us', href: callHref });
      addTools(appendMsg('bot', md('Sorry, something went wrong. Please try again.')), null);
      renderActionChips(fallbackChips);
      console.error('[vera-widget]', err);
    } finally {
      sending = false;
      if (sendBtn) sendBtn.disabled = false;
      input.focus();
    }
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    sendMessage(input.value);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && panelOpen) closePanel();
  });
})();
