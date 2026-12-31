/* ============================================================
   into.js — 캠프(INTO Global Education) 상담관리
   admin.html 안의 한 화면(#intoView)으로 동작합니다.
   admin.html 이 로그인 후 INTO.init({sb, me, setView}) 을 부르고,
   setView('into') 때 INTO.show() 를 부릅니다.
   데이터: aim.into_students / aim.into_config (supabase/40_into_camp.sql)
   ============================================================ */
(function(){
// 진행 단계: 접수·상담 → 계약금 입금 → 완납 → 출국 체크 (보드 위) / 종료 · 보류·취소 (보드 아래)
const STAGES=[['consult','접수·상담','문의·설명·미팅'],['deposit','계약금 입금','등록 확정'],['paid','완납','잔금 완료'],['prep','출국 체크','서류·항공·출국'],['done','종료','귀국·사후관리'],['hold','보류·취소','진행 중단']];
const BOARD_MAIN=['consult','deposit','paid','prep'], BOARD_BELOW=['done','hold'];
const SN={...Object.fromEntries(STAGES.map(s=>[s[0],s[1]])),inquiry:'접수·상담',onsite:'출국 체크'};   // 예전 값도 표시
const DOCS=[['passport','여권 확인'],['esta','ESTA'],['intl','국제선 항공'],['dom','국내선 항공'],['um','귀국 UM'],['ins','여행자보험'],['consent','입소·환불 동의서'],['travel','여행 동의서'],['medical','의료 위임장']];
const DS={todo:['미착수','c-amb'],prog:['진행 중','c-blu'],done:['완료','c-ok'],need:['확인 필요','c-warn'],na:['해당 없음','c-mute']};
const DORDER=['todo','prog','done','need','na'];
// 학생 저장: docs · agency · log는 화면에 불러온 값(base)과 달라진 것만 보내 서버에서 지금 값에 합침
// (그 사이 부모님이 서명해서 바뀐 서류 상태가 덮어써지지 않도록)
const snap=s=>({docs:Object.fromEntries(DOCS.map(([k])=>[k,docOf(s,k)])),agency:{...((s&&s.agency)||{})},logLen:((s&&s.log)||[]).length});
// 부모님이 온라인으로 낸 결과 (DB into_parent_docs와 같은 규칙) — 이 칸은 서버에서 잠겨 있어 화면에서도 못 바꾸게 표시
function lockOf(s){const P=primOf(s)||s;const L={};if(!P)return L;let ok=false,both=false,one=false,fa=false,mo=false,adult=false;
  for(const a of apps){if(a.student_id!==P.id||!['camp','sign'].includes(a.kind))continue;const d=a.data||{},g=d.signatures;
    if(d.consent===true&&d.refund_ack===true)ok=true;
    if(g&&typeof g==='object'){const ac=g.accompany||'';if(ac==='both')both=true;if((ac==='father'&&g.mother===true)||(ac==='mother'&&g.father===true))one=true;if(!ac){if(g.father===true)fa=true;if(g.mother===true)mo=true}}
    else if(d.consent_na===true)adult=true}
  if(ok)L.consent='done';
  if(fa&&mo){L.travel='done';L.medical='done'}else if(one){L.travel='done';L.medical='na'}else if(both||adult){L.travel='na';L.medical='na'}
  return L}
const LOCKMSG='부모님이 온라인으로 제출한 결과라 바꿀 수 없어요 (바꿔야 하면 그 신청서를 지우면 돼요)';
async function stuUpd(id,patch,base){const p={...patch},m={p_id:id,p_docs:{},p_agency:{},p_log:[]};
  if(p.docs){for(const k in p.docs)if(p.docs[k]!==base.docs[k])m.p_docs[k]=p.docs[k];delete p.docs}
  if(p.agency){for(const k in p.agency)if(!!p.agency[k]!==!!base.agency[k])m.p_agency[k]=p.agency[k];delete p.agency}
  if(p.log){m.p_log=p.log.slice(base.logLen);delete p.log}
  if(Object.keys(p).length){const r=await sb.from('into_students').update(p).eq('id',id);if(r.error)return r}
  if(Object.keys(m.p_docs).length||Object.keys(m.p_agency).length||m.p_log.length)return sb.rpc('into_student_merge',m);
  return {error:null}}
const DOC_STAGES=['deposit','paid','prep','onsite'];
const DEF={programs:['2026 가을 스쿨링','2027 겨울 스쿨링 1차','2027 겨울 스쿨링 2차'],owners:['본사 상담팀'],sources:['지인 소개','상담실장 소개 (B2C)','학원 연계 (B2B)','기타']};
const TABS=['dash','board','docs','notice','prog','work','fin','perm'];
const TNAME={notice:'안내 일정',dash:'대시보드',board:'캠프생 진행',docs:'출국 서류',prog:'캠프·세미나',work:'업무·매뉴얼',fin:'매출·정산',perm:'권한 관리'};
const AG=[['flight','항공권'],['esta','ESTA'],['ins','여행자보험']];
const agFee=n=>n>=3?60000:n===2?50000:n===1?30000:0;
const won=n=>Number(n||0).toLocaleString('ko-KR')+'원';
const PROF=[['name_en','영문 이름 (여권)','text'],['sex','성별','sex'],['birth','생년월일','date'],['student_phone','학생 연락처','tel'],['guardian_name_en','보호자 영문 성함','text'],['email','이메일','email'],['addr_ko','주소','text',1],['addr_en','영문 주소','text',1],['passport_expiry','여권 만료일','date']];
const FIELDS=['flight','name','grade','program','parent','phone','channel','source','partner_id','partner_note','owner','region','pay','next_date','next','stage'];

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmt=iso=>{if(!iso)return '';const d=new Date(iso);return (d.getMonth()+1)+'.'+d.getDate()+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
// 연속 참가(1차+2차): 같은 cont_group 카드끼리 연결. 계약금·수수료·인투유학·대행료·출국 서류는 첫 차수(cont_seq 1) 카드에서 한 번만
const primOf=s=>(s&&s.cont_group&&Number(s.cont_seq)>1)?(students.find(x=>x.cont_group===s.cont_group&&Number(x.cont_seq)===1)||null):null;
const contOf=s=>{if(!s||!s.cont_group)return null;const g=students.filter(x=>x.cont_group===s.cont_group).sort((a,b)=>(a.cont_seq||0)-(b.cont_seq||0));return g.length>1?{g,seq:Number(s.cont_seq)||1,n:g.length}:null};
const docOf=(s,k)=>{s=primOf(s)||s;return (s&&s.docs&&DS[s.docs[k]])?s.docs[k]:'todo'};
const docProg=s=>{const rel=DOCS.filter(([k])=>docOf(s,k)!=='na');return [rel.filter(([k])=>docOf(s,k)==='done').length,rel.length]};
const late=s=>s.next_date&&s.next_date<today()&&!['done','hold'].includes(s.stage);
const errMsg=e=>{const m=(e&&e.message)||'';return /permission|policy|42501/i.test(m+((e&&e.code)||''))?'권한이 없습니다.':(m||'처리하지 못했습니다. 잠시 후 다시 시도해 주세요.')};

let ctx=null, sb=null, me=null, level=null;
let students=[], cfg={...DEF}, people=[], names={}, staffAll=[];
let selId=null, isNew=false, tab='dash', busy=false, built=false, pendingStu=null;
const navPing=()=>{try{window.dispatchEvent(new Event('into-nav'))}catch(e){}};   // 새로고침해도 같은 화면으로 (admin.html이 주소에 기록)
let remitRows=[], pendingRemit=null;   // 학생 창 → 분배·송금으로 갈 때 미리 고를 학생   // 인투유학 장부의 미국 송금 (송금 번호 · 도착 확인)
let programs=[], tasks=[], docsList=[], payments=[], comms=[], expenses=[], expErr=false, payouts=[], tmpls=[], nlog=[], paySum={}, noticeErr=false, apps=[], appsErr=false, sfiles=[], sfilesErr=false, progSel=null, progKind='camp', workMode='tasks', workRegion='', finMode='pay';
const F={q:'',p:'',o:'',all:false};
try{const s=JSON.parse(localStorage.getItem('into-embed')||'{}');F.p=s.p||'';F.o=s.o||'';if(TABS.includes(s.t))tab=s.t}catch(e){}
const saveF=()=>{try{localStorage.setItem('into-embed',JSON.stringify({p:F.p,o:F.o,t:tab}))}catch(e){}};

const R=()=>document.getElementById('intoView');
const $=id=>document.getElementById('iv-'+id);
function toast(m){let t=document.getElementById('iv-toast');if(!t){t=document.createElement('div');t.id='iv-toast';t.setAttribute('role','status');document.body.appendChild(t)}
  t.textContent=m;t.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove('on'),2400)}

function css(){
  if(document.getElementById('iv-style'))return;
  const st=document.createElement('style');st.id='iv-style';
  st.textContent=`
#intoView .iv-ncard{border:1px solid var(--line);border-radius:14px;padding:12px 14px;margin-top:10px;background:var(--panel2)}
#intoView .iv-ncard.one{border-radius:10px;padding:5px 8px 5px 10px;margin-top:6px}
#intoView .iv-nrow{display:flex;align-items:center;gap:8px;min-width:0}
#intoView .iv-nt{display:flex;align-items:baseline;gap:8px;min-width:0;background:none;border:0;padding:0;color:var(--ink);cursor:pointer;text-align:left;font-size:.88rem}
#intoView .iv-nt b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#intoView .iv-nt span{font-size:.78rem;white-space:nowrap}
#intoView .iv-nstu{white-space:nowrap;font-size:.86rem;margin-left:4px}#intoView .iv-nstu small{color:var(--muted);font-weight:400}
#intoView .iv-nacts{margin-left:auto;display:flex;gap:6px;flex:none}
#intoView .iv-ghost.sm,#intoView .iv-btn.sm{height:28px;padding:0 10px;font-size:.78rem}
#intoView .iv-ncard.one .iv-nmsg{margin:6px 0 4px}
@media(max-width:700px){#intoView .iv-nrow{flex-wrap:wrap}#intoView .iv-nacts{margin-left:0;width:100%;justify-content:flex-end}}
#intoView .iv-tline{display:flex;align-items:center;gap:6px;min-width:0;font-size:.88rem}
#intoView .iv-tline b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
#intoView .iv-tline small{color:var(--muted);font-size:.74rem;white-space:nowrap}
#intoView .iv-tline .iv-chip{margin-left:auto;flex:none;font-size:.68rem;padding:1px 7px}
#intoView .iv-card.one{padding:7px 10px}
#intoView .iv-pmeta{display:flex;align-items:center;gap:8px}#intoView .iv-pmeta small{white-space:nowrap}#intoView .iv-pmeta .iv-bar2{flex:1;margin:0;min-width:30px}
#intoView .iv-ncard.late{border-color:rgba(255,138,122,.55)}
#intoView .iv-nmsg{white-space:pre-wrap;font:inherit;font-size:.86rem;line-height:1.6;color:var(--ink2);background:rgba(16,32,64,0.03);border-radius:10px;padding:10px 12px;margin:10px 0;max-height:220px;overflow:auto}
#intoView .iv-nbanner{display:flex;align-items:center;gap:10px;width:100%;text-align:left;cursor:pointer;font:inherit;color:var(--ink);margin-bottom:14px}
#intoView .iv-nbanner.late{border-color:rgba(255,138,122,.55)}
#iv-drawer .iv-paystat{display:flex;gap:10px;align-items:center;font-size:.84rem}
#iv-drawer .iv-paysum{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:10px 0}
#iv-drawer .iv-paysum div{background:rgba(16,32,64,0.04);border-radius:10px;padding:8px 10px}#iv-drawer .iv-paysum small{display:block;font-size:.7rem;color:var(--muted)}#iv-drawer .iv-paysum b{font-size:.86rem}
#iv-drawer .iv-payadd{display:grid;grid-template-columns:88px 1fr 132px auto;gap:6px}
#iv-drawer .iv-payadd select,#iv-drawer .iv-payadd input{min-width:0}
#iv-drawer .iv-split2 > div{display:flex;align-items:center;gap:8px;padding:7px 0;border-bottom:1px solid var(--line);font-size:.86rem}
#iv-drawer .iv-split2 > div > span:first-child{flex:1;color:var(--ink2)}
#iv-drawer .iv-split2 .iv-ghost{height:30px;padding:0 10px;font-size:.78rem}
#iv-drawer .iv-split2 .iv-spin{width:118px;height:32px;padding:0 8px;text-align:right;font-weight:700;border-radius:8px;border:1px solid var(--line2);background:var(--panel2);color:var(--ink)}
@media(max-width:560px){#iv-drawer .iv-split2>div{flex-wrap:wrap}#iv-drawer .iv-split2 .iv-spin{width:110px}}
.iv-app{border:1px solid var(--line2);border-radius:11px;padding:0 12px;margin:6px 0;background:rgba(16,32,64,0.02)}
.iv-app.new{border-color:rgba(224,162,58,.55);background:rgba(224,162,58,.07)}
.iv-app summary{display:flex;flex-wrap:wrap;align-items:center;gap:6px 10px;padding:10px 0;cursor:pointer;font-size:.88rem;list-style:none}
.iv-app summary::-webkit-details-marker{display:none}
.iv-app summary::before{content:'▸';color:var(--muted)}
.iv-app[open] summary::before{content:'▾'}
.iv-app[open]{padding-bottom:12px}
.iv-atab{width:100%;border-collapse:collapse;font-size:.84rem}
.iv-atab th{text-align:left;font-weight:600;color:var(--muted);padding:4px 10px 4px 0;white-space:nowrap;vertical-align:top;width:1%}
.iv-atab td{padding:4px 0;border-bottom:1px solid var(--line);word-break:break-all;user-select:text}
#intoView .iv-ghost.sm,#iv-drawer .iv-ghost.sm{height:32px;padding:0 11px;font-size:.8rem}
.iv-pchk{border-radius:10px;padding:9px 11px;margin-top:8px;background:rgba(16,32,64,0.04);font-size:.84rem}
.iv-pchk.bad{background:rgba(255,122,106,.12);border:1px solid rgba(255,138,122,.45)}
.iv-pchk.bad>b{color:#c8412f}
.iv-asel{height:32px;border-radius:8px;border:1px solid var(--line2);background:var(--panel2);color:var(--ink);padding:0 8px;font-size:.82rem;max-width:100%}
@media(max-width:560px){#iv-drawer .iv-paysum{grid-template-columns:repeat(2,minmax(0,1fr))}#iv-drawer .iv-payadd{grid-template-columns:1fr 1fr}}

#intoView{--camp:#2C4C8C;--campBg:rgba(44,76,140,.08);--campTag:#c27c0e;--warnc:#c8412f;--warnBg:rgba(255,122,106,.14);--okc:#12936a;--okBg:rgba(63,227,160,.12);--ambc:#a8741a;--ambBg:rgba(240,195,142,.13);--bluc:#1f4fb8;--bluBg:rgba(127,168,255,.14);--mutBg:rgba(16,32,64,0.06);--colbg:#eef1f6}
#intoView *{min-width:0}
#intoView .iv-head{display:flex;flex-wrap:wrap;align-items:center;gap:10px 12px;margin-bottom:14px}
#intoView .iv-head h2{margin:0;font-size:1.35rem;margin-right:auto}
#intoView .iv-head h2 small{font-size:.84rem;color:var(--muted);font-weight:600;margin-left:6px}
#intoView .iv-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:14px}
#intoView .iv-bar input,#intoView .iv-bar select{height:38px;border-radius:9px;border:1px solid var(--line2);background:var(--panel2);color:var(--ink);padding:0 12px;font-size:16px}
#intoView .iv-bar input[type=search]{width:220px}
#intoView .iv-bar .sp{flex:1}
#intoView .iv-btn{height:38px;padding:0 15px;border-radius:9px;border:0;background:var(--camp);color:#ffffff;font-weight:600;white-space:nowrap}
#intoView .iv-ghost,#iv-drawer .iv-ghost,.iv-modal .iv-ghost{height:38px;padding:0 13px;border-radius:9px;border:1px solid var(--line2);background:transparent;color:var(--ink);font-weight:600;white-space:nowrap}
#intoView .iv-money{background:var(--panel);border:1px solid var(--line);border-radius:18px;padding:18px 20px;margin-bottom:12px}
#intoView .iv-mh{margin:0 0 10px;font-size:.82rem;font-weight:700;color:var(--muted)}#intoView .iv-mh span{font-weight:600;font-size:.74rem;background:var(--soft,#f2f4f7);border-radius:6px;padding:2px 8px;margin-left:6px}
#intoView .iv-mh2{margin:16px 0 8px;font-size:.82rem;font-weight:700;color:var(--muted)}
#intoView .iv-flow{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:12px}
#intoView .iv-flow .fb{border-radius:14px;padding:12px 16px;min-width:0}
#intoView .iv-flow .fb small{display:block;font-size:.8rem;color:var(--muted);margin-bottom:3px}
#intoView .iv-flow .fb b{display:block;font-size:1.45rem;font-variant-numeric:tabular-nums;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#intoView .iv-flow .fb span{display:block;font-size:.76rem;color:var(--muted);margin-top:3px}
#intoView .iv-flow .in{background:#f1f5fc}#intoView .iv-flow .in b{color:#2C4C8C}
#intoView .iv-flow .out{background:#fbf3ea}#intoView .iv-flow .out b{color:#a8641a}
#intoView .iv-flow .keep{background:#eaf6ef}#intoView .iv-flow .keep b{color:#1f7a4d}
#intoView .iv-flow .keep.neg{background:#fdeceb}#intoView .iv-flow .keep.neg b{color:#c8412f}
#intoView .iv-flow .op{font-style:normal;font-size:1.3rem;color:var(--muted);font-weight:300}
#intoView .iv-mbar{display:flex;height:30px;border-radius:9px;overflow:hidden;background:#eef1f5}
#intoView .iv-mbar i{display:flex;align-items:center;justify-content:center;font-style:normal;font-size:.72rem;font-weight:700;color:#fff;white-space:nowrap;overflow:hidden;min-width:0}
#intoView .iv-mleg{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-top:10px}
#intoView .iv-mleg div{font-size:.78rem;color:var(--muted);min-width:0}#intoView .iv-mleg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:6px;vertical-align:-1px}
#intoView .iv-mleg b{display:block;color:var(--ink);font-size:.95rem;font-variant-numeric:tabular-nums;margin-top:2px}
#intoView .iv-mleg em{display:block;font-style:normal;font-size:.72rem;color:var(--muted);margin-top:1px}
#intoView .iv-todo{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:12px}
#intoView .iv-todo button{display:flex;align-items:center;justify-content:space-between;gap:8px;text-align:left;background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:11px 14px;font:inherit;color:var(--ink);cursor:pointer;min-width:0}
#intoView .iv-todo small{display:block;font-size:.78rem;color:var(--muted)}#intoView .iv-todo b{font-variant-numeric:tabular-nums;font-size:1.02rem}
#intoView .iv-todo em{font-style:normal;font-size:.74rem;font-weight:700;color:#2C4C8C;white-space:nowrap}
#intoView .iv-todo .ok b{color:#1f7a4d}#intoView .iv-todo .ok em{color:#1f7a4d}
#intoView .iv-todo .warn{background:#fffaf2;border-color:#f1d9b6}#intoView .iv-todo .warn b{color:#a8641a}
#intoView .iv-mwarn{margin:0 0 12px;font-size:.84rem;color:#a8641a;background:#fff7ec;border:1px solid #f1d9b6;border-radius:12px;padding:10px 14px}
@media(max-width:860px){#intoView .iv-flow{grid-template-columns:1fr}#intoView .iv-flow .op{display:none}#intoView .iv-todo{grid-template-columns:1fr 1fr}#intoView .iv-todo button{flex-direction:column;align-items:flex-start}#intoView .iv-mleg{grid-template-columns:1fr 1fr}#intoView .iv-mbar i{font-size:0}#intoView .iv-money{padding:14px}}
#intoView .iv-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}
#intoView .iv-stat{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px 16px}
#intoView .iv-stat b{display:block;font-size:1.6rem;letter-spacing:-.02em}
#intoView .iv-stat span{font-size:.8rem;color:var(--muted)}
#intoView .iv-stat.alert b{color:var(--warnc)}
#iv-drawer .iv-ac{position:relative;display:block}
#iv-drawer .iv-ac input{width:100%}
#iv-drawer .iv-acl{position:absolute;left:0;right:0;top:calc(100% + 4px);z-index:40;background:#fff;border:1px solid var(--line2);border-radius:12px;box-shadow:0 10px 28px rgba(16,24,40,.14);padding:4px;display:none;max-height:280px;overflow:auto}
#iv-drawer .iv-acl.on{display:block}
#iv-drawer .iv-acl button{display:flex;align-items:center;gap:10px;width:100%;border:0;background:none;padding:9px 10px;border-radius:8px;font:inherit;font-size:.92rem;color:var(--ink);text-align:left;cursor:pointer}
#iv-drawer .iv-acl button:hover,#iv-drawer .iv-acl button.on{background:#f1f5fc}
#iv-drawer .iv-acl button b{color:#1f3f73}
#iv-drawer .iv-acl small{color:var(--muted);font-size:.78rem}
#iv-drawer .iv-acl em{margin-left:auto;flex:0 0 auto;font-style:normal;font-size:.72rem;color:var(--muted);background:#f2f4f7;border-radius:999px;padding:2px 8px}
#iv-drawer .iv-acl em.acc{color:#1f7a4d;background:#e6f4ec;font-weight:600}
#iv-drawer .iv-ach{font-size:.76rem;color:var(--muted);min-height:1em}
#iv-drawer .iv-ach.acc{color:#1f7a4d}
#intoView .iv-note{font-size:.88rem;padding:10px 14px;border-radius:10px;background:var(--ambBg);color:var(--ambc);margin-bottom:12px}
#intoView .iv-note:empty{display:none}
#intoView .iv-boardwrap{overflow-x:auto;scroll-snap-type:x proximity;padding-bottom:8px}
#intoView .iv-board{display:flex;gap:10px;min-height:420px}
#intoView .iv-col{flex:0 0 228px;background:var(--colbg);border:1px solid var(--line);border-radius:12px;padding:10px 8px;display:flex;flex-direction:column;gap:8px;scroll-snap-align:start}
#intoView .iv-colh{display:flex;justify-content:space-between;align-items:baseline;padding:2px 4px;font-weight:700;font-size:.9rem}
#intoView .iv-colh em{font-style:normal;font-size:.75rem;color:var(--muted);font-weight:500}
#intoView .iv-colsub{font-size:.75rem;color:var(--muted);padding:0 4px;margin-top:-6px}
#intoView .iv-card{text-align:left;width:100%;background:var(--panel);border:1px solid var(--line);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:4px;color:var(--ink)}
#intoView .iv-card:hover{border-color:var(--camp)}
#intoView .iv-card.sel{outline:2px solid var(--camp);outline-offset:-1px}
#intoView .iv-card[draggable=true]{cursor:grab}#intoView .iv-card.dragging{opacity:.4;cursor:grabbing}
#intoView .iv-fnote{display:flex;align-items:center;gap:8px;margin:0 0 10px;padding:9px 14px;border-radius:10px;background:#eaf0fb;border:1px solid #cfdaf0;color:#0F2453;font-size:.86rem}
#intoView .iv-fnote.iv-hide{display:none}
#intoView .iv-fnote .iv-linkb{margin-left:auto;font-weight:700;color:#0F2453;text-decoration:underline}
#intoView .iv-board2{display:block;min-height:0}
#intoView .iv-cols{display:flex;gap:10px;min-height:380px}
#intoView .iv-cols .iv-col{flex:1 1 240px;min-width:228px}
#intoView .iv-below{display:flex;gap:10px;margin-top:12px}
#intoView .iv-below .iv-col{flex:3 1 0;min-width:0;background:var(--panel)}#intoView .iv-below .iv-col.hold{flex:1 1 0}
#intoView .iv-cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:8px}
@media(max-width:900px){#intoView .iv-below{flex-direction:column}}
#intoView .iv-col.over{outline:2px dashed var(--camp);outline-offset:-2px;background:var(--campBg)}
#intoView .iv-cname{font-weight:700;font-size:.95rem}
#intoView .iv-cname small{font-weight:400;color:var(--muted);font-size:.75rem;margin-left:4px}
#intoView .iv-board2 .iv-card{padding:7px 10px;gap:3px;border-radius:9px}
#intoView .iv-board2 .iv-card.one{padding:6px 10px;gap:0}
#intoView .iv-board2 .iv-col.wide .iv-cards{grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:6px}
#intoView .iv-board2 .iv-col{gap:6px}
#intoView .iv-board2 .iv-cname{display:flex;align-items:center;gap:5px;font-size:.88rem;min-width:0}
#intoView .iv-board2 .iv-cname b{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#intoView .iv-board2 .iv-cname small{margin-left:0;white-space:nowrap}
#intoView .iv-board2 .iv-cpay{margin-left:auto;flex:none}
#intoView .iv-board2 .iv-chip{font-size:.68rem;padding:1px 7px}
#intoView .iv-cline{font-size:.76rem;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#intoView .iv-cline b{color:var(--ink2,#3d4757);font-weight:600}
#intoView .iv-board2 .iv-cfoot{flex-wrap:nowrap;gap:4px;font-size:.7rem;overflow:hidden}
#intoView .iv-cwho{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
#intoView .iv-cprog{font-size:.75rem;font-weight:500;color:var(--muted)}
#intoView .iv-cnext{font-size:.82rem;color:var(--muted);line-height:1.4}
#intoView .iv-cfoot{display:flex;flex-wrap:wrap;gap:5px;align-items:center;font-size:.75rem;color:var(--muted)}
#intoView .iv-empty{font-size:.82rem;color:var(--muted);padding:6px 4px}
#intoView .iv-hero{background:var(--panel);border:1px dashed var(--line2);border-radius:14px;padding:28px;text-align:center;color:var(--muted);flex:1}
#intoView .iv-hero b{display:block;color:var(--ink);font-size:1.05rem;margin-bottom:4px}
.iv-chip{display:inline-flex;align-items:center;font-size:.75rem;font-weight:600;padding:2px 8px;border-radius:999px;white-space:nowrap}
.iv-chip.c-warn{background:rgba(255,122,106,.14);color:#c8412f}.iv-chip.c-ok{background:rgba(63,227,160,.12);color:#12936a}.iv-chip.c-amb{background:rgba(240,195,142,.13);color:#a8741a}.iv-chip.c-blu{background:rgba(127,168,255,.14);color:#1f4fb8}.iv-chip.c-mute{background:rgba(16,32,64,0.06);color:#6b7487}.iv-chip.c-camp{background:rgba(224,162,58,.14);color:#2C4C8C}
#intoView .iv-tbox{background:var(--panel);border:1px solid var(--line);border-radius:14px;overflow-x:auto}
#intoView .iv-dt{border-collapse:collapse;width:100%;font-size:.88rem}
#intoView .iv-dt.wide{min-width:980px}
#intoView .iv-dt th{text-align:left;font-size:.75rem;font-weight:600;color:var(--muted);background:var(--colbg);padding:10px;white-space:nowrap}
#intoView .iv-dt th small{display:block;font-weight:500}
#intoView .iv-dt td{padding:6px 10px;border-top:1px solid var(--line);vertical-align:middle}
#intoView .iv-dt td.nw{white-space:nowrap}
#intoView .iv-dt td.nm{white-space:nowrap}
#intoView .iv-dt td.nm b{display:inline}
#intoView .iv-dt td.nm span{font-size:.75rem;color:var(--muted);margin-left:6px}
/* 출국 서류 표: 학생 한 줄 (프로그램·단계는 이름에 마우스를 올리면) */
#intoView #iv-dTable td{padding:5px 10px}
#intoView #iv-dTable td.nm{white-space:nowrap}
#intoView #iv-dTable td.nm b{display:inline}
#intoView #iv-dTable td.nm small{font-size:.75rem;color:var(--muted);margin-left:5px}
#intoView #iv-dTable .iv-prog{display:inline-block;min-width:38px}
#intoView #iv-dTable .iv-bar2{display:inline-block;vertical-align:middle;margin:0 0 0 6px;width:60px}
#intoView #iv-dTable .iv-cell{min-height:26px;padding:2px 10px}
#intoView .iv-dt select,#intoView .iv-dt input{height:34px;border:1px solid var(--line2);border-radius:8px;background:var(--panel2);color:var(--ink);padding:0 8px;font-size:.85rem}
#intoView .iv-dt select:disabled,#intoView .iv-dt input:disabled{opacity:.35}
#intoView .iv-cell{border:0;min-height:32px;padding:4px 10px;cursor:pointer}
#intoView .iv-cell.iv-lock{cursor:not-allowed}
#intoView .iv-pdocs{display:grid;grid-template-columns:repeat(auto-fill,minmax(260px,1fr));gap:6px 14px;margin-top:10px}#intoView .iv-pdoc{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:4px 10px;text-align:left;border:1px solid var(--line);background:transparent;border-radius:10px;padding:8px 10px;cursor:pointer;color:var(--ink);font:inherit}#intoView .iv-pdoc:hover{background:rgba(127,127,127,.08)}#intoView .iv-pdoc .nm{font-weight:600;font-size:.84rem}#intoView .iv-pdoc b{font-size:.84rem}#intoView .iv-pdoc b.ok{color:#1f8f55}#intoView .iv-pdoc small{grid-column:1/-1;color:var(--muted);font-size:.74rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#intoView .iv-pdoc .iv-bar2{display:block;width:auto;margin:0}#intoView .iv-dup{font-style:normal;font-size:.72rem;color:#b26a00;background:#fff4e0;border-radius:6px;padding:1px 6px;margin-left:6px;white-space:nowrap}
#intoView .iv-cellw{display:inline-flex;align-items:center;gap:2px}#intoView .iv-clip{border:0;background:transparent;cursor:pointer;font-size:.78rem;padding:2px 4px;border-radius:6px;color:var(--muted)}#intoView .iv-clip:hover{background:rgba(127,127,127,.15)}
#iv-drawer .iv-fbox{margin:8px 0;padding:10px 12px;border:1px solid var(--line,#e5e7eb);border-radius:10px}#iv-drawer .iv-flist{list-style:none;margin:8px 0 0;padding:0}#iv-drawer .iv-flist li{display:flex;flex-wrap:wrap;align-items:center;gap:4px 10px;padding:6px 0;border-top:1px dashed var(--line,#e5e7eb)}#iv-drawer .iv-flist li small{font-size:.75rem}#iv-drawer .iv-fact{margin-left:auto;display:flex;gap:4px}#iv-drawer .iv-fbox .iv-prow{display:flex;align-items:center;gap:8px;flex-wrap:wrap}#iv-drawer .iv-fbox label.iv-ghost{display:inline-flex;align-items:center}
#intoView .iv-bar2{height:6px;border-radius:9px;background:var(--mutBg);overflow:hidden;width:80px;margin-top:4px}
#intoView .iv-bar2 i{display:block;height:100%;background:var(--okc)}
#intoView .iv-help{display:flex;flex-wrap:wrap;gap:10px;align-items:center;font-size:.84rem;color:var(--muted);margin-bottom:10px}
#intoView .iv-help label{display:flex;gap:6px;align-items:center;min-height:40px}
#intoView .iv-help input{width:18px;height:18px;accent-color:#2C4C8C}
#iv-drawer{position:fixed;top:0;right:0;bottom:0;width:min(440px,100%);background:var(--panel);border-left:1px solid var(--line2);z-index:70;overflow-y:auto;padding:18px;transform:translateX(105%);transition:transform .18s;box-shadow:-30px 0 60px -30px rgba(0,0,0,.6)}
#iv-drawer.open{transform:none}
#iv-drawer .dh{display:flex;align-items:center;gap:8px;margin-bottom:12px}
#iv-drawer .dh h2{font-size:1.15rem;margin:0 auto 0 0}
#iv-drawer .x{width:38px;height:38px;border-radius:9px;border:1px solid var(--line2);background:transparent;color:var(--ink);font-size:1.2rem}
#iv-drawer .grid,.iv-modal .grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
#iv-drawer .full,.iv-modal .full{grid-column:1/-1}
#iv-drawer label.f,.iv-modal label.f{display:flex;flex-direction:column;gap:4px;font-size:.8rem;color:var(--muted);font-weight:500}
#iv-drawer label.f input,#iv-drawer label.f select,#iv-drawer label.f textarea,.iv-modal label.f textarea{height:40px;border:1px solid var(--line2);border-radius:9px;background:var(--panel2);padding:0 10px;font-size:16px;color:var(--ink)}
#iv-drawer label.f textarea,.iv-modal label.f textarea{height:auto;min-height:72px;padding:8px 10px;resize:vertical}
#iv-drawer .sec{font-size:.82rem;font-weight:700;margin:16px 0 8px}
#iv-drawer .stagebar{display:flex;gap:6px}
#iv-drawer .stagebar select{flex:1;height:40px;border:1px solid var(--line2);border-radius:9px;background:var(--panel2);color:var(--ink);padding:0 10px;font-size:16px}
#iv-drawer .arrow{width:40px;height:40px;border-radius:9px;border:1px solid var(--line2);background:var(--panel2);color:var(--ink)}
#iv-drawer .acts,.iv-modal .acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
#iv-drawer .iv-btn,.iv-modal .iv-btn{height:38px;padding:0 15px;border-radius:9px;border:0;background:#2C4C8C;color:#ffffff;font-weight:600}
#iv-drawer .danger,#intoView .danger{color:#c8412f;border-color:#c8412f}
#iv-drawer .confirm{margin-top:10px;padding:12px;border-radius:10px;background:rgba(255,122,106,.14);color:#c8412f;font-size:.88rem}
#iv-drawer .log{list-style:none;padding:0 0 0 14px;border-left:2px solid var(--line2)}
#iv-drawer .log li{position:relative;padding:0 0 12px 4px;font-size:.88rem;white-space:pre-wrap;overflow-wrap:anywhere}
#iv-drawer .log li::before{content:"";position:absolute;left:-21px;top:6px;width:10px;height:10px;border-radius:50%;background:var(--panel);border:2px solid #2C4C8C}
#iv-drawer .log small{display:block;color:var(--muted);font-size:.75rem}
#iv-shade{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:69;display:none}
#iv-shade.on{display:block}
.iv-modal{position:fixed;inset:0;background:rgba(0,0,0,.6);display:none;align-items:center;justify-content:center;padding:16px;z-index:80}
.iv-modal.on{display:flex}
.iv-modal .box{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:20px;width:min(520px,100%);max-height:90vh;overflow-y:auto}
.iv-modal h2{font-size:1.1rem;margin:0 0 6px}.iv-modal p{font-size:.82rem;color:var(--muted);margin:0 0 12px}
.iv-hide{display:none!important}
#iv-drawer .iv-signbox.hide{display:none}#iv-drawer .iv-signbox{margin:10px 0 4px;padding:10px 12px;border:1px dashed #e0b676;border-radius:10px;background:#fffaf1}#iv-drawer .iv-signbox.ok{border-color:#9fd3b5;background:#f3fbf6}
#iv-drawer .iv-signbox b{display:flex;align-items:center;gap:6px;font-size:.88rem}#iv-drawer .iv-signbox small{display:block;color:var(--muted);font-size:.78rem;margin-top:3px}
.iv-sgl{list-style:none;margin:0;padding:0;max-height:52vh;overflow:auto;border:1px solid var(--line);border-radius:10px}.iv-sgl li{display:flex;align-items:center;gap:10px;padding:8px 12px;border-top:1px solid var(--line);font-size:.86rem}.iv-sgl li:first-child{border-top:0}.iv-sgl li span{flex:1;min-width:0}.iv-sgl li small{color:var(--muted)}
.iv-modal label.chk{display:flex;align-items:center;gap:8px;font-size:.88rem;margin:4px 0}.iv-modal label.chk input{width:18px;height:18px;accent-color:#2C4C8C}
.iv-modal .iv-drop{display:block;border:2px dashed var(--line2);border-radius:12px;padding:16px;text-align:center;font-size:.86rem;color:var(--muted);cursor:pointer;margin:8px 0}.iv-modal .iv-drop input{display:none}
#iv-toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:#1d2433;border:1px solid var(--line2);color:#fff;padding:10px 16px;border-radius:10px;font-size:.88rem;opacity:0;transition:opacity .2s;pointer-events:none;z-index:90}
#iv-toast.on{opacity:1}
#iv-drawer .iv-agrow{display:flex;flex-wrap:wrap;gap:14px}
.iv-ag,.iv-ckrow{display:flex!important;flex-direction:row!important;align-items:center;gap:8px;font-size:.9rem;color:var(--ink)!important;min-height:40px}
.iv-ag input,.iv-ckrow input{width:18px;height:18px;accent-color:#2C4C8C}
.iv-modal label.f input,.iv-modal label.f select{height:40px;border:1px solid var(--line2);border-radius:9px;background:var(--panel2);padding:0 10px;font-size:16px;color:var(--ink)}
.iv-modal .danger{color:#c8412f;border-color:#c8412f}
.iv-modal h4,#intoView h4{font-size:.82rem;margin:14px 0 6px;color:var(--muted)}
.iv-hist{margin-top:14px;border-top:1px solid var(--line);padding-top:4px}
.iv-hrow{display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid var(--line);font-size:.86rem}
.iv-x{border:0;background:transparent;color:var(--muted);font-size:1rem;min-width:28px;min-height:28px;border-radius:6px;cursor:pointer}
.iv-x:hover{color:#c8412f}
.iv-muted{color:var(--muted);font-size:.85rem}
#intoView .iv-panel{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin-bottom:14px}
#intoView .iv-panel h3{font-size:.95rem;margin:0 0 12px}
#intoView .iv-grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:14px}
#intoView .iv-grid2>.iv-panel{margin-bottom:0}
#intoView .iv-grid2{margin-bottom:14px}
#intoView .iv-tl{overflow-x:auto}
#intoView .iv-tlaxis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));margin-left:190px;min-width:560px;font-size:.75rem;color:var(--muted);border-bottom:1px solid var(--line);padding-bottom:6px}
#intoView .iv-tlrow{display:flex;align-items:center;min-height:36px;border-bottom:1px dashed var(--line);min-width:750px}
#intoView .iv-tllab{flex:0 0 190px;text-align:left;background:none;border:0;color:var(--ink);padding:4px 8px 4px 0;cursor:pointer}
#intoView .iv-tllab{display:flex;align-items:baseline;gap:6px;min-width:0}#intoView .iv-tllab b{font-size:.85rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}#intoView .iv-tllab span{font-size:.72rem;color:var(--muted);white-space:nowrap}
#intoView .iv-tltrack{flex:1;position:relative;height:44px}
#intoView .iv-today{position:absolute;top:0;bottom:0;width:2px;background:#c8412f}
#intoView .iv-tlbar{position:absolute;top:10px;height:24px;border-radius:7px;background:var(--campTag);color:#ffffff;font-size:.72rem;font-weight:700;display:flex;align-items:center;padding:0 8px;white-space:nowrap;overflow:hidden}
#intoView .iv-tlbar.sem{background:#2c5fd6}
#intoView .iv-dl,#intoView .iv-act,#intoView .iv-doc{display:flex;align-items:center;gap:12px;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--line);color:var(--ink);padding:10px 2px;cursor:pointer;font-size:.88rem}
#intoView .iv-dl:last-child,#intoView .iv-act:last-child,#intoView .iv-doc:last-child{border-bottom:0}
#intoView .iv-dl b,#intoView .iv-doc b{display:block}#intoView .iv-dl small,#intoView .iv-doc small,#intoView .iv-act small{display:block;color:var(--muted);font-size:.75rem}
/* 대시보드 목록 한 줄: 제목 옆에 작은 설명 */
#intoView .iv-dl{padding:7px 2px}#intoView .iv-dl>span:last-child{display:flex;align-items:baseline;gap:8px;min-width:0}
#intoView .iv-dl b{display:inline;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}#intoView .iv-dl small{display:inline;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
#intoView .iv-act{padding:7px 2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#intoView .iv-act small{display:inline;margin-left:8px}
#intoView .iv-doc .iv-chip{margin-left:auto}
#intoView .iv-act{display:block}
#intoView .iv-dd{flex:0 0 64px;font-weight:600;font-size:.8rem;color:#b45309}#intoView .iv-dd.late{color:#c8412f}
#intoView .iv-team{display:grid;grid-template-columns:minmax(0,210px) minmax(0,1fr) 54px;gap:12px;align-items:center;padding:8px 0}
#intoView .iv-team b{font-size:.88rem}#intoView .iv-team small{color:var(--muted);font-size:.72rem;margin-left:6px}#intoView .iv-team{padding:5px 0}#intoView .iv-team>span:first-child{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#intoView .iv-bar2.wide{width:100%;margin:0}
#intoView .iv-num{font-size:.8rem;color:var(--muted);text-align:right}
#intoView .iv-split{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start}
#intoView .iv-plist{flex:1 1 280px;max-width:360px;display:flex;flex-direction:column;gap:8px}
#intoView .iv-pright{flex:999 1 480px;min-width:0}
#intoView .iv-seg2{display:inline-flex;gap:3px;background:var(--panel2);border:1px solid var(--line2);border-radius:10px;padding:3px;flex-wrap:wrap}
#intoView .iv-seg2 button{height:32px;padding:0 12px;border:0;border-radius:7px;background:transparent;color:var(--ink2);font-weight:600;font-size:.84rem}
#intoView .iv-seg2 button.on{background:var(--ink);color:#fff}
#intoView .iv-chipb{height:30px;padding:0 12px;border:1px solid var(--line2);border-radius:16px;background:var(--panel);color:var(--ink2);font-weight:600;font-size:.82rem;cursor:pointer}
#intoView .iv-chipb.on{background:#2C4C8C;border-color:#2C4C8C;color:#fff}
#intoView .fxnote{font-size:.76rem;color:var(--muted);margin:0 8px}
/* 프로그램별 순이익 — 휴대폰에서는 프로그램마다 카드 */
@media(max-width:720px){
  #intoView .iv-progbox{overflow:visible;border:0;background:transparent}
  #intoView .iv-progt,#intoView .iv-progt tbody{display:block;width:100%}
  #intoView .iv-progt thead{display:none}
  #intoView .iv-progt tr{display:grid;grid-template-columns:1fr 1fr;gap:10px 14px;padding:14px 16px;margin-bottom:10px;border:1px solid var(--line);border-radius:14px;background:var(--panel)}
  #intoView .iv-progt tr.tot{background:#f1f5fc;border-color:#9db4e6}
  #intoView .iv-progt td{display:flex;flex-direction:column;gap:2px;padding:0!important;border:0!important;text-align:left!important;white-space:normal;font-size:.9rem}
  #intoView .iv-progt td::before{content:attr(data-l);font-size:.72rem;font-weight:500;color:var(--muted)}
  #intoView .iv-progt td.nm{grid-column:1/-1;flex-direction:row;align-items:baseline;gap:8px;padding-bottom:8px!important;border-bottom:1px solid var(--line)!important}
  #intoView .iv-progt td.nm::before{display:none}
  #intoView .iv-progt td.nm b{font-size:1rem}
  #intoView .iv-progt td.net{grid-column:1/-1;order:-1;font-size:1.25rem}
  #intoView .iv-progt td.nm{order:-2}
}
#intoView .fxauto{border:0;background:none;color:#2C4C8C;text-decoration:underline;font:inherit;cursor:pointer;padding:0}
#intoView .iv-pcard{text-align:left;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:8px 12px;color:var(--ink);display:flex;flex-direction:column;gap:4px;cursor:pointer}
#intoView .iv-pcard.sel{outline:2px solid #2C4C8C;outline-offset:-1px}
#intoView .iv-pcard small{color:var(--muted);font-size:.75rem}
#intoView .iv-prow{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
#intoView .iv-prow .iv-chip{margin-left:auto}
#intoView .iv-capb{display:flex;flex-direction:column;gap:4px;font-size:.75rem;color:var(--muted)}
#intoView .iv-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:14px}
#intoView .iv-facts>div{border:1px solid var(--line);border-radius:10px;padding:10px 12px}
#intoView .iv-facts small{display:block;color:var(--muted);font-size:.72rem}#intoView .iv-facts b{display:block;font-size:.95rem;margin-top:2px}
#intoView .iv-pre{white-space:pre-wrap;font-size:.86rem;color:var(--ink2);margin:0}
#intoView .iv-chk{display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid var(--line);font-size:.88rem}
#intoView .iv-chk input{width:18px;height:18px;accent-color:#2C4C8C}
#intoView .iv-chk small{margin-left:auto;color:var(--muted);font-size:.75rem}
#intoView .iv-inline{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
#intoView .iv-inline input,#intoView .iv-inline select{height:36px;border:1px solid var(--line2);border-radius:8px;background:var(--panel2);color:var(--ink);padding:0 10px;font-size:16px}
#intoView .iv-inline input{flex:1 1 180px}
#intoView .iv-card.late{border-left:3px solid #c8412f}
#intoView .iv-linkb{background:none;border:0;color:var(--ink);padding:0;cursor:pointer;text-align:left}
#intoView .iv-linkb:hover b{text-decoration:underline}
@media(prefers-reduced-motion:reduce){#iv-drawer,#iv-toast{transition:none}}
@media(max-width:600px){#intoView .iv-bar input[type=search]{flex:1 1 100%;width:auto}#intoView .iv-col{flex-basis:80vw}#iv-drawer .grid{grid-template-columns:minmax(0,1fr)}}
`;
  document.head.appendChild(st);
}

/* ---------- 화면 골격 ---------- */
function build(){
  const r=R();
  r.innerHTML=`
  <div class="iv-head"><h2 id="iv-title"><svg class="ic"><use href="#i-backpack"/></svg> 캠프</h2></div>
  <div class="iv-note" id="iv-note" role="status"></div>
  <section class="iv-stats" aria-label="요약">
    <div class="iv-stat"><b id="iv-sTotal">–</b><span>진행 중 (종료·보류 제외)</span></div>
    <div class="iv-stat"><b id="iv-sNew">–</b><span>최근 7일 신규 문의</span></div>
    <div class="iv-stat"><b id="iv-sReg">–</b><span>등록 확정 (계약금 이상)</span></div>
    <div class="iv-stat alert"><b id="iv-sLate">–</b><span>후속 연락 지연</span></div>
  </section>
  <div class="iv-bar" id="iv-filters">
    <label class="iv-sr" for="iv-q" style="position:absolute;left:-9999px">검색</label><input id="iv-q" type="search" placeholder="이름·학부모·연락처">
    <label for="iv-fp" style="position:absolute;left:-9999px">프로그램</label><select id="iv-fp"></select>
    <label for="iv-fo" style="position:absolute;left:-9999px">담당자</label><select id="iv-fo"></select>
    <span class="sp"></span>
    <button type="button" class="iv-ghost" id="iv-set">목록 설정</button>
    <button type="button" class="iv-btn" id="iv-new">+ 학생 등록</button>
  </div>
  <div class="iv-fnote iv-hide" id="iv-fnote" role="status"></div>
  <div id="iv-boardV" class="iv-boardwrap"><div class="iv-board iv-board2" id="iv-board" aria-label="캠프생 진행 보드"></div></div>
  <div id="iv-docsV" class="iv-hide">
    <div class="iv-help"><span>칸을 누르면 상태가 바뀝니다: 미착수 → 진행 중 → 완료 → 확인 필요 → 해당 없음 · 🔒는 부모님이 온라인으로 낸 결과라 바뀌지 않아요</span><label><input type="checkbox" id="iv-all">상담 중인 학생도 보기</label><button type="button" class="iv-ghost sm" id="iv-signAll" style="margin-left:auto"><svg class="ic"><use href="#i-pen"/></svg> 동의서 서명 안내</button></div>
    <div class="iv-tbox"><table class="iv-dt wide" id="iv-dTable"></table></div>
  </div>
  <div id="iv-dashV" class="iv-hide"></div>
  <div id="iv-noticeV" class="iv-hide"></div>
  <div id="iv-progV" class="iv-hide"></div>
  <div id="iv-workV" class="iv-hide"></div>
  <div id="iv-finV" class="iv-hide"></div>
  <div id="iv-permV" class="iv-hide">
    <div class="iv-help"><span>캠프 권한 — 캠프 직원: 학생·서류 전체 관리 (직원 관리의 ‘소속 회사 · INTO 캠프·유학’과 같음) / 파트너: 본인이 소개한 학생만 (im.imamericagroup.com/into.html 에서 로그인). 매출·정산은 총관리자만 볼 수 있고, 총관리자는 이 목록에 나오지 않습니다.</span></div>
    <div class="iv-tbox"><table class="iv-dt" id="iv-pTable"></table></div>
  </div>`;
  // 상세 패널·설정창은 body에 (화면 전환과 무관하게 위에 뜨도록)
  if(!document.getElementById('iv-drawer')){
    const wrap=document.createElement('div');
    wrap.innerHTML=`
  <div id="iv-shade"></div>
  <aside id="iv-drawer" aria-label="학생 상세" aria-hidden="true">
    <div class="dh"><h2 id="iv-dTitle">새 상담</h2><span class="iv-chip c-camp" id="iv-dChip"></span><button class="x" id="iv-dClose" type="button" aria-label="닫기">×</button></div>
    <form id="iv-form" autocomplete="off">
      <div class="stagebar"><button class="arrow" type="button" id="iv-stPrev" aria-label="이전 단계">◀</button><label for="iv-f-stage" style="position:absolute;left:-9999px">단계</label><select id="iv-f-stage"></select><button class="arrow" type="button" id="iv-stNext" aria-label="다음 단계">▶</button></div>
      <div id="iv-contNote"></div><div id="iv-appWrap"></div><div id="iv-fileWrap"></div>
      <div class="sec">학생</div>
      <div class="grid"><label class="f">이름 *<input id="iv-f-name" required maxlength="80"></label><label class="f">학년·나이<input id="iv-f-grade" placeholder="예: 중2"></label><label class="f full">프로그램<select id="iv-f-program"></select></label></div>
      <div class="sec">기본 정보 <small style="font-weight:500;color:var(--muted);margin-left:6px">신청서가 들어오면 자동으로 채워집니다</small></div><div class="grid" id="iv-profFields"></div>
      <div class="sec">학부모 · 연락</div>
      <div class="grid"><label class="f">학부모<input id="iv-f-parent" placeholder="예: 김OO (어머니)"></label><label class="f">연락처<input id="iv-f-phone" inputmode="tel"></label>
        <label class="f">연락 채널<select id="iv-f-channel"><option>카카오톡</option><option>전화</option><option>문자</option><option>이메일</option><option>줌 미팅</option><option>방문</option></select></label>
        <label class="f">유입 경로<select id="iv-f-source"></select></label>
        <label class="f full">소개자<span class="iv-ac"><input id="iv-f-partner_note" autocomplete="off" placeholder="이름 일부를 입력하면 목록이 나와요 (예: 안)"><span class="iv-acl" id="iv-acl" role="listbox"></span></span><small class="iv-ach" id="iv-ach"></small></label></div>
      <div class="sec">진행</div>
      <div class="grid"><label class="f">담당자<select id="iv-f-owner"></select></label><label class="f">지역<select id="iv-f-region"><option value="KR">한국 본사</option><option value="US">미국 현지</option></select></label>
        <label class="f">납부<select id="iv-f-pay"><option>미납</option><option>계약금 입금</option><option>완납</option><option>환불</option></select></label><label class="f">다음 연락일<input id="iv-f-next_date" type="date"></label>
        <label class="f full">다음 할 일<input id="iv-f-next" placeholder="예: 11/18 계약금 입금 확인"></label></div>
      <div id="iv-payWrap"></div>
      <div class="sec">출국 서류</div><div class="grid" id="iv-docFields"></div>
      <div class="sec">출국 행정 대행 <small id="iv-agFee" style="font-weight:600;color:#2C4C8C;margin-left:6px"></small></div>
      <div class="iv-agrow" id="iv-agBox"></div>
      <div class="grid" style="margin-top:8px"><label class="f full">항공편 메모<input id="iv-f-flight" placeholder="예: 1/29 KE031 ICN→IAH 10:00 도착"></label></div>
      <div class="acts"><button class="iv-btn" type="submit">저장</button><button class="iv-ghost danger" type="button" id="iv-del">삭제</button></div>
      <div class="confirm iv-hide" id="iv-confirm">이 학생 기록을 삭제할까요? 되돌릴 수 없습니다.<div class="acts"><button class="iv-btn" type="button" id="iv-delYes" style="background:#c8412f">삭제</button><button class="iv-ghost" type="button" id="iv-delNo">취소</button></div></div>
    </form>
    <div id="iv-logWrap"><div class="sec">상담 기록</div>
      <label class="f"><span style="position:absolute;left:-9999px">상담 메모</span><textarea id="iv-logText" placeholder="통화 내용, 학부모 요청 등"></textarea></label>
      <div class="acts" style="margin:8px 0 14px"><button class="iv-ghost" type="button" id="iv-logAdd">기록 추가</button></div><ul class="log" id="iv-log"></ul></div>
  </aside>
  <div class="iv-modal" id="iv-edM" role="dialog" aria-modal="true" aria-labelledby="iv-edH"><div class="box">
    <h2 id="iv-edH"></h2><p id="iv-edP"></p>
    <form id="iv-edForm" class="grid" autocomplete="off"></form>
    <div id="iv-edExtra"></div>
    <div class="acts"><button class="iv-btn" type="button" id="iv-edSave">저장</button><button class="iv-ghost" type="button" id="iv-edClose">닫기</button><button class="iv-ghost danger" type="button" id="iv-edDel" style="margin-left:auto">삭제</button></div>
  </div></div>
  <div class="iv-modal" id="iv-sgM" role="dialog" aria-modal="true" aria-labelledby="iv-sgH"><div class="box" style="width:min(620px,100%)">
    <h2 id="iv-sgH"></h2><div id="iv-sgB"></div>
    <div class="acts" id="iv-sgA"></div>
  </div></div>
  <div class="iv-modal" id="iv-setM" role="dialog" aria-modal="true" aria-labelledby="iv-setH"><div class="box">
    <h2 id="iv-setH">목록 설정</h2><p>한 줄에 하나씩 적어 주세요. 캠프 팀 전체에 적용됩니다.</p>
    <div class="grid" style="grid-template-columns:minmax(0,1fr)"><p class="iv-muted" style="font-size:.84rem;margin:0">프로그램(차수)은 왼쪽 <b>캠프·세미나</b> 메뉴에서 추가·수정해요.</p><label class="f">담당자<textarea id="iv-s-owners" rows="5"></textarea></label><label class="f">유입 경로<textarea id="iv-s-sources" rows="6"></textarea></label></div>
    <div class="acts"><button class="iv-btn" type="button" id="iv-setSave">저장</button><button class="iv-ghost" type="button" id="iv-setClose">닫기</button></div>
  </div></div>`;
    document.body.appendChild(wrap);
    wireDrawer();wireEd();
  }
  wireView();
  built=true;
}

function wireView(){
  $('q').oninput=e=>{F.q=e.target.value;render()};
  $('fp').onchange=e=>{F.p=e.target.value;saveF();render()};
  $('fo').onchange=e=>{F.o=e.target.value;saveF();render()};
  $('fnote').addEventListener('click',e=>{if(!e.target.closest('#iv-fclear'))return;F.p='';F.o='';F.q='';$('fp').value='';$('fo').value='';$('q').value='';saveF();render()});
  $('all').onchange=e=>{F.all=e.target.checked;render()};
  $('new').onclick=()=>{if(tab!=='board')setTab('board');openDrawer(null)};
  $('set').onclick=()=>{$('s-owners').value=cfg.owners.join('\n');$('s-sources').value=cfg.sources.join('\n');$('setM').classList.add('on')};
  $('board').addEventListener('click',e=>{const c=e.target.closest('.iv-card');if(c)openDrawer(c.dataset.id)});
  $('board').addEventListener('keydown',e=>{const c=e.target.closest('.iv-card[data-id]');if(c&&(e.key==='Enter'||e.key===' ')){e.preventDefault();openDrawer(c.dataset.id)}});
  // 카드를 끌어 다른 단계로
  let dragId=null;
  $('board').addEventListener('dragstart',e=>{const c=e.target.closest('.iv-card[data-id]');if(!c)return;dragId=c.dataset.id;e.dataTransfer.setData('text/plain',dragId);e.dataTransfer.effectAllowed='move';c.classList.add('dragging')});
  $('board').addEventListener('dragend',e=>{const c=e.target.closest('.iv-card');if(c)c.classList.remove('dragging');document.querySelectorAll('#intoView .iv-col.over').forEach(x=>x.classList.remove('over'))});
  $('board').addEventListener('dragover',e=>{const col=e.target.closest('.iv-col[data-stage]');if(!col||!dragId)return;e.preventDefault();e.dataTransfer.dropEffect='move';document.querySelectorAll('#intoView .iv-col.over').forEach(x=>{if(x!==col)x.classList.remove('over')});col.classList.add('over')});
  $('board').addEventListener('dragleave',e=>{const col=e.target.closest('.iv-col');if(col&&!col.contains(e.relatedTarget))col.classList.remove('over')});
  $('board').addEventListener('drop',e=>{const col=e.target.closest('.iv-col[data-stage]');if(!col)return;e.preventDefault();col.classList.remove('over');const id=e.dataTransfer.getData('text/plain')||dragId;dragId=null;if(id)moveStage(id,col.dataset.stage)});
  $('dTable').addEventListener('click',onDocCell);
  $('signAll').addEventListener('click',signAllForm);
  $('sgM').addEventListener('click',e=>{if(e.target===$('sgM')||e.target.closest('[data-sgx]'))$('sgM').classList.remove('on')});
  $('pTable').addEventListener('change',e=>{const sel=e.target.closest('select[data-f=lvl]');if(!sel)return;const tr=sel.closest('tr');const p=sel.value==='partner';
    tr.querySelector('[data-f=kind]').disabled=!p;tr.querySelector('[data-f=org]').disabled=!p});
  $('pTable').addEventListener('click',onPermSave);
  $('dashV').addEventListener('click',onDashClick);
  $('progV').addEventListener('click',onProgClick);$('progV').addEventListener('change',onProgChange);$('progV').addEventListener('submit',onProgSubmit);
  $('workV').addEventListener('click',onWorkClick);
  $('finV').addEventListener('click',onFinClick);
  $('noticeV').addEventListener('click',onNoticeClick);
  $('finV').addEventListener('change',e=>{if(e.target.id!=='iv-fx')return;const v=Number(e.target.value);if(v>0){if(window.AIM_FX)AIM_FX.setManual(v);else{try{localStorage.setItem('aim_fx',String(v))}catch(err){}}toast('환율을 $1 = ₩'+v.toLocaleString('ko-KR')+'로 고정했습니다 (자동 시세로 되돌릴 수 있어요)')}renderFin()});
  $('finV').addEventListener('click',e=>{const b=e.target.closest('[data-fprog]');if(!b)return;F.p=b.dataset.fprog;saveF();if($('fp'))$('fp').value=F.p;renderFin()});
  window.addEventListener('aim-fx',()=>{if(tab==='fin')renderFin()});
}
function wireDrawer(){
  $('profFields').innerHTML=PROF.map(([k,n,t,full])=>'<label class="f'+(full?' full':'')+'">'+esc(n)+(k==='birth'?' <small id="iv-p-age" style="color:var(--muted)"></small>':'')+(t==='sex'?'<select id="iv-p-'+k+'"><option value=""></option><option>남자</option><option>여자</option></select>':'<input id="iv-p-'+k+'" type="'+t+'"'+(t==='tel'?' inputmode="tel"':'')+'>')+'</label>').join('');
  $('p-birth').addEventListener('change',showAge);
  $('docFields').innerHTML=DOCS.map(([k,n])=>'<label class="f">'+esc(n)+'<select id="iv-d-'+k+'">'+DORDER.map(v=>'<option value="'+v+'">'+esc(DS[v][0])+'</option>').join('')+'</select></label>').join('');
  $('f-stage').innerHTML=STAGES.map(s=>'<option value="'+s[0]+'">'+esc(s[1])+'</option>').join('');
  $('dClose').onclick=()=>closeDrawer();$('shade').onclick=()=>closeDrawer();
  $('stPrev').onclick=()=>step(-1);$('stNext').onclick=()=>step(1);$('f-stage').onchange=()=>{$('dChip').textContent=SN[$('f-stage').value]};
  $('form').addEventListener('submit',onSave);acBind();
  $('payWrap').addEventListener('click',e=>{if(e.target.closest('button'))e.preventDefault();onPayBoxClick(e)});
  // 분배 금액(소개 수수료·인투유학·미국 송금)은 바꾸면 바로 저장 — Enter나 아래 '저장'을 눌러도 학생 정보만 저장되던 문제
  $('payWrap').addEventListener('keydown',e=>{if(e.key==='Enter'&&e.target.closest('#iv-sp-ref,#iv-sp-mk')){e.preventDefault();e.target.blur()}});
  $('payWrap').addEventListener('change',e=>{if(e.target.closest('#iv-sp-ref,#iv-sp-mk')){const b=$('sp-save');if(b)b.click()}});
  $('appWrap').addEventListener('click',e=>{if(e.target.closest('button'))e.preventDefault();onAppClick(e)});
  $('fileWrap').addEventListener('click',onFileClick);$('fileWrap').addEventListener('change',onFilePick);
  $('logAdd').onclick=onLogAdd;
  $('del').onclick=()=>$('confirm').classList.remove('iv-hide');$('delNo').onclick=()=>$('confirm').classList.add('iv-hide');
  $('delYes').onclick=async()=>{const id=selId;if(await run(()=>sb.from('into_students').delete().eq('id',id),'삭제했습니다')){closeDrawer(true);reload()}};
  $('agBox').innerHTML=AG.map(([k,n])=>'<label class="iv-ag"><input type="checkbox" id="iv-ag-'+k+'"> '+esc(n)+'</label>').join('');
  $('agBox').addEventListener('change',showAgFee);
  $('contNote').addEventListener('click',e=>{const b=e.target.closest('[data-cont]');if(b)openDrawer(b.dataset.cont)});
  $('edClose').onclick=()=>$('edM').classList.remove('on');
  $('setClose').onclick=()=>$('setM').classList.remove('on');
  $('setSave').onclick=onSetSave;
  document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if($('edM')&&$('edM').classList.contains('on')){$('edM').classList.remove('on');return}if($('setM')&&$('setM').classList.contains('on')){$('setM').classList.remove('on');return}if($('drawer')&&$('drawer').classList.contains('open'))closeDrawer()});
}

