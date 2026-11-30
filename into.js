/* ============================================================
   into.js — 캠프(INTO Global Education) 상담관리
   admin.html 안의 한 화면(#intoView)으로 동작합니다.
   admin.html 이 로그인 후 INTO.init({sb, me, setView}) 을 부르고,
   setView('into') 때 INTO.show() 를 부릅니다.
   데이터: aim.into_students / aim.into_config (supabase/40_into_camp.sql)
   ============================================================ */
(function(){
const STAGES=[['inquiry','문의 접수','첫 연락 전'],['consult','상담 진행','설명·미팅 중'],['deposit','계약금 입금','등록 확정'],['paid','완납','잔금 완료'],['prep','출국 준비','서류·항공'],['onsite','현지 체류','미국 도착 후'],['done','종료','귀국·사후관리'],['hold','보류·취소','진행 중단']];
const SN=Object.fromEntries(STAGES.map(s=>[s[0],s[1]]));
const DOCS=[['passport','여권 확인'],['esta','ESTA'],['intl','국제선 항공'],['dom','국내선 항공'],['um','귀국 UM'],['ins','여행자보험'],['consent','입소·환불 동의서']];
const DS={todo:['미착수','c-amb'],prog:['진행 중','c-blu'],done:['완료','c-ok'],need:['확인 필요','c-warn'],na:['해당 없음','c-mute']};
const DORDER=['todo','prog','done','need','na'];
const DOC_STAGES=['deposit','paid','prep','onsite'];
const DEF={programs:['2026 가을 스쿨링','2027 겨울 스쿨링 1차','2027 겨울 스쿨링 2차'],owners:['본사 상담팀'],sources:['지인 소개','상담실장 소개 (B2C)','학원 연계 (B2B)','기타']};
const FIELDS=['name','grade','program','parent','phone','channel','source','partner_id','partner_note','owner','region','pay','next_date','next','stage'];

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmt=iso=>{if(!iso)return '';const d=new Date(iso);return (d.getMonth()+1)+'.'+d.getDate()+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
const docOf=(s,k)=>(s&&s.docs&&DS[s.docs[k]])?s.docs[k]:'todo';
const docProg=s=>{const rel=DOCS.filter(([k])=>docOf(s,k)!=='na');return [rel.filter(([k])=>docOf(s,k)==='done').length,rel.length]};
const late=s=>s.next_date&&s.next_date<today()&&!['done','hold'].includes(s.stage);
const errMsg=e=>{const m=(e&&e.message)||'';return /permission|policy|42501/i.test(m+((e&&e.code)||''))?'권한이 없습니다.':(m||'처리하지 못했습니다. 잠시 후 다시 시도해 주세요.')};

let ctx=null, sb=null, me=null, level=null;
let students=[], cfg={...DEF}, people=[], names={}, staffAll=[];
let selId=null, isNew=false, tab='board', busy=false, built=false;
const F={q:'',p:'',o:'',all:false};
try{const s=JSON.parse(localStorage.getItem('into-embed')||'{}');F.p=s.p||'';F.o=s.o||'';if(['board','docs','perm'].includes(s.t))tab=s.t}catch(e){}
const saveF=()=>{try{localStorage.setItem('into-embed',JSON.stringify({p:F.p,o:F.o,t:tab}))}catch(e){}};

const R=()=>document.getElementById('intoView');
const $=id=>document.getElementById('iv-'+id);
function toast(m){let t=document.getElementById('iv-toast');if(!t){t=document.createElement('div');t.id='iv-toast';t.setAttribute('role','status');document.body.appendChild(t)}
  t.textContent=m;t.classList.add('on');clearTimeout(toast.h);toast.h=setTimeout(()=>t.classList.remove('on'),2400)}

function css(){
  if(document.getElementById('iv-style'))return;
  const st=document.createElement('style');st.id='iv-style';
  st.textContent=`
#intoView{--camp:#e0a23a;--campBg:rgba(224,162,58,.14);--warnc:#ff8a7a;--warnBg:rgba(255,122,106,.14);--okc:#3fe3a0;--okBg:rgba(63,227,160,.12);--ambc:#f0c38e;--ambBg:rgba(240,195,142,.13);--bluc:#a9c4ff;--bluBg:rgba(127,168,255,.14);--mutBg:rgba(255,255,255,.06);--colbg:#18181a}
#intoView *{min-width:0}
#intoView .iv-head{display:flex;flex-wrap:wrap;align-items:center;gap:10px 12px;margin-bottom:14px}
#intoView .iv-head h2{margin:0;font-size:1.35rem;margin-right:auto}
#intoView .iv-head h2 small{font-size:.84rem;color:var(--muted);font-weight:600;margin-left:6px}
#intoView .iv-tabs{display:flex;gap:3px;background:var(--panel2);border:1px solid var(--line2);border-radius:11px;padding:3px;flex-wrap:wrap}
#intoView .iv-tabs button{height:34px;padding:0 13px;border:0;border-radius:8px;background:transparent;color:var(--ink2);font-weight:600;font-size:.88rem}
#intoView .iv-tabs button.on{background:var(--camp);color:#1a1206}
#intoView .iv-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:14px}
#intoView .iv-bar input,#intoView .iv-bar select{height:38px;border-radius:9px;border:1px solid var(--line2);background:var(--panel2);color:var(--ink);padding:0 12px;font-size:16px}
#intoView .iv-bar input[type=search]{width:220px}
#intoView .iv-bar .sp{flex:1}
#intoView .iv-btn{height:38px;padding:0 15px;border-radius:9px;border:0;background:var(--camp);color:#1a1206;font-weight:700;white-space:nowrap}
#intoView .iv-ghost,#iv-drawer .iv-ghost,.iv-modal .iv-ghost{height:38px;padding:0 13px;border-radius:9px;border:1px solid var(--line2);background:transparent;color:var(--ink);font-weight:600;white-space:nowrap}
#intoView .iv-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin-bottom:14px}
#intoView .iv-stat{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:12px 16px}
#intoView .iv-stat b{display:block;font-size:1.6rem;letter-spacing:-.02em}
#intoView .iv-stat span{font-size:.8rem;color:var(--muted)}
#intoView .iv-stat.alert b{color:var(--warnc)}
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
#intoView .iv-cname{font-weight:700;font-size:.95rem}
#intoView .iv-cname small{font-weight:400;color:var(--muted);font-size:.75rem;margin-left:4px}
#intoView .iv-cprog{font-size:.75rem;font-weight:600;color:var(--camp)}
#intoView .iv-cnext{font-size:.82rem;color:var(--muted);line-height:1.4}
#intoView .iv-cfoot{display:flex;flex-wrap:wrap;gap:5px;align-items:center;font-size:.75rem;color:var(--muted)}
#intoView .iv-empty{font-size:.82rem;color:var(--muted);padding:6px 4px}
#intoView .iv-hero{background:var(--panel);border:1px dashed var(--line2);border-radius:14px;padding:28px;text-align:center;color:var(--muted);flex:1}
#intoView .iv-hero b{display:block;color:var(--ink);font-size:1.05rem;margin-bottom:4px}
.iv-chip{display:inline-flex;align-items:center;font-size:.75rem;font-weight:600;padding:2px 8px;border-radius:999px;white-space:nowrap}
.iv-chip.c-warn{background:rgba(255,122,106,.14);color:#ff8a7a}.iv-chip.c-ok{background:rgba(63,227,160,.12);color:#3fe3a0}.iv-chip.c-amb{background:rgba(240,195,142,.13);color:#f0c38e}.iv-chip.c-blu{background:rgba(127,168,255,.14);color:#a9c4ff}.iv-chip.c-mute{background:rgba(255,255,255,.06);color:rgba(245,243,239,.6)}.iv-chip.c-camp{background:rgba(224,162,58,.14);color:#e0a23a}
#intoView .iv-tbox{background:var(--panel);border:1px solid var(--line);border-radius:14px;overflow-x:auto}
#intoView .iv-dt{border-collapse:collapse;width:100%;font-size:.88rem}
#intoView .iv-dt.wide{min-width:980px}
#intoView .iv-dt th{text-align:left;font-size:.75rem;font-weight:600;color:var(--muted);background:var(--colbg);padding:10px;white-space:nowrap}
#intoView .iv-dt th small{display:block;font-weight:500}
#intoView .iv-dt td{padding:9px 10px;border-top:1px solid var(--line);vertical-align:middle}
#intoView .iv-dt td.nw{white-space:nowrap}
#intoView .iv-dt td.nm b{display:block}
#intoView .iv-dt td.nm span{font-size:.75rem;color:var(--muted)}
#intoView .iv-dt select,#intoView .iv-dt input{height:34px;border:1px solid var(--line2);border-radius:8px;background:var(--panel2);color:var(--ink);padding:0 8px;font-size:.85rem}
#intoView .iv-dt select:disabled,#intoView .iv-dt input:disabled{opacity:.35}
#intoView .iv-cell{border:0;min-height:32px;padding:4px 10px;cursor:pointer}
#intoView .iv-bar2{height:6px;border-radius:9px;background:var(--mutBg);overflow:hidden;width:80px;margin-top:4px}
#intoView .iv-bar2 i{display:block;height:100%;background:var(--okc)}
#intoView .iv-help{display:flex;flex-wrap:wrap;gap:10px;align-items:center;font-size:.84rem;color:var(--muted);margin-bottom:10px}
#intoView .iv-help label{display:flex;gap:6px;align-items:center;min-height:40px}
#intoView .iv-help input{width:18px;height:18px;accent-color:#e0a23a}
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
#iv-drawer .iv-btn,.iv-modal .iv-btn{height:38px;padding:0 15px;border-radius:9px;border:0;background:#e0a23a;color:#1a1206;font-weight:700}
#iv-drawer .danger{color:#ff8a7a;border-color:#ff8a7a}
#iv-drawer .confirm{margin-top:10px;padding:12px;border-radius:10px;background:rgba(255,122,106,.14);color:#ff8a7a;font-size:.88rem}
#iv-drawer .log{list-style:none;padding:0 0 0 14px;border-left:2px solid var(--line2)}
#iv-drawer .log li{position:relative;padding:0 0 12px 4px;font-size:.88rem;white-space:pre-wrap;overflow-wrap:anywhere}
#iv-drawer .log li::before{content:"";position:absolute;left:-21px;top:6px;width:10px;height:10px;border-radius:50%;background:var(--panel);border:2px solid #e0a23a}
#iv-drawer .log small{display:block;color:var(--muted);font-size:.75rem}
#iv-shade{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:69;display:none}
#iv-shade.on{display:block}
.iv-modal{position:fixed;inset:0;background:rgba(0,0,0,.6);display:none;align-items:center;justify-content:center;padding:16px;z-index:80}
.iv-modal.on{display:flex}
.iv-modal .box{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:20px;width:min(520px,100%);max-height:90vh;overflow-y:auto}
.iv-modal h2{font-size:1.1rem;margin:0 0 6px}.iv-modal p{font-size:.82rem;color:var(--muted);margin:0 0 12px}
.iv-hide{display:none!important}
#iv-toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%);background:#2a2a2d;border:1px solid var(--line2);color:#fff;padding:10px 16px;border-radius:10px;font-size:.88rem;opacity:0;transition:opacity .2s;pointer-events:none;z-index:90}
#iv-toast.on{opacity:1}
@media(prefers-reduced-motion:reduce){#iv-drawer,#iv-toast{transition:none}}
@media(max-width:600px){#intoView .iv-bar input[type=search]{flex:1 1 100%;width:auto}#intoView .iv-col{flex-basis:80vw}#iv-drawer .grid{grid-template-columns:minmax(0,1fr)}}
`;
  document.head.appendChild(st);
}

/* ---------- 화면 골격 ---------- */
function build(){
  const r=R();
  r.innerHTML=`
  <div class="iv-head"><h2>🎒 INTO 상담관리<small>캠프 · INTO Global Education</small></h2>
    <div class="iv-tabs" role="tablist" aria-label="캠프 화면">
      <button type="button" data-t="board">상담 보드</button>
      <button type="button" data-t="docs">출국 서류</button>
      <button type="button" data-go="quote">🧾 견적</button>
      <button type="button" data-t="perm" id="iv-tperm">권한 관리</button>
    </div></div>
  <div class="iv-note" id="iv-note" role="status"></div>
  <section class="iv-stats" aria-label="요약">
    <div class="iv-stat"><b id="iv-sTotal">–</b><span>진행 중 (종료·보류 제외)</span></div>
    <div class="iv-stat"><b id="iv-sNew">–</b><span>최근 7일 신규 문의</span></div>
    <div class="iv-stat"><b id="iv-sReg">–</b><span>등록 확정 (계약금 이상)</span></div>
    <div class="iv-stat alert"><b id="iv-sLate">–</b><span>후속 연락 지연</span></div>
  </section>
  <div class="iv-bar" id="iv-filters">
    <label class="iv-sr" for="iv-q" style="position:absolute;left:-9999px">검색</label><input id="iv-q" type="search" placeholder="🔎 이름·학부모·연락처">
    <label for="iv-fp" style="position:absolute;left:-9999px">프로그램</label><select id="iv-fp"></select>
    <label for="iv-fo" style="position:absolute;left:-9999px">담당자</label><select id="iv-fo"></select>
    <span class="sp"></span>
    <button type="button" class="iv-ghost" id="iv-set">목록 설정</button>
    <button type="button" class="iv-btn" id="iv-new">+ 상담 등록</button>
  </div>
  <div id="iv-boardV" class="iv-boardwrap"><div class="iv-board" id="iv-board" aria-label="상담 단계 보드"></div></div>
  <div id="iv-docsV" class="iv-hide">
    <div class="iv-help"><span>칸을 누르면 상태가 바뀝니다: 미착수 → 진행 중 → 완료 → 확인 필요 → 해당 없음</span><label><input type="checkbox" id="iv-all">상담 중인 학생도 보기</label></div>
    <div class="iv-tbox"><table class="iv-dt wide" id="iv-dTable"></table></div>
  </div>
  <div id="iv-permV" class="iv-hide">
    <div class="iv-help"><span>캠프 권한 — 운영: 학생·서류 전체 관리 / 재정: 운영 + 앞으로 추가될 정산 / 파트너: 본인이 소개한 학생만 (im.imamericagroup.com/into.html 에서 로그인). 파트너로 지정하면 회사 의뢰·견적 화면에는 들어올 수 없습니다.</span></div>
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
      <div class="sec">학생</div>
      <div class="grid"><label class="f">이름 *<input id="iv-f-name" required maxlength="80"></label><label class="f">학년·나이<input id="iv-f-grade" placeholder="예: 중2"></label><label class="f full">프로그램<select id="iv-f-program"></select></label></div>
      <div class="sec">학부모 · 연락</div>
      <div class="grid"><label class="f">학부모<input id="iv-f-parent" placeholder="예: 김OO (어머니)"></label><label class="f">연락처<input id="iv-f-phone" inputmode="tel"></label>
        <label class="f">연락 채널<select id="iv-f-channel"><option>카카오톡</option><option>전화</option><option>문자</option><option>이메일</option><option>줌 미팅</option><option>방문</option></select></label>
        <label class="f">유입 경로<select id="iv-f-source"></select></label>
        <label class="f">소개 파트너 (계정)<select id="iv-f-partner_id"></select></label><label class="f">소개자 (계정 없을 때)<input id="iv-f-partner_note" placeholder="예: 박OO 실장"></label></div>
      <div class="sec">진행</div>
      <div class="grid"><label class="f">담당자<select id="iv-f-owner"></select></label><label class="f">지역<select id="iv-f-region"><option value="KR">한국 본사</option><option value="US">미국 현지</option></select></label>
        <label class="f">납부<select id="iv-f-pay"><option>미납</option><option>계약금 입금</option><option>완납</option><option>환불</option></select></label><label class="f">다음 연락일<input id="iv-f-next_date" type="date"></label>
        <label class="f full">다음 할 일<input id="iv-f-next" placeholder="예: 11/18 계약금 입금 확인"></label></div>
      <div class="sec">출국 서류</div><div class="grid" id="iv-docFields"></div>
      <div class="acts"><button class="iv-btn" type="submit">저장</button><button class="iv-ghost danger" type="button" id="iv-del">삭제</button></div>
      <div class="confirm iv-hide" id="iv-confirm">이 학생 기록을 삭제할까요? 되돌릴 수 없습니다.<div class="acts"><button class="iv-btn" type="button" id="iv-delYes" style="background:#ff8a7a">삭제</button><button class="iv-ghost" type="button" id="iv-delNo">취소</button></div></div>
    </form>
    <div id="iv-logWrap"><div class="sec">상담 기록</div>
      <label class="f"><span style="position:absolute;left:-9999px">상담 메모</span><textarea id="iv-logText" placeholder="통화 내용, 학부모 요청 등"></textarea></label>
      <div class="acts" style="margin:8px 0 14px"><button class="iv-ghost" type="button" id="iv-logAdd">기록 추가</button></div><ul class="log" id="iv-log"></ul></div>
  </aside>
  <div class="iv-modal" id="iv-setM" role="dialog" aria-modal="true" aria-labelledby="iv-setH"><div class="box">
    <h2 id="iv-setH">목록 설정</h2><p>한 줄에 하나씩 적어 주세요. 캠프 팀 전체에 적용됩니다.</p>
    <div class="grid" style="grid-template-columns:minmax(0,1fr)"><label class="f">프로그램<textarea id="iv-s-programs" rows="6"></textarea></label><label class="f">담당자<textarea id="iv-s-owners" rows="5"></textarea></label><label class="f">유입 경로<textarea id="iv-s-sources" rows="6"></textarea></label></div>
    <div class="acts"><button class="iv-btn" type="button" id="iv-setSave">저장</button><button class="iv-ghost" type="button" id="iv-setClose">닫기</button></div>
  </div></div>`;
    document.body.appendChild(wrap);
    wireDrawer();
  }
  wireView();
  built=true;
}

function wireView(){
  for(const b of R().querySelectorAll('.iv-tabs [data-t]'))b.onclick=()=>setTab(b.dataset.t);
  R().querySelector('.iv-tabs [data-go=quote]').onclick=()=>{closeDrawer(true);ctx.setView('quote')};
  $('q').oninput=e=>{F.q=e.target.value;render()};
  $('fp').onchange=e=>{F.p=e.target.value;saveF();render()};
  $('fo').onchange=e=>{F.o=e.target.value;saveF();render()};
  $('all').onchange=e=>{F.all=e.target.checked;render()};
  $('new').onclick=()=>{if(tab!=='board')setTab('board');openDrawer(null)};
  $('set').onclick=()=>{$('s-programs').value=cfg.programs.join('\n');$('s-owners').value=cfg.owners.join('\n');$('s-sources').value=cfg.sources.join('\n');$('setM').classList.add('on')};
  $('board').addEventListener('click',e=>{const c=e.target.closest('.iv-card');if(c)openDrawer(c.dataset.id)});
  $('dTable').addEventListener('click',onDocCell);
  $('pTable').addEventListener('change',e=>{const sel=e.target.closest('select[data-f=lvl]');if(!sel)return;const tr=sel.closest('tr');const p=sel.value==='partner';
    tr.querySelector('[data-f=kind]').disabled=!p;tr.querySelector('[data-f=org]').disabled=!p});
  $('pTable').addEventListener('click',onPermSave);
}
function wireDrawer(){
  $('docFields').innerHTML=DOCS.map(([k,n])=>'<label class="f">'+esc(n)+'<select id="iv-d-'+k+'">'+DORDER.map(v=>'<option value="'+v+'">'+esc(DS[v][0])+'</option>').join('')+'</select></label>').join('');
  $('f-stage').innerHTML=STAGES.map(s=>'<option value="'+s[0]+'">'+esc(s[1])+'</option>').join('');
  $('dClose').onclick=()=>closeDrawer();$('shade').onclick=()=>closeDrawer();
  $('stPrev').onclick=()=>step(-1);$('stNext').onclick=()=>step(1);$('f-stage').onchange=()=>{$('dChip').textContent=SN[$('f-stage').value]};
  $('form').addEventListener('submit',onSave);
  $('logAdd').onclick=onLogAdd;
  $('del').onclick=()=>$('confirm').classList.remove('iv-hide');$('delNo').onclick=()=>$('confirm').classList.add('iv-hide');
  $('delYes').onclick=async()=>{const id=selId;if(await run(()=>sb.from('into_students').delete().eq('id',id),'삭제했습니다')){closeDrawer(true);reload()}};
  $('setClose').onclick=()=>$('setM').classList.remove('on');
  $('setSave').onclick=onSetSave;
  document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if($('setM')&&$('setM').classList.contains('on')){$('setM').classList.remove('on');return}if($('drawer')&&$('drawer').classList.contains('open'))closeDrawer()});
}

