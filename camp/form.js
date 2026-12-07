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
    const paintBar = () => {
      if (!bar) return;
      bar.innerHTML = steps.map((s, i) => '<button type="button" data-go="' + i + '" class="' + (i === cur ? 'on' : i < cur || i <= reached ? 'done' : '') + '"' + (i > reached ? ' disabled' : '') + ' aria-label="' + (i + 1) + '단계 ' + esc(s.dataset.title) + '"' + (i === cur ? ' aria-current="step"' : '') + '><small>0' + (i + 1) + '</small>' + esc(s.dataset.title) + '</button>').join('');
    };
    const show = (i, quiet) => {
      cur = Math.max(0, Math.min(steps.length - 1, i)); reached = Math.max(reached, cur);
      steps.forEach((s, j) => s.classList.toggle('hide', j !== cur)); paintBar();
      if (opts.onShow) opts.onShow(cur, steps[cur]);
      if (!quiet) { const top = (opts.top ? $(opts.top) : form).getBoundingClientRect().top + scrollY - 12; if (scrollY > top || opts.always) scrollTo({ top, behavior: 'smooth' }); }
    };
    form.addEventListener('click', e => {
      const n = e.target.closest('[data-nav]');
      if (n) { e.preventDefault(); if (n.dataset.nav === 'back') return show(cur - 1); if (validate(steps[cur])) show(cur + 1); return; }
      const ed = e.target.closest('[data-edit]'); if (ed) { e.preventDefault(); show(+ed.dataset.edit); }
    });
    if (bar) bar.addEventListener('click', e => { const b = e.target.closest('[data-go]'); if (b && !b.disabled) show(+b.dataset.go); });
    show(0, true);
    return {
      show, current: () => cur,
      validateAll(){ for (let i = 0; i < steps.length; i++) { show(i, true); if (!validate(steps[i])) return false; } return true; }
    };
  }
  const kdate = s => { if (!s) return ''; const t = new Date(s + 'T00:00:00'); return (t.getMonth() + 1) + '/' + t.getDate() + '(' + '일월화수목금토'[t.getDay()] + ')'; };

  window.INTOFORM = { sb, $, $$, esc, picked, initDrops, upload, validate, collect, submit, digitsOnly, upperEn, stepper, kdate };
})();
