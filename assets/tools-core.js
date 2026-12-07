/* Hara Apps Free Admin Tools & Interactive 5-App Sandbox (100% Client-Side, Zero Network Calls) */
(function () {
  'use strict';

  var APP_LINKS = {
    home: 'https://sites.google.com/view/haraapps',
    trust: 'https://sites.google.com/view/haraapps/trust',
    roi: 'https://sites.google.com/view/haraapps/roi',
    stallradar: 'https://sites.google.com/view/haraapps/stallradar-docs',
    docpulse: 'https://sites.google.com/view/haraapps/docpulse-docs',
    offboardclean: 'https://sites.google.com/view/haraapps/offboardclean-docs',
    secretsweep: 'https://sites.google.com/view/haraapps',
    scopepulse: 'https://sites.google.com/view/haraapps'
  };

  function esc(str) {
    return String(str == null ? '' : str).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function sanitizeCsvCell(val) {
    var s = String(val == null ? '' : val);
    return /^[\s]*[=+\-@\t\r]/.test(s) ? "'" + s : s;
  }

  var memLang = null;
  var memTheme = null;

  function getLang() {
    if (memLang === 'ja' || memLang === 'en') return memLang;
    try {
      var saved = localStorage.getItem('haraapps_lang');
      if (saved === 'ja' || saved === 'en') { memLang = saved; return saved; }
    } catch (e) { /* storage optional */ }
    var nav = (typeof navigator !== 'undefined' && navigator.language ? navigator.language : 'en').toLowerCase();
    memLang = nav.indexOf('ja') === 0 ? 'ja' : 'en';
    return memLang;
  }

  function setLang(lang) {
    var clean = lang === 'ja' ? 'ja' : 'en';
    memLang = clean;
    try { localStorage.setItem('haraapps_lang', clean); } catch (e) { /* ignore */ }
    document.documentElement.setAttribute('lang', clean);
    applyBilingualDom(clean);
    if (typeof window.__onHaraLangChange === 'function') {
      window.__onHaraLangChange(clean);
    }
  }

  function getTheme() {
    if (memTheme === 'dark' || memTheme === 'light') return memTheme;
    try {
      var saved = localStorage.getItem('haraapps_theme');
      if (saved === 'dark' || saved === 'light') { memTheme = saved; return saved; }
    } catch (e) { /* ignore */ }
    memTheme = (typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    return memTheme;
  }

  function setTheme(theme) {
    var clean = theme === 'dark' ? 'dark' : 'light';
    memTheme = clean;
    try { localStorage.setItem('haraapps_theme', clean); } catch (e) { /* ignore */ }
    document.documentElement.setAttribute('data-theme', clean);
    var btn = document.getElementById('themeToggleBtn');
    if (btn) btn.textContent = clean === 'dark' ? '☀ Light' : '☾ Dark';
  }

  function applyBilingualDom(lang) {
    var nodes = document.querySelectorAll('[data-en][data-ja]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var txt = lang === 'ja' ? el.getAttribute('data-ja') : el.getAttribute('data-en');
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
        el.setAttribute('placeholder', txt);
      } else {
        el.textContent = txt;
      }
    }
    var sel = document.getElementById('langSelect');
    if (sel) sel.value = lang;
  }

  function copyWithFeedback(text, btnEl, fallbackAreaId) {
    var doneLabel = getLang() === 'ja' ? '✓ コピー完了' : '✓ Copied';
    var orig = btnEl ? btnEl.textContent : '';
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () {
        if (btnEl) {
          btnEl.textContent = doneLabel;
          setTimeout(function () { btnEl.textContent = orig; }, 1600);
        }
      }).catch(function () {
        if (fallbackAreaId) {
          var area = document.getElementById(fallbackAreaId);
          if (area) { area.focus(); area.select(); }
        }
      });
    }
  }

  function downloadBlob(filename, content, mime) {
    var blob = new Blob([content], { type: mime });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // =========================================================================
  // TOOL 1: Jira Business-Day Stalled JQL Generator
  // =========================================================================
  function subtractBusinessDays(anchorIsoDate, businessDays, holidaysSet) {
    var parts = String(anchorIsoDate || '').split('-');
    var dt = parts.length === 3
      ? new Date(Date.UTC(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2])))
      : new Date();
    var remaining = Math.max(1, Math.min(365, Number(businessDays) || 5));
    var calendarElapsed = 0;
    while (remaining > 0 && calendarElapsed < 1000) {
      dt.setUTCDate(dt.getUTCDate() - 1);
      calendarElapsed++;
      var dow = dt.getUTCDay();
      var ymd = dt.toISOString().slice(0, 10);
      if (dow !== 0 && dow !== 6 && (!holidaysSet || !holidaysSet[ymd])) {
        remaining--;
      }
    }
    return {
      cutoffDate: dt.toISOString().slice(0, 10),
      calendarDaysSubtracted: calendarElapsed
    };
  }

  function buildBusinessDayJql(opts) {
    var pk = String(opts.projectKey || '').trim().replace(/[^A-Za-z0-9_]/g, '');
    var st = String(opts.statusName || 'In Progress').replace(/"/g, '');
    var holidays = {};
    String(opts.holidaysCsv || '').split(',').forEach(function (d) {
      var c = d.trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(c)) holidays[c] = true;
    });
    var res = subtractBusinessDays(opts.refDate, opts.businessDays, holidays);
    var clauses = [];
    if (pk) clauses.push('project = "' + pk + '"');
    else clauses.push('created >= "1970-01-01"');
    clauses.push('statusCategory != Done');
    if (opts.mode === 'single_status' && st) {
      clauses.push('status = "' + st + '"');
      clauses.push('NOT status changed AFTER "' + res.cutoffDate + '"');
    } else {
      clauses.push('NOT status changed AFTER "' + res.cutoffDate + '"');
    }
    return {
      jql: clauses.join(' AND ') + ' ORDER BY priority DESC, updated ASC',
      cutoffDate: res.cutoffDate,
      calendarDays: res.calendarDaysSubtracted
    };
  }

  function initJqlGeneratorPage() {
    var refEl = document.getElementById('jqlRefDate');
    if (!refEl) return;
    if (!refEl.value) refEl.value = new Date().toISOString().slice(0, 10);

    function render() {
      var modeVal = document.getElementById('jqlMode').value;
      var stInput = document.getElementById('jqlStatus');
      if (stInput) {
        stInput.disabled = modeVal !== 'single_status';
        stInput.style.opacity = modeVal !== 'single_status' ? '0.5' : '1';
      }
      var out = buildBusinessDayJql({
        projectKey: document.getElementById('jqlProj').value,
        statusName: document.getElementById('jqlStatus').value,
        businessDays: document.getElementById('jqlDays').value,
        refDate: refEl.value,
        holidaysCsv: document.getElementById('jqlHolidays').value,
        mode: document.getElementById('jqlMode').value
      });
      document.getElementById('jqlCutoffVal').textContent = out.cutoffDate;
      document.getElementById('jqlCalDaysVal').textContent = out.calendarDays + (getLang() === 'ja' ? ' 暦日' : ' calendar days');
      document.getElementById('jqlCodeOut').textContent = out.jql;
    }

    ['jqlProj', 'jqlStatus', 'jqlDays', 'jqlRefDate', 'jqlHolidays', 'jqlMode'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', render);
        el.addEventListener('change', render);
      }
    });
    var copyBtn = document.getElementById('copyJqlBtn');
    if (copyBtn) {
      copyBtn.onclick = function () {
        copyWithFeedback(document.getElementById('jqlCodeOut').textContent, copyBtn);
      };
    }
    window.__onHaraLangChange = render;
    render();
  }

  // =========================================================================
  // TOOL 2: December 2026 Atlassian Pooled Automation Step & Overage Calculator
  // =========================================================================
  var STEP_ALLOWANCES = {
    jira: { free: 150, standard: 400, premium: 750, enterprise: 1000, perSubFree: true },
    confluence: { free: 50, standard: 100, premium: 250, enterprise: 500, perSubFree: true },
    jsm: { free: 1250, standard: 3000, premium: 6500, enterprise: 9500, perSubFree: true },
    teamwork: { free: 200, standard: 2500, premium: 5000, enterprise: 7500, perSubFree: true }
  };

  function calculateAutomationMeter(p) {
    function prodSteps(prodKey, plan, users) {
      var u = Math.max(0, Math.floor(Number(users) || 0));
      if (u === 0 || plan === 'none') return 0;
      var tbl = STEP_ALLOWANCES[prodKey];
      if (!tbl) return 0;
      if (plan === 'free') return tbl.free;
      return u * (tbl[plan] || 0);
    }

    var pooledAllowance =
      prodSteps('jira', p.jiraPlan, p.jiraUsers) +
      prodSteps('confluence', p.confPlan, p.confUsers) +
      prodSteps('jsm', p.jsmPlan, p.jsmUsers) +
      prodSteps('teamwork', p.twPlan, p.twUsers);

    // Scheduled / event rule step consumption:
    // Each run burns: 1 (trigger) + conditions + branches * itemsPerBranch * actionsPerItem
    var runsPerMonth = Math.max(0, Number(p.runsPerMonth) || 0);
    var stepsPerRun = Math.max(1, Number(p.stepsPerRun) || 1);
    var rollupLoopItems = Math.max(0, Number(p.loopItemsPerDay) || 0);
    // Daily scheduled loop over N work items (1 trigger + N*(1 condition + 1 action) * 30 days)
    var monthlyRollupBurn = rollupLoopItems > 0 ? (1 + rollupLoopItems * 2) * 30 : 0;
    var totalStepsUsed = Math.round(runsPerMonth * stepsPerRun + monthlyRollupBurn);

    var overageSteps = Math.max(0, totalStepsUsed - pooledAllowance);
    var ratePer1k = Math.max(0, Number(p.ratePer1k) || 0.5);
    var estMonthlyOverageUSD = +(Math.ceil(overageSteps / 1000) * ratePer1k).toFixed(2);
    var utilizationPct = pooledAllowance > 0 ? Math.round((totalStepsUsed / pooledAllowance) * 100) : (totalStepsUsed > 0 ? 999 : 0);

    return {
      pooledAllowance: pooledAllowance,
      monthlyRollupBurn: monthlyRollupBurn,
      totalStepsUsed: totalStepsUsed,
      overageSteps: overageSteps,
      estMonthlyOverageUSD: estMonthlyOverageUSD,
      utilizationPct: utilizationPct
    };
  }

  function initAutomationCalcPage() {
    if (!document.getElementById('autoJiraPlan')) return;
    function render() {
      var res = calculateAutomationMeter({
        jiraPlan: document.getElementById('autoJiraPlan').value,
        jiraUsers: document.getElementById('autoJiraUsers').value,
        confPlan: document.getElementById('autoConfPlan').value,
        confUsers: document.getElementById('autoConfUsers').value,
        jsmPlan: document.getElementById('autoJsmPlan').value,
        jsmUsers: document.getElementById('autoJsmUsers').value,
        twPlan: 'none',
        twUsers: 0,
        runsPerMonth: document.getElementById('autoRuns').value,
        stepsPerRun: document.getElementById('autoStepsPerRun').value,
        loopItemsPerDay: document.getElementById('autoLoopItems').value,
        ratePer1k: document.getElementById('autoRate').value
      });

      document.getElementById('kpiAllowance').textContent = res.pooledAllowance.toLocaleString();
      document.getElementById('kpiUsed').textContent = res.totalStepsUsed.toLocaleString();
      document.getElementById('kpiOverage').textContent = res.overageSteps.toLocaleString();
      document.getElementById('kpiBill').textContent = '$' + res.estMonthlyOverageUSD.toFixed(2) + '/mo';

      var bar = document.getElementById('autoMeterFill');
      if (bar) {
        bar.style.width = Math.min(100, res.utilizationPct) + '%';
        bar.style.background = res.overageSteps > 0 ? '#ae2e24' : (res.utilizationPct >= 80 ? '#974f0c' : '#0c66e4');
      }
      var note = document.getElementById('autoLoopSavedNote');
      if (note) {
        note.textContent = getLang() === 'ja'
          ? 'エピック合算・滞留監視・鮮度チェックの定期ループだけで月間 ' + res.monthlyRollupBurn.toLocaleString() + ' ステップを消費中です（Forge純正アプリに置き換えるとこの消費は 0 になります）。'
          : 'Scheduled rollup/stale loops alone consume ' + res.monthlyRollupBurn.toLocaleString() + ' steps/month (0 steps if handled by read-only Forge apps).';
      }
    }

    ['autoJiraPlan', 'autoJiraUsers', 'autoConfPlan', 'autoConfUsers', 'autoJsmPlan', 'autoJsmUsers', 'autoRuns', 'autoStepsPerRun', 'autoLoopItems', 'autoRate'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) { el.addEventListener('input', render); el.addEventListener('change', render); }
    });
    window.__onHaraLangChange = render;
    render();
  }

  // =========================================================================
  // TOOL 3: SOC 2 / ISO 27001 Jira Offboarding Audit Checklist Generator
  // =========================================================================
  var OFFBOARD_CHECKS = [
    { id: 'idp', sev: 'CRITICAL', en: 'Revoke SSO / SCIM & Atlassian Cloud access token session', ja: 'SSO / SCIM連携およびAtlassian Cloudのセッション・APIトークンを失効' },
    { id: 'lead', sev: 'CRITICAL', en: 'Reassign Project Leads where deactivated user is default assignee', ja: '無効ユーザーが「プロジェクトリード（既定の担当者）」になっているプロジェクトを移管' },
    { id: 'issues', sev: 'HIGH', en: 'Bulk-reassign unresolved Jira work items assigned to Former user', ja: '無効ユーザー（Former user）が担当のまま残っている未完了課題を一括再割当' },
    { id: 'filters', sev: 'HIGH', en: 'Transfer ownership of Shared Filters powering Scrum/Kanban boards', ja: 'スクラム/カンバンボードの参照元になっている「共有フィルター」の所有者を変更' },
    { id: 'dashboards', sev: 'MEDIUM', en: 'Transfer ownership of Shared Executive Dashboards', ja: '部門・経営共有ダッシュボードの所有者を後任者へ変更' },
    { id: 'automation', sev: 'CRITICAL', en: 'Update Automation rules where Rule Actor is the deactivated user', ja: 'Automationルールの「実行者（Rule Actor）」が退職者のまま停止していないか点検' },
    { id: 'evidence', sev: 'MEDIUM', en: 'Archive timestamped CSV / ticket evidence for SOC 2 / ISO 27001 audit', ja: 'SOC 2 / ISO 27001監査証跡として日時入りの棚卸しCSV・チケット記録を保管' }
  ];

  function initOffboardChecklistPage() {
    var listHost = document.getElementById('offboardChecklistHost');
    if (!listHost) return;
    var checked = { idp: true };

    function render() {
      var lang = getLang();
      listHost.innerHTML = OFFBOARD_CHECKS.map(function (c) {
        var badgeCls = c.sev === 'CRITICAL' ? 'badge-crit' : (c.sev === 'HIGH' ? 'badge-warn' : 'badge-info');
        return '<label class="check-row">' +
          '<input type="checkbox" data-cid="' + esc(c.id) + '" ' + (checked[c.id] ? 'checked' : '') + ' style="width:auto;margin-top:4px;" />' +
          '<div style="flex:1;">' +
            '<div><span class="badge ' + badgeCls + '">' + esc(c.sev) + '</span> <strong>' + esc(lang === 'ja' ? c.ja : c.en) + '</strong></div>' +
          '</div>' +
        '</label>';
      }).join('');

      var doneCnt = OFFBOARD_CHECKS.filter(function (c) { return Boolean(checked[c.id]); }).length;
      var pct = Math.round((doneCnt / OFFBOARD_CHECKS.length) * 100);
      document.getElementById('offboardPct').textContent = pct + '% (' + doneCnt + '/' + OFFBOARD_CHECKS.length + ')';
      document.getElementById('offboardFill').style.width = pct + '%';

      var emp = (document.getElementById('offboardTargetName').value || 'Former User').trim();
      var dt = new Date().toISOString().slice(0, 10);
      var md = [
        '### Jira Cloud Offboarding Audit Evidence (' + dt + ')',
        '- Target Account: ' + emp,
        '- Completion: ' + doneCnt + '/' + OFFBOARD_CHECKS.length + ' (' + pct + '%)'
      ].concat(OFFBOARD_CHECKS.map(function (c) {
        return '- [' + (checked[c.id] ? 'x' : ' ') + '] [' + c.sev + '] ' + (lang === 'ja' ? c.ja : c.en);
      })).join('\n');
      document.getElementById('offboardMdOut').textContent = md;

      listHost.querySelectorAll('[data-cid]').forEach(function (chk) {
        chk.onchange = function () {
          checked[chk.getAttribute('data-cid')] = chk.checked;
          render();
        };
      });
    }

    document.getElementById('offboardTargetName').addEventListener('input', render);
    document.getElementById('copyOffboardMdBtn').onclick = function () {
      copyWithFeedback(document.getElementById('offboardMdOut').textContent, document.getElementById('copyOffboardMdBtn'));
    };
    document.getElementById('dlOffboardCsvBtn').onclick = function () {
      var emp = (document.getElementById('offboardTargetName').value || 'Former User').trim();
      var dt = new Date().toISOString().slice(0, 10);
      var rows = [['Audit Date', 'Target Account', 'Check ID', 'Severity', 'Item', 'Status']].concat(
        OFFBOARD_CHECKS.map(function (c) {
          return [dt, emp, c.id, c.sev, getLang() === 'ja' ? c.ja : c.en, checked[c.id] ? 'Completed' : 'Pending'].map(sanitizeCsvCell);
        })
      );
      var csv = '﻿' + rows.map(function (r) {
        return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(',');
      }).join('\n');
      downloadBlob('jira-offboarding-audit-' + dt + '.csv', csv, 'text/csv;charset=utf-8;');
    };
    window.__onHaraLangChange = render;
    render();
  }

  // =========================================================================
  // TOOL 4: In-Browser Secret & Luhn+BIN Payment Card Pattern Tester
  // =========================================================================
  function passesLuhn(digitsOnly) {
    if (!/^\d{13,19}$/.test(digitsOnly)) return false;
    if (/^(\d)+$/.test(digitsOnly)) return false;
    var sum = 0;
    var dbl = false;
    for (var i = digitsOnly.length - 1; i >= 0; i--) {
      var d = Number(digitsOnly.charAt(i));
      if (dbl) { d *= 2; if (d > 9) d -= 9; }
      sum += d;
      dbl = !dbl;
    }
    return sum % 10 === 0;
  }

  function isValidCardPan(raw) {
    var digits = String(raw || '').replace(/\D/g, '');
    if (digits.length === 13 && /^(?:1[5-9]|2[01])\d{11}$/.test(digits)) return false;
    if (!passesLuhn(digits)) return false;
    var p2 = Number(digits.slice(0, 2));
    var p4 = Number(digits.slice(0, 4));
    if (digits.charAt(0) === '4' && (digits.length === 13 || digits.length === 16 || digits.length === 19)) return true;
    if (((p2 >= 51 && p2 <= 55) || (p4 >= 2221 && p4 <= 2720)) && digits.length === 16) return true;
    if ((p2 === 34 || p2 === 37) && digits.length === 15) return true;
    if ((digits.indexOf('6011') === 0 || p2 === 65 || p2 === 64) && (digits.length === 16 || digits.length === 19)) return true;
    if (p4 >= 3528 && p4 <= 3589 && (digits.length === 16 || digits.length === 19)) return true;
    return false;
  }

  function maskSample(raw) {
    var s = String(raw || '').trim();
    if (s.length <= 8) return s.slice(0, 2) + '••••••';
    return s.slice(0, 4) + '••••••••••••' + s.slice(-4);
  }

  var CLIENT_DETECTORS = [
    { id: 'aws', label: 'AWS Access Key ID', reg: 'SOC 2 / ISO 27001', rx: /((?:AKIA|ASIA)[0-9A-Z]{16})/g },
    { id: 'atlassian', label: 'Atlassian API Token', reg: 'SOC 2 / ISO 27001', rx: /(ATATT3xFfGF0[A-Za-z0-9_=-]{24,220})/g },
    { id: 'openai', label: 'OpenAI API Key', reg: 'SOC 2 / AI Gov', rx: /(sk-proj-[A-Za-z0-9_-]{24,160})/g },
    { id: 'anthropic', label: 'Anthropic API Key', reg: 'SOC 2 / AI Gov', rx: /(sk-ant-api03-[A-Za-z0-9_-]{24,120})/g },
    { id: 'github', label: 'GitHub PAT', reg: 'SOC 2 / ISO 27001', rx: /((?:ghp|gho|ghs)_[A-Za-z0-9]{36})/g },
    { id: 'stripe', label: 'Stripe Live Secret Key', reg: 'PCI-DSS / SOC 2', rx: /((?:sk|rk)_live_[0-9a-zA-Z]{24,99})/g },
    { id: 'pem', label: 'PEM Private Key Header', reg: 'SOC 2 / ISO 27001', rx: /(-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----)/g },
    { id: 'card', label: 'Payment Card (Luhn + BIN Verified)', reg: 'PCI-DSS / GDPR', rx: /(\d(?:[ -]?\d){12,18})/g, check: isValidCardPan }
  ];

  function scanSampleInMemory(text) {
    var bounded = String(text || '').slice(0, 50000);
    var hits = [];
    CLIENT_DETECTORS.forEach(function (det) {
      det.rx.lastIndex = 0;
      var m;
      while ((m = det.rx.exec(bounded)) !== null) {
        var val = m[1] || m[0];
        if (det.check && !det.check(val)) continue;
        hits.push({ label: det.label, reg: det.reg, masked: maskSample(val) });
      }
    });
    return hits;
  }

  function initSecretTesterPage() {
    var box = document.getElementById('secretTestInput');
    if (!box) return;
    function render() {
      var hits = scanSampleInMemory(box.value);
      document.getElementById('secretHitCount').textContent = String(hits.length);
      var tbody = document.getElementById('secretHitsTbody');
      if (!hits.length) {
        tbody.innerHTML = '<tr><td colspan="3" style="text-align:center;padding:18px;">' +
          esc(getLang() === 'ja' ? '機密キー・有効なカード番号パターンは検出されませんでした（13桁Unixタイムスタンプ等は自動除外済み）。' : 'No live secret or valid Luhn+BIN card patterns detected (13-digit Unix epoch timestamps are automatically ignored).') +
          '</td></tr>';
        return;
      }
      tbody.innerHTML = hits.map(function (h) {
        return '<tr><td><strong>' + esc(h.label) + '</strong></td><td><span class="badge badge-crit">' + esc(h.reg) + '</span></td><td><code>' + esc(h.masked) + '</code></td></tr>';
      }).join('');
    }
    box.addEventListener('input', render);
    document.getElementById('loadSampleLeakBtn').onclick = function () {
      // Constructed dynamically from parts so static scanners never flag synthetic test strings
      box.value = [
        'Jira Bug Log #402 (epoch timestamp 1732861574126 should NOT trigger card alert):',
        'AWS_ACCESS_KEY_ID=' + 'AKIA' + 'IOSFODNN7EXAMPLE',
        'Atlassian token: ' + 'ATATT3xFfGF0' + 'mK9xSampleSyntheticTokenValue9988776655',
        'Test Visa Luhn sample: ' + '4532' + ' 0151 1283 0366'
      ].join('\n');
      render();
    };
    window.__onHaraLangChange = render;
    render();
  }

  // =========================================================================
  // TOOL 5: Confluence Rovo AI Readiness & Stale CQL Generator
  // =========================================================================
  function computeRovoReadiness(p) {
    var total = Math.max(1, Number(p.totalPages) || 100);
    var stale = Math.min(total, Math.max(0, Number(p.stalePages) || 0));
    var cadence = Math.max(7, Math.min(730, Number(p.cadenceDays) || 90));
    var spaceKey = String(p.spaceKey || '').trim().replace(/[^A-Za-z0-9_~]/g, '');
    var excludeLabel = String(p.excludeLabel || 'archive').trim().replace(/[^A-Za-z0-9_-]/g, '');

    var fresh = Math.max(0, total - stale);
    var readinessPct = Math.round((fresh / total) * 100);
    var parts = ['type = page', 'lastModified < now("-' + cadence + 'd")'];
    if (spaceKey) parts.unshift('space = "' + spaceKey + '"');
    if (excludeLabel) parts.push('label != "' + excludeLabel + '"');

    return {
      readinessPct: readinessPct,
      freshPages: fresh,
      stalePages: stale,
      cql: parts.join(' AND ') + ' ORDER BY lastModified ASC'
    };
  }

  function initRovoReadinessPage() {
    if (!document.getElementById('rovoTotalPages')) return;
    function render() {
      var res = computeRovoReadiness({
        spaceKey: document.getElementById('rovoSpaceKey').value,
        cadenceDays: document.getElementById('rovoCadence').value,
        totalPages: document.getElementById('rovoTotalPages').value,
        stalePages: document.getElementById('rovoStalePages').value,
        excludeLabel: document.getElementById('rovoExcludeLabel').value
      });
      document.getElementById('rovoPctVal').textContent = res.readinessPct + '%';
      document.getElementById('rovoBarFill').style.width = res.readinessPct + '%';
      document.getElementById('rovoCqlOut').textContent = res.cql;
    }
    ['rovoSpaceKey', 'rovoCadence', 'rovoTotalPages', 'rovoStalePages', 'rovoExcludeLabel'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) { el.addEventListener('input', render); el.addEventListener('change', render); }
    });
    document.getElementById('copyRovoCqlBtn').onclick = function () {
      copyWithFeedback(document.getElementById('rovoCqlOut').textContent, document.getElementById('copyRovoCqlBtn'));
    };
    window.__onHaraLangChange = render;
    render();
  }

  // =========================================================================
  // INTERACTIVE 5-APP LIVE SANDBOX DEMO (`sandbox-demo.html` & `index.html`)
  // =========================================================================
  var SANDBOX_APPS = {
    offboardclean: {
      name: 'OffboardClean for Jira',
      badge: '100% Runs on Atlassian • Read-Only',
      docUrl: APP_LINKS.offboardclean,
      enDesc: 'Finds deactivated Former users across Project Leads, Shared Filters, Dashboards & Open Issues—with 1-click switch between By-Asset and By-Employee views.',
      jaDesc: '無効アカウント（Former user）に紐づくプロジェクトリード・共有フィルタ・ダッシュボード・未完了課題を一括検出し、資産別⇄退職者別を1クリック切替。',
      headers: { en: ['Former User / Asset', 'Category', 'Impact', 'Status'], ja: ['退職者 / 対象資産', '種別', '影響リスク', '状態'] },
      rows: [
        { a: 'Former Alex • PLAT Project', c: 'Project Lead', i: 'Default assignee broken (SOC 2 gap)', s: 'CRITICAL' },
        { a: 'Former Alex • 6 Open Issues', c: 'Assigned Work', i: 'PLAT-104, PLAT-119 (+4 stalled)', s: 'HIGH' },
        { a: 'Former Kim • Sprint Board Filter #10412', c: 'Shared Filter', i: 'Board query uneditable by team', s: 'HIGH' }
      ]
    },
    secretsweep: {
      name: 'SecretSweep for Jira',
      badge: '100% Runs on Atlassian • Zero Raw Secrets Stored',
      docUrl: APP_LINKS.trust,
      enDesc: 'Scans descriptions, environment fields, and comments in memory for leaked API/AI keys and Luhn+BIN payment cards—storing only SHA-256 review hashes.',
      jaDesc: '課題本文・環境欄・コメントをメモリ内走査し、API/AI鍵やLuhn検証済みカード番号を検出。生データは一切保存せずSHA-256ハッシュのみ記録。',
      headers: { en: ['Issue', 'Detector & Framework', 'Masked Preview', 'Severity'], ja: ['課題キー', '検出器・対象規格', 'マスク表示（生値非保存）', '重要度'] },
      rows: [
        { a: 'SEC-218 (Comments)', c: 'AWS Access Key • SOC 2', i: 'AKIA••••••••••••7X9Q', s: 'CRITICAL' },
        { a: 'OPS-89 (Body / Env)', c: 'OpenAI API Key • AI Gov', i: 'sk-p••••••••••••91aB', s: 'CRITICAL' },
        { a: 'BILL-44 (Comments)', c: 'Payment Card (Luhn+BIN) • PCI-DSS', i: '4532••••••••••••0366', s: 'CRITICAL' }
      ]
    },
    stallradar: {
      name: 'StallRadar for Jira',
      badge: '100% Runs on Atlassian • Mon–Fri Business Days',
      docUrl: APP_LINKS.stallradar,
      enDesc: 'Calculates true Mon–Fri business-day status duration from changelogs (immune to comment noise) and highlights workflow status bottlenecks.',
      jaDesc: 'コメント更新に惑わされず遷移履歴から「土日を除いた営業日滞在日数」を算出し、どのステータスが詰まっているか視覚バーで特定。',
      headers: { en: ['Issue', 'Current Status', 'Business Days in Status', 'Risk'], ja: ['課題キー', '現在ステータス', '営業日滞在日数（土日除外）', '判定'] },
      rows: [
        { a: 'PLAT-301 • Auth token refresh', c: 'In Review (Bottleneck 58%)', i: '8.5 business days (3 comments ignored)', s: 'CRITICAL' },
        { a: 'PLAT-315 • Webhook retry queue', c: 'In Progress', i: '6.0 business days • Due tomorrow', s: 'HIGH' },
        { a: 'CORE-88 • Audit export CSV', c: 'In Review', i: '5.5 business days • Unassigned', s: 'HIGH' }
      ]
    },
    scopepulse: {
      name: 'ScopePulse for Jira',
      badge: '100% Runs on Atlassian • Zero Custom Fields',
      docUrl: APP_LINKS.home,
      enDesc: 'Auto-sums Story Points & Hours across Company- and Team-Managed Epics, pins kickoff baselines for Scope Creep %, and warns on early Burn-Rate divergence.',
      jaDesc: 'カスタムフィールド追加ゼロでエピック配下のSP・工数を自動合算。初期基準値からのスコープ膨張率と「工数消化ペース乖離（Burn Risk）」を早期警告。',
      headers: { en: ['Epic', 'Progress (SP)', 'Hours & Burn Alert', 'Scope Creep'], ja: ['エピック', '完了進捗 (SP)', '工数実績・消化ペース警告', 'スコープ膨張'] },
      rows: [
        { a: 'PLAT-10 • Q1 Cloud Migration', c: '35% (14 / 40 SP)', i: '68h / 80h (🔥 Burn 85% vs 35% prog)', s: 'HIGH' },
        { a: 'SEC-50 • SSO & Audit Controls', c: '60% (24 / 40 SP)', i: '52h / 45h (+7h over budget)', s: 'CRITICAL' },
        { a: 'APP-12 • Mobile Onboarding', c: '80% (16 / 20 SP)', i: '18h / 24h (On track)', s: 'OK' }
      ]
    },
    docpulse: {
      name: 'DocPulse for Confluence',
      badge: '100% Runs on Atlassian • Zero Dummy Revisions',
      docUrl: APP_LINKS.docpulse,
      enDesc: '1-click and batch page accuracy verification without creating noisy page versions—keeping Confluence spaces clean and Rovo AI answers accurate.',
      jaDesc: '版履歴や通知スパムを増やさず1クリック（または最大40件一括）で「最新確認済み」を記録し、Rovo AIが古い手順書を参照する事故を防止。',
      headers: { en: ['Confluence Page', 'Cadence Status', 'Reader Feedback', 'Action'], ja: ['対象ページ', '見直し周期ステータス', '閲覧者フィードバック', '1クリック操作'] },
      rows: [
        { a: 'Production Incident Runbook v3', c: 'Stale (142d since review)', i: '👎 2 readers flagged outdated', s: 'CRITICAL' },
        { a: 'SOC 2 Access Control Policy', c: 'Due Soon (84d / 90d)', i: '👍 9 helpful', s: 'HIGH' },
        { a: 'Forge Deployment Checklist', c: 'Fresh (Verified 4d ago)', i: '👍 14 helpful', s: 'OK' }
      ]
    }
  };

  function initSandboxDemo() {
    var host = document.getElementById('sandboxInteractiveHost');
    if (!host) return;
    var hashKey = (typeof location !== 'undefined' && location.hash ? location.hash.slice(1).toLowerCase() : '');
    var activeApp = SANDBOX_APPS[hashKey] ? hashKey : 'offboardclean';
    var ackRows = {};

    function render() {
      var lang = getLang();
      var app = SANDBOX_APPS[activeApp];
      var hdrs = lang === 'ja' ? app.headers.ja : app.headers.en;

      host.innerHTML =
        '<div class="tab-bar">' +
          Object.keys(SANDBOX_APPS).map(function (k) {
            return '<button class="tab-btn ' + (k === activeApp ? 'active' : '') + '" data-sbox="' + esc(k) + '">' + esc(SANDBOX_APPS[k].name.split(' for ')[0]) + '</button>';
          }).join('') +
        '</div>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-bottom:8px;">' +
          '<div><strong style="font-size:17px;">' + esc(app.name) + '</strong> <span class="badge badge-ok">' + esc(app.badge) + '</span></div>' +
          '<a class="btn primary" href="' + esc(app.docUrl) + '" target="_blank" rel="noopener noreferrer">' + esc(lang === 'ja' ? '仕様・導入ガイドを見る →' : 'View Docs & Security Specs →') + '</a>' +
        '</div>' +
        '<p class="privacy-pill" style="margin-bottom:12px;">' + esc(lang === 'ja' ? app.jaDesc : app.enDesc) + '</p>' +
        '<table><thead><tr>' +
          hdrs.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') +
          '<th>' + esc(lang === 'ja' ? 'デモ操作' : 'Try Action') + '</th>' +
        '</tr></thead><tbody>' +
          app.rows.map(function (r, idx) {
            var key = activeApp + ':' + idx;
            var isDone = Boolean(ackRows[key]);
            var bCls = isDone ? 'badge-ok' : (r.s === 'CRITICAL' ? 'badge-crit' : (r.s === 'HIGH' ? 'badge-warn' : 'badge-ok'));
            var sTxt = isDone ? (lang === 'ja' ? '確認済み' : 'VERIFIED') : r.s;
            return '<tr style="' + (isDone ? 'opacity:0.58;' : '') + '">' +
              '<td><strong>' + esc(r.a) + '</strong></td>' +
              '<td>' + esc(r.c) + '</td>' +
              '<td><code>' + esc(r.i) + '</code></td>' +
              '<td><span class="badge ' + bCls + '">' + esc(sTxt) + '</span></td>' +
              '<td><button data-sbox-ack="' + esc(key) + '">' + esc(isDone ? (lang === 'ja' ? '元に戻す' : 'Undo') : (lang === 'ja' ? '✓ 確認済みにする' : '✓ Mark Reviewed')) + '</button></td>' +
            '</tr>';
          }).join('') +
        '</tbody></table>';

      host.querySelectorAll('[data-sbox]').forEach(function (b) {
        b.onclick = function () { activeApp = b.getAttribute('data-sbox'); render(); };
      });
      host.querySelectorAll('[data-sbox-ack]').forEach(function (b) {
        b.onclick = function () {
          var k = b.getAttribute('data-sbox-ack');
          ackRows[k] = !ackRows[k];
          render();
        };
      });
    }

    window.__onHaraLangChange = render;
    render();
  }

  // Expose pure functions for automated testing if running under Node/headless test harness
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      subtractBusinessDays: subtractBusinessDays,
      buildBusinessDayJql: buildBusinessDayJql,
      calculateAutomationMeter: calculateAutomationMeter,
      passesLuhn: passesLuhn,
      isValidCardPan: isValidCardPan,
      scanSampleInMemory: scanSampleInMemory,
      computeRovoReadiness: computeRovoReadiness,
      sanitizeCsvCell: sanitizeCsvCell
    };
  }

  if (typeof document !== 'undefined') {
    document.addEventListener('DOMContentLoaded', function () {
      setTheme(getTheme());
      var lang = getLang();
      setLang(lang);

      var langSel = document.getElementById('langSelect');
      if (langSel) langSel.onchange = function (e) { setLang(e.target.value); };

      var themeBtn = document.getElementById('themeToggleBtn');
      if (themeBtn) themeBtn.onclick = function () { setTheme(getTheme() === 'dark' ? 'light' : 'dark'); };

      initJqlGeneratorPage();
      initAutomationCalcPage();
      initOffboardChecklistPage();
      initSecretTesterPage();
      initRovoReadinessPage();
      initSandboxDemo();
    });
  }
})();