/* ---------- 데이터 ---------- */
async function reload(){
  note('');
  const [st,cf,pp,sf]=await Promise.all([
    sb.from('into_students').select('*').order('created_at',{ascending:true}),
    sb.from('into_config').select('value').eq('key','options').maybeSingle(),
    sb.rpc('into_people'),
    me&&me.role==='owner'?sb.from('staff').select('id,name,email,role,status,into_role,partner_kind,partner_org,created_at').order('created_at',{ascending:true}):Promise.resolve({data:[]})
  ]);
  if(st.error){note('학생 목록을 불러오지 못했습니다: '+errMsg(st.error));students=[]}else students=st.data||[];
  const v=cf.data&&cf.data.value;
  cfg={programs:v?.programs?.length?v.programs:DEF.programs,owners:v?.owners?.length?v.owners:DEF.owners,sources:v?.sources?.length?v.sources:DEF.sources};
  people=pp.data||[];staffAll=sf.data||[];
  names={};for(const s of staffAll)names[s.id]=s.name||s.email||'';for(const p of people)names[p.id]=p.name||names[p.id]||'';
  if(me&&me.id&&!names[me.id])names[me.id]=me.name||'';
  fillSelects();render();
  if(selId&&!isNew){const s=students.find(x=>x.id===selId);if(s)openDrawer(selId,true);else closeDrawer(true)}
}
function note(m){const n=$('note');if(n)n.textContent=m||''}
async function run(fn,ok){if(busy)return false;busy=true;
  try{const r=await fn();if(r&&r.error)throw r.error;if(ok)toast(ok);return true}catch(e){toast(errMsg(e));return false}finally{busy=false}}

