/* DigiSol Creative Studio · Phase 4 renderer (r4.js)
   CS4.render(master, layout, lang, variant) -> [{label, el}] one native-size canvas per frame/page.
   Every text is real text; auto-fit shrinks then drops optional roles and records what it did. */
(function () {
  var LOGO = window.CS4_LOGO || '';
  var WA = '+237 653 954 542';
  var L = {
    problem: { en: 'The problem', fr: 'Le problème', pcm: 'The wahala' },
    plan: { en: 'The plan', fr: 'Le plan', pcm: 'The plan' },
    success: { en: 'What changes', fr: 'Ce qui change', pcm: 'Wetin go change' },
    guide: { en: 'How we help', fr: 'Comment nous aidons', pcm: 'How we go help' },
    proposal: { en: 'Proposal', fr: 'Proposition', pcm: 'Proposal' },
    certificate: { en: 'Certificate of handover', fr: 'Certificat de remise', pcm: 'Handover certificate' },
    challenge: { en: 'The challenge', fr: 'Le défi', pcm: 'The challenge' },
    approach: { en: 'Our approach', fr: 'Notre approche', pcm: 'Our approach' },
    results: { en: 'Results', fr: 'Résultats', pcm: 'Result' },
    next: { en: 'Your next step', fr: 'Votre prochaine étape', pcm: 'Your next step' },
    why: { en: 'Why it matters', fr: 'Pourquoi c’est important', pcm: 'Why e matter' },
    checklist: { en: 'The checklist', fr: 'La liste de contrôle', pcm: 'The checklist' },
    tag: { en: 'PHOTO PLACEHOLDER · NOT PUBLISHABLE', fr: 'PHOTO PROVISOIRE · NON PUBLIABLE', pcm: 'PHOTO PLACEHOLDER · NOT PUBLISHABLE' },
    prepared: { en: 'Prepared for [Client organisation]', fr: 'Préparé pour [Organisation cliente]', pcm: 'Prepared for [Client organisation]' },
    ref: { en: 'Reference [DSG-proposal number] · [Date]', fr: 'Référence [numéro de proposition DSG] · [Date]', pcm: 'Reference [DSG-proposal number] · [Date]' },
    conf: { en: 'Classification: Confidential', fr: 'Classification : Confidentiel', pcm: 'Classification: Confidential' },
    certname: { en: '[Recipient name]', fr: '[Nom du bénéficiaire]', pcm: '[Recipient name]' },
    certbody: { en: 'has received the handover of {o}, with training and the operating manual, on [date] at [site].', fr: 'a reçu la remise de {o}, avec la formation et le manuel d’exploitation, le [date] à [site].', pcm: 'don receive handover of {o}, with training and manual, on [date] for [site].' },
    sign1: { en: '[Name] · DigiSol project lead', fr: '[Nom] · Chef de projet DigiSol', pcm: '[Name] · DigiSol project lead' },
    sign2: { en: '[Name] · Client representative', fr: '[Nom] · Représentant du client', pcm: '[Name] · Client representative' },
    person: { en: '[Full name]', fr: '[Nom complet]', pcm: '[Full name]' },
    role: { en: '[Role], {u}', fr: '[Fonction], {u}', pcm: '[Role], {u}' },
    l3name: { en: '[Name, consent on file]', fr: '[Nom, consentement signé]', pcm: '[Name, consent dey]' },
    l3role: { en: '[Role] · [Organisation], [City]', fr: '[Fonction] · [Organisation], [Ville]', pcm: '[Role] · [Organisation], [City]' },
    unsub: { en: 'You receive this because you asked DigiSol for information. Unsubscribe: [link] · DigiSol Group, Bokwaongo, Buea, Cameroon', fr: 'Vous recevez ce message car vous avez demandé des informations à DigiSol. Désinscription : [lien] · DigiSol Group, Bokwaongo, Buea, Cameroun', pcm: 'You get this message because you ask DigiSol for information. Unsubscribe: [link] · DigiSol Group, Bokwaongo, Buea, Cameroon' },
    unsubK: { en: 'You receive this because you asked [Client brand] for information. Unsubscribe: [link] · [Client address]', fr: 'Vous recevez ce message car vous avez demandé des informations à [Marque cliente]. Désinscription : [lien] · [Adresse du client]', pcm: 'You get this message because you ask [Client brand] for information. Unsubscribe: [link] · [Client address]' },
    foot: { en: 'DigiSol Group · Bokwaongo, Buea, Cameroon · WhatsApp ' + WA, fr: 'DigiSol Group · Bokwaongo, Buea, Cameroun · WhatsApp ' + WA, pcm: 'DigiSol Group · Bokwaongo, Buea, Cameroon · WhatsApp ' + WA },
    footK: { en: '[Client brand] · [Client address] · WhatsApp [client number]', fr: '[Marque cliente] · [Adresse du client] · WhatsApp [numéro du client]', pcm: '[Client brand] · [Client address] · WhatsApp [client number]' },
    long: { en: '[Long copy: 120–200 words from the copy bank, approved by the unit lead]', fr: '[Texte long : 120 à 200 mots issus de la banque de textes, validés par le responsable]', pcm: '[Long copy: 120–200 words from the copy bank, approved by the unit lead]' },
    page: { en: 'Page', fr: 'Page', pcm: 'Page' },
    clientlogo: { en: '[CLIENT LOGO]', fr: '[LOGO CLIENT]', pcm: '[CLIENT LOGO]' },
    chk: { en: '[Checklist item {n}, approved by the {u} lead]', fr: '[Point {n} de la liste, validé par le responsable {u}]', pcm: '[Checklist item {n}, approved by the {u} lead]' }
  };
  var SHORTCTA = { en: 'WhatsApp us', fr: 'Écrivez-nous', pcm: 'WhatsApp we' };
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function df(s) { return esc(s).replace(/\[[^\]]+\]/g, function (m) { return '<span class="df">' + m + '</span>'; }); }
  function el(tag, cls, html, st) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; if (st) e.style.cssText = st; return e; }
  function px(v) { return Math.round(v * 100) / 100 + 'px'; }
  function pos(e, r) { e.style.left = px(r[0]); e.style.top = px(r[1]); e.style.width = px(r[2]); if (r[3] != null) e.style.height = px(r[3]); return e; }
  function font(e, size, lh) { e.style.fontSize = px(size); e.style.lineHeight = px(size * (lh || 1.18)); e.dataset.base = size; e.dataset.lh = lh || 1.18; return e; }

  function logoEl(h, kit, lang) {
    if (kit) { var w = h * 2.0, t = L.clientlogo[lang]; var k = el('span', 'cv-logo k-logo', '<svg viewBox="0 0 ' + w + ' ' + h + '" width="' + w + '" height="' + h + '" role="img" aria-label="' + t + '"><rect x="1.5" y="1.5" width="' + (w - 3) + '" height="' + (h - 3) + '" rx="' + h * .14 + '" fill="#fff" stroke="#7c2d12" stroke-width="2" stroke-dasharray="6 4"/><text x="' + w / 2 + '" y="' + h / 2 + '" text-anchor="middle" dominant-baseline="central" font-family="IBM Plex Mono,monospace" font-weight="600" font-size="' + h * .2 + '" fill="#7c2d12">' + t + '</text></svg>'); k.dataset.placeholder = 'client_logo'; return k; }
    var s = el('span', 'cv-logo', '<img alt="DigiSol Group" src="' + LOGO + '">');
    s.style.padding = px(h * .16) + ' ' + px(h * .22); s.style.borderRadius = px(h * .14); s.firstChild.style.height = px(h); return s;
  }
  function arcs(W, H, corner, S) {
    var c = { br: [W, H], tr: [W, 0], bl: [0, H], tl: [0, 0] }[corner], g = '';
    [[S, 'var(--u)', 1], [S * 1.5, '#32a2db', 1], [S * 2, '#70c7e9', .9]].forEach(function (a) { g += '<circle cx="' + c[0] + '" cy="' + c[1] + '" r="' + Math.round(a[0]) + '" fill="none" stroke="' + a[1] + '" stroke-width="' + Math.round(S * .2) + '" opacity="' + a[2] + '"/>'; });
    var d = el('div', null, '<svg class="cv-arc" viewBox="0 0 ' + W + ' ' + H + '" width="' + W + '" height="' + H + '" aria-hidden="true">' + g + '</svg>'); return d.firstChild;
  }
  function photo(r, shot, lang, fs, at) {
    var p = pos(el('div', 'ph'), r); p.dataset.slot = 'photo_main'; p.style.setProperty('--hs', px(Math.max(6, fs * .5)));
    var pl = el('div', 'ph-plate', '<b class="ph-tag">' + L.tag[lang] + '</b><span class="ph-shot">' + esc(shot) + '</span>');
    pl.style.fontSize = px(fs); pl.style.padding = px(fs * .5) + ' ' + px(fs * .7); pl.style.maxWidth = px(r[2] * .86);
    if (!at) { p.style.placeItems = 'end center'; p.style.paddingBottom = px(Math.max(8, r[3] * .07)); }
    if (at) { p.style.placeItems = 'start'; pl.style.position = 'absolute'; pl.style.left = px(at[0] - r[0]); pl.style.top = px(at[1] - r[1]); pl.style.maxWidth = px(at[2]); }
    p.appendChild(pl); return p;
  }
  function tr(o, lang) { return o == null ? null : (typeof o === 'string' ? o : o[lang]); }
  function fill(s, M, lang) { return s.replace('{o}', M.oname).replace('{u}', M.unit_name).replace('{n}', ''); }

  // ---------- role builders ----------
  function role(name, C, M, lang, sc, ctx) {
    var r = null, kit = M.kit;
    var head = function (txt, size, cls) { var e = el('div', 'r-h ' + (cls || ''), df(txt)); font(e, size, 1.12); e.dataset.fit = 'head'; return e; };
    if (name.indexOf('kicker:') === 0) { r = el('div', 'r-eye', esc(L[name.slice(7)][lang])); font(r, sc.eyebrow, 1.25); r.dataset.req = 1; return r; }
    if (name.indexOf('h:') === 0) { r = el('div', 'r-sh', esc(L[name.slice(2)][lang])); font(r, sc.cta * 1.15, 1.2); r.dataset.req = 1; return r; }
    switch (name) {
      case 'eyebrow': if (!C.eyebrow) return null; r = el('div', 'r-eye', df(C.eyebrow)); font(r, sc.eyebrow, 1.25); r.dataset.opt = 6; break;
      case 'headline': r = head(C.headline, sc.headline); r.dataset.req = 1; break;
      case 'oname': r = head(M.oname, sc.headline); r.dataset.req = 1; break;
      case 'oname_big': r = head(M.oname, sc.headline); r.dataset.req = 1; break;
      case 'pain_line': case 'pq_line': case 'win_line': case 'body':
        var txt = C[name]; if (!txt) return null;
        if (ctx.big === name) { r = head(txt, sc.headline); r.dataset.req = 1; }
        else if (name === 'body') { r = el('div', 'r-b', df(txt)); font(r, sc.body, 1.32); r.dataset.fit = 'body'; r.dataset.opt = 1; }
        else { r = el('div', 'r-b2', df(txt)); font(r, sc.body * 1.1, 1.3); r.dataset.fit = 'body'; r.dataset.opt = 2; }
        break;
      case 'event': case 'notice': if (!C[name]) return null; r = el('div', 'r-meta', df(C[name])); font(r, Math.max(sc.eyebrow, ctx.min), 1.3); r.dataset.req = 1; break;
      case 'terms': if (!C.terms) return null; r = el('div', 'r-terms', df(C.terms)); font(r, ctx.min, 1.3); r.dataset.req = 1; break;
      case 'proof': if (!C.proof) return null; r = el('div', 'r-proof', df(C.proof)); font(r, sc.body, 1.3); r.style.padding = px(sc.body * .5) + ' ' + px(sc.body * .7); r.dataset.opt = 3; r.dataset.fit = 'body'; break;
      case 'quote': if (!C.quote) return null; r = el('div', 'r-q'); var q = el('div', 'r-qt', df(C.quote)); font(q, sc.body * 1.15, 1.3); q.dataset.fit = 'body';
        var a = el('div', 'r-qa', df(C.attribution || '')); font(a, Math.max(sc.eyebrow, ctx.min), 1.3); r.appendChild(q); r.appendChild(a); r.dataset.req = 1; break;
      case 'tiers': if (!C.tiers) return null; r = el('div', 'r-tiers'); C.tiers.forEach(function (t, i) { var c = el('div', 'r-tier' + (i === 1 ? ' mid' : ''), df(t)); font(c, sc.step, 1.2); c.style.padding = px(sc.step * .5); c.dataset.fit = 'body'; r.appendChild(c); });
        r.style.gap = px(sc.step * .5); r.dataset.opt = 4; break;
      case 'steps': case 'steps_big': if (!C.steps) return null;
        var big = name === 'steps_big', fs = big ? sc.step * 1.35 : sc.step; r = el('ol', 'r-steps' + (big ? ' big' : ''));
        C.steps.forEach(function (s, i) { var li = el('li', null, '<b class="r-n">' + (i + 1) + '</b><span>' + df(s) + '</span>'); font(li, fs, 1.22); li.dataset.fit = big ? 'head' : 'body'; if (big) li.dataset.floor = Math.min(fs, ctx.min * 1.1); li.firstChild.style.width = li.firstChild.style.height = px(fs * 1.45); li.firstChild.style.fontSize = px(Math.max(fs * .9, ctx.min)); r.appendChild(li); });
        r.style.gap = px(fs * .6); if (big) r.dataset.req = 1; else r.dataset.opt = 5; r.dataset.cols = big ? 1 : 3; break;
      case 'checklist': r = el('ol', 'r-steps big'); for (var n = 1; n <= 6; n++) { var li2 = el('li', null, '<b class="r-n r-box"></b><span>' + df(L.chk[lang].replace('{n}', n).replace('{u}', M.unit_name)) + '</span>'); font(li2, sc.body, 1.3); li2.firstChild.style.width = li2.firstChild.style.height = px(sc.body * 1.3); r.appendChild(li2); }
        r.style.gap = px(sc.body * .9); r.dataset.cols = 1; r.dataset.req = 1; break;
      case 'cta': r = el('div', 'r-ctaw'); var b = el('span', 'r-cta', df(C.cta)); font(b, sc.cta, 1.2); b.style.padding = px(sc.cta * .55) + ' ' + px(sc.cta * 1.05); r.appendChild(b); r.dataset.req = 1; r.dataset.push = 1; break;
      case 'cta2': if (!C.cta2) return null; r = el('div', 'r-cta2', df(C.cta2) + ' →'); font(r, Math.max(sc.cta * .9, ctx.min), 1.25); r.dataset.opt = 7; break;
      case 'ctarow': r = el('div', 'r-row'); var b2 = el('span', 'r-cta', df(C.cta)); font(b2, sc.cta, 1.2); b2.style.padding = px(sc.cta * .55) + ' ' + px(sc.cta * 1.05);
        var w = el('span', 'r-wa', df(C.meta)); font(w, Math.max(sc.eyebrow, ctx.min), 1.25); r.appendChild(b2); r.appendChild(w); r.style.gap = px(sc.cta * .8); r.dataset.req = 1; r.dataset.push = 1; break;
      case 'longcopy': r = el('div', 'r-long', df(L.long[lang])); font(r, sc.body, 1.4); r.style.padding = px(sc.body); r.dataset.opt = 0; break;
      case 'meta': r = el('div', 'r-wa', df(C.meta)); font(r, Math.max(sc.eyebrow, ctx.min), 1.25); r.dataset.req = 1; break;
      case 'meta_big': r = el('div', 'r-wa big', df(C.meta)); font(r, sc.cta, 1.2); r.dataset.fit = 'body'; r.dataset.req = 1; r.dataset.push = 1; break;
      case 'subject': r = el('div', 'r-subj', df(C.subject || C.headline)); font(r, ctx.min, 1.35); r.dataset.req = 1; break;
      case 'person': r = el('div', 'r-person'); var p1 = el('div', 'r-h', df(L.person[lang])); font(p1, sc.headline, 1.15); var p2 = el('div', 'r-b', df(L.role[lang].replace('{u}', M.unit_name))); font(p2, sc.body, 1.3);
        var p3 = el('div', 'r-wa', kit ? df('WhatsApp [client number]') : 'WhatsApp ' + WA); font(p3, ctx.min, 1.3); r.appendChild(p1); r.appendChild(p2); r.appendChild(p3); r.dataset.req = 1; break;
      case 'proposal_meta': r = el('div', 'r-pm'); [L.prepared, L.ref, L.conf].forEach(function (x) { var d = el('div', 'r-meta', df(x[lang])); font(d, sc.body, 1.4); r.appendChild(d); }); r.dataset.req = 1; break;
      case 'cert_name': r = head(L.certname[lang], sc.headline); r.dataset.req = 1; break;
      case 'cert_body': r = el('div', 'r-b', df(L.certbody[lang].replace('{o}', M.oname))); font(r, sc.body, 1.4); r.dataset.req = 1; break;
      case 'cert_sign': r = el('div', 'r-sign'); [L.sign1, L.sign2].forEach(function (x) { var d = el('div', 'r-sg', df(x[lang])); font(d, sc.step, 1.3); r.appendChild(d); }); r.dataset.req = 1; r.dataset.push = 1; break;
      default: return null;
    }
    return r;
  }

  // ---------- auto-fit ----------
  function sizeOf(e) { return parseFloat(e.style.fontSize); }
  function setSize(e, s) { e.style.fontSize = px(s); e.style.lineHeight = px(s * parseFloat(e.dataset.lh || 1.2)); }
  function over(box) { return used(box) > box.clientHeight + 1 || box.scrollWidth > box.clientWidth + 1; }
  function used(box) { box.classList.add('measure'); var last = box.lastElementChild, u = last ? last.offsetTop + last.offsetHeight + parseFloat(getComputedStyle(box).paddingBottom || 0) : 0; box.classList.remove('measure'); return u; }
  function grow(box, ctx) {
    var heads = [].slice.call(box.querySelectorAll('[data-fit="head"]')), bodies = [].slice.call(box.querySelectorAll('[data-fit="body"]'));
    var g = 0, cap = ctx.growCap || 1.6;
    while (g++ < 40 && used(box) < box.clientHeight * .86) {
      var all = heads.concat(bodies).filter(function (e) { return sizeOf(e) < parseFloat(e.dataset.base) * (e.dataset.fit === 'head' ? cap : 1.3) - .01; });
      if (!all.length) break;
      all.forEach(function (e) { setSize(e, sizeOf(e) * 1.03); });
      if (over(box) || used(box) > box.clientHeight * .96) { all.forEach(function (e) { setSize(e, sizeOf(e) / 1.03); }); break; }
    }
  }
  function fit(box, ctx, log) {
    var fl = function (e) { return e.dataset.floor ? parseFloat(e.dataset.floor) : Math.min(ctx.headFloor, parseFloat(e.dataset.base)); };
    if (ctx.grow) grow(box, ctx);
    var heads = [].slice.call(box.querySelectorAll('[data-fit="head"]')), bodies = [].slice.call(box.querySelectorAll('[data-fit="body"]'));
    var guard = 0;
    // steps: try 3 columns, fall back to rows when a column is too narrow
    [].forEach.call(box.querySelectorAll('ol.r-steps'), function (ol) { if (ol.dataset.cols === '3') { var fs = parseFloat(ol.firstChild.style.fontSize); if (box.clientWidth / 3 < fs * 8) ol.classList.add('rows'); else ol.classList.add('cols'); } });
    while (over(box) && guard++ < 400) {
      var h = heads.find(function (e) { return sizeOf(e) > fl(e) + .01; });
      if (h) { setSize(h, Math.max(fl(h), sizeOf(h) * .95)); continue; }
      var b = bodies.find(function (e) { return sizeOf(e) > ctx.min * 1.08 + .01; });
      if (b) { bodies.forEach(function (e) { setSize(e, Math.max(ctx.min, sizeOf(e) * .95)); }); continue; }
      var opt = [].slice.call(box.querySelectorAll(':scope>[data-opt]')).sort(function (a, c) { return a.dataset.opt - c.dataset.opt; })[0];
      if (opt) { log.push('dropped ' + opt.className.split(' ')[0].replace('r-', '')); opt.remove(); bodies = [].slice.call(box.querySelectorAll('[data-fit="body"]')); continue; }
      break;
    }
    heads.forEach(function (e) { if (sizeOf(e) < parseFloat(e.dataset.base) - .01) log.push('headline ' + Math.round(parseFloat(e.dataset.base)) + '→' + Math.round(sizeOf(e) * 10) / 10 + 'px'); });
    if (over(box)) log.push('OVERFLOW');
  }

  // ---------- frame builders ----------
  function canvasEl(M, fmt, fr, lang, v) {
    var W = fr.W || fmt.W, H = fr.H || fmt.H, fam = fr.fam || fmt.fam;
    var cv = el('div', 'cv u-' + M.unitc + ' k-' + fr.kind + ' f-' + fam + (M.kit ? ' kit' : ''));
    var vv = M.kit ? (v === 'navy' || v === 'kit-dark' ? 'kit-dark' : 'kit-light') : v; if (fr.surface === 'navy') vv = M.kit ? 'kit-dark' : 'navy';
    cv.dataset.v = vv; cv.dataset.lang = lang; cv.lang = lang; cv.dataset.fam = fam; cv.dataset.min = fr.min || fmt.min; cv.dataset.k = fr.k || fmt.k;
    cv.dataset.safe = JSON.stringify(fr.safe || fmt.safe); cv.style.width = px(W); cv.style.height = px(H);
    if (fr.surface === 'panel') cv.classList.add('s-panel');
    return { cv: cv, W: W, H: H };
  }
  function buildBox(cv, rect, roles, C, M, lang, sc, ctx, log) {
    var box = pos(el('div', 'bx'), rect); box.style.gap = px(ctx.gap); box.style.paddingTop = box.style.paddingBottom = px(Math.max(2, sc.headline * .07)); cv.appendChild(box);
    roles.forEach(function (n) { var r = role(n, C, M, lang, sc, ctx); if (r) { if (r.dataset.push && ctx.push) r.style.marginTop = 'auto'; box.appendChild(r); } });
    return box;
  }
  function frame(host, M, fmt, fr, lang, v, C) {
    var o = canvasEl(M, fmt, fr, lang, v), cv = o.cv; host.appendChild(cv); var W = o.W, H = o.H, log = [];
    var min = parseFloat(cv.dataset.min), sc = fmt.scale;
    if (fr.W && fr.W !== fmt.W) { var f = fr.W / fmt.W; sc = {}; for (var k in fmt.scale) sc[k] = fmt.scale[k] * (fr.fam === 'landscape-video' ? .92 : f); }
    var fam = fr.fam || fmt.fam; var sc0 = sc; sc = {}; for (var kk in sc0) sc[kk] = kk === 'headline' ? sc0[kk] : Math.max(sc0[kk], min);
    var headFloor = fr.min_head || (fam === 'display' ? 18 : Math.max(min * 1.25, sc.headline * .58));
    var ctx = { push: ['doc', 'doc-cover'].indexOf(fr.kind) < 0, grow: ['cover', 'doc', 'slide', 'end', 'doc-cover', 'card-back'].indexOf(fr.kind) >= 0, min: min, headFloor: Math.min(headFloor, sc.headline), gap: Math.max(sc.body * .55, 4), big: fr.big };
    var phfs = Math.max(fam === 'display' ? 7 : 9, Math.min(min * .8, W * .026));
    if (fr.photo) cv.appendChild(photo(fr.photo, M.shot, lang, phfs, fr.plate_at || (fr.kind.indexOf('v-') === 0 || fr.kind === 'lower-third' ? plateAt(fr, W, H) : null)));
    if (fr.band) { var bd = el('div', 'band'); pos(bd, [0, 0, W, fr.band]); cv.appendChild(bd); }
    if (fr.arcs) cv.appendChild(arcs(W, H, fr.arcs[0], fr.arcs[1]));
    if (fr.kind === 'display') return displayFrame(cv, M, fmt, fr, lang, C, sc, ctx, log);
    if (fr.kind === 'email') return emailFrame(cv, M, fmt, fr, lang, C, sc, ctx, log);
    if (fr.kind === 'lower-third') { var pl = pos(el('div', 'l3'), fr.plate.slice(0, 3)); var nm = el('b', null, df(L.l3name[lang])); font(nm, min * 1.4, 1.15); var rl = el('span', null, df(L.l3role[lang])); font(rl, min, 1.25);
      pl.style.borderLeftWidth = px(min * .4); pl.style.padding = px(min * .45) + ' ' + px(min * .8); pl.appendChild(nm); pl.appendChild(rl); cv.appendChild(pl); return done(cv, log); }
    // logo (slides and pages get one automatically)
    var lg = fr.logo;
    if (!lg && (fr.kind === 'slide')) { var s0 = (fr.safe || fmt.safe)[0]; lg = [s0[0], s0[1], Math.round(Math.min(64, W * .052))]; }
    if (lg) { var le = logoEl(lg[2], M.kit, lang); le.style.position = 'absolute'; le.style.left = px(lg[0]); le.style.top = px(lg[1]); cv.appendChild(le); }
    if (fr.num) { var nb = el('div', 'r-num', String(fr.num).padStart(2, '0')); font(nb, Math.max(min, sc.eyebrow), 1); var s1 = (fr.safe || fmt.safe)[0]; nb.style.right = px(W - s1[0] - s1[2]); nb.style.top = px(s1[1] + 8); cv.appendChild(nb); }
    var rect = fr.box;
    if (fr.kind === 'v-hook' || fr.kind === 'v-plan') { var bx = buildBox(cv, rect, fr.roles, C, M, lang, sc, ctx, log); bx.classList.add('panel'); bx.style.padding = px(sc.body * .7); bx.style.height = 'auto'; bx.style.maxHeight = px(rect[3]);
      fit(bx, ctx, log); if (fr.caption) cv.appendChild(caption(fr.caption, C, lang, sc, min, fr.kind)); return done(cv, log); }
    var box = buildBox(cv, rect, fr.roles, C, M, lang, sc, ctx, log), lb = [];
    fit(box, ctx, lb);
    var hh = box.querySelector('.r-h'), cands = [C.win_line, C.pq_line, M.oname].filter(function (x) { return x && hh && x.length < hh.textContent.length; }), ci = 0;
    if (hh && fr.roles.indexOf('headline') >= 0) while (lb.indexOf('OVERFLOW') >= 0 && ci < cands.length) { box.remove(); box = buildBox(cv, rect, fr.roles, Object.assign({}, C, { headline: cands[ci++] }), M, lang, sc, ctx, log); lb = ['short headline #' + ci]; fit(box, ctx, lb); }
    log.push.apply(log, lb);
    if (fr.box2) { var b2 = buildBox(cv, fr.box2, fr.roles2, C, M, lang, sc, ctx, log); fit(b2, ctx, log); }
    if (fmt.fam === 'document' && fr.kind === 'doc' && fmt.W === 794) { var ft = el('div', 'docfoot', df(M.kit ? L.footK[lang] : L.foot[lang]) + ' · ' + L.page[lang] + ' ' + (fr._i + 1)); font(ft, min, 1.3); pos(ft, [68, H - 68 - 30, W - 136, 30]); cv.appendChild(ft); }
    return done(cv, log);
  }
  function plateAt(fr, W, H) { // place the placeholder label where no text goes
    if (W === 1080 && H === 1920) return [120, 1290, 780];
    if (W === 1920 && H === 1080) return fr.kind === 'lower-third' ? [96, 90, 900] : [1260, 120, 560];
    if (W === 1080 && H === 1080) return [72, 556, 936];
    return null;
  }
  function caption(r, C, lang, sc, min, kind) {
    var txt = kind === 'v-hook' ? (C.pq_line || C.headline) : (C.cta || '');
    var c = pos(el('div', 'vcap', df(txt)), [r[0], r[1], r[2]]); font(c, Math.max(min * 1.2, sc.body * 1.15), 1.28); c.style.padding = px(min * .35) + ' ' + px(min * .6); return c;
  }
  function displayFrame(cv, M, fmt, fr, lang, C, sc, ctx, log) {
    var lg = logoEl(fr.logo[2], M.kit, lang); lg.style.position = 'absolute'; lg.style.left = px(fr.logo[0]); lg.style.top = px(fr.logo[1]); if (!M.kit) { lg.firstChild.style.height = px(fr.logo[2] - 4); lg.style.padding = '2px 3px'; } cv.appendChild(lg);
    var box = pos(el('div', 'bx'), fr.box); var h = el('div', 'r-h', df(C.headline)); font(h, sc.headline, 1.12); h.dataset.fit = 'head'; box.appendChild(h); cv.appendChild(box);
    var cb = pos(el('div', 'bx ctab'), fr.cta); var b = el('span', 'r-cta', df(C.cta)); font(b, sc.cta, 1.15); b.style.padding = px(sc.cta * .35) + ' ' + px(sc.cta * .6); b.dataset.fit = 'body'; cb.appendChild(b); cv.appendChild(cb);
    var cands = [C.headline, C.win_line, C.pq_line, M.oname].filter(Boolean), ci = 0, lg2 = [];
    fit(box, ctx, lg2);
    while (lg2.indexOf('OVERFLOW') >= 0 && ++ci < cands.length) { h.innerHTML = df(cands[ci]); setSize(h, sc.headline); lg2 = []; fit(box, ctx, lg2); }
    if (ci) log.push('short headline #' + ci); log.push.apply(log, lg2);
    var lc = []; fit(cb, { min: ctx.min, headFloor: 99, gap: 0 }, lc);
    if (lc.indexOf('OVERFLOW') >= 0) { b.innerHTML = df(SHORTCTA[lang]); setSize(b, sc.cta); lc = ['short CTA']; fit(cb, { min: ctx.min, headFloor: 99, gap: 0 }, lc); }
    log.push.apply(log, lc); return done(cv, log);
  }
  function emailFrame(cv, M, fmt, fr, lang, C, sc, ctx, log) {
    var W = fmt.W, y = 0, min = ctx.min;
    var subj = el('div', 'e-subj', df(C.subject || C.headline)); font(subj, min, 1.35); pos(subj, [0, 0, W]); cv.appendChild(subj);
    var hd = el('div', 'e-head'); pos(hd, [0, 48, W, 170]); hd.appendChild(photo([0, 0, W, 170], M.shot, lang, 11)); var lg = logoEl(36, M.kit, lang); lg.style.position = 'absolute'; lg.style.left = '24px'; lg.style.top = '20px'; hd.appendChild(lg); cv.appendChild(hd);
    var body = pos(el('div', 'bx e-body'), [24, 242, W - 48, 600]); cv.appendChild(body); ctx.push = false;
    fr.roles.filter(function (r) { return r !== 'subject'; }).forEach(function (n) { var r = role(n, C, M, lang, sc, ctx); if (r) body.appendChild(r); });
    body.style.gap = '14px'; fit(body, ctx, log); body.style.height = 'auto'; var bh = Math.min(600, body.offsetHeight); body.style.height = px(bh);
    var ft = el('div', 'e-foot', df(M.kit ? L.unsubK[lang] : L.unsub[lang])); font(ft, min, 1.4); pos(ft, [24, 242 + bh + 20, W - 48]); cv.appendChild(ft);
    var H2 = Math.ceil(242 + bh + 20 + ft.offsetHeight + 20); cv.style.height = px(H2); cv.dataset.safe = JSON.stringify([[24, 0, W - 48, H2]]);
    return done(cv, log);
  }
  function done(cv, log) { cv.dataset.log = log.join('; '); return cv; }

  window.CS4 = { L: L,
    build: function (host, M, fmt, fi, lang, v) { var fr = fmt.frames[fi]; fr._i = fi; return frame(host, M, fmt, fr, lang, v, M.content[lang]); } };
})();
