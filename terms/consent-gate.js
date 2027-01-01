(function () {
  'use strict';

  var TERMS_VERSION = '2026-12-31';
  var SCHOOL_LOGO_URL = 'https://sshs.tc.edu.tw/var/file/69/1069/msys_1069_413586_22128.png';
  var CONSENT_PREFIX = 'sshs_terms_consent_v1::';

  var scriptEl = document.currentScript;
  var gateMode = (scriptEl && scriptEl.getAttribute('data-mode')) ? String(scriptEl.getAttribute('data-mode')).trim().toLowerCase() : 'browser';
  var termsUrl = '../terms/index.html';
  try {
    if (scriptEl && scriptEl.src) {
      termsUrl = new URL('./index.html', scriptEl.src).href;
    } else {
      termsUrl = new URL('../terms/index.html', window.location.href).href;
    }
  } catch (e) {}

  function computeSystemKey() {
    var path = String(window.location.pathname || '').replace(/\\/g, '/').toLowerCase();
    path = path.replace(/\/index\.html?$/i, '').replace(/^\/+|\/+$/g, '');
    return path || 'default';
  }

  var systemKey = computeSystemKey();
  if (systemKey === 'terms' || systemKey.endsWith('/terms')) {
    return;
  }

  var storageKey = CONSENT_PREFIX + systemKey;

  function readConsent() {
    var raw = null;
    try {
      raw = window.localStorage.getItem(storageKey);
    } catch (e) {}
    if (!raw) {
      try {
        raw = window.sessionStorage.getItem(storageKey);
      } catch (e) {}
    }
    if (!raw) return null;
    try {
      var parsed = JSON.parse(raw);
      return (parsed && typeof parsed === 'object') ? parsed : null;
    } catch (e) {
      return null;
    }
  }

  function writeConsent() {
    var payload = JSON.stringify({
      version: TERMS_VERSION,
      acceptedAt: new Date().toISOString(),
      system: systemKey
    });
    try {
      window.localStorage.setItem(storageKey, payload);
      return;
    } catch (e) {}
    try {
      window.sessionStorage.setItem(storageKey, payload);
    } catch (e) {}
  }

  function hasValidConsent() {
    var rec = readConsent();
    return Boolean(rec && rec.version === TERMS_VERSION);
  }

  function sanitizeNode(node) {
    var forbidden = node.querySelectorAll('script, iframe, object, embed, link, meta, style');
    for (var i = forbidden.length - 1; i >= 0; i--) {
      if (forbidden[i].parentNode) forbidden[i].parentNode.removeChild(forbidden[i]);
    }
    var allEls = node.querySelectorAll('*');
    for (var j = 0; j < allEls.length; j++) {
      var el = allEls[j];
      var attrs = el.attributes;
      for (var k = attrs.length - 1; k >= 0; k--) {
        var name = attrs[k].name.toLowerCase();
        var val = String(attrs[k].value || '').trim().toLowerCase();
        if (name.indexOf('on') === 0) {
          el.removeAttribute(attrs[k].name);
        } else if ((name === 'href' || name === 'src') && val.indexOf('javascript:') === 0) {
          el.removeAttribute(attrs[k].name);
        }
      }
    }
  }

  var modalStyles = [
    ':host { all: initial; }',
    '@media print { :host, .backdrop { display: none !important; } }',
    '* { box-sizing: border-box; font-family: "Plus Jakarta Sans", "Noto Sans TC", -apple-system, BlinkMacSystemFont, "Microsoft JhengHei", sans-serif; }',
    '.backdrop { position: fixed; inset: 0; z-index: 2147483647; background: rgba(15, 23, 42, 0.78); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; padding: 16px; }',
    '.dialog { width: 100%; max-width: 780px; max-height: calc(100vh - 32px); max-height: calc(100dvh - 32px); background: #ffffff; border-radius: 20px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 25px 60px -12px rgba(0, 0, 0, 0.45); border: 1px solid #cbd5e1; color: #1e293b; }',
    '.header { background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); color: #ffffff; padding: 18px 22px; display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-shrink: 0; }',
    '.brand { display: flex; align-items: center; gap: 12px; min-width: 0; }',
    '.logo-box { width: 42px; height: 42px; border-radius: 50%; background: #ffffff; padding: 5px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; box-shadow: 0 4px 10px rgba(0, 0, 0, 0.2); }',
    '.logo-box img { width: 100%; height: 100%; object-fit: contain; display: block; }',
    '.titles { min-width: 0; }',
    '.sub { font-size: 11px; font-weight: 700; color: #cbd5e1; letter-spacing: 0.8px; line-height: 1.3; }',
    '.title { font-size: 16px; font-weight: 900; color: #ffffff; line-height: 1.35; margin: 2px 0 0; }',
    '.open-link { flex-shrink: 0; color: #f1f5f9; background: rgba(255, 255, 255, 0.12); border: 1px solid rgba(255, 255, 255, 0.24); border-radius: 999px; padding: 5px 12px; font-size: 12px; font-weight: 700; text-decoration: none; white-space: nowrap; transition: background 0.18s; }',
    '.open-link:hover { background: rgba(255, 255, 255, 0.22); }',
    '.progress-track { height: 4px; width: 100%; background: #e2e8f0; flex-shrink: 0; }',
    '.progress-fill { height: 100%; width: 0%; background: linear-gradient(90deg, #0f172a 0%, #334155 100%); transition: width 0.08s linear; }',
    '.status-bar { padding: 8px 20px; font-size: 12px; font-weight: 700; border-bottom: 1px solid #e2e8f0; flex-shrink: 0; display: flex; align-items: center; gap: 8px; transition: background 0.2s, color 0.2s; }',
    '.status-bar.pending { background: #fffbeb; color: #92400e; }',
    '.status-bar.ready { background: #ecfdf5; color: #065f46; }',
    '.terms-body { flex: 1 1 auto; min-height: 180px; overflow-y: auto; -webkit-overflow-scrolling: touch; padding: 18px 22px 24px; background: #f8fafc; line-height: 1.75; font-size: 14px; color: #1e293b; }',
    '.terms-body .intro-box { background: #f1f5f9; border: 1px solid #cbd5e1; border-left: 4px solid #0f172a; border-radius: 12px; padding: 12px 16px; margin-bottom: 16px; color: #1e293b; font-size: 13.5px; }',
    '.terms-body .intro-box p { margin: 0; }',
    '.terms-body section.part { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 16px 18px; margin-bottom: 14px; }',
    '.terms-body section.part:last-child { margin-bottom: 0; }',
    '.terms-body h2 { margin: 0 0 12px; font-size: 15.5px; font-weight: 900; color: #0f172a; display: flex; align-items: center; gap: 8px; padding-bottom: 8px; border-bottom: 1px solid #e2e8f0; }',
    '.terms-body .part-badge { display: inline-flex; align-items: center; justify-content: center; padding: 1px 8px; border-radius: 6px; background: #0f172a; color: #ffffff; font-size: 12px; font-weight: 700; flex-shrink: 0; }',
    '.terms-body .subsection { margin-bottom: 12px; }',
    '.terms-body .subsection:last-child { margin-bottom: 0; }',
    '.terms-body h3 { margin: 0 0 6px; font-size: 14px; font-weight: 800; color: #0f172a; }',
    '.terms-body p { margin: 0 0 8px; }',
    '.terms-body p:last-child { margin-bottom: 0; }',
    '.terms-body ul, .terms-body ol { margin: 0 0 8px; padding-left: 22px; }',
    '.terms-body li { margin-bottom: 5px; }',
    '.terms-body code { background: #f1f5f9; border: 1px solid #e2e8f0; border-radius: 4px; padding: 0 5px; font-size: 0.88em; font-family: ui-monospace, Menlo, monospace; color: #0f172a; }',
    '.terms-body .highlight-note { margin-top: 8px; padding: 10px 12px; border-radius: 10px; background: #fffbeb; border: 1px solid #fde68a; color: #78350f; font-size: 13px; }',
    '.terms-body .glossary-grid { display: grid; grid-template-columns: 1fr; gap: 8px; }',
    '.terms-body .glossary-item { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 10px 12px; font-size: 13px; }',
    '.terms-body .glossary-item strong { display: block; color: #0f172a; margin-bottom: 2px; }',
    '.loading { text-align: center; padding: 48px 16px; color: #64748b; font-size: 14px; font-weight: 700; }',
    '.error-box { background: #fef2f2; border: 1px solid #fecaca; border-radius: 14px; padding: 24px 20px; text-align: center; color: #991b1b; }',
    '.error-box h3 { margin: 0 0 8px; font-size: 15px; font-weight: 900; color: #991b1b; }',
    '.error-box p { margin: 0 0 16px; font-size: 13.5px; color: #7f1d1d; line-height: 1.6; }',
    '.error-actions { display: flex; align-items: center; justify-content: center; gap: 10px; flex-wrap: wrap; }',
    '.error-actions a { text-decoration: none; display: inline-flex; align-items: center; justify-content: center; }',
    '.footer { padding: 14px 22px 18px; background: #ffffff; border-top: 1px solid #e2e8f0; flex-shrink: 0; display: flex; flex-direction: column; gap: 10px; }',
    '.agree-label { display: flex; align-items: flex-start; gap: 10px; font-size: 13px; font-weight: 700; color: #0f172a; line-height: 1.5; cursor: pointer; user-select: none; }',
    '.agree-label.disabled { color: #94a3b8; cursor: not-allowed; }',
    '.agree-label input { width: 18px; height: 18px; margin-top: 1px; accent-color: #0f172a; flex-shrink: 0; cursor: pointer; }',
    '.agree-label input:disabled { cursor: not-allowed; }',
    '.decline-note { display: none; padding: 9px 12px; border-radius: 10px; background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; font-size: 12.5px; font-weight: 700; }',
    '.decline-note.show { display: block; }',
    '.actions { display: flex; align-items: center; justify-content: flex-end; gap: 10px; flex-wrap: wrap; }',
    '.btn { font-size: 13.5px; font-weight: 800; border-radius: 10px; padding: 9px 18px; cursor: pointer; border: 1px solid transparent; transition: all 0.16s; }',
    '.btn-secondary { background: #ffffff; color: #475569; border-color: #cbd5e1; }',
    '.btn-secondary:hover { background: #f1f5f9; color: #0f172a; }',
    '.btn-primary { background: #0f172a; color: #ffffff; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.25); }',
    '.btn-primary:hover:not(:disabled) { background: #1e293b; }',
    '.btn-primary:disabled { background: #cbd5e1; color: #64748b; box-shadow: none; cursor: not-allowed; }',
    '@media (max-width: 560px) {',
    '  .backdrop { padding: 8px; }',
    '  .dialog { max-height: calc(100vh - 16px); max-height: calc(100dvh - 16px); border-radius: 16px; }',
    '  .header { padding: 14px 14px; flex-wrap: wrap; gap: 8px; }',
    '  .title { font-size: 14.5px; }',
    '  .logo-box { width: 34px; height: 34px; padding: 4px; }',
    '  .open-link { font-size: 11px; padding: 4px 10px; }',
    '  .status-bar { padding: 7px 14px; font-size: 11.5px; }',
    '  .terms-body { padding: 12px 12px 18px; font-size: 13px; }',
    '  .terms-body section.part { padding: 12px 14px; }',
    '  .footer { padding: 12px 14px 14px; }',
    '  .agree-label { font-size: 12px; }',
    '  .actions { width: 100%; }',
    '  .btn { flex: 1 1 auto; text-align: center; padding: 9px 12px; }',
    '}'
  ].join('\n');

  var activeHost = null;

  function showModal(mandatory, options) {
    if (activeHost || document.getElementById('sshsTermsConsentHost')) return;

    var opts = (options && typeof options === 'object') ? options : {};
    var hasCustomAccept = typeof opts.onAccept === 'function';
    var hasCustomDecline = typeof opts.onDecline === 'function';
    var resolveFn = typeof opts._resolve === 'function' ? opts._resolve : null;
    var declineDefaultText = (mandatory && opts.declineLabel) ? String(opts.declineLabel) : (mandatory ? '不同意' : '關閉');
    var acceptDefaultText = '同意並開始使用';
    var isBusy = false;

    var prevOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';

    var host = document.createElement('div');
    host.id = 'sshsTermsConsentHost';
    activeHost = host;
    var shadow = host.attachShadow({ mode: 'open' });

    var styleEl = document.createElement('style');
    styleEl.textContent = modalStyles;
    shadow.appendChild(styleEl);

    var backdrop = document.createElement('div');
    backdrop.className = 'backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');
    backdrop.setAttribute('aria-label', '服務條款與隱私安全政策');
    backdrop.innerHTML = ''
      + '<div class="dialog">'
      + '  <div class="header">'
      + '    <div class="brand">'
      + '      <div class="logo-box"><img src="' + SCHOOL_LOGO_URL + '" alt="新社高中校徽"></div>'
      + '      <div class="titles">'
      + '        <div class="sub">臺中市立新社高級中學 校園數位系統</div>'
      + '        <h1 class="title">使用前請詳閱並同意服務條款與隱私安全政策</h1>'
      + '      </div>'
      + '    </div>'
      + '    <a class="open-link" href="' + termsUrl.replace(/"/g, '&quot;') + '" target="_blank" rel="noopener">另開完整頁面 ↗</a>'
      + '  </div>'
      + '  <div class="progress-track"><div class="progress-fill" id="progressFill"></div></div>'
      + '  <div class="status-bar pending" id="statusBar">請先向下捲動閱讀完整條款至最底部，始可勾選同意（進度 0%）</div>'
      + '  <div class="terms-body" id="termsBody"><div class="loading">正在載入條款內容...</div></div>'
      + '  <div class="footer">'
      + '    <label class="agree-label disabled" id="agreeLabel">'
      + '      <input type="checkbox" id="agreeCheckbox" disabled>'
      + '      <span>我已詳細閱讀、充分瞭解並同意遵守《臺中市立新社高級中學校園數位系統 隱私權、資訊安全政策及服務條款》</span>'
      + '    </label>'
      + '    <div class="decline-note" id="declineNote">本系統僅提供同意上述條款之使用者存取；若不同意，請直接關閉此分頁即可。</div>'
      + '    <div class="actions">'
      + '      <button type="button" class="btn btn-secondary" id="declineBtn">' + declineDefaultText.replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</button>'
      + '      <button type="button" class="btn btn-primary" id="acceptBtn" disabled>' + acceptDefaultText + '</button>'
      + '    </div>'
      + '  </div>'
      + '</div>';
    shadow.appendChild(backdrop);

    var progressFill = shadow.getElementById('progressFill');
    var statusBar = shadow.getElementById('statusBar');
    var termsBody = shadow.getElementById('termsBody');
    var agreeLabel = shadow.getElementById('agreeLabel');
    var agreeCheckbox = shadow.getElementById('agreeCheckbox');
    var declineNote = shadow.getElementById('declineNote');
    var declineBtn = shadow.getElementById('declineBtn');
    var acceptBtn = shadow.getElementById('acceptBtn');

    var hasScrolledToBottom = !mandatory;
    var loaded = false;

    function syncButtons() {
      agreeCheckbox.disabled = !hasScrolledToBottom || isBusy;
      agreeLabel.classList.toggle('disabled', !hasScrolledToBottom || isBusy);
      declineBtn.disabled = isBusy;
      acceptBtn.disabled = isBusy || !(hasScrolledToBottom && agreeCheckbox.checked);
    }

    function updateScrollState() {
      if (!loaded) return;
      var maxScroll = termsBody.scrollHeight - termsBody.clientHeight;
      var pct = maxScroll <= 20 ? 100 : Math.min(100, Math.max(0, Math.round((termsBody.scrollTop / maxScroll) * 100)));
      progressFill.style.width = pct + '%';

      if (hasScrolledToBottom || maxScroll <= 20 || termsBody.scrollTop + termsBody.clientHeight >= termsBody.scrollHeight - 20) {
        hasScrolledToBottom = true;
        progressFill.style.width = '100%';
        statusBar.className = 'status-bar ready';
        statusBar.textContent = mandatory
          ? '✓ 已閱讀至條款底部，請勾選下方同意欄以繼續使用'
          : '✓ 服務條款與隱私安全政策檢視';
      } else {
        statusBar.className = 'status-bar pending';
        statusBar.textContent = '請先向下捲動閱讀完整條款至最底部，始可勾選同意（進度 ' + pct + '%）';
      }
      syncButtons();
    }

    function onKeydown(e) {
      if (e.key === 'Escape') {
        if (mandatory) {
          e.preventDefault();
          e.stopPropagation();
        } else {
          closeModal();
        }
      }
    }

    function closeModal() {
      document.removeEventListener('keydown', onKeydown, true);
      window.removeEventListener('resize', updateScrollState);
      document.documentElement.style.overflow = prevOverflow;
      if (host.parentNode) host.parentNode.removeChild(host);
      activeHost = null;
    }

    termsBody.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState);
    document.addEventListener('keydown', onKeydown, true);

    agreeCheckbox.addEventListener('change', function () {
      declineNote.classList.remove('show');
      syncButtons();
    });

    declineBtn.addEventListener('click', function () {
      if (isBusy) return;
      if (!mandatory) {
        closeModal();
        if (resolveFn) resolveFn(false);
        return;
      }
      if (hasCustomDecline) {
        isBusy = true;
        declineBtn.textContent = '處理中...';
        syncButtons();
        Promise.resolve()
          .then(function () { return opts.onDecline({ version: TERMS_VERSION, system: systemKey }); })
          .then(function () {
            closeModal();
            if (resolveFn) resolveFn(false);
          })
          .catch(function (err) {
            isBusy = false;
            declineBtn.textContent = declineDefaultText;
            declineNote.textContent = '操作失敗，請稍後再試：' + ((err && err.message) ? err.message : String(err || '未知錯誤'));
            declineNote.classList.add('show');
            syncButtons();
          });
        return;
      }
      declineNote.classList.add('show');
    });

    acceptBtn.addEventListener('click', function () {
      if (isBusy || !hasScrolledToBottom || !agreeCheckbox.checked) return;
      if (hasCustomAccept) {
        isBusy = true;
        declineNote.classList.remove('show');
        acceptBtn.textContent = '儲存同意紀錄中...';
        syncButtons();
        Promise.resolve()
          .then(function () {
            return opts.onAccept({ version: TERMS_VERSION, system: systemKey });
          })
          .then(function () {
            closeModal();
            try {
              window.dispatchEvent(new CustomEvent('sshs:terms-accepted', {
                detail: { version: TERMS_VERSION, system: systemKey }
              }));
            } catch (e) {}
            if (resolveFn) resolveFn(true);
          })
          .catch(function (err) {
            isBusy = false;
            acceptBtn.textContent = acceptDefaultText;
            declineNote.textContent = '儲存同意紀錄失敗，請稍後再試：' + ((err && err.message) ? err.message : String(err || '未知錯誤'));
            declineNote.classList.add('show');
            syncButtons();
          });
        return;
      }
      writeConsent();
      closeModal();
      try {
        window.dispatchEvent(new CustomEvent('sshs:terms-accepted', {
          detail: { version: TERMS_VERSION, system: systemKey }
        }));
      } catch (e) {}
      if (resolveFn) resolveFn(true);
    });

    if (!mandatory) {
      backdrop.addEventListener('click', function (e) {
        if (e.target === backdrop) closeModal();
      });
    }

    syncButtons();
    document.body.appendChild(host);

    function applyContent(html) {
      termsBody.innerHTML = html;
      termsBody.scrollTop = 0;
      loaded = true;
      window.requestAnimationFrame(function () {
        updateScrollState();
        window.setTimeout(updateScrollState, 120);
      });
    }

    function renderLoadError() {
      loaded = false;
      hasScrolledToBottom = !mandatory;
      progressFill.style.width = '0%';
      statusBar.className = 'status-bar pending';
      statusBar.textContent = '無法載入條款全文，請重新載入或另開完整頁面檢視';
      var safeUrl = termsUrl.replace(/"/g, '&quot;');
      termsBody.innerHTML = ''
        + '<div class="error-box">'
        + '  <h3>無法載入條款全文</h3>'
        + '  <p>無法載入條款全文，請確認網路連線或透過網站網址開啟。</p>'
        + '  <div class="error-actions">'
        + '    <button type="button" class="btn btn-primary" id="retryLoadBtn">重新載入條款</button>'
        + '    <a class="btn btn-secondary" href="' + safeUrl + '" target="_blank" rel="noopener">另開條款頁面 ↗</a>'
        + '  </div>'
        + '</div>';
      var retryBtn = shadow.getElementById('retryLoadBtn');
      if (retryBtn) {
        retryBtn.addEventListener('click', loadTermsContent);
      }
      syncButtons();
    }

    function loadTermsContent() {
      loaded = false;
      hasScrolledToBottom = !mandatory;
      agreeCheckbox.checked = false;
      progressFill.style.width = '0%';
      statusBar.className = 'status-bar pending';
      statusBar.textContent = '請先向下捲動閱讀完整條款至最底部，始可勾選同意（進度 0%）';
      termsBody.innerHTML = '<div class="loading">正在載入條款內容...</div>';
      syncButtons();

      if (typeof window.fetch !== 'function' || window.location.protocol === 'file:') {
        renderLoadError();
        return;
      }

      window.fetch(termsUrl, { cache: 'no-cache' })
        .then(function (resp) {
          if (!resp.ok) throw new Error('HTTP ' + resp.status);
          return resp.text();
        })
        .then(function (htmlText) {
          var parser = new DOMParser();
          var doc = parser.parseFromString(htmlText, 'text/html');
          var parts = [];
          var intro = doc.querySelector('.intro-box');
          if (intro) {
            sanitizeNode(intro);
            parts.push(intro.outerHTML);
          }
          var sections = doc.querySelectorAll('section.part');
          for (var i = 0; i < sections.length; i++) {
            sanitizeNode(sections[i]);
            parts.push(sections[i].outerHTML);
          }
          if (!parts.length) throw new Error('Empty terms');
          applyContent(parts.join(''));
        })
        .catch(function () {
          renderLoadError();
        });
    }

    loadTermsContent();
  }

  function ensureFooterLink() {
    if (document.getElementById('sshsTermsFooterHost')) return;
    if (document.querySelector('a[href*="terms/"]')) return;

    var host = document.createElement('div');
    host.id = 'sshsTermsFooterHost';
    var shadow = host.attachShadow({ mode: 'open' });
    var styleEl = document.createElement('style');
    styleEl.textContent = [
      ':host { display: block; width: 100%; }',
      '@media print { :host, .bar { display: none !important; } }',
      '.bar { width: 100%; padding: 14px 16px; text-align: center; font-family: "Plus Jakarta Sans", "Noto Sans TC", -apple-system, BlinkMacSystemFont, "Microsoft JhengHei", sans-serif; font-size: 12px; color: #64748b; background: transparent; line-height: 1.6; }',
      '.bar a { color: #0f172a; font-weight: 700; text-decoration: none; border-bottom: 1px solid transparent; transition: border-color 0.16s, color 0.16s; }',
      '.bar a:hover { color: #334155; border-bottom-color: #334155; }'
    ].join('\n');
    shadow.appendChild(styleEl);

    var bar = document.createElement('div');
    bar.className = 'bar';
    var link = document.createElement('a');
    link.href = termsUrl;
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = '服務條款與隱私安全政策';
    bar.appendChild(link);
    shadow.appendChild(bar);
    document.body.appendChild(host);
  }

  function boot() {
    ensureFooterLink();
    if (gateMode !== 'account' && !hasValidConsent()) {
      showModal(true);
    }
  }

  window.SSHS_TERMS_VERSION = TERMS_VERSION;
  window.openSshsTermsConsent = function () {
    showModal(false);
  };
  window.requireSshsTermsConsent = function (options) {
    if (activeHost || document.getElementById('sshsTermsConsentHost')) {
      return Promise.resolve(false);
    }
    return new Promise(function (resolve) {
      var opts = Object.assign({}, options || {});
      opts._resolve = resolve;
      showModal(true, opts);
    });
  };

  if (document.body) {
    boot();
  } else {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  }
})();