/* ---------- 데이터 ---------- */
let lastLoad=0;
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&built&&lastLoad&&Date.now()-lastLoad>60000&&!busy&&!document.querySelector('#iv-drawer.open'))reload().catch(()=>{})});
async function reload(){
  note('');lastLoad=Date.now();
  await loadData();
  fillSelects();render();
  if(selId&&!isNew){const s=students.find(x=>x.id===selId);if(s)openDrawer(selId,true);else closeDrawer(true)}
  else if(pendingStu){const id=pendingStu;pendingStu=null;if(students.some(x=>x.id===id))openDrawer(id)}
  pushAlerts();
}
async function loadData(){
  const [st,cf,pp,sf]=await Promise.all([
    sb.from('into_students').select('*').order('created_at',{ascending:true}),
    sb.from('into_config').select('value').eq('key','options').maybeSingle(),
    sb.rpc('into_people'),
    me&&(me.role==='owner'||me.is_admin)?sb.from('staff').select('id,name,email,role,status,into_role,partner_kind,partner_org,units,is_admin,created_at').order('created_at',{ascending:true}):Promise.resolve({data:[]})
  ]);
  const fin=level==='finance';
  const [pg,tk,dc,py,cm,ex]=await Promise.all([
    sb.from('into_programs').select('*').order('start_date',{ascending:true}),
    sb.from('into_tasks').select('*').order('created_at',{ascending:true}),
    sb.from('into_docs').select('*').order('updated_at',{ascending:false}),
    fin?sb.from('into_payments').select('*').order('paid_at',{ascending:true}):Promise.resolve({data:[]}),
    fin?sb.from('into_commissions').select('*').order('created_at',{ascending:true}):Promise.resolve({data:[]}),
    fin?sb.from('into_expenses').select('*').order('paid_at',{ascending:false}):Promise.resolve({data:[]})
  ]);
  programs=pg.data||[];tasks=tk.data||[];docsList=dc.data||[];payments=py.data||[];comms=cm.data||[];expenses=ex.data||[];expErr=!!ex.error;
  const [po,nt,nl,psm,ap]=await Promise.all([
    fin?sb.from('into_payouts').select('*'):Promise.resolve({data:[]}),
    sb.from('into_notice_templates').select('*').order('sort',{ascending:true}),
    sb.from('into_notice_log').select('*'),
    sb.rpc('into_pay_summary'),
    sb.from('into_applications').select('*').order('created_at',{ascending:false}).limit(500)
  ]);
  apps=ap.data||[];appsErr=!!ap.error;
  {const fr=await sb.from('into_files').select('*').order('created_at',{ascending:false});sfiles=(fr&&!fr.error&&fr.data)||[];sfilesErr=!!(fr&&fr.error)}
  payouts=po.data||[];
  if(fin){const rl=await sb.from('into_ledger').select('id,ref_no,date,amount,alloc,arrived_at,arrived_usd').eq('kind','out');remitRows=(rl&&!rl.error&&rl.data)||[]}else remitRows=[];
  tmpls=nt.data||[];nlog=nl.data||[];noticeErr=!!nt.error;
  paySum={};for(const r of (psm.data||[]))paySum[r.student_id]=r;
  if(pg.error||tk.error)note('일부 데이터를 불러오지 못했습니다. DB 업데이트(41_into_more.sql)가 적용됐는지 확인해 주세요.');
  if(st.error){note('학생 목록을 불러오지 못했습니다: '+errMsg(st.error));students=[]}else students=st.data||[];
  const v=cf.data&&cf.data.value;
  cfg={programs:v?.programs?.length?v.programs:DEF.programs,owners:v?.owners?.length?v.owners:DEF.owners,sources:v?.sources?.length?v.sources:DEF.sources};
  people=pp.data||[];staffAll=sf.data||[];
  names={};for(const s of staffAll)names[s.id]=s.name||s.email||'';for(const p of people)names[p.id]=p.name||names[p.id]||'';
  if(me&&me.id&&!names[me.id])names[me.id]=me.name||'';
}
function note(m){const n=$('note');if(n)n.textContent=m||''}
async function run(fn,ok){if(busy)return false;busy=true;
  try{const r=await fn();if(r&&r.error)throw r.error;if(ok)toast(ok);return true}catch(e){toast(errMsg(e));return false}finally{busy=false}}

