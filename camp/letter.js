/* INTO 유학 — 미성년자 여행 동의서 · 의료 위임장 (영문)
 * 캠프 신청서(학부모 사본)와 관리자 화면(인쇄)에서 같이 씁니다.
 * o = { child, dob, passport, program, start, end, chaperone, guardian, address, phone, contact,
 *       father:{name, sig}, mother:{name, sig}, reason, signedAt }
 */
(function(){
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const MON = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const day = d => { if (!d) return '____________'; const t = new Date(d + 'T00:00:00'); return isNaN(t) ? e(d) : MON[t.getMonth()] + ' ' + t.getDate() + ', ' + t.getFullYear(); };
  const blank = (v, w) => v ? '<b>' + e(v) + '</b>' : '<span class="bl" style="min-width:' + (w || 160) + 'px"></span>';
  const STAFF = 'the designated staff of INTO Global Education';
  const TBC = '<i style="color:#777">To be confirmed by INTO Global Education</i>';
  const intl = v => { const d = String(v || '').replace(/\D/g, ''); return /^0\d{9,10}$/.test(d) ? '+82 ' + d.slice(1).replace(/^(\d{2})(\d{3,4})(\d{4})$/, '$1-$2-$3') : (v || ''); };

  function body(o){
    const who = o.guardian || STAFF;
    const sigBox = (role, p) => '<div class="sig"><div class="sl">' + (p && p.sig ? '<img alt="' + role + ' signature" src="' + e(p.sig) + '">' : '') + '</div>' +
      '<div class="sn">' + (p && p.name ? e(p.name) : '&nbsp;') + '</div><div class="sr">' + role + '</div></div>';
    return '<div class="doc">' +
      '<header><div class="brand">INTO <span>Global Education</span></div><div class="ref">IM America Group Corp · Texas, USA</div></header>' +
      '<h1>Consent for Minor Child to Travel<br><small>and Authorization for Medical Treatment</small></h1>' +
      '<table class="kv">' +
        '<tr><th>Child</th><td>' + blank(o.child) + '</td><th>Date of birth</th><td>' + (o.dob ? day(o.dob) : blank('')) + '</td></tr>' +
        '<tr><th>Passport no.</th><td>' + blank(o.passport, 120) + ' <small>(Republic of Korea)</small></td><th>Program</th><td>' + blank(o.program) + '</td></tr>' +
        '<tr><th>Travel period</th><td colspan="3">' + day(o.start) + ' &nbsp;–&nbsp; ' + day(o.end) + '</td></tr>' +
      '</table>' +
      '<h2>1. Travel Consent</h2>' +
      '<p>We, the undersigned, are the parents and legal guardians of the minor child named above. We hereby give our consent for our child to travel from the Republic of Korea to the United States of America to participate in the program named above, organized by INTO Global Education, during the travel period stated above.</p>' +
      '<p>Our child will travel under the supervision of the chaperone designated by INTO Global Education and, while in the United States, will be under the care of the local guardian designated by INTO Global Education. We understand that these persons may be designated or changed by INTO Global Education before or during the program, and our consent extends to the persons so designated.</p>' +
      '<h2>2. Authorization for Medical Treatment</h2>' +
      '<p>During the travel period stated above, we authorize the chaperone, the local guardian, and the staff designated by INTO Global Education to act on our behalf in consenting to any medical, dental, or surgical examination, diagnosis, treatment, or hospital care that a licensed physician or dentist considers necessary or advisable for our child in the event of illness, injury, or emergency, when we cannot be reached in time. We agree to be responsible for the costs of such care, to the extent not covered by insurance.</p>' +
      '<p>We understand that we will be contacted as soon as reasonably possible in any such event.' + (o.contact ? ' Parent contact: ' + blank(intl(o.contact)) + '.' : '') + '</p>' +
      '<h2>Designated persons' + (o.asOf ? ' <small>(as of ' + day(o.asOf) + ')</small>' : '') + '</h2>' +
      '<table class="kv">' +
        '<tr><th>Chaperone</th><td colspan="3">' + (o.chaperone ? '<b>' + e(o.chaperone) + '</b>' : TBC) + '</td></tr>' +
        '<tr><th>U.S. guardian</th><td colspan="3">' + (o.guardian ? '<b>' + e(o.guardian) + '</b>' : TBC) + '</td></tr>' +
        '<tr><th>U.S. address</th><td colspan="3">' + (o.address ? e(o.address) : TBC) + '</td></tr>' +
        '<tr><th>U.S. phone</th><td colspan="3">' + (o.phone ? e(o.phone) : TBC) + '</td></tr>' +
      '</table>' +
      '<div class="sigs">' + sigBox('Father', o.father) + sigBox('Mother', o.mother) + '</div>' +
      (o.reason ? '<p class="note">Signed by one parent only. Reason given: ' + e(o.reason) + '</p>' : '') +
      '<p class="foot">Signed electronically through the INTO Global Education online application' + (o.signedAt ? ' on ' + e(o.signedAt) : '') + '.</p>' +
    '</div>';
  }
  const CSS = '*{box-sizing:border-box;margin:0;padding:0}body{font:14px/1.6 Georgia,"Times New Roman",serif;color:#111;background:#f2f2f2}' +
    '.doc{max-width:780px;margin:24px auto;background:#fff;padding:48px 56px;box-shadow:0 2px 12px rgba(0,0,0,.08)}' +
    'header{display:flex;justify-content:space-between;align-items:baseline;border-bottom:2px solid #0d2142;padding-bottom:10px;margin-bottom:26px}' +
    '.brand{font:800 18px/1 Arial,sans-serif;letter-spacing:.08em;color:#0d2142}.brand span{font-weight:600;letter-spacing:0;font-size:14px;color:#555}.ref{font:12px Arial,sans-serif;color:#666}' +
    'h1{font-size:22px;line-height:1.3;text-align:center;margin-bottom:22px}h1 small{font-size:16px;font-weight:400;color:#333}' +
    'h2{font-size:15px;margin:22px 0 8px;color:#0d2142}h2 small{font-weight:400;color:#777;font-size:12px}p{margin:8px 0;text-align:justify}' +
    '.kv{width:100%;border-collapse:collapse;font:13px Arial,sans-serif;margin-bottom:8px}.kv th{text-align:left;color:#555;font-weight:600;padding:6px 8px;background:#f6f6f6;width:110px}.kv td{padding:6px 8px;border-bottom:1px solid #eee}' +
    '.bl{display:inline-block;border-bottom:1px solid #333;height:1em;vertical-align:-2px}' +
    '.sigs{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:34px}.sig .sl{height:80px;border-bottom:1px solid #111;display:flex;align-items:flex-end}.sig img{max-height:76px;max-width:100%}' +
    '.sn{font:600 13px Arial,sans-serif;margin-top:6px}.sr{font:12px Arial,sans-serif;color:#666}' +
    '.note{font:12px Arial,sans-serif;color:#a00;margin-top:14px}.foot{font:11px Arial,sans-serif;color:#777;margin-top:26px;border-top:1px solid #eee;padding-top:10px}' +
    '.bar{max-width:780px;margin:16px auto 0;display:flex;gap:8px;justify-content:flex-end;font:14px Arial,sans-serif}.bar button{padding:9px 16px;border-radius:8px;border:0;background:#0d2142;color:#fff;font-weight:700;cursor:pointer}' +
    '@media print{body{background:#fff}.doc{box-shadow:none;margin:0;padding:0 8px}.bar{display:none}}@media(max-width:640px){.doc{padding:28px 20px}.sigs{grid-template-columns:1fr;gap:24px}}';
  function page(o){
    return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Travel Consent — ' + e(o.child || '') + '</title><style>' + CSS + '</style></head><body>' +
      '<div class="bar"><button onclick="window.print()">Print / Save as PDF · 인쇄 · PDF 저장</button></div>' + body(o) + '</body></html>';
  }
  // 새 창에 열기 (인쇄·PDF 저장)
  function open(o, win){
    const w = win || window.open('', '_blank');
    if (!w) return false;
    w.document.open(); w.document.write(page(o)); w.document.close(); return true;
  }
  window.INTOLETTER = { body, page, open, css: CSS };
})();