function opts(sel,list,first){sel.innerHTML=(first!==undefined?'<option value="">'+esc(first)+'</option>':'')+list.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join('')}
function fillSelects(){
  opts($('fp'),cfg.programs,'전체 프로그램');$('fp').value=cfg.programs.includes(F.p)?F.p:'';F.p=$('fp').value;
  opts($('fo'),cfg.owners,'전체 담당자');$('fo').value=cfg.owners.includes(F.o)?F.o:'';F.o=$('fo').value;
  opts($('f-program'),cfg.programs);opts($('f-owner'),cfg.owners);opts($('f-source'),cfg.sources);
  const parts=people.filter(p=>p.role==='partner');
  $('f-partner_id').innerHTML='<option value="">없음</option>'+parts.map(p=>'<option value="'+esc(p.id)+'">'+esc((p.name||'')+(p.partner_kind?' · '+p.partner_kind:''))+'</option>').join('');
}

/* ---------- 화면 ---------- */
function setTab(t){if(t==='perm'&&!(me&&me.role==='owner'))t='board';tab=t;saveF();
  for(const b of R().querySelectorAll('.iv-tabs [data-t]'))b.classList.toggle('on',b.dataset.t===t);
  $('boardV').classList.toggle('iv-hide',t!=='board');$('docsV').classList.toggle('iv-hide',t!=='docs');$('permV').classList.toggle('iv-hide',t!=='perm');
  $('filters').classList.toggle('iv-hide',t==='perm');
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
  if(tab==='docs')return renderDocs(list);
  if(tab==='perm')return renderPerm();
  if(!students.length){$('board').innerHTML='<div class="iv-hero"><b>아직 등록된 상담이 없습니다</b>오른쪽 위 ‘+ 상담 등록’으로 첫 학생을 추가해 보세요.</div>';return}
  $('board').innerHTML=STAGES.map(([k,n,sub])=>{
    const items=list.filter(s=>s.stage===k).sort((a,b)=>(a.next_date||'9999').localeCompare(b.next_date||'9999'));
    return '<section class="iv-col" aria-label="'+esc(n)+'"><div class="iv-colh">'+esc(n)+'<em>'+items.length+'</em></div><div class="iv-colsub">'+esc(sub)+'</div>'+
    (items.length?items.map(s=>{const [d,t]=docProg(s);const pn=partnerName(s);
      return '<button type="button" class="iv-card'+(s.id===selId?' sel':'')+'" data-id="'+esc(s.id)+'">'+
      '<span class="iv-cname">'+esc(s.name)+(s.grade?'<small>'+esc(s.grade)+'</small>':'')+'</span>'+
      (s.program?'<span class="iv-cprog">'+esc(s.program)+'</span>':'')+(s.next?'<span class="iv-cnext">'+esc(s.next)+'</span>':'')+
      '<span class="iv-cfoot">'+(DOC_STAGES.includes(s.stage)?'<span class="iv-chip '+(d===t?'c-ok':'c-mute')+'">서류 '+d+'/'+t+'</span>':'')+
      (s.next_date?'<span class="iv-chip '+(late(s)?'c-warn':'c-blu')+'">'+(late(s)?'지연 ':'')+esc(s.next_date.slice(5).replace('-','.'))+'</span>':'')+payChip(s.pay)+
      (s.owner?'<span>'+esc(s.owner)+'</span>':'')+(pn?'<span>· '+esc(pn)+'</span>':'')+'</span></button>'}).join(''):'<div class="iv-empty">없음</div>')+'</section>';
  }).join('');
}
function renderDocs(list){
  const rows=list.filter(s=>F.all?!['done','hold'].includes(s.stage):DOC_STAGES.includes(s.stage)).sort((a,b)=>(a.program||'').localeCompare(b.program||'')||(a.name||'').localeCompare(b.name||''));
  const head='<tr><th>학생</th>'+DOCS.map(([k,n])=>{const rel=rows.filter(s=>docOf(s,k)!=='na');return '<th>'+esc(n)+'<small>'+rel.filter(s=>docOf(s,k)==='done').length+' / '+rel.length+' 완료</small></th>'}).join('')+'<th>진행률</th></tr>';
  if(!rows.length){$('dTable').innerHTML=head+'<tr><td colspan="'+(DOCS.length+2)+'" class="nm"><span>'+(F.all?'해당하는 학생이 없습니다.':'계약금 입금 이후 단계의 학생이 여기에 나옵니다. 상담 중인 학생까지 보려면 위 체크박스를 켜 주세요.')+'</span></td></tr>';return}
  $('dTable').innerHTML=head+rows.map(s=>{const [d,t]=docProg(s);return '<tr><td class="nm"><b>'+esc(s.name)+'</b><span>'+esc([s.program,SN[s.stage]].filter(Boolean).join(' · '))+'</span></td>'+
    DOCS.map(([k,n])=>{const v=docOf(s,k);return '<td class="nw"><button type="button" class="iv-chip iv-cell '+DS[v][1]+'" data-id="'+esc(s.id)+'" data-k="'+k+'" aria-label="'+esc(s.name+' '+n+': '+DS[v][0])+'">'+esc(DS[v][0])+'</button></td>'}).join('')+
    '<td class="nw">'+d+' / '+t+'<div class="iv-bar2" role="img" aria-label="'+d+'/'+t+' 완료"><i style="width:'+(t?Math.round(d/t*100):0)+'%"></i></div></td></tr>'}).join('');
}
async function onDocCell(e){
  const b=e.target.closest('.iv-cell');if(!b)return;const s=students.find(x=>x.id===b.dataset.id);if(!s)return;
  const k=b.dataset.k,nv=DORDER[(DORDER.indexOf(docOf(s,k))+1)%DORDER.length];
  const docs={...Object.fromEntries(DOCS.map(([x])=>[x,docOf(s,x)])),[k]:nv};
  s.docs=docs;render();
  if(!await run(()=>sb.from('into_students').update({docs}).eq('id',s.id)))reload();
}
function renderPerm(){
  const rows=staffAll.filter(s=>s.role!=='owner');
  const lvl=s=>s.role==='partner'?'partner':(s.into_role||'');
  $('pTable').innerHTML='<thead><tr><th>이름</th><th>이메일</th><th>계정</th><th>캠프 권한</th><th>파트너 구분</th><th>학원명</th><th></th></tr></thead><tbody>'+
   (rows.length?rows.map(s=>{const L=lvl(s);
    return '<tr data-id="'+esc(s.id)+'"><td class="nm"><b>'+esc(s.name||'(이름 없음)')+'</b></td><td><span style="color:var(--muted);font-size:.8rem">'+esc(s.email||'')+'</span></td>'+
    '<td><span class="iv-chip '+(s.status==='approved'?'c-ok':s.status==='pending'?'c-amb':'c-warn')+'">'+esc({approved:'승인',pending:'승인 대기',rejected:'정지'}[s.status]||s.status)+'</span></td>'+
    '<td><select data-f="lvl" aria-label="캠프 권한"><option value=""'+(L===''?' selected':'')+'>없음</option><option value="ops"'+(L==='ops'?' selected':'')+'>운영</option><option value="finance"'+(L==='finance'?' selected':'')+'>재정</option><option value="partner"'+(L==='partner'?' selected':'')+'>파트너</option></select></td>'+
    '<td><select data-f="kind" aria-label="파트너 구분"'+(L==='partner'?'':' disabled')+'><option value="B2C"'+(s.partner_kind!=='B2B'?' selected':'')+'>개인 상담실장 (B2C)</option><option value="B2B"'+(s.partner_kind==='B2B'?' selected':'')+'>학원 (B2B)</option></select></td>'+
    '<td><input data-f="org" aria-label="학원명" value="'+esc(s.partner_org||'')+'"'+(L==='partner'?'':' disabled')+' placeholder="학원명"></td>'+
    '<td class="nw"><button type="button" class="iv-btn" data-save style="height:34px">저장</button></td></tr>'}).join(''):'<tr><td colspan="7"><span style="color:var(--muted)">계정이 없습니다.</span></td></tr>')+'</tbody>';
}
async function onPermSave(e){
  const b=e.target.closest('[data-save]');if(!b)return;const tr=b.closest('tr');const s=staffAll.find(x=>x.id===tr.dataset.id);if(!s)return;
  const L=tr.querySelector('[data-f=lvl]').value;
  const patch=L==='partner'?{role:'partner',into_role:null,partner_kind:tr.querySelector('[data-f=kind]').value,partner_org:tr.querySelector('[data-f=org]').value.trim()||null}
    :{role:'staff',into_role:L||null,partner_kind:null,partner_org:null};
  if(L==='partner'&&s.status!=='approved')patch.status='approved';
  if(s.role!=='partner'&&L==='partner'&&s.status==='approved'&&!b.dataset.sure){b.dataset.sure='1';b.textContent='회사 화면 차단됨 · 다시 눌러 확정';return}
  if(await run(()=>sb.from('staff').update(patch).eq('id',s.id),'권한을 저장했습니다'))reload();
}