// 선택 상자에 값 넣기 — 목록에 없는 값(종료된 차수 등)이면 옵션을 추가해서 다른 값으로 바뀌어 저장되지 않게
function setSel(el,v){if(!el)return;v=v??'';if(el.tagName==='SELECT'&&v!==''&&![...el.options].some(o=>o.value===v)){const o=document.createElement('option');o.value=v;o.textContent=v;el.appendChild(o)}el.value=v}
function opts(sel,list,first){sel.innerHTML=(first!==undefined?'<option value="">'+esc(first)+'</option>':'')+list.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join('')}
function fillSelects(){
  const PO=progOptions();opts($('fp'),PO,'전체 프로그램');$('fp').value=PO.includes(F.p)?F.p:'';F.p=$('fp').value;
  opts($('fo'),cfg.owners,'전체 담당자');$('fo').value=cfg.owners.includes(F.o)?F.o:'';F.o=$('fo').value;
  const KEEP=['f-program','f-owner','f-source'].map(id=>[id,$(id)?$(id).value:'']);   // 다시 그려도 열려 있는 학생 창의 선택값 유지
  opts($('f-program'),progOptions());opts($('f-owner'),cfg.owners);opts($('f-source'),cfg.sources);
  for(const [id,v] of KEEP)setSel($(id),v);
}

/* ---------- 화면 ---------- */
function setTab(t){if(!TABS.includes(t))t='dash';if(t==='perm'&&!(me&&(me.role==='owner'||me.is_admin)))t='dash';if(t==='fin'&&level!=='finance')t='dash';tab=t;saveF();navPing();
  $('title').innerHTML='<svg class="ic"><use href="#i-backpack"/></svg> 캠프 · '+esc(TNAME[t])+'<small>INTO Global Education</small>';
  if(ctx&&ctx.onTab)ctx.onTab(t);
  for(const x of TABS)$(x==='board'?'boardV':x+'V').classList.toggle('iv-hide',t!==x);
  $('filters').classList.toggle('iv-hide',!['board','docs'].includes(t));
  if(t!=='board')closeDrawer(true);
  render()}
function visible(){const q=F.q.trim().toLowerCase();
  return students.filter(s=>(!F.p||s.program===F.p)&&(!F.o||s.owner===F.o)&&(!q||[s.name,s.parent,s.phone,s.partner_note,names[s.partner_id],s.next,s.grade].join(' ').toLowerCase().includes(q)))}
const payChip=p=>{const m={'미납':'c-mute','계약금 입금':'c-amb','완납':'c-ok','환불':'c-warn'};return p?'<span class="iv-chip '+(m[p]||'c-mute')+'">'+esc(p)+'</span>':''};
const partnerName=s=>s.partner_id?(names[s.partner_id]||'파트너'):(s.partner_note||'');
function render(){
  if(!built)return;
  const list=visible(),wk=Date.now()-7*864e5;
  $('sTotal').textContent=students.filter(s=>!['done','hold'].includes(s.stage)).length;
  $('sNew').textContent=students.filter(s=>new Date(s.created_at).getTime()>=wk).length;
  $('sReg').textContent=students.filter(s=>DOC_STAGES.includes(s.stage)).length;
  $('sLate').textContent=students.filter(late).length;
  // 필터가 켜져 있으면 보드 위에 표시 (사람마다 필터가 따로 기억되므로 헷갈리지 않게)
  {const fn=$('fnote'),parts=[F.p,F.o?F.o+' 담당':'',F.q?'“'+F.q+'” 검색':''].filter(Boolean),on=parts.length>0&&['board','docs'].includes(tab);
   fn.classList.toggle('iv-hide',!on);
   if(on){const hid=students.length-list.length;fn.innerHTML='<svg class="ic"><use href="#i-search"/></svg> <span><b>'+esc(parts.join(' · '))+'</b>만 보는 중'+(hid>0?' · 다른 학생 '+hid+'명은 숨겨져 있어요':'')+'</span><button type="button" class="iv-linkb" id="iv-fclear">전체 보기</button>'}}
  if(tab==='docs')return renderDocs(list);
  if(tab==='perm')return renderPerm();
  if(tab==='dash')return renderDash();
  if(tab==='prog')return renderProg();
  if(tab==='work')return renderWork();
  if(tab==='fin')return renderFin();
  if(tab==='notice')return renderNotice();
  if(!students.length){$('board').innerHTML='<div class="iv-hero"><b>아직 등록된 학생이 없습니다</b>오른쪽 위 ‘+ 학생 등록’으로 첫 학생을 추가해 보세요.</div>';return}
  const stOf=s=>s.stage==='inquiry'?'consult':s.stage==='onsite'?'prep':s.stage;
  const colHtml=([k,n,sub],wide)=>{
    const items=list.filter(s=>stOf(s)===k).sort((a,b)=>(a.next_date||'9999').localeCompare(b.next_date||'9999'));
    return '<section class="iv-col'+(wide?' wide '+k:'')+'" data-stage="'+k+'" aria-label="'+esc(n)+'"><div class="iv-colh">'+esc(n)+'<em>'+items.length+'</em></div><div class="iv-colsub">'+esc(sub)+'</div>'+
    (wide?'<div class="iv-cards">':'')+(items.length?items.map(s=>{const [d,t]=docProg(s);const pn=partnerName(s);const lt=late(s);
      // 카드 한 줄: 이름 · 학년 (+연속참가) · 입금 상태. 나머지(프로그램·다음 할 일·서류·담당)는 마우스를 올리면 보임
      const tip=[s.name+(s.grade?' '+s.grade:''),s.program&&String(s.program).replace(/^20\d\d\s*/,''),s.next,DOC_STAGES.includes(s.stage)?'서류 '+d+'/'+t:'',s.next_date?(lt?'지연 ':'')+s.next_date:'',[s.owner,pn].filter(Boolean).join(' · ')].filter(Boolean).join('\n');
      return '<div role="button" tabindex="0" draggable="true" class="iv-card one'+(lt?' late':'')+(s.id===selId?' sel':'')+'" data-id="'+esc(s.id)+'" title="'+esc(tip)+'">'+
      '<span class="iv-cname"><b>'+esc(s.name)+'</b>'+(s.grade?'<small>'+esc(s.grade)+'</small>':'')+((c=>c?'<span class="iv-chip c-camp" title="연속 참가 '+c.seq+'/'+c.n+'"><svg class="ic"><use href="#i-repeat"/></svg>'+c.seq+'/'+c.n+'</span>':'')(contOf(s)))+'<span class="iv-cpay">'+payChip(s.pay)+'</span></span></div>'}).join(''):'<div class="iv-empty">'+(wide?'여기로 끌어다 놓으면 '+esc(n)+'(으)로 옮겨져요':'없음')+'</div>')+(wide?'</div>':'')+'</section>';
  };
  const S=k=>STAGES.find(x=>x[0]===k);
  $('board').innerHTML='<div class="iv-cols">'+BOARD_MAIN.map(k=>colHtml(S(k))).join('')+'</div><div class="iv-below">'+BOARD_BELOW.map(k=>colHtml(S(k),true)).join('')+'</div>';
}
function renderDocs(list){
  const rows=list.filter(s=>!primOf(s)).filter(s=>F.all?!['done','hold'].includes(s.stage):DOC_STAGES.includes(s.stage)).sort((a,b)=>(a.program||'').localeCompare(b.program||'')||(a.name||'').localeCompare(b.name||''));
  const head='<tr><th>학생</th>'+DOCS.map(([k,n])=>{const rel=rows.filter(s=>docOf(s,k)!=='na');return '<th>'+esc(n)+'<small>'+rel.filter(s=>docOf(s,k)==='done').length+' / '+rel.length+' 완료</small></th>'}).join('')+'<th>진행률</th><th>대행</th></tr>';
  if(!rows.length){$('dTable').innerHTML=head+'<tr><td colspan="'+(DOCS.length+3)+'" class="nm"><span>'+(F.all?'해당하는 학생이 없습니다.':'계약금 입금 이후 단계의 학생이 여기에 나옵니다. 상담 중인 학생까지 보려면 위 체크박스를 켜 주세요.')+'</span></td></tr>';return}
  const agTxt=s=>{const a=AG.filter(([k])=>s.agency&&s.agency[k]);return a.length?'<span title="대행비 '+esc(won(agFee(a.length)))+'">'+esc(a.map(x=>x[1]).join('·'))+'</span>':'<span style="color:var(--muted);font-size:.75rem">개별</span>'};
  $('dTable').innerHTML=head+rows.map(s=>{const [d,t]=docProg(s);return '<tr><td class="nm" title="'+esc([(c=>c?c.g.map(x=>x.program).join(' + ')+' (연속)':s.program)(contOf(s)),SN[s.stage]].filter(Boolean).join(' · '))+'"><b>'+esc(s.name)+'</b>'+(s.grade?'<small>'+esc(s.grade)+'</small>':'')+(contOf(s)?'<small><svg class="ic"><use href="#i-repeat"/></svg></small>':'')+'</td>'+
    (L=>DOCS.map(([k,n])=>{const lk=!!L[k],v=L[k]||docOf(s,k);const fd=(FDOC.find(x=>x[2]===k)||[])[0],fc=fd?filesOf(s,fd).length:0;return '<td class="nw">'+(fc?'<span class="iv-cellw">':'')+'<button type="button" class="iv-chip iv-cell '+DS[v][1]+(lk?' iv-lock':'')+'" data-id="'+esc(s.id)+'" data-k="'+k+'"'+(lk?' title="'+esc(LOCKMSG)+'"':'')+' aria-label="'+esc(s.name+' '+n+': '+DS[v][0]+(lk?' (부모님 제출 · 잠김)':''))+'">'+(lk?'🔒 ':'')+esc(DS[v][0])+'</button>'+(fc?'<button type="button" class="iv-clip" data-fstu="'+esc(s.id)+'" title="올린 파일 '+fc+'개 보기" aria-label="'+esc(s.name)+' 파일 '+fc+'개">📎'+(fc>1?fc:'')+'</button></span>':'')+'</td>'}).join(''))(lockOf(s))+
    '<td class="nw"><span class="iv-prog">'+d+' / '+t+'</span><div class="iv-bar2" role="img" aria-label="'+d+'/'+t+' 완료"><i style="width:'+(t?Math.round(d/t*100):0)+'%"></i></div></td><td class="nw">'+agTxt(s)+'</td></tr>'}).join('');
}
async function onDocCell(e){
  {const c=e.target.closest('[data-fstu]');if(c){openDrawer(c.dataset.fstu);setTimeout(()=>{const w=$('fileWrap');if(w)w.scrollIntoView({block:'start',behavior:'smooth'})},250);return}}
  const b=e.target.closest('.iv-cell');if(!b)return;const s=students.find(x=>x.id===b.dataset.id);if(!s)return;
  const k=b.dataset.k;if(lockOf(s)[k]){toast(LOCKMSG);return}const nv=DORDER[(DORDER.indexOf(docOf(s,k))+1)%DORDER.length];
  const docs={...Object.fromEntries(DOCS.map(([x])=>[x,docOf(s,x)])),[k]:nv};
  s.docs=docs;render();
  if(!await run(()=>sb.rpc('into_student_merge',{p_id:s.id,p_docs:{[k]:nv},p_agency:{},p_log:[]})))reload();
}
function renderPerm(){
  const rows=staffAll.filter(s=>s.role!=='owner'&&!s.is_admin);
  const lvl=s=>s.role==='partner'?'partner':s.role==='agent'?'agent':(s.into_role||'');
  $('pTable').innerHTML='<thead><tr><th>이름</th><th>이메일</th><th>계정</th><th>캠프 권한</th><th>파트너 구분</th><th>학원명</th><th></th></tr></thead><tbody>'+
   (rows.length?rows.map(s=>{const L=lvl(s);
    return '<tr data-id="'+esc(s.id)+'"><td class="nm"><b>'+esc(s.name||'(이름 없음)')+'</b></td><td><span style="color:var(--muted);font-size:.8rem">'+esc(s.email||'')+'</span></td>'+
    '<td><span class="iv-chip '+(s.status==='approved'?'c-ok':s.status==='pending'?'c-amb':'c-warn')+'">'+esc({approved:'승인',pending:'승인 대기',rejected:'정지'}[s.status]||s.status)+'</span></td>'+
    '<td><select data-f="lvl" aria-label="캠프 권한"><option value=""'+(L===''?' selected':'')+'>권한 없음</option><option value="ops"'+(L==='ops'||L==='finance'?' selected':'')+'>캠프 직원</option><option value="partner"'+(L==='partner'?' selected':'')+'>파트너</option><option value="agent"'+(L==='agent'?' selected':'')+'>인투유학 (송금 장부)</option></select></td>'+
    '<td><select data-f="kind" aria-label="파트너 구분"'+(L==='partner'?'':' disabled')+'><option value="B2C"'+(s.partner_kind!=='B2B'?' selected':'')+'>개인 상담실장 (B2C)</option><option value="B2B"'+(s.partner_kind==='B2B'?' selected':'')+'>학원 (B2B)</option></select></td>'+
    '<td><input data-f="org" aria-label="학원명" value="'+esc(s.partner_org||'')+'"'+(L==='partner'?'':' disabled')+' placeholder="학원명"></td>'+
    '<td class="nw"><button type="button" class="iv-btn" data-save style="height:34px">저장</button></td></tr>'}).join(''):'<tr><td colspan="7"><span style="color:var(--muted)">계정이 없습니다.</span></td></tr>')+'</tbody>';
}
async function onPermSave(e){
  const b=e.target.closest('[data-save]');if(!b)return;const tr=b.closest('tr');const s=staffAll.find(x=>x.id===tr.dataset.id);if(!s)return;
  const L=tr.querySelector('[data-f=lvl]').value;
  const patch=L==='partner'?{role:'partner',into_role:null,partner_kind:tr.querySelector('[data-f=kind]').value,partner_org:tr.querySelector('[data-f=org]').value.trim()||null}
    :L==='agent'?{role:'agent',into_role:null,partner_kind:null,partner_org:null}   // 인투유학 담당자: 입금·송금 장부만 (회사 데이터 차단)
    :{role:'staff',into_role:L||null,partner_kind:null,partner_org:null};
  // 소속 회사(units)도 함께 맞춤: 캠프 직원이면 'camp' 추가, 권한 없음·파트너면 'camp' 제거
  {const u=(Array.isArray(s.units)?s.units:[]).filter(x=>x!=='camp');patch.units=L==='ops'?[...u,'camp']:u;}
  if((L==='partner'||L==='agent')&&s.status!=='approved')patch.status='approved';
  if(s.role!==L&&(L==='partner'||L==='agent')&&s.status==='approved'&&!b.dataset.sure){b.dataset.sure='1';b.textContent='회사 화면 차단됨 · 다시 눌러 확정';return}
  if(await run(()=>sb.from('staff').update(patch).eq('id',s.id),'권한을 저장했습니다'))reload();
}

/* ---------- 상세 패널 ---------- */
function openDrawer(id,keepForm){
  isNew=!id;selId=id||null;
  const s=id?students.find(x=>x.id===id):null;if(id&&!s)return;
  const d=s||{stage:'consult',region:'KR',pay:'미납',channel:'카카오톡',program:F.p||((programs.find(p=>p.kind==='camp'&&p.status==='모집 중')||{}).title)||progOptions()[0]||'',owner:F.o||cfg.owners[0],source:cfg.sources[0]};
  if(!keepForm){for(const k of FIELDS){const el=$('f-'+k);if(el)setSel(el,d[k]??'')}{const ri=$('f-partner_note');ri.dataset.pid=d.partner_id||'';if(d.partner_id)ri.value=names[d.partner_id]||ri.value;refHint()}
    for(const [k] of DOCS)$('d-'+k).value=docOf(d,k);for(const [k] of AG)$('ag-'+k).checked=!!(d.agency&&d.agency[k]);showAgFee();
    const pf=d.profile||{};for(const [k] of PROF)$('p-'+k).value=pf[k]??'';showAge()}
  {const P=s&&primOf(s),C=s&&contOf(s);const LK=s?lockOf(s):{};for(const [k] of DOCS){$('d-'+k).disabled=!!P||!!LK[k];$('d-'+k).title=LK[k]?LOCKMSG:''}for(const [k] of AG)$('ag-'+k).disabled=!!P;
   $('contNote').innerHTML=C?'<div class="iv-note" style="display:block;margin:0 0 10px"><svg class="ic"><use href="#i-repeat"/></svg> <b>연속 참가 '+C.seq+'/'+C.n+'</b> · '+C.g.map(x=>x.id===s.id?'<b>'+esc(x.program)+'</b>':'<button type="button" class="iv-linkb" data-cont="'+esc(x.id)+'">'+esc(x.program)+' 카드 열기</button>').join(' → ')+
     '<br><span style="font-size:.78rem">'+(P?'계약금 · 소개 수수료 · 인투유학 · 대행료 · 출국 서류는 첫 차수 카드에서 한 번만 관리해요. 이 카드는 이 차수 캠프비(잔금)만 받습니다.':'계약금 · 소개 수수료 · 인투유학 · 대행료 · 출국 서류는 이 카드에서 한 번만 관리해요. 다음 차수 카드는 그 차수 캠프비(잔금)만 받습니다.')+'</span></div>':''}
  $('dTitle').textContent=s?s.name:'새 학생 등록';$('dChip').textContent=SN[d.stage]||'';
  $('del').classList.toggle('iv-hide',!s);$('logWrap').classList.toggle('iv-hide',!s);$('confirm').classList.add('iv-hide');
  renderLog(s);renderPayBox(s);renderAppBox(s);renderFileBox(s);navPing();$('drawer').classList.add('open');$('drawer').setAttribute('aria-hidden','false');$('shade').classList.add('on');render();
  if(isNew&&!keepForm)setTimeout(()=>$('f-name').focus(),60);
}
function closeDrawer(silent){const d=$('drawer');if(!d)return;d.classList.remove('open');d.setAttribute('aria-hidden','true');$('shade').classList.remove('on');selId=null;isNew=false;navPing();if(!silent)render()}
function renderLog(s){const log=(s&&Array.isArray(s.log))?[...s.log].reverse():[];
  $('log').innerHTML=log.length?log.map(l=>'<li><small>'+esc(whoBy(l.by))+' · '+esc(fmt(l.at))+'</small>'+esc(l.text)+'</li>').join(''):'<li><small>아직 기록이 없습니다</small></li>'}
/* ---------- 소개자: 한 칸 + 자동 완성 (가입한 파트너 계정 · 다른 학생에 적었던 이름) ---------- */
const partnersOf=()=>people.filter(p=>p.role==='partner');
function refSuggest(){const out=[],seen=new Set();
  for(const p of partnersOf()){const n=(p.name||'').trim();if(!n)continue;seen.add(n);out.push({label:n,sub:[p.partner_kind,p.partner_org].filter(Boolean).join(' · '),pid:p.id,tag:'파트너 계정'})}
  // 띄어쓰기·대소문자만 다른 이름은 한 사람으로 — 가장 많이 쓴 표기로 보여 줌
  const G={};for(const s of students){const n=(s.partner_note||'').trim();if(!n)continue;const k=refKey(n),g=G[k]||(G[k]={n:0,v:{}});g.n++;g.v[n]=(g.v[n]||0)+1}
  const pk=new Set([...seen].map(refKey));
  for(const [k,g] of Object.entries(G).sort((a,b)=>b[1].n-a[1].n||a[0].localeCompare(b[0]))){if(pk.has(k))continue;const label=Object.entries(g.v).sort((a,b)=>b[1]-a[1]||a[0].length-b[0].length)[0][0];out.push({label,sub:'',pid:null,tag:'학생 '+g.n+'명'})}
  return out}
const refKey=t=>String(t||'').replace(/\s+/g,'').toLowerCase();
function refResolve(){const el=$('f-partner_note');const t=((el&&el.value)||'').trim();if(!t)return {partner_id:null,partner_note:null};
  const P=partnersOf();let pid=(el.dataset.pid)||'';if(pid&&!P.some(p=>p.id===pid&&(p.name||'').trim()===t))pid='';
  if(!pid){const m=P.filter(p=>refKey(p.name)===refKey(t));if(m.length===1)pid=m[0].id}
  if(pid)return {partner_id:pid,partner_note:null};
  const same=refSuggest().find(x=>!x.pid&&refKey(x.label)===refKey(t));   // 이미 있는 이름과 띄어쓰기만 다르면 그 표기로 저장
  return {partner_id:null,partner_note:same?same.label:t}}
function refHint(){const h=$('ach');if(!h)return;const r=refResolve();h.textContent=r.partner_id?'파트너 계정 — 이 분 화면에서도 이 학생이 보여요':r.partner_note?'계정 없는 소개자 (기록·커미션용)':'';h.classList.toggle('acc',!!r.partner_id)}
function acBind(){const inp=$('f-partner_note'),box=$('acl');if(!inp||!box||inp.dataset.ac)return;inp.dataset.ac='1';let items=[],ix=-1;
  const mark=(t,q)=>{if(!q)return esc(t);const i=t.toLowerCase().indexOf(q);return i<0?esc(t):esc(t.slice(0,i))+'<b>'+esc(t.slice(i,i+q.length))+'</b>'+esc(t.slice(i+q.length))};
  const close=()=>{box.classList.remove('on');ix=-1};
  const draw=()=>{const q=inp.value.trim().toLowerCase();const qk=refKey(q);items=refSuggest().filter(x=>!q||x.label.toLowerCase().includes(q)||refKey(x.label).includes(qk)||x.sub.toLowerCase().includes(q));
    if(q&&items.length===1&&refKey(items[0].label)===qk)items=[];items=items.slice(0,8);
    if(!items.length||document.activeElement!==inp)return close();
    box.innerHTML=items.map((x,i)=>'<button type="button" role="option" data-i="'+i+'" class="'+(i===ix?'on':'')+'"><span>'+mark(x.label,q)+(x.sub?' <small>'+esc(x.sub)+'</small>':'')+'</span><em'+(x.pid?' class="acc"':'')+'>'+esc(x.tag)+'</em></button>').join('');box.classList.add('on')};
  const pick=i=>{const x=items[i];if(!x)return;inp.value=x.label;inp.dataset.pid=x.pid||'';close();refHint()};
  inp.addEventListener('input',()=>{inp.dataset.pid='';ix=-1;draw();refHint()});
  inp.addEventListener('focus',()=>{ix=-1;draw()});
  inp.addEventListener('blur',()=>setTimeout(close,120));
  inp.addEventListener('keydown',e=>{if(e.isComposing||!box.classList.contains('on'))return;
    if(e.key==='ArrowDown'){e.preventDefault();ix=Math.min(items.length-1,ix+1);draw()}else if(e.key==='ArrowUp'){e.preventDefault();ix=Math.max(0,ix-1);draw()}
    else if(e.key==='Enter'&&ix>=0){e.preventDefault();pick(ix)}else if(e.key==='Escape'){e.preventDefault();close()}});
  box.addEventListener('pointerdown',e=>{const b=e.target.closest('[data-i]');if(b){e.preventDefault();pick(+b.dataset.i)}});
}
function readForm(){const o={};for(const k of FIELDS){const el=$('f-'+k);if(el)o[k]=el.value.trim()||null}Object.assign(o,refResolve());o.name=o.name||'';o.stage=o.stage||'consult';o.region=o.region||'KR';
  const cur=selId&&!isNew?students.find(x=>x.id===selId):null;o.profile={...((cur&&cur.profile)||{})};
  for(const [k] of PROF){const v=$('p-'+k).value.trim();if(v)o.profile[k]=k==='name_en'||k==='guardian_name_en'?v.toUpperCase():v;else delete o.profile[k]}
  o.docs={};for(const [k] of DOCS)o.docs[k]=$('d-'+k).value;o.agency={};for(const [k] of AG)o.agency[k]=$('ag-'+k).checked;if(cur&&primOf(cur)){delete o.docs;delete o.agency}return o}
function showAge(){const el=$('p-age');if(!el)return;const v=$('p-birth').value;if(!v){el.textContent='';return}const b=new Date(v+'T00:00:00'),n=new Date();let a=n.getFullYear()-b.getFullYear();if(n.getMonth()<b.getMonth()||(n.getMonth()===b.getMonth()&&n.getDate()<b.getDate()))a--;el.textContent=a>=0&&a<120?'(만 '+a+'세)':''}
function showAgFee(){const n=AG.filter(([k])=>$('ag-'+k)&&$('ag-'+k).checked).length;$('agFee').textContent=n?('대행료 '+won(agFee(n))+' ('+n+'개)'):''}
function step(d){const i=STAGES.findIndex(s=>s[0]===$('f-stage').value);const n=STAGES[Math.min(STAGES.length-1,Math.max(0,i+d))];$('f-stage').value=n[0];$('dChip').textContent=n[1]}
async function onSave(e){
  e.preventDefault();const v=readForm();if(!v.name){$('f-name').focus();return}
  const now=new Date().toISOString();
  if(isNew){
    let newId=null;
    const ok=await run(async()=>{const r=await sb.from('into_students').insert({...v,log:[{at:now,by:me.id,text:'상담 등록 · '+SN[v.stage]}]}).select('id').single();if(!r.error)newId=r.data.id;return r},'등록했습니다');
    if(ok){isNew=false;selId=newId;await reload();if(newId)openDrawer(newId)}
  }else{
    const s=students.find(x=>x.id===selId);if(!s)return;
    const patch={...v};const lg=[];if(s.stage!==v.stage)lg.push({at:now,by:me.id,text:'단계 변경: '+SN[s.stage]+' → '+SN[v.stage]});if((s.program||'')!==(v.program||''))lg.push({at:now,by:me.id,text:'프로그램 변경: '+(s.program||'없음')+' → '+(v.program||'없음')});
    const refChanged=(s.partner_id||'')!==(v.partner_id||'')||(s.partner_note||'')!==(v.partner_note||'');
    const oldRef=s.partner_id?(names[s.partner_id]||'파트너'):(s.partner_note||'없음'), newRef=v.partner_id?(names[v.partner_id]||'파트너'):(v.partner_note||'없음');
    if(refChanged)lg.push({at:now,by:me.id,text:'소개자 변경: '+oldRef+' → '+newRef});
    if(lg.length)patch.log=[...(s.log||[]),...lg];
    const sid=selId;
    if(await run(async()=>{const r=await stuUpd(sid,patch,snap(s));if(r.error)return r;
        // 소개자가 바뀌면 아직 지급 안 한 커미션의 받는 사람도 같이 바꿈 (지급 완료는 그대로 · 소개자를 지우면 '제외')
        if(refChanged&&level==='finance'){const cs=comms.filter(c=>c.student_id===sid&&c.status!=='지급 완료');
          for(const c of cs){const up=(v.partner_id||v.partner_note)?{partner_id:v.partner_id||null,payee_name:v.partner_id?null:v.partner_note}:{status:'제외'};
            if(!(v.partner_id||v.partner_note)&&c.status==='제외')continue;const r2=await sb.from('into_commissions').update(up).eq('id',c.id);if(r2.error)return r2}}
        return r},'저장했습니다'))reload();
  }
}
async function onLogAdd(){const t=$('logText').value.trim();const s=students.find(x=>x.id===selId);if(!t||!s)return;
  if(await run(()=>sb.rpc('into_student_merge',{p_id:selId,p_docs:{},p_agency:{},p_log:[{at:new Date().toISOString(),by:me.id,text:t.slice(0,2000)}]}),'기록을 추가했습니다')){$('logText').value='';reload()}}
async function onSetSave(){const L=id=>[...new Set($(id).value.split('\n').map(x=>x.trim()).filter(Boolean))].slice(0,60);
  const c={programs:cfg.programs||[],owners:L('s-owners'),sources:L('s-sources')};
  if(!c.owners.length||!c.sources.length){toast('각 목록에 한 줄 이상 적어 주세요');return}
  if(await run(()=>sb.from('into_config').upsert({key:'options',value:c,updated_at:new Date().toISOString()}),'설정을 저장했습니다')){$('setM').classList.remove('on');reload()}}

