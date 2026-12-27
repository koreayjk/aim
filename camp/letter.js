/* INTO 유학 — 미성년자 여행 동의서 · 의료 위임장 (한글 1장 + 영문 1장)
 * 캠프 신청서 · 동의서 서명(학부모 사본)과 관리자 화면(인쇄)에서 같이 씁니다.
 * o = { child, dob, passport, program, start, end, chaperone, guardian, address, phone, contact,
 *       father:{name, sig}, mother:{name, sig}, reason, signedAt, signedIso, asOf,
 *       accompany:'father'|'mother' (부모 한 분이 같이 감 → 같이 가지 않는 분만 서명), accompanyName,
 *       childKo (한글 이름), agree:{at, via:'camp'|'sign', by} (개인정보 · 환불 규정 동의 기록 — 없으면 종이 서명용) }
 * 인쇄하면 언제나 1쪽 한글본 · 2쪽 영문본 · 3쪽 입소·환불 규정 동의 확인서 — 내용이 길어지면 글자를 줄여 한 장에 맞춥니다.
 */
(function(){
  // 로고: 이 스크립트와 같은 폴더 (새 창에 써 넣어도 보이도록 절대 주소)
  const LOGO = (function(){ try { return new URL('into-logo.png', (document.currentScript && document.currentScript.src) || location.href).href; } catch (x) { return 'https://im.imamericagroup.com/camp/into-logo.png'; } })();
  const e = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const MON = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const dt = d => { if (!d) return null; const t = new Date(String(d).slice(0, 10) + 'T00:00:00'); return isNaN(t) ? null : t; };
  const dayEn = d => { const t = dt(d); return t ? MON[t.getMonth()] + ' ' + t.getDate() + ', ' + t.getFullYear() : (d ? e(d) : '____________'); };
  const dayKo = d => { const t = dt(d); return t ? t.getFullYear() + '년 ' + (t.getMonth() + 1) + '월 ' + t.getDate() + '일' : (d ? e(d) : '______년 ___월 ___일'); };
  const blank = (v, w) => v ? '<b>' + e(v) + '</b>' : '<span class="bl" style="min-width:' + (w || 160) + 'px"></span>';
  const intl = v => { const d = String(v || '').replace(/\D/g, ''); return /^0\d{9,10}$/.test(d) ? '+82 ' + d.slice(1).replace(/^(\d{2})(\d{3,4})(\d{4})$/, '$1-$2-$3') : (v || ''); };
  const US = 'IM America Group Corp dba IM EDU · Texas, USA';
  const signedKo = o => {
    if (o.signedIso) { const t = new Date(o.signedIso); if (!isNaN(t)) return t.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'long', timeStyle: 'short' }) + ' (한국 시간)'; }
    return o.signedAt || '';
  };
  const signedEn = o => {
    if (o.signedAt) return o.signedAt;
    if (o.signedIso) { const t = new Date(o.signedIso); if (!isNaN(t)) return t.toLocaleString('en-US', { timeZone: 'Asia/Seoul', dateStyle: 'long', timeStyle: 'short' }) + ' (KST)'; }
    return '';
  };

  const T = {
    en: {
      title: 'Consent for Minor Child to Travel', sub: 'and Authorization for Medical Treatment', day: dayEn,
      child: 'Child', dob: 'Date of birth', passport: 'Passport no.', passportTail: ' <small>(Republic of Korea)</small>', program: 'Program', period: 'Travel period',
      h1: '1. Travel Consent',
      p1: 'We, the undersigned, are the parents and legal guardians of the minor child named above. We hereby give our consent for our child to travel from the Republic of Korea to the United States of America to participate in the program named above, organized by INTO Global Education, during the travel period stated above.',
      p2: 'Our child will travel under the supervision of the chaperone designated by INTO Global Education and, while in the United States, will be under the care of the local guardian designated by INTO Global Education. We understand that these persons may be designated or changed by INTO Global Education before or during the program, and our consent extends to the persons so designated.',
      h2: '2. Authorization for Medical Treatment',
      p3: 'During the travel period stated above, we authorize the chaperone, the local guardian, and the staff designated by INTO Global Education to act on our behalf in consenting to any medical, dental, or surgical examination, diagnosis, treatment, or hospital care that a licensed physician or dentist considers necessary or advisable for our child in the event of illness, injury, or emergency, when we cannot be reached in time. We agree to be responsible for the costs of such care, to the extent not covered by insurance.',
      p4: 'We understand that we will be contacted as soon as reasonably possible in any such event.', contact: ' Parent contact: ',
      h3: 'Designated persons', asOf: d => '(as of ' + dayEn(d) + ')',
      chap: 'Chaperone', guard: 'U.S. guardian', addr: 'U.S. address', phone: 'U.S. phone',
      tbc: '<i class="tbc">To be confirmed by INTO Global Education</i>',
      father: 'Father', mother: 'Mother',
      one: r => 'Signed by one parent only. Reason given: ' + e(r),
      foot: s => 'Signed electronically through the INTO Global Education online form' + (s ? ' on ' + e(s) : '') + '.',
      paper: 'Please sign above and return this form to INTO Global Education.',
      lead: '',
      // 부모 한 분이 같이 갈 때 (같이 가지 않는 분이 서명)
      sub1: 'with One Parent', withP: 'Traveling with', rel: { father: 'father', mother: 'mother' },
      p1a: (me, oth, nm) => 'I, the undersigned, am the ' + me + ' and legal guardian of the minor child named above. I hereby give my consent for my child to travel from the Republic of Korea to the United States of America with the child\'s ' + oth + ', ' + nm + ', to participate in the program named above, organized by INTO Global Education, during the travel period stated above.',
      p2a: 'I understand that the accompanying parent will be with our child during the trip, and I authorize the accompanying parent to make any decisions about our child\'s care while in the United States, including consent to medical treatment.',
      p4a: 'I can be reached during the trip if needed.', contactA: ' Contact: ',
      h3a: 'Program contacts in the U.S.'
    },
    ko: {
      title: '미성년 자녀 여행 동의서', sub: '및 의료 행위 위임장', day: dayKo,
      child: '자녀 이름', dob: '생년월일', passport: '여권번호', passportTail: ' <small>(대한민국)</small>', program: '프로그램', period: '여행 기간',
      h1: '1. 여행 동의',
      p1: '아래 서명한 저희는 위 미성년 자녀의 부모이자 법적 보호자입니다. 저희는 자녀가 위 여행 기간 동안 INTO Global Education이 운영하는 위 프로그램에 참가하기 위해 대한민국에서 미국으로 여행하는 것에 동의합니다.',
      p2: '자녀는 INTO Global Education이 지정한 인솔자의 보호 아래 여행하고, 미국에 있는 동안에는 INTO Global Education이 지정한 현지 보호자의 보살핌을 받습니다. 인솔자와 현지 보호자는 프로그램 전이나 도중에 INTO Global Education이 지정하거나 바꿀 수 있음을 이해하며, 저희의 동의는 그렇게 지정된 분께도 똑같이 적용됩니다.',
      h2: '2. 의료 행위 위임',
      p3: '위 여행 기간 중 자녀가 아프거나 다치거나 응급 상황이 생겼는데 저희와 제때 연락이 닿지 않으면, 인솔자 · 현지 보호자 · INTO Global Education이 지정한 직원이 저희를 대신해, 면허가 있는 의사나 치과의사가 필요하다고 판단하는 진찰 · 진단 · 치료 · 수술 · 입원에 동의할 수 있도록 위임합니다. 보험으로 처리되지 않는 치료비는 저희가 부담합니다.',
      p4: '이런 일이 생기면 최대한 빨리 저희에게 연락이 온다는 것을 이해합니다.', contact: ' 부모 연락처: ',
      h3: '지정된 분', asOf: d => '(' + dayKo(d) + ' 기준)',
      chap: '인솔자', guard: '현지 보호자', addr: '미국 주소', phone: '미국 연락처',
      tbc: '<i class="tbc">INTO Global Education이 정해서 알려 드립니다</i>',
      father: '아버지', mother: '어머니',
      one: r => '부모님 중 한 분만 서명했습니다. 사유: ' + e(r),
      foot: s => 'INTO Global Education 온라인 양식으로 전자 서명' + (s ? ' · ' + e(s) : ''),
      paper: '위에 서명하신 뒤 INTO Global Education 담당 선생님께 보내 주세요.',
      sub1: '부모 한 분과 함께 여행', withP: '함께 가는 부모', rel: { father: '아버지', mother: '어머니' },
      p1a: (me, oth, nm) => '아래 서명한 저는 위 미성년 자녀의 ' + me + '이자 법적 보호자입니다. 저는 자녀가 위 여행 기간 동안 INTO Global Education이 운영하는 위 프로그램에 참가하기 위해 자녀의 ' + oth + '(' + nm + ')와 함께 대한민국에서 미국으로 여행하는 것에 동의합니다.',
      p2a: '여행하는 동안 함께 가는 부모가 자녀와 같이 있다는 것을 이해하며, 미국에 있는 동안 자녀의 보살핌에 관한 모든 결정(치료에 대한 동의 포함)을 함께 가는 부모가 내릴 수 있도록 위임합니다.',
      p4a: '여행 중 필요하면 저에게 연락할 수 있습니다.', contactA: ' 연락처: ',
      h3a: '미국 현지 프로그램 연락처',
      lead: '아래 영문 동의서(2쪽)의 한국어 번역본입니다. 두 쪽의 내용이 다를 때에는 영문본을 기준으로 합니다.'
    }
  };

  function body(o, lang){
    const L = T[lang === 'ko' ? 'ko' : 'en'];
    const signed = !!((o.father && o.father.sig) || (o.mother && o.mother.sig));
    const sigBox = (role, p) => '<div class="sig"><div class="sl">' + (p && p.sig ? '<img alt="" src="' + e(p.sig) + '">' : '') + '</div>' +
      '<div class="sn">' + (p && p.name ? e(p.name) : '&nbsp;') + '</div><div class="sr">' + role + '</div></div>';
    const s = lang === 'ko' ? signedKo(o) : signedEn(o);
    const acc = o.accompany === 'father' || o.accompany === 'mother' ? o.accompany : '';
    const ab = acc === 'father' ? 'mother' : 'father';
    return '<div class="doc ' + (lang === 'ko' ? 'ko' : 'en') + '" lang="' + (lang === 'ko' ? 'ko' : 'en') + '">' +
      HEAD() +
      '<h1>' + L.title + '<br><small>' + (acc ? L.sub1 : L.sub) + '</small></h1>' +
      (L.lead ? '<p class="lead">' + L.lead + '</p>' : '') +
      '<table class="kv">' +
        '<tr><th>' + L.child + '</th><td>' + blank(o.child) + '</td><th>' + L.dob + '</th><td>' + (o.dob ? L.day(o.dob) : blank('')) + '</td></tr>' +
        (o.passport ? '<tr><th>' + L.passport + '</th><td>' + blank(o.passport, 120) + L.passportTail + '</td><th>' + L.program + '</th><td>' + blank(o.program) + '</td></tr>'
                    : '<tr><th>' + L.program + '</th><td colspan="3">' + blank(o.program) + '</td></tr>') +
        '<tr><th>' + L.period + '</th><td colspan="3">' + L.day(o.start) + ' &nbsp;–&nbsp; ' + L.day(o.end) + '</td></tr>' +
        (acc ? '<tr><th>' + L.withP + '</th><td colspan="3">' + blank(o.accompanyName) + ' (' + L.rel[acc] + ')</td></tr>' : '') +
      '</table>' +
      (acc
        ? '<h2>' + L.h1 + '</h2><p>' + L.p1a(L.rel[ab], L.rel[acc], o.accompanyName ? '<b>' + e(o.accompanyName) + '</b>' : blank('')) + '</p><p>' + L.p2a + '</p>' +
          '<p>' + L.p4a + (o.contact ? L.contactA + blank(intl(o.contact)) + (lang === 'ko' ? '' : '.') : '') + '</p>' +
          '<h2>' + L.h3a + (o.asOf ? ' <small>' + L.asOf(o.asOf) + '</small>' : '') + '</h2>'
        : '<h2>' + L.h1 + '</h2><p>' + L.p1 + '</p><p>' + L.p2 + '</p>' +
          '<h2>' + L.h2 + '</h2><p>' + L.p3 + '</p>' +
          '<p>' + L.p4 + (o.contact ? L.contact + blank(intl(o.contact)) + (lang === 'ko' ? '' : '.') : '') + '</p>' +
          '<h2>' + L.h3 + (o.asOf ? ' <small>' + L.asOf(o.asOf) + '</small>' : '') + '</h2>') +
      '<table class="kv">' +
        '<tr><th>' + L.chap + '</th><td colspan="3">' + (o.chaperone ? '<b>' + e(o.chaperone) + '</b>' : L.tbc) + '</td></tr>' +
        '<tr><th>' + L.guard + '</th><td colspan="3">' + (o.guardian ? '<b>' + e(o.guardian) + '</b>' : L.tbc) + '</td></tr>' +
        '<tr><th>' + L.addr + '</th><td colspan="3">' + (o.address ? e(o.address) : L.tbc) + '</td></tr>' +
        '<tr><th>' + L.phone + '</th><td colspan="3">' + (o.phone ? e(o.phone) : L.tbc) + '</td></tr>' +
      '</table>' +
      '<div class="sigs">' + (acc ? sigBox(L[ab], o[ab]) : sigBox(L.father, o.father) + sigBox(L.mother, o.mother)) + '</div>' +
      (o.reason && !acc ? '<p class="note">' + L.one(o.reason) + '</p>' : '') +
      '<p class="foot">' + (signed ? L.foot(s) : L.paper) + '</p>' +
    '</div>';
  }
  // 한글본 + 영문본
  function both(o){ return body(o, 'ko') + body(o, 'en'); }

  // 3쪽: 입소·환불 규정 동의 확인서 (한글)
  const PRIV = {
    camp: [['수집·이용 목적', '캠프 참가 접수와 상담, 항공권·학교 등록·숙소 예약, ESTA 등 출국 서류 준비, 현지 안전 관리와 보호자 연락'],
           ['수집 항목', '학생 성명(한글·영문), 성별, 생년월일, 주소, 연락처, 학년, 여권 사본 / 보호자 성명(한글·영문), 연락처, 관계'],
           ['보유 기간', '캠프 종료 후 1년까지 보관한 뒤 지체 없이 파기합니다. 여권 사본은 캠프가 끝나면 자동으로 파기됩니다.'],
           ['거부할 권리', '동의를 거부하실 수 있으나, 이 경우 캠프 참가 신청이 어렵습니다.']],
    sign: [['수집·이용 목적', '캠프 참가와 출국 서류(여행 동의서·의료 위임장 등) 준비, 현지 안전 관리와 보호자 연락'],
           ['수집 항목', '학생 영문 성명, 생년월일 / 부모님 영문 성명, 서명'],
           ['보유 기간', '캠프 종료 후 1년까지 보관한 뒤 지체 없이 파기합니다. 서명 그림은 캠프가 끝나면 자동으로 파기됩니다.'],
           ['거부할 권리', '동의를 거부하실 수 있으나, 이 경우 동의서를 만들 수 없어 캠프 참가가 어렵습니다.']]
  };
  const REFUND = '<p>캠프 참가비는 학교 등록·숙소·차량·현지 예약 등에 출발 전부터 순차적으로 집행됩니다. 취소 시점에 따라 이미 집행된 비용을 제외하고 환불해 드리며, 기준은 아래와 같습니다.</p>' +
    '<h3>출발 전 취소 환불 기준 (납부하신 캠프비 기준)</h3><table class="kv rf">' +
    [['출발 60일 전까지', '계약금 100만 원 제외 전액 환불'], ['59~30일 전', '70% 환불'], ['29~15일 전', '50% 환불'], ['14일 전 ~ 출발 전일', '30% 환불'], ['당일 취소·미참가', '환불 불가']]
      .map(r => '<tr><th>' + r[0] + '</th><td>' + r[1] + '</td></tr>').join('') + '</table>' +
    '<h3>환불 대상에서 제외되는 항목</h3><p>항공사 UM 요금, ESTA 수수료, 여행자보험료, 학교에 이미 송금된 등록비 등 제3자 기관에 납부된 실비는 위 비율과 무관하게 각 기관 규정에 따릅니다. 항공권은 가정에서 예매하시므로 해당 없습니다.</p>' +
    '<h3>부득이한 사유</h3><p>학생 본인의 질병·사고(진단서 제출), 직계가족 사망, ESTA 거부 등 입국 불가, 항공편 결항·천재지변의 경우에는 취소 시점과 관계없이 이미 집행된 실비만 제외하고 환불해 드립니다. (단순 변심, 학원·학교 일정 변경, 다른 프로그램 선택은 해당하지 않습니다.)</p>' +
    '<h3>대체 참가자</h3><p>취소하시는 자리에 다른 학생을 직접 연결해 주시면 시점과 관계없이 계약금 100만 원만 제외하고 전액 환불해 드립니다.</p>' +
    '<h3>캠프 시작 후 중도 귀국</h3><p>학생 건강·가족 사정 등으로 중도 귀국하는 경우 남은 기간의 식비·활동비 실비만 환불되며, 귀국 항공권 변경·UM·공항 송영 등 추가 비용은 별도 부담입니다. 생활 규칙 위반에 따른 귀국 조치 시에는 환불되지 않습니다.</p>' +
    '<h3>취소 절차</h3><p>취소는 카톡 또는 이메일 서면으로만 접수되며, 접수일 기준으로 위 비율을 적용합니다. 환불금은 접수일로부터 14일 이내 납부하신 계좌로 송금되며, 송금 수수료는 제외됩니다. 얼리버드로 납부하신 경우도 정가가 아닌 실제 납부액 기준으로 환불합니다.</p>';
  const atKo = iso => { const t = new Date(iso); return isNaN(t) ? '' : t.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'long', timeStyle: 'short' }) + ' (한국 시간)'; };
  function agreeDoc(o){
    const g = o.agree && o.agree.at ? o.agree : null;
    const via = g && g.via === 'sign' ? 'sign' : 'camp';
    const box = on => '<span class="ck">' + (on ? '✓' : '') + '</span>';
    const sigs = [['father', '아버지'], ['mother', '어머니']].filter(([k]) => o[k] && o[k].sig);
    return '<div class="doc ko agree" lang="ko">' + HEAD() +
      '<h1>입소·환불 규정 동의 확인서</h1>' +
      '<table class="kv">' +
        '<tr><th>캠프생</th><td>' + (o.childKo ? '<b>' + e(o.childKo) + '</b>' + (o.child ? ' (' + e(o.child) + ')' : '') : blank(o.child)) + '</td><th>생년월일</th><td>' + (o.dob ? dayKo(o.dob) : blank('')) + '</td></tr>' +
        '<tr><th>프로그램</th><td colspan="3">' + blank(o.program) + (o.start ? ' · ' + dayKo(o.start) + ' – ' + dayKo(o.end) : '') + '</td></tr>' +
        '<tr><th>보호자</th><td>' + blank(g && g.by, 140) + '</td><th>연락처</th><td>' + (o.contact ? e(o.contact) : blank('', 120)) + '</td></tr>' +
      '</table>' +
      '<div class="agbox"><p>' + box(g) + ' 아래 <b>개인정보 수집 및 이용</b>에 동의합니다.</p><p>' + box(g) + ' 아래 <b>취소·환불 규정</b>을 확인했고, 이에 동의합니다.</p>' +
        (g ? '<p class="agat">동의 일시: <b>' + e(atKo(g.at)) + '</b> · 동의 방법: ' + (via === 'sign' ? 'INTO 온라인 동의서 서명 링크' : 'INTO 온라인 캠프 신청서') + '에서 직접 확인하고 체크함</p>' : '') + '</div>' +
      '<h2>개인정보 수집 및 이용 안내</h2><table class="kv pv">' + PRIV[via].map(r => '<tr><th>' + r[0] + '</th><td>' + r[1] + '</td></tr>').join('') + '</table>' +
      '<h2>취소·환불 규정</h2>' + REFUND +
      (g ? (sigs.length ? '<div class="sigs">' + sigs.map(([k, n]) => '<div class="sig"><div class="sl"><img alt="" src="' + e(o[k].sig) + '"></div><div class="sn">' + e(o[k].name || '') + '</div><div class="sr">' + n + '</div></div>').join('') + '</div>' : '')
         : '<div class="sigs"><div class="sig"><div class="sl"></div><div class="sn">&nbsp;</div><div class="sr">보호자 성명 · 서명</div></div><div class="sig"><div class="sl"></div><div class="sn">&nbsp;</div><div class="sr">날짜</div></div></div>') +
      '<p class="foot">' + (g ? 'INTO 인투유학 온라인 양식 동의 기록 · 이 확인서는 동의 당시의 규정을 그대로 옮긴 것입니다.' : '위 내용을 확인하고 체크 · 서명하신 뒤 INTO 인투유학 담당 선생님께 보내 주세요.') + '</p>' +
    '</div>';
  }
  const HEAD = () => '<header><div class="brand"><img class="logo" src="' + LOGO + '" alt="인투유학"><span>INTO Global Education</span></div><div class="ref">' + US + '</div></header>';

  const CSS = '*{box-sizing:border-box;margin:0;padding:0}body{font:13px/1.55 Georgia,"Times New Roman",serif;color:#111;background:#f2f2f2}' +
    '.doc{width:780px;max-width:100%;margin:24px auto;background:#fff;padding:40px 48px;box-shadow:0 2px 12px rgba(0,0,0,.08)}' +
    '.doc.ko{font-family:"Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR","Noto Sans CJK KR",Pretendard,sans-serif;line-height:1.65;word-break:keep-all}.ko p{text-align:left}' +
    'header{display:flex;justify-content:space-between;align-items:flex-end;gap:8px;border-bottom:2px solid #0d2142;padding-bottom:8px;margin-bottom:20px}' +
    '.brand{display:flex;align-items:center;gap:10px;font:600 12px/1 Arial,sans-serif;color:#555;white-space:nowrap}.brand .logo{height:38px;width:auto;display:block}.ref{font:11px Arial,sans-serif;color:#666;text-align:right}' +
    'h1{font-size:21px;line-height:1.3;text-align:center;margin-bottom:16px}h1 small{font-size:15px;font-weight:400;color:#333}' +
    '.lead{font-size:11.5px;color:#666;text-align:center;margin:-6px 0 14px}' +
    'h2{font-size:14px;margin:16px 0 6px;color:#0d2142}h2 small{font-weight:400;color:#777;font-size:11.5px}p{margin:6px 0;text-align:justify}' +
    '.kv{width:100%;border-collapse:collapse;font:12.5px Arial,sans-serif;margin-bottom:6px}.ko .kv{font-family:inherit}.kv th{text-align:left;color:#555;font-weight:600;padding:5px 8px;background:#f6f6f6;width:105px;white-space:nowrap}.kv td{padding:5px 8px;border-bottom:1px solid #eee}' +
    '.tbc{color:#777}.bl{display:inline-block;border-bottom:1px solid #333;height:1em;vertical-align:-2px}' +
    '.sigs{display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:24px}.sig .sl{height:72px;border-bottom:1px solid #111;display:flex;align-items:flex-end}.sig img{max-height:68px;max-width:100%}' +
    '.sn{font:600 12.5px Arial,sans-serif;margin-top:5px}.sr{font:11.5px Arial,sans-serif;color:#666}.ko .sn,.ko .sr{font-family:inherit}' +
    '.note{font:11.5px Arial,sans-serif;color:#a00;margin-top:10px}.ko .note{font-family:inherit}' +
    '.agree{font-size:12px;line-height:1.6}.agree h2{margin:14px 0 6px}.agree h3{font-size:12.5px;margin:10px 0 3px;color:#0d2142}.agree p{margin:3px 0}.agree .rf th{width:150px}.agree .pv th{width:105px}.agree .pv td,.agree .rf td{font-size:12px}' +
    '.agbox{border:1.5px solid #0d2142;border-radius:6px;padding:10px 14px;margin:12px 0 4px;background:#f7f9fc}.agbox p{margin:3px 0}.ck{display:inline-block;width:15px;height:15px;border:1.5px solid #0d2142;border-radius:3px;text-align:center;line-height:13px;font-weight:800;color:#0d2142;margin-right:4px;vertical-align:-2px}.agat{font-size:11.5px;color:#444;margin-top:6px!important}' +
    '.foot{font:10.5px Arial,sans-serif;color:#777;margin-top:18px;border-top:1px solid #eee;padding-top:8px}.ko .foot{font-family:inherit}' +
    '.bar{max-width:780px;margin:16px auto 0;display:flex;gap:8px;align-items:center;justify-content:flex-end;font:13px Arial,sans-serif;color:#666}.bar button{padding:9px 16px;border-radius:8px;border:0;background:#0d2142;color:#fff;font-weight:700;cursor:pointer}' +
    '@page{margin:12mm}' +
    '@media print{body{background:#fff}.bar{display:none}.doc{width:auto;max-width:none;margin:0;padding:0;box-shadow:none;break-after:page;page-break-after:always}.doc:last-child{break-after:auto;page-break-after:auto}.doc{zoom:var(--z,1)}}' +
    '@media screen and (max-width:640px){.doc{padding:26px 18px}.sigs{grid-template-columns:1fr;gap:22px}}';

  // 한 장에 맞추기: A4·Letter 어느 쪽으로 인쇄해도 들어가도록 186mm × 252mm 안에 맞춤
  const FIT = '(function(){var W=186*96/25.4,H=252*96/25.4;' +
    'function run(){var box=document.createElement("div");box.style.cssText="position:absolute;left:-9999px;top:0;width:"+W+"px";document.body.appendChild(box);' +
    'var ds=document.querySelectorAll(".doc");for(var i=0;i<ds.length;i++){var c=ds[i].cloneNode(true);c.style.cssText="width:"+W+"px;max-width:none;margin:0;padding:0;box-shadow:none;zoom:1";box.appendChild(c);' +
    'var h=c.scrollHeight;box.removeChild(c);ds[i].style.setProperty("--z",h>H?Math.max(.55,Math.floor(H/h*100)/100):1);}document.body.removeChild(box);}' +
    'if(document.fonts&&document.fonts.ready)document.fonts.ready.then(run);run();' +
    'for(var j=0;j<document.images.length;j++)document.images[j].addEventListener("load",run);window.addEventListener("beforeprint",run);})();';

  // o: 아이 한 명, 또는 형제·자매 여러 명 배열 (아이마다 한글 1쪽 + 영문 1쪽)
  function page(o){
    const L = Array.isArray(o) ? o : [o];
    return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Travel Consent — ' + e(L.map(x => x.child || '').join(', ')) + '</title><style>' + CSS + '</style></head><body>' +
      '<div class="bar"><span>' + (L.length > 1 ? L.length + '명 · 아이마다 ' : '') + '1쪽 한글 · 2쪽 영문 · 3쪽 환불 규정 동의</span><button onclick="window.print()">인쇄 · PDF 저장 (Print / Save as PDF)</button></div>' + L.map(x => both(x) + (x.agreePage === false ? '' : agreeDoc(x))).join('') + '<script>' + FIT + '<\/script></body></html>';
  }
  // 새 창에 열기 (인쇄·PDF 저장)
  function open(o, win){
    const w = win || window.open('', '_blank');
    if (!w) return false;
    w.document.open(); w.document.write(page(o)); w.document.close(); return true;
  }
  window.INTOLETTER = { body, both, agree: agreeDoc, page, open, css: CSS };
})();
