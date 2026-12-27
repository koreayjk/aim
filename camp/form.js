/* INTO 유학 — 온라인 신청서 공통 스크립트 */
(function(){
  const SUPABASE_URL = "https://lnrugwschlcesaaertgc.supabase.co";
  const SUPABASE_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxucnVnd3NjaGxjZXNhYWVydGdjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODA0ODczNzgsImV4cCI6MjA5NjA2MzM3OH0.JTpEUF2TO2NcuS1ak04hqd2IYfZ2bYn40L3EaLIwVGw";
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { db: { schema: 'aim' }, auth: { persistSession: false } });
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const MAX = 10 * 1024 * 1024;
  const OK_TYPES = /^(image\/(png|jpe?g|webp|heic|heif)|application\/pdf)$/i;

  /* 파일 선택 박스: <label class="drop" data-files="key" data-max="5"> */
  const picked = {};
  function initDrops(){
    $$('.drop[data-files]').forEach(drop => {
      if (drop.dataset.ready) return; drop.dataset.ready = '1';
      const key = drop.dataset.files, max = +drop.dataset.max || 5, inputs = $$('input[type=file]', drop);
      const list = document.createElement('ul'); list.className = 'files'; drop.after(list);
      picked[key] = [];
      const paint = () => {
        list.innerHTML = picked[key].map((f, i) => '<li>' + (/^image\/(png|jpe?g|webp|gif)$/i.test(f.type) ? '<img class="thumb" alt="" src="' + URL.createObjectURL(f) + '">' : '') + '<span>📎 ' + esc(f.name) + '</span><small>' + (f.size / 1048576).toFixed(1) + 'MB</small><button type="button" data-i="' + i + '" aria-label="삭제">✕</button></li>').join('');
        drop.dispatchEvent(new CustomEvent('fileschange', { detail: { key, files: picked[key].slice() } }));
      };
      list.addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (!b) return; picked[key].splice(+b.dataset.i, 1); paint(); });
      inputs.forEach(inp => inp.addEventListener('change', () => {
        const msg = [];
        for (const f of inp.files) {
          if (picked[key].length >= max) { msg.push('최대 ' + max + '개까지 올릴 수 있습니다.'); break; }
          const t = f.type || (/\.(heic|heif)$/i.test(f.name) ? 'image/heic' : '');
          if (!OK_TYPES.test(t)) { msg.push(f.name + ': 사진(JPG·PNG·HEIC) 또는 PDF만 올릴 수 있습니다.'); continue; }
          if (f.size > MAX) { msg.push(f.name + ': 10MB 이하 파일만 올릴 수 있습니다.'); continue; }
          picked[key].push(f);
        }
        inp.value = ''; paint();
        const f = drop.closest('.f'); const er = f && $('.err', f); if (er) er.textContent = msg.join(' ');
      }));
    });
  }

  async function upload(folder, key){
    const out = [];
    const dir = folder + '/' + (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2));
    for (const [i, f] of (picked[key] || []).entries()) {
      const ext = ((f.name.match(/\.([a-z0-9]{2,5})$/i) || [])[1] || 'jpg').toLowerCase();
      const path = dir + '/' + key + '-' + (i + 1) + '.' + ext;
      const { error } = await sb.storage.from('into-docs').upload(path, f, { contentType: f.type || 'image/heic', upsert: false });
      if (error) throw new Error('파일을 올리지 못했습니다 (' + f.name + '). 잠시 후 다시 시도해 주세요.');
      out.push({ path, name: f.name.slice(0, 120), size: f.size, type: f.type || '', key });
    }
    return out;
  }

  /* 필수 항목 확인: .f[data-req] 안의 input/select/textarea, 라디오·체크박스 그룹, 파일 */
  function validate(form){
    let first = null;
    $$('.f', form).forEach(f => { f.classList.remove('bad'); const er = $('.err', f); if (er && !er.dataset.keep) er.textContent = ''; });
    $$('.f[data-req]', form).forEach(f => {
      if (f.closest('.hide')) return;
      let ok = true, msg = '꼭 적어 주세요.';
      const files = $('.drop[data-files]', f);
      const boxes = $$('input[type=radio],input[type=checkbox]', f);
      if (files) { ok = (picked[files.dataset.files] || []).length > 0; msg = '파일을 올려 주세요.'; }
      else if (boxes.length) { ok = boxes.some(b => b.checked); msg = boxes[0].type === 'radio' ? '골라 주세요.' : '하나 이상 골라 주세요.'; }
      else {
        const el = $('input,select,textarea', f); const v = (el.value || '').trim();
        ok = v !== '';
        if (!ok && el.type === 'hidden') msg = '서명해 주세요.';
        if (ok && el.dataset.pat) { ok = new RegExp(el.dataset.pat).test(v); msg = el.dataset.patMsg || '형식을 확인해 주세요.'; }
      }
      if (!ok) { f.classList.add('bad'); let er = $('.err', f); if (!er) { er = document.createElement('p'); er.className = 'err'; f.appendChild(er); } er.textContent = msg; if (!first) first = f; }
    });
    if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return !first;
  }

  function collect(form){
    const d = {};
    $$('input,select,textarea', form).forEach(el => {
      if (!el.name || el.name === 'website' || el.type === 'file') return;
      if (el.type === 'checkbox') {
        if (el.dataset.multi != null) { (d[el.name] = d[el.name] || []); if (el.checked) d[el.name].push(el.value); }
        else d[el.name] = el.checked;
      } else if (el.type === 'radio') { if (el.checked) d[el.name] = el.value; else if (!(el.name in d)) d[el.name] = ''; }
      else d[el.name] = (el.value || '').trim();
    });
    return d;
  }

  async function submit(kind, data, files, token){
    const hp = ($('input[name=website]') || {}).value || '';
    const { data: r, error } = await sb.rpc('into_apply', { p_kind: kind, p_data: data, p_files: files, p_token: token || null, p_hp: hp });
    if (error) throw new Error(error.message || '제출하지 못했습니다. 잠시 후 다시 시도해 주세요.');
    return r || {};
  }

  /* 숫자만 (전화번호) */
  function digitsOnly(){ $$('input[data-digits]').forEach(el => el.addEventListener('input', () => { const v = el.value.replace(/[^\d-]/g, ''); if (v !== el.value) el.value = v; })); }
  /* 영문만 (대문자 변환) */
  function upperEn(){ $$('input[data-en]').forEach(el => el.addEventListener('blur', () => { el.value = el.value.toUpperCase().replace(/\s+/g, ' ').trim(); })); }

  /* 단계별 진행: <section class="step" data-title="학생"> … 각 단계 안에 [data-nav=next|back] 버튼 */
  function stepper(form, opts){
    opts = opts || {};
    const steps = $$('.step', form), bar = opts.bar && $(opts.bar);
    let cur = 0, reached = 0;
    const skipped = i => !!(opts.skip && opts.skip(i, steps[i]));
    const paintBar = () => {
      if (!bar) return;
      let no = 0;
      bar.innerHTML = steps.map((s, i) => { if (skipped(i)) return ''; no++; return '<button type="button" data-go="' + i + '" class="' + (i === cur ? 'on' : i < cur || i <= reached ? 'done' : '') + '"' + (i > reached ? ' disabled' : '') + ' aria-label="' + no + '단계 ' + esc(s.dataset.title) + '"' + (i === cur ? ' aria-current="step"' : '') + '><small>0' + no + '</small>' + esc(s.dataset.title) + '</button>'; }).join('');
    };
    const step = (from, dir) => { let j = from + dir; while (j > 0 && j < steps.length - 1 && skipped(j)) j += dir; return j; };
    const show = (i, quiet) => {
      cur = Math.max(0, Math.min(steps.length - 1, i)); reached = Math.max(reached, cur);
      steps.forEach((s, j) => s.classList.toggle('hide', j !== cur)); paintBar();
      if (opts.onShow) opts.onShow(cur, steps[cur]);
      if (!quiet) { const top = (opts.top ? $(opts.top) : form).getBoundingClientRect().top + scrollY - 12; if (scrollY > top || opts.always) scrollTo({ top, behavior: 'smooth' }); }
    };
    form.addEventListener('click', e => {
      const n = e.target.closest('[data-nav]');
      if (n) { e.preventDefault(); if (n.dataset.nav === 'back') return show(step(cur, -1)); if (validate(steps[cur])) show(step(cur, 1)); return; }
      const ed = e.target.closest('[data-edit]'); if (ed) { e.preventDefault(); show(+ed.dataset.edit); }
    });
    if (bar) bar.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b && !b.disabled) show(+b.dataset.go); });
    show(0, true);
    return {
      show, current: () => cur,
      validateAll(){ for (let i = 0; i < steps.length; i++) { if (skipped(i)) continue; show(i, true); if (!validate(steps[i])) return false; } return true; },
      repaint: () => paintBar()
    };
  }
  const kdate = s => { if (!s) return ''; const t = new Date(s + 'T00:00:00'); return (t.getMonth() + 1) + '/' + t.getDate() + '(' + '일월화수목금토'[t.getDay()] + ')'; };

  /* 사진 샘플 그림 (좋은 예 / 나쁜 예) — kind: 'passport' | 'selfie' */
  function samples(sel, kind){
    const el = $(sel); if (!el) return;
  const MRZ1 = 'P&lt;KORHONG&lt;&lt;GILDONG&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;&lt;', MRZ2 = 'M123456788KOR1305104M3101012&lt;&lt;&lt;&lt;';
    const badge = ok => '<g transform="translate(176 16)"><circle r="13" fill="' + (ok ? '#13795b' : '#c8102e') + '"/><path d="' + (ok ? 'M-6 0l4 4 8-8' : 'M-5-5l10 10M5-5l-10 10') + '" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round"/></g>';
    const person = (cx, cy, r) => '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="#e8c4a2"/><path d="M' + (cx - r * 1.9) + ' ' + (cy + r * 3) + 'q' + (r * 1.9) + ' ' + (-r * 2.2) + ' ' + (r * 3.8) + ' 0z" fill="#3e5c8a"/><path d="M' + (cx - r) + ' ' + (cy - r * .2) + 'q' + r + ' ' + (-r * 1.5) + ' ' + (r * 2) + ' 0q-.2-' + (r * .9) + '-' + r + '-' + (r * .95) + 'q-' + (r * .8) + ' 0-' + r + ' ' + (r * .95) + 'z" fill="#2b2118"/>';
    const page = () => '<rect x="8" y="10" width="184" height="124" rx="8" fill="#f4efe2" stroke="#d8cfba"/><rect x="8" y="10" width="184" height="16" rx="8" fill="#173463"/><text x="16" y="21.5" font-size="8" font-weight="700" fill="#fff" font-family="sans-serif">REPUBLIC OF KOREA · PASSPORT</text><rect x="16" y="32" width="40" height="50" rx="3" fill="#dfe6ee"/>' + person(36, 52, 9) +
      '<g fill="#c9c0aa"><rect x="64" y="34" width="70" height="5" rx="2"/><rect x="64" y="45" width="96" height="5" rx="2"/><rect x="64" y="56" width="58" height="5" rx="2"/><rect x="64" y="67" width="84" height="5" rx="2"/><rect x="64" y="78" width="46" height="5" rx="2"/></g>' +
      '<rect x="12" y="98" width="176" height="32" rx="3" fill="#fff" stroke="#e8e2d2"/><text x="16" y="110" font-size="7.6" font-family="monospace" fill="#111">' + MRZ1 + '</text><text x="16" y="124" font-size="7.6" font-family="monospace" fill="#111">' + MRZ2 + '</text>';
    const PP = [
      ['ok', '좋아요', '면 전체 · 아래 두 줄이 가로로 다 보임', page()],
      ['cut', '안 돼요', '아래 기계판독줄이 잘림', '<g transform="translate(0 34)">' + page() + '</g>'],
      ['glare', '안 돼요', '빛 반사로 글자가 안 보임', page() + '<ellipse cx="110" cy="112" rx="70" ry="22" fill="#fff" opacity=".92"/>'],
      ['tilt', '안 돼요', '비스듬히 찍힘', '<g transform="rotate(-16 100 72) scale(.86) translate(16 12)">' + page() + '</g>']];
    const SF = [
      ['ok', '좋아요', '정면 · 얼굴 전체 · 밝은 빛 · 단색 배경', ''],
      ['acc', '안 돼요', '모자 · 선글라스', '<path d="M68 44q32-30 64 0z" fill="#c8102e"/><rect x="60" y="42" width="80" height="6" rx="3" fill="#a50d26"/><rect x="77" y="58" width="19" height="9" rx="4" fill="#111"/><rect x="104" y="58" width="19" height="9" rx="4" fill="#111"/><rect x="96" y="61" width="8" height="2" fill="#111"/>'],
      ['dark', '안 돼요', '너무 어둡거나 그림자', '<rect x="0" y="0" width="200" height="140" fill="#000" opacity=".62"/>'],
      ['far', '안 돼요', '너무 멀거나 다른 사람이 함께', 'FAR']];
    const face = extra => {
      if (extra === 'FAR') return '<rect width="200" height="140" fill="#dfe7f1"/>' + person(78, 70, 9) + person(126, 72, 9);
      return '<rect width="200" height="140" fill="#dfe7f1"/><ellipse cx="100" cy="66" rx="40" ry="50" fill="none" stroke="#7b8aa3" stroke-dasharray="4 4"/>' +
        '<path d="M44 140q56-62 112 0z" fill="#3e5c8a"/><rect x="90" y="88" width="20" height="16" fill="#e8c4a2"/><ellipse cx="100" cy="64" rx="27" ry="33" fill="#e8c4a2"/>' +
        '<path d="M72 60q2-34 28-35q26 1 28 35q-6-16-28-17q-22 1-28 17z" fill="#2b2118"/><circle cx="89" cy="63" r="2.6" fill="#2b2118"/><circle cx="111" cy="63" r="2.6" fill="#2b2118"/><path d="M93 82q7 3 14 0" stroke="#9c5b44" stroke-width="2" fill="none" stroke-linecap="round"/>' + extra;
    };
    const card = (k, t, c, inner) => '<figure class="smp ' + (k === 'ok' ? 'good' : 'bad') + '"><svg viewBox="0 0 200 140" role="img" aria-label="' + esc(t + ' — ' + c) + '"><defs><clipPath id="c' + k + t.length + c.length + '"><rect width="200" height="140" rx="10"/></clipPath></defs><g clip-path="url(#c' + k + t.length + c.length + ')"><rect width="200" height="140" fill="#eef2f7"/>' + inner + '</g>' + badge(k === 'ok') + '</svg><figcaption><b>' + t + '</b>' + c + '</figcaption></figure>';

    el.innerHTML = kind === 'passport' ? PP.map(([k, t, c, inner]) => card(k, t, c, inner)).join('') : SF.map(([k, t, c, extra]) => card(k, t, c, face(extra))).join('');
  }

  /* 카톡 등으로 보내기: 휴대폰 공유 창 → 안 되면 복사 */
  async function share(text){
    try { if (navigator.share) { await navigator.share({ text }); return 'shared'; } } catch (e) { if (e && e.name === 'AbortError') return 'cancel'; }
    try { await navigator.clipboard.writeText(text); return 'copied'; } catch (e) { window.prompt('아래 내용을 복사해서 보내 주세요', text); return 'prompt'; }
  }
  window.INTOFORM = { sb, $, $$, esc, picked, initDrops, upload, validate, collect, submit, digitsOnly, upperEn, stepper, kdate, samples, share };
})();