/* ---------- 공용: 프로그램 목록·편집창 ---------- */
// 프로그램 목록은 '캠프·세미나'에 등록한 차수만 (종료 제외) + 학생에게 이미 적힌 이름 — 옛 설정 목록(cfg.programs)은 더 이상 쓰지 않음
function progOptions(){const t=programs.filter(p=>p.status!=='종료').map(p=>p.title);return [...new Set([...t,...students.map(s=>s.program).filter(Boolean)])]}
let edCtx=null;
function editModal(o){ // {title,sub,fields:[{k,label,type,opts,full,ph}],values,onSave,onDelete,extra}
  edCtx=o;$('edH').textContent=o.title;$('edP').textContent=o.sub||'';
  $('edForm').innerHTML=o.fields.map(f=>{const v=o.values&&o.values[f.k];const id='iv-ed-'+f.k;const cls='f'+(f.full?' full':'');
    if(f.type==='select')return '<label class="'+cls+'">'+esc(f.label)+'<select id="'+id+'">'+f.opts.map(x=>{const [val,lab]=Array.isArray(x)?x:[x,x];return '<option value="'+esc(val)+'"'+(String(v??f.def??'')===String(val)?' selected':'')+'>'+esc(lab)+'</option>'}).join('')+'</select></label>';
    if(f.type==='textarea')return '<label class="'+cls+'">'+esc(f.label)+'<textarea id="'+id+'" rows="'+(f.rows||4)+'" placeholder="'+esc(f.ph||'')+'">'+esc(v??'')+'</textarea></label>';
    if(f.type==='check')return '<label class="'+cls+' iv-ckrow"><input type="checkbox" id="'+id+'"'+(v?' checked':'')+'> '+esc(f.label)+'</label>';
    return '<label class="'+cls+'">'+esc(f.label)+'<input id="'+id+'" type="'+(f.type||'text')+'" value="'+esc(v??'')+'" placeholder="'+esc(f.ph||'')+'"'+(f.type==='number'?' inputmode="numeric" min="0"':'')+'></label>'}).join('');
  $('edExtra').innerHTML=o.extra||'';
  $('edDel').classList.toggle('iv-hide',!o.onDelete);$('edDel').textContent='삭제';delete $('edDel').dataset.sure;
  $('edM').classList.add('on');setTimeout(()=>{const f=$('edForm').querySelector('input,select,textarea');if(f)f.focus()},50);
  if(o.afterOpen)o.afterOpen();
}
function edRead(){const o={};for(const f of edCtx.fields){const el=document.getElementById('iv-ed-'+f.k);if(!el)continue;
  if(f.type==='check')o[f.k]=el.checked;else if(f.type==='number')o[f.k]=el.value===''?null:Number(el.value);else o[f.k]=el.value.trim()===''?null:el.value.trim()}return o}
function wireEd(){
  $('edSave').onclick=async()=>{if(!edCtx)return;const v=edRead();if(await edCtx.onSave(v)){$('edM').classList.remove('on');reload()}};
  $('edDel').onclick=async()=>{if(!edCtx||!edCtx.onDelete)return;const b=$('edDel');if(!b.dataset.sure){b.dataset.sure='1';b.textContent='정말 삭제할까요? 다시 누르기';return}
    if(await edCtx.onDelete()){$('edM').classList.remove('on');reload()}};
}
const ownerOpts=()=>['',...cfg.owners].map(x=>[x,x||'(미정)']);
const studentOpts=()=>[['','(선택)'],...students.slice().sort((a,b)=>(a.name||'').localeCompare(b.name||'')).map(s=>[s.id,s.name+(s.program?' · '+s.program:'')])];
const sName=id=>{const s=students.find(x=>x.id===id);return s?s.name:''};
const dshort=d=>d?d.slice(5).replace('-','.'):'';

/* ---------- 대시보드 ---------- */
function renderDash(){
  const T=today(), soon=new Date(Date.now()+14*864e5).toISOString().slice(0,10);
  // 타임라인: 이번 달부터 5개월
  const now=new Date(), m0=new Date(now.getFullYear(),now.getMonth(),1), m5=new Date(now.getFullYear(),now.getMonth()+5,1);
  const span=m5-m0, pos=d=>Math.max(0,Math.min(100,(new Date(d+'T00:00:00')-m0)/span*100));
  const months=[0,1,2,3,4].map(i=>{const d=new Date(now.getFullYear(),now.getMonth()+i,1);return (d.getMonth()+1)+'월'+(d.getMonth()===0?' '+d.getFullYear():'')});
  const tl=programs.filter(p=>p.start_date&&(p.end_date||p.start_date)>=m0.toISOString().slice(0,10)&&p.start_date<m5.toISOString().slice(0,10));
  const regCount=t=>students.filter(s=>s.program===t&&[...DOC_STAGES,'done'].includes(s.stage)).length;
  const todayPos=pos(T);
  const tlHtml=tl.length?'<div class="iv-tl"><div class="iv-tlaxis">'+months.map(m=>'<span>'+esc(m)+'</span>').join('')+'</div>'+tl.map(p=>{const l=pos(p.start_date),r=pos(p.end_date||p.start_date);
    return '<div class="iv-tlrow"><button type="button" class="iv-tllab" data-prog="'+esc(p.id)+'" title="'+esc(p.title+' · '+p.status+' · 등록 '+regCount(p.title)+(p.capacity?'/'+p.capacity:''))+'"><b>'+esc(p.title)+'</b><span>'+regCount(p.title)+(p.capacity?'/'+p.capacity:'')+'</span></button><div class="iv-tltrack"><i class="iv-today" style="left:'+todayPos+'%"></i><span class="iv-tlbar '+(p.kind==='seminar'?'sem':'')+'" style="left:'+l+'%;width:'+Math.max(1.5,r-l)+'%">'+esc(dshort(p.start_date))+(p.end_date?' – '+esc(dshort(p.end_date)):'')+'</span></div></div>'}).join('')+'</div>'
    :'<p class="iv-muted">앞으로 5개월 안의 캠프·세미나가 없습니다. ‘캠프·세미나’ 탭에서 차수를 등록하면 여기에 나옵니다.</p>';
  // 다가오는 마감
  const items=[];
  for(const s of students)if(s.next_date&&s.next_date<=soon&&!['done','hold'].includes(s.stage))items.push({d:s.next_date,t:s.name+' — '+(s.next||'후속 연락'),sub:(s.owner||'')+' · '+SN[s.stage],late:s.next_date<T,act:'s:'+s.id});
  for(const k of tasks)if(k.due&&k.due<=soon&&k.status!=='done')items.push({d:k.due,t:k.title,sub:(k.owner||'')+' · 업무',late:k.due<T,act:'t:'+k.id});
  for(const p of programs)if(p.start_date&&p.start_date>=T&&p.start_date<=new Date(Date.now()+60*864e5).toISOString().slice(0,10))items.push({d:p.start_date,t:p.title+' 시작',sub:'캠프·세미나 · '+p.status,late:false,act:'p:'+p.id});
  for(const p of programs)if(p.kind==='camp'&&p.start_date&&p.start_date>=T&&p.start_date<=new Date(Date.now()+45*864e5).toISOString().slice(0,10)&&!p.no_guardian&&(!p.chaperone||!p.us_guardian))items.push({d:p.start_date,t:p.title+' 인솔자·현지 보호자 미정',sub:'캠프·세미나 → 수정에서 입력하면 동의서에 들어가요',late:false,act:'p:'+p.id});
  for(const p of programs)for(const [k,lab] of [['refund_cutoff','계약금 환불 마감'],['airfare_due','항공비 마감'],['balance_due','잔금 마감']])if(p[k]&&p[k]>=T&&p[k]<=soon)items.push({d:p[k],t:p.title+' '+lab,sub:'납부 일정',late:false,act:'p:'+p.id});
  items.sort((a,b)=>a.d.localeCompare(b.d));
  const dday=d=>{const n=Math.round((new Date(d+'T00:00:00')-new Date(T+'T00:00:00'))/864e5);return n<0?n*-1+'일 지남':n===0?'오늘':'D-'+n};
  const dlHtml=items.length?items.slice(0,10).map(i=>'<button type="button" class="iv-dl" data-act="'+esc(i.act)+'"><span class="iv-dd'+(i.late?' late':'')+'">'+esc(dday(i.d))+'</span><span><b>'+esc(i.t)+'</b><small>'+esc(dshort(i.d)+' · '+i.sub)+'</small></span></button>').join(''):'<p class="iv-muted">2주 안에 다가오는 마감이 없습니다.</p>';
  // 팀 진행상황 (열린 업무 + 최근 30일 완료)
  const since=Date.now()-30*864e5;
  const owners=[...new Set([...cfg.owners,...tasks.map(t=>t.owner).filter(Boolean)])];
  const teamRows=owners.map(o=>{const mine=tasks.filter(t=>t.owner===o&&(t.status!=='done'||(t.done_at&&new Date(t.done_at).getTime()>=since)));const d=mine.filter(t=>t.status==='done').length;
    const st=students.filter(s=>s.owner===o&&!['done','hold'].includes(s.stage)).length;return {o,d,t:mine.length,st}}).filter(r=>r.t||r.st);
  const teamHtml=teamRows.length?teamRows.map(r=>'<div class="iv-team"><span><b>'+esc(r.o)+'</b><small>담당 학생 '+r.st+'명</small></span><div class="iv-bar2 wide" role="img" aria-label="'+esc(r.o)+' 업무 '+r.t+'건 중 '+r.d+'건 완료"><i style="width:'+(r.t?Math.round(r.d/r.t*100):0)+'%"></i></div><span class="iv-num">'+r.d+' / '+r.t+'</span></div>').join(''):'<p class="iv-muted">업무보드에 담당자가 지정된 업무가 생기면 여기에 진행률이 나옵니다.</p>';
  // 최근 활동
  const acts=[];for(const s of students)for(const l of (s.log||[]))acts.push({at:l.at,by:l.by,text:l.text,name:s.name,id:s.id});
  acts.sort((a,b)=>String(b.at).localeCompare(String(a.at)));
  const actHtml=acts.length?acts.slice(0,8).map(a=>'<button type="button" class="iv-act" data-act="s:'+esc(a.id)+'"><b>'+esc(whoBy(a.by))+'</b> · '+esc(a.name)+' — '+esc(String(a.text).split('\n')[0].slice(0,80))+'<small>'+esc(fmt(a.at))+'</small></button>').join(''):'<p class="iv-muted">아직 활동이 없습니다.</p>';
  const ac=alertCounts();
  const nHtml=noticeErr?'':'<button type="button" class="iv-panel iv-nbanner'+(ac.late?' late':'')+'" data-act="n:"><svg class="ic"><use href="#i-bell"/></svg> <b>오늘 보낼 안내 '+ac.today+'건</b>'+(ac.late?' · <b style="color:#c8412f">놓친 안내 '+ac.late+'건</b>':'')+'<span class="iv-muted" style="margin-left:auto">안내 일정 열기 →</span></button>';
  $('dashV').innerHTML=nHtml+appDashHtml()+'<div class="iv-panel"><h3>캠프·세미나 타임라인</h3>'+tlHtml+'</div><div class="iv-grid2"><div class="iv-panel"><h3>다가오는 마감 (2주)</h3>'+dlHtml+'</div><div class="iv-panel"><h3>팀 진행상황</h3>'+teamHtml+'</div></div><div class="iv-panel"><h3>최근 활동</h3>'+actHtml+'</div>';
}
function onDashClick(e){if(e.target.closest('[data-afile]'))return onAppClick(e);const b=e.target.closest('[data-act],[data-prog]');if(!b)return;
  const a=b.dataset.act||('p:'+b.dataset.prog);const [k,id]=a.split(':');
  if(k==='n')return setTab('notice');
  if(['ap','ad','lk','pf','pr','pok','lt','pp'].includes(k))return onAppClick(e);
  if(k==='s'){setTab('board');openDrawer(id)}else if(k==='t'){const t=tasks.find(x=>x.id===id);if(t)editTask(t)}else if(k==='p'){progSel=id;setTab('prog')}}


// 보드에서 단계 이동: 계약금 입금으로 옮기면 차수 계약금을 오늘(옮긴 날) 날짜 입금으로 자동 기록
async function moveStage(id,k){
  const s=students.find(x=>x.id===id); if(!s||s.stage===k) return;
  const m=money(s), p=m.p||{}, d=today(), now=new Date().toISOString(), sec=!!primOf(s);
  let dep=null;
  const needDep=k==='deposit'&&!sec&&!(m.dep>0)&&!(m.campPaid>0);
  if(needDep&&level==='finance'){
    dep=Number(p.deposit_amount)||0;
    if(!dep){const v=window.prompt(s.name+' 학생 계약금 금액(원)을 적어 주세요.\n(이 차수에 계약금이 아직 설정되지 않았어요. 캠프·세미나 → 수정에서 기본값을 넣을 수 있어요)','1000000');
      if(v===null)return; dep=Math.max(0,Number(String(v).replace(/[^\d]/g,''))||0); if(!dep)return toast('금액이 없어 옮기지 않았습니다')}
  }
  // 완납으로 옮기면 남은 잔금을 오늘(옮긴 날) 날짜 입금으로 자동 기록 (계약금 기록이 없으면 계약금+잔금으로 나눠서)
  let bal=null;
  if(k==='paid'&&level==='finance'){
    let fee=m.campFee;
    if(!fee){const v=window.prompt(s.name+' 학생 캠프비(원)를 적어 주세요.\n(이 차수에 캠프비가 아직 설정되지 않았어요)','');
      if(v===null)return; fee=Math.max(0,Number(String(v).replace(/[^\d]/g,''))||0); if(!fee)return toast('금액이 없어 옮기지 않았습니다')}
    const noPay=!(m.dep>0)&&!(m.campPaid>0);
    if(noPay&&!sec&&Number(p.deposit_amount)>0&&Number(p.deposit_amount)<fee)dep=Number(p.deposit_amount);
    bal=Math.max(0,fee-m.campPaid-(dep||0));
    if(!m.campFee)s._fee=fee;
  }
  const paidTxt=[dep?'계약금 '+won(dep):'',bal?'잔금 '+won(bal):''].filter(Boolean).join(' · ');
  const patch={stage:k,log:[...(s.log||[]),{at:now,by:me.id,text:'단계 변경: '+SN[s.stage]+' → '+SN[k]+(paidTxt?' · '+paidTxt+' 입금 ('+dshort(d)+')':'')}]};
  if(k==='deposit'&&(!s.pay||s.pay==='미납'))patch.pay='계약금 입금';
  if(k==='paid'&&s.pay!=='환불')patch.pay='완납';
  const base=snap(s);Object.assign(s,patch); render();
  const ok=await run(async()=>{
    const r=await stuUpd(id,patch,base); if(r.error)return r;
    const rows=[];
    if(s._fee)rows.push({student_id:id,kind:'charge',item:'캠프비',label:'캠프비',amount:s._fee,paid_at:d});
    if(dep)rows.push({student_id:id,kind:'receipt',item:'계약금',label:'계약금',amount:dep,paid_at:d});
    if(bal)rows.push({student_id:id,kind:'receipt',item:'잔금',label:'잔금',amount:bal,paid_at:d});
    delete s._fee;
    if(rows.length)return sb.from('into_payments').insert(rows);
    return r;},SN[k]+'(으)로 옮겼습니다'+(sec&&k==='deposit'?' · 연속 참가 — 계약금은 첫 차수 카드에서 한 번만 받아요':'')+(paidTxt?' · '+paidTxt+' 입금 기록':((needDep||k==='paid')&&level!=='finance'?' · 입금 금액은 재정 권한자가 기록합니다':'')));
  await reload();
  if(ok&&(dep||bal)){const s2=students.find(x=>x.id===id);if(s2){await autoAfterPay(s2);await reload()}}
}

/* ---------- 캠프·세미나 ---------- */
const PSTAT=['준비 중','모집 중','모집 마감','진행 중','종료'];
const pstCls=s=>({'모집 중':'c-amb','진행 중':'c-ok','모집 마감':'c-blu','종료':'c-mute'}[s]||'c-mute');
function renderProg(){
  const list=programs.filter(p=>p.kind===progKind);
  if(progSel&&!programs.find(p=>p.id===progSel))progSel=null;
  const cur=programs.find(p=>p.id===progSel)||list[0]||null;if(cur&&cur.kind!==progKind)progKind=cur.kind;
  const reg=t=>students.filter(s=>s.program===t&&[...DOC_STAGES,'done'].includes(s.stage));
  const left='<div class="iv-plist"><div class="iv-seg2"><button type="button" data-pk="camp" class="'+(progKind==='camp'?'on':'')+'">캠프·프로그램</button><button type="button" data-pk="seminar" class="'+(progKind==='seminar'?'on':'')+'">세미나·설명회</button></div>'+
    (list.length?list.map(p=>{const n=reg(p.title).length;return '<button type="button" class="iv-pcard'+(cur&&p.id===cur.id?' sel':'')+'" data-pid="'+esc(p.id)+'"><span class="iv-prow"><b>'+esc(p.title)+'</b><span class="iv-chip '+pstCls(p.status)+'">'+esc(p.status)+'</span></span><span class="iv-pmeta"><small>'+esc([p.start_date,p.end_date].filter(Boolean).map(dshort).join(' – ')||'날짜 미정')+' · 등록 '+n+(p.capacity?'/'+p.capacity:'명')+'</small>'+
      (p.capacity?'<span class="iv-bar2" role="img" aria-label="정원 '+p.capacity+'명 중 '+n+'명 등록"><i style="width:'+Math.min(100,Math.round(n/p.capacity*100))+'%"></i></span>':'')+'</span></button>'}).join(''):'<p class="iv-muted">등록된 '+(progKind==='camp'?'캠프':'세미나')+'가 없습니다.</p>')+
    '<button type="button" class="iv-btn" id="iv-pNew" style="width:100%">+ 새 '+(progKind==='camp'?'차수':'세미나')+'</button></div>';
  let right='<div class="iv-panel"><p class="iv-muted">왼쪽에서 차수를 고르거나 새로 만드세요.</p></div>';
  if(cur){const rs=reg(cur.title);const inq=students.filter(s=>s.program===cur.title&&['inquiry','consult'].includes(s.stage));
    const cl=Array.isArray(cur.checklist)?cur.checklist:[];
    right='<div class="iv-panel"><div class="iv-prow"><h3 style="margin:0">'+esc(cur.title)+'</h3><span class="iv-chip '+pstCls(cur.status)+'">'+esc(cur.status)+'</span><button type="button" class="iv-ghost" id="iv-pEdit" style="margin-left:auto">수정</button></div>'+
      '<div class="iv-facts">'+
      '<div><small>기간</small><b>'+esc([cur.start_date,cur.end_date].filter(Boolean).join(' ~ ')||'미정')+'</b></div>'+
      '<div><small>정원 · 등록</small><b>'+(cur.capacity||'-')+' · '+rs.length+'명</b><small>상담 중 '+inq.length+'명</small></div>'+
      '<div><small>학생 1인</small><b>'+(cur.price_student!=null?won(cur.price_student):'-')+'</b></div>'+
      '<div><small>보호자 1인</small><b>'+(cur.price_guardian!=null?won(cur.price_guardian):'-')+'</b></div>'+
      '<div><small>계약금</small><b>'+(cur.deposit_amount!=null?won(cur.deposit_amount):'-')+'</b><small>환불 불가 '+esc(cur.refund_cutoff?dshort(cur.refund_cutoff):'미정')+'</small></div>'+
      '<div><small>항공비 마감</small><b>'+esc(cur.airfare_due||'미정')+'</b></div>'+
      '<div><small>잔금 마감</small><b>'+esc(cur.balance_due||'미정')+'</b></div>'+
      '<div><small>분배 (1인)</small><b>소개 '+(cur.referral_fee!=null?won(cur.referral_fee):'-')+'</b><small>인투유학 '+(cur.marketing_fee!=null?won(cur.marketing_fee):'-')+'</small></div>'+
      (cur.kind==='camp'&&!cur.no_guardian?'<div><small>인솔자 · 현지 보호자</small><b'+(cur.chaperone?'':' style="color:#c8412f"')+'>'+esc(cur.chaperone||'인솔자 미정')+'</b><small'+(cur.us_guardian?'':' style="color:#c8412f"')+'>'+esc(cur.us_guardian||'현지 보호자 미정')+'</small></div>':'')+
      (cur.location?'<div><small>장소</small><b>'+esc(cur.location)+'</b></div>':'')+'</div>'+
      (cur.schedule?'<h4>일정</h4><p class="iv-pre">'+esc(cur.schedule)+'</p>':'')+(cur.notes?'<h4>메모 · 원가</h4><p class="iv-pre">'+esc(cur.notes)+'</p>':'')+'</div>'+
      progDocsHtml(cur,rs)+
      '<div class="iv-grid2"><div class="iv-panel"><h3>차수 공통 준비 <small class="iv-muted" style="font-weight:500">직원이 직접 체크</small></h3><p class="iv-muted" style="font-size:.8rem;margin:-4px 0 8px">픽업 일정 · 호텔 예약처럼 차수 전체에 한 번 하는 일만 적어 주세요. 학생마다 받는 서류는 위 ‘학생별 출국 서류’에서 자동으로 세요.</p>'+(cl.length?cl.map((c,i)=>'<label class="iv-chk"><input type="checkbox" data-ci="'+i+'"'+(c.done?' checked':'')+'><span>'+esc(c.t)+(DUPCL.test(c.t)?' <em class="iv-dup" title="학생마다 확인하는 서류라 위 자동 현황에서 세고 있어요. 이 항목은 지워도 돼요.">↑ 자동 현황과 겹쳐요</em>':'')+'</span><small>'+esc(c.who||'')+'</small><button type="button" class="iv-x" data-cdel="'+i+'" aria-label="삭제">×</button></label>').join(''):'<p class="iv-muted">항목이 없습니다.</p>')+
      '<form id="iv-clAdd" class="iv-inline"><label for="iv-clT" style="position:absolute;left:-9999px">새 항목</label><input id="iv-clT" placeholder="예: 숙소 2인 1실 배정표"><label for="iv-clW" style="position:absolute;left:-9999px">담당</label><select id="iv-clW">'+ownerOpts().map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join('')+'</select><button class="iv-ghost" type="submit">추가</button></form></div>'+
      '<div class="iv-panel"><h3>참가 학생 ('+(rs.length+inq.length)+')</h3>'+([...rs,...inq].length?[...rs,...inq].map(s=>'<button type="button" class="iv-act" data-act="s:'+esc(s.id)+'"><b>'+esc(s.name)+'</b> '+esc(s.grade||'')+' <span class="iv-chip c-camp">'+esc(SN[s.stage])+'</span> '+payChip(s.pay)+(rs.includes(s)?(([d,t])=>' <span class="iv-chip '+(d>=t?'c-ok':'c-mute')+'" title="출국 서류 '+d+'/'+t+' 완료">서류 '+d+'/'+t+'</span>')(docProg(s)):'')+'</button>').join(''):'<p class="iv-muted">이 프로그램으로 등록된 학생이 없습니다.</p>')+'</div></div>';
  }
  $('progV').innerHTML='<div class="iv-split">'+left+'<div class="iv-pright">'+right+'</div></div>';
  progSel=cur?cur.id:null;
}
function editProg(p){
  const isNewP=!p;p=p||{kind:progKind,status:'준비 중'};
  editModal({title:isNewP?'새 '+(p.kind==='seminar'?'세미나':'차수'):'차수 수정',sub:'제목이 학생의 ‘프로그램’ 목록에 자동으로 들어갑니다.',values:p,
    fields:[{k:'title',label:'제목 *',full:true,ph:'예: 2027 겨울 스쿨링 2차'},{k:'kind',label:'구분',type:'select',opts:[['camp','캠프·프로그램'],['seminar','세미나·설명회']]},{k:'status',label:'상태',type:'select',opts:PSTAT},
      {k:'start_date',label:'시작일',type:'date'},{k:'end_date',label:'종료일',type:'date'},{k:'capacity',label:'정원',type:'number'},{k:'location',label:'장소',ph:'예: CCA · 2인 1실 아파트 / 유튜브 LIVE'},
      {k:'price_student',label:'학생 1인 캠프비 (원)',type:'number'},{k:'price_guardian',label:'보호자 1인 (원)',type:'number'},
      {k:'deposit_amount',label:'계약금 (원)',type:'number',ph:'예: 1000000'},{k:'refund_cutoff',label:'계약금 환불 불가 시작일',type:'date'},
      {k:'airfare_due',label:'항공비 납부 마감일',type:'date'},{k:'balance_due',label:'잔금 납부 마감일',type:'date'},
      {k:'referral_fee',label:'소개 수수료 (원, 학원·소개자)',type:'number',ph:'예: 1000000'},{k:'marketing_fee',label:'인투유학 (원)',type:'number',ph:'예: 500000'},
      {k:'no_guardian',label:'이 차수는 인솔자·현지 보호자 정보가 필요 없음 (비전트립 등)',type:'check',full:true},{k:'chaperone',label:'인솔자 (영문 · 정해지면 입력, 바뀌면 수정)',ph:'예: Juliet Jeon, INTO Global Education'},{k:'us_guardian',label:'미국 현지 보호자 (영문 · 나중에 입력 가능)',ph:'예: Moses Kim, Camp Director'},
      {k:'us_address',label:'미국 체류 주소 (영문)',full:true,ph:'예: 1234 Main St, Houston, TX 77001'},{k:'us_phone',label:'미국 연락처',ph:'예: +1 713-000-0000'},
      {k:'schedule',label:'주차별 일정',type:'textarea',full:true,ph:'WEEK 1 입국·적응\nWEEK 2-3 스쿨링…'},{k:'notes',label:'메모 · 원가',type:'textarea',full:true,ph:'기본 프로그램비 $2,500 …'}],
    onSave:async v=>{if(!v.title){toast('제목을 입력해 주세요');return false}
      if(isNewP){let nid=null;const ok=await run(async()=>{const r=await sb.from('into_programs').insert(v).select('id').single();if(!r.error)nid=r.data.id;return r},'차수를 만들었습니다');if(ok){progSel=nid;progKind=v.kind}return ok}
      const old=p.title;const ok=await run(()=>sb.from('into_programs').update(v).eq('id',p.id),'저장했습니다');
      if(ok&&old&&v.title!==old){await run(()=>sb.from('into_students').update({program:v.title}).eq('program',old));}
      return ok},
    onDelete:isNewP?null:async()=>run(()=>sb.from('into_programs').delete().eq('id',p.id),'삭제했습니다')});
}
// 차수 화면: 학생별 출국 서류 현황 (출국 서류 표에서 자동 계산 — 직접 체크하지 않음)
const DUPCL=/ESTA|여행자\s*보험|항공권|여권|동의서|위임장|\bUM\b/i;
function progDocsHtml(p,rs){if(p.kind!=='camp')return '';
  if(!rs.length)return '<div class="iv-panel"><h3>학생별 출국 서류 <small class="iv-muted" style="font-weight:500">자동</small></h3><p class="iv-muted">계약금을 낸 학생이 생기면 여기에 서류 현황이 자동으로 나와요.</p></div>';
  const rows=DOCS.map(([k,n])=>{const rel=rs.filter(s=>docOf(s,k)!=='na');if(!rel.length)return '';const done=rel.filter(s=>docOf(s,k)==='done'),miss=rel.filter(s=>docOf(s,k)!=='done');
    const pc=Math.round(done.length/rel.length*100),fc=FDOC.find(x=>x[2]===k),nf=fc?rel.filter(s=>filesOf(s,fc[0]).length).length:0;
    return '<button type="button" class="iv-pdoc" data-pdoc="'+esc(k)+'"><span class="nm">'+esc(n)+'</span><span class="iv-bar2"><i style="width:'+pc+'%"></i></span><b class="'+(miss.length?'':'ok')+'">'+done.length+'/'+rel.length+'</b>'+
      '<small>'+(miss.length?'남은 학생: '+esc(miss.slice(0,4).map(x=>x.name).join(', '))+(miss.length>4?' 외 '+(miss.length-4)+'명':''):'모두 완료')+(nf?' · 📎 파일 '+nf+'명':'')+'</small></button>'}).join('');
  const all=rs.reduce((a,s)=>{const [d,t]=docProg(s);return [a[0]+d,a[1]+t]},[0,0]);
  return '<div class="iv-panel"><div class="iv-prow"><h3 style="margin:0">학생별 출국 서류 <small class="iv-muted" style="font-weight:500">자동 · 출국 서류 표와 같아요</small></h3><span class="iv-muted" style="margin-left:auto;font-size:.82rem">전체 '+all[0]+'/'+all[1]+'</span><button type="button" class="iv-ghost sm" data-pdoc="">출국 서류 표에서 보기</button></div><div class="iv-pdocs">'+rows+'</div></div>'}
async function saveChecklist(p,cl){return run(()=>sb.from('into_programs').update({checklist:cl}).eq('id',p.id))}
async function onProgClick(e){
  const pk=e.target.closest('[data-pk]');if(pk){progKind=pk.dataset.pk;progSel=null;return renderProg()}
  const pc=e.target.closest('[data-pid]');if(pc){progSel=pc.dataset.pid;return renderProg()}
  if(e.target.closest('#iv-pNew'))return editProg(null);
  const cur=programs.find(p=>p.id===progSel);
  if(e.target.closest('#iv-pEdit')&&cur)return editProg(cur);
  {const pd=e.target.closest('[data-pdoc]');if(pd&&cur){F.p=cur.title;saveF();if($('fp'))$('fp').value=F.p;return setTab('docs')}}
  const st=e.target.closest('[data-act]');if(st){const id=st.dataset.act.split(':')[1];setTab('board');return openDrawer(id)}
  const del=e.target.closest('[data-cdel]');if(del&&cur){e.preventDefault();const cl=[...(cur.checklist||[])];cl.splice(Number(del.dataset.cdel),1);cur.checklist=cl;renderProg();if(!await saveChecklist(cur,cl))reload()}
}
async function onProgChange(e){const c=e.target.closest('[data-ci]');const cur=programs.find(p=>p.id===progSel);if(!c||!cur)return;
  const cl=(cur.checklist||[]).map((x,i)=>i===Number(c.dataset.ci)?{...x,done:c.checked}:x);cur.checklist=cl;if(!await saveChecklist(cur,cl))reload()}
async function onProgSubmit(e){if(e.target.id!=='iv-clAdd')return;e.preventDefault();const cur=programs.find(p=>p.id===progSel);const t=$('clT').value.trim();if(!cur||!t)return;
  const cl=[...(cur.checklist||[]),{t:t.slice(0,200),who:$('clW').value||'',done:false}];cur.checklist=cl;renderProg();if(!await saveChecklist(cur,cl))reload()}

