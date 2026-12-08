/* INTO 유학 — 여권 자동 확인
 * 여권 사진 아래쪽 기계판독영역(MRZ, '<<<'가 있는 두 줄)을 브라우저 안에서 읽어
 * 신청서에 적은 영문 이름·생년월일·성별·여권번호·만료일과 맞는지 확인합니다.
 * 사진은 외부로 보내지 않습니다 (글자 인식 프로그램만 CDN에서 받아 브라우저에서 실행).
 * 검증 숫자(check digit)가 맞을 때만 '읽음'으로 인정하므로, 잘못 읽은 값으로 경고하지 않습니다.
 */
(function(){
  const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';
  const LANG = 'https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int';
  let tessP = null, workerP = null;
  function loadTess(){
    if (window.Tesseract) return Promise.resolve();
    if (!tessP) tessP = new Promise((ok, no) => { const s = document.createElement('script'); s.src = TESS; s.onload = ok; s.onerror = () => { tessP = null; no(new Error('ocr')); }; document.head.appendChild(s); });
    return tessP;
  }
  async function worker(){
    await loadTess();
    if (!workerP) workerP = (async () => {
      const w = await window.Tesseract.createWorker('eng', 1, { langPath: LANG });
      await w.setParameters({ tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<', tessedit_pageseg_mode: '6', preserve_interword_spaces: '0' });
      return w;
    })().catch(e => { workerP = null; throw e; });
    return workerP;
  }

  /* ---- MRZ (TD3: 여권 2줄 × 44자) ---- */
  const val = c => c === '<' ? 0 : /\d/.test(c) ? +c : c.charCodeAt(0) - 55;
  const check = s => { const w = [7, 3, 1]; let t = 0; for (let i = 0; i < s.length; i++) t += val(s[i]) * w[i % 3]; return String(t % 10); };
  const DIG = { O: '0', Q: '0', D: '0', U: '0', I: '1', L: '1', T: '1', Z: '2', S: '5', B: '8', G: '6', A: '4' };
  const toDig = s => s.replace(/[^0-9]/g, c => DIG[c] || c);
  const fit = (l, n) => (l + '<'.repeat(n)).slice(0, n);
  function ymd(s, future){
    if (!/^\d{6}$/.test(s)) return null;
    const yy = +s.slice(0, 2), mm = +s.slice(2, 4), dd = +s.slice(4, 6);
    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) return null;
    const cy = new Date().getFullYear() % 100;
    const y = future ? 2000 + yy : (yy > cy ? 1900 + yy : 2000 + yy);
    return y + '-' + String(mm).padStart(2, '0') + '-' + String(dd).padStart(2, '0');
  }
  function parse2(l1, l2){
    l1 = fit(l1, 44); l2 = fit(l2, 44);
    if (l1[0] !== 'P') return null;
    // 여권번호: 그대로, 또는 첫 글자 뒤를 숫자로 바꿔 검증
    let num = null;
    for (const cand of [l2.slice(0, 9), l2[0] + toDig(l2.slice(1, 9)), l2.slice(0, 4) + l2[4] + toDig(l2.slice(5, 9)), l2[0] + toDig(l2.slice(1, 4)) + l2[4] + toDig(l2.slice(5, 9))]) {
      if (check(cand) === toDig(l2[9])) { num = cand; break; }
    }
    const b = toDig(l2.slice(13, 19)), e = toDig(l2.slice(21, 27));
    if (!num || check(b) !== toDig(l2[19]) || check(e) !== toDig(l2[27])) return null;
    const birth = ymd(b, false), expiry = ymd(e, true);
    if (!birth || !expiry) return null;
    const name = l1.slice(5);
    const i = name.indexOf('<<');
    // 이름 칸: '<<' 앞까지가 성, 다음 '<<' 앞까지가 이름. '<'를 K·C·L·E로 잘못 읽은 꼬리 글자는 버림
    const tidy = t => { const k = t.split('<').filter(Boolean); while (k.length > 1 && /^[KCLE]{1,2}$/.test(k[k.length - 1])) k.pop(); return k.join(' '); };
    const sur = tidy(i < 0 ? name : name.slice(0, i));
    const rest = i < 0 ? '' : name.slice(i + 2).replace(/^<+/, '');
    const j = rest.indexOf('<<');
    const giv = tidy(j < 0 ? rest : rest.slice(0, j));
    const sx = l2[20] === 'M' ? 'M' : l2[20] === 'F' ? 'F' : '';
    return { surname: sur, given: giv, number: num.replace(/</g, ''), nat: l2.slice(10, 13).replace(/</g, ''), issuer: l1.slice(2, 5).replace(/</g, ''), birth, sex: sx, expiry };
  }
  function findMRZ(text){
    const ls = String(text || '').toUpperCase().split(/\n+/).map(l => l.replace(/[^A-Z0-9<]/g, '')).filter(l => l.length >= 28);
    for (let i = 0; i < ls.length - 1; i++) {
      const a = ls[i].indexOf('P<') >= 0 ? ls[i].slice(ls[i].indexOf('P<')) : ls[i];
      for (const b of [ls[i + 1], ls[i + 2]].filter(Boolean)) { const r = parse2(a, b); if (r) return r; }
    }
    return null;
  }

  /* ---- 이미지 → 글자 ---- */
  function loadImg(src){
    return new Promise((ok, no) => {
      const img = new Image();
      img.onload = () => ok(img); img.onerror = () => no(new Error('img'));
      img.src = typeof src === 'string' ? src : URL.createObjectURL(src);
    });
  }
  // 회전·자르기·흑백·확대
  function region(img, rot, y0, y1){
    const W = img.naturalWidth, H = img.naturalHeight;
    const rw = rot % 180 ? H : W, rh = rot % 180 ? W : H;
    const full = document.createElement('canvas'); full.width = rw; full.height = rh;
    const g = full.getContext('2d'); g.translate(rw / 2, rh / 2); g.rotate(rot * Math.PI / 180); g.drawImage(img, -W / 2, -H / 2);
    const sy = Math.round(rh * y0), sh = Math.round(rh * (y1 - y0));
    const scale = Math.min(3, Math.max(1, 1800 / rw));
    const c = document.createElement('canvas'); c.width = Math.round(rw * scale); c.height = Math.round(sh * scale);
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(full, 0, sy, rw, sh, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    let sum = 0; for (let i = 0; i < p.length; i += 4) { const v = p[i] * .299 + p[i + 1] * .587 + p[i + 2] * .114; p[i] = v; sum += v; }
    const mean = sum / (p.length / 4);
    for (let i = 0; i < p.length; i += 4) { const v = Math.max(0, Math.min(255, (p[i] - mean) * 1.6 + 150)); p[i] = p[i + 1] = p[i + 2] = v; }
    x.putImageData(d, 0, 0);
    return c;
  }
  async function read(src){
    const img = await loadImg(src);
    const w = await worker();
    const tries = [[0, .55, 1], [0, 0, 1], [180, .55, 1], [90, .55, 1], [270, .55, 1]];
    for (const [rot, y0, y1] of tries) {
      const { data } = await w.recognize(region(img, rot, y0, y1));
      const r = findMRZ(data && data.text);
      if (r) return r;
    }
    return null;
  }

  /* ---- 비교 ---- */
  const key = s => String(s || '').toUpperCase().replace(/[^A-Z]/g, '');
  // 여권 쪽 끝에 붙은 '<' 오인식(K·C·L·E)은 허용
  const nameEq = (entered, mrz) => { const a = key(entered), b = key(mrz); if (!a) return true; if (a === b) return true; return b.startsWith(a) && /^[KCLE]*$/.test(b.slice(a.length)); };
  const SEX = { 'M': '남자', 'F': '여자' };
  const kdate = d => d ? d.replace(/-/g, '.') : '';
  // spec: [{label, sel, kind:'fullname'|'surname'|'given'|'birth'|'sex'|'number'|'expiry'}]
  function compare(r, spec, root){
    const out = [];
    for (const f of spec) {
      const el = (root || document).querySelector(f.sel); if (!el) continue;
      let entered, pass, ok, fix;
      if (f.kind === 'sex') {
        const c = (root || document).querySelector(f.sel + ':checked'); entered = c ? c.value : '';
        pass = SEX[r.sex] || ''; ok = !pass || !entered || entered === pass; fix = pass;
      } else {
        entered = (el.value || '').trim();
        if (f.kind === 'fullname') { pass = (r.surname + ' ' + r.given).trim(); ok = !entered || nameEq(entered, r.surname + r.given) || nameEq(entered, r.given + r.surname); }
        else if (f.kind === 'surname') { pass = r.surname; ok = !entered || nameEq(entered, r.surname); }
        else if (f.kind === 'given') { pass = r.given; ok = !entered || nameEq(entered, r.given); }
        else if (f.kind === 'number') { pass = r.number; ok = !entered || entered.toUpperCase().replace(/[^A-Z0-9]/g, '') === r.number; }
        else if (f.kind === 'birth') { pass = r.birth; ok = !entered || entered === r.birth; }
        else if (f.kind === 'expiry') { pass = r.expiry; ok = !entered || entered === r.expiry; }
        fix = pass;
      }
      if (!ok || (!entered && pass)) out.push({ label: f.label, sel: f.sel, kind: f.kind, entered, passport: pass, empty: !entered, fix });
    }
    return out;
  }
  function applyFix(d, root){
    const R = root || document;
    if (d.kind === 'sex') { const r = R.querySelector(d.sel + '[value="' + d.fix + '"]'); if (r) { r.checked = true; r.dispatchEvent(new Event('change', { bubbles: true })); } return; }
    const el = R.querySelector(d.sel); if (!el) return;
    el.value = d.fix; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  const show = (label, v, kind) => (kind === 'birth' || kind === 'expiry') ? kdate(v) : v;

  /* ---- 신청서 화면에 붙이기 ---- */
  // opts: {drop: '.drop[data-files=passport]', box: '#pcheck', spec: [...]}
  function attach(opts){
    const F = window.INTOFORM, esc = F.esc;
    const R = opts.root || document;
    const drop = R.querySelector(opts.drop), box = R.querySelector(opts.box), form = drop.closest('form');
    const st = { status: 'idle', mrz: null, diffs: [], seq: 0, filled: [] };
    const paint = () => {
      if (st.status === 'idle') { box.innerHTML = ''; box.className = 'pcheck'; return; }
      if (st.status === 'reading') { box.className = 'pcheck'; box.innerHTML = '🔎 여권을 읽고 있어요… (10초 정도 걸려요)'; return; }
      if (st.status === 'none') { box.className = 'pcheck'; box.innerHTML = 'PDF 파일은 자동 확인을 하지 않아요. 담당 선생님이 직접 확인합니다.'; return; }
      if (st.status === 'unread') { box.className = 'pcheck'; box.innerHTML = '여권 아래쪽 글자(＜＜＜가 있는 두 줄)를 자동으로 읽지 못했어요. 사진이 흐리거나 잘렸을 수 있어요.<br>그대로 제출하셔도 담당 선생님이 직접 확인합니다. 더 선명한 사진으로 바꾸시면 바로 다시 확인해요.'; return; }
      st.diffs = compare(st.mrz, opts.spec, R);
      const bad = st.diffs.filter(d => !d.empty);
      if (!st.diffs.length) { box.className = 'pcheck ok'; box.innerHTML = st.filled.length ? '✅ 여권을 읽어 <b>' + esc(st.filled.join(' · ')) + '</b> 칸을 채웠어요. 맞는지 한 번만 확인해 주세요.' : '✅ 여권 정보와 입력하신 내용이 일치합니다.'; return; }
      box.className = 'pcheck' + (bad.length ? ' bad' : '');
      box.innerHTML = (bad.length ? '<b>⚠️ 여권과 다르게 적힌 곳이 있어요</b><br><small>항공권·ESTA는 여권과 한 글자라도 다르면 문제가 생길 수 있어요.</small>' : '<b>여권에서 읽은 정보로 빈 칸을 채울 수 있어요</b>')
        + '<table>' + st.diffs.map((d, i) => '<tr><td>' + esc(d.label) + '</td><td>' + (d.empty ? '<i>(비어 있음)</i>' : esc(show(d.label, d.entered, d.kind))) + '</td><td>여권: <b>' + esc(show(d.label, d.passport, d.kind)) + '</b></td><td><button type="button" data-pfix="' + i + '">여권대로</button></td></tr>').join('') + '</table>'
        + (st.diffs.length > 1 ? '<button type="button" class="pall" data-pfix="all">모두 여권대로 고치기</button>' : '');
    };
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-pfix]'); if (!b) return;
      const list = b.dataset.pfix === 'all' ? st.diffs : [st.diffs[+b.dataset.pfix]];
      list.forEach(d => d && applyFix(d, R)); paint();
    });
    const fields = opts.spec.map(f => f.sel).join(',');
    form.addEventListener('input', e => { if (st.mrz && R.contains(e.target) && e.target.matches(fields)) paint(); });
    form.addEventListener('change', e => { if (st.mrz && R.contains(e.target) && e.target.matches(fields)) paint(); });
    drop.addEventListener('fileschange', async e => {
      const files = (e.detail && e.detail.files) || [];
      const imgs = files.filter(f => /^image\/(png|jpe?g|webp)$/i.test(f.type));
      const my = ++st.seq;
      if (!files.length) { st.status = 'idle'; st.mrz = null; return paint(); }
      if (!imgs.length) { st.status = files.some(f => /pdf/i.test(f.type)) ? 'none' : 'unread'; st.mrz = null; return paint(); }
      if (st.mrz) return paint();
      st.status = 'reading'; paint();
      let r = null;
      for (const f of imgs) { try { r = await read(f); } catch (x) { r = null; } if (r || my !== st.seq) break; }
      if (my !== st.seq) return;
      st.mrz = r; st.status = r ? 'ok' : 'unread'; st.filled = [];
      if (r && opts.autofill) compare(r, opts.spec, R).filter(d => d.empty).forEach(d => { applyFix(d, R); st.filled.push(d.label); });
      paint(); if (r && opts.onRead) opts.onRead(r);
    });
    return {
      // 제출할 때 저장할 결과
      result(){
        if (st.status === 'ok') { const diffs = compare(st.mrz, opts.spec, R); const bad = diffs.filter(d => !d.empty);
          return { status: bad.length ? 'mismatch' : 'match', diffs: bad.map(d => ({ label: d.label, kind: d.kind, entered: d.entered, passport: d.passport })), mrz: st.mrz, at: new Date().toISOString() }; }
        return { status: st.status === 'none' ? 'pdf' : st.status === 'reading' ? 'reading' : 'unread', at: new Date().toISOString() };
      },
      busy: () => st.status === 'reading'
    };
  }

  window.INTOPASS = { read, findMRZ, parse2, compare, attach, nameEq };
})();