/* ---------- 상세 패널 ---------- */
function openDrawer(id,keepForm){
  isNew=!id;selId=id||null;
  const s=id?students.find(x=>x.id===id):null;if(id&&!s)return;
  const d=s||{stage:'inquiry',region:'KR',pay:'미납',channel:'카카오톡',program:F.p||cfg.programs[0],owner:F.o||cfg.owners[0],source:cfg.sources[0]};
  if(!keepForm){for(const k of FIELDS){const el=$('f-'+k);if(el)el.value=d[k]??''}for(const [k] of DOCS)$('d-'+k).value=docOf(d,k)}
  $('dTitle').textContent=s?s.name:'새 상담 등록';$('dChip').textContent=SN[d.stage]||'';
  $('del').classList.toggle('iv-hide',!s);$('logWrap').classList.toggle('iv-hide',!s);$('confirm').classList.add('iv-hide');
  renderLog(s);$('drawer').classList.add('open');$('drawer').setAttribute('aria-hidden','false');$('shade').classList.add('on');render();
  if(isNew&&!keepForm)setTimeout(()=>$('f-name').focus(),60);
}
function closeDrawer(silent){const d=$('drawer');if(!d)return;d.classList.remove('open');d.setAttribute('aria-hidden','true');$('shade').classList.remove('on');selId=null;isNew=false;if(!silent)render()}
function renderLog(s){const log=(s&&Array.isArray(s.log))?[...s.log].reverse():[];
  $('log').innerHTML=log.length?log.map(l=>'<li><small>'+esc(names[l.by]||'팀원')+' · '+esc(fmt(l.at))+'</small>'+esc(l.text)+'</li>').join(''):'<li><small>아직 기록이 없습니다</small></li>'}