/* ---------- 업무·매뉴얼 ---------- */
const TST=[['todo','할 일'],['doing','진행 중'],['review','검토 요청'],['done','완료']];
function renderWork(){
  const head='<div class="iv-prow" style="margin-bottom:12px"><div class="iv-seg2"><button type="button" data-wm="tasks" class="'+(workMode==='tasks'?'on':'')+'">업무보드</button><button type="button" data-wm="docs" class="'+(workMode==='docs'?'on':'')+'">매뉴얼·자료실</button></div>'+
    (workMode==='tasks'?'<div class="iv-seg2">'+[['','전체'],['KR','한국 본사'],['US','미국 현지']].map(([v,l])=>'<button type="button" data-wr="'+v+'" class="'+(workRegion===v?'on':'')+'">'+l+'</button>').join('')+'</div>':'')+
    '<button type="button" class="iv-btn" id="iv-wNew" style="margin-left:auto">'+(workMode==='tasks'?'+ 업무 추가':'+ 문서 추가')+'</button></div>';
  if(workMode==='tasks'){
    const T=today();const list=tasks.filter(t=>!workRegion||t.region===workRegion);
    $('workV').innerHTML=head+'<div class="iv-boardwrap"><div class="iv-board" style="min-height:300px">'+TST.map(([k,n])=>{const it=list.filter(t=>t.status===k).sort((a,b)=>(a.due||'9999').localeCompare(b.due||'9999'));
      return '<section class="iv-col" aria-label="'+esc(n)+'"><div class="iv-colh">'+esc(n)+'<em>'+it.length+'</em></div>'+(it.length?it.map(t=>{const lt=t.due&&t.due<T&&t.status!=='done';
        return '<button type="button" class="iv-card one'+(lt?' late':'')+'" data-tid="'+esc(t.id)+'" title="'+esc([t.title,t.program,t.owner,t.region==='US'?'미국 현지':'한국 본사',t.due?(lt?'지연 ':'마감 ')+t.due:''].filter(Boolean).join('\n'))+'"><span class="iv-tline"><b>'+esc(t.title)+'</b>'+(t.due?'<span class="iv-chip '+(lt?'c-warn':'c-mute')+'">'+esc(dshort(t.due))+'</span>':'')+'</span></button>'}).join(''):'<div class="iv-empty">없음</div>')+'</section>'}).join('')+'</div></div>';
  }else{
    const cats=[['manual','운영 매뉴얼'],['resource','자료실 · 홍보물']];
    $('workV').innerHTML=head+'<div class="iv-grid2">'+cats.map(([k,n])=>{const it=docsList.filter(d=>d.kind===k);
      return '<div class="iv-panel"><h3>'+esc(n)+'</h3>'+(it.length?it.map(d=>'<button type="button" class="iv-doc" data-did="'+esc(d.id)+'"><span><b>'+esc(d.title)+'</b><small>'+esc([d.category,d.updated_at?fmt(d.updated_at).split(' ')[0]+' 수정':''].filter(Boolean).join(' · '))+(d.partner_visible?' · 파트너 공개':'')+'</small></span><span class="iv-chip '+({'확정':'c-ok','검토 중':'c-blu'}[d.status]||'c-amb')+'">'+esc(d.status)+'</span></button>').join(''):'<p class="iv-muted">'+(k==='manual'?'상담·환불·출국 행정 매뉴얼을 추가해 보세요.':'포스터·브로슈어·안내문 링크를 모아 두세요.')+'</p>')+'</div>'}).join('')+'</div>';
  }
}
function editTask(t){
  const isNewT=!t;t=t||{status:'todo',region:'KR'};
  editModal({title:isNewT?'업무 추가':'업무',values:t,
    fields:[{k:'title',label:'할 일 *',full:true},{k:'owner',label:'담당',type:'select',opts:ownerOpts()},{k:'region',label:'지역',type:'select',opts:[['KR','한국 본사'],['US','미국 현지']]},
      {k:'status',label:'상태',type:'select',opts:TST},{k:'due',label:'마감일',type:'date'},{k:'program',label:'관련 프로그램',type:'select',opts:[['','(없음)'],...progOptions()]},{k:'memo',label:'메모',type:'textarea',full:true}],
    onSave:async v=>{if(!v.title){toast('할 일을 입력해 주세요');return false}
      if(v.status==='done'&&t.status!=='done')v.done_at=new Date().toISOString();if(v.status!=='done')v.done_at=null;
      return isNewT?run(()=>sb.from('into_tasks').insert(v),'업무를 추가했습니다'):run(()=>sb.from('into_tasks').update(v).eq('id',t.id),'저장했습니다')},
    onDelete:isNewT?null:()=>run(()=>sb.from('into_tasks').delete().eq('id',t.id),'삭제했습니다')});
}
function editDoc(d){
  const isNewD=!d;d=d||{kind:'manual',status:'초안'};
  editModal({title:isNewD?'문서 추가':'문서',sub:'파일은 구글 드라이브 등에 두고 링크를 붙여 주세요. 내용을 직접 적어도 됩니다.',values:d,
    fields:[{k:'title',label:'제목 *',full:true,ph:'예: 환불 매뉴얼'},{k:'kind',label:'구분',type:'select',opts:[['manual','운영 매뉴얼'],['resource','자료실 · 홍보물']]},{k:'status',label:'상태',type:'select',opts:['초안','검토 중','확정']},
      {k:'category',label:'분류',ph:'예: 상담 / 환불 / 출국 행정 / 포스터'},{k:'url',label:'링크 (https://…)',ph:'https://drive.google.com/…'},
      {k:'body',label:'내용',type:'textarea',full:true,rows:8},{k:'partner_visible',label:'파트너(상담실장·학원장)에게 공개 — 홍보자료로 다운로드',type:'check',full:true}],
    extra:(!isNewD&&d.url&&/^https:\/\//.test(d.url))?'<p style="margin-top:10px"><a href="'+esc(d.url)+'" target="_blank" rel="noopener" style="color:#2C4C8C">링크 열기 ↗</a></p>':'',
    onSave:async v=>{if(!v.title){toast('제목을 입력해 주세요');return false}if(v.url&&!/^https:\/\//.test(v.url)){toast('링크는 https:// 로 시작해야 합니다');return false}
      v.updated_by=me.id;return isNewD?run(()=>sb.from('into_docs').insert(v),'추가했습니다'):run(()=>sb.from('into_docs').update(v).eq('id',d.id),'저장했습니다')},
    onDelete:isNewD?null:()=>run(()=>sb.from('into_docs').delete().eq('id',d.id),'삭제했습니다')});
}
function onWorkClick(e){
  const wm=e.target.closest('[data-wm]');if(wm){workMode=wm.dataset.wm;return renderWork()}
  const wr=e.target.closest('[data-wr]');if(wr){workRegion=wr.dataset.wr;return renderWork()}
  if(e.target.closest('#iv-wNew'))return workMode==='tasks'?editTask(null):editDoc(null);
  const t=e.target.closest('[data-tid]');if(t){const x=tasks.find(k=>k.id===t.dataset.tid);if(x)editTask(x);return}
  const d=e.target.closest('[data-did]');if(d){const x=docsList.find(k=>k.id===d.dataset.did);if(x)editDoc(x)}
}

/* ---------- 정산 (재정 권한) ---------- */
// 소개 수수료: 입력한 금액이 그대로 비용이자 지급액 (원천세는 회사가 별도 부담, 여기 비용에는 넣지 않음)
const gross=n=>Number(n||0);
// 통화: 원화(KRW)·달러(USD)를 따로 합산 + 환율(aim_fx)로 원화 환산 합계 표시. 커미션은 원화만.
const CURS=[['KRW','₩ 원화'],['USD','$ 달러']];
const M=()=>({KRW:0,USD:0});
const cu=c=>c==='USD'?'USD':'KRW';
const madd=(o,c,v)=>{o[cu(c)]+=Number(v||0);return o};
const mplus=(a,b)=>({KRW:a.KRW+b.KRW,USD:a.USD+b.USD});
const mminus=(a,b)=>({KRW:a.KRW-b.KRW,USD:a.USD-b.USD});
const usd=n=>(n<0?'-':'')+'$'+Math.abs(Number(n||0)).toLocaleString('en-US',{maximumFractionDigits:2});
const mf=(n,c)=>cu(c)==='USD'?usd(n):won(n);
const ms=(o,sep)=>{const p=[];if(o.KRW||!o.USD)p.push(won(o.KRW));if(o.USD)p.push(usd(o.USD));return p.join(sep||'<br>')};
const mneg=o=>o.KRW<0||o.USD<0, mpos=o=>o.KRW>0||o.USD>0;
const fx=()=>{try{const v=Number(localStorage.getItem('aim_fx'));return v>0?v:1400}catch(e){return 1400}}; // IM Genesis 매출 현황과 같은 환율
const conv=o=>Math.round(o.KRW+o.USD*fx());
const mw=o=>conv(o); // 정렬용
const mx=o=>ms(o)+(o.USD?'<span style="display:block;font-size:.72rem;font-weight:500;color:var(--muted);letter-spacing:0">≈ '+won(conv(o))+' 환산</span>':'');
const comCost=list=>list.filter(c=>c.status!=='제외').reduce((a,c)=>a+gross(c.net_amount),0);
function ledger(id){const ps=payments.filter(p=>p.student_id===id);const c=M(),r=M();
  for(const p of ps){if(p.kind==='charge')madd(c,p.currency,p.amount);else if(p.kind==='receipt')madd(r,p.currency,p.amount);else if(p.kind==='refund')madd(r,p.currency,-p.amount)}
  const due=mminus(c,r);return {c,r,due,dueP:{KRW:Math.max(0,due.KRW),USD:Math.max(0,due.USD)},ps}}
function renderFin(){
  // 프로그램별 보기 — 위 '프로그램' 필터(F.p)와 같은 값. 비우면 전체(공통 비용 포함)
  const fp=F.p||''; const SF=students.filter(s=>!fp||(s.program||'')===fp), sids=new Set(SF.map(s=>s.id));
  const EF=expenses.filter(x=>!fp||(x.program||'')===fp), CF=comms.filter(c=>!fp||sids.has(c.student_id));
  const PL=[...new Set([...progOptions(),...students.map(s=>s.program).filter(Boolean)])];
  const pbar='<div class="iv-prow iv-fprog" style="margin-bottom:12px;flex-wrap:wrap;gap:6px"><span class="iv-muted" style="font-size:.82rem;margin-right:4px">프로그램</span>'+
    ['',...PL].map(p=>'<button type="button" class="iv-chipb'+(fp===p?' on':'')+'" data-fprog="'+esc(p)+'">'+(p?esc(p):'전체')+'</button>').join('')+
    (fp?'<span class="iv-muted" style="font-size:.78rem;margin-left:6px">공통 비용(프로그램 없는 지출)은 ‘전체’에서만 더해져요</span>':'')+'</div>';
  if(level!=='finance'){$('finV').innerHTML='<div class="iv-hero"><b>재정 권한이 필요합니다</b></div>';return}
  const rows=SF.filter(s=>[...DOC_STAGES,'done'].includes(s.stage)||payments.some(p=>p.student_id===s.id));
  const L=rows.map(s=>({s,...ledger(s.id)}));
  let tc=M(),tr=M(),td=M();for(const x of L){tc=mplus(tc,x.c);tr=mplus(tr,x.r);td=mplus(td,x.dueP)}
  const allR=SF.reduce((a,s)=>mplus(a,ledger(s.id).r),M());
  const spent=EF.reduce((a,x)=>madd(a,x.currency,x.amount),M());madd(spent,'KRW',comCost(CF));const profit=mminus(allR,spent);
  const hasUSD=payments.some(p=>sids.has(p.student_id)&&cu(p.currency)==='USD')||EF.some(x=>cu(x.currency)==='USD');
  const due=CF.filter(c=>c.status==='지급 예정'||c.status==='대기');const dueNet=due.reduce((a,c)=>a+Number(c.net_amount||0),0);
  // ── 돈 흐름 요약: 받은 돈 − 나간 돈 = 남는 돈 (모두 원화 환산) ──
  const REGS=SF.filter(s=>REG_ST.includes(s.stage)||s.stage==='done'), SPL=REGS.map(s=>({s,...splitOf(s)}));
  const recvK=conv(allR), sumBy=(a,f)=>a.reduce((t,x)=>t+f(x),0);
  const usdX=EF.filter(x=>cu(x.currency)==='USD'), usdTot=sumBy(usdX,x=>Number(x.amount||0)), usdCat={};usdX.forEach(x=>{const k=x.category||'기타';usdCat[k]=(usdCat[k]||0)+Number(x.amount||0)});
  const krwCat={};EF.filter(x=>cu(x.currency)==='KRW').forEach(x=>{const k=x.category||'기타';krwCat[k]=(krwCat[k]||0)+Number(x.amount||0)});
  const refT=sumBy(SPL,x=>x.hasRef?x.refCost:0), refPaid=sumBy(SPL,x=>x.hasRef&&x.c&&x.c.status==='지급 완료'?x.refCost:0), refLeftN=SPL.filter(x=>x.hasRef&&x.refCost>0&&!(x.c&&x.c.status==='지급 완료')).length;
  const mkT=sumBy(SPL,x=>x.mkAmt), mkPaid=sumBy(SPL,x=>x.mk&&x.mk.status==='완료'?x.mkAmt:0), mkLeftN=SPL.filter(x=>x.mkAmt>0&&!(x.mk&&x.mk.status==='완료')).length;
  const sentOf=id=>remitRows.reduce((t,r)=>t+(r.alloc||[]).filter(a=>a.student_id===id).reduce((u,a)=>u+Number(a.amount||0),0),0);
  const rmLeftL=SPL.map(x=>Math.max(0,x.remit-sentOf(x.s.id))), rmLeft=rmLeftL.reduce((a,b)=>a+b,0), rmLeftN=rmLeftL.filter(v=>v>0).length;
  const arrWait=remitRows.filter(r=>!r.arrived_at&&(!fp||(r.alloc||[]).some(a=>sids.has(a.student_id)))).length;
  const segs=[];if(usdTot)segs.push({k:'미국 현지 비용',v:Math.round(usdTot*fx()),c:'#5b7bb8',d:usd(usdTot)+' · '+Object.entries(usdCat).sort((a,b)=>b[1]-a[1]).map(([k,v])=>esc(k)+' '+usd(v)).join(' · ')});
  if(refT)segs.push({k:'소개 수수료',v:refT,c:'#d08a3c',d:'지급 '+won(refPaid)+' · 남음 '+won(refT-refPaid)});
  if(mkT)segs.push({k:'인투유학 수수료',v:mkT,c:'#b78ad6',d:'지급 '+won(mkPaid)+' · 남음 '+won(mkT-mkPaid)});
  const kc=['#8b98ad','#7aa6a0','#a3a07a','#a08aa8'];Object.entries(krwCat).sort((a,b)=>b[1]-a[1]).forEach(([k,v],i)=>segs.push({k:k,v,c:kc[i%kc.length],d:'원화 지출'}));
  const costK=sumBy(segs,x=>x.v), keep=recvK-costK, base=Math.max(recvK,costK)||1, pct=v=>Math.round(v/base*1000)/10;
  const noCharge=SF.filter(s=>payments.some(p=>p.student_id===s.id&&p.kind==='receipt'&&['캠프비','계약금','잔금',''].includes(p.item||''))&&!payments.some(p=>p.student_id===s.id&&p.kind==='charge'&&(p.item||'캠프비')==='캠프비'));
  const payers=SF.filter(s=>payments.some(p=>p.student_id===s.id&&p.kind==='receipt')).length, dueK=conv(td);
  const head=pbar+'<section class="iv-money"><p class="iv-mh">'+(fp?esc(fp)+' ':'전체 ')+'돈 흐름'+(usdTot||hasUSD?' <span>모두 원화로 환산 · $1 = ₩'+Number(fx()).toLocaleString('ko-KR')+'</span>':'')+'</p>'+
    '<div class="iv-flow"><div class="fb in"><small>① 받은 돈</small><b>'+won(recvK)+'</b><span>'+(payers?'학부모 '+payers+'명 · ':'')+(dueK>0?'못 받은 돈 '+won(dueK):'받을 돈 다 받음')+'</span></div><i class="op">−</i>'+
    '<div class="fb out"><small>② 나간 돈 (비용)</small><b>'+won(costK)+'</b><span>'+(segs.length?segs.map(x=>esc(x.k)).join(' · '):'아직 기록된 비용이 없어요')+'</span></div><i class="op">=</i>'+
    '<div class="fb keep'+(keep<0?' neg':'')+'"><small>③ 남는 돈 (순이익)</small><b>'+won(keep)+'</b><span>'+(recvK>0?'받은 돈의 '+Math.round(keep/recvK*100)+'%':'')+'</span></div></div>'+
    (recvK||costK?'<p class="iv-mh2">받은 돈 '+won(recvK)+'은 이렇게 나뉘어요</p><div class="iv-mbar">'+segs.map(x=>'<i style="width:'+pct(x.v)+'%;background:'+x.c+'" title="'+esc(x.k)+' '+won(x.v)+'">'+(pct(x.v)>=7?esc(x.k.replace(' 수수료',''))+' '+Math.round(pct(x.v))+'%':pct(x.v)>=4?Math.round(pct(x.v))+'%':'')+'</i>').join('')+(keep>0?'<i style="width:'+pct(keep)+'%;background:#2a9d63">'+(pct(keep)>=7?'순이익 '+Math.round(pct(keep))+'%':'')+'</i>':'')+'</div>'+
      '<div class="iv-mleg">'+segs.map(x=>'<div><i style="background:'+x.c+'"></i>'+esc(x.k)+'<b>'+won(x.v)+'</b><em>'+x.d+'</em></div>').join('')+'<div><i style="background:'+(keep<0?'#c8412f':'#2a9d63')+'"></i>남는 돈<b style="color:'+(keep<0?'#c8412f':'#1f7a4d')+'">'+won(keep)+'</b><em>'+(recvK>0?'순이익 '+Math.round(keep/recvK*100)+'%':'')+'</em></div></div>':'')+
    '</section>'+
    '<div class="iv-todo"><button type="button" class="'+(dueK>0?'warn':'ok')+'" data-fm="pay"><span><small>못 받은 돈</small><b>'+won(dueK)+'</b></span><em>'+(dueK>0?'입금 · 미수 →':'✓ 다 받음')+'</em></button>'+
    '<button type="button" class="'+(refT-refPaid>0?'warn':'ok')+'" data-fm="split"><span><small>줘야 할 소개 수수료</small><b>'+won(refT-refPaid)+'</b></span><em>'+(refLeftN?refLeftN+'명 →':'✓ 다 줌')+'</em></button>'+
    '<button type="button" class="'+(mkT-mkPaid>0?'warn':'ok')+'" data-fm="split"><span><small>줘야 할 인투유학 수수료</small><b>'+won(mkT-mkPaid)+'</b></span><em>'+(mkLeftN?mkLeftN+'명 →':'✓ 다 줌')+'</em></button>'+
    '<button type="button" class="'+(rmLeft>0||arrWait?'warn':'ok')+'" data-fm="split"><span><small>미국으로 아직 안 보낸 돈</small><b>'+won(rmLeft)+'</b></span><em>'+(rmLeftN?rmLeftN+'명':'')+(arrWait?(rmLeftN?' · ':'')+'도착 확인 '+arrWait+'건':'')+(rmLeftN||arrWait?' →':'✓ 다 보냄')+'</em></button></div>'+
    (noCharge.length?'<div class="iv-mwarn">⚠ '+noCharge.map(s=>esc(s.name)).join('·')+'은 입금은 있는데 청구(캠프비) 기록이 없어요. ‘받을 돈’ 계산이 맞도록 입금 · 미수에서 청구를 넣어 주세요.</div>':'')+
    (hasUSD?'<div class="iv-prow" style="margin:-4px 0 12px"><label class="iv-muted" style="display:inline-flex;align-items:center;gap:6px">환율 $1 = ₩<input type="number" id="iv-fx" min="1" step="any" value="'+fx()+'" style="width:96px;height:32px;padding:0 8px;border-radius:8px;border:1px solid var(--line2);background:var(--panel2);color:var(--ink)"></label>'+(window.AIM_FX?AIM_FX.note():'')+'<span class="iv-muted" style="font-size:.8rem">≈ 표시는 이 환율로 달러를 원화로 바꿔 더한 값입니다. IM Genesis 매출 현황의 환율과 같은 값을 씁니다.</span></div>':'')+
    '<div class="iv-prow" style="margin-bottom:12px"><div class="iv-seg2"><button type="button" data-fm="pay" class="'+(finMode==='pay'?'on':'')+'">입금 · 미수</button><button type="button" data-fm="com" class="'+(finMode==='com'?'on':'')+'">파트너 커미션</button><button type="button" data-fm="exp" class="'+(finMode==='exp'?'on':'')+'">지출</button><button type="button" data-fm="prog" class="'+(finMode==='prog'?'on':'')+'">프로그램별 순이익</button><button type="button" data-fm="split" class="'+(finMode==='split'?'on':'')+'">분배 · 송금</button></div>'+
    (finMode==='com'?'<button type="button" class="iv-btn" id="iv-cNew" style="margin-left:auto">+ 커미션 추가</button>':finMode==='exp'?'<button type="button" class="iv-btn" id="iv-xNew" style="margin-left:auto">+ 지출 기록</button>':finMode==='prog'?'<span class="iv-muted" style="margin-left:auto">학생의 ‘프로그램’과 지출의 ‘프로그램’ 이름으로 묶어 계산합니다.</span>':'<span class="iv-muted" style="margin-left:auto">학생 행의 ‘+ 기록’으로 청구·입금·환불을 남기세요.</span>')+'</div>';
  const curNote='<p class="iv-muted" style="margin-top:8px">원화(₩)와 달러($)는 따로 합산하고, 위 요약의 ‘≈ 환산’은 설정한 환율로 합친 값입니다. 파트너 커미션은 원화만 기록합니다.</p>';
  if(finMode==='pay'){
    $('finV').innerHTML=head+'<div class="iv-tbox"><table class="iv-dt"><thead><tr><th>학생</th><th>프로그램</th><th style="text-align:right">청구</th><th style="text-align:right">입금</th><th style="text-align:right">미수</th><th>최근 기록</th><th></th></tr></thead><tbody>'+
      (L.length?L.sort((a,b)=>mw(b.due)-mw(a.due)).map(x=>{const last=x.ps[x.ps.length-1];return '<tr><td class="nm"><b>'+esc(x.s.name)+'</b><span>'+esc(SN[x.s.stage])+'</span></td><td>'+esc(x.s.program||'')+'</td><td class="nw" style="text-align:right">'+ms(x.c)+'</td><td class="nw" style="text-align:right">'+ms(x.r)+'</td><td class="nw" style="text-align:right;'+(mpos(x.due)?'color:#c8412f;font-weight:700':'')+'">'+ms(x.due)+'</td><td><span class="iv-muted">'+(last?esc(dshort(last.paid_at||'')+' '+({charge:'청구',receipt:'입금',refund:'환불'}[last.kind])+' '+mf(last.amount,last.currency)+(last.label?' · '+last.label:'')):'-')+'</span></td><td class="nw"><button type="button" class="iv-ghost" data-pay="'+esc(x.s.id)+'" style="height:32px">+ 기록</button></td></tr>'}).join('')
        :'<tr><td colspan="7"><span class="iv-muted">계약금 입금 이후 단계의 학생이 여기에 나옵니다.</span></td></tr>')+'</tbody></table></div>'+curNote;
  }else if(finMode==='split'){
    // 분배·송금 = 인투유학 담당자 화면과 같은 장부 모듈 (assets/ledger.js): 학생별 분배 + 입금·송금 내역, 미국 송금은 학생을 골라 묶어서
    $('finV').innerHTML=head+'<div id="iv-splitHost"></div>';
    const pr=pendingRemit;pendingRemit=null;
    if(window.LEDGER)LEDGER.mount($('splitHost'),{sb,title:'분배 · 송금',program:F.p||'',fixedProg:true,hideSum:true,openRemit:pr,canConfirm:true,fx:()=>fx(),onOpen:id=>{setTab('board');openDrawer(id)},onChange:()=>{loadData().catch(()=>{})}});
    else $('splitHost').innerHTML='<p class="iv-muted">화면을 불러오지 못했어요. 새로고침해 주세요.</p>';
  }else if(finMode==='exp'){
    $('finV').innerHTML=head+(expErr?'<p class="iv-muted" style="color:#c8412f;margin-bottom:8px">지출 표가 아직 없습니다 (DB 업데이트 42_into_expenses.sql 적용 필요).</p>':'')+
      '<div class="iv-tbox"><table class="iv-dt"><thead><tr><th>날짜</th><th>분류</th><th>프로그램</th><th>거래처 · 학생</th><th style="text-align:right">금액</th><th>메모</th></tr></thead><tbody>'+
      (EF.length?EF.map(x=>'<tr><td class="nw">'+esc(dshort(x.paid_at||''))+'</td><td><button type="button" class="iv-linkb" data-xid="'+esc(x.id)+'"><span class="iv-chip c-blu">'+esc(x.category)+'</span></button></td><td>'+esc(x.program||'공통')+'</td><td>'+esc([x.vendor,sName(x.student_id)].filter(Boolean).join(' · ')||'-')+'</td><td class="nw" style="text-align:right"><b>'+mf(x.amount,x.currency)+'</b></td><td><span class="iv-muted">'+esc(x.memo||'')+'</span></td></tr>').join('')
        :'<tr><td colspan="6"><span class="iv-muted">기록된 지출이 없습니다. 학교·프로그램비, 항공, 숙소 같은 비용을 ‘+ 지출 기록’으로 남기세요.</span></td></tr>')+'</tbody></table></div>'+
      '<p class="iv-muted" style="margin-top:8px">파트너 커미션은 ‘파트너 커미션’ 탭 기록이 비용으로 자동 반영되니 여기 다시 넣지 마세요. 프로그램을 비우면 공통 비용으로 잡힙니다. 미국 현지에서 쓴 비용은 통화를 $로 고르세요.</p>';
  }else if(finMode==='prog'){
    const P={};const g=k=>P[k]||(P[k]={n:0,c:M(),r:M(),due:M(),x:M(),cm:M()});
    for(const s of SF){const lg=ledger(s.id);if(!lg.ps.length&&![...DOC_STAGES,'done'].includes(s.stage))continue;const o=g(s.program||'(프로그램 없음)');o.n++;o.c=mplus(o.c,lg.c);o.r=mplus(o.r,lg.r);o.due=mplus(o.due,lg.dueP)}
    for(const x of EF)madd(g(x.program||'공통 비용').x,x.currency,x.amount);
    for(const c of CF){if(c.status==='제외')continue;const s=SF.find(k=>k.id===c.student_id);madd(g(s?(s.program||'(프로그램 없음)'):'공통 비용').cm,'KRW',gross(c.net_amount))}
    for(const s of SF){if(!(REG_ST.includes(s.stage)||s.stage==='done'))continue;const sp=splitOf(s);if(sp.mkAmt)madd(g(s.program||'(프로그램 없음)').cm,'KRW',sp.mkAmt)}   // 인투유학 수수료도 비용
    const keys=Object.keys(P).sort((a,b)=>(a==='공통 비용')-(b==='공통 비용')||a.localeCompare(b));
    const tot={n:0,c:M(),r:M(),due:M(),x:M(),cm:M()};for(const k of keys){const o=P[k];tot.n+=o.n;for(const f of ['c','r','due','x','cm'])tot[f]=mplus(tot[f],o[f])}
    const pctOf=(net,r)=>{ if(conv(r)<=0) return '-';   // 달러가 섞이면 환율로 합쳐서 한 번에 계산
      if(net.USD||r.USD) return Math.round(conv(net)/conv(r)*100)+'%<span class="iv-muted" style="display:block;font-size:.72rem">환산 기준</span>';
      return Math.round(net.KRW/r.KRW*100)+'%'; };
    const row=(k,o,b)=>{const net=mminus(mminus(o.r,o.x),o.cm),exp=mminus(mminus(o.c,o.x),o.cm);const col=v=>(v.USD&&v.KRW?conv(v)<0:mneg(v))?'color:#c8412f':'color:#12936a';
      return '<tr class="'+(b?'tot':'')+'"'+(b?' style="font-weight:700"':'')+'><td class="nm"><b>'+esc(k)+'</b>'+(k!=='공통 비용'&&o.n?'<span>학생 '+o.n+'명</span>':'')+'</td><td class="nw" data-l="청구" style="text-align:right">'+ms(o.c)+'</td><td class="nw" data-l="입금" style="text-align:right">'+ms(o.r)+'</td><td class="nw" data-l="미수" style="text-align:right">'+ms(o.due)+'</td><td class="nw" data-l="지출" style="text-align:right">'+ms(o.x)+'</td><td class="nw" data-l="커미션 비용" style="text-align:right">'+ms(o.cm)+'</td>'+
        '<td class="nw net" data-l="순이익" style="text-align:right;'+col(net)+'"><b>'+mx(net)+'</b></td><td class="nw" data-l="이익률" style="text-align:right">'+pctOf(net,o.r)+'</td><td class="nw" data-l="예상 순이익" style="text-align:right;'+col(exp)+'">'+mx(exp)+'</td></tr>'};
    $('finV').innerHTML=head+(expErr?'<p class="iv-muted" style="color:#c8412f;margin-bottom:8px">지출 표가 아직 없어 지출 0원으로 계산했습니다 (42_into_expenses.sql 적용 필요).</p>':'')+
      '<div class="iv-tbox iv-progbox"><table class="iv-dt iv-progt"><thead><tr><th>프로그램</th><th style="text-align:right">청구</th><th style="text-align:right">입금</th><th style="text-align:right">미수</th><th style="text-align:right">지출</th><th style="text-align:right">수수료 (소개·인투유학)</th><th style="text-align:right">순이익</th><th style="text-align:right">이익률</th><th style="text-align:right">예상 순이익</th></tr></thead><tbody>'+
      (keys.length?keys.map(k=>row(k,P[k])).join('')+(keys.length>1?row('합계',tot,true):''):'<tr><td colspan="9"><span class="iv-muted">아직 정산 데이터가 없습니다.</span></td></tr>')+'</tbody></table></div>'+
      '<p class="iv-muted" style="margin-top:8px">순이익 = 입금(환불 차감) − 지출 − 소개 수수료(‘제외’ 빼고). 예상 순이익은 입금 대신 청구액으로 계산한 값으로, 미수금이 다 들어왔을 때의 순이익입니다. 이익률은 입금 대비 순이익입니다. 원화와 달러는 따로 계산하고, 달러가 있으면 ‘≈ 환산’ 줄에 위 환율로 합친 값을 보여 줍니다.</p>';
  }else{
    const pn=c=>c.partner_id?(names[c.partner_id]||'파트너'):(c.payee_name||'');
    $('finV').innerHTML=head+'<div class="iv-tbox"><table class="iv-dt"><thead><tr><th>지급 대상</th><th>학생</th><th style="text-align:right">소개 수수료 (지급액)</th><th>지급일</th><th>상태</th></tr></thead><tbody>'+
      (CF.length?CF.slice().sort((a,b)=>String(a.due_date||'9').localeCompare(String(b.due_date||'9'))).map(c=>'<tr><td class="nm"><button type="button" class="iv-linkb" data-cid="'+esc(c.id)+'"><b>'+esc(pn(c))+'</b></button><span>'+esc(c.payee_kind||'')+'</span></td><td>'+esc(sName(c.student_id))+'</td><td class="nw" style="text-align:right"><b>'+won(c.net_amount)+'</b></td><td class="nw">'+esc(c.paid_at?('지급 '+dshort(c.paid_at)):(c.due_date?('예정 '+dshort(c.due_date)):'-'))+'</td><td><span class="iv-chip '+({'지급 완료':'c-ok','지급 예정':'c-blu','제외':'c-mute'}[c.status]||'c-amb')+'">'+esc(c.status)+'</span></td></tr>').join('')
        :'<tr><td colspan="5"><span class="iv-muted">커미션이 없습니다. 파트너가 소개한 학생이 등록되면 ‘+ 커미션 추가’로 기록하세요.</span></td></tr>')+'</tbody></table></div><p class="iv-muted" style="margin-top:8px">입력한 소개 수수료가 그대로 비용이자 소개자에게 지급하는 금액입니다. 원천세는 회사가 별도로 부담하며 여기 비용에는 넣지 않습니다. 실제 신고 방식은 세무사 확인이 필요합니다. 파트너는 본인 커미션만 자기 화면에서 봅니다. 커미션은 원화(₩)로만 기록합니다.</p>';
  }
}
const XCAT=['학교·프로그램비','항공','숙소','현지 운영·식비','보험','인솔·인건비','마케팅·홍보','세미나 대관','기타'];
function expModal(x){
  const isNewX=!x;x=x||{paid_at:today(),category:'학교·프로그램비',program:F.p||'',currency:'KRW'};
  const progs=[...new Set([...progOptions(),...(x.program?[x.program]:[])])];
  editModal({title:isNewX?'지출 기록':'지출',sub:'캠프·세미나 운영에 쓴 비용. 미국 현지 비용은 $로 기록하세요. 파트너 커미션은 커미션 탭에서 기록합니다.',values:{...x,currency:cu(x.currency)},
    fields:[{k:'category',label:'분류',type:'select',opts:XCAT},{k:'program',label:'프로그램',type:'select',opts:[['','공통 비용 (프로그램 없음)'],...progs.map(p=>[p,p])]},
      {k:'amount',label:'금액 *',type:'number'},{k:'currency',label:'통화',type:'select',opts:CURS},{k:'paid_at',label:'지출일',type:'date'},
      {k:'vendor',label:'거래처',ph:'예: 학교명, 항공사, 숙소'},{k:'student_id',label:'학생 (특정 학생 비용일 때)',type:'select',opts:studentOpts()},
      {k:'memo',label:'메모',type:'textarea',full:true,rows:2}],
    onSave:async v=>{if(!v.amount||v.amount<=0){toast('금액을 입력해 주세요');return false}v.paid_at=v.paid_at||today();v.currency=cu(v.currency);
      return isNewX?run(()=>sb.from('into_expenses').insert(v),'지출을 기록했습니다'):run(()=>sb.from('into_expenses').update(v).eq('id',x.id),'저장했습니다')},
    onDelete:isNewX?null:()=>run(()=>sb.from('into_expenses').delete().eq('id',x.id),'삭제했습니다')});
}
function payModal(sid){const s=students.find(x=>x.id===sid);if(!s)return;const lg=ledger(sid);
  const lastCur=lg.ps.length?cu(lg.ps[lg.ps.length-1].currency):'KRW';
  editModal({title:s.name+' · 청구·입금 기록',sub:'청구 '+ms(lg.c,' + ')+' · 입금 '+ms(lg.r,' + ')+' · 미수 '+ms(lg.due,' + '),values:{kind:'receipt',paid_at:today(),currency:lastCur},
    fields:[{k:'kind',label:'구분',type:'select',opts:[['charge','청구 (받을 돈)'],['receipt','입금'],['refund','환불']]},{k:'amount',label:'금액 *',type:'number'},{k:'currency',label:'통화',type:'select',opts:CURS},{k:'label',label:'항목',ph:'예: 계약금 / 잔금 / 캠프비 / 대행료'},{k:'paid_at',label:'날짜',type:'date'},{k:'memo',label:'메모',type:'textarea',full:true,rows:2}],
    extra:lg.ps.length?'<div class="iv-hist"><h4>기록</h4>'+lg.ps.slice().reverse().map(p=>'<div class="iv-hrow"><span>'+esc(dshort(p.paid_at||''))+'</span><span class="iv-chip '+({charge:'c-blu',receipt:'c-ok',refund:'c-warn'}[p.kind])+'">'+({charge:'청구',receipt:'입금',refund:'환불'}[p.kind])+'</span><b>'+mf(p.amount,p.currency)+'</b><span class="iv-muted">'+esc(p.label||'')+'</span><button type="button" class="iv-x" data-pdel="'+esc(p.id)+'" aria-label="이 기록 삭제">×</button></div>').join('')+'</div>':'',
    afterOpen:()=>{$('edExtra').onclick=async e=>{const b=e.target.closest('[data-pdel]');if(!b)return;if(!b.dataset.sure){b.dataset.sure='1';b.textContent='삭제?';return}
      if(await run(()=>sb.from('into_payments').delete().eq('id',b.dataset.pdel),'기록을 지웠습니다')){$('edM').classList.remove('on');reload()}}},
    onSave:async v=>{if(!v.amount||v.amount<=0){toast('금액을 입력해 주세요');return false}v.currency=cu(v.currency);return run(()=>sb.from('into_payments').insert({...v,student_id:sid}),'기록했습니다')}});
}
function comModal(c,asNew){
  const isNewC=!c||!!asNew;c=c||{status:'대기'};
  const parts=people.filter(p=>p.role==='partner');
  editModal({title:isNewC?'커미션 추가':'커미션',sub:'입력한 소개 수수료(원)를 소개자에게 그대로 지급합니다. 원천세는 회사가 별도 부담합니다.',values:c,
    fields:[{k:'student_id',label:'학생',type:'select',opts:studentOpts()},{k:'partner_id',label:'파트너 (계정)',type:'select',opts:[['','(계정 없음)'],...parts.map(p=>[p.id,(p.name||'')+(p.partner_kind?' · '+p.partner_kind:'')])]},
      {k:'payee_name',label:'지급 대상 (계정 없을 때)',ph:'예: 새봄어학원'},{k:'payee_kind',label:'구분',type:'select',opts:[['','-'],['B2C','개인 상담실장 (B2C)'],['B2B','학원 (B2B)']]},
      {k:'net_amount',label:'소개 수수료 (원) *',type:'number'},{k:'status',label:'상태',type:'select',opts:['대기','지급 예정','지급 완료','제외']},
      {k:'due_date',label:'지급 예정일',type:'date'},{k:'paid_at',label:'지급일',type:'date'},{k:'memo',label:'메모',type:'textarea',full:true,rows:2}],
    afterOpen:()=>{const sel=document.getElementById('iv-ed-student_id');if(isNewC&&sel)sel.onchange=()=>{const s=students.find(x=>x.id===sel.value);if(s&&s.partner_id){document.getElementById('iv-ed-partner_id').value=s.partner_id;const p=parts.find(x=>x.id===s.partner_id);if(p&&p.partner_kind)document.getElementById('iv-ed-payee_kind').value=p.partner_kind}}},
    onSave:async v=>{if(v.net_amount==null||v.net_amount<0){toast('금액을 입력해 주세요');return false}if(!v.partner_id&&!v.payee_name){toast('파트너 또는 지급 대상을 적어 주세요');return false}
      if(v.status==='지급 완료'&&!v.paid_at)v.paid_at=today();
      return isNewC?run(()=>sb.from('into_commissions').insert(v),'추가했습니다'):run(()=>sb.from('into_commissions').update(v).eq('id',c.id),'저장했습니다')},
    onDelete:isNewC?null:()=>run(()=>sb.from('into_commissions').delete().eq('id',c.id),'삭제했습니다')});
}
function onFinClick(e){
  const fm=e.target.closest('[data-fm]');if(fm){finMode=fm.dataset.fm;return renderFin()}
  if(e.target.closest('#iv-cNew'))return comModal(null);
  const so=e.target.closest('[data-sopen]');if(so){setTab('board');return openDrawer(so.dataset.sopen)}
  if(e.target.closest('#iv-xNew')){if(expErr)return toast('지출 표가 아직 없습니다 (42_into_expenses.sql 적용 필요)');return expModal(null)}
  const xb=e.target.closest('[data-xid]');if(xb){const x=expenses.find(k=>k.id===xb.dataset.xid);if(x)return expModal(x)}
  const p=e.target.closest('[data-pay]');if(p)return payModal(p.dataset.pay);
  const c=e.target.closest('[data-cid]');if(c){const x=comms.find(k=>k.id===c.dataset.cid);if(x)comModal(x)}
}

/* ---------- 캠프 진행 자동화: 결제 · 분배 · 안내 일정 ---------- */
const REG_ST=['deposit','paid','prep','onsite'];
const ANCHORS={signup:'신청일(등록일)',refund_cutoff:'계약금 환불 마감일',airfare_due:'항공비 마감일',balance_due:'잔금 마감일',start_date:'출발(시작)일',end_date:'종료일'};
const CONDS={always:'항상 보냄',unpaid_deposit:'계약금 미납일 때만',unpaid_airfare:'항공비 미납일 때만',unpaid_balance:'잔금 미납일 때만',no_esta:'ESTA 대행을 고른 학생 중 ESTA 신청서를 아직 안 받았을 때만'};
const PAY_ITEMS=['계약금','잔금','항공비','기타'];
const progOf=s=>programs.find(p=>p.title===s.program)||null;
const addDays=(d,n)=>{const x=new Date(d+'T00:00:00');x.setDate(x.getDate()+n);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};
const kDate=d=>{if(!d)return '(날짜 미정)';const x=new Date(d+'T00:00:00');return (x.getMonth()+1)+'월 '+x.getDate()+'일('+'일월화수목금토'[x.getDay()]+')'};
const ddays=d=>Math.round((new Date(d+'T00:00:00')-new Date(today()+'T00:00:00'))/864e5);
// 학생 한 명의 납부 상태 (운영 담당도 볼 수 있는 요약 기준)
function money(s){
  const p=progOf(s), ps=paySum[s.id]||{}, pay=s.pay||'미납';
  const campFee=Number(ps.camp_charged)||Number(p&&(isGuardian(s)?(p.price_guardian||p.price_student):p.price_student))||0;
  const campPaid=Math.max(0,(Number(ps.camp_paid)||0)-(Number(ps.refunded)||0)), dep=Number(ps.deposit_paid)||0;
  const airC=Number(ps.airfare_charged)||0, airP=Number(ps.airfare_paid)||0, P=primOf(s), pm=P?money(P):null;
  return {p,campFee,campPaid,dep,airC,airP,balanceLeft:Math.max(0,campFee-campPaid),airLeft:Math.max(0,airC-airP),
    depAmt:P?0:(Number(p&&p.deposit_amount)||0),
    depositOk:dep>0||campPaid>0||pay==='계약금 입금'||pay==='완납'||!!(pm&&pm.depositOk),
    balanceOk:pay==='완납'||(campFee>0&&campPaid>=campFee),
    airfareOk:pay==='완납'||(airC>0?airP>=airC:airP>0)};
}
function anchorDate(s,a){if(a==='signup')return String(s.created_at||'').slice(0,10)||null;const p=progOf(s);return p?(p[a]||null):null}
function fillMsg(body,s){const m=money(s),p=m.p||{};
  const v={'학부모':s.parent||'학부모','학생':s.name||'','프로그램':s.program||'','캠프비':m.campFee?won(m.campFee):'(캠프비)','계약금':m.depAmt?won(m.depAmt):'(계약금)',
    '항공비':m.airLeft?won(m.airLeft):(m.airC?won(m.airC):'(항공비 금액)'),'잔금':m.balanceLeft?won(m.balanceLeft):'(잔금)','미납액':won(m.balanceLeft+m.airLeft),
    '환불마감일':kDate(p.refund_cutoff),'항공비마감일':kDate(p.airfare_due),'잔금마감일':kDate(p.balance_due),'출발일':kDate(p.start_date),'종료일':kDate(p.end_date),'ESTA링크':estaUrl(s),'신청서링크':APPLY_URL};
  return String(body||'').replace(/\{([^{}]+)\}/g,(x,k)=>v[k]!==undefined?v[k]:x)}
// 보낼 안내 목록: 템플릿 × 학생 → 날짜·조건 계산
function noticeItems(){
  const out=[], T=today();
  for(const t of tmpls){ if(!t.active) continue;
    for(const s of students){
      if(t.program&&t.program!==s.program) continue;
      const okStage=t.anchor==='signup'?['consult',...REG_ST].includes(s.stage):REG_ST.includes(s.stage);
      if(!okStage) continue;
      const a=anchorDate(s,t.anchor); if(!a) continue;
      const due=addDays(a,Number(t.offset_days)||0);
      const sent=nlog.find(l=>l.student_id===s.id&&l.template_id===t.id)||null;
      if(!sent&&t.created_at&&due<String(t.created_at).slice(0,10)) continue;   // 이 기능을 켜기 전 날짜는 제외
      if(!sent){ const m=money(s), cs=contOf(s);
        if(cs&&cs.seq>1&&(['signup','refund_cutoff','airfare_due','start_date'].includes(t.anchor)||['unpaid_deposit','unpaid_airfare','no_esta'].includes(t.cond))) continue;
        if(cs&&cs.seq<cs.n&&t.anchor==='end_date') continue;
        if(t.cond==='unpaid_deposit'&&m.depositOk) continue;
        if(t.cond==='unpaid_airfare'&&m.airfareOk) continue;
        if(t.cond==='unpaid_balance'&&m.balanceOk) continue;
        if(t.cond==='no_esta'&&(!(s.agency&&s.agency.esta)||['done','prog','na'].includes(docOf(s,'esta'))||apps.some(a=>a.kind==='esta'&&a.student_id===s.id))) continue; }
      out.push({s,t,due,sent,st:sent?'sent':(due<T?'late':(due===T?'today':'soon'))});
    }}
  return out.sort((x,y)=>x.due.localeCompare(y.due)||String(x.s.name).localeCompare(String(y.s.name)));
}
const freshApps=()=>apps.filter(a=>!a.reviewed||pcState(a)==='mismatch');
function alertCounts(){const it=noticeItems(),n=withSibs(freshApps()).length,t=it.filter(x=>x.st==='today').length;return {late:it.filter(x=>x.st==='late').length,today:t+n,notice:t,apps:n}}
function pushAlerts(){try{if(ctx&&ctx.onAlerts)ctx.onAlerts(alertCounts())}catch(e){}}

/* 안내 일정 화면 */
let noticeShowSent=false, noticeEdit=false;
function nCard(x){
  const msg=fillMsg(x.t.body,x.s), d=ddays(x.due), key=x.s.id+'|'+x.t.id, open=noticeOpen.has(key);
  const chip=x.st==='sent'?'<span class="iv-chip c-ok">✓ '+esc(dshort(String(x.sent.sent_at).slice(0,10)))+'</span>'
    :x.st==='late'?'<span class="iv-chip c-warn">'+(-d)+'일 지남</span>':x.st==='today'?'<span class="iv-chip c-amb">오늘</span>':'<span class="iv-chip c-blu">D-'+d+'</span>';
  // 한 줄: 상태 · 안내 이름 · 날짜 · 학생(학부모 연락처는 마우스를 올리면) · 버튼. 문구는 ‘문구’를 눌러 펼침
  return '<div class="iv-ncard one'+(x.st==='late'?' late':'')+(open?' open':'')+'"><div class="iv-nrow">'+chip+
    '<button type="button" class="iv-nt" data-nopen="'+esc(key)+'" aria-expanded="'+open+'" title="문구 '+(open?'접기':'펼치기')+'"><b>'+esc(x.t.title)+'</b><span class="iv-muted">'+esc(dshort(x.due))+'</span></button>'+
    '<button type="button" class="iv-linkb iv-nstu" data-nstu="'+esc(x.s.id)+'" title="'+esc([x.s.parent||'학부모',x.s.phone,x.s.channel||'카카오톡'].filter(Boolean).join(' · '))+'"><b>'+esc(x.s.name)+'</b>'+(x.s.grade?' <small>'+esc(x.s.grade)+'</small>':'')+'</button>'+
    '<span class="iv-nacts"><button type="button" class="iv-ghost sm" data-nopen="'+esc(key)+'">'+(open?'접기':'문구')+'</button>'+
    '<button type="button" class="iv-ghost sm" data-ncopy="'+esc(key)+'"><svg class="ic"><use href="#i-list"/></svg> 복사</button>'+
    (x.st==='sent'?'<button type="button" class="iv-ghost sm" data-nundo="'+esc(x.sent.id)+'">취소</button>'
      :'<button type="button" class="iv-btn sm" data-ndone="'+esc(key)+'">✓ 공지완료</button>')+'</span></div>'+
    (open?'<pre class="iv-nmsg">'+esc(msg)+'</pre>':'')+'</div>';
}
const noticeOpen=new Set();
function renderNotice(){
  const el=$('noticeV'); if(!el) return;
  if(noticeErr){el.innerHTML='<div class="iv-hero"><b>안내 일정 표가 아직 없습니다</b>DB 업데이트(45_into_flow.sql) 적용이 필요합니다.</div>';return}
  const it=noticeItems(), late=it.filter(x=>x.st==='late'), tod=it.filter(x=>x.st==='today'), soon=it.filter(x=>x.st==='soon'&&ddays(x.due)<=14), sent=it.filter(x=>x.st==='sent').sort((a,b)=>String(b.sent.sent_at).localeCompare(String(a.sent.sent_at)));
  const sec=(h,arr,empty)=>'<div class="iv-panel"><h3>'+h+' <span class="iv-muted">'+arr.length+'</span></h3>'+(arr.length?arr.map(nCard).join(''):'<p class="iv-muted">'+empty+'</p>')+'</div>';
  const miss=programs.filter(p=>p.kind==='camp'&&p.status!=='종료'&&(!p.refund_cutoff||!p.airfare_due||!p.balance_due));
  el.innerHTML='<section class="iv-stats"><div class="iv-stat alert"><b>'+late.length+'</b><span>놓친 안내 (기한 지남)</span></div><div class="iv-stat"><b>'+tod.length+'</b><span>오늘 보낼 안내</span></div><div class="iv-stat"><b>'+soon.length+'</b><span>2주 안 예정</span></div><div class="iv-stat"><b>'+sent.length+'</b><span>공지완료</span></div></section>'+
    (fa=>fa.length?'<div class="iv-panel" style="border-left:3px solid var(--amb,#d97706)"><div class="iv-prow" style="flex-wrap:wrap"><h3 style="margin:0"><svg class="ic"><use href="#i-file"/></svg> 확인 안 한 온라인 신청서 <span class="iv-muted">'+withSibs(fa).length+'</span></h3><span class="iv-muted" style="font-size:.8rem">메뉴 숫자에 들어가요 · 확인 완료를 누르면 빠져요</span>'+(fa.filter(a=>a.reviewed!==true).length>1?'<button type="button" class="iv-ghost sm" data-nrevall="1" style="margin-left:auto">✓ 모두 확인 완료</button>':'')+'</div>'+
      withSibs(fa).map(a=>{const st=a.student_id&&students.find(x=>x.id===a.student_id);const fam=sibApps(a).map(x=>stuName(x.student_id)).filter(Boolean);const nm=[st?st.name:((a.data&&(a.data.name||a.data.student_name))||'이름 없음'),...fam].join(' · ');const mis=pcState(a)==='mismatch';
        return '<div class="iv-prow" style="flex-wrap:wrap;padding:8px 0;border-top:1px solid var(--line,#e5e7eb)">'+(st?'<button type="button" class="iv-linkb" data-nstu="'+esc(st.id)+'"><b>'+esc(nm)+'</b></button>':'<b>'+esc(nm)+'</b>')+' <span>'+esc(AKIND[a.kind]||a.kind)+'</span> <small class="iv-muted">'+esc(fmt(a.created_at))+'</small>'+(mis?' <span class="iv-chip c-warn">여권 불일치 — 학생 카드에서 처리</span>':'')+
          (a.reviewed!==true?'<button type="button" class="iv-ghost sm" data-nrev="'+esc(a.id)+'" style="margin-left:auto">✓ 확인 완료</button>':'')+'</div>'}).join('')+'</div>':'')(freshApps())+
    (miss.length?'<div class="iv-note" style="display:block"><svg class="ic"><use href="#i-alert"/></svg> 마감일이 비어 있는 차수: '+miss.map(p=>'<button type="button" class="iv-linkb" data-nprog="'+esc(p.id)+'">'+esc(p.title)+'</button>').join(', ')+' — 캠프·세미나에서 환불·항공비·잔금 마감일을 넣어야 안내가 자동으로 잡힙니다.</div>':'')+
    '<p class="iv-muted" style="margin:0 0 12px">‘<svg class="ic"><use href="#i-list"/></svg> 복사’ → 카카오톡에 붙여넣어 보낸 뒤 ‘공지완료’를 누르세요. 보낼 문구는 안내 이름이나 ‘문구’를 누르면 보이고, 학부모 연락처는 학생 이름에 마우스를 올리면 보입니다. 입금이 기록되면 해당 안내(계약금·항공비·잔금)는 자동으로 빠집니다.</p>'+
    sec('<i class="icdot over"></i>놓친 안내',late,'놓친 안내가 없습니다.')+sec('<i class="icdot today"></i>오늘 보낼 안내',tod,'오늘 보낼 안내가 없습니다.')+sec('<i class="icdot next"></i>앞으로 2주',soon,'2주 안에 예정된 안내가 없습니다.')+
    '<div class="iv-panel"><div class="iv-prow"><h3 style="margin:0">✓ 공지완료 <span class="iv-muted">'+sent.length+'</span></h3><button type="button" class="iv-ghost" id="iv-nSent" style="margin-left:auto">'+(noticeShowSent?'접기':'펼치기')+'</button></div>'+(noticeShowSent?(sent.length?sent.map(nCard).join(''):'<p class="iv-muted">아직 없습니다.</p>'):'')+'</div>'+
    '<div class="iv-panel"><div class="iv-prow"><h3 style="margin:0">안내 문구 · 일정 설정 <span class="iv-muted">'+tmpls.length+'</span></h3><button type="button" class="iv-ghost" id="iv-nTpl" style="margin-left:auto">'+(noticeEdit?'접기':'펼치기')+'</button><button type="button" class="iv-btn" id="iv-nNew">+ 안내 추가</button></div>'+
    (noticeEdit?'<div class="iv-tbox" style="margin-top:10px"><table class="iv-dt"><thead><tr><th>안내</th><th>차수</th><th>언제</th><th>조건</th><th></th></tr></thead><tbody>'+
      tmpls.slice().sort((a,b)=>(a.sort||0)-(b.sort||0)).map(t=>'<tr><td class="nm"><button type="button" class="iv-linkb" data-ntpl="'+esc(t.id)+'"><b>'+esc(t.title)+'</b></button>'+(t.active?'':'<span>꺼짐</span>')+'</td><td>'+esc(t.program||'모든 캠프')+'</td><td class="nw">'+esc(ANCHORS[t.anchor]||t.anchor)+' '+(Number(t.offset_days)?(t.offset_days<0?(-t.offset_days)+'일 전':t.offset_days+'일 후'):'당일')+'</td><td>'+esc(CONDS[t.cond]||t.cond)+'</td><td class="nw"><button type="button" class="iv-ghost" data-ntpl="'+esc(t.id)+'" style="height:32px">수정</button></td></tr>').join('')+
      '</tbody></table></div><p class="iv-muted" style="margin-top:8px">문구에 쓸 수 있는 칸: {학부모} {학생} {프로그램} {캠프비} {계약금} {항공비} {잔금} {미납액} {환불마감일} {항공비마감일} {잔금마감일} {출발일} {종료일} {ESTA링크} {신청서링크}</p>':'')+'</div>';
}
function tplModal(t){
  const isNewT=!t;t=t||{active:true,anchor:'start_date',offset_days:-7,cond:'always',sort:tmpls.length+1};
  editModal({title:isNewT?'안내 추가':'안내 수정',sub:'기준일에서 며칠 전/후에 보낼지 정하면, 차수에 등록된 학생마다 알림이 자동으로 잡힙니다.',values:{...t,active:t.active!==false},
    fields:[{k:'title',label:'안내 이름 *',full:true,ph:'예: 항공비 납부 안내'},{k:'program',label:'적용 차수',type:'select',opts:[['','모든 캠프 차수'],...programs.filter(p=>p.kind==='camp').map(p=>[p.title,p.title])]},
      {k:'anchor',label:'기준일',type:'select',opts:Object.entries(ANCHORS)},{k:'offset_days',label:'며칠 (전: -7 · 당일: 0 · 후: 3)',type:'number'},
      {k:'cond',label:'보내는 조건',type:'select',opts:Object.entries(CONDS)},{k:'sort',label:'정렬 순서',type:'number'},{k:'active',label:'사용',type:'check'},
      {k:'body',label:'보낼 문구 — {학부모} {학생} {프로그램} {캠프비} {계약금} {항공비} {잔금} {미납액} {환불마감일} {항공비마감일} {잔금마감일} {출발일} {종료일} {ESTA링크} {신청서링크}',type:'textarea',full:true,rows:9}],
    afterOpen:()=>{const o=document.getElementById('iv-ed-offset_days');if(o){o.removeAttribute('min');o.setAttribute('step','1')}},
    onSave:async v=>{if(!v.title){toast('안내 이름을 입력해 주세요');return false}v.program=v.program||null;v.offset_days=Number(v.offset_days)||0;v.sort=Number(v.sort)||0;v.body=v.body||'';
      return isNewT?run(()=>sb.from('into_notice_templates').insert(v),'안내를 추가했습니다'):run(()=>sb.from('into_notice_templates').update(v).eq('id',t.id),'저장했습니다')},
    onDelete:isNewT?null:()=>run(()=>sb.from('into_notice_templates').delete().eq('id',t.id),'삭제했습니다')});
}
async function onNoticeClick(e){
  if(e.target.closest('[data-ngo]'))return setTab(e.target.closest('[data-ngo]').dataset.ngo);
  {const r=e.target.closest('[data-nrev],[data-nrevall]');if(r){const one=r.dataset.nrev&&apps.find(a=>a.id===r.dataset.nrev);const ids=one?[one.id,...sibApps(one).map(x=>x.id)]:freshApps().filter(a=>a.reviewed!==true).map(a=>a.id);if(!ids.length)return;
    if(await run(()=>sb.from('into_applications').update({reviewed:true}).in('id',ids),ids.length>1?ids.length+'건 확인 완료로 표시했어요':'확인 완료로 표시했어요')){for(const a of apps)if(ids.includes(a.id))a.reviewed=true;render();pushAlerts()}return}
   }
  const c=e.target.closest('[data-ncopy]');
  if(c){const [sid,tid]=c.dataset.ncopy.split('|');const s=students.find(x=>x.id===sid),t=tmpls.find(x=>x.id===tid);if(!s||!t)return;
    const msg=fillMsg(t.body,s);try{await navigator.clipboard.writeText(msg);toast('복사했어요 — 카카오톡에 붙여넣고 보낸 뒤 ‘공지완료’를 눌러 주세요')}catch(err){window.prompt('아래 문구를 복사하세요',msg)}return}
  const d=e.target.closest('[data-ndone]');
  if(d){const [sid,tid]=d.dataset.ndone.split('|');if(await run(()=>sb.from('into_notice_log').insert({student_id:sid,template_id:tid}),'공지완료로 표시했습니다'))reload();return}
  const u=e.target.closest('[data-nundo]');
  if(u){if(await run(()=>sb.from('into_notice_log').delete().eq('id',u.dataset.nundo),'공지완료를 취소했습니다'))reload();return}
  const op=e.target.closest('[data-nopen]');if(op){const k=op.dataset.nopen;noticeOpen.has(k)?noticeOpen.delete(k):noticeOpen.add(k);return renderNotice()}
  const st=e.target.closest('[data-nstu]');if(st){setTab('board');return openDrawer(st.dataset.nstu)}
  const np=e.target.closest('[data-nprog]');if(np){progSel=np.dataset.nprog;return setTab('prog')}
  if(e.target.closest('#iv-nSent')){noticeShowSent=!noticeShowSent;return renderNotice()}
  if(e.target.closest('#iv-nTpl')){noticeEdit=!noticeEdit;return renderNotice()}
  if(e.target.closest('#iv-nNew'))return tplModal(null);
  const tp=e.target.closest('[data-ntpl]');if(tp){const t=tmpls.find(x=>x.id===tp.dataset.ntpl);if(t)tplModal(t)}
}

/* 학생 상세: 결제 · 정산 */
const studentPays=id=>payments.filter(p=>p.student_id===id);
function chargeOf(id,item){return payments.find(p=>p.student_id===id&&p.kind==='charge'&&(p.item||'캠프비')===item)}
const payoutOf=(id,k)=>payouts.find(p=>p.student_id===id&&p.kind===k);
const commOf=id=>comms.find(c=>c.student_id===id&&c.status!=='제외');
const commNone=id=>comms.find(c=>c.student_id===id&&c.status==='제외');   // '소개 수수료 없음'으로 정한 기록
const isGuardian=s=>/학부모|보호자|부모/.test((s&&s.grade)||'');   // 학부모(보호자) 참가 카드 — 기본 소개 수수료 없음
function splitOf(s){const m=money(s),p=m.p||{},c=commOf(s.id),mk=payoutOf(s.id,'marketing'),rm=payoutOf(s.id,'remit');
  const hasRef=!!(s.partner_id||s.partner_note), sec=!!primOf(s), x=c?null:commNone(s.id), noRef=!!x||(!c&&isGuardian(s));
  const refCost=c?gross(c.net_amount):(!noRef&&!sec&&hasRef&&p.referral_fee?gross(p.referral_fee):0);
  const mkAmt=mk?Number(mk.amount):(sec||isGuardian(s)?0:(Number(p.marketing_fee)||0));   // 학부모 카드는 인투유학 없음
  const remit=Math.max(0,m.campPaid-refCost-mkAmt);
  return {m,c,x,noRef,mk,rm,hasRef,refCost,mkAmt,remit,remitAmt:rm?Number(rm.amount):remit};}
function renderPayBox(s){
  const el=$('payWrap'); if(!el) return;
  if(!s){el.innerHTML='';return}
  const m=money(s);
  const ok=b=>b?'<span class="iv-chip c-ok">✓</span>':'<span class="iv-chip c-mute">–</span>';
  let h='<div class="sec"><svg class="ic"><use href="#i-card"/></svg> 결제 · 정산</div><div class="iv-paystat">계약금 '+ok(m.depositOk)+' 항공비 '+ok(m.airfareOk)+' 잔금 '+ok(m.balanceOk)+'</div>';
  if(level!=='finance'){el.innerHTML=h+'<p class="iv-muted" style="font-size:.8rem;margin-top:6px">금액 입력은 재정 권한자가 합니다.</p>';return}
  if(noticeErr){el.innerHTML=h+'<p class="iv-muted">DB 업데이트(45_into_flow.sql) 적용 후 금액 입력이 열립니다.</p>';return}
  const sp=splitOf(s), ps=studentPays(s.id).slice().sort((a,b)=>String(b.paid_at||'').localeCompare(String(a.paid_at||'')));
  const nextItem=!m.depositOk?'계약금':(!m.airfareOk&&m.airC?'항공비':(!m.balanceOk?'잔금':'기타'));
  const sugg=nextItem==='계약금'?m.depAmt:nextItem==='잔금'?m.balanceLeft:nextItem==='항공비'?m.airLeft:'';
  h+='<div class="iv-paysum"><div><small>캠프비</small><b>'+won(m.campFee)+'</b></div><div><small>받음</small><b>'+won(m.campPaid)+'</b></div><div><small>남은 잔금</small><b'+(m.balanceLeft?' style="color:#c8412f"':'')+'>'+won(m.balanceLeft)+'</b></div><div><small>항공비 (별도)</small><b>'+won(m.airP)+' / '+won(m.airC)+'</b></div></div>'+
   '<div class="grid"><label class="f">캠프비 (원)<input id="iv-pf-fee" type="number" min="0" value="'+(m.campFee||'')+'"></label><label class="f">항공비 (원, 발권 후)<input id="iv-pf-air" type="number" min="0" value="'+(m.airC||'')+'" placeholder="별도"></label></div>'+
   '<div class="acts" style="margin-top:6px"><button type="button" class="iv-ghost" id="iv-pf-save">금액 저장</button></div>'+
   '<div class="sec" style="margin-top:12px">입금 기록</div><div class="iv-payadd"><select id="iv-pa-item">'+PAY_ITEMS.map(x=>'<option'+(x===nextItem?' selected':'')+'>'+x+'</option>').join('')+'</select>'+
   '<input id="iv-pa-amt" type="number" min="0" placeholder="금액" value="'+(sugg||'')+'"><input id="iv-pa-date" type="date" value="'+today()+'"><button type="button" class="iv-btn" id="iv-pa-add">입금 기록</button></div>'+
   (ps.length?'<div class="iv-hist">'+ps.map(p=>'<div class="iv-hrow"><span>'+esc(dshort(p.paid_at||''))+'</span><span class="iv-chip '+({charge:'c-blu',receipt:'c-ok',refund:'c-warn'}[p.kind])+'">'+({charge:'청구',receipt:'입금',refund:'환불'}[p.kind])+'</span><span>'+esc(p.item||p.label||'')+'</span><b>'+mf(p.amount,p.currency)+'</b><button type="button" class="iv-x" data-ppdel="'+esc(p.id)+'" aria-label="이 기록 삭제">×</button></div>').join('')+'</div>':'')+
   '<div class="sec" style="margin-top:12px">분배 · 송금 <small class="iv-muted" style="font-weight:500">받은 캠프비 기준</small></div><div class="iv-split2">'+
   '<div><span>소개 수수료'+(sp.hasRef?' · '+esc(partnerName(s)):'')+'</span>'+(sp.hasRef?'<input class="iv-spin" id="iv-sp-ref" type="number" min="0" step="10000" value="'+(sp.c?Number(sp.c.net_amount):sp.noRef?0:(sp.refCost||''))+'" placeholder="금액" aria-label="소개 수수료 금액">'+(sp.noRef?'<span class="iv-chip c-mute">수수료 없음</span>':sp.c?'<span class="iv-chip '+(sp.c.status==='지급 완료'?'c-ok':'c-amb')+'">'+esc(sp.c.status)+'</span>'+(sp.c.status!=='지급 완료'?'<button type="button" class="iv-ghost" data-pdone="ref">지급 완료</button>':''):'<span class="iv-chip c-mute">미등록</span>'):'<b><span class="iv-muted">소개자 없음</span></b>')+'</div>'+
   '<div><span>인투유학</span><input class="iv-spin" id="iv-sp-mk" type="number" min="0" step="10000" value="'+(sp.mk?Number(sp.mk.amount):isGuardian(s)?0:(sp.mkAmt||''))+'" placeholder="0" aria-label="인투유학 금액">'+(sp.mk&&sp.mk.status==='완료'?'<span class="iv-chip c-ok">완료 '+esc(dshort(sp.mk.paid_at||''))+'</span>':'<button type="button" class="iv-ghost" data-pdone="marketing">지급 완료</button>')+'</div>'+
   '<div><span>미국 송금 <small class="iv-muted">받은 캠프비 − 소개 수수료 − 인투유학</small></span><b>'+won(sp.remit)+'</b>'+(()=>{const my=remitRows.filter(r=>(r.alloc||[]).some(a=>a.student_id===s.id));if(!my.length)return sp.rm&&sp.rm.status==='완료'?'<span class="iv-chip c-ok">송금 '+esc(dshort(sp.rm.paid_at||''))+'</span>':'<span class="iv-chip c-amb">대기</span>'+(sp.remit>0?' <button type="button" class="iv-ghost" data-goremit="'+esc(s.id)+'">미국 송금 기록 →</button>':'');
      return my.map(r=>{const a=(r.alloc||[]).filter(x=>x.student_id===s.id).reduce((t,x)=>t+Number(x.amount),0);const usd=r.arrived_usd&&Number(r.amount)?Math.round(Number(r.arrived_usd)*a/Number(r.amount)*100)/100:0;
        return '<span class="iv-chip '+(r.arrived_at?'c-ok':'c-blu')+'" title="'+esc(won(a))+'">'+esc(r.ref_no||'')+' · '+(r.arrived_at?'미국 도착'+(usd?' $'+usd.toLocaleString('en-US'):''):'송금됨 '+esc(dshort(r.date||'')))+'</span>'}).join(' ')})()+'</div></div>'+
   '<div class="acts" style="margin-top:8px"><button type="button" class="iv-ghost" id="iv-sp-save">분배 금액 저장</button></div>'+
   '<p class="iv-muted" style="font-size:.76rem;margin-top:6px">이 학생만 금액을 바꿀 수 있어요. 미국 송금은 ‘미국 송금 기록 →’을 누르면 분배·송금에서 이 학생이 골라진 채로 열려요. 다른 학생과 묶어서 한 번에 보내도 돼요. 차수 전체 기본값은 캠프·세미나 → 수정에서 바꿉니다.</p>';
  el.innerHTML=h;
}
// 입금이 들어오면 납부 상태·단계·분배 항목을 자동으로 맞춤
async function autoAfterPay(s){
  const m=money(s), p=m.p||{}, rows=[];
  {const fee=isGuardian(s)?(p.price_guardian||p.price_student):p.price_student;   // 학부모 카드는 보호자 요금
  if(!chargeOf(s.id,'캠프비')&&fee) rows.push(sb.from('into_payments').insert({student_id:s.id,kind:'charge',item:'캠프비',label:'캠프비',amount:Number(fee),paid_at:today()}));}
  if((m.campPaid>0||m.dep>0)&&!primOf(s)){   // 연속 참가 2차 카드는 수수료·인투유학을 다시 만들지 않음
    if((s.partner_id||s.partner_note)&&p.referral_fee&&!commOf(s.id)&&!commNone(s.id)&&!isGuardian(s)) rows.push(sb.from('into_commissions').insert({student_id:s.id,partner_id:s.partner_id||null,payee_name:s.partner_id?null:(s.partner_note||null),net_amount:Number(p.referral_fee),status:'대기',memo:'자동 생성 · '+(s.program||'')}));
    if(p.marketing_fee&&!payoutOf(s.id,'marketing')&&!isGuardian(s)) rows.push(sb.from('into_payouts').insert({student_id:s.id,kind:'marketing',amount:Number(p.marketing_fee)}));
  }
  for(const r of rows){const x=await r;if(x.error){toast(errMsg(x.error));break}}
  const newPay=s.pay==='환불'?'환불':(m.balanceOk&&m.campFee>0&&m.campPaid>=m.campFee?'완납':(m.depositOk?'계약금 입금':'미납'));
  const patch={};
  if(newPay!==s.pay) patch.pay=newPay;
  if(newPay==='완납'&&['inquiry','consult','deposit'].includes(s.stage)) patch.stage='paid';
  else if(newPay==='계약금 입금'&&['inquiry','consult'].includes(s.stage)) patch.stage='deposit';
  if(Object.keys(patch).length) await sb.from('into_students').update(patch).eq('id',s.id);
}
async function onPayBoxClick(e){
  const gr=e.target.closest('[data-goremit]');if(gr){const id=gr.dataset.goremit;closeDrawer(true);F.p='';saveF();INTO.openSplit('split',[id]);return}
  const s=students.find(x=>x.id===selId); if(!s) return;
  if(e.target.closest('#iv-pf-save')){
    const fee=Number($('pf-fee').value)||0, air=Number($('pf-air').value)||0;
    const ok=await run(async()=>{
      for(const [item,amt] of [['캠프비',fee],['항공비',air]]){const c=chargeOf(s.id,item);
        if(c){const r=amt?await sb.from('into_payments').update({amount:amt}).eq('id',c.id):await sb.from('into_payments').delete().eq('id',c.id);if(r.error)return r}
        else if(amt){const r=await sb.from('into_payments').insert({student_id:s.id,kind:'charge',item,label:item,amount:amt,paid_at:today()});if(r.error)return r}}
      return {};},'금액을 저장했습니다');
    if(ok){await reload();const s2=students.find(x=>x.id===s.id);if(s2){await autoAfterPay(s2);await reload()}}
    return}
  if(e.target.closest('#iv-pa-add')){
    const item=$('pa-item').value, amt=Number($('pa-amt').value)||0, d=$('pa-date').value||today();
    if(!(amt>0)){toast('금액을 입력해 주세요');return}
    if(await run(()=>sb.from('into_payments').insert({student_id:s.id,kind:'receipt',item,label:item,amount:amt,paid_at:d}),item+' '+won(amt)+' 입금을 기록했습니다')){
      await reload();const s2=students.find(x=>x.id===s.id);if(s2){await autoAfterPay(s2);await reload()}}
    return}
  const del=e.target.closest('[data-ppdel]');
  if(del){if(!del.dataset.sure){del.dataset.sure='1';del.textContent='삭제?';return}
    if(await run(()=>sb.from('into_payments').delete().eq('id',del.dataset.ppdel),'기록을 지웠습니다')){await reload();const s2=students.find(x=>x.id===s.id);if(s2){await autoAfterPay(s2);await reload()}}return}
  if(e.target.closest('#iv-sp-save')){
    const sp=splitOf(s), num=id=>{const el=$(id);if(!el)return null;const v=el.value.trim();return v===''?null:Math.max(0,Number(v)||0)};
    const ref=num('sp-ref'), mkv=num('sp-mk'), rmv=num('sp-rm');
    const ok=await run(async()=>{let r;
      if(sp.hasRef){
        if(sp.c){if(ref!=null&&ref!==Number(sp.c.net_amount)){r=await sb.from('into_commissions').update(ref===0&&sp.c.status!=='지급 완료'?{net_amount:0,status:'제외'}:{net_amount:ref}).eq('id',sp.c.id);if(r.error)return r}}
        else if(ref===0){if(!sp.x){r=await sb.from('into_commissions').insert({student_id:s.id,partner_id:s.partner_id||null,payee_name:s.partner_id?null:(s.partner_note||null),net_amount:0,status:'제외',memo:'소개 수수료 없음 · '+(s.program||'')});if(r.error)return r}}
        else if(ref&&sp.x){r=await sb.from('into_commissions').update({net_amount:ref,status:'대기'}).eq('id',sp.x.id);if(r.error)return r}
        else if(ref){r=await sb.from('into_commissions').insert({student_id:s.id,partner_id:s.partner_id||null,payee_name:s.partner_id?null:(s.partner_note||null),net_amount:ref,status:'대기',memo:'학생 창에서 입력 · '+(s.program||'')});if(r.error)return r}}
      for(const [k,v,cur] of [['marketing',mkv,sp.mk]]){
        if(cur&&cur.status==='완료'){if(v!=null&&v!==Number(cur.amount)){r=await sb.from('into_payouts').update({amount:v}).eq('id',cur.id);if(r.error)return r}continue}
        if(v==null){if(cur){r=await sb.from('into_payouts').delete().eq('id',cur.id);if(r.error)return r}continue}
        r=cur?await sb.from('into_payouts').update({amount:v}).eq('id',cur.id):await sb.from('into_payouts').insert({student_id:s.id,kind:k,amount:v});if(r.error)return r}
      return {};},'분배 금액을 저장했습니다');
    if(ok)reload();return}
  const mk=e.target.closest('[data-pmake]');
  if(mk){const p=progOf(s)||{};return comModal({student_id:s.id,partner_id:s.partner_id||'',payee_name:s.partner_id?'':(s.partner_note||''),net_amount:p.referral_fee||null,status:'대기'},true)}
  const dn=e.target.closest('[data-pdone]');
  if(dn){const k=dn.dataset.pdone, sp=splitOf(s);
    if(k==='ref'&&sp.c){if(await run(()=>sb.from('into_commissions').update({status:'지급 완료',paid_at:today()}).eq('id',sp.c.id),'소개 수수료 지급 완료'))reload();return}
    const inp=$(k==='marketing'?'sp-mk':'sp-rm'), typed=inp&&inp.value.trim()!==''?Math.max(0,Number(inp.value)||0):null;
    const amt=typed!=null?typed:(k==='marketing'?sp.mkAmt:sp.remit), cur=payoutOf(s.id,k);
    const row={student_id:s.id,kind:k,amount:amt,status:'완료',paid_at:today()};
    if(await run(()=>cur?sb.from('into_payouts').update(row).eq('id',cur.id):sb.from('into_payouts').insert(row),k==='remit'?'미국 송금 완료로 표시했습니다':'인투유학 지급 완료로 표시했습니다'))reload();
  }
}

/* ---------- 온라인 신청서 (camp/apply.html · camp/esta.html) ---------- */
const SITE='https://im.imamericagroup.com';
const APPLY_URL=SITE+'/camp/apply.html';
const estaUrl=s=>{s=primOf(s)||s;return SITE+'/camp/esta.html'+(s&&s.apply_token?'?t='+s.apply_token:'')};
function whoBy(id){return id?(names[id]||'팀원'):'학부모 (온라인)'}
const AKIND={camp:'캠프 신청서',esta:'ESTA 신청서',sign:'동의서 서명',paper:'종이 동의서'};
const signUrl=s=>{s=primOf(s)||s;return SITE+'/camp/sign.html?t='+(s&&s.apply_token||'')};
const CDOC={consent:'입소·환불 동의서',travel:'여행 동의서',medical:'의료 위임장'};
// 서명된 동의서가 있는지 (캠프 신청서 서명 · 동의서 서명 링크 · 종이 서명본)
const signedApp=s=>{s=primOf(s)||s;return s?apps.find(a=>a.student_id===s.id&&((a.kind==='camp'||a.kind==='sign')&&a.data&&a.data.signatures||a.kind==='paper')):null};
// 가족 = 보호자 연락처가 같은 학생 (DB into_family와 같은 기준) · 만 18세 미만이 서명 대상 아이
const phDig=s=>String(s&&s.phone||'').replace(/\D/g,'');
const isKid=s=>{const b=(s.profile||{}).birth;if(/^\d{4}-\d\d-\d\d$/.test(b||'')){const t=new Date(),d=new Date(b+'T00:00:00');let a=t.getFullYear()-d.getFullYear();if(t.getMonth()<d.getMonth()||(t.getMonth()===d.getMonth()&&t.getDate()<d.getDate()))a--;return a<18}return String(s.grade||'').trim()!=='학부모'};
const famOf=s=>{s=primOf(s)||s;const ph=phDig(s);return ph?students.filter(x=>x.id===s.id||(!primOf(x)&&phDig(x)===ph&&!['hold','done'].includes(x.stage))):[s]};
const famKids=s=>famOf(s).filter(isKid);
const needSign=s=>isKid(s)&&['travel','medical','consent'].some(k=>!['done','na'].includes(docOf(s,k)));
const AF={camp:[['programs','희망 프로그램'],['participant_label','참가 구분'],['group_text','함께 신청'],['name','지원자'],['name_en','영문 성명'],['sex','성별'],['birth','생년월일'],['age','만 나이'],['phone','지원자 연락처'],['school','현재 학력'],['addr_ko','주소'],['addr_en','영문 주소'],['guardian_name','주 보호자'],['guardian_name_en','보호자 영문'],['guardian_phone','보호자 연락처'],['guardian_relation','관계'],['source','알게 된 경로'],['agency','출국 대행'],['consent','개인정보 동의'],['refund_ack','환불 규정 확인']],
  sign:[['name_en','학생 영문'],['birth','생년월일'],['passport_no','여권번호'],['programs','프로그램'],['consent','개인정보 동의'],['refund_ack','환불 규정 확인']],
  paper:[['docs_txt','완료로 표시한 서류'],['note','메모']],
  esta:[['student_name','학생'],['surname_en','영문 성'],['given_en','영문 이름'],['other_names','다른 이름'],['sex','성별'],['birth','생년월일'],['birth_city','출생 도시'],['birth_country','출생 국가'],['passport_no','여권번호'],['passport_country','발급 국가'],['national_id','주민등록번호'],['passport_issue','발급일'],['passport_expiry','만료일'],['other_nat','다른 국적'],['email','이메일'],['phone','전화'],['addr_en','영문 주소'],['city_en','시·구'],['state_en','시·도'],['sns','SNS'],['father_sur','아버지 성'],['father_given','아버지 이름'],['mother_sur','어머니 성'],['mother_given','어머니 이름'],['school_en','학교'],['school_addr','학교 주소'],['emer_name','비상연락 성함'],['emer_phone','비상연락 전화'],['emer_email','비상연락 이메일']]};
function aVal(v){if(Array.isArray(v))return v.join(' + ');if(v===true)return '예';if(v===false)return '아니요';return v==null?'':String(v)}
function appBody(a){const d=Object.assign({},a.data||{});if(a.kind==='paper'&&Array.isArray(d.docs))d.docs_txt=d.docs.map(k=>CDOC[k]||k).join(' · ');const rows=(AF[a.kind]||[]).filter(([k])=>d[k]!==undefined&&d[k]!==''&&!(Array.isArray(d[k])&&!d[k].length));
  let h='<table class="iv-atab">'+rows.map(([k,n])=>'<tr><th>'+esc(n)+'</th><td>'+(k==='national_id'?(v=>'<span data-nid="'+esc(v)+'">'+esc(v.length>7?v.slice(0,6)+'-'+v.slice(6,7)+'******':v)+'</span> <button type="button" class="iv-linkb" data-nidshow>보기 · 복사</button>')(String(d[k])):esc(k==='agency'&&Array.isArray(d[k])?(d[k].map(x=>(AG.find(g=>g[0]===x)||[x,x])[1]).join(' · ')+' — 대행료 '+won(agFee(d[k].length))):aVal(d[k])))+'</td></tr>').join('');
  if(a.kind==='esta'&&!d.national_id)h+='<tr><th>주민등록번호</th><td><span class="iv-muted">이 신청서에는 없어요 (항목 추가 전 접수) — 따로 받아 주세요</span></td></tr>';
  if(a.kind==='esta'){const yes=[1,2,3,4,5,6,7,8,9].filter(i=>d['q'+i]==='예');h+='<tr><th>자격 질문</th><td>'+(yes.length?'<b style="color:#c8412f">‘예’ 응답: '+yes.join(', ')+'번 — 확인 필요</b>':'모두 ‘아니요’')+'</td></tr>'}
  h+='</table>';
  h+=pcBody(a);
  if(d.files_purged_at)h+='<p class="iv-muted" style="font-size:.8rem;margin-top:6px"><svg class="ic"><use href="#i-trash"/></svg> 여권 사본 자동 파기됨 · '+esc(fmt(d.files_purged_at))+(d.files_purged_reason?' ('+esc(d.files_purged_reason)+')':'')+'</p>';
  const fs=Array.isArray(a.files)?a.files:[];
  if((a.kind==='camp'||a.kind==='sign')&&d.signatures&&d.signatures.accompany==='both'){h+='<div class="iv-pchk"><b><svg class="ic"><use href="#i-pen"/></svg> 부모 서명</b> 부모님 두 분이 함께 감 — 여행 동의서 · 의료 위임장 필요 없음</div>'}
  else if((a.kind==='camp'||a.kind==='sign')&&d.signatures){const sg=d.signatures;h+='<div class="iv-pchk"><b><svg class="ic"><use href="#i-pen"/></svg> 부모 서명</b> '+esc([sg.father?'아버지 '+(sg.father_name||''):'',sg.mother?'어머니 '+(sg.mother_name||''):''].filter(Boolean).join(' · '))+(sg.accompany==='father'||sg.accompany==='mother'?' <span class="iv-muted">· '+(sg.accompany==='father'?'아버지':'어머니')+'가 함께 감'+(sg.accompany_name?' ('+esc(sg.accompany_name)+')':'')+'</span>':'')+(sg.split?' <span class="iv-muted">· 한 분씩 따로 서명</span>':'')+(sg.reason?' <span style="color:#c8412f">· 한 분만 서명 — '+esc(sg.reason)+'</span>':'')+' <button type="button" class="iv-ghost sm" data-act="lt:'+esc(a.id)+'" style="margin-left:6px"><svg class="ic"><use href="#i-file"/></svg> 동의서 보기 · 인쇄</button></div>'}
  if(fs.length)h+='<div class="iv-prow" style="flex-wrap:wrap;margin-top:6px">'+fs.map(f=>'<button type="button" class="iv-ghost sm" data-afile="'+esc(f.path)+'">'+(f.key==='selfie'?'<svg class="ic"><use href="#i-camera"/></svg> 셀피 · ':f.key==='paper'?'<svg class="ic"><use href="#i-file"/></svg> 서명본 · ':f.key==='sign'?'<svg class="ic"><use href="#i-pen"/></svg> 서명 · ':'<svg class="ic"><use href="#i-clip"/></svg> 여권 · ')+esc(f.name||'')+'</button>').join('')+'</div>';
  return h}
const subKey=a=>{if(a.kind!=='sign')return '';const f=(a.files||[])[0];return f&&f.path?String(f.path).replace(/\/[^/]*$/,''):''};
const sibApps=a=>{const k=subKey(a);return k?apps.filter(x=>x.id!==a.id&&x.kind==='sign'&&subKey(x)===k):[]};
const withSibs=list=>{const seen=new Set(),out=[];for(const a of list){if(seen.has(a.id))continue;seen.add(a.id);sibApps(a).forEach(x=>seen.add(x.id));out.push(a)}return out};
const stuName=id=>{const x=id&&students.find(y=>y.id===id);return x?x.name:''};
function appCard(a,withStu){const s=a.student_id&&students.find(x=>x.id===a.student_id);
  const nm=s?s.name:(((a.data&&(a.data.name||a.data.student_name))||'이름 없음')+' (학생 미연결)');
  const sb2=sibApps(a),fam=sb2.length?sb2.map(x=>stuName(x.student_id)).filter(Boolean):[];
  return '<details class="iv-app'+(a.reviewed?'':' new')+'"><summary><span>'+esc(AKIND[a.kind]||a.kind)+'</span>'+(withStu?'<b>'+esc([nm,...fam].join(' · '))+'</b>':'')+(fam.length?'<span class="iv-chip c-blu" title="가족 서명 링크로 한 번에 서명해서 '+esc([nm,...fam].join(' · '))+' 학생 카드에 같은 서명이 들어가요">가족 함께 · '+(fam.length+1)+'명</span>':'')+
    '<small class="iv-muted">'+esc(fmt(a.created_at))+'</small>'+(a.kind==='esta'&&a.data&&a.data.standalone?'<span class="iv-chip c-blu" title="캠프 신청서 없이 ESTA만 신청">ESTA만</span>':'')+pcChip(a)+(a.reviewed?'<span class="iv-chip c-ok" style="margin-left:auto">확인함</span>':'<span class="iv-chip c-amb" style="margin-left:auto">새 신청</span>')+'</summary>'+appBody(a)+
    '<div class="iv-prow" style="flex-wrap:wrap;margin-top:8px">'+(!a.student_id?'<select class="iv-asel" data-alink="'+esc(a.id)+'" aria-label="학생에 연결"><option value="">학생에 연결…</option>'+students.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name+(x.program?' · '+x.program:''))+'</option>').join('')+'</select>':'')+
    (s&&withStu?'<button type="button" class="iv-ghost sm" data-act="s:'+esc(s.id)+'">학생 열기</button>':'')+
    '<button type="button" class="iv-ghost sm" data-act="ap:'+esc(a.id)+'">'+(a.reviewed?'새 신청으로 되돌리기':'✓ 확인 완료')+'</button>'+(level==='finance'?'<button type="button" class="iv-ghost sm danger" data-act="ad:'+esc(a.id)+'" style="margin-left:auto" title="관리자만 보여요">신청서 삭제</button>':'')+'</div></details>'}
