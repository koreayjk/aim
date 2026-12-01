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
const TABS=['dash','board','docs','prog','work','fin','perm'];
const AG=[['flight','항공권'],['esta','ESTA'],['ins','여행자보험']];
const agFee=n=>n>=3?60000:n===2?50000:n===1?30000:0;
const won=n=>Number(n||0).toLocaleString('ko-KR')+'원';
const FIELDS=['flight','name','grade','program','parent','phone','channel','source','partner_id','partner_note','owner','region','pay','next_date','next','stage'];

const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const fmt=iso=>{if(!iso)return '';const d=new Date(iso);return (d.getMonth()+1)+'.'+d.getDate()+' '+String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0')};
const docOf=(s,k)=>(s&&s.docs&&DS[s.docs[k]])?s.docs[k]:'todo';
const docProg=s=>{const rel=DOCS.filter(([k])=>docOf(s,k)!=='na');return [rel.filter(([k])=>docOf(s,k)==='done').length,rel.length]};
const late=s=>s.next_date&&s.next_date<today()&&!['done','hold'].includes(s.stage);
const errMsg=e=>{const m=(e&&e.message)||'';return /permission|policy|42501/i.test(m+((e&&e.code)||''))?'권한이 없습니다.':(m||'처리하지 못했습니다. 잠시 후 다시 시도해 주세요.')};

let ctx=null, sb=null, me=null, level=null;
let students=[], cfg={...DEF}, people=[], names={}, staffAll=[];
let selId=null, isNew=false, tab='dash', busy=false, built=false;
let programs=[], tasks=[], docsList=[], payments=[], comms=[], expenses=[], expErr=false, progSel=null, progKind='camp', workMode='tasks', workRegion='', finMode='pay';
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
#iv-drawer .iv-agrow{display:flex;flex-wrap:wrap;gap:14px}
.iv-ag,.iv-ckrow{display:flex!important;flex-direction:row!important;align-items:center;gap:8px;font-size:.9rem;color:var(--ink)!important;min-height:40px}
.iv-ag input,.iv-ckrow input{width:18px;height:18px;accent-color:#e0a23a}
.iv-modal label.f input,.iv-modal label.f select{height:40px;border:1px solid var(--line2);border-radius:9px;background:var(--panel2);padding:0 10px;font-size:16px;color:var(--ink)}
.iv-modal .danger{color:#ff8a7a;border-color:#ff8a7a}
.iv-modal h4,#intoView h4{font-size:.82rem;margin:14px 0 6px;color:var(--muted)}
.iv-hist{margin-top:14px;border-top:1px solid var(--line);padding-top:4px}
.iv-hrow{display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid var(--line);font-size:.86rem}
.iv-x{border:0;background:transparent;color:var(--muted);font-size:1rem;min-width:28px;min-height:28px;border-radius:6px;cursor:pointer}
.iv-x:hover{color:#ff8a7a}
.iv-muted{color:var(--muted);font-size:.85rem}
#intoView .iv-panel{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:16px 18px;margin-bottom:14px}
#intoView .iv-panel h3{font-size:.95rem;margin:0 0 12px}
#intoView .iv-grid2{display:grid;grid-template-columns:repeat(auto-fit,minmax(340px,1fr));gap:14px}
#intoView .iv-grid2>.iv-panel{margin-bottom:0}
#intoView .iv-grid2{margin-bottom:14px}
#intoView .iv-tl{overflow-x:auto}
#intoView .iv-tlaxis{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));margin-left:190px;min-width:560px;font-size:.75rem;color:var(--muted);border-bottom:1px solid var(--line);padding-bottom:6px}
#intoView .iv-tlrow{display:flex;align-items:center;min-height:50px;border-bottom:1px dashed var(--line);min-width:750px}
#intoView .iv-tllab{flex:0 0 190px;text-align:left;background:none;border:0;color:var(--ink);padding:4px 8px 4px 0;cursor:pointer}
#intoView .iv-tllab b{display:block;font-size:.85rem}#intoView .iv-tllab span{font-size:.72rem;color:var(--muted)}
#intoView .iv-tltrack{flex:1;position:relative;height:44px}
#intoView .iv-today{position:absolute;top:0;bottom:0;width:2px;background:#ff8a7a}
#intoView .iv-tlbar{position:absolute;top:10px;height:24px;border-radius:7px;background:#e0a23a;color:#1a1206;font-size:.72rem;font-weight:700;display:flex;align-items:center;padding:0 8px;white-space:nowrap;overflow:hidden}
#intoView .iv-tlbar.sem{background:#7fa8ff}
#intoView .iv-dl,#intoView .iv-act,#intoView .iv-doc{display:flex;align-items:center;gap:12px;width:100%;text-align:left;background:none;border:0;border-bottom:1px solid var(--line);color:var(--ink);padding:10px 2px;cursor:pointer;font-size:.88rem}
#intoView .iv-dl:last-child,#intoView .iv-act:last-child,#intoView .iv-doc:last-child{border-bottom:0}
#intoView .iv-dl b,#intoView .iv-doc b{display:block}#intoView .iv-dl small,#intoView .iv-doc small,#intoView .iv-act small{display:block;color:var(--muted);font-size:.75rem}
#intoView .iv-doc .iv-chip{margin-left:auto}
#intoView .iv-act{display:block}
#intoView .iv-dd{flex:0 0 64px;font-weight:700;font-size:.8rem;color:#e0a23a}#intoView .iv-dd.late{color:#ff8a7a}
#intoView .iv-team{display:grid;grid-template-columns:minmax(0,150px) minmax(0,1fr) 54px;gap:12px;align-items:center;padding:8px 0}
#intoView .iv-team b{display:block;font-size:.88rem}#intoView .iv-team small{color:var(--muted);font-size:.72rem}
#intoView .iv-bar2.wide{width:100%;margin:0}
#intoView .iv-num{font-size:.8rem;color:var(--muted);text-align:right}
#intoView .iv-split{display:flex;flex-wrap:wrap;gap:14px;align-items:flex-start}
#intoView .iv-plist{flex:1 1 280px;max-width:360px;display:flex;flex-direction:column;gap:8px}
#intoView .iv-pright{flex:999 1 480px;min-width:0}
#intoView .iv-seg2{display:inline-flex;gap:3px;background:var(--panel2);border:1px solid var(--line2);border-radius:10px;padding:3px;flex-wrap:wrap}
#intoView .iv-seg2 button{height:32px;padding:0 12px;border:0;border-radius:7px;background:transparent;color:var(--ink2);font-weight:600;font-size:.84rem}
#intoView .iv-seg2 button.on{background:var(--ink);color:#121212}
#intoView .iv-pcard{text-align:left;background:var(--panel);border:1px solid var(--line);border-radius:12px;padding:12px 14px;color:var(--ink);display:flex;flex-direction:column;gap:4px;cursor:pointer}
#intoView .iv-pcard.sel{outline:2px solid #e0a23a;outline-offset:-1px}
#intoView .iv-pcard small{color:var(--muted);font-size:.75rem}
#intoView .iv-prow{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
#intoView .iv-prow .iv-chip{margin-left:auto}
#intoView .iv-capb{display:flex;flex-direction:column;gap:4px;font-size:.75rem;color:var(--muted)}
#intoView .iv-facts{display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;margin-top:14px}
#intoView .iv-facts>div{border:1px solid var(--line);border-radius:10px;padding:10px 12px}
#intoView .iv-facts small{display:block;color:var(--muted);font-size:.72rem}#intoView .iv-facts b{display:block;font-size:.95rem;margin-top:2px}
#intoView .iv-pre{white-space:pre-wrap;font-size:.86rem;color:var(--ink2);margin:0}
#intoView .iv-chk{display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid var(--line);font-size:.88rem}
#intoView .iv-chk input{width:18px;height:18px;accent-color:#e0a23a}
#intoView .iv-chk small{margin-left:auto;color:var(--muted);font-size:.75rem}
#intoView .iv-inline{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
#intoView .iv-inline input,#intoView .iv-inline select{height:36px;border:1px solid var(--line2);border-radius:8px;background:var(--panel2);color:var(--ink);padding:0 10px;font-size:16px}
#intoView .iv-inline input{flex:1 1 180px}
#intoView .iv-card.late{border-left:3px solid #ff8a7a}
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
  <div class="iv-head"><h2>🎒 INTO 상담관리<small>캠프 · INTO Global Education</small></h2>
    <div class="iv-tabs" role="tablist" aria-label="캠프 화면">
      <button type="button" data-t="dash">대시보드</button>
      <button type="button" data-t="board">상담 보드</button>
      <button type="button" data-t="docs">출국 서류</button>
      <button type="button" data-t="prog">캠프·세미나</button>
      <button type="button" data-t="work">업무·매뉴얼</button>
      <button type="button" data-t="fin" id="iv-tfin">정산</button>
      <button type="button" data-t="perm" id="iv-tperm">권한 관리</button>
      <button type="button" data-go="quote">🧾 견적</button>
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
  <div id="iv-dashV" class="iv-hide"></div>
  <div id="iv-progV" class="iv-hide"></div>
  <div id="iv-workV" class="iv-hide"></div>
  <div id="iv-finV" class="iv-hide"></div>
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
      <div class="sec">출국 행정 대행 <small id="iv-agFee" style="font-weight:600;color:#e0a23a;margin-left:6px"></small></div>
      <div class="iv-agrow" id="iv-agBox"></div>
      <div class="grid" style="margin-top:8px"><label class="f full">항공편 메모<input id="iv-f-flight" placeholder="예: 1/29 KE031 ICN→IAH 10:00 도착"></label></div>
      <div class="acts"><button class="iv-btn" type="submit">저장</button><button class="iv-ghost danger" type="button" id="iv-del">삭제</button></div>
      <div class="confirm iv-hide" id="iv-confirm">이 학생 기록을 삭제할까요? 되돌릴 수 없습니다.<div class="acts"><button class="iv-btn" type="button" id="iv-delYes" style="background:#ff8a7a">삭제</button><button class="iv-ghost" type="button" id="iv-delNo">취소</button></div></div>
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
  <div class="iv-modal" id="iv-setM" role="dialog" aria-modal="true" aria-labelledby="iv-setH"><div class="box">
    <h2 id="iv-setH">목록 설정</h2><p>한 줄에 하나씩 적어 주세요. 캠프 팀 전체에 적용됩니다.</p>
    <div class="grid" style="grid-template-columns:minmax(0,1fr)"><label class="f">프로그램<textarea id="iv-s-programs" rows="6"></textarea></label><label class="f">담당자<textarea id="iv-s-owners" rows="5"></textarea></label><label class="f">유입 경로<textarea id="iv-s-sources" rows="6"></textarea></label></div>
    <div class="acts"><button class="iv-btn" type="button" id="iv-setSave">저장</button><button class="iv-ghost" type="button" id="iv-setClose">닫기</button></div>
  </div></div>`;
    document.body.appendChild(wrap);
    wireDrawer();wireEd();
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
  $('dashV').addEventListener('click',onDashClick);
  $('progV').addEventListener('click',onProgClick);$('progV').addEventListener('change',onProgChange);$('progV').addEventListener('submit',onProgSubmit);
  $('workV').addEventListener('click',onWorkClick);
  $('finV').addEventListener('click',onFinClick);
  $('finV').addEventListener('change',e=>{if(e.target.id!=='iv-fx')return;const v=Number(e.target.value);if(v>0){try{localStorage.setItem('aim_fx',String(v))}catch(err){}toast('환율을 $1 = ₩'+v.toLocaleString('ko-KR')+'로 바꿨습니다')}renderFin()});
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
  $('agBox').innerHTML=AG.map(([k,n])=>'<label class="iv-ag"><input type="checkbox" id="iv-ag-'+k+'"> '+esc(n)+'</label>').join('');
  $('agBox').addEventListener('change',showAgFee);
  $('edClose').onclick=()=>$('edM').classList.remove('on');
  $('setClose').onclick=()=>$('setM').classList.remove('on');
  $('setSave').onclick=onSetSave;
  document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if($('edM')&&$('edM').classList.contains('on')){$('edM').classList.remove('on');return}if($('setM')&&$('setM').classList.contains('on')){$('setM').classList.remove('on');return}if($('drawer')&&$('drawer').classList.contains('open'))closeDrawer()});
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
  if(pg.error||tk.error)note('일부 데이터를 불러오지 못했습니다. DB 업데이트(41_into_more.sql)가 적용됐는지 확인해 주세요.');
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
  const PO=progOptions();opts($('fp'),PO,'전체 프로그램');$('fp').value=PO.includes(F.p)?F.p:'';F.p=$('fp').value;
  opts($('fo'),cfg.owners,'전체 담당자');$('fo').value=cfg.owners.includes(F.o)?F.o:'';F.o=$('fo').value;
  opts($('f-program'),progOptions());opts($('f-owner'),cfg.owners);opts($('f-source'),cfg.sources);
  const parts=people.filter(p=>p.role==='partner');
  $('f-partner_id').innerHTML='<option value="">없음</option>'+parts.map(p=>'<option value="'+esc(p.id)+'">'+esc((p.name||'')+(p.partner_kind?' · '+p.partner_kind:''))+'</option>').join('');
}

/* ---------- 화면 ---------- */
function setTab(t){if(!TABS.includes(t))t='dash';if(t==='perm'&&!(me&&me.role==='owner'))t='dash';if(t==='fin'&&level!=='finance')t='dash';tab=t;saveF();
  for(const b of R().querySelectorAll('.iv-tabs [data-t]'))b.classList.toggle('on',b.dataset.t===t);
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
  if(tab==='docs')return renderDocs(list);
  if(tab==='perm')return renderPerm();
  if(tab==='dash')return renderDash();
  if(tab==='prog')return renderProg();
  if(tab==='work')return renderWork();
  if(tab==='fin')return renderFin();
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
  const head='<tr><th>학생</th>'+DOCS.map(([k,n])=>{const rel=rows.filter(s=>docOf(s,k)!=='na');return '<th>'+esc(n)+'<small>'+rel.filter(s=>docOf(s,k)==='done').length+' / '+rel.length+' 완료</small></th>'}).join('')+'<th>진행률</th><th>대행</th></tr>';
  if(!rows.length){$('dTable').innerHTML=head+'<tr><td colspan="'+(DOCS.length+3)+'" class="nm"><span>'+(F.all?'해당하는 학생이 없습니다.':'계약금 입금 이후 단계의 학생이 여기에 나옵니다. 상담 중인 학생까지 보려면 위 체크박스를 켜 주세요.')+'</span></td></tr>';return}
  const agTxt=s=>{const a=AG.filter(([k])=>s.agency&&s.agency[k]);return a.length?esc(a.map(x=>x[1]).join('·'))+'<br><span style="font-size:.75rem;color:var(--muted)">'+won(agFee(a.length))+'</span>':'<span style="color:var(--muted);font-size:.75rem">개별</span>'};
  $('dTable').innerHTML=head+rows.map(s=>{const [d,t]=docProg(s);return '<tr><td class="nm"><b>'+esc(s.name)+'</b><span>'+esc([s.program,SN[s.stage]].filter(Boolean).join(' · '))+'</span></td>'+
    DOCS.map(([k,n])=>{const v=docOf(s,k);return '<td class="nw"><button type="button" class="iv-chip iv-cell '+DS[v][1]+'" data-id="'+esc(s.id)+'" data-k="'+k+'" aria-label="'+esc(s.name+' '+n+': '+DS[v][0])+'">'+esc(DS[v][0])+'</button></td>'}).join('')+
    '<td class="nw">'+d+' / '+t+'<div class="iv-bar2" role="img" aria-label="'+d+'/'+t+' 완료"><i style="width:'+(t?Math.round(d/t*100):0)+'%"></i></div></td><td class="nw">'+agTxt(s)+'</td></tr>'}).join('');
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
  if(!keepForm){for(const k of FIELDS){const el=$('f-'+k);if(el)el.value=d[k]??''}for(const [k] of DOCS)$('d-'+k).value=docOf(d,k);for(const [k] of AG)$('ag-'+k).checked=!!(d.agency&&d.agency[k]);showAgFee()}
  $('dTitle').textContent=s?s.name:'새 상담 등록';$('dChip').textContent=SN[d.stage]||'';
  $('del').classList.toggle('iv-hide',!s);$('logWrap').classList.toggle('iv-hide',!s);$('confirm').classList.add('iv-hide');
  renderLog(s);$('drawer').classList.add('open');$('drawer').setAttribute('aria-hidden','false');$('shade').classList.add('on');render();
  if(isNew&&!keepForm)setTimeout(()=>$('f-name').focus(),60);
}
function closeDrawer(silent){const d=$('drawer');if(!d)return;d.classList.remove('open');d.setAttribute('aria-hidden','true');$('shade').classList.remove('on');selId=null;isNew=false;if(!silent)render()}
function renderLog(s){const log=(s&&Array.isArray(s.log))?[...s.log].reverse():[];
  $('log').innerHTML=log.length?log.map(l=>'<li><small>'+esc(names[l.by]||'팀원')+' · '+esc(fmt(l.at))+'</small>'+esc(l.text)+'</li>').join(''):'<li><small>아직 기록이 없습니다</small></li>'}
function readForm(){const o={};for(const k of FIELDS){const el=$('f-'+k);if(el)o[k]=el.value.trim()||null}o.name=o.name||'';o.stage=o.stage||'inquiry';o.region=o.region||'KR';
  o.docs={};for(const [k] of DOCS)o.docs[k]=$('d-'+k).value;o.agency={};for(const [k] of AG)o.agency[k]=$('ag-'+k).checked;return o}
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

/* ---------- 공용: 프로그램 목록·편집창 ---------- */
function progOptions(){const t=programs.filter(p=>p.status!=='종료').map(p=>p.title);return [...new Set([...t,...cfg.programs])]}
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
    return '<div class="iv-tlrow"><button type="button" class="iv-tllab" data-prog="'+esc(p.id)+'"><b>'+esc(p.title)+'</b><span>'+esc(p.status)+' · 등록 '+regCount(p.title)+(p.capacity?'/'+p.capacity:'')+'</span></button><div class="iv-tltrack"><i class="iv-today" style="left:'+todayPos+'%"></i><span class="iv-tlbar '+(p.kind==='seminar'?'sem':'')+'" style="left:'+l+'%;width:'+Math.max(1.5,r-l)+'%">'+esc(dshort(p.start_date))+(p.end_date?' – '+esc(dshort(p.end_date)):'')+'</span></div></div>'}).join('')+'</div>'
    :'<p class="iv-muted">앞으로 5개월 안의 캠프·세미나가 없습니다. ‘캠프·세미나’ 탭에서 차수를 등록하면 여기에 나옵니다.</p>';
  // 다가오는 마감
  const items=[];
  for(const s of students)if(s.next_date&&s.next_date<=soon&&!['done','hold'].includes(s.stage))items.push({d:s.next_date,t:s.name+' — '+(s.next||'후속 연락'),sub:(s.owner||'')+' · '+SN[s.stage],late:s.next_date<T,act:'s:'+s.id});
  for(const k of tasks)if(k.due&&k.due<=soon&&k.status!=='done')items.push({d:k.due,t:k.title,sub:(k.owner||'')+' · 업무',late:k.due<T,act:'t:'+k.id});
  for(const p of programs)if(p.start_date&&p.start_date>=T&&p.start_date<=new Date(Date.now()+60*864e5).toISOString().slice(0,10))items.push({d:p.start_date,t:p.title+' 시작',sub:'캠프·세미나 · '+p.status,late:false,act:'p:'+p.id});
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
  const actHtml=acts.length?acts.slice(0,8).map(a=>'<button type="button" class="iv-act" data-act="s:'+esc(a.id)+'"><b>'+esc(names[a.by]||'팀원')+'</b> · '+esc(a.name)+' — '+esc(String(a.text).split('\n')[0].slice(0,80))+'<small>'+esc(fmt(a.at))+'</small></button>').join(''):'<p class="iv-muted">아직 활동이 없습니다.</p>';
  $('dashV').innerHTML='<div class="iv-panel"><h3>캠프·세미나 타임라인</h3>'+tlHtml+'</div><div class="iv-grid2"><div class="iv-panel"><h3>다가오는 마감 (2주)</h3>'+dlHtml+'</div><div class="iv-panel"><h3>팀 진행상황</h3>'+teamHtml+'</div></div><div class="iv-panel"><h3>최근 활동</h3>'+actHtml+'</div>';
}
function onDashClick(e){const b=e.target.closest('[data-act],[data-prog]');if(!b)return;
  const a=b.dataset.act||('p:'+b.dataset.prog);const [k,id]=a.split(':');
  if(k==='s'){setTab('board');openDrawer(id)}else if(k==='t'){const t=tasks.find(x=>x.id===id);if(t)editTask(t)}else if(k==='p'){progSel=id;setTab('prog')}}

/* ---------- 캠프·세미나 ---------- */
const PSTAT=['준비 중','모집 중','모집 마감','진행 중','종료'];
const pstCls=s=>({'모집 중':'c-amb','진행 중':'c-ok','모집 마감':'c-blu','종료':'c-mute'}[s]||'c-mute');
function renderProg(){
  const list=programs.filter(p=>p.kind===progKind);
  if(progSel&&!programs.find(p=>p.id===progSel))progSel=null;
  const cur=programs.find(p=>p.id===progSel)||list[0]||null;if(cur&&cur.kind!==progKind)progKind=cur.kind;
  const reg=t=>students.filter(s=>s.program===t&&[...DOC_STAGES,'done'].includes(s.stage));
  const left='<div class="iv-plist"><div class="iv-seg2"><button type="button" data-pk="camp" class="'+(progKind==='camp'?'on':'')+'">캠프·프로그램</button><button type="button" data-pk="seminar" class="'+(progKind==='seminar'?'on':'')+'">세미나·설명회</button></div>'+
    (list.length?list.map(p=>{const n=reg(p.title).length;return '<button type="button" class="iv-pcard'+(cur&&p.id===cur.id?' sel':'')+'" data-pid="'+esc(p.id)+'"><span class="iv-prow"><b>'+esc(p.title)+'</b><span class="iv-chip '+pstCls(p.status)+'">'+esc(p.status)+'</span></span><small>'+esc([p.start_date,p.end_date].filter(Boolean).map(dshort).join(' – ')||'날짜 미정')+'</small>'+
      (p.capacity?'<span class="iv-capb"><span>등록 '+n+' / 정원 '+p.capacity+'</span><span class="iv-bar2 wide"><i style="width:'+Math.min(100,Math.round(n/p.capacity*100))+'%"></i></span></span>':'<small>등록 '+n+'명</small>')+'</button>'}).join(''):'<p class="iv-muted">등록된 '+(progKind==='camp'?'캠프':'세미나')+'가 없습니다.</p>')+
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
      (cur.location?'<div><small>장소</small><b>'+esc(cur.location)+'</b></div>':'')+'</div>'+
      (cur.schedule?'<h4>일정</h4><p class="iv-pre">'+esc(cur.schedule)+'</p>':'')+(cur.notes?'<h4>메모 · 원가</h4><p class="iv-pre">'+esc(cur.notes)+'</p>':'')+'</div>'+
      '<div class="iv-grid2"><div class="iv-panel"><h3>준비 체크리스트</h3>'+(cl.length?cl.map((c,i)=>'<label class="iv-chk"><input type="checkbox" data-ci="'+i+'"'+(c.done?' checked':'')+'><span>'+esc(c.t)+'</span><small>'+esc(c.who||'')+'</small><button type="button" class="iv-x" data-cdel="'+i+'" aria-label="삭제">×</button></label>').join(''):'<p class="iv-muted">항목이 없습니다.</p>')+
      '<form id="iv-clAdd" class="iv-inline"><label for="iv-clT" style="position:absolute;left:-9999px">새 항목</label><input id="iv-clT" placeholder="예: 숙소 2인 1실 배정표"><label for="iv-clW" style="position:absolute;left:-9999px">담당</label><select id="iv-clW">'+ownerOpts().map(([v,l])=>'<option value="'+esc(v)+'">'+esc(l)+'</option>').join('')+'</select><button class="iv-ghost" type="submit">추가</button></form></div>'+
      '<div class="iv-panel"><h3>참가 학생 ('+(rs.length+inq.length)+')</h3>'+([...rs,...inq].length?[...rs,...inq].map(s=>'<button type="button" class="iv-act" data-act="s:'+esc(s.id)+'"><b>'+esc(s.name)+'</b> '+esc(s.grade||'')+' <span class="iv-chip c-camp">'+esc(SN[s.stage])+'</span> '+payChip(s.pay)+'</button>').join(''):'<p class="iv-muted">이 프로그램으로 등록된 학생이 없습니다.</p>')+'</div></div>';
  }
  $('progV').innerHTML='<div class="iv-split">'+left+'<div class="iv-pright">'+right+'</div></div>';
  progSel=cur?cur.id:null;
}
function editProg(p){
  const isNewP=!p;p=p||{kind:progKind,status:'준비 중'};
  editModal({title:isNewP?'새 '+(p.kind==='seminar'?'세미나':'차수'):'차수 수정',sub:'제목이 학생의 ‘프로그램’ 목록에 자동으로 들어갑니다.',values:p,
    fields:[{k:'title',label:'제목 *',full:true,ph:'예: 2027 겨울 스쿨링 2차'},{k:'kind',label:'구분',type:'select',opts:[['camp','캠프·프로그램'],['seminar','세미나·설명회']]},{k:'status',label:'상태',type:'select',opts:PSTAT},
      {k:'start_date',label:'시작일',type:'date'},{k:'end_date',label:'종료일',type:'date'},{k:'capacity',label:'정원',type:'number'},{k:'location',label:'장소',ph:'예: CCA · 2인 1실 아파트 / 유튜브 LIVE'},
      {k:'price_student',label:'학생 1인 (원)',type:'number'},{k:'price_guardian',label:'보호자 1인 (원)',type:'number'},
      {k:'schedule',label:'주차별 일정',type:'textarea',full:true,ph:'WEEK 1 입국·적응\nWEEK 2-3 스쿨링…'},{k:'notes',label:'메모 · 원가',type:'textarea',full:true,ph:'기본 프로그램비 $2,500 …'}],
    onSave:async v=>{if(!v.title){toast('제목을 입력해 주세요');return false}
      if(isNewP){let nid=null;const ok=await run(async()=>{const r=await sb.from('into_programs').insert(v).select('id').single();if(!r.error)nid=r.data.id;return r},'차수를 만들었습니다');if(ok){progSel=nid;progKind=v.kind}return ok}
      const old=p.title;const ok=await run(()=>sb.from('into_programs').update(v).eq('id',p.id),'저장했습니다');
      if(ok&&old&&v.title!==old){await run(()=>sb.from('into_students').update({program:v.title}).eq('program',old));}
      return ok},
    onDelete:isNewP?null:async()=>run(()=>sb.from('into_programs').delete().eq('id',p.id),'삭제했습니다')});
}
async function saveChecklist(p,cl){return run(()=>sb.from('into_programs').update({checklist:cl}).eq('id',p.id))}
async function onProgClick(e){
  const pk=e.target.closest('[data-pk]');if(pk){progKind=pk.dataset.pk;progSel=null;return renderProg()}
  const pc=e.target.closest('[data-pid]');if(pc){progSel=pc.dataset.pid;return renderProg()}
  if(e.target.closest('#iv-pNew'))return editProg(null);
  const cur=programs.find(p=>p.id===progSel);
  if(e.target.closest('#iv-pEdit')&&cur)return editProg(cur);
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
        return '<button type="button" class="iv-card'+(lt?' late':'')+'" data-tid="'+esc(t.id)+'"><span class="iv-cname" style="font-size:.9rem">'+esc(t.title)+'</span>'+(t.program?'<span class="iv-cprog">'+esc(t.program)+'</span>':'')+
        '<span class="iv-cfoot">'+(t.owner?'<span>'+esc(t.owner)+'</span>':'')+'<span class="iv-chip '+(t.region==='US'?'c-blu':'c-amb')+'">'+(t.region==='US'?'미국':'한국')+'</span>'+(t.due?'<span class="iv-chip '+(lt?'c-warn':'c-mute')+'">'+(lt?'지연 ':'')+esc(dshort(t.due))+'</span>':'')+'</span></button>'}).join(''):'<div class="iv-empty">없음</div>')+'</section>'}).join('')+'</div></div>';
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
    extra:(!isNewD&&d.url&&/^https:\/\//.test(d.url))?'<p style="margin-top:10px"><a href="'+esc(d.url)+'" target="_blank" rel="noopener" style="color:#e0a23a">링크 열기 ↗</a></p>':'',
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
const gross=n=>Math.round(Number(n||0)/0.967);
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
const fx=()=>{try{const v=Number(localStorage.getItem('aim_fx'));return v>0?v:1400}catch(e){return 1400}}; // @IM 매출 현황과 같은 환율
const conv=o=>Math.round(o.KRW+o.USD*fx());
const mw=o=>conv(o); // 정렬용
const mx=o=>ms(o)+(o.USD?'<span style="display:block;font-size:.72rem;font-weight:500;color:var(--muted);letter-spacing:0">≈ '+won(conv(o))+' 환산</span>':'');
const comCost=list=>list.filter(c=>c.status!=='제외').reduce((a,c)=>a+gross(c.net_amount),0);
function ledger(id){const ps=payments.filter(p=>p.student_id===id);const c=M(),r=M();
  for(const p of ps){if(p.kind==='charge')madd(c,p.currency,p.amount);else if(p.kind==='receipt')madd(r,p.currency,p.amount);else if(p.kind==='refund')madd(r,p.currency,-p.amount)}
  const due=mminus(c,r);return {c,r,due,dueP:{KRW:Math.max(0,due.KRW),USD:Math.max(0,due.USD)},ps}}
function renderFin(){
  if(level!=='finance'){$('finV').innerHTML='<div class="iv-hero"><b>재정 권한이 필요합니다</b></div>';return}
  const rows=students.filter(s=>[...DOC_STAGES,'done'].includes(s.stage)||payments.some(p=>p.student_id===s.id));
  const L=rows.map(s=>({s,...ledger(s.id)}));
  let tc=M(),tr=M(),td=M();for(const x of L){tc=mplus(tc,x.c);tr=mplus(tr,x.r);td=mplus(td,x.dueP)}
  const allR=students.reduce((a,s)=>mplus(a,ledger(s.id).r),M());
  const spent=expenses.reduce((a,x)=>madd(a,x.currency,x.amount),M());madd(spent,'KRW',comCost(comms));const profit=mminus(allR,spent);
  const hasUSD=payments.some(p=>cu(p.currency)==='USD')||expenses.some(x=>cu(x.currency)==='USD');
  const due=comms.filter(c=>c.status==='지급 예정'||c.status==='대기');const dueNet=due.reduce((a,c)=>a+Number(c.net_amount||0),0);
  const head='<div class="iv-stats"><div class="iv-stat"><b>'+mx(tc)+'</b><span>청구액</span></div><div class="iv-stat"><b>'+mx(tr)+'</b><span>입금 (환불 차감)</span></div><div class="iv-stat alert"><b>'+mx(td)+'</b><span>미수금</span></div><div class="iv-stat"><b>'+won(dueNet)+'</b><span>커미션 지급 예정·대기 (실수령) · 총비용 '+won(due.reduce((a,c)=>a+gross(c.net_amount),0))+'</span></div>'+
    '<div class="iv-stat"><b>'+mx(spent)+'</b><span>지출 + 커미션 비용</span></div><div class="iv-stat"><b style="color:'+((hasUSD?conv(profit)<0:mneg(profit))?'#ff8a7a':'#3fe3a0')+'">'+mx(profit)+'</b><span>순이익 (입금 − 지출 − 커미션)</span></div></div>'+
    (hasUSD?'<div class="iv-prow" style="margin:-4px 0 12px"><label class="iv-muted" style="display:inline-flex;align-items:center;gap:6px">환율 $1 = ₩<input type="number" id="iv-fx" min="1" step="any" value="'+fx()+'" style="width:96px;height:32px;padding:0 8px;border-radius:8px;border:1px solid var(--line2);background:var(--panel2);color:var(--ink)"></label><span class="iv-muted" style="font-size:.8rem">≈ 표시는 이 환율로 달러를 원화로 바꿔 더한 값입니다. @IM 매출 현황의 환율과 같은 값을 씁니다.</span></div>':'')+
    '<div class="iv-prow" style="margin-bottom:12px"><div class="iv-seg2"><button type="button" data-fm="pay" class="'+(finMode==='pay'?'on':'')+'">입금 · 미수</button><button type="button" data-fm="com" class="'+(finMode==='com'?'on':'')+'">파트너 커미션</button><button type="button" data-fm="exp" class="'+(finMode==='exp'?'on':'')+'">지출</button><button type="button" data-fm="prog" class="'+(finMode==='prog'?'on':'')+'">프로그램별 순이익</button></div>'+
    (finMode==='com'?'<button type="button" class="iv-btn" id="iv-cNew" style="margin-left:auto">+ 커미션 추가</button>':finMode==='exp'?'<button type="button" class="iv-btn" id="iv-xNew" style="margin-left:auto">+ 지출 기록</button>':finMode==='prog'?'<span class="iv-muted" style="margin-left:auto">학생의 ‘프로그램’과 지출의 ‘프로그램’ 이름으로 묶어 계산합니다.</span>':'<span class="iv-muted" style="margin-left:auto">학생 행의 ‘+ 기록’으로 청구·입금·환불을 남기세요.</span>')+'</div>';
  const curNote='<p class="iv-muted" style="margin-top:8px">원화(₩)와 달러($)는 따로 합산하고, 위 요약의 ‘≈ 환산’은 설정한 환율로 합친 값입니다. 파트너 커미션은 원화만 기록합니다.</p>';
  if(finMode==='pay'){
    $('finV').innerHTML=head+'<div class="iv-tbox"><table class="iv-dt"><thead><tr><th>학생</th><th>프로그램</th><th style="text-align:right">청구</th><th style="text-align:right">입금</th><th style="text-align:right">미수</th><th>최근 기록</th><th></th></tr></thead><tbody>'+
      (L.length?L.sort((a,b)=>mw(b.due)-mw(a.due)).map(x=>{const last=x.ps[x.ps.length-1];return '<tr><td class="nm"><b>'+esc(x.s.name)+'</b><span>'+esc(SN[x.s.stage])+'</span></td><td>'+esc(x.s.program||'')+'</td><td class="nw" style="text-align:right">'+ms(x.c)+'</td><td class="nw" style="text-align:right">'+ms(x.r)+'</td><td class="nw" style="text-align:right;'+(mpos(x.due)?'color:#ff8a7a;font-weight:700':'')+'">'+ms(x.due)+'</td><td><span class="iv-muted">'+(last?esc(dshort(last.paid_at||'')+' '+({charge:'청구',receipt:'입금',refund:'환불'}[last.kind])+' '+mf(last.amount,last.currency)+(last.label?' · '+last.label:'')):'-')+'</span></td><td class="nw"><button type="button" class="iv-ghost" data-pay="'+esc(x.s.id)+'" style="height:32px">+ 기록</button></td></tr>'}).join('')
        :'<tr><td colspan="7"><span class="iv-muted">계약금 입금 이후 단계의 학생이 여기에 나옵니다.</span></td></tr>')+'</tbody></table></div>'+curNote;
  }else if(finMode==='exp'){
    $('finV').innerHTML=head+(expErr?'<p class="iv-muted" style="color:#ff8a7a;margin-bottom:8px">지출 표가 아직 없습니다 (DB 업데이트 42_into_expenses.sql 적용 필요).</p>':'')+
      '<div class="iv-tbox"><table class="iv-dt"><thead><tr><th>날짜</th><th>분류</th><th>프로그램</th><th>거래처 · 학생</th><th style="text-align:right">금액</th><th>메모</th></tr></thead><tbody>'+
      (expenses.length?expenses.map(x=>'<tr><td class="nw">'+esc(dshort(x.paid_at||''))+'</td><td><button type="button" class="iv-linkb" data-xid="'+esc(x.id)+'"><span class="iv-chip c-blu">'+esc(x.category)+'</span></button></td><td>'+esc(x.program||'공통')+'</td><td>'+esc([x.vendor,sName(x.student_id)].filter(Boolean).join(' · ')||'-')+'</td><td class="nw" style="text-align:right"><b>'+mf(x.amount,x.currency)+'</b></td><td><span class="iv-muted">'+esc(x.memo||'')+'</span></td></tr>').join('')
        :'<tr><td colspan="6"><span class="iv-muted">기록된 지출이 없습니다. 학교·프로그램비, 항공, 숙소 같은 비용을 ‘+ 지출 기록’으로 남기세요.</span></td></tr>')+'</tbody></table></div>'+
      '<p class="iv-muted" style="margin-top:8px">파트너 커미션은 ‘파트너 커미션’ 탭 기록이 비용으로 자동 반영되니 여기 다시 넣지 마세요. 프로그램을 비우면 공통 비용으로 잡힙니다. 미국 현지에서 쓴 비용은 통화를 $로 고르세요.</p>';
  }else if(finMode==='prog'){
    const P={};const g=k=>P[k]||(P[k]={n:0,c:M(),r:M(),due:M(),x:M(),cm:M()});
    for(const s of students){const lg=ledger(s.id);if(!lg.ps.length&&![...DOC_STAGES,'done'].includes(s.stage))continue;const o=g(s.program||'(프로그램 없음)');o.n++;o.c=mplus(o.c,lg.c);o.r=mplus(o.r,lg.r);o.due=mplus(o.due,lg.dueP)}
    for(const x of expenses)madd(g(x.program||'공통 비용').x,x.currency,x.amount);
    for(const c of comms){if(c.status==='제외')continue;const s=students.find(k=>k.id===c.student_id);madd(g(s?(s.program||'(프로그램 없음)'):'공통 비용').cm,'KRW',gross(c.net_amount))}
    const keys=Object.keys(P).sort((a,b)=>(a==='공통 비용')-(b==='공통 비용')||a.localeCompare(b));
    const tot={n:0,c:M(),r:M(),due:M(),x:M(),cm:M()};for(const k of keys){const o=P[k];tot.n+=o.n;for(const f of ['c','r','due','x','cm'])tot[f]=mplus(tot[f],o[f])}
    const pctOf=(net,r)=>{const p=[];for(const [c,sym] of [['KRW','₩'],['USD','$']])if(r[c]>0)p.push((r.KRW>0&&r.USD>0?sym+' ':'')+Math.round(net[c]/r[c]*100)+'%');if(r.KRW>0&&r.USD>0&&conv(r)>0)p.push('<span class="iv-muted" style="font-size:.75rem">환산 '+Math.round(conv(net)/conv(r)*100)+'%</span>');return p.join('<br>')||'-'};
    const row=(k,o,b)=>{const net=mminus(mminus(o.r,o.x),o.cm),exp=mminus(mminus(o.c,o.x),o.cm);const col=v=>(v.USD&&v.KRW?conv(v)<0:mneg(v))?'color:#ff8a7a':'color:#3fe3a0';
      return '<tr'+(b?' style="font-weight:700"':'')+'><td class="nm"><b>'+esc(k)+'</b>'+(k!=='공통 비용'&&o.n?'<span>학생 '+o.n+'명</span>':'')+'</td><td class="nw" style="text-align:right">'+ms(o.c)+'</td><td class="nw" style="text-align:right">'+ms(o.r)+'</td><td class="nw" style="text-align:right">'+ms(o.due)+'</td><td class="nw" style="text-align:right">'+ms(o.x)+'</td><td class="nw" style="text-align:right">'+ms(o.cm)+'</td>'+
        '<td class="nw" style="text-align:right;'+col(net)+'"><b>'+mx(net)+'</b></td><td class="nw" style="text-align:right">'+pctOf(net,o.r)+'</td><td class="nw" style="text-align:right;'+col(exp)+'">'+mx(exp)+'</td></tr>'};
    $('finV').innerHTML=head+(expErr?'<p class="iv-muted" style="color:#ff8a7a;margin-bottom:8px">지출 표가 아직 없어 지출 0원으로 계산했습니다 (42_into_expenses.sql 적용 필요).</p>':'')+
      '<div class="iv-tbox"><table class="iv-dt"><thead><tr><th>프로그램</th><th style="text-align:right">청구</th><th style="text-align:right">입금</th><th style="text-align:right">미수</th><th style="text-align:right">지출</th><th style="text-align:right">커미션 비용</th><th style="text-align:right">순이익</th><th style="text-align:right">이익률</th><th style="text-align:right">예상 순이익</th></tr></thead><tbody>'+
      (keys.length?keys.map(k=>row(k,P[k])).join('')+(keys.length>1?row('합계',tot,true):''):'<tr><td colspan="9"><span class="iv-muted">아직 정산 데이터가 없습니다.</span></td></tr>')+'</tbody></table></div>'+
      '<p class="iv-muted" style="margin-top:8px">순이익 = 입금(환불 차감) − 지출 − 커미션 비용(원천세 포함, ‘제외’ 빼고). 예상 순이익은 입금 대신 청구액으로 계산한 값으로, 미수금이 다 들어왔을 때의 순이익입니다. 이익률은 입금 대비 순이익입니다. 원화와 달러는 따로 계산하고, 달러가 있으면 ‘≈ 환산’ 줄에 위 환율로 합친 값을 보여 줍니다.</p>';
  }else{
    const pn=c=>c.partner_id?(names[c.partner_id]||'파트너'):(c.payee_name||'');
    $('finV').innerHTML=head+'<div class="iv-tbox"><table class="iv-dt"><thead><tr><th>지급 대상</th><th>학생</th><th style="text-align:right">실수령 보장</th><th style="text-align:right">원천세 3.3%</th><th style="text-align:right">총 지급 비용</th><th>지급일</th><th>상태</th></tr></thead><tbody>'+
      (comms.length?comms.slice().sort((a,b)=>String(a.due_date||'9').localeCompare(String(b.due_date||'9'))).map(c=>'<tr><td class="nm"><button type="button" class="iv-linkb" data-cid="'+esc(c.id)+'"><b>'+esc(pn(c))+'</b></button><span>'+esc(c.payee_kind||'')+'</span></td><td>'+esc(sName(c.student_id))+'</td><td class="nw" style="text-align:right">'+won(c.net_amount)+'</td><td class="nw" style="text-align:right">'+won(gross(c.net_amount)-Number(c.net_amount||0))+'</td><td class="nw" style="text-align:right"><b>'+won(gross(c.net_amount))+'</b></td><td class="nw">'+esc(c.paid_at?('지급 '+dshort(c.paid_at)):(c.due_date?('예정 '+dshort(c.due_date)):'-'))+'</td><td><span class="iv-chip '+({'지급 완료':'c-ok','지급 예정':'c-blu','제외':'c-mute'}[c.status]||'c-amb')+'">'+esc(c.status)+'</span></td></tr>').join('')
        :'<tr><td colspan="7"><span class="iv-muted">커미션이 없습니다. 파트너가 소개한 학생이 등록되면 ‘+ 커미션 추가’로 기록하세요.</span></td></tr>')+'</tbody></table></div><p class="iv-muted" style="margin-top:8px">원천세는 실수령액을 보장하도록 역산(실수령 ÷ 0.967)한 값입니다. 실제 신고 방식은 세무사 확인이 필요합니다. 파트너는 본인 커미션만 자기 화면에서 봅니다. 커미션은 원화(₩)로만 기록합니다.</p>';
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
function comModal(c){
  const isNewC=!c;c=c||{status:'대기'};
  const parts=people.filter(p=>p.role==='partner');
  editModal({title:isNewC?'커미션 추가':'커미션',sub:'금액은 파트너 실수령 보장액(원)입니다. 총 지급 비용은 원천세 3.3%를 더해 자동 계산됩니다.',values:c,
    fields:[{k:'student_id',label:'학생',type:'select',opts:studentOpts()},{k:'partner_id',label:'파트너 (계정)',type:'select',opts:[['','(계정 없음)'],...parts.map(p=>[p.id,(p.name||'')+(p.partner_kind?' · '+p.partner_kind:'')])]},
      {k:'payee_name',label:'지급 대상 (계정 없을 때)',ph:'예: 새봄어학원'},{k:'payee_kind',label:'구분',type:'select',opts:[['','-'],['B2C','개인 상담실장 (B2C)'],['B2B','학원 (B2B)']]},
      {k:'net_amount',label:'실수령 보장액 (원) *',type:'number'},{k:'status',label:'상태',type:'select',opts:['대기','지급 예정','지급 완료','제외']},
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
  if(e.target.closest('#iv-xNew')){if(expErr)return toast('지출 표가 아직 없습니다 (42_into_expenses.sql 적용 필요)');return expModal(null)}
  const xb=e.target.closest('[data-xid]');if(xb){const x=expenses.find(k=>k.id===xb.dataset.xid);if(x)return expModal(x)}
  const p=e.target.closest('[data-pay]');if(p)return payModal(p.dataset.pay);
  const c=e.target.closest('[data-cid]');if(c){const x=comms.find(k=>k.id===c.dataset.cid);if(x)comModal(x)}
}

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
  document.getElementById('iv-tfin').classList.toggle('iv-hide',level!=='finance');
  setTab(tab);
  await reload();
}
function hide(){closeDrawer(true)}
window.INTO={init,show,hide,canUse:()=>!!level&&level!=='partner',count:()=>students.filter(s=>!['done','hold'].includes(s.stage)).length};
})();