function readForm(){const o={};for(const k of FIELDS){const el=$('f-'+k);if(el)o[k]=el.value.trim()||null}o.name=o.name||'';o.stage=o.stage||'inquiry';o.region=o.region||'KR';
  o.docs={};for(const [k] of DOCS)o.docs[k]=$('d-'+k).value;return o}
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
    const patch={...v};if(s.stage!==v.stage)patch.log=[...(s.log||[]),{at:now,by:me.id,text:'단계 변경: '+SN[s.stage]+' → '+SN[v.stage]}];
    if(await run(()=>sb.from('into_students').update(patch).eq('id',selId),'저장했습니다'))reload();
  }
}
async function onLogAdd(){const t=$('logText').value.trim();const s=students.find(x=>x.id===selId);if(!t||!s)return;
  if(await run(()=>sb.from('into_students').update({log:[...(s.log||[]),{at:new Date().toISOString(),by:me.id,text:t.slice(0,2000)}]}).eq('id',selId),'기록을 추가했습니다')){$('logText').value='';reload()}}
async function onSetSave(){const L=id=>[...new Set($(id).value.split('\n').map(x=>x.trim()).filter(Boolean))].slice(0,60);
  const c={programs:L('s-programs'),owners:L('s-owners'),sources:L('s-sources')};
  if(!c.programs.length||!c.owners.length||!c.sources.length){toast('각 목록에 한 줄 이상 적어 주세요');return}
  if(await run(()=>sb.from('into_config').upsert({key:'options',value:c,updated_at:new Date().toISOString()}),'설정을 저장했습니다')){$('setM').classList.remove('on');reload()}}

/* ---------- admin.html 연결 ---------- */
async function init(c){
  ctx=c;sb=c.sb;me=c.me;
  try{const r=await sb.rpc('into_level');level=r.data||null}catch(e){level=null}
  return level;
}
async function show(){
  const r=R();if(!r)return;css();
  if(!level||level==='partner'){r.innerHTML='<div class="iv-hero" style="margin-top:10px"><b>캠프 권한이 없습니다</b>INTO 상담관리는 캠프 권한이 있는 직원만 볼 수 있습니다. 대표에게 요청해 주세요.</div>';built=false;return}
  if(!built||!document.getElementById('iv-board'))build();
  document.getElementById('iv-tperm').classList.toggle('iv-hide',!(me&&me.role==='owner'));
  setTab(tab);
  await reload();
}
function hide(){closeDrawer(true)}
window.INTO={init,show,hide,canUse:()=>!!level&&level!=='partner',count:()=>students.filter(s=>!['done','hold'].includes(s.stage)).length};
})();