/* ---------- 출국 서류 파일 (ESTA 승인서 · 항공권 · 보험 증서) — 직원이 올리고 언제든 다시 열기 ---------- */
const FDOC=[['esta','ESTA 승인서','esta','ESTA 승인 화면이나 승인서 PDF'],['ticket','항공권 (e-티켓)','intl','항공사 e-티켓 · 일정표 PDF'],['ins','여행자보험 증서','ins','보험 가입 증서 · 영문 증명서']];
const fileStu=s=>primOf(s)||s;
const filesOf=(s,d)=>{const P=fileStu(s);return P?sfiles.filter(f=>f.student_id===P.id&&(!d||f.doc===d)):[]};
const fsize=n=>n>=1048576?(n/1048576).toFixed(1)+'MB':Math.max(1,Math.round((n||0)/1024))+'KB';
function renderFileBox(s){const w=$('fileWrap');if(!w)return;if(!s||isNew){w.innerHTML='';return}
  if(sfilesErr){w.innerHTML='<div class="sec">출국 서류 파일</div><p class="iv-muted" style="font-size:.84rem">파일 목록을 불러오지 못했어요. 새로고침해 주세요.</p>';return}
  const P=fileStu(s);
  w.innerHTML='<div class="sec">출국 서류 파일 <small style="font-weight:500;color:var(--muted);margin-left:6px">올려 두면 언제든 여기서 다시 열고 내려받을 수 있어요'+(P!==s?' · 연속 참가라 첫 차수 카드와 같은 파일이에요':'')+'</small></div>'+
    FDOC.map(([d,n,k,hint])=>{const L=filesOf(s,d);
      return '<div class="iv-fbox"><div class="iv-prow" style="flex-wrap:wrap"><b>'+esc(n)+'</b>'+(L.length?'<span class="iv-chip c-ok">'+L.length+'개</span>':'<span class="iv-muted" style="font-size:.78rem">'+esc(hint)+'</span>')+
        '<label class="iv-ghost sm" style="margin-left:auto;cursor:pointer">+ 올리기<input type="file" data-fup="'+d+'" accept="image/*,application/pdf" multiple style="display:none"></label></div>'+
        (L.length?'<ul class="iv-flist">'+L.map(f=>'<li><button type="button" class="iv-linkb" data-fopen="'+esc(f.id)+'" title="새 창으로 열기">📎 '+esc(f.name||'파일')+'</button><small class="iv-muted">'+esc(fsize(f.size))+' · '+esc(fmt(f.created_at))+(f.created_by&&names[f.created_by]?' · '+esc(names[f.created_by]):'')+'</small>'+
          '<span class="iv-fact"><button type="button" class="iv-ghost sm" data-fdl="'+esc(f.id)+'">내려받기</button><button type="button" class="iv-ghost sm danger" data-fdel="'+esc(f.id)+'">삭제</button></span></li>').join('')+'</ul>':'')+'</div>'}).join('')+
    '<p class="iv-muted" id="iv-fErr" style="color:#c8412f;margin:4px 0 0;font-size:.82rem"></p>'}
