/* 파트너 포털 예시 데이터 — portal-demo.html 과 status.html?demo=portal&p=… 이 함께 씀.
   실제 DB와 무관한 예시값. 실제 구현에서는 파트너 토큰 하나로 partner_portal(token) RPC 한 번에 받아옴 */
(function () {
const PARTNER = { name: '브릿지웍스' };
const CLIENTS = [
  { id: 'a', name: '온담한의원', note: '한의원 · 서울 마포' },
  { id: 'b', name: '모아베이커리', note: '베이커리 3개 지점' },
  { id: 'c', name: '한빛피트니스', note: 'PT 스튜디오 2개 지점' },
  { id: 'd', name: '다온키즈영어', note: '초등 영어학원' }
];
// status: ok 정상 · warn 주의 · wait 자료 대기(업체 차례) · late 지연(일정 지남) · done 완료
const PROJECTS = [
  { id: 'a1', client: 'a', name: '홈페이지 리뉴얼', type: '홈페이지', stages: ['기획', '디자인', '개발', '검수', '오픈'], cur: 2, due: '2027-01-15', stageDue: '2027-01-06', status: 'ok',
    why: '개발 진행 중 — 메인·진료 안내 페이지 완료', updated: '2026-12-27',
    reqs: [{ who: 'us', t: '예약 페이지 개발', d: '2027-01-06' }],
    news: [['12-27', '메인 화면과 진료 안내 페이지 개발을 마쳤어요. 이번 주에 예약·오시는 길 페이지를 이어서 만들어요.']] },
  { id: 'a2', client: 'a', name: '예약 앱', type: '앱 (iOS · Android)', stages: ['기획', '디자인', '개발', '테스트', '출시'], cur: 1, due: '2027-02-20', stageDue: '2026-12-24', status: 'wait',
    why: '로고 원본 · 진료 시간표를 8일째 기다리고 있어요 — 받는 대로 디자인 확정', updated: '2026-12-26',
    reqs: [{ who: 'you', t: '로고 원본 파일 (AI · SVG)', since: '2026-12-20' }, { who: 'you', t: '진료 시간표 · 의료진 사진 6장', since: '2026-12-20' }, { who: 'us', t: '디자인 시안 2차', d: '자료 받은 뒤 3일' }],
    news: [['12-26', '디자인 1차 시안을 보냈어요. 로고 원본이 있어야 앱 아이콘과 첫 화면을 확정할 수 있어요.']] },
  { id: 'a3', client: 'a', name: '블로그 운영', type: '정기 · 월 8편', batch: { label: '12월분', done: 6, total: 8 }, stages: ['주제 확정', '작성', '확인', '발행'], cur: 1, due: '2026-12-31', status: 'ok',
    why: '12월 8편 중 6편 발행 · 2편 작성 중 (12/30 발행)', updated: '2026-12-27',
    reqs: [{ who: 'us', t: '12월 7·8편 발행', d: '2026-12-30' }],
    news: [['12-27', '12월 6번째 글 「겨울철 수족냉증」을 발행했어요.']] },
  { id: 'a4', client: 'a', name: '쇼츠 영상 12편', type: '영상 · 1차 12편', batch: { label: '1차', done: 9, total: 12 }, stages: ['기획', '촬영·편집', '고객 확인', '납품'], cur: 2, due: '2027-01-05', status: 'warn',
    why: '#10 시안 확인을 3일째 기다리고 있어요 — 확인되면 #11·#12 바로 편집', updated: '2026-12-25',
    reqs: [{ who: 'you', t: '쇼츠 #10 「침 맞는 날」 시안 확인', since: '2026-12-25' }, { who: 'us', t: '#11 · #12 편집', d: '2027-01-05' }],
    news: [['12-25', '쇼츠 #10 시안을 올렸어요. 자막·음악 확인 부탁드려요.']] },
  { id: 'b1', client: 'b', name: '브랜드 홈페이지', type: '홈페이지', stages: ['기획', '디자인', '개발', '검수', '오픈'], cur: 3, due: '2026-12-30', stageDue: '2026-12-29', status: 'warn',
    why: '오픈 이틀 전 — 최종 검수 의견을 12/29(내일)까지 주시면 12/30에 오픈해요', updated: '2026-12-27',
    reqs: [{ who: 'you', t: '최종 검수 의견 (메뉴 가격 · 지점 주소 확인)', since: '2026-12-27', deadline: '2026-12-29' }, { who: 'us', t: '도메인 연결 · 오픈', d: '2026-12-30' }],
    news: [['12-27', '검수용 사이트를 열었어요. 메뉴 가격과 지점 주소만 확인해 주시면 돼요.']] },
  { id: 'b2', client: 'b', name: '인스타 콘텐츠', type: '정기 · 월 12건', batch: { label: '12월분', done: 8, total: 12 }, stages: ['기획', '촬영·디자인', '확인', '게시'], cur: 1, due: '2026-12-26', status: 'late',
    why: '저희 쪽 일정이 2일 밀렸어요 — 남은 4건은 12/30까지 납품할게요', updated: '2026-12-28',
    reqs: [{ who: 'us', t: '12월 9~12번 게시물', d: '2026-12-30' }],
    news: [['12-28', '촬영 일정이 밀려 12월분 4건이 늦어졌어요. 죄송해요 — 12/30까지 모두 납품할게요.']] },
  { id: 'c1', client: 'c', name: '회원 관리 앱', type: '앱 (iOS · Android)', stages: ['기획', '디자인', '개발', '테스트', '출시'], cur: 2, due: '2027-02-10', stageDue: '2027-01-20', status: 'ok',
    why: '개발 진행 중 — 출석 체크 · PT 예약 기능 완료', updated: '2026-12-26',
    reqs: [{ who: 'us', t: '결제 · 회원권 기능 개발', d: '2027-01-20' }],
    news: [['12-26', '출석 체크와 PT 예약 기능을 만들었어요. 다음은 회원권 결제 기능이에요.']] },
  { id: 'c2', client: 'c', name: '유튜브 영상', type: '정기 · 월 4편', batch: { label: '12월분', done: 3, total: 4 }, stages: ['기획', '촬영·편집', '고객 확인', '업로드'], cur: 1, due: '2026-12-31', status: 'ok',
    why: '12월 4편 중 3편 업로드 · 마지막 편 편집 중 (12/30 업로드)', updated: '2026-12-24',
    reqs: [{ who: 'us', t: '12월 4편 「하체 루틴」 편집', d: '2026-12-30' }],
    news: [['12-24', '12월 3번째 영상 「초보자 스쿼트」를 올렸어요.']] },
  { id: 'c3', client: 'c', name: '지점 랜딩페이지', type: '홈페이지 · 1페이지', stages: ['기획', '디자인', '개발', '오픈'], cur: 4, due: '2026-12-18', status: 'done',
    why: '12/18 오픈 완료 · 무료 체험 신청 12건 접수', updated: '2026-12-18', reqs: [],
    news: [['12-18', '지점 랜딩페이지를 오픈했어요. 체험 신청은 카카오톡으로 바로 와요.']] },
  { id: 'd1', client: 'd', name: '학원 홈페이지', type: '홈페이지', stages: ['기획', '디자인', '개발', '검수', '오픈'], cur: 0, due: '2027-02-01', stageDue: '2026-12-26', status: 'wait',
    why: '강사 소개 · 커리큘럼 자료를 5일째 기다리고 있어요 — 받는 대로 기획 확정', updated: '2026-12-23',
    reqs: [{ who: 'you', t: '강사 소개 (사진 · 경력) 4명', since: '2026-12-23' }, { who: 'you', t: '학년별 커리큘럼 · 수강료표', since: '2026-12-23' }, { who: 'us', t: '사이트 구성안 확정', d: '자료 받은 뒤 2일' }],
    news: [['12-23', '사이트 구성안 초안을 보냈어요. 강사 소개와 커리큘럼 자료를 보내 주시면 확정할게요.']] },
  { id: 'd2', client: 'd', name: '상담 예약 챗봇', type: '카카오톡 챗봇', stages: ['기획', '대화 설계', '제작', '테스트', '오픈'], cur: 1, due: '2027-01-12', stageDue: '2026-12-30', status: 'warn',
    why: '질문 · 답변 목록 확인을 4일째 기다리고 있어요 — 12/30까지 주시면 일정대로 진행', updated: '2026-12-24',
    reqs: [{ who: 'you', t: '자주 묻는 질문 · 답변 목록 확인 (20개)', since: '2026-12-24', deadline: '2026-12-30' }, { who: 'us', t: '챗봇 제작', d: '2027-01-06' }],
    news: [['12-24', '상담 챗봇 질문·답변 20개 초안을 보냈어요. 학원 실제 정책과 맞는지 확인 부탁드려요.']] }
];
const MONEY = [
  { client: 'a', contract: 12400000, billed: 7200000, paid: 6000000 },
  { client: 'b', contract: 5800000, billed: 4300000, paid: 4300000 },
  { client: 'c', contract: 9600000, billed: 6400000, paid: 4800000 },
  { client: 'd', contract: 4200000, billed: 1260000, paid: 1260000 }
];

const cname = id => (CLIENTS.find(c => c.id === id) || {}).name || '';

// ===== 프로젝트 하나 → 진행 페이지(status.html) 데이터 모양으로 =====
// status.html?demo=portal&p=a2 에서 씀. 실제 구현에서는 프로젝트 링크(public_token)로 기존 public_status() 를 그대로 부름
const DESC = { '기획': '무엇을 어떻게 만들지 정하고 일정을 잡아요', '디자인': '화면 시안을 만들고 함께 확정해요', '개발': '확정된 디자인대로 실제로 만들어요',
  '테스트': '여러 기기에서 직접 써 보며 고쳐요', '출시': '스토어·사이트에 공개해요', '검수': '완성본을 직접 보시고 고칠 점을 한 번에 모아 주세요',
  '오픈': '도메인을 연결하고 공개해요', '작성': '이번 달 글을 쓰고 발행해요', '고객 확인': '보내 드린 시안을 확인해 주세요', '발행': '확정된 콘텐츠를 올려요',
  '업로드': '확정된 영상을 올려요', '촬영·편집': '촬영하고 편집해요', '촬영·디자인': '사진을 찍고 게시물을 디자인해요', '대화 설계': '질문과 답변 흐름을 정해요',
  '제작': '챗봇을 실제로 만들어요', '키워드·기획': '이번 달 주제와 키워드를 정해요' };
function toStatus(id) {
  const p = PROJECTS.find(x => x.id === id); if (!p) return null;
  const done = p.status === 'done', n = p.stages.length, cur = done ? n - 1 : p.cur;
  const iso = d => d.length <= 5 ? '2026-' + d + 'T10:00:00' : d + 'T10:00:00';
  let iid = 1; const items = [], stage_due = {}, stage_desc = {};
  p.stages.forEach((st, i) => {
    stage_desc[st] = DESC[st] || '';
    if (i < cur || done) items.push({ id: iid++, stage: st, side: 'we', title: st + ' 마무리', note: null, owner: null, due: null, done: true, done_at: '2026-12-01T10:00:00', submitted_at: null, answer: null, files: [], sort: 0 });
  });
  if (p.stageDue && !done) stage_due[p.stages[cur]] = p.stageDue;
  stage_due[p.stages[n - 1]] = p.due;
  const cs = p.stages[cur];
  if (p.batch) items.push({ id: iid++, stage: cs, side: 'we', title: p.batch.label + ' ' + p.batch.total + '건 중 ' + p.batch.done + '건 납품', note: null, owner: null, due: p.due, done: p.batch.done >= p.batch.total, done_at: null, submitted_at: null, answer: null, files: [], sort: 1 });
  p.reqs.forEach((r, k) => items.push({ id: iid++, stage: cs, side: r.who === 'you' ? 'client' : 'we', title: r.t,
    note: r.who === 'you' ? (r.since.slice(5).replace('-', '/') + '에 요청드렸어요') : (/^\d{4}-/.test(r.d || '') ? null : r.d || null),
    owner: null, due: r.who === 'you' ? (r.deadline || null) : (/^\d{4}-/.test(r.d || '') ? r.d : null), done: false, done_at: null, submitted_at: null, answer: null, files: [], sort: 10 + k }));
  const comments = p.news.map(([d, t], k) => ({ id: k + 1, stage: cs, deliverable_id: null, author: 'staff', name: 'Daniel', body: t, files: [], created_at: iso(d) }));
  return { kind: 'single', org_name: cname(p.client), request_type: p.type, status: done ? '완료' : cs, assignee: 'Daniel',
    created_at: '2026-11-20T10:00:00', stages: done ? p.stages.concat('완료') : p.stages, stage_desc, stage_due, unit_stages: [], deliverables: [],
    items, comments, site_url: null, upload_url: null, done_all: done };
}
window.PORTAL_DEMO = { PARTNER: '브릿지웍스', CLIENTS, PROJECTS, MONEY, toStatus };
})();