async function fileUrl(f,dl){const r=await sb.storage.from('into-docs').createSignedUrl(f.path,300,dl?{download:f.name||true}:undefined);if(r.error||!r.data)throw r.error||new Error('링크를 만들지 못했어요');return r.data.signedUrl}
async function onFileClick(e){const s=students.find(x=>x.id===selId);if(!s)return;
  const o=e.target.closest('[data-fopen],[data-fdl]');
  if(o){e.preventDefault();const f=sfiles.find(x=>x.id===(o.dataset.fopen||o.dataset.fdl));if(!f)return;const dl=!!o.dataset.fdl;
    const w=dl?null:window.open('','_blank');
    try{const u=await fileUrl(f,dl);if(dl){const a=document.createElement('a');a.href=u;a.rel='noopener';document.body.appendChild(a);a.click();a.remove()}else if(w)w.location=u;else location.href=u}catch(er){if(w)w.close();toast('파일을 열지 못했어요: '+errMsg(er))}return}
  const d=e.target.closest('[data-fdel]');
  if(d){e.preventDefault();const f=sfiles.find(x=>x.id===d.dataset.fdel);if(!f)return;if(!confirm((f.name||'파일')+' 파일을 지울까요? 지우면 되돌릴 수 없어요.'))return;
    if(await run(async()=>{const r=await sb.from('into_files').delete().eq('id',f.id);if(r.error)return r;await sb.storage.from('into-docs').remove([f.path]);
        return sb.rpc('into_student_merge',{p_id:f.student_id,p_docs:{},p_agency:{},p_log:[{at:new Date().toISOString(),by:me.id,text:'🗑 '+((FDOC.find(x=>x[0]===f.doc)||[])[1]||'서류')+' 파일 삭제: '+(f.name||'')}]})},'파일을 지웠어요')){sfiles=sfiles.filter(x=>x.id!==f.id);renderFileBox(s);render()}}}
async function onFilePick(e){const inp=e.target.closest('[data-fup]');if(!inp)return;const s=students.find(x=>x.id===selId);if(!s)return;
  const P=fileStu(s),doc=inp.dataset.fup,def=FDOC.find(x=>x[0]===doc),er=$('fErr');er.textContent='';
  const picked=[...inp.files];inp.value='';if(!picked.length)return;
  const ok=[];for(const f of picked){const t=f.type||(/\.(heic|heif)$/i.test(f.name)?'image/heic':'');
    if(f.size>10*1048576){er.textContent=f.name+': 10MB 이하만 올릴 수 있어요.';continue}
    if(!/^(image\/(png|jpe?g|webp|heic|heif)|application\/pdf)$/i.test(t)){er.textContent=f.name+': 사진(JPG·PNG·HEIC)이나 PDF만 올릴 수 있어요.';continue}
    ok.push([f,t])}
  if(!ok.length)return;
  const lab=inp.closest('label');if(lab)lab.firstChild.textContent='올리는 중… ';
  const added=[];
  try{for(const [i,[f,t]] of ok.entries()){const ext=((f.name.match(/\.([a-z0-9]{2,5})$/i)||[])[1]||(t==='application/pdf'?'pdf':'jpg')).toLowerCase();
      const path='files/'+P.id+'/'+doc+'/'+Date.now()+'-'+(i+1)+'.'+ext;
      const u=await sb.storage.from('into-docs').upload(path,f,{contentType:t,upsert:false});if(u.error)throw u.error;
      const r=await sb.from('into_files').insert({student_id:P.id,doc,name:f.name.slice(0,160),path,size:f.size,mime:t,created_by:me.id}).select('*').single();
      if(r.error){await sb.storage.from('into-docs').remove([path]);throw r.error}added.push(r.data)}
  }catch(x){er.textContent='올리지 못했어요: '+errMsg(x)}
  if(!added.length){renderFileBox(s);return}
  sfiles=[...added,...sfiles];
  // 파일을 받았으면 출국 서류 표 칸도 '완료'로 (이미 완료·해당 없음이면 그대로)
  const k=def[2],cur=docOf(P,k),pd={};if(!['done','na'].includes(cur))pd[k]='done';
  const r=await sb.rpc('into_student_merge',{p_id:P.id,p_docs:pd,p_agency:{},p_log:[{at:new Date().toISOString(),by:me.id,text:'📎 '+def[1]+' 파일 올림 ('+added.length+'개)'+(pd[k]?' · '+DOCS.find(x=>x[0]===k)[1]+' 완료로 표시':'')}]});
  if(!r.error&&pd[k]){P.docs={...(P.docs||{}),[k]:'done'};const sel=$('d-'+k);if(sel&&!primOf(s))sel.value='done'}
  toast(def[1]+' '+added.length+'개를 올렸어요'+(pd[k]?' · 출국 서류 표 '+DOCS.find(x=>x[0]===k)[1]+' 칸을 완료로 바꿨어요':''));
  renderFileBox(s);render()}
function renderAppBox(s){const w=$('appWrap');if(!w)return;if(!s||appsErr){w.innerHTML='';return}
  const mine=apps.filter(a=>a.student_id===s.id);
  w.innerHTML='<div class="sec">온라인 신청서</div>'+(mine.length?mine.map(a=>appCard(a,false)).join(''):'<p class="iv-muted" style="font-size:.84rem">아직 온라인으로 받은 신청서가 없습니다.</p>')+
    '<div class="iv-prow" style="flex-wrap:wrap;margin:8px 0 4px"><button type="button" class="iv-ghost sm" data-act="lk:esta"><svg class="ic"><use href="#i-idcard"/></svg> 이 학생 ESTA 신청서 링크 복사</button><button type="button" class="iv-ghost sm" data-act="lk:apply"><svg class="ic"><use href="#i-pen"/></svg> 캠프 신청서 링크 복사</button></div>'+
    (primOf(s)?'':!isKid(s)?'<div class="iv-signbox ok"><b><svg class="ic"><use href="#i-pen"/></svg> 부모 동의서 <span class="iv-chip c-ok">필요 없음</span></b><small>성인 참가자라 여행 동의서 · 의료 위임장이 필요 없어요.'+(famKids(s).length?' 함께 가는 '+esc(famKids(s).map(x=>x.name).join(' · '))+' 학생 동의서는 가족 서명 링크 하나로 받아요.':'')+'</small>'+(famKids(s).length?'<div class="iv-prow" style="flex-wrap:wrap;margin-top:6px"><button type="button" class="iv-ghost sm" data-act="lk:sign"><svg class="ic"><use href="#i-pen"/></svg> 가족 동의서 서명 링크 복사</button></div>':'')+'</div>':(signWait(s)?'<div class="iv-signbox"><b><svg class="ic"><use href="#i-pen"/></svg> 부모 동의서 <span class="iv-chip c-amb">'+KP[signWait(s)]+' 서명 대기</span></b><small>'+KP[signWait(s)==='father'?'mother':'father']+' 서명은 받았어요. 같은 서명 링크로 '+KP[signWait(s)]+'가 서명하면 두 분 서명이 한 장에 합쳐지고 완료로 바뀌어요.</small><div class="iv-prow" style="flex-wrap:wrap;margin-top:6px"><button type="button" class="iv-ghost sm" data-act="lk:signrest"><svg class="ic"><use href="#i-pen"/></svg> '+KP[signWait(s)]+'께 보낼 문구 복사</button><button type="button" class="iv-ghost sm" data-act="pp:up"><svg class="ic"><use href="#i-clip"/></svg> 종이 서명본 올리기</button></div></div>':'')+'<div class="iv-signbox'+(signWait(s)?' hide':'')+(signedApp(s)?' ok':'')+'"><b><svg class="ic"><use href="#i-pen"/></svg> 부모 동의서 '+(signedApp(s)?'<span class="iv-chip c-ok">받음</span>':'<span class="iv-chip c-amb">아직 없음</span>')+'</b><small>'+(signedApp(s)?'위 신청서 카드에서 보고 인쇄할 수 있어요. 다시 받아야 하면 아래 방법을 다시 쓰면 돼요.':'캠프 신청서 없이 등록된 학생은 아래 둘 중 하나로 받아요.')+(famKids(s).length>1?' <b>'+esc(famKids(s).map(x=>x.name).join(' · '))+'</b> 가족은 서명 링크 하나로 한 번에 받아요.':'')+'</small>'+
      '<div class="iv-prow" style="flex-wrap:wrap;margin-top:6px"><button type="button" class="iv-ghost sm" data-act="lk:sign"><svg class="ic"><use href="#i-pen"/></svg> 동의서 서명 링크 복사</button><button type="button" class="iv-ghost sm" data-act="pp:blank"><svg class="ic"><use href="#i-file"/></svg> 빈 동의서 인쇄</button><button type="button" class="iv-ghost sm" data-act="pp:up"><svg class="ic"><use href="#i-clip"/></svg> 종이 서명본 올리기</button></div></div>')}
function appDashHtml(){if(appsErr)return '';
  const fresh=apps.filter(a=>!a.reviewed||pcState(a)==='mismatch');
  const mis=apps.filter(a=>pcState(a)==='mismatch').length;
  return '<div class="iv-panel"><div class="iv-prow" style="flex-wrap:wrap"><h3 style="margin:0">온라인 신청서'+(fresh.length?' <span class="iv-chip c-amb">새 신청 '+apps.filter(a=>!a.reviewed).length+'건</span>':'')+(mis?' <span class="iv-chip c-warn"><svg class="ic"><use href="#i-alert"/></svg> 여권 불일치 '+mis+'건</span>':'')+'</h3>'+
    '<button type="button" class="iv-ghost sm" data-act="lk:esta0" style="margin-left:auto" title="캠프 없이 ESTA만 신청하는 분께 보내는 링크"><svg class="ic"><use href="#i-idcard"/></svg> ESTA 신청서 링크 복사</button><button type="button" class="iv-ghost sm" data-act="lk:apply"><svg class="ic"><use href="#i-pen"/></svg> 캠프 신청서 링크 복사</button></div>'+
    (fresh.length?'<div style="margin-top:10px">'+withSibs(fresh).slice(0,20).map(a=>appCard(a,true)).join('')+'</div>':'<p class="iv-muted" style="margin-top:8px">새로 들어온 신청서가 없습니다. 캠프 신청서 링크를 학부모님께 보내면 작성하는 즉시 여기와 캠프생 진행에 올라옵니다.</p>')+
    // 확인은 했지만 학생에 연결 안 된 신청서 (ESTA만 신청한 분 등) — 확인 완료 후에도 여기서 계속 볼 수 있게
    (un=>un.length?'<details class="iv-unl" style="margin-top:12px"'+(fresh.length?'':' open')+'><summary style="cursor:pointer;font-weight:600;font-size:.9rem"><svg class="ic"><use href="#i-idcard"/></svg> 학생에 연결 안 된 신청서 <span class="iv-chip c-blu">'+un.length+'</span> <span class="iv-muted" style="font-weight:400;font-size:.8rem">ESTA만 신청한 분 등 · 확인 완료 후에도 여기 남아요</span></summary><div style="margin-top:8px">'+un.map(a=>appCard(a,true)).join('')+'</div></details>':'')
      (withSibs(apps.filter(a=>!a.student_id&&a.reviewed&&!fresh.includes(a))).sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at))))+'</div>'}
async function copyText(t,msg){try{await navigator.clipboard.writeText(t);toast(msg||'복사했어요')}catch(e){window.prompt('아래 내용을 복사하세요',t)}}
// 주민등록번호 보기 · 복사 (대시보드 · 학생 화면 어디서든)
document.addEventListener('click',e=>{const nb=e.target.closest&&e.target.closest('[data-nidshow]');if(!nb)return;e.preventDefault();e.stopPropagation();
  const sp=nb.parentElement.querySelector('[data-nid]');const v=sp?sp.dataset.nid:'';if(!v)return;sp.textContent=v.length===13?v.slice(0,6)+'-'+v.slice(6):v;copyText(v,'주민등록번호를 복사했어요')},true);
async function onAppClick(e){
  const f=e.target.closest('[data-afile]');
  if(f){const w=window.open('','_blank');const r=await sb.storage.from('into-docs').createSignedUrl(f.dataset.afile,300);
    if(r.error||!r.data){if(w)w.close();return note('파일을 열지 못했습니다: '+errMsg(r.error))}if(w)w.location=r.data.signedUrl;else location.href=r.data.signedUrl;return}
  const b=e.target.closest('[data-act]');if(!b)return;const [k,id]=b.dataset.act.split(':');
  if(k==='s'){setTab('board');return openDrawer(id)}
  if(k==='lk'){const s=selId&&students.find(x=>x.id===selId);
    if(id==='apply')return copyText(APPLY_URL,'캠프 신청서 링크를 복사했어요 — 카카오톡으로 보내 주세요');
    if(id==='esta0')return copyText(estaUrl(null),'ESTA 신청서 링크를 복사했어요 — ESTA만 신청하는 분께 보내세요. 캠프생이면 이름·생년월일이 같을 때 자동 연결, 아니면 접수 후 직접 연결해요');
    if(id==='esta'){if(!s||!s.apply_token)return note('학생 개인 링크가 아직 없습니다. DB 업데이트(46_into_forms.sql)를 확인해 주세요.');return copyText(estaUrl(s),s.name+' 학생 ESTA 신청서 링크를 복사했어요')}
    if(id==='signrest'){if(!s)return;return copyText(signRestMsg(s),KP[signWait(s)]+'께 보낼 서명 안내를 복사했어요 — 카카오톡으로 보내 주세요')}
    if(id==='sign'){if(!s||!(primOf(s)||s).apply_token)return note('학생 개인 링크가 아직 없습니다.');await copyText(signMsg(s),s.name+' 학생 동의서 서명 안내를 복사했어요 — 카카오톡으로 보내 주세요');return markSent([s])}
    return}
  if(k==='pp'){const s=selId&&students.find(x=>x.id===selId);if(!s)return;return id==='blank'?blankLetter(s):paperForm(s)}
  const a=apps.find(x=>x.id===id);if(!a)return;
  if(k==='pf')return pcFixStudent(a);
  if(k==='lt')return openLetter(a);
  if(k==='pr')return pcRecheck(a,b);
  if(k==='pok'){if(await run(()=>sb.from('into_applications').update({data:{...(a.data||{}),passport_check:{...(a.data.passport_check||{}),status:'resolved',resolved_by:me.id,resolved_at:new Date().toISOString()}}}).eq('id',a.id),'확인 완료로 표시했습니다'))reload();return}
  if(k==='ap'){const ids=[a.id,...sibApps(a).map(x=>x.id)];if(await run(()=>sb.from('into_applications').update({reviewed:!a.reviewed}).in('id',ids),a.reviewed?'새 신청으로 되돌렸습니다':'확인 완료로 표시했습니다'))reload();return}
  if(k==='ad'){
    // 관리자만 · 두 번 확인 (실수로 지우지 않게)
    if(level!=='finance')return toast('신청서 삭제는 관리자만 할 수 있어요.');
    const who=(()=>{const s=a.student_id&&students.find(x=>x.id===a.student_id);return (s?s.name:((a.data&&(a.data.name||a.data.student_name))||'이름 없음'))+' · '+(AKIND[a.kind]||'신청서')+' ('+fmt(a.created_at)+' 접수)'})();
    if(!confirm('이 신청서를 삭제할까요?\n\n'+who))return;
    if(!confirm('한 번 더 확인할게요. 정말 삭제할까요?\n\n'+who+'\n\n신청서 내용과 올린 여권·사진 파일이 모두 지워지고, 되돌릴 수 없어요.'))return;
    const paths=(Array.isArray(a.files)?a.files:[]).map(x=>x.path).filter(Boolean);
    // 신청서를 먼저 지우고(권한이 없으면 여기서 멈춤), 지워진 게 확인되면 파일을 지움
    if(await run(async()=>{const r=await sb.from('into_applications').delete().eq('id',a.id).select('id');if(r.error)return r;
      if(!r.data||!r.data.length)return {error:{message:'삭제 권한이 없어요. 관리자 계정으로 다시 시도해 주세요.'}};
      if(paths.length){const f=await sb.storage.from('into-docs').remove(paths);if(f.error)return f}return r},'신청서를 삭제했습니다'))reload();return}
}
async function onAppLink(e){const sel=e.target.closest('[data-alink]');if(!sel||!sel.value)return;const a=apps.find(x=>x.id===sel.dataset.alink);const s=students.find(x=>x.id===sel.value);if(!a||!s)return;
  const patch={log:[...(s.log||[]),{at:new Date().toISOString(),by:me.id,text:(a.kind==='esta'?'ESTA 신청서':'캠프 신청서')+' 연결 ('+fmt(a.created_at)+' 접수)'}]};
  if(a.kind==='esta'&&docOf(s,'esta')==='todo')patch.docs={...(s.docs||{}),esta:'prog'};
  if(await run(async()=>{const r=await sb.from('into_applications').update({student_id:s.id}).eq('id',a.id);if(r.error)return r;return stuUpd(s.id,patch,snap(s))},s.name+' 학생에 연결했습니다'))reload()}
document.addEventListener('change',e=>{if(e.target.closest&&e.target.closest('[data-alink]'))onAppLink(e)});


/* ---------- 여권 자동 확인 (camp/passport.js) ---------- */
const PC_LABEL={birth:'생년월일',sex:'성별',expiry:'여권 만료일',number:'여권번호'};
function pcState(a){const c=a&&a.data&&a.data.passport_check;return c&&c.status||''}
function pcChip(a){const s=pcState(a);
  return s==='mismatch'?'<span class="iv-chip c-warn"><svg class="ic"><use href="#i-alert"/></svg> 여권 불일치</span>':s==='match'?'<span class="iv-chip c-ok">여권 일치</span>':s==='resolved'?'<span class="iv-chip c-ok">여권 확인함</span>':(Array.isArray(a.files)&&a.files.length&&s)?'<span class="iv-chip c-mute">여권 자동확인 안 됨</span>':''}
const pcShow=(k,v)=>(k==='birth'||k==='expiry')&&v?String(v).replace(/-/g,'.'):(v||'');
function pcBody(a){const c=a.data&&a.data.passport_check;const fs=Array.isArray(a.files)?a.files:[];if(!c&&!fs.length)return '';
  let h='';
  if(c&&c.mrz){const m=c.mrz;h+='<div class="iv-pchk'+(c.status==='mismatch'?' bad':'')+'"><b>'+(c.status==='mismatch'?'<svg class="ic"><use href="#i-alert"/></svg> 여권과 신청서가 다릅니다 — 학부모가 그대로 제출':c.status==='resolved'?'✓ 직원이 여권 불일치를 확인함':'<svg class="ic"><use href="#i-check"/></svg> 여권과 신청서가 일치합니다')+'</b>';
    if(c.diffs&&c.diffs.length)h+='<table class="iv-atab">'+c.diffs.map(d=>'<tr><th>'+esc(d.label)+'</th><td>신청서: '+esc(pcShow(d.kind,d.entered)||'(비어 있음)')+' → 여권: <b>'+esc(pcShow(d.kind,d.passport))+'</b></td></tr>').join('')+'</table>';
    h+='<p class="iv-muted" style="font-size:.78rem;margin-top:4px">여권 판독: '+esc([m.surname+' '+m.given,m.number,pcShow('birth',m.birth),m.sex,'만료 '+pcShow('expiry',m.expiry)].join(' · '))+'</p>';
    h+='<div class="iv-prow" style="flex-wrap:wrap;margin-top:6px">'+(a.student_id?'<button type="button" class="iv-ghost sm" data-act="pf:'+esc(a.id)+'">여권대로 학생 정보 고치기</button>':'')+(c.status==='mismatch'?'<button type="button" class="iv-ghost sm" data-act="pok:'+esc(a.id)+'">확인했음 (경고 끄기)</button>':'')+'</div></div>'}
  else if(fs.length)h+='<div class="iv-pchk"><span class="iv-muted">'+(c&&c.status==='pdf'?'PDF라 자동 확인을 하지 않았습니다.':'여권 글자를 자동으로 읽지 못했습니다.')+'</span> <button type="button" class="iv-ghost sm" data-act="pr:'+esc(a.id)+'"><svg class="ic"><use href="#i-search"/></svg> 여권 다시 자동 확인</button></div>';
  return h}
let passP=null;
function loadPass(){if(window.INTOPASS)return Promise.resolve();if(!passP)passP=new Promise((ok,no)=>{const s=document.createElement('script');s.src='camp/passport.js?v=1';s.onload=ok;s.onerror=()=>{passP=null;no(new Error('passport.js'))};document.head.appendChild(s)});return passP}
// 신청서 내용과 여권 판독 결과 비교
function pcDiffs(a,r){const d=a.data||{},P=window.INTOPASS,out=[];const SX={M:'남자',F:'여자'};
  const add=(label,kind,entered,pass,ok)=>{if(entered&&!ok)out.push({label,kind,entered,passport:pass})};
  if(a.kind==='camp'){const full=(r.surname+' '+r.given).trim();add('영문 성명','fullname',d.name_en,full,P.nameEq(d.name_en,r.surname+r.given)||P.nameEq(d.name_en,r.given+r.surname))}
  else{add('영문 성','surname',d.surname_en,r.surname,P.nameEq(d.surname_en,r.surname));add('영문 이름','given',d.given_en,r.given,P.nameEq(d.given_en,r.given));
    add('여권번호','number',d.passport_no,r.number,String(d.passport_no||'').toUpperCase().replace(/[^A-Z0-9]/g,'')===r.number);
    add('여권 만료일','expiry',d.passport_expiry,r.expiry,d.passport_expiry===r.expiry)}
  add('생년월일','birth',d.birth,r.birth,d.birth===r.birth);
  if(r.sex)add('성별','sex',d.sex,SX[r.sex],d.sex===SX[r.sex]);
  return out}
async function pcRecheck(a,btn){const f=(Array.isArray(a.files)?a.files:[]).filter(x=>!/\.pdf$/i.test(x.path));
  if(!f.length)return toast('사진 파일이 없어 자동 확인을 할 수 없습니다');
  const t=btn&&btn.innerHTML;if(btn){btn.disabled=true;btn.textContent='읽는 중… (10초 정도)'}
  try{await loadPass();let r=null;
    for(const x of f){const u=await sb.storage.from('into-docs').createSignedUrl(x.path,120);if(u.error||!u.data)continue;
      const blob=await (await fetch(u.data.signedUrl)).blob();try{r=await window.INTOPASS.read(blob)}catch(e){r=null}if(r)break}
    if(!r){toast('여권 글자를 읽지 못했습니다. 사진을 직접 열어 확인해 주세요.');return}
    const diffs=pcDiffs(a,r);const chk={status:diffs.length?'mismatch':'match',diffs,mrz:r,at:new Date().toISOString(),by:me.id};
    if(await run(()=>sb.from('into_applications').update({data:{...(a.data||{}),passport_check:chk}}).eq('id',a.id),diffs.length?'여권과 다른 곳이 '+diffs.length+'군데 있습니다':'여권과 일치합니다'))reload();
  }catch(e){toast('자동 확인 도구를 불러오지 못했습니다: '+(e.message||e))}
  finally{if(btn&&btn.isConnected){btn.disabled=false;btn.innerHTML=t}}}
async function pcFixStudent(a){const c=a.data&&a.data.passport_check;const s=a.student_id&&students.find(x=>x.id===a.student_id);if(!c||!c.mrz||!s)return;
  const m=c.mrz,pf={...(s.profile||{}),name_en:(m.surname+' '+m.given).trim(),birth:m.birth,passport_expiry:m.expiry};if(m.sex)pf.sex=m.sex==='M'?'남자':'여자';
  if(!confirm(s.name+' 학생 기본 정보를 여권대로 바꿀까요?\n영문 이름 '+pf.name_en+' · 생년월일 '+m.birth+' · 여권 만료 '+m.expiry))return;
  const log=[...(s.log||[]),{at:new Date().toISOString(),by:me.id,text:'여권 판독 결과로 기본 정보 수정 (영문 이름·생년월일·성별·여권 만료일)'}];
  if(await run(async()=>{const r=await stuUpd(s.id,{profile:pf,log},snap(s));if(r.error||c.status!=='mismatch')return r;
    return sb.from('into_applications').update({data:{...(a.data||{}),passport_check:{...c,status:'resolved',resolved_by:me.id,resolved_at:new Date().toISOString()}}}).eq('id',a.id)},'여권대로 고쳤습니다'))reload()}


/* 부모 서명 동의서 (camp/letter.js) */
let letterP=null;
function loadLetter(){if(window.INTOLETTER)return Promise.resolve();if(!letterP)letterP=new Promise((ok,no)=>{const s=document.createElement('script');s.src='camp/letter.js?v=10';s.onload=ok;s.onerror=()=>{letterP=null;no(new Error('letter.js'))};document.head.appendChild(s)});return letterP}
// 한 분씩 따로 서명: 같은 학생의 다른 신청서에서 받은 아버지 · 어머니 서명 찾기
const partApp=(s,k,before)=>{s=primOf(s)||s;return apps.filter(x=>s&&x.student_id===s.id&&(x.kind==='camp'||x.kind==='sign')&&x.data&&x.data.signatures&&x.data.signatures[k]&&!x.data.signatures.accompany&&(!before||x.id!==before.id)).sort((x,y)=>String(y.created_at).localeCompare(String(x.created_at)))[0]};
async function partSig(a,k){const sg=(a.data||{}).signatures||{};if(sg.accompany||sg.reason)return null;const s=a.student_id&&students.find(x=>x.id===a.student_id);const x=s&&partApp(s,k,a);if(!x)return null;
  const f=(x.files||[]).find(y=>y.key==='sign'&&y.name===k+'.png');let sig='';if(f){const r=await sb.storage.from('into-docs').createSignedUrl(f.path,600);sig=r.data?r.data.signedUrl:''}
  return {name:x.data.signatures[k+'_name']||'',sig}}
// 남은 서명: 한 분만 서명했고 (사유 없이) 다른 분을 기다리는 중이면 'father'|'mother'
const signWait=s=>{s=primOf(s)||s;if(!s||['done','na'].includes(docOf(s,'travel')))return '';const fa=partApp(s,'father'),mo=partApp(s,'mother');if(!!fa===!!mo)return '';const x=fa||mo;if(x.data.signatures.reason)return '';return fa?'mother':'father'};
const KP={father:'아버지',mother:'어머니'};
async function openLetter(a){
  const w=window.open('','_blank');if(w)w.document.write('<p style="font:14px sans-serif;padding:20px">동의서를 불러오는 중…</p>');
  try{await loadLetter();const d=a.data||{},sg=d.signatures||{},progs=Array.isArray(d.programs)?d.programs:[];
    const p=programs.find(x=>x.title===progs[0])||{},last=programs.find(x=>x.title===progs[progs.length-1])||p,mrz=(d.passport_check&&d.passport_check.mrz)||{};
    const sigUrl=async n=>{const f=(a.files||[]).find(x=>x.key==='sign'&&x.name===n);if(!f)return '';const r=await sb.storage.from('into-docs').createSignedUrl(f.path,600);return r.data?r.data.signedUrl:''};
    const stu=a.student_id&&students.find(x=>x.id===a.student_id),ps=stu?(primOf(stu)||stu):null;
    const agOk=x=>x&&x.data&&x.data.consent===true&&x.data.refund_ack===true&&(x.kind==='camp'||x.kind==='sign');
    const ag=agOk(a)?a:apps.filter(x=>ps&&(x.student_id===ps.id||x.student_id===stu.id)&&agOk(x)).sort((x,y)=>String(y.created_at).localeCompare(String(x.created_at)))[0];
    const agBy=x=>{const q=x.data||{},g=q.signatures||{};return x.kind==='camp'?(q.guardian_name||'')+(q.guardian_relation?' ('+q.guardian_relation+')':''):[g.father?'아버지 '+(g.father_name||''):'',g.mother?'어머니 '+(g.mother_name||''):''].filter(Boolean).join(' · ')};
    const o={asOf:today(),child:d.name_en,dob:d.birth,childKo:d.name||(stu&&stu.name)||'',
      agree:ag?{at:ag.created_at,via:ag.kind==='sign'?'sign':'camp',by:agBy(ag)}:null,agreePage:!!ag||!(ps&&docOf(ps,'consent')==='done'),passport:mrz.number||d.passport_no||'',program:progs.join(' + '),start:p.start_date,end:last.end_date,chaperone:p.chaperone,guardian:p.us_guardian,address:p.us_address,phone:p.us_phone,contact:d.guardian_phone,
      father:sg.father?{name:sg.father_name,sig:await sigUrl('father.png')}:await partSig(a,'father'),mother:sg.mother?{name:sg.mother_name,sig:await sigUrl('mother.png')}:await partSig(a,'mother'),reason:sg.reason||'',accompany:sg.accompany==='father'||sg.accompany==='mother'?sg.accompany:'',accompanyName:sg.accompany_name||'',
      signedAt:sg.signed_at?new Date(sg.signed_at).toLocaleString('en-US',{timeZone:'Asia/Seoul',dateStyle:'long',timeStyle:'short'})+' (KST)':'',signedIso:sg.signed_at||''};
    if(!window.INTOLETTER.open(o,w))toast('팝업이 막혀 있어요. 브라우저에서 팝업을 허용해 주세요.');
  }catch(e){if(w)w.close();toast('동의서를 열지 못했습니다: '+(e.message||e))}}

/* ---------- 나중에 받는 동의서: 서명 링크 · 빈 동의서 인쇄 · 종이 서명본 ---------- */
const signMsg=s=>{const k=famKids(s),nm=(k.length?k:[s]).map(x=>x.name).join(' · ');return '[INTO 인투유학] '+nm+' 학생 부모님, 미국 캠프 출국에 필요한 동의서(여행 동의서 · 의료 위임장)에 서명 부탁드려요.'+(k.length>1?' 한 번만 서명하시면 아이마다 동의서가 따로 만들어져요.':'')+' 휴대폰으로 2~3분이면 끝나요. 부모님 두 분이 떨어져 계시면 한 분씩 이 링크로 따로 서명하셔도 돼요.\n'+signUrl(k[0]||s)};
// 서명 안내를 복사했으면 부모님께 보낸 것 → 아직 미착수인 동의서 칸을 '진행 중'으로 (가족 아이들 모두)
async function markSent(list){const ids=[...new Set(list.flatMap(s=>{const k=famKids(s);return (k.length?k:[primOf(s)||s]).filter(needSign).map(x=>x.id)}))];if(!ids.length)return;
  const r=await sb.rpc('into_sign_link_sent',{p_ids:ids});if(r.error){toast(errMsg(r.error));return}if(r.data>0){toast('복사했어요 · 동의서 칸을 ‘진행 중’으로 바꿨어요');reload()}}
const signRestMsg=s=>{const k=famKids(s),nm=(k.length?k:[s]).map(x=>x.name).join(' · '),r=signWait(s),o=r==='father'?'mother':'father';return '[INTO 인투유학] '+nm+' 학생 미국 캠프 동의서에 '+KP[o]+' 서명은 받았어요. '+KP[r]+'께서도 이 링크로 서명 부탁드려요. 휴대폰으로 1~2분이면 끝나요.\n'+signUrl(k[0]||s)};
function sgOpen(title,body,acts){$('sgH').textContent=title;$('sgB').innerHTML=body;$('sgA').innerHTML=(acts||'')+'<button class="iv-ghost" type="button" data-sgx>닫기</button>';$('sgM').classList.add('on')}
async function blankLetter(s){const p=primOf(s)||s;
  const w=window.open('','_blank');if(w)w.document.write('<p style="font:14px sans-serif;padding:20px">동의서를 만드는 중…</p>');
  try{await loadLetter();const pf=p.profile||{};const g=contOf(p),titles=g?g.g.map(x=>x.program):[p.program];
    const ps=titles.map(t=>programs.find(x=>x.title===t)).filter(Boolean).sort((a,b)=>String(a.start_date||'').localeCompare(String(b.start_date||'')));
    const f=ps[0]||{},l=ps[ps.length-1]||f;
    const o={asOf:today(),childKo:p.name||'',child:pf.name_en||'',dob:pf.birth||'',passport:'',program:titles.filter(Boolean).join(' + '),start:f.start_date,end:l.end_date,chaperone:f.chaperone,guardian:f.us_guardian,address:f.us_address,phone:f.us_phone,contact:p.phone,father:{name:'',sig:''},mother:{name:'',sig:''},reason:'',signedAt:''};
    if(!window.INTOLETTER.open(o,w))toast('팝업이 막혀 있어요. 브라우저에서 팝업을 허용해 주세요.');
  }catch(e){if(w)w.close();toast('동의서를 열지 못했습니다: '+(e.message||e))}}
function paperForm(s){const p=primOf(s)||s;
  sgOpen(p.name+' · 종이 동의서 서명본 올리기',
    '<p>부모님이 직접 서명한 동의서를 사진이나 스캔(PDF)으로 올려 주세요. 올리면 고른 서류가 출국 서류 표에서 <b>완료</b>로 바뀌어요.</p>'+
    '<label class="iv-drop" id="iv-ppDrop">사진·PDF 고르기 (여러 장 가능, 장당 10MB까지)<input type="file" id="iv-ppF" accept="image/*,application/pdf" multiple></label><ul class="iv-sgl" id="iv-ppL" style="display:none"></ul>'+
    '<div style="margin:10px 0 4px;font-size:.82rem;font-weight:700">완료로 표시할 서류</div>'+
    Object.entries(CDOC).map(([k,n])=>'<label class="chk"><input type="checkbox" data-ppd="'+k+'" checked>'+esc(n)+(docOf(p,k)==='done'?' <small class="iv-muted">(이미 완료)</small>':'')+'</label>').join('')+
    '<label class="f" style="margin-top:8px">메모 (선택)<textarea id="iv-ppN" rows="2" placeholder="예: 12/27 학원에서 직접 받음, 원본 사무실 보관"></textarea></label><p class="iv-muted" id="iv-ppE" style="color:#c8412f;margin:6px 0 0"></p>',
    '<button class="iv-btn" type="button" id="iv-ppGo">올리기</button>');
  let files=[];const L=$('ppL');
  const paint=()=>{L.style.display=files.length?'':'none';L.innerHTML=files.map((f,i)=>'<li><span>📎 '+esc(f.name)+' <small>'+(f.size/1048576).toFixed(1)+'MB</small></span><button type="button" class="iv-ghost sm" data-ppx="'+i+'">빼기</button></li>').join('')};
  $('ppF').onchange=e=>{for(const f of e.target.files){if(f.size>10*1048576){$('ppE').textContent=f.name+': 10MB 이하만 올릴 수 있어요.';continue}if(!/^(image\/(png|jpe?g|webp|heic|heif)|application\/pdf)$/i.test(f.type||(/\.(heic|heif)$/i.test(f.name)?'image/heic':''))){$('ppE').textContent=f.name+': 사진이나 PDF만 올릴 수 있어요.';continue}if(files.length<8)files.push(f)}e.target.value='';paint()};
  L.onclick=e=>{const b=e.target.closest('[data-ppx]');if(b){files.splice(+b.dataset.ppx,1);paint()}};
  $('ppGo').onclick=async()=>{const er=$('ppE');er.textContent='';
    const docs=[...$('sgB').querySelectorAll('[data-ppd]')].filter(x=>x.checked).map(x=>x.dataset.ppd);
    if(!files.length){er.textContent='서명본 사진이나 PDF를 골라 주세요.';return}
    if(!docs.length){er.textContent='완료로 표시할 서류를 하나 이상 골라 주세요.';return}
    const btn=$('ppGo');btn.disabled=true;btn.textContent='올리는 중…';
    try{const dir='apply/paper/'+p.id+'/'+Date.now(),out=[];
      for(const [i,f] of files.entries()){const ext=((f.name.match(/\.([a-z0-9]{2,5})$/i)||[])[1]||'jpg').toLowerCase(),path=dir+'/'+(i+1)+'.'+ext;
        const r=await sb.storage.from('into-docs').upload(path,f,{contentType:f.type||'application/octet-stream',upsert:false});if(r.error)throw r.error;
        out.push({path,name:f.name.slice(0,120),size:f.size,type:f.type||'',key:'paper'})}
      const r=await sb.from('into_applications').insert({kind:'paper',student_id:p.id,data:{docs,note:$('ppN').value.trim(),by:me.id,by_name:names[me.id]||''},files:out,reviewed:true});
      if(r.error)throw r.error;
      $('sgM').classList.remove('on');toast(p.name+' 학생 종이 동의서를 올렸어요');reload();
    }catch(e){er.textContent='올리지 못했어요: '+errMsg(e);btn.disabled=false;btn.textContent='올리기'}};
}
function signAllForm(){
  const all=students.filter(s=>!primOf(s)&&DOC_STAGES.includes(s.stage)&&needSign(s)).sort((a,b)=>(a.program||'').localeCompare(b.program||'')||(a.name||'').localeCompare(b.name||''));
  const seen=new Set(),rows=[];all.forEach(s=>{const k=phDig(s)||s.id;if(seen.has(k))return;seen.add(k);rows.push(s)});
  const miss=s=>['consent','travel','medical'].filter(k=>!['done','na'].includes(docOf(s,k))).map(k=>CDOC[k]).join(' · ');
  const fnm=s=>{const k=famKids(s);return k.length>1?k.map(x=>x.name).join(' · '):s.name};
  if(!rows.length)return sgOpen('동의서 서명 안내','<p>계약금 이후 단계 학생은 모두 입소·환불 동의서 · 여행 동의서 · 의료 위임장이 완료(또는 해당 없음)예요.</p>');
  sgOpen('동의서 서명 안내 · '+rows.length+'가족',
    '<p>아직 동의서가 완료되지 않은 학생이에요. 형제·자매는 보호자 연락처가 같으면 한 줄로 묶여서 링크 하나로 한 번에 서명해요. 카톡 문구를 복사해 부모님께 보내 주세요. 부모님이 서명하면 자동으로 <b>완료</b>로 바뀌어요.</p>'+
    '<ul class="iv-sgl">'+rows.map(s=>'<li><span><b>'+esc(fnm(s))+'</b> <small>'+esc(String(s.program||'').replace(/^20\d\d\s*/,''))+' · '+esc(miss(s))+'</small></span><button type="button" class="iv-ghost sm" data-sgc="'+esc(s.id)+'">문구 복사</button></li>').join('')+'</ul>',
    '<button class="iv-btn" type="button" id="iv-sgAll">전체 문구 한꺼번에 복사</button>');
  $('sgB').onclick=e=>{const b=e.target.closest('[data-sgc]');if(!b)return;const s=students.find(x=>x.id===b.dataset.sgc);if(s){copyText(signMsg(s),s.name+' 학생 안내 문구를 복사했어요');b.textContent='복사함 ✓';markSent([s])}};
  $('sgAll').onclick=async()=>{await copyText(rows.map(signMsg).join('\n\n'),rows.length+'가족 문구를 복사했어요 — 부모님별로 나눠 보내 주세요');markSent(rows)};
}

/* ---------- admin.html 연결 ---------- */
async function init(c){
  ctx=c;sb=c.sb;me=c.me;
  try{const r=await sb.rpc('into_level');level=r.data||null}catch(e){level=null}
  if(level&&level!=='partner'){try{await loadData();pushAlerts()}catch(e){}}
  return level;
}
async function show(){
  const r=R();if(!r)return;css();
  if(!level||level==='partner'){r.innerHTML='<div class="iv-hero" style="margin-top:10px"><b>캠프 권한이 없습니다</b>INTO 상담관리는 캠프 권한이 있는 직원만 볼 수 있습니다. 대표에게 요청해 주세요.</div>';built=false;return}
  if(!built||!document.getElementById('iv-board'))build();
  setTab(tab);
  await reload();
}
function hide(){closeDrawer(true)}
// 왼쪽 메뉴에서 캠프 화면 고르기 (admin.html)
function go(t){if(!TABS.includes(t))return;tab=t;saveF();if(built&&document.getElementById('iv-board'))setTab(t)}
window.INTO={init,show,hide,go,openSplit:(t,ids)=>{finMode='split';pendingRemit=ids||null;try{localStorage.setItem('ldg-tab',t||'split')}catch(e){}go('fin')},remits:()=>remitRows,alerts:()=>{try{return alertCounts()}catch(e){return {late:0,today:0}}},current:()=>tab,sel:()=>(isNew?null:selId),openStudent:id=>{if(built&&students.some(x=>x.id===id))openDrawer(id);else pendingStu=id},canFin:()=>level==='finance',canUse:()=>!!level&&level!=='partner'&&level!=='agent',count:()=>students.filter(s=>!['done','hold'].includes(s.stage)).length};
})();
