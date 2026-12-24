/* 분배·송금 — 인투유학 담당자(into.html)와 우리 재정(admin 캠프 매출·정산 › 분배·송금)이 같은 화면을 씀
   LEDGER.mount(el, {sb, title?, onOpen?(studentId), onChange?()})
   · 학생별 분배: 받은 캠프비 · 소개 수수료 · 인투유학(금액·지급 완료) · 미국 송금 상태
   · 입금·송금 내역: 입금(학생 연결 → 학생 결제 자동 반영) / 미국 송금(아직 안 보낸 학생을 골라 묶어서 → 학생별 송금 완료 자동)
   · 통장에 있어야 할 돈 = 입금 − 미국 송금 − 한국 은행 수수료 − 학생 환불 − 지급한 소개 수수료 − 정산한 인투유학 수수료
   · 송금 건마다 증빙 서류: 해외송금 지출 내역서(인투유학) · Invoice · Receipt(IM America → 인투유학) */
(function(){
const CSS=`
.ldg{--ldg-line:#e4e8ef;--ldg-ink:#141c2b;--ldg-muted:#6b7487;--ldg-navy:#2C4C8C;--ldg-soft:#f6f8fb;--ldg-ok:#1f7a4d;--ldg-okbg:#e6f4ec;--ldg-amb:#8a5410;--ldg-ambbg:#fff4e3;color:var(--ldg-ink);font-size:.92rem}
.ldg *{box-sizing:border-box}
.ldg-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}
.ldg-head h2{margin:0;font-size:1.15rem}
.ldg-head p{margin:4px 0 0;color:var(--ldg-muted);font-size:.84rem}
.ldg-acts{display:flex;gap:8px;flex-wrap:wrap}
.ldg a.ldg-btn{text-decoration:none}
.ldg-btn{height:38px;padding:0 14px;border-radius:10px;border:1px solid var(--ldg-line);background:#fff;font:inherit;font-size:.86rem;font-weight:600;color:var(--ldg-ink);cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.ldg-btn.pri{background:var(--ldg-navy);border-color:var(--ldg-navy);color:#fff}
.ldg-btn.out{background:#fff7ec;border-color:#f1d9b6;color:var(--ldg-amb)}
.ldg-btn:disabled{opacity:.5;cursor:default}
.ldg-sum{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin-bottom:14px}
.ldg-sum div{background:#fff;border:1px solid var(--ldg-line);border-radius:14px;padding:12px 14px;min-width:0}
.ldg-sum small{display:block;color:var(--ldg-muted);font-size:.76rem;margin-bottom:4px}
.ldg-sum b{font-size:1.1rem;font-variant-numeric:tabular-nums;white-space:nowrap}
.ldg-sum .hot{background:#fff7ec;border-color:#f1d9b6}.ldg-sum .hot b{color:var(--ldg-amb)}
.ldg-sum .neg b{color:#c8412f}
.ldg-sum button.bank{background:#eef4ff;border:1px solid #c6d3ec;border-radius:14px;padding:12px 14px;min-width:0;text-align:left;font:inherit;color:inherit;cursor:pointer}
.ldg-sum button.bank b{color:#1d3566}.ldg-sum button.bank.neg b{color:#c8412f}.ldg-sum button.bank i{display:block;font-style:normal;font-size:.74rem;color:#2C4C8C;margin-top:2px;font-weight:600}
.ldg-sum button.bank:hover{border-color:#2C4C8C}
.ldg-bankbar{display:flex;align-items:center;gap:14px;width:100%;margin:0 0 14px;padding:12px 16px;background:#eef4ff;border:1px solid #c6d3ec;border-radius:14px;font:inherit;color:inherit;text-align:left;cursor:pointer}.ldg-bankbar:hover{border-color:#2C4C8C}
.ldg-bankbar .ic{flex:none;width:36px;height:36px;border-radius:10px;background:#2C4C8C;color:#fff;display:grid;place-items:center;font-weight:800}.ldg-bankbar .tx{flex:1;min-width:0}.ldg-bankbar small{display:block;color:var(--ldg-muted);font-size:.76rem}.ldg-bankbar b{font-size:1.2rem;color:#1d3566;font-variant-numeric:tabular-nums}.ldg-bankbar.neg b{color:#c8412f}.ldg-bankbar i{font-style:normal;font-size:.8rem;color:#2C4C8C;font-weight:600;white-space:nowrap}
@media(max-width:640px){.ldg-bankbar{flex-wrap:wrap}.ldg-bankbar i{width:100%}}
.ldg-bk{width:100%;border-collapse:collapse;font-size:.9rem;margin:6px 0 12px}.ldg-bk td{padding:7px 4px;border-bottom:1px solid var(--ldg-line)}.ldg-bk td.r{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.ldg-bk tr.t td{font-weight:800;border-top:2px solid var(--ldg-ink);border-bottom:0;font-size:1rem}.ldg-bk tr.m td{color:var(--ldg-muted);font-size:.84rem}.ldg-bk tr.w td{color:#8a5410}
.ldg-bk h4{margin:0}.ldg-bkh{font-size:.82rem;font-weight:700;color:var(--ldg-muted);margin:14px 0 2px}
.ldg-bkc{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:end;background:#f6f8fb;border-radius:12px;padding:12px;margin-top:6px}
.ldg-bkc .res{grid-column:1/-1;font-size:.9rem}.ldg-bkc .res b{font-variant-numeric:tabular-nums}
.ldg-sgw{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.ldg-sgw span{flex:1 1 180px;min-height:44px;border:1px dashed var(--ldg-line);border-radius:10px;display:flex;align-items:center;padding:4px 10px;background:#fff}.ldg-sgw img{max-height:40px;max-width:100%}.ldg-sgw i{color:var(--ldg-muted);font-style:normal;font-size:.84rem}
.ldg-docs{display:grid;gap:10px;margin:6px 0}.ldg-dc{border:1px solid var(--ldg-line);border-radius:14px;padding:12px 14px;display:flex;gap:12px;align-items:center}
.ldg-dc div{flex:1;min-width:0}.ldg-dc b{display:block}.ldg-dc small{display:block;color:var(--ldg-muted);font-size:.8rem;line-height:1.5}.ldg-dc .who{display:inline-block;font-size:.7rem;font-weight:700;border-radius:999px;padding:1px 8px;margin-bottom:3px;background:#e8eef9;color:#2C4C8C}.ldg-dc .who.kr{background:#fff4e3;color:#8a5410}
tr.pay td{background:#fbfbfd}.ldg-chip.pay{background:#eef1f6;color:#4a5568}
.ldg-tabs{display:inline-flex;gap:4px;padding:4px;border:1px solid var(--ldg-line);border-radius:12px;background:#fff;margin-bottom:10px}
.ldg-tabs button{height:34px;padding:0 14px;border:0;border-radius:9px;background:none;font:inherit;font-size:.86rem;font-weight:600;color:var(--ldg-muted);cursor:pointer}
.ldg-tabs button.on{background:var(--ldg-ink);color:#fff}
.ldg-filt{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px}
.ldg-filt select,.ldg-filt input{height:36px;border:1px solid var(--ldg-line);border-radius:9px;padding:0 10px;font:inherit;font-size:.86rem;background:#fff;color:var(--ldg-ink)}
.ldg-filt input{min-width:180px;flex:1 1 180px;max-width:280px}
.ldg-tw{background:#fff;border:1px solid var(--ldg-line);border-radius:14px;overflow:auto}
.ldg-t{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;min-width:920px}
.ldg-t th,.ldg-t td{padding:9px 10px;border-bottom:1px solid var(--ldg-line);text-align:left;white-space:nowrap;font-size:.86rem;vertical-align:middle}
.ldg-t thead th{background:var(--ldg-soft);color:var(--ldg-muted);font-weight:600;font-size:.78rem}
.ldg-t thead tr.grp th{text-align:center;color:var(--ldg-ink);font-size:.82rem}
.ldg-t .r{text-align:right}
.ldg-t .sep{border-left:2px solid var(--ldg-line)}
.ldg-t.click tbody tr{cursor:pointer}
.ldg-t.click tbody tr:hover{background:#fafbfd}
.ldg-t tr.out td.sep,.ldg-t tr.out td.sep~td{background:#fffaf2}
.ldg-t td small{color:var(--ldg-muted);font-size:.76rem;margin-left:6px}
.ldg-t td .sub{display:block;color:var(--ldg-muted);font-size:.76rem;margin-top:2px}
.ldg-t tfoot td{font-weight:700;background:var(--ldg-soft);border-bottom:0}
.ldg-t .neg{color:#c8412f}
.ldg-t tr.gh td{background:var(--ldg-soft);font-weight:700;font-size:.8rem;color:var(--ldg-muted)}
.ldg-tag{display:inline-block;font-size:.7rem;font-weight:600;border-radius:999px;padding:1px 7px;margin-left:6px;background:#e8eef9;color:var(--ldg-navy)}
.ldg-tag.no{background:#f2f4f7;color:var(--ldg-muted)}
.ldg-amt{display:inline-flex;align-items:center;gap:6px;justify-content:flex-end}
.ldg-amt input{width:110px;height:32px;border:1px solid #d6dce6;border-radius:8px;padding:0 8px;font:inherit;font-size:.86rem;text-align:right;font-variant-numeric:tabular-nums;background:#fff}
.ldg-st{height:28px;padding:0 10px;border-radius:999px;border:1px solid transparent;font:inherit;font-size:.74rem;font-weight:700;cursor:pointer;white-space:nowrap}
.ldg-st.ok{background:var(--ldg-okbg);color:var(--ldg-ok)}
.ldg-st.wait{background:#fff;border-color:#e5c89c;color:var(--ldg-amb)}
.ldg-st.none{background:#f2f4f7;color:var(--ldg-muted);cursor:default}
.ldg-chip{display:inline-block;height:24px;line-height:24px;padding:0 9px;border-radius:999px;font-size:.74rem;font-weight:700;white-space:nowrap}
.ldg-chip.ok{background:var(--ldg-okbg);color:var(--ldg-ok)}.ldg-chip.wait{background:var(--ldg-ambbg);color:var(--ldg-amb)}
.ldg-open{height:30px;padding:0 10px;border-radius:8px;border:1px solid var(--ldg-line);background:#fff;font:inherit;font-size:.8rem;cursor:pointer}
.ldg-empty{padding:28px;text-align:center;color:var(--ldg-muted)}
.ldg-chip.sent{background:#e8eef9;color:var(--ldg-navy)}
.ldg-chip.sw{background:#efe8fa;color:#6a4fc0}.ldg-chip.rf{background:#fdeceb;color:#c8412f}
.ldg-t tr.swap td{background:#f8f5fd;font-size:.84rem}.ldg-t tr.swap td small{color:var(--ldg-muted)}
.ldg-c.swap{background:#f8f5fd;border-color:#e4dbf5}
.ldg-ar ul li.pool{color:#6a4fc0}
.ldg-pool{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:12px;padding:12px 14px;border-radius:14px;background:#f8f5fd;border:1px solid #e4dbf5;font-size:.86rem;color:#4a3a78}
.ldg-pool span{flex:1 1 300px}.ldg-pool .ldg-btn{margin-left:auto}
.ldg-steps{counter-reset:st;display:flex;flex-direction:column;gap:14px}
.ldg-step{border:1px solid var(--ldg-line);border-radius:14px;padding:12px 14px}
.ldg-step>h4{margin:0 0 10px;font-size:.92rem;display:flex;align-items:center;gap:8px}
.ldg-step>h4:before{counter-increment:st;content:counter(st);width:22px;height:22px;border-radius:50%;background:var(--ldg-navy);color:#fff;font-size:.76rem;display:grid;place-items:center;flex:0 0 auto}
.ldg-srcs{display:flex;flex-direction:column;gap:6px}
.ldg-srcs label{display:flex;align-items:center;gap:10px;padding:9px 12px;border:1px solid var(--ldg-line);border-radius:10px;cursor:pointer;font-size:.88rem}
.ldg-srcs label.on{border-color:var(--ldg-navy);background:#f1f5fc}
.ldg-srcs label span{flex:1}.ldg-srcs label b{font-variant-numeric:tabular-nums}
.ldg-bal3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:10px}
.ldg-bal3 div{background:var(--ldg-soft);border-radius:10px;padding:8px 10px;font-size:.78rem;color:var(--ldg-muted)}.ldg-bal3 b{display:block;font-size:1rem;color:var(--ldg-ink);font-variant-numeric:tabular-nums}
.ldg-bal3 .pl b{color:#6a4fc0}.ldg-bal3 .bad b{color:#c8412f}
.ldg-doc{font-size:.9rem}.ldg-doc table{width:100%;border-collapse:collapse;margin:8px 0}.ldg-doc th,.ldg-doc td{border-bottom:1px solid var(--ldg-line);padding:7px 6px;text-align:left;font-size:.86rem}.ldg-doc th{color:var(--ldg-muted);font-weight:600;width:34%}
.ldg-ref{font-family:ui-monospace,Menlo,monospace;font-size:.78rem;font-weight:700;color:var(--ldg-navy)}
.ldg-tabs b.cnt{display:inline-grid;place-items:center;min-width:18px;height:18px;padding:0 5px;margin-left:6px;border-radius:999px;background:#c8412f;color:#fff;font-size:.7rem}
.ldg-arr{display:flex;flex-direction:column;gap:10px}
.ldg-ar{background:#fff;border:1px solid var(--ldg-line);border-radius:14px;padding:14px 16px;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:6px 16px}
.ldg-ar.wait{border-color:#f1d9b6;box-shadow:inset 3px 0 0 #e0a64a}
.ldg-ar.done{box-shadow:inset 3px 0 0 #2a9d63}
.ldg-ar .t{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
.ldg-ar .t .ldg-ref{font-size:.95rem}
.ldg-ar .m{color:var(--ldg-muted);font-size:.82rem}
.ldg-ar .amt{text-align:right;font-weight:700;font-size:1.05rem;font-variant-numeric:tabular-nums}
.ldg-ar .amt small{display:block;font-weight:400;color:var(--ldg-muted);font-size:.76rem}
.ldg-ar ul{grid-column:1/-1;list-style:none;margin:4px 0 0;padding:8px 0 0;border-top:1px dashed var(--ldg-line);display:flex;flex-wrap:wrap;gap:6px 16px;font-size:.84rem}
.ldg-ar ul li b{font-variant-numeric:tabular-nums}
.ldg-ar .acts{grid-column:1/-1;display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap}
.ldg-done{text-align:center;padding:8px 0}
.ldg-done .big{display:inline-flex;align-items:center;gap:10px;margin:10px 0 6px;padding:12px 18px;border-radius:12px;background:#f1f5fc;font-family:ui-monospace,Menlo,monospace;font-size:1.5rem;font-weight:800;color:var(--ldg-navy);letter-spacing:.02em}
.ldg-copy{height:32px;padding:0 12px;border-radius:8px;border:1px solid var(--ldg-line);background:#fff;font:inherit;font-size:.8rem;font-weight:600;cursor:pointer}
.ldg-rsel{display:inline-flex;align-items:center;gap:8px;cursor:pointer;justify-content:flex-end}
.ldg-rsel input,.ldg-t th input{width:18px;height:18px;margin:0;accent-color:var(--ldg-navy);cursor:pointer}
.ldg-t tr.sel td{background:#f1f5fc}
.ldg-selbar{position:sticky;bottom:12px;z-index:20;display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:12px;padding:12px 14px;border-radius:14px;background:var(--ldg-ink);color:#fff;box-shadow:0 12px 30px rgba(16,24,40,.25)}
.ldg-selbar span{font-size:.88rem}.ldg-selbar b{font-size:1.1rem;font-variant-numeric:tabular-nums;margin-left:4px}
.ldg-selbar .go{margin-left:auto;height:38px;padding:0 16px;border-radius:10px;border:0;background:#fff;color:var(--ldg-ink);font:inherit;font-weight:700;cursor:pointer}
.ldg-selbar .x{height:38px;padding:0 12px;border-radius:10px;border:1px solid rgba(255,255,255,.3);background:none;color:#fff;font:inherit;font-size:.84rem;cursor:pointer}
.ldg-note{color:var(--ldg-muted);font-size:.8rem;margin-top:8px}
.ldg-cards{display:none}
.ldg-modal{position:fixed;inset:0;background:rgba(16,24,40,.42);display:none;align-items:flex-start;justify-content:center;z-index:200;padding:40px 16px;overflow:auto}
.ldg-modal.on{display:flex}
.ldg-box{background:#fff;border-radius:18px;width:min(560px,100%);padding:20px 20px 18px;box-shadow:0 24px 60px rgba(16,24,40,.25);color:var(--ldg-ink)}
.ldg-box.wide{width:min(680px,100%)}
.ldg-box h3{margin:0 0 4px;font-size:1.05rem}
.ldg-box .sub{color:var(--ldg-muted);font-size:.82rem;margin:0 0 14px}
.ldg-g{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ldg-f{display:flex;flex-direction:column;gap:5px;font-size:.8rem;color:var(--ldg-muted);min-width:0}
.ldg-f.full{grid-column:1/-1}
.ldg-f input,.ldg-f select,.ldg-f textarea{height:40px;border:1px solid #d6dce6;border-radius:9px;padding:0 10px;font:inherit;font-size:16px;color:var(--ldg-ink);background:#fff;width:100%}
.ldg-f textarea{height:60px;padding:8px 10px;resize:vertical}
.ldg-f .hint{font-size:.76rem;color:var(--ldg-muted)}
.ldg-f .hint.ok{color:var(--ldg-ok)}
.ldg-pick{border:1px solid var(--ldg-line);border-radius:12px;max-height:330px;overflow:auto;margin-bottom:12px}
.ldg-pick .ph{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:var(--ldg-soft);font-size:.78rem;font-weight:700;color:var(--ldg-muted);position:sticky;top:0}
.ldg-pick .ph button{border:0;background:none;color:var(--ldg-navy);font:inherit;font-size:.78rem;font-weight:700;cursor:pointer}
.ldg-pick label{display:grid;grid-template-columns:22px 1fr auto;align-items:center;gap:10px;padding:10px 12px;border-top:1px solid var(--ldg-line);cursor:pointer}
.ldg-pick label:hover{background:#fafbfd}
.ldg-pick label.on{background:#f1f5fc}
.ldg-pick input[type=checkbox]{width:18px;height:18px;margin:0;accent-color:var(--ldg-navy)}
.ldg-pick .nm b{font-weight:600}.ldg-pick .nm small{display:block;color:var(--ldg-muted);font-size:.76rem}
.ldg-pick .am{font-weight:700;font-variant-numeric:tabular-nums;text-align:right}
.ldg-pick .am small{display:block;font-weight:400;color:var(--ldg-muted);font-size:.72rem}
.ldg-pick .am input{width:118px;height:34px;border:1px solid #d6dce6;border-radius:8px;padding:0 8px;font:inherit;font-size:.9rem;font-weight:700;text-align:right;font-variant-numeric:tabular-nums;background:#fff}
.ldg-pick label:not(.on) .am input{color:var(--ldg-muted);font-weight:400}
.ldg-chk{display:flex;align-items:flex-start;gap:8px;font-size:.84rem;color:var(--ldg-ink);cursor:pointer;margin-top:2px}.ldg-chk input{width:18px;height:18px;margin:1px 0 0;accent-color:var(--ldg-navy)}
.ldg-total{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:12px 14px;border-radius:12px;background:#f1f5fc;margin-bottom:12px}
.ldg-total span{color:var(--ldg-muted);font-size:.84rem}.ldg-total b{font-size:1.3rem;color:var(--ldg-navy);font-variant-numeric:tabular-nums}
.ldg-foot{display:flex;gap:8px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap}
.ldg-foot .del{margin-right:auto;color:#c8412f}
.ldg-err{color:#c8412f;font-size:.84rem;margin-top:8px;min-height:1em}
@media(max-width:860px){ .ldg-sum{grid-template-columns:repeat(2,minmax(0,1fr))} }
@media(max-width:640px){
  .ldg-tw{display:none} .ldg-cards{display:flex;flex-direction:column;gap:8px}
  .ldg-c{background:#fff;border:1px solid var(--ldg-line);border-radius:14px;padding:12px 14px;display:grid;grid-template-columns:1fr auto;gap:4px 10px}
  .ldg-c.click{cursor:pointer}
  .ldg-c.out{background:#fffaf2;border-color:#f1d9b6}
  .ldg-c .k{font-size:.74rem;color:var(--ldg-muted)} .ldg-c .a{font-weight:700;text-align:right;font-variant-numeric:tabular-nums}
  .ldg-c .n{font-weight:600} .ldg-c .s{font-size:.78rem;color:var(--ldg-muted)} .ldg-c .bal{font-size:.76rem;color:var(--ldg-muted);text-align:right}
  .ldg-c .row{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:8px;border-top:1px dashed var(--ldg-line);padding-top:8px;margin-top:4px;font-size:.84rem}
  .ldg-c .row>span{color:var(--ldg-muted)}
  .ldg-c .row{flex-wrap:wrap} .ldg-c .row>span:first-child{flex:1 1 140px;min-width:0} .ldg-c .ldg-amt{margin-left:auto} .ldg-c .ldg-amt input{width:100px}
  .ldg-g{grid-template-columns:1fr} .ldg-filt input{max-width:none}
  .ldg-head .ldg-acts{width:100%} .ldg-head .ldg-acts .ldg-btn{flex:1 1 auto;justify-content:center}
  .ldg-tabs{display:flex} .ldg-tabs button{flex:1}
}`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const won=n=>(Number(n)||0).toLocaleString('ko-KR');
const wonS=n=>{const v=Number(n)||0;return v<0?'('+won(-v)+')':won(v)};
const md=d=>{if(!d)return '';const [,m,dd]=String(d).split('-');return Number(m)+'월 '+Number(dd)+'일'};
const mds=d=>{if(!d)return '';const [,m,dd]=String(d).split('-');return Number(m)+'.'+String(Number(dd)).padStart(2,'0')};
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const ITEMS=['계약금','잔금','캠프비','항공비','기타'];

function mount(el,o){
  if(!el)return; const sb=o.sb;
  if(!document.getElementById('ldg-css')){const st=document.createElement('style');st.id='ldg-css';st.textContent=CSS;document.head.appendChild(st)}
  const S={sel:new Set(),rows:[],stu:[],split:[],tab:(()=>{try{return localStorage.getItem('ldg-tab')||'split'}catch(e){return 'split'}})(),month:'',q:'',prog:o.program||''};
  el.innerHTML='<div class="ldg"><div class="ldg-empty">불러오는 중…</div></div>';
  const root=()=>el.querySelector('.ldg');

  async function load(){
    const [a,b,c,d]=await Promise.all([
      sb.from('into_ledger').select('*').order('date',{ascending:true}).order('created_at',{ascending:true}),
      sb.rpc('into_ledger_students'),sb.rpc('into_split'),
      (async()=>{try{return await sb.from('into_config').select('value').eq('key','docs').maybeSingle()}catch(_){return null}})()]);   // 회사 정보 못 읽어도 장부는 열리게
    S.cfg=docCfg(d&&!d.error&&d.data?d.data.value:null);
    if(a.error){root().innerHTML='<div class="ldg-empty">불러오지 못했어요: '+esc(a.error.message)+'</div>';return}
    S.rows=a.data||[];S.stu=(b&&!b.error&&b.data)||[];S.split=(c&&!c.error&&c.data)||[];draw();
    if(o.openRemit&&o.openRemit.length){const ids=o.openRemit.filter(id=>S.split.some(x=>x.id===id&&left(x)>0));o.openRemit=null;if(ids.length){ids.forEach(id=>S.sel.add(id));draw();outForm(null,S.sel)}}   // 학생 창에서 '미국 송금 기록 →'으로 왔을 때
  }
  const changed=async()=>{if(o.onChange)o.onChange();await load()};
  const stuOf=id=>S.stu.find(s=>s.id===id)||S.split.find(s=>s.id===id)||null;
  const nameOf=id=>{const s=stuOf(id);return s?s.name:'(학생)'};
  const left=x=>Math.max(0,Number(x.remit)-Number(x.remitted));   // 아직 미국에 안 보낸 돈
  const an=a=>a.student_id?((stuOf(a.student_id)||{}).name||a.name||'(학생)'):'미배정';   // 송금 몫 항목 이름
  const anFull=a=>a.student_id?an(a)+(a.from?' ← '+(a.from_name||'취소 학생')+' 대체':''):'미배정'+(a.from_name?' ('+a.from_name+' 취소분)':'');
  // 미국에 미리 가 있지만 아직 주인이 없는 돈 (취소 대체 후 남은 돈)
  const poolList=()=>{const L=[];for(const r of S.rows)if(r.kind==='out')(r.alloc||[]).forEach((a,i)=>{if(!a.student_id&&Number(a.amount)>0)L.push({r,i,a})});return L};
  const poolSum=()=>poolList().reduce((t,x)=>t+Number(x.a.amount),0);

  // 학생별 분배에서 ‘지급 완료’로 표시한 소개 수수료 · 인투유학 수수료 = 인투유학 통장에서 나간 돈 (지급일 기준, 같은 날·같은 소개처는 한 줄)
  function payEvents(){const g={};
    for(const x of S.split){
      if(x.has_ref&&x.ref_status==='지급 완료'&&Number(x.ref_fee)>0){const d=x.ref_paid_at||'',k='ref|'+d+'|'+(x.ref_name||'');(g[k]=g[k]||{kind:'refpay',date:d,payee:x.ref_name||'소개처',amount:0,who:[]});g[k].amount+=Number(x.ref_fee);g[k].who.push(x.name)}
      if(x.mk_status==='완료'&&Number(x.mk_fee)>0){const d=x.mk_paid_at||'',k='mk|'+d;(g[k]=g[k]||{kind:'mkpay',date:d,payee:'인투유학',amount:0,who:[]});g[k].amount+=Number(x.mk_fee);g[k].who.push(x.name)}}
    return Object.values(g).map((e,i)=>Object.assign(e,{id:'pay'+i,synthetic:true,date:e.date||today(),nodate:!e.date}));
  }
  // 장부 행 + 수수료 지급 → 날짜순, 누적 ‘통장에 있어야 할 돈’
  function calc(){
    const ev=S.rows.map((r,i)=>({r,i})).concat(payEvents().map((r,i)=>({r,i:1e6+i})));
    ev.sort((a,b)=>String(a.r.date).localeCompare(String(b.r.date))||a.i-b.i);
    let bal=0;
    return ev.map(({r})=>{const s=r.student_id?S.stu.find(x=>x.id===r.student_id):null;
      const refName=r.kind==='in'?(r.ref_name||(s&&s.referrer)||''):'';
      if(r.kind==='in')bal+=Number(r.amount);
      else if(r.kind==='refund'||r.kind==='refpay'||r.kind==='mkpay')bal-=Number(r.amount);
      else if(r.kind==='out')bal-=Number(r.amount)+Number(r.fee||0);
      return {r,s,refName,bal}});
  }
  const tot=all=>all.reduce((a,x)=>{const k=x.r.kind,v=Number(x.r.amount)||0;if(k==='in'){a.in+=v;if(!x.r.student_id)a.unl+=v}else if(k==='out'){a.out+=v;a.fee+=Number(x.r.fee||0)}else if(k==='refund')a.rf+=v;else if(k==='refpay')a.ref+=v;else if(k==='mkpay')a.mk+=v;return a},{in:0,out:0,fee:0,rf:0,ref:0,mk:0,unl:0});
  const cashOf=L=>L.in-L.out-L.fee-L.rf-L.ref-L.mk;
  // 아직 통장에서 안 나간 의무: 미국 보낼 돈 · 줄 소개 수수료 · 인투유학 몫(정산 전) — 전체 프로그램
  const owed=()=>({remit:S.split.reduce((a,x)=>a+left(x),0),ref:S.split.reduce((a,x)=>a+(x.has_ref&&x.ref_status==='대기'?Number(x.ref_fee):0),0),mk:S.split.reduce((a,x)=>a+(x.mk_status==='예정'?Number(x.mk_fee):0),0)});
  function draw(){
    const all=calc();
    const L=tot(all);
    const cash=cashOf(L), pool=poolSum();
    const SP=S.split.filter(x=>!S.prog||(x.program||'(프로그램 없음)')===S.prog);
    const remitDue=SP.reduce((a,x)=>a+left(x),0);
    const refDue=SP.reduce((a,x)=>a+(x.ref_status==='대기'?Number(x.ref_fee):0),0);
    const mkDue=SP.reduce((a,x)=>a+(x.mk_status==='예정'?Number(x.mk_fee):0),0);
    root().innerHTML=
      '<div class="ldg-head"><div><h2>'+esc(o.title||'분배 · 송금')+'</h2><p>캠프비에서 소개 수수료·인투유학을 빼고 미국본부로 보내요. 미국 송금은 아직 안 보낸 학생을 골라 한 번에 기록하면 돼요.</p></div>'+
      '<div class="ldg-acts"><button type="button" class="ldg-btn pri" data-new="in">+ 입금 기록</button><button type="button" class="ldg-btn out" data-new="out">+ 미국 송금</button><button type="button" class="ldg-btn" data-swap="">취소 대체 처리</button><button type="button" class="ldg-btn" data-csv>엑셀로 받기</button><button type="button" class="ldg-btn" data-print>인쇄</button><a class="ldg-btn" href="/camp/remit-guide.html" target="_blank" rel="noopener">사용 설명서</a></div></div>'+
      (o.hideSum?'<button type="button" class="ldg-bankbar'+(cash<0?' neg':'')+'" data-bank title="어떻게 계산했는지 보기"><span class="ic" aria-hidden="true">₩</span><span class="tx"><small>인투유학 통장에 있어야 할 돈 · 모든 프로그램 합계 (캠프 돈만)</small><b>'+wonS(cash)+'원</b></span><i>자세히 · 실제 잔액과 맞춰보기 →</i></button>':'<div class="ldg-sum"><div class="hot"><small>미국 송금 대기'+(S.prog?' · '+esc(S.prog):'')+'</small><b>'+won(remitDue)+'</b></div><div><small>소개 수수료 미지급</small><b>'+won(refDue)+'</b></div><div><small>인투유학 미지급</small><b>'+won(mkDue)+'</b></div><button type="button" class="bank'+(cash<0?' neg':'')+'" data-bank title="어떻게 계산했는지 보기"><small>인투유학 통장에 있어야 할 돈</small><b>'+wonS(cash)+'</b><i>자세히 · 잔액 맞춰보기 →</i></button></div>')+
      (pool>0?'<div class="ldg-pool"><span><b>미국에 미리 가 있는 돈 '+won(pool)+'원</b> — 취소한 학생 몫 중 아직 다른 학생에게 배정하지 않은 돈이에요. 다음 학생에게 배정하면 그만큼 덜 보내도 돼요.</span><button type="button" class="ldg-btn" data-swap="pool">학생에게 배정하기</button></div>':'')+
      '<div class="ldg-tabs" role="tablist"><button type="button" data-tab="split" class="'+(S.tab==='split'?'on':'')+'">학생별 분배</button><button type="button" data-tab="ledger" class="'+(S.tab==='ledger'?'on':'')+'">입금 · 송금 내역</button><button type="button" data-tab="arrive" class="'+(S.tab==='arrive'?'on':'')+'">미국 도착 확인'+(S.rows.filter(r=>r.kind==='out'&&!r.arrived_at).length?'<b class="cnt">'+S.rows.filter(r=>r.kind==='out'&&!r.arrived_at).length+'</b>':'')+'</button></div>'+
      (S.tab==='split'?splitHTML():S.tab==='arrive'?arriveHTML():ledgerHTML(all,L,cash))+
      '<div class="ldg-modal" data-modal></div>';
  }
  function splitHTML(){
    const progs=[...new Set(S.split.map(x=>x.program||'(프로그램 없음)'))];
    const q=S.q.trim().toLowerCase();
    const list=S.split.filter(x=>(!S.prog||(x.program||'(프로그램 없음)')===S.prog)&&(!q||[x.name,x.parent,x.ref_name].join(' ').toLowerCase().includes(q)));
    if(!S.split.length||(o.fixedProg&&!list.length&&!q))return '<div class="ldg-tw" style="display:block"><div class="ldg-empty">'+(S.prog?esc(S.prog)+'에 ':'')+'계약금이 들어온 학생이 아직 없어요.</div></div>';
    const amt=(x,k)=>{const f=k==='ref'?x.ref_fee:x.mk_fee,st=k==='ref'?x.ref_status:x.mk_status,pd=k==='ref'?x.ref_paid_at:x.mk_paid_at;
      if(k==='ref'&&!x.has_ref)return '<span class="ldg-tag no" style="margin:0">소개자 없음</span>';
      const ok=st==='지급 완료'||st==='완료',none=st==='없음'||st==='제외';
      return '<span class="ldg-amt"><input type="number" min="0" step="10000" inputmode="numeric" value="'+esc(Number(f)||0)+'" data-amt="'+k+'" data-sid="'+esc(x.id)+'" aria-label="'+(k==='ref'?'소개 수수료':'인투유학')+' 금액">'+
        (none?'<button type="button" class="ldg-st none" disabled>없음</button>':'<button type="button" class="ldg-st '+(ok?'ok':'wait')+'" data-paid="'+k+'" data-sid="'+esc(x.id)+'" data-on="'+(ok?1:0)+'">'+(ok?'지급 완료 '+mds(pd):'지급하기')+'</button>')+'</span>'};
    const ck=x=>left(x)>0?'<label class="ldg-rsel" title="미국 송금할 학생으로 선택"><input type="checkbox" data-rsel="'+esc(x.id)+'"'+(S.sel.has(x.id)?' checked':'')+' aria-label="'+esc(x.name)+' 미국 송금 선택"></label>':'';
    const rm=x=>{const l=left(x);const ref=x.remit_refs?'<span class="sub ldg-ref" style="text-align:right">'+esc(x.remit_refs)+'</span>':'';
      if(l<=0&&Number(x.remit)>0)return (x.remit_arrived?'<span class="ldg-chip ok">미국 도착'+(x.remit_usd?' $'+Number(x.remit_usd).toLocaleString('en-US',{maximumFractionDigits:2}):'')+'</span>':'<span class="ldg-chip sent">송금됨 '+mds(x.remit_paid_at)+'</span>')+ref;
      return (Number(x.remitted)>0?'<span class="ldg-chip wait">남은 '+won(l)+'</span>'+ref:Number(x.remit)>0?'<span class="ldg-chip wait">대기</span>':'')};
    let rows='',cards='';let cur=null;
    for(const x of list){const g=x.program||'(프로그램 없음)';
      if(g!==cur){cur=g;rows+='<tr class="gh"><td colspan="'+(o.onOpen?7:6)+'">'+esc(g)+'</td></tr>'}
      rows+='<tr class="'+(S.sel.has(x.id)?'sel':'')+'"><td><b>'+esc(x.name)+'</b>'+(x.parent?'<span class="sub">학부모 '+esc(x.parent)+'</span>':'')+'</td><td class="r">'+won(x.received)+'</td>'+
        '<td class="r">'+amt(x,'ref')+(x.has_ref&&x.ref_name?'<span class="sub" style="text-align:right">'+esc(x.ref_name)+'</span>':'')+'</td><td class="r">'+amt(x,'mk')+'</td>'+
        '<td class="r sep"><span class="ldg-rsel">'+ck(x)+'<b>'+won(x.remit)+'</b></span></td><td>'+rm(x)+'</td>'+(o.onOpen?'<td><button type="button" class="ldg-open" data-open="'+esc(x.id)+'">열기</button></td>':'')+'</tr>';
      cards+='<div class="ldg-c"><span class="n">'+esc(x.name)+'</span><span class="a">'+won(x.received)+'</span><span class="s">'+esc(g)+'</span><span class="bal">받은 캠프비</span>'+
        '<div class="row"><span>소개 수수료'+(x.has_ref&&x.ref_name?' · '+esc(x.ref_name):'')+'</span>'+amt(x,'ref')+'</div>'+
        '<div class="row"><span>인투유학</span>'+amt(x,'mk')+'</div>'+
        '<div class="row"><span>'+ck(x)+' 미국 송금 <b style="color:var(--ldg-ink)">'+won(x.remit)+'</b></span>'+rm(x)+'</div>'+(o.onOpen?'<div class="row"><span></span><button type="button" class="ldg-open" data-open="'+esc(x.id)+'">열기</button></div>':'')+'</div>'}
    return '<div class="ldg-filt">'+(o.fixedProg?'':'<select data-prog aria-label="프로그램"><option value="">전체 프로그램</option>'+progs.map(p=>'<option'+(p===S.prog?' selected':'')+'>'+esc(p)+'</option>').join('')+'</select>')+'<input data-q placeholder="학생·학부모·소개처 검색" value="'+esc(S.q)+'"></div>'+
      '<div class="ldg-tw"><table class="ldg-t" data-print-t><thead><tr><th>학생</th><th class="r">받은 캠프비</th><th class="r">소개 수수료</th><th class="r">인투유학</th><th class="r sep">'+(list.some(x=>left(x)>0)?'<label class="ldg-rsel" title="대기 중인 학생 모두 선택"><input type="checkbox" data-rselall'+(list.filter(x=>left(x)>0).every(x=>S.sel.has(x.id))?' checked':'')+' aria-label="송금 대기 모두 선택"> 미국 송금</label>':'미국 송금')+'</th><th></th>'+(o.onOpen?'<th></th>':'')+'</tr></thead><tbody>'+rows+'</tbody></table></div>'+
      '<div class="ldg-cards">'+cards+'</div>'+
      '<p class="ldg-note">미국 송금 = 받은 캠프비 − 소개 수수료 − 인투유학. 금액을 바꾸면 바로 저장돼요. 보낼 학생을 체크하고 아래 ‘미국 송금 기록’을 누르면 ‘송금 완료’로 바뀌어요.</p>'+
      (S.sel.size?(()=>{const sel=S.split.filter(x=>S.sel.has(x.id));const t=sel.reduce((a,x)=>a+left(x),0);
        return '<div class="ldg-selbar"><span>선택 '+sel.length+'명 · 보낼 금액<b>'+won(t)+'원</b></span><button type="button" class="x" data-rclear>선택 해제</button><button type="button" class="go" data-rsend>미국 송금 기록</button></div>'})():'');
  }
  // 미국 도착 확인: 인투유학이 보낸 송금 → 우리가 미국 통장에서 번호(INTO-MMDD-n)로 찾아 도착일·받은 달러 기록
  function arriveHTML(){
    const outs=S.rows.filter(r=>r.kind==='out').slice().sort((a,b)=>(!!a.arrived_at-!!b.arrived_at)||String(b.date).localeCompare(String(a.date)));
    if(!outs.length)return '<div class="ldg-tw" style="display:block"><div class="ldg-empty">아직 미국 송금 기록이 없어요.</div></div>';
    const fx=o.fx?Number(o.fx())||0:0;
    const days=d=>Math.max(0,Math.round((Date.now()-new Date(d+'T00:00:00'))/864e5));
    return '<div class="ldg-arr">'+outs.map(r=>{const al=r.alloc||[],arr=!!r.arrived_at,usd=Number(r.arrived_usd)||0;
      const rate=arr&&usd?Math.round(Number(r.amount)/usd*100)/100:0;
      return '<div class="ldg-ar '+(arr?'done':'wait')+'"><div><div class="t"><span class="ldg-ref">'+esc(r.ref_no||'')+'</span><button type="button" class="ldg-copy" data-copy="'+esc(r.ref_no||'')+'">번호 복사</button>'+
        (arr?'<span class="ldg-chip ok">도착 확인 '+mds(r.arrived_at)+'</span>':'<span class="ldg-chip wait">도착 대기 · '+days(r.date)+'일째</span>')+'</div>'+
        '<div class="m">'+md(r.date)+' 송금 · 한국 은행 수수료 '+won(r.fee||0)+'원'+(r.memo?' · '+esc(r.memo):'')+(arr&&r.arrive_memo?' · 도착 메모: '+esc(r.arrive_memo):'')+'</div></div>'+
        '<div class="amt">'+won(r.amount)+'원'+(arr?'<small>받은 금액 <b style="color:var(--ldg-ok)">$'+usd.toLocaleString('en-US')+'</b>'+(rate?' · 환율 '+rate.toLocaleString('ko-KR'):'')+'</small>':fx?'<small>예상 ≈ $'+Math.round(Number(r.amount)/fx).toLocaleString('en-US')+'</small>':'')+'</div>'+
        (al.length?'<ul>'+al.map(a=>'<li'+(a.student_id?'':' class="pool"')+'>'+esc(anFull(a))+' <b>'+won(a.amount)+'</b>'+(arr&&usd&&Number(r.amount)?' <span style="color:var(--ldg-ok)">≈ $'+(Math.round(usd*Number(a.amount)/Number(r.amount)*100)/100).toLocaleString('en-US')+'</span>':'')+'</li>').join('')+'</ul>':'<ul><li style="color:var(--ldg-muted)">학생 연결 없음</li></ul>')+
        '<div class="acts"><button type="button" class="ldg-btn" data-docs="'+esc(r.id)+'">증빙 서류</button>'+(o.canConfirm?(arr?'<button type="button" class="ldg-btn" data-unarr="'+esc(r.id)+'">확인 취소</button><button type="button" class="ldg-btn" data-arr="'+esc(r.id)+'">고치기</button>':'<button type="button" class="ldg-btn pri" data-arr="'+esc(r.id)+'">도착 확인</button>'):'')+'</div></div>'}).join('')+'</div>'+
      '<p class="ldg-note">인투유학은 해외송금 메모(받는 분께 메시지)에 송금 번호를 적어 보내요. 미국 통장 입금 내역에서 그 번호를 찾아 '+(o.canConfirm?'‘도착 확인’에 받은 달러를 적으면':'본사가 도착을 확인하면')+' 학생별 몫이 달러로 나뉘어요.</p>';
  }
  function arriveForm(r){
    const m=modal();const fx=o.fx?Number(o.fx())||0:0;const sug=r.arrived_usd!=null?r.arrived_usd:(fx?Math.round(Number(r.amount)/fx):'');
    m.innerHTML='<form class="ldg-box" data-form="arr"><h3>미국 도착 확인 · <span class="ldg-ref" style="font-size:1rem">'+esc(r.ref_no||'')+'</span></h3><p class="sub">'+md(r.date)+'에 보낸 '+won(r.amount)+'원이 미국 통장에 들어온 날과 받은 달러를 적어 주세요.</p>'+
      '<div class="ldg-g"><label class="ldg-f">도착일<input type="date" name="at" required value="'+esc(r.arrived_at||new Date().toISOString().slice(0,10))+'"></label>'+
      '<label class="ldg-f">받은 금액 ($)<input type="number" name="usd" min="0" step="0.01" required inputmode="decimal" value="'+esc(sug)+'"><span class="hint">'+(fx?'오늘 환율로 예상 $'+Math.round(Number(r.amount)/fx).toLocaleString('en-US'):'')+'</span></label>'+
      '<label class="ldg-f full">메모<input name="memo" maxlength="300" placeholder="예: Wells Fargo 12/24 입금" value="'+esc(r.arrive_memo||'')+'"></label></div>'+
      '<div class="ldg-err" data-err></div><div class="ldg-foot"><button type="button" class="ldg-btn" data-close>취소</button><button type="submit" class="ldg-btn pri">도착 확인</button></div></form>';
    m.classList.add('on');const f=m.querySelector('form');setTimeout(()=>f.usd.focus(),40);
    f.addEventListener('submit',async e=>{e.preventDefault();const usd=Number(f.usd.value);if(!f.at.value||!(usd>0)){f.querySelector('[data-err]').textContent='도착일과 받은 금액을 확인해 주세요.';return}
      const res=await sb.from('into_ledger').update({arrived_at:f.at.value,arrived_usd:usd,arrive_memo:f.memo.value.trim()||null}).eq('id',r.id);
      if(res.error){f.querySelector('[data-err]').textContent='저장하지 못했어요: '+res.error.message;return}
      m.classList.remove('on');await changed()});
  }
  function ledgerHTML(all,Lsum,cash){
    const months=[...new Set(all.map(x=>String(x.r.date).slice(0,7)))].sort().reverse();
    const q=S.q.trim().toLowerCase();
    const list=all.filter(x=>(!S.month||String(x.r.date).slice(0,7)===S.month)&&(!q||[x.r.payer,x.r.payee,(x.r.who||[]).join(' '),x.s&&x.s.name,x.s&&x.s.parent,x.refName,x.r.memo,...(x.r.alloc||[]).map(a=>nameOf(a.student_id))].join(' ').toLowerCase().includes(q)));
    const T=tot(list),due=list.length?list[list.length-1].bal:0;
    const who=x=>esc(x.r.payer||(x.s&&x.s.parent)||'')+(x.s?'<span class="ldg-tag">'+esc(x.s.name)+'</span>':'<span class="ldg-tag no">학생 미연결</span>');
    const allocTxt=r=>{const al=r.alloc||[];if(!al.length)return '';const n=al.filter(a=>a.student_id).length;return (n?n+'명 · ':'')+al.map(a=>anFull(a)+(al.length>1?' '+won(a.amount):'')).join(', ')};
    const balTd=x=>'<td class="r sep'+(x.bal<0?' neg':'')+'">'+wonS(x.bal)+'</td>';
    const payTxt=r=>(r.kind==='refpay'?'소개 수수료 · '+r.payee:'인투유학 수수료 정산')+' ('+r.who.join(', ')+')'+(r.nodate?' · 지급일 없음':'');
    const rowsH=list.map(x=>{const r=x.r,i=r.kind==='in';
      if(r.kind==='swap')return '<tr class="swap" data-id="'+esc(r.id)+'"><td colspan="10"><span class="ldg-chip sw">대체 처리</span> '+md(r.date)+' · <b>'+esc(r.meta&&r.meta.from_name?r.meta.from_name+' 취소분':'미국에 미리 가 있는 돈')+' '+won(r.amount)+'원</b> → '+esc((r.alloc||[]).map(a=>an(a)+' '+won(a.amount)).join(', '))+(r.meta&&r.meta.refs?' <span class="ldg-ref">'+esc(r.meta.refs.join(', '))+'</span>':'')+' <small>통장 돈은 안 움직여요</small></td></tr>';
      if(r.synthetic)return '<tr class="out pay" data-pay><td></td><td></td><td></td><td></td><td class="sep">'+md(r.date)+' <span class="ldg-chip pay">'+(r.kind==='refpay'?'소개 수수료':'인투유학')+'</span><span class="sub">'+esc(payTxt(r))+'</span></td><td></td><td class="r">'+won(r.amount)+'</td><td></td><td></td>'+balTd(x)+'</tr>';
      if(r.kind==='refund')return '<tr class="out refund" data-id="'+esc(r.id)+'"><td></td><td></td><td></td><td></td><td class="sep">'+md(r.date)+' <span class="ldg-chip rf">환불</span><span class="sub">'+esc(an(r)+(r.memo?' · '+r.memo:''))+'</span></td><td></td><td></td><td class="r">'+won(r.amount)+'</td><td></td>'+balTd(x)+'</tr>';
      return '<tr class="'+r.kind+'" data-id="'+esc(r.id)+'">'+
        '<td>'+(i?md(r.date):'')+'</td><td>'+(i?who(x)+(r.item?'<small>'+esc(r.item)+'</small>':''):'')+'</td><td class="r">'+(i?won(r.amount):'')+'</td><td>'+(i?esc(x.refName):'')+'</td>'+
        '<td class="sep">'+(i?'':md(r.date)+' <span class="ldg-ref">'+esc(r.ref_no||'')+'</span>'+(r.arrived_at?' <span class="ldg-chip ok">도착 '+mds(r.arrived_at)+'</span>':' <span class="ldg-chip wait">도착 대기</span>')+(allocTxt(r)?'<span class="sub">'+esc(allocTxt(r))+'</span>':''))+'</td><td class="r">'+(i?'':won(r.amount))+'</td><td></td><td></td><td class="r">'+(i?'':(Number(r.fee)?won(r.fee):'-'))+'</td>'+
        balTd(x)+'</tr>'}).join('');
    const cardsH=list.map(x=>{const r=x.r,i=r.kind==='in';
      if(r.kind==='swap')return '<div class="ldg-c click swap" data-id="'+esc(r.id)+'"><span class="k">'+md(r.date)+' · 대체 처리</span><span class="a">'+won(r.amount)+'</span><span class="n">'+esc(r.meta&&r.meta.from_name?r.meta.from_name+' 취소분':'미배정 돈')+' → '+esc((r.alloc||[]).map(a=>an(a)).join(', '))+'</span><span class="bal">통장 변동 없음</span></div>';
      if(r.synthetic)return '<div class="ldg-c out"><span class="k">'+md(r.date)+' · '+(r.kind==='refpay'?'소개 수수료 지급':'인투유학 수수료')+'</span><span class="a">−'+won(r.amount)+'</span><span class="n">'+esc(r.kind==='refpay'?r.payee:'인투유학 정산')+'</span><span class="bal">통장 '+wonS(x.bal)+'</span><span class="s">'+esc(r.who.join(', '))+'</span><span></span></div>';
      if(r.kind==='refund')return '<div class="ldg-c click out" data-id="'+esc(r.id)+'"><span class="k">'+md(r.date)+' · 환불</span><span class="a">−'+won(r.amount)+'</span><span class="n">'+esc(an(r))+'</span><span class="bal">통장 '+wonS(x.bal)+'</span></div>';
      return '<div class="ldg-c click '+r.kind+'" data-id="'+esc(r.id)+'"><span class="k">'+md(r.date)+' · '+(i?'입금':'미국 송금')+'</span><span class="a">'+(i?'+':'−')+won(r.amount)+'</span>'+
        '<span class="n">'+(i?(esc(r.payer||'')+(x.s?' · '+esc(x.s.name):'')):'미국본부')+'</span><span class="bal">통장 '+wonS(x.bal)+'</span>'+
        '<span class="s">'+(i?[r.item,x.refName&&('소개 '+x.refName)].filter(Boolean).map(esc).join(' · '):esc([allocTxt(r),Number(r.fee)?'한국 은행 수수료 '+won(r.fee):''].filter(Boolean).join(' · ')))+'</span><span></span></div>'}).join('');
    return '<div class="ldg-filt"><select data-month aria-label="기간"><option value="">전체 기간</option>'+months.map(m=>'<option value="'+m+'"'+(m===S.month?' selected':'')+'>'+m.replace('-','년 ')+'월</option>').join('')+'</select><input data-q placeholder="입금자·학생·소개처 검색" value="'+esc(S.q)+'"></div>'+
      (list.length?'<div class="ldg-tw"><table class="ldg-t click" data-print-t><thead><tr class="grp"><th colspan="4">입금</th><th colspan="5" class="sep">출금</th><th class="sep"></th></tr>'+
        '<tr><th>입금일자</th><th>입금자명</th><th class="r">입금액</th><th>소개처</th><th class="sep">출금일자</th><th class="r">미국본부</th><th class="r">수수료 지급</th><th class="r">학생 환불</th><th class="r">한국 은행 수수료</th><th class="r sep">통장 잔액 (장부)</th></tr></thead><tbody>'+rowsH+'</tbody>'+
        '<tfoot><tr><td colspan="2">합계</td><td class="r">'+won(T.in)+'</td><td></td><td class="sep"></td><td class="r">'+won(T.out)+'</td><td class="r">'+won(T.ref+T.mk)+'</td><td class="r">'+won(T.rf)+'</td><td class="r">'+won(T.fee)+'</td><td class="r sep'+(due<0?' neg':'')+'">'+wonS(due)+'</td></tr></tfoot></table></div>'+
        '<div class="ldg-cards">'+cardsH+'</div>'
      :'<div class="ldg-tw" style="display:block"><div class="ldg-empty">'+(S.rows.length?'조건에 맞는 기록이 없어요.':'아직 기록이 없어요. “+ 입금 기록”, “+ 미국 송금”으로 시작해 주세요.')+'</div></div>')+
      '<p class="ldg-note">통장 잔액 (장부) = 입금 − 미국 송금 − 수수료 지급 − 학생 환불 − 한국 은행 수수료. 소개 수수료·인투유학 수수료는 ‘학생별 분배’에서 <b>지급하기</b>를 누른 날 통장에서 나간 것으로 잡혀요. 줄을 누르면 고칠 수 있어요.</p>';
  }
  const modal=()=>root().querySelector('[data-modal]');
  function inForm(r){
    const m=modal();
    const stuOpts='<option value="">연결 안 함</option>'+S.stu.map(s=>'<option value="'+esc(s.id)+'"'+(r&&r.student_id===s.id?' selected':'')+'>'+esc(s.name+(s.parent?' (학부모 '+s.parent+')':'')+(s.program?' · '+s.program:''))+'</option>').join('');
    m.innerHTML='<form class="ldg-box" data-form="in"><h3>'+(r?'입금 고치기':'입금 기록')+'</h3><p class="sub">통장에 들어온 캠프비를 적어 주세요. 학생을 고르면 그 학생 결제에도 반영돼요.</p>'+
      '<div class="ldg-g">'+
      '<label class="ldg-f">입금일<input type="date" name="date" required value="'+esc((r&&r.date)||today())+'"></label>'+
      '<label class="ldg-f">입금액 (원)<input type="number" name="amount" min="0" step="1" required inputmode="numeric" value="'+esc(r?r.amount:'')+'"></label>'+
      '<label class="ldg-f">입금자명<input name="payer" maxlength="80" placeholder="통장에 찍힌 이름" value="'+esc((r&&r.payer)||'')+'"></label>'+
      '<label class="ldg-f">항목<select name="item">'+ITEMS.map(t=>'<option'+(((r&&r.item)||'캠프비')===t?' selected':'')+'>'+t+'</option>').join('')+'</select></label>'+
      '<label class="ldg-f full">학생 연결<select name="student_id">'+stuOpts+'</select><span class="hint" data-shint></span></label>'+
      '<label class="ldg-chk full" style="grid-column:1/-1"><input type="checkbox" name="pay_sync"'+((r?r.pay_sync!==false:true)?' checked':'')+'><span>학생 결제에도 기록 <small style="color:var(--ldg-muted)">(끄면 이름만 연결 — 지난 내역이나 금액이 다를 때)</small></span></label>'+
      '<label class="ldg-f full">소개처<input name="ref_name" maxlength="80" placeholder="학생 기준 자동" value="'+esc((r&&r.ref_name)||'')+'"></label>'+
      '<label class="ldg-f full">메모<textarea name="memo" maxlength="500">'+esc((r&&r.memo)||'')+'</textarea></label></div>'+
      '<div class="ldg-err" data-err></div>'+
      '<div class="ldg-foot">'+(r?'<button type="button" class="ldg-btn del" data-del="'+esc(r.id)+'">삭제</button>':'')+'<button type="button" class="ldg-btn" data-close>취소</button><button type="submit" class="ldg-btn pri">저장</button></div></form>';
    m.classList.add('on');
    const f=m.querySelector('form');
    const hint=()=>{const h=f.querySelector('[data-shint]');const s=S.stu.find(x=>x.id===f.student_id.value);h.className='hint'+(s?' ok':'');f.pay_sync.closest('label').style.display=s?'':'none';
      h.textContent=s?((f.pay_sync.checked?'저장하면 '+s.name+' 학생 결제에 '+(f.item.value||'')+' 입금으로 반영돼요':s.name+' 학생에 이름만 연결돼요 (학생 결제는 그대로)')+(s.referrer?' · 소개 '+s.referrer:'')):'학생을 고르지 않으면 장부에만 남아요'};
    f.student_id.addEventListener('change',hint);f.item.addEventListener('change',hint);f.pay_sync.addEventListener('change',hint);hint();
    setTimeout(()=>{const a=f.querySelector(r?'[name=amount]':'[name=date]');a&&a.focus()},40);
    f.addEventListener('submit',async e=>{e.preventDefault();const g=n=>String(f[n].value).trim();const num=n=>g(n)===''?null:Math.max(0,Number(g(n))||0);
      const v={kind:'in',date:g('date'),amount:num('amount')??0,memo:g('memo')||null,payer:g('payer')||null,item:g('item')||null,student_id:g('student_id')||null,ref_name:g('ref_name')||null,pay_sync:!!f.pay_sync.checked};
      if(!v.date||!(v.amount>0)){f.querySelector('[data-err]').textContent='날짜와 금액을 확인해 주세요.';return}
      const bt=f.querySelector('[type=submit]');bt.disabled=true;
      const res=r?await sb.from('into_ledger').update(v).eq('id',r.id):await sb.from('into_ledger').insert(v);
      bt.disabled=false;
      if(res.error){f.querySelector('[data-err]').textContent='저장하지 못했어요: '+res.error.message;return}
      m.classList.remove('on');await changed()});
  }
  // 미국 송금: 아직 안 보낸 학생을 골라 → 합계가 보내야 할 금액
  function outForm(r,pre){
    const locked=!!(r&&S.rows.some(x=>x.kind==='swap'&&x.meta&&x.meta.after&&x.meta.after[r.id]));   // 대체 처리에 쓰인 송금 — 학생 몫은 대체 처리 화면에서만
    const m=modal();const mine={};for(const a of ((r&&r.alloc)||[]))mine[a.student_id]=(mine[a.student_id]||0)+Number(a.amount);
    const preOn=id=>!!(pre&&pre.has(id));
    const cand=S.split.map(x=>({x,amt:left(x)+(mine[x.id]||0)})).filter(c=>c.amt>0||mine[c.x.id]);
    for(const id of Object.keys(mine))if(!cand.some(c=>c.x.id===id))cand.push({x:{id,name:nameOf(id),program:'',remit:mine[id],remitted:0},amt:mine[id]});
    const groups=[...new Set(cand.map(c=>c.x.program||'(프로그램 없음)'))];
    m.innerHTML='<form class="ldg-box wide" data-form="out"><h3>'+(r?'미국 송금 고치기 <span class="ldg-ref" style="font-size:.95rem">'+esc(r.ref_no||'')+'</span>':'미국 송금')+'</h3><p class="sub">이번에 보내는 학생을 고르면 보낼 금액이 합계로 나와요. 저장하면 그 학생들은 ‘송금 완료’가 돼요.</p>'+
      (locked?'<div class="ldg-pool" style="margin-bottom:12px"><span><b>대체 처리에 쓰인 송금이에요.</b> 학생 몫: '+esc((r.alloc||[]).map(a=>anFull(a)+' '+won(a.amount)).join(', '))+'<br><small>여기서는 날짜·금액·수수료·메모만 고칠 수 있어요. 학생 몫을 바꾸려면 대체 처리를 되돌린 뒤 다시 해 주세요.</small></span></div>':cand.length?'<div class="ldg-pick">'+groups.map(g=>{const cs=cand.filter(c=>(c.x.program||'(프로그램 없음)')===g);
        return '<div class="ph"><span>'+esc(g)+' · '+cs.length+'명</span><button type="button" data-allg="'+esc(g)+'">모두 선택</button></div>'+
          cs.map(c=>{const sug=mine[c.x.id]?mine[c.x.id]:c.amt,on=!!mine[c.x.id]||preOn(c.x.id);return '<label class="'+(on?'on':'')+'"><input type="checkbox" data-pick="'+esc(c.x.id)+'" data-g="'+esc(g)+'"'+(on?' checked':'')+'><span class="nm"><b>'+esc(c.x.name)+'</b><small>받은 캠프비 '+won(c.x.received||0)+(Number(c.x.remitted)&&!mine[c.x.id]?' · 이미 '+won(c.x.remitted)+' 보냄':'')+(Number(left(c.x))>0?' · 남은 '+won(left(c.x)+(mine[c.x.id]||0)):'')+'</small></span><span class="am"><input type="number" min="0" step="1" inputmode="numeric" data-pamt="'+esc(c.x.id)+'" value="'+sug+'" aria-label="'+esc(c.x.name)+' 보낼 금액"><small>이 학생 몫</small></span></label>'}).join('')}).join('')+'</div>'
       :'<div class="ldg-empty" style="padding:16px">지금 미국으로 보낼 학생이 없어요. (학생 연결 없이 금액만 적어도 돼요)</div>')+
      (poolSum()>0&&!r?'<div class="ldg-pool" style="margin-bottom:10px"><span>미국에 미리 가 있는 돈 <b>'+won(poolSum())+'원</b>이 있어요. 먼저 학생에게 배정하면 그만큼 덜 보내도 돼요.</span><button type="button" class="ldg-btn" data-swap="pool">먼저 배정하기</button></div>':'')+
      '<div class="ldg-total"><span data-cnt>선택 0명</span><b data-tot>0원</b></div><p class="ldg-note" style="margin:-6px 0 12px">학생 몫 금액은 고칠 수 있어요. 일부만 보냈거나 여러 학생 돈을 섞어 보냈을 때 나눠서 적으면 돼요.</p>'+
      '<div class="ldg-g">'+
      '<label class="ldg-f">송금일<input type="date" name="date" required value="'+esc((r&&r.date)||today())+'"></label>'+
      '<label class="ldg-f">미국본부로 보낸 금액 (원)<input type="number" name="amount" min="0" step="1" required inputmode="numeric" value="'+esc(r?r.amount:'')+'"><span class="hint" data-ahint>고른 학생 합계가 자동으로 들어가요</span></label>'+
      '<label class="ldg-f">한국 은행 송금 수수료 (원)<input type="number" name="fee" min="0" step="1" inputmode="numeric" placeholder="예: 25000" value="'+esc(r?r.fee:'')+'"><span class="hint" data-fhint>송금할 때 한국 은행이 떼 가는 수수료 (전신료 포함)</span></label>'+
      '<label class="ldg-f">메모<input name="memo" maxlength="300" value="'+esc((r&&r.memo)||'')+'"></label></div>'+
      '<div class="ldg-err" data-err></div>'+
      '<div class="ldg-foot">'+(r?'<button type="button" class="ldg-btn del" data-del="'+esc(r.id)+'">삭제</button><button type="button" class="ldg-btn" data-docs="'+esc(r.id)+'">증빙 서류</button>':'')+'<button type="button" class="ldg-btn" data-close>취소</button><button type="submit" class="ldg-btn pri">저장</button></div></form>';
    m.classList.add('on');
    const f=m.querySelector('form');let touched=!!r;
    const picks=()=>[...f.querySelectorAll('[data-pick]:checked')];
    const amtOf=c=>Math.max(0,Number((f.querySelector('[data-pamt="'+CSS_esc(c.dataset.pick)+'"]')||{}).value)||0);
    const sync=()=>{const p=picks(),t=p.reduce((a,c)=>a+amtOf(c),0);
      f.querySelector('[data-cnt]').textContent='선택 '+p.length+'명';f.querySelector('[data-tot]').textContent=won(t)+'원';
      f.querySelectorAll('[data-pick]').forEach(c=>c.closest('label').classList.toggle('on',c.checked));
      if(!touched)f.amount.value=t||'';
      const a=Number(f.amount.value)||0,fe=Number(f.fee.value)||0,fh=f.querySelector('[data-fhint]');if(fh)fh.textContent=fe?'통장에서 빠지는 돈 = '+won(a+fe)+'원 (보낸 금액 + 수수료)':'송금할 때 한국 은행이 떼 가는 수수료 (전신료 포함)';
      const h=f.querySelector('[data-ahint]');h.textContent=p.length&&a!==t?'고른 학생 합계 '+won(t)+'원과 '+won(Math.abs(a-t))+'원 달라요':'고른 학생 합계가 자동으로 들어가요';h.className='hint'+(p.length&&a===t?' ok':'')};
    f.addEventListener('change',e=>{if(e.target.matches('[data-pick]'))sync()});
    f.addEventListener('input',e=>{const a=e.target.closest('[data-pamt]');if(!a)return;const cb=f.querySelector('[data-pick="'+CSS_esc(a.dataset.pamt)+'"]');if(cb&&!cb.checked)cb.checked=true;sync()});
    f.addEventListener('click',e=>{const b=e.target.closest('[data-allg]');if(!b)return;const cs=[...f.querySelectorAll('[data-pick][data-g="'+CSS_esc(b.dataset.allg)+'"]')];const on=!cs.every(c=>c.checked);cs.forEach(c=>c.checked=on);sync()});
    f.amount.addEventListener('input',()=>{touched=f.amount.value!=='';sync()});
    f.fee.addEventListener('input',sync);
    sync();
    f.addEventListener('submit',async e=>{e.preventDefault();const g=n=>String(f[n].value).trim();const num=n=>g(n)===''?null:Math.max(0,Number(g(n))||0);
      const prev={};((r&&r.alloc)||[]).forEach(a=>{if(a.student_id)prev[a.student_id]=a});
      const alloc=picks().map(c=>Object.assign({},prev[c.dataset.pick]&&!prev[c.dataset.pick].swap?prev[c.dataset.pick]:{},{student_id:c.dataset.pick,name:(stuOf(c.dataset.pick)||{}).name||'',amount:amtOf(c)})).filter(a=>a.amount>0)
        .concat(((r&&r.alloc)||[]).filter(a=>!a.student_id));   // 미배정 돈은 그대로 둠
      const v={kind:'out',date:g('date'),amount:num('amount')??0,fee:num('fee')??0,memo:g('memo')||null};if(!locked)v.alloc=alloc;
      if(!v.date||!(v.amount>0)){f.querySelector('[data-err]').textContent='송금일과 보낸 금액을 확인해 주세요.';return}
      const bt=f.querySelector('[type=submit]');bt.disabled=true;
      const res=r?await sb.from('into_ledger').update(v).eq('id',r.id):await sb.from('into_ledger').insert(v).select('ref_no').single();
      bt.disabled=false;
      if(res.error){f.querySelector('[data-err]').textContent='저장하지 못했어요: '+res.error.message;return}
      S.sel.clear();
      if(r){m.classList.remove('on');await changed();return}
      const no=(res.data&&res.data.ref_no)||'';
      const doneHTML='<div class="ldg-box"><div class="ldg-done"><h3>송금을 기록했어요</h3><p class="sub" style="margin:6px 0 0">해외송금할 때 <b>받는 분께 메시지(송금 메모)</b>에 이 번호를 꼭 적어 주세요.<br>미국 본사가 통장에서 이 번호로 누구누구 돈인지 찾아요.</p>'+
        '<div class="big">'+esc(no)+' <button type="button" class="ldg-copy" data-copy="'+esc(no)+'">복사</button></div>'+
        '<p class="sub">'+alloc.length+'명 · '+won(v.amount)+'원 · '+alloc.map(a=>esc(nameOf(a.student_id))).join(', ')+'</p></div><div class="ldg-foot"><button type="button" class="ldg-btn pri" data-close>확인</button></div></div>';
      await changed();const m2=modal();m2.innerHTML=doneHTML;m2.classList.add('on')});
  }
  const CSS_esc=s=>String(s).replace(/["\\]/g,'\\$&');
  // ── 취소 대체 처리: 취소한 학생(A)이 이미 미국에 보낸 몫을 다른 학생(B·C)에게 옮기고, A 환불은 인투유학 통장에서 ──
  function sentBy(){const M={};for(const r of S.rows)if(r.kind==='out')(r.alloc||[]).forEach(a=>{if(!a.student_id)return;const o=M[a.student_id]||(M[a.student_id]={sid:a.student_id,name:an(a),amt:0,refs:[]});o.amt+=Number(a.amount);if(r.ref_no&&!o.refs.includes(r.ref_no))o.refs.push(r.ref_no)});return Object.values(M)}
  function swapForm(mode){
    const m=modal();const senders=sentBy(),pool=poolSum();
    if(!senders.length&&!pool){alert('아직 미국에 보낸 학생이 없어요. 미국 송금을 먼저 기록해 주세요.');return}
    m.innerHTML='<form class="ldg-box wide" data-form="swap"><h3>취소 대체 처리</h3><p class="sub">취소한 학생이 이미 미국에 보낸 돈을 다시 돌려받지 않고, 다른 학생 몫으로 돌려요. 취소한 학생 환불은 인투유학 통장에서 다른 학생이 낸 돈으로 해요.</p>'+
      '<div class="ldg-steps">'+
      '<div class="ldg-step"><h4>어떤 돈을 옮기나요?</h4><div class="ldg-srcs">'+
        senders.map(x=>'<label><input type="radio" name="src" value="'+esc(x.sid)+'"'+(mode!=='pool'&&senders.length===1?' checked':'')+'><span><b>'+esc(x.name)+'</b> 학생이 취소했어요 <small style="color:var(--ldg-muted)">· '+esc(x.refs.join(', '))+'</small></span><b>'+won(x.amt)+'원</b></label>').join('')+
        (pool?'<label><input type="radio" name="src" value="pool"'+(mode==='pool'?' checked':'')+'><span><b>미국에 미리 가 있는 돈</b> (전에 취소한 학생 몫 중 남은 돈)</span><b>'+won(pool)+'원</b></label>':'')+
      '</div></div>'+
      '<div class="ldg-step" data-refund><h4>취소한 학생에게 돌려준 돈 (인투유학 통장에서)</h4>'+
        '<label class="ldg-chk"><input type="checkbox" name="do_refund" checked><span>환불을 기록해요 <small style="color:var(--ldg-muted)">(통장에서 나간 돈 · 학생 결제에 ‘환불’로 남아요)</small></span></label>'+
        '<div class="ldg-g" style="margin-top:8px"><label class="ldg-f">환불 금액 (원)<input type="number" name="rf_amt" min="0" step="1" inputmode="numeric"></label><label class="ldg-f">환불일<input type="date" name="rf_date" value="'+today()+'"></label>'+
        '<label class="ldg-f full">메모<input name="rf_memo" maxlength="200" placeholder="예: 12/20 취소 · 환불 규정 80%"></label></div>'+
        '<label class="ldg-chk" style="margin-top:8px"><input type="checkbox" name="zero_fee" checked><span>이 학생의 <b>아직 안 준</b> 소개 수수료·인투유학 수수료는 0으로 (취소했으니 안 줘요) <small style="color:var(--ldg-muted)">· 이미 준 돈은 그대로 둬요</small></span></label></div>'+
      '<div class="ldg-step"><h4>누구 몫으로 돌리나요?</h4><p class="ldg-note" style="margin:-4px 0 8px">이번에 미국으로 보내야 할 학생을 고르세요. 고른 학생은 보낼 돈이 그만큼 줄어요.</p><div class="ldg-pick" data-tg></div>'+
        '<div class="ldg-bal3"><div>옮길 돈<b data-b1>0원</b></div><div>배정<b data-b2>0원</b></div><div class="pl">남는 돈 → 미배정 보관<b data-b3>0원</b></div></div></div>'+
      '<div class="ldg-step"><h4>기록</h4><div class="ldg-g"><label class="ldg-f">처리일<input type="date" name="date" value="'+today()+'"></label><label class="ldg-f">메모<input name="memo" maxlength="300" placeholder="예: 홍길동 취소 → 김하늘·이바다로 대체"></label></div></div>'+
      '</div><div class="ldg-err" data-err></div><div class="ldg-foot"><button type="button" class="ldg-btn" data-close>취소</button><button type="submit" class="ldg-btn pri">대체 처리 저장</button></div></form>';
    m.classList.add('on');const f=m.querySelector('form');
    const src=()=>{const c=f.querySelector('[name=src]:checked');return c?c.value:''};
    const srcAmt=()=>{const v=src();if(!v)return 0;if(v==='pool')return pool;const x=senders.find(y=>y.sid===v);return x?x.amt:0};
    const drawTargets=()=>{const v=src();f.querySelector('[data-refund]').style.display=v&&v!=='pool'?'':'none';
      f.querySelectorAll('.ldg-srcs label').forEach(l=>l.classList.toggle('on',l.querySelector('input').checked));
      const a=v&&v!=='pool'?S.split.find(x=>x.id===v):null;if(a&&!f.rf_amt.dataset.touched)f.rf_amt.value=Number(a.received)||'';
      const cand=S.split.filter(x=>x.id!==v&&left(x)>0);
      f.querySelector('[data-tg]').innerHTML=cand.length?cand.map(x=>'<label><input type="checkbox" data-t="'+esc(x.id)+'"><span class="nm"><b>'+esc(x.name)+'</b><small>'+esc(x.program||'')+' · 보낼 돈 '+won(left(x))+'</small></span><span class="am"><input type="number" min="0" step="1" inputmode="numeric" data-tamt="'+esc(x.id)+'" data-max="'+left(x)+'" value="'+left(x)+'"><small>옮길 몫</small></span></label>').join(''):'<div class="ldg-empty" style="padding:14px">지금 미국으로 보낼 학생이 없어요. 전부 ‘미배정’으로 보관해 두고 나중에 배정해도 돼요.</div>';
      sum()};
    const picks=()=>[...f.querySelectorAll('[data-t]:checked')].map(c=>({sid:c.dataset.t,amt:Math.max(0,Number(f.querySelector('[data-tamt="'+CSS_esc(c.dataset.t)+'"]').value)||0)})).filter(x=>x.amt>0);
    const sum=()=>{const A=srcAmt(),B=picks().reduce((t,x)=>t+x.amt,0);f.querySelector('[data-b1]').textContent=won(A)+'원';f.querySelector('[data-b2]').textContent=won(B)+'원';
      const b3=f.querySelector('[data-b3]');b3.textContent=won(A-B)+'원';b3.parentNode.className=A-B<0?'bad':'pl';
      f.querySelectorAll('.ldg-pick label').forEach(l=>{const c=l.querySelector('[data-t]');if(c)l.classList.toggle('on',c.checked)})};
    f.addEventListener('change',e=>{if(e.target.name==='src'){f.rf_amt.dataset.touched='';drawTargets()}else sum()});
    f.addEventListener('input',e=>{if(e.target.name==='rf_amt')f.rf_amt.dataset.touched='1';const a=e.target.closest('[data-tamt]');if(a){const c=f.querySelector('[data-t="'+CSS_esc(a.dataset.tamt)+'"]');if(c&&!c.checked)c.checked=true}sum()});
    // 고르면 남은 옮길 돈까지만 자동으로
    f.addEventListener('click',e=>{const c=e.target.closest('[data-t]');if(!c||!c.checked)return;const inp=f.querySelector('[data-tamt="'+CSS_esc(c.dataset.t)+'"]');const others=picks().filter(x=>x.sid!==c.dataset.t).reduce((t,x)=>t+x.amt,0);inp.value=Math.max(0,Math.min(Number(inp.dataset.max),srcAmt()-others));sum()});
    drawTargets();
    f.addEventListener('submit',async e=>{e.preventDefault();const err=f.querySelector('[data-err]');err.textContent='';
      const v=src();if(!v){err.textContent='어떤 돈을 옮길지 골라 주세요.';return}
      const A=srcAmt(),T=picks(),B=T.reduce((t,x)=>t+x.amt,0);if(B>A){err.textContent='배정한 돈이 옮길 돈보다 많아요.';return}
      const isPool=v==='pool',from=isPool?null:senders.find(x=>x.sid===v),key='sw'+Date.now().toString(36);
      // 옮길 원천: A의 송금 몫(오래된 송금부터) 또는 미배정 돈
      const srcs=[];for(const r of S.rows.filter(r=>r.kind==='out').sort((a,b)=>String(a.date).localeCompare(String(b.date))))(r.alloc||[]).forEach((a,i)=>{if(isPool?(!a.student_id&&Number(a.amount)>0):a.student_id===v)srcs.push({r,i,a,rest:Number(a.amount)})});
      const before={},next={};srcs.forEach(x=>{if(!before[x.r.id]){before[x.r.id]=JSON.parse(JSON.stringify(x.r.alloc||[]));next[x.r.id]=(x.r.alloc||[]).map(a=>Object.assign({},a))}});
      const adds={};const push=(rid,e)=>{(adds[rid]=adds[rid]||[]).push(e)};
      let si=0;for(const t of T){let need=t.amt;while(need>0&&si<srcs.length){const x=srcs[si];const take=Math.min(need,x.rest);if(take>0){push(x.r.id,{student_id:t.sid,name:(stuOf(t.sid)||{}).name||'',amount:take,from:isPool?(x.a.from||null):v,from_name:isPool?(x.a.from_name||''):from.name,swap:key});x.rest-=take;need-=take}if(x.rest<=0)si++}}
      // 원천 항목 줄이기 · A 몫의 남은 돈은 미배정으로
      srcs.forEach(x=>{const arr=next[x.r.id];const idx=arr.findIndex((a,j)=>j===x.i);if(idx<0)return;arr[idx]._rest=x.rest});
      for(const rid of Object.keys(next)){let arr=next[rid];const out=[];arr.forEach(a=>{if(a._rest===undefined){out.push(a);return}const rest=a._rest;delete a._rest;
          if(isPool){if(rest>0)out.push(Object.assign({},a,{amount:rest}))}else if(rest>0)out.push({student_id:null,amount:rest,from:v,from_name:from.name,swap:key})});
        next[rid]=out.concat(adds[rid]||[])}
      const bt=f.querySelector('[type=submit]');bt.disabled=true;
      try{
        let refundId=null,rfAmt=0;
        if(!isPool&&f.do_refund.checked&&Number(f.rf_amt.value)>0){rfAmt=Number(f.rf_amt.value);
          const rr=await sb.from('into_ledger').insert({kind:'refund',date:f.rf_date.value||today(),student_id:v,amount:rfAmt,memo:f.rf_memo.value.trim()||'취소 환불',pay_sync:true}).select('id').single();
          if(rr.error)throw rr.error;refundId=rr.data&&rr.data.id}
        for(const rid of Object.keys(next)){const u=await sb.from('into_ledger').update({alloc:next[rid]}).eq('id',rid);if(u.error)throw u.error}
        const refs=[...new Set(srcs.map(x=>x.r.ref_no).filter(Boolean))];
        const tg=T.map(t=>({student_id:t.sid,name:(stuOf(t.sid)||{}).name||'',amount:t.amt}));if(A-B>0)tg.push({student_id:null,amount:A-B,from_name:isPool?'':from.name});
        const sw=await sb.from('into_ledger').insert({kind:'swap',date:f.date.value||today(),student_id:isPool?null:v,amount:B,alloc:tg,memo:f.memo.value.trim()||null,
          meta:{key,from:isPool?null:v,from_name:isPool?'':from.name,pool:isPool,src_amount:A,refs,before,after:next,refund_id:refundId,refund_amount:rfAmt,refund_date:f.rf_date.value,refund_memo:f.rf_memo.value.trim()}}).select('*').single();
        if(sw.error)throw sw.error;
        if(!isPool&&f.zero_fee.checked){const a=S.split.find(x=>x.id===v);if(a){if(a.has_ref&&a.ref_status==='대기'&&Number(a.ref_fee)>0)await sb.rpc('into_split_set',{p_student:v,p_kind:'ref',p_amount:0,p_paid:false});if(a.mk_status==='예정'&&Number(a.mk_fee)>0)await sb.rpc('into_split_set',{p_student:v,p_kind:'mk',p_amount:0,p_paid:false})}}
        S.sel.clear();await changed();swapDoc(sw.data||S.rows.find(r=>r.meta&&r.meta.key===key));
      }catch(x){bt.disabled=false;err.textContent='저장하지 못했어요: '+(x.message||x)}
    });
  }
  // 대체 처리 내역서 (인투유학 · 미국 본사가 같이 보는 한 장)
  function swapDocHTML(r){const M=r.meta||{};const rf=M.refund_amount?S.rows.find(x=>x.id===M.refund_id):null;
    return '<div class="ldg-doc"><table>'+
      '<tr><th>처리일</th><td>'+md(r.date)+'</td></tr>'+
      '<tr><th>옮긴 돈</th><td>'+(M.pool?'미국에 미리 가 있던 돈 (미배정)':'<b>'+esc(M.from_name||'')+'</b> 학생 취소분')+' · '+won(M.src_amount||r.amount)+'원'+(M.refs&&M.refs.length?' · 송금 번호 '+esc(M.refs.join(', ')):'')+'</td></tr>'+
      (M.pool?'':'<tr><th>취소 학생 환불</th><td>'+(M.refund_amount?won(M.refund_amount)+'원 · '+md(M.refund_date||r.date)+' · 인투유학 통장에서 지급'+(M.refund_memo?' · '+esc(M.refund_memo):''):'기록 안 함')+'</td></tr>')+
      '<tr><th>대신 쓴 학생</th><td>'+((r.alloc||[]).filter(a=>a.student_id).map(a=>esc(an(a))+' '+won(a.amount)+'원').join('<br>')||'-')+'</td></tr>'+
      '<tr><th>남는 돈 (미배정)</th><td>'+won((r.alloc||[]).filter(a=>!a.student_id).reduce((t,a)=>t+Number(a.amount),0))+'원 — 미국에 미리 가 있는 돈으로 보관</td></tr>'+
      (r.memo?'<tr><th>메모</th><td>'+esc(r.memo)+'</td></tr>':'')+
      '</table><p class="ldg-note">미국 본사: 위 송금 번호로 이미 받은 돈 중 ‘대신 쓴 학생’ 금액은 이제 그 학생 몫이에요. 미국 통장 입금은 그대로예요.<br>인투유학: 대신 쓴 학생은 그 금액만큼 미국으로 덜 보내면 돼요. 남은 돈은 ‘학생별 분배’에서 그대로 보낼 금액으로 나와요.</p></div>'}
  function swapDoc(r){if(!r)return;const m=modal();
    m.innerHTML='<div class="ldg-box"><h3>대체 처리 내역서</h3><p class="sub">인쇄해서 인투유학과 미국 본사가 같이 보관하세요.</p>'+swapDocHTML(r)+
      '<div class="ldg-err" data-err></div><div class="ldg-foot"><button type="button" class="ldg-btn del" data-undo="'+esc(r.id)+'">되돌리기</button><button type="button" class="ldg-btn" data-swprint="'+esc(r.id)+'">인쇄</button><button type="button" class="ldg-btn pri" data-close>확인</button></div></div>';
    m.classList.add('on')}
  async function undoSwap(id){const r=S.rows.find(x=>x.id===id);if(!r)return;const M=r.meta||{};
    for(const rid of Object.keys(M.after||{})){const cur=S.rows.find(x=>x.id===rid);if(!cur||JSON.stringify(cur.alloc||[])!==JSON.stringify(M.after[rid])){alert('이 대체 처리 뒤에 같은 송금이 또 바뀌어서 자동으로 되돌릴 수 없어요. 나중에 한 대체 처리부터 되돌려 주세요.');return}}
    if(!confirm('이 대체 처리를 되돌릴까요?\n(옮긴 몫이 원래대로 돌아가요'+(M.refund_id?' · 같이 기록한 환불도 지워요':'')+')'))return;
    for(const rid of Object.keys(M.before||{})){const u=await sb.from('into_ledger').update({alloc:M.before[rid]}).eq('id',rid);if(u.error){alert('되돌리지 못했어요: '+u.error.message);return}}
    if(M.refund_id)await sb.from('into_ledger').delete().eq('id',M.refund_id);
    const d=await sb.from('into_ledger').delete().eq('id',id);if(d.error){alert('되돌리지 못했어요: '+d.error.message);return}
    modal().classList.remove('on');await changed()}
  function printSwap(r){const w=window.open('','_blank');if(!w)return;
    w.document.write('<!doctype html><meta charset="utf-8"><title>대체 처리 내역서</title><style>body{font-family:-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;margin:32px;color:#111}h1{text-align:center;font-size:20px;margin:0 0 18px}table{width:100%;border-collapse:collapse;font-size:13px}th,td{border:1px solid #333;padding:8px;text-align:left;vertical-align:top}th{background:#f1f3f6;width:28%}p{font-size:12px;color:#444;line-height:1.6}.sig{display:flex;gap:40px;margin-top:40px;font-size:13px}.sig div{flex:1;border-top:1px solid #333;padding-top:6px}</style>'+
      '<h1>대체 처리 내역서</h1>'+swapDocHTML(r).replace('class="ldg-doc"','').replace('class="ldg-note"','')+'<div class="sig"><div>인투유학 확인</div><div>미국 본사 확인</div></div>');
    w.document.close();setTimeout(()=>{w.focus();w.print()},300)}
  function refundForm(r){const m=modal();
    m.innerHTML='<form class="ldg-box"><h3>환불 · '+esc(an(r))+'</h3><p class="sub">인투유학 통장에서 학생에게 돌려준 돈이에요. 학생 결제에 ‘환불’로 남아요.</p><div class="ldg-g"><label class="ldg-f">환불일<input type="date" name="date" value="'+esc(r.date)+'"></label><label class="ldg-f">금액 (원)<input type="number" name="amount" min="0" step="1" value="'+esc(r.amount)+'"></label><label class="ldg-f full">메모<input name="memo" maxlength="200" value="'+esc(r.memo||'')+'"></label></div>'+
      '<div class="ldg-err" data-err></div><div class="ldg-foot"><button type="button" class="ldg-btn del" data-del="'+esc(r.id)+'">삭제</button><button type="button" class="ldg-btn" data-close>취소</button><button type="submit" class="ldg-btn pri">저장</button></div></form>';
    m.classList.add('on');const f=m.querySelector('form');
    f.addEventListener('submit',async e=>{e.preventDefault();const res=await sb.from('into_ledger').update({date:f.date.value,amount:Math.max(0,Number(f.amount.value)||0),memo:f.memo.value.trim()||null}).eq('id',r.id);if(res.error){f.querySelector('[data-err]').textContent='저장하지 못했어요: '+res.error.message;return}m.classList.remove('on');await changed()})}
  // ───────── 인투유학 통장에 있어야 할 돈 (캠프 돈만) ─────────
  function bankCalc(asOf){const all=calc().filter(x=>!asOf||String(x.r.date)<=asOf);const L=tot(all);
    const n=k=>all.filter(x=>x.r.kind===k).length;return {L,cash:cashOf(L),n}}
  function bankHTML(asOf,actual){const {L,cash,n}=bankCalc(asOf),isToday=!asOf||asOf>=today();
    const row=(t,v,sign,cls)=>'<tr'+(cls?' class="'+cls+'"':'')+'><td>'+t+'</td><td class="r">'+(Number(v)?sign||'':'')+won(v)+'</td></tr>';
    let h='<table class="ldg-bk">'+row('받은 캠프비 <small>(입금 '+n('in')+'건)</small>',L.in,'+')+row('미국 송금 <small>('+n('out')+'건)</small>',L.out,'−')+row('한국 은행 송금 수수료',L.fee,'−')+
      row('소개 수수료 지급',L.ref,'−')+row('인투유학 수수료 정산 <small>(인투유학 몫으로 가져간 돈)</small>',L.mk,'−')+row('학생 환불',L.rf,'−')+
      '<tr class="t"><td>'+(isToday?'지금':md(asOf)+' 기준')+' 통장에 있어야 할 캠프 돈</td><td class="r">'+wonS(cash)+'원</td></tr></table>';
    if(isToday){const O=owed(),other=cash-O.remit-O.ref-O.mk,rest=other+L.fee-L.unl;
      h+='<div class="ldg-bkh">이 돈은 누구 몫인가요</div><table class="ldg-bk">'+row('미국에 보낼 돈 <small>(아직 안 보냄)</small>',O.remit)+row('줄 소개 수수료 <small>(아직 안 줌)</small>',O.ref)+row('인투유학 수수료 <small>(아직 정산 안 함 · 인투유학 몫)</small>',O.mk)+
        (other?'<tr class="'+(Math.abs(rest)>0?'w':'m')+'"><td>그 밖의 차이</td><td class="r">'+wonS(other)+'</td></tr>'+
          (L.fee?'<tr class="m"><td>　· 한국 은행 수수료 (학생 몫에서 안 뺀 비용)</td><td class="r">−'+won(L.fee)+'</td></tr>':'')+
          (L.unl?'<tr class="m"><td>　· 학생에 연결 안 된 입금</td><td class="r">+'+won(L.unl)+'</td></tr>':'')+
          (rest?'<tr class="w"><td>　· 확인 필요 <small>(학생 결제와 장부 입금이 다르거나, 지급 표시가 빠진 경우)</small></td><td class="r">'+wonS(rest)+'</td></tr>':''):'')+'</table>'}
    else h+='<p class="ldg-note">과거 날짜는 그날까지의 입출금만 계산해요. 누구 몫인지는 오늘 기준으로만 보여요.</p>';
    const a=actual===''||actual==null?null:Number(actual);
    h+='<div class="ldg-bkc"><label class="ldg-f">기준일<input type="date" name="asof" value="'+esc(asOf||today())+'"></label><label class="ldg-f">실제 통장 잔액 (원)<input type="number" name="actual" inputmode="numeric" placeholder="은행 앱의 잔액" value="'+esc(a==null?'':a)+'"></label>'+
      '<div class="res">'+(a==null?'실제 잔액을 넣으면 캠프 돈이 다 있는지 바로 알려줘요.':a>=cash?'✅ 캠프 돈 <b>'+won(cash)+'원</b>은 통장에 다 있어요.'+(a>cash?' 나머지 <b>'+won(a-cash)+'원</b>은 캠프와 상관없는 인투유학 돈이에요.':''):'⚠️ 캠프 돈이 <b style="color:#c8412f">'+won(cash-a)+'원</b> 모자라요. 다른 용도로 쓴 돈만큼 다시 채워 두어야 해요.')+'</div></div>';
    return h}
  function bankForm(){const m=modal();let asOf=today(),actual='';
    const paint=()=>{m.innerHTML='<div class="ldg-box"><h3>인투유학 통장에 있어야 할 돈</h3><p class="sub">인투유학 통장은 다른 일에도 쓰니까 <b>캠프 돈만</b> 따로 계산했어요. 실제 통장 잔액이 이 금액보다 적으면 캠프 돈이 다른 데 쓰인 거예요.</p>'+
      '<div data-bk>'+bankHTML(asOf,actual)+'</div><div class="ldg-foot"><button type="button" class="ldg-btn" data-bkprint>확인서 인쇄</button><button type="button" class="ldg-btn pri" data-close>닫기</button></div></div>';m.classList.add('on')};
    paint();
    m.oninput=e=>{if(e.target.name==='actual'||e.target.name==='asof'){if(e.target.name==='asof')asOf=e.target.value||today();else actual=e.target.value;const k=e.target.name,pos=e.target.selectionStart;
      m.querySelector('[data-bk]').innerHTML=bankHTML(asOf,actual);const i=m.querySelector('[name='+k+']');if(i){i.focus();try{if(k==='actual')i.setSelectionRange(pos,pos)}catch(_){}}}};
    m.onclick=e=>{if(e.target.closest('[data-bkprint]'))openDoc('인투유학 통장 캠프 돈 확인서','<div class="doc"><div class="dh"><div><div class="co">'+esc(S.cfg.kr.name)+'</div></div><div class="tt"><h1>캠프 돈 잔액 확인서</h1><div class="no">'+(asOf||today()).replace(/-/g,'.')+' 기준</div></div></div>'+bankHTML(asOf,actual).replace(/<div class="ldg-bkc">[\s\S]*?<div class="res">/,'<div class="res">')+'<div class="sig"><div>인투유학 확인</div><div>미국 본사 확인</div></div></div>')}}

  // ───────── 증빙 서류 ─────────
  function docCfg(v){v=v||{};const kr=Object.assign({name:'인투유학 (INTO ABROAD)',ceo:'조건호',bizno:'559-18-02242',addr:'경기 안성시 양성면 이현배티길 58-38',tel:'031-674-0316',email:''},v.kr||{});
    const us=Object.assign({name:'IM America Group Corp',dba:'IM EDU',addr:'1608 Hollowhill Dr, Apt 912, Bryan, TX 77802, USA',ein:'99-1555318',tel:'',email:'admin@imamericagroup.com',signer:'Sang W Lee',title:'CEO',bank:''},v.us||{});
    return {kr,us,purpose:v.purpose||'미국 현지 캠프 프로그램 운영 실비 (학비·프로그램비, 숙박, 식비, 현지 교통·운영비)',purpose_en:v.purpose_en||'Reimbursement of U.S. camp program operating costs (tuition & program fees, lodging, meals, local transportation and operations)'}}
  const usdOf=r=>{const al=(r.alloc||[]).filter(a=>Number(a.amount)>0),usd=Number(r.arrived_usd)||0,tot=al.reduce((t,a)=>t+Number(a.amount),0);if(!usd||!tot)return al.map(()=>null);
    let acc=0;return al.map((a,i)=>{if(i===al.length-1)return Math.round((usd-acc)*100)/100;const v=Math.round(usd*Number(a.amount)/tot*100)/100;acc+=v;return v})};
  const usd$=v=>'$'+Number(v).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  const dEn=d=>{if(!d)return '';const [y,m,dd]=String(d).split('-');return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(m)-1]+' '+Number(dd)+', '+y};
  const dKo=d=>d?String(d).replace(/-/g,'.'):'';
  const progsOf=r=>[...new Set((r.alloc||[]).map(a=>a.student_id&&(stuOf(a.student_id)||{}).program).filter(Boolean))];
  const party=(p,ko)=>'<b>'+esc(p.name)+(p.dba&&!ko?' (DBA '+p.dba+')':'')+'</b>'+(ko?[p.ceo&&'대표 '+p.ceo,p.bizno&&'사업자등록번호 '+p.bizno,p.addr,p.tel,p.email]:[p.addr,p.ein&&'EIN '+p.ein,p.tel,p.email]).filter(Boolean).map(t=>'<br>'+esc(t)).join('');
  function docExp(r){const C=S.cfg,al=(r.alloc||[]).filter(a=>Number(a.amount)>0),U=usdOf(r),pg=progsOf(r);
    const basis=a=>{if(!a.student_id||a.from)return a.from?'취소 학생 '+(a.from_name||'')+' 몫을 대체':'미배정 (취소분)';const x=S.split.find(y=>y.id===a.student_id);if(!x)return '';
      const t=Number(x.received)-(x.has_ref?Number(x.ref_fee):0)-Number(x.mk_fee);return '캠프비 '+won(x.received)+(x.has_ref&&Number(x.ref_fee)?' − 소개 '+won(x.ref_fee):'')+(Number(x.mk_fee)?' − 인투유학 '+won(x.mk_fee):'')+' = '+won(t)+(Math.abs(t-Number(a.amount))>0?' 중 일부':'')};
    return '<div class="doc"><div class="dh"><div><div class="co">'+esc(C.kr.name)+'</div><div class="ad">'+[C.kr.bizno&&'사업자등록번호 '+C.kr.bizno,C.kr.addr].filter(Boolean).map(esc).join(' · ')+'</div></div><div class="tt"><h1>해외송금 지출 내역서</h1><div class="no">문서 번호 '+esc(r.ref_no||'')+'</div></div></div>'+
      '<table class="kv"><tr><th>지급일</th><td>'+dKo(r.date)+'</td><th>송금 번호</th><td>'+esc(r.ref_no||'')+' <small>(해외송금 메모에 기재)</small></td></tr>'+
      '<tr><th>지급처</th><td colspan="3">'+party(C.us)+'</td></tr>'+
      '<tr><th>용도</th><td colspan="3">'+esc(C.purpose)+(pg.length?'<br><b>'+esc(pg.join(', '))+'</b>':'')+' · 학생 '+al.filter(a=>a.student_id).length+'명</td></tr>'+
      '<tr><th>지급 방법</th><td colspan="3">해외송금 (원화 송금 → 미국 달러 계좌 입금)</td></tr>'+
      '<tr><th>송금액</th><td><b>'+won(r.amount)+'원</b></td><th>한국 은행 수수료</th><td>'+won(r.fee||0)+'원</td></tr>'+
      '<tr><th>통장 출금 합계</th><td colspan="3"><b>'+won(Number(r.amount)+Number(r.fee||0))+'원</b></td></tr>'+
      '<tr><th>미국 도착</th><td colspan="3">'+(r.arrived_at?dKo(r.arrived_at)+' · 받은 금액 '+usd$(r.arrived_usd||0)+(Number(r.arrived_usd)?' (적용 환율 1달러 = '+(Math.round(Number(r.amount)/Number(r.arrived_usd)*100)/100).toLocaleString('ko-KR')+'원)':''):'도착 확인 전')+'</td></tr></table>'+
      '<h2>학생별 내역</h2><table class="it"><thead><tr><th>#</th><th>학생</th><th>프로그램</th><th>산출 근거</th><th class="r">송금액 (원)</th>'+(r.arrived_at?'<th class="r">USD</th>':'')+'</tr></thead><tbody>'+
      al.map((a,i)=>'<tr><td>'+(i+1)+'</td><td class="nw">'+esc(anFull(a))+'</td><td>'+esc((a.student_id&&(stuOf(a.student_id)||{}).program)||'')+'</td><td class="sm">'+esc(basis(a))+'</td><td class="r">'+won(a.amount)+'</td>'+(r.arrived_at?'<td class="r">'+(U[i]!=null?usd$(U[i]):'')+'</td>':'')+'</tr>').join('')+
      '</tbody><tfoot><tr><td colspan="4">합계</td><td class="r">'+won(al.reduce((t,a)=>t+Number(a.amount),0))+'</td>'+(r.arrived_at?'<td class="r">'+usd$(r.arrived_usd||0)+'</td>':'')+'</tr></tfoot></table>'+
      '<p class="nt">· 학부모에게 받은 캠프비에서 소개 수수료와 인투유학 수수료를 뺀 금액을 미국 현지 프로그램 운영사('+esc(C.us.name+(C.us.dba?' DBA '+C.us.dba:''))+')에 실비로 지급했어요.<br>· 첨부 증빙: Invoice '+esc('INV-'+(r.ref_no||''))+(r.arrived_at?' · Receipt '+esc('RCT-'+(r.ref_no||'')):'')+(r.memo?'<br>· 메모: '+esc(r.memo):'')+'</p>'+
      '<div class="sig"><div>작성 · '+esc(C.kr.name)+'</div><div>확인</div></div></div>'}
  function docInv(r,receipt){const C=S.cfg,U$=C.us,K=C.kr,al=(r.alloc||[]).filter(a=>Number(a.amount)>0),U=usdOf(r),pg=progsOf(r),no=(receipt?'RCT-':'INV-')+(r.ref_no||''),usd=Number(r.arrived_usd)||0,sum=al.reduce((t,a)=>t+Number(a.amount),0);
    const ln=(k,v)=>v?'<div class="ln"><span class="lk">'+k+'</span><span>'+v+'</span></div>':'';
    return '<div class="doc q"><div class="qtop"><div class="qtitle"><h1>'+(receipt?'RECEIPT':'INVOICE')+'</h1><div class="qsub">'+(receipt?'영 수 증':'청 구 서')+'</div></div>'+
      '<div class="qbrand"><div class="co">'+esc(U$.name)+'</div><div class="dba">'+esc((U$.dba?U$.dba+' · ':'')+U$.name+' DBA')+'</div>'+[U$.addr,U$.email,U$.tel,U$.ein&&'EIN '+U$.ein].filter(Boolean).map(t=>'<div class="dba">'+esc(t)+'</div>').join('')+'</div></div>'+
      '<div class="qmeta"><div class="qbox"><div class="bk">'+(receipt?'받은 곳 / RECEIVED FROM':'청구 대상 / BILL TO')+'</div>'+ln('회사',esc(K.name))+ln('대표자',esc(K.ceo))+ln('사업자번호',esc(K.bizno))+ln('주소',esc(K.addr))+ln('연락처',esc([K.tel,K.email].filter(Boolean).join(' · ')))+'</div>'+
      '<div class="qbox"><div class="bk">'+(receipt?'영수 정보 / RECEIPT INFO':'청구 정보 / INVOICE INFO')+'</div>'+ln(receipt?'Receipt No.':'Invoice No.',esc(no))+ln(receipt?'받은 날':'발행일',receipt?dEn(r.arrived_at)+' <small>('+dKo(r.arrived_at)+')</small>':dEn(r.date)+' <small>('+dKo(r.date)+')</small>')+ln('송금 번호','<b>'+esc(r.ref_no||'')+'</b>')+(receipt?ln('Invoice No.',esc('INV-'+(r.ref_no||''))):'')+ln('프로그램',esc(pg.join(', ')))+'</div></div>'+
      '<table class="qt"><thead><tr><th style="width:28px"></th><th>학생 / Student</th><th>프로그램 / Program</th><th class="num">금액 / Amount (KRW)</th>'+(receipt&&usd?'<th class="num">USD</th>':'')+'</tr></thead><tbody>'+
      al.map((a,i)=>'<tr><td class="idx">'+(i+1)+'</td><td class="nw"><b>'+esc(anFull(a))+'</b></td><td>'+esc((a.student_id&&(stuOf(a.student_id)||{}).program)||'')+'<small>'+esc(receipt?'':'U.S. program cost · 미국 현지 운영 실비')+'</small></td><td class="num">₩'+won(a.amount)+'</td>'+(receipt&&usd?'<td class="num">'+(U[i]!=null?usd$(U[i]):'')+'</td>':'')+'</tr>').join('')+'</tbody></table>'+
      (receipt?'<div class="paid">PAID</div>':'')+
      '<div class="qtot">'+'<div class="tr"><span>학생 '+al.filter(a=>a.student_id).length+'명 합계 / Subtotal</span><span class="v">₩'+won(sum)+'</span></div>'+
        (receipt&&usd?'<div class="tr"><span>미국 통장 입금 / Credited (USD)</span><span class="v">'+usd$(usd)+'</span></div><div class="tr"><span>적용 환율 / Rate</span><span class="v">₩'+(Math.round(Number(r.amount)/usd*100)/100).toLocaleString('ko-KR')+' / $1</span></div>':'')+
        '<div class="tr grand"><span>'+(receipt?'받은 금액 / Total Received':'청구 금액 / Total Due')+'</span><span class="v">₩'+won(sum)+'</span></div></div>'+
      '<div class="qsec"><div class="bk">내용 / DESCRIPTION</div><p>'+esc(C.purpose_en)+'<br><span class="mu">'+esc(C.purpose)+'</span></p></div>'+
      (receipt?'<div class="qsec"><div class="bk">영수 확인 / ACKNOWLEDGEMENT</div><p>Received in full from '+esc(K.name)+' by international wire transfer (reference '+esc(r.ref_no||'')+')'+(usd?'; '+usd$(usd)+' credited to our U.S. account on '+dEn(r.arrived_at):'')+'. Bank charges, if any, were deducted by the banks.<br><span class="mu">위 금액을 해외송금으로 모두 받았습니다 (송금 번호 '+esc(r.ref_no||'')+').</span></p></div>'
        :'<div class="qsec"><div class="bk">결제 안내 / PAYMENT</div><p>International wire transfer in KRW. Please write <b>'+esc(r.ref_no||'')+'</b> in the remittance message.'+(U$.bank?'<br>'+esc(U$.bank).replace(/\n/g,'<br>'):'')+'<br><span class="mu">해외송금 메모(받는 분께 메시지)에 송금 번호 '+esc(r.ref_no||'')+'를 꼭 적어 주세요.</span></p></div>')+
      '<div class="qsig"><div>'+(/^data:image\/(png|jpeg|webp);base64,/.test(U$.sign||'')?'<img class="sg" src="'+U$.sign+'" alt="signature">':'')+esc(U$.signer||'')+'<small>'+esc((U$.title||'Authorized Signatory')+' · '+(U$.dba||U$.name))+'</small></div></div>'+
      '<div class="qfoot">'+esc((U$.dba?U$.dba+' · ':'')+U$.name+' DBA')+' · '+esc(U$.addr)+'</div></div>'}
  const DOC_CSS='*{box-sizing:border-box}body{margin:0;background:#eef2f9;font-family:Pretendard,-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;color:#141c2b;font-size:13px;line-height:1.55}'+
    '.bar{position:sticky;top:0;background:#141c2b;color:#fff;padding:10px 16px;display:flex;gap:10px;align-items:center;z-index:2}.bar b{flex:1}.bar button{height:34px;border-radius:8px;border:0;padding:0 14px;font:inherit;font-weight:700;cursor:pointer;background:#fff;color:#141c2b}'+
    '.doc{background:#fff;width:210mm;min-height:297mm;margin:18px auto;padding:18mm 16mm;position:relative;page-break-after:always}.doc:last-child{page-break-after:auto}'+
    '.dh{display:flex;justify-content:space-between;gap:20px;border-bottom:3px solid #1f3f73;padding-bottom:12px;margin-bottom:16px}.co{font-size:18px;font-weight:800}.ad{font-size:11px;color:#556;max-width:105mm}'+
    '.tt{text-align:right}.tt h1{margin:0;font-size:24px;letter-spacing:.04em;color:#1f3f73}.tt .ko{font-size:12px;color:#556}.tt .no{font-size:12px;font-weight:700;margin-top:4px}'+
    'h2{font-size:14px;margin:18px 0 6px}table{width:100%;border-collapse:collapse}.kv th,.kv td{border:1px solid #cfd6e0;padding:7px 9px;text-align:left;vertical-align:top}.kv th{background:#f3f6fa;width:22%;font-weight:700;font-size:12px}'+
    'th small,td small{display:block;font-weight:400;color:#667;font-size:10.5px}.it{margin-top:14px}.it th,.it td{border-bottom:1px solid #dfe4ea;padding:7px 8px;text-align:left}.it thead th{background:#1f3f73;color:#fff;font-size:12px}.it thead th small{color:#d6def0}'+
    '.it .r{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.it .sm{font-size:11px;color:#556}.it .nw{white-space:nowrap}.it tfoot td{font-weight:800;border-top:2px solid #141c2b;border-bottom:0;font-size:14px}'+
    '.nt{font-size:11.5px;color:#445;margin-top:14px}.sig{display:flex;gap:40px;margin-top:46px}.sig div{flex:1;border-top:1px solid #141c2b;padding-top:6px;font-size:12px;min-height:30px}.sig.one{justify-content:flex-end}.sig.one div{flex:0 0 70mm}'+
    '.paid{float:right;margin:16px 6mm 0 12px;border:4px solid #1f7a4d;color:#1f7a4d;font-size:30px;font-weight:900;padding:4px 18px;border-radius:8px;transform:rotate(-10deg);opacity:.85;letter-spacing:.1em}'+
    '.ldg-bk{width:100%;border-collapse:collapse;font-size:13px;margin:6px 0 12px}.ldg-bk td{padding:8px 6px;border-bottom:1px solid #dfe4ea}.ldg-bk td.r{text-align:right;white-space:nowrap}.ldg-bk tr.t td{font-weight:800;border-top:2px solid #141c2b;font-size:15px}.ldg-bk tr.m td{color:#667;font-size:12px}.ldg-bk tr.w td{color:#8a5410}.ldg-bkh{font-weight:700;color:#556;margin:14px 0 2px}.res{background:#f3f6fa;border-radius:8px;padding:10px 12px;margin-top:8px}.ldg-note{font-size:11.5px;color:#556}'+
    '.q{color:#15294d;padding:15mm 15mm 12mm}.qtop{display:flex;justify-content:space-between;align-items:flex-start;gap:30px;border-bottom:3px solid #1f3f73;padding-bottom:16px;margin-bottom:18px}'+
    '.qtitle h1{font-family:Fraunces,Pretendard,serif;font-size:40px;letter-spacing:1px;color:#1f3f73;font-weight:600;line-height:1;margin:0}.qsub{color:#6e7891;font-size:12px;letter-spacing:4px;margin-top:8px}'+
    '.qbrand{text-align:right;font-size:12px;color:#3e4a5b}.qbrand .co{font-weight:700;color:#15294d;font-size:15px}.qbrand .dba{color:#6e7891;font-size:11.5px}'+
    '.qmeta{display:grid;grid-template-columns:1fr 1fr;gap:22px;margin-bottom:18px}.bk{font-size:10px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#1f3f73;margin-bottom:8px;border-bottom:1px solid #dde3ec;padding-bottom:6px}'+
    '.ln{display:flex;gap:10px;padding:2px 0;font-size:12.5px}.ln .lk{flex:0 0 76px;color:#6e7891;font-weight:600;font-size:11.5px}.ln small{color:#6e7891}'+
    '.qt thead th{background:#1f3f73;color:#fff;font-size:11.5px;font-weight:600;padding:10px 12px;text-align:left}.qt th.num,.qt td.num{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.qt tbody td{border-bottom:1px solid #dde3ec;padding:9px 12px;font-size:12.5px;vertical-align:top}.qt td small{display:block;color:#6e7891;font-size:10.5px}.qt td.idx{color:#6e7891;text-align:center}.qt .nw{white-space:nowrap}'+
    '.qtot{margin:10px 0 0 auto;width:330px;font-size:12.5px}.qtot .tr{display:flex;justify-content:space-between;gap:10px;padding:7px 4px;border-bottom:1px solid #dde3ec}.qtot .v{font-variant-numeric:tabular-nums;font-weight:600;white-space:nowrap}.qtot .grand{border-bottom:0;border-top:2px solid #1f3f73;margin-top:4px;padding-top:12px;font-size:15px;font-weight:700;color:#1f3f73}'+
    '.qsec{margin-top:16px}.qsig{margin-top:52px!important}.qsec p{margin:0;font-size:12px;color:#3e4a5b;line-height:1.6}.qsec .mu{color:#6e7891}.qsig{display:flex;justify-content:flex-end;margin-top:34px}.qsig div{flex:0 0 72mm;border-top:1px solid #15294d;padding-top:6px;font-size:12.5px;min-height:30px;position:relative}.qsig .sg{position:absolute;left:0;bottom:calc(100% - 6px);height:15mm;max-width:70mm;object-fit:contain;object-position:left bottom}.qsig small{display:block;color:#6e7891;font-size:11px}'+
    '.qfoot{margin-top:22px;color:#6e7891;font-size:10.5px;text-align:center}.q .paid{float:left;margin:14px 0 0 4px}'+
    '@page{size:A4;margin:0}@media print{body{background:#fff}.bar{display:none}.doc{margin:0;box-shadow:none}}';
  function openDoc(title,body){const w=window.open('','_blank');if(!w){alert('팝업이 막혀 있어요. 브라우저에서 이 사이트의 팝업을 허용해 주세요.');return}
    w.document.write('<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>'+esc(title)+'</title><link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,600&display=swap"><style>'+DOC_CSS+'</style></head><body><div class="bar"><b>'+esc(title)+'</b><button onclick="print()">인쇄 · PDF로 저장</button></div>'+body+'</body></html>');w.document.close()}
  function openDocs(r,kinds){const t={exp:'해외송금 지출 내역서',inv:'Invoice',rct:'Receipt'};
    openDoc(kinds.map(k=>t[k]).join(' · ')+' — '+(r.ref_no||''),kinds.map(k=>k==='exp'?docExp(r):docInv(r,k==='rct')).join(''))}
  function docsModal(r){const m=modal(),arr=!!r.arrived_at,miss=!S.cfg.kr.bizno;
    const card=(k,who,cls,t,d,dis)=>'<div class="ldg-dc"><div><span class="who '+cls+'">'+who+'</span><b>'+t+'</b><small>'+d+'</small></div><button type="button" class="ldg-btn'+(dis?'':' pri')+'" data-doc="'+k+'" data-rid="'+esc(r.id)+'"'+(dis?' disabled':'')+'>열기</button></div>';
    m.innerHTML='<div class="ldg-box"><h3>증빙 서류 · '+esc(r.ref_no||'')+'</h3><p class="sub">'+md(r.date)+' 송금 '+won(r.amount)+'원 · '+(r.alloc||[]).filter(a=>a.student_id).length+'명. 열고 ‘인쇄 · PDF로 저장’을 누르면 돼요.</p>'+
      (miss?'<div class="ldg-pool" style="margin:0 0 10px"><span>인투유학 사업자 정보(사업자등록번호·주소)가 비어 있어요. 서류에 들어가도록 먼저 적어 주세요.</span><button type="button" class="ldg-btn" data-cfg>회사 정보 적기</button></div>':'')+
      '<div class="ldg-docs">'+card('exp','인투유학 보관','kr','해외송금 지출 내역서','어떤 용도로, 어느 학생 몫을 미국에 보냈는지 — 인투유학 비용 처리용')+
      card('inv','IM EDU → 인투유학','','Invoice (청구서)','미국팀이 인투유학에 청구한 학생별 현지 운영 실비 — 송금일 기준 발행')+
      card('rct','IM EDU → 인투유학','','Receipt (영수증)',arr?'미국 통장에 '+dKo(r.arrived_at)+' 도착 · '+usd$(r.arrived_usd||0)+' 받음':'미국 도착 확인 후 발급돼요',!arr)+'</div>'+
      '<div class="ldg-foot"><button type="button" class="ldg-btn" data-cfg style="margin-right:auto">회사 정보 고치기</button><button type="button" class="ldg-btn" data-doc="all" data-rid="'+esc(r.id)+'">'+(arr?'세 장':'두 장')+' 한 번에</button><button type="button" class="ldg-btn" data-close>닫기</button></div></div>';
    m.classList.add('on')}
  function cfgForm(){const m=modal(),C=S.cfg;const f=(k,l,v,full,ph)=>'<label class="ldg-f'+(full?' full':'')+'">'+l+'<input name="'+k+'" maxlength="200" value="'+esc(v||'')+'"'+(ph?' placeholder="'+esc(ph)+'"':'')+'></label>';
    m.innerHTML='<form class="ldg-box"><h3>증빙 서류 회사 정보</h3><p class="sub">송금 내역서 · Invoice · Receipt에 들어가요. 인투유학 담당자와 본사 모두 고칠 수 있어요.</p>'+
      '<div class="ldg-bkh">인투유학 (돈을 보내는 곳)</div><div class="ldg-g">'+f('kr_name','상호',C.kr.name)+f('kr_ceo','대표자',C.kr.ceo)+f('kr_bizno','사업자등록번호',C.kr.bizno,0,'000-00-00000')+f('kr_tel','전화',C.kr.tel)+f('kr_addr','주소',C.kr.addr,1)+f('kr_email','이메일',C.kr.email,1)+'</div>'+
      '<div class="ldg-bkh">IM America · IM EDU (미국 · Invoice · Receipt 발행)</div><div class="ldg-g">'+f('us_name','Company',C.us.name)+f('us_dba','DBA (영업명)',C.us.dba)+f('us_ein','EIN',C.us.ein)+f('us_addr','Address',C.us.addr,1)+f('us_email','Email',C.us.email)+f('us_tel','Phone',C.us.tel)+f('us_signer','서명자 이름',C.us.signer,0,'예: Jane Kim')+f('us_title','직함',C.us.title,0,'예: CEO')+
      '<div class="ldg-f full">서명 이미지 (Invoice · Receipt 서명란)<div class="ldg-sgw"><span data-sgp>'+(C.us.sign?'<img src="'+esc(C.us.sign)+'" alt="서명">':'<i>없음</i>')+'</span><label class="ldg-btn">이미지 고르기<input type="file" accept="image/png,image/jpeg" data-sgf hidden></label><button type="button" class="ldg-btn" data-sgx>지우기</button></div><span class="hint">흰 바탕은 자동으로 투명하게 바꿔요.</span></div>'+
      '<label class="ldg-f full">받는 계좌 (Invoice에 표시 · 선택)<textarea name="us_bank" maxlength="500" placeholder="Bank / Account name / Account no. / SWIFT">'+esc(C.us.bank||'')+'</textarea></label></div>'+
      '<div class="ldg-bkh">송금 용도 문구</div><div class="ldg-g">'+f('purpose','한국어',C.purpose,1)+f('purpose_en','English',C.purpose_en,1)+'</div>'+
      '<div class="ldg-err" data-err></div><div class="ldg-foot"><button type="button" class="ldg-btn" data-close>취소</button><button type="submit" class="ldg-btn pri">저장</button></div></form>';
    m.classList.add('on');const fm=m.querySelector('form');let sign=C.us.sign||'';
    const sgp=()=>{fm.querySelector('[data-sgp]').innerHTML=sign?'<img src="'+esc(sign)+'" alt="서명">':'<i>없음</i>'};
    fm.querySelector('[data-sgx]').onclick=()=>{sign='';sgp()};
    fm.querySelector('[data-sgf]').onchange=e=>{const fl=e.target.files&&e.target.files[0];if(!fl)return;const rd=new FileReader();rd.onload=()=>{const im=new Image();im.onload=()=>{
      const h=Math.min(110,im.height),w=Math.round(im.width*h/im.height),cv=document.createElement('canvas');cv.width=w;cv.height=h;const cx=cv.getContext('2d');cx.drawImage(im,0,0,w,h);
      const d=cx.getImageData(0,0,w,h),px=d.data;for(let i=0;i<px.length;i+=4){const v=(px[i]+px[i+1]+px[i+2])/3;px[i+3]=v>235?0:Math.min(255,Math.round((235-v)*255/150));px[i]=20;px[i+1]=24;px[i+2]=40}
      cx.putImageData(d,0,0);sign=cv.toDataURL('image/png');sgp()};im.src=rd.result};rd.readAsDataURL(fl)};
    fm.addEventListener('submit',async e=>{e.preventDefault();const g=k=>String(fm[k].value).trim();
      const v={kr:{name:g('kr_name')||'인투유학',ceo:g('kr_ceo'),bizno:g('kr_bizno'),addr:g('kr_addr'),tel:g('kr_tel'),email:g('kr_email')},us:{name:g('us_name')||'IM America Group Corp',dba:g('us_dba'),ein:g('us_ein'),addr:g('us_addr'),email:g('us_email'),tel:g('us_tel'),signer:g('us_signer'),title:g('us_title'),bank:g('us_bank'),sign},purpose:g('purpose'),purpose_en:g('purpose_en')};
      const bt=fm.querySelector('[type=submit]');bt.disabled=true;
      const res=await sb.from('into_config').upsert({key:'docs',value:v},{onConflict:'key'});bt.disabled=false;
      if(res.error){fm.querySelector('[data-err]').textContent='저장하지 못했어요: '+res.error.message;return}
      S.cfg=docCfg(v);m.classList.remove('on')})}
  function csv(){
    const q=c=>{const s=String(c??'');return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};let head,lines,name;
    if(S.tab==='split'){head=['프로그램','학생','학부모','받은 캠프비','소개처','소개 수수료','소개 수수료 상태','인투유학','인투유학 상태','미국 송금','송금한 금액','송금일'];
      lines=S.split.map(x=>[x.program||'',x.name,x.parent||'',x.received,x.ref_name||'',x.ref_fee,x.ref_status||'',x.mk_fee,x.mk_status||'',x.remit,x.remitted,x.remit_paid_at||'']);name='분배_송금_'+today()}
    else{const all=calc().filter(x=>!S.month||String(x.r.date).slice(0,7)===S.month);
      head=['구분','입금일자','입금자명','학생','항목','입금액','소개처','출금일자','송금 번호','미국본부','수수료 지급','학생 환불','한국 은행 수수료','내용','통장 잔액 (장부)','메모'];
      lines=all.map(x=>{const r=x.r,k=r.kind,i=k==='in',al=(r.alloc||[]).map(a=>anFull(a)+' '+a.amount).join(' · ');
        if(k==='swap')return ['대체 처리','','','','','','',r.date,(r.meta&&r.meta.refs||[]).join(' '),'','','','',(r.meta&&r.meta.from_name?r.meta.from_name+' 취소분 → ':'미배정 → ')+al,x.bal,r.memo||''];
        if(r.synthetic)return [k==='refpay'?'소개 수수료 지급':'인투유학 수수료','','','','','','',r.date,'','',r.amount,'','',(k==='refpay'?r.payee+' · ':'')+r.who.join(', '),x.bal,''];
        if(k==='refund')return ['환불','','',an(r),'','','',r.date,'','','',r.amount,'','',x.bal,r.memo||''];
        return [i?'입금':'미국 송금',i?r.date:'',i?(r.payer||''):'',i&&x.s?x.s.name:'',i?(r.item||''):'',i?r.amount:'',i?x.refName:'',i?'':r.date,i?'':(r.ref_no||''),i?'':r.amount,'','',i?'':(r.fee||0),i?'':al,x.bal,r.memo||'']});
      name='인투유학_거래내역_'+(S.month||today())}
    const blob=new Blob(['\ufeff'+[head,...lines].map(l=>l.map(q).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name+'.csv';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);}
  function printIt(){const t=root().querySelector('[data-print-t]');if(!t)return;const w=window.open('','_blank');if(!w)return;
    const c=t.cloneNode(true);c.querySelectorAll('input').forEach(i=>{i.replaceWith(document.createTextNode(won(i.value)))});c.querySelectorAll('button').forEach(b=>{if(b.matches('.ldg-open'))b.remove();else b.replaceWith(document.createTextNode(' '+b.textContent))});
    const title=S.tab==='split'?'학생별 분배 · 송금 현황':'인투유학 한국본부 / 미국본부간 거래 내역서';
    w.document.write('<!doctype html><meta charset="utf-8"><title>'+title+'</title><style>body{font-family:-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;margin:24px;color:#111}h1{text-align:center;font-size:20px;margin:0 0 4px}p{text-align:right;margin:0 0 10px;font-size:12px}table{width:100%;border-collapse:collapse;font-size:11.5px}th,td{border:1px solid #333;padding:5px 6px;white-space:nowrap}th{background:#f1f3f6}.r{text-align:right}.ldg-tag{margin-left:4px;font-size:10px;color:#555}.sub{display:block;font-size:10px;color:#555}small{margin-left:4px;color:#555}tfoot td,.gh td{font-weight:700}.gh td{background:#f6f7f9}.neg{color:#c00}</style>'+
      '<h1>'+title+'</h1><p>'+(S.tab!=='split'&&S.month?S.month.replace('-','년 ')+'월 · ':'')+today().replace(/-/g,'.')+'</p>'+c.outerHTML);
    w.document.close();setTimeout(()=>{w.focus();w.print()},300);}
  async function setSplit(sid,k,amount,paid){
    const res=await sb.rpc('into_split_set',{p_student:sid,p_kind:k,p_amount:amount,p_paid:paid});
    if(res.error){alert('저장하지 못했어요: '+res.error.message);return}
    await changed();
  }

  el.onclick=async e=>{
    const tb=e.target.closest('[data-tab]');if(tb){S.tab=tb.dataset.tab;S.q='';try{localStorage.setItem('ldg-tab',S.tab)}catch(_){}draw();return}
    const n=e.target.closest('[data-new]');if(n)return n.dataset.new==='in'?inForm(null):outForm(null,S.sel);
    if(e.target.closest('[data-rsend]'))return outForm(null,S.sel);
    const swb=e.target.closest('[data-swap]');if(swb)return swapForm(swb.dataset.swap);
    const ub=e.target.closest('[data-undo]');if(ub)return undoSwap(ub.dataset.undo);
    const spb=e.target.closest('[data-swprint]');if(spb){const r=S.rows.find(x=>x.id===spb.dataset.swprint);if(r)printSwap(r);return}
    const cp=e.target.closest('[data-copy]');if(cp){const t=cp.dataset.copy;try{await navigator.clipboard.writeText(t)}catch(_){const ta=document.createElement('textarea');ta.value=t;document.body.appendChild(ta);ta.select();try{document.execCommand('copy')}catch(__){}ta.remove()}const o2=cp.textContent;cp.textContent='복사됨';setTimeout(()=>{cp.textContent=o2},1200);return}
    const ar=e.target.closest('[data-arr]');if(ar){const r=S.rows.find(x=>x.id===ar.dataset.arr);if(r)arriveForm(r);return}
    const ua=e.target.closest('[data-unarr]');if(ua){if(!confirm('도착 확인을 취소할까요?'))return;const res=await sb.from('into_ledger').update({arrived_at:null,arrived_usd:null,arrive_memo:null}).eq('id',ua.dataset.unarr);if(res.error){alert('저장하지 못했어요: '+res.error.message);return}return changed()}
    if(e.target.closest('[data-bank]'))return bankForm();
    const dcb=e.target.closest('[data-docs]');if(dcb){const r=S.rows.find(x=>x.id===dcb.dataset.docs);if(r)docsModal(r);return}
    const db=e.target.closest('[data-doc]');if(db){const r=S.rows.find(x=>x.id===db.dataset.rid);if(r)openDocs(r,db.dataset.doc==='all'?(r.arrived_at?['exp','inv','rct']:['exp','inv']):[db.dataset.doc]);return}
    if(e.target.closest('[data-cfg]'))return cfgForm();
    if(e.target.closest('[data-rclear]')){S.sel.clear();draw();return}
    if(e.target.closest('[data-csv]'))return csv();
    if(e.target.closest('[data-print]'))return printIt();
    const op=e.target.closest('[data-open]');if(op){if(o.onOpen)o.onOpen(op.dataset.open);return}
    const pd=e.target.closest('[data-paid]');if(pd){const on=pd.dataset.on==='1';
      if(on&&!confirm('지급 완료를 취소하고 ‘대기’로 돌릴까요?'))return;
      pd.disabled=true;return setSplit(pd.dataset.sid,pd.dataset.paid,null,!on)}
    if(e.target.closest('[data-close]')||e.target.matches('[data-modal]')){modal().classList.remove('on');return}
    const d=e.target.closest('[data-del]');if(d){const r=S.rows.find(x=>x.id===d.dataset.del);
      if(r&&r.kind==='out'&&S.rows.some(x=>x.kind==='swap'&&x.meta&&x.meta.after&&x.meta.after[r.id])){alert('이 송금은 대체 처리에 쓰였어요. 그 대체 처리를 먼저 되돌려 주세요.');return}
      if(!confirm(r&&r.kind==='out'?'이 송금 기록을 삭제할까요?\n(포함된 학생들은 다시 ‘송금 대기’가 돼요)':r&&r.kind==='refund'?'이 환불 기록을 삭제할까요?\n(학생 결제의 환불 기록도 함께 지워져요)':'이 입금 기록을 삭제할까요?\n(장부가 만든 학생 결제 기록도 함께 지워져요)'))return;
      const res=await sb.from('into_ledger').delete().eq('id',d.dataset.del);if(res.error){alert('삭제하지 못했어요: '+res.error.message);return}
      modal().classList.remove('on');return changed()}
    if(e.target.closest('.ldg-box'))return;
    const row=e.target.closest('tr[data-id],.ldg-c[data-id]');if(row){const r=S.rows.find(x=>x.id===row.dataset.id);if(r)({in:inForm,out:outForm,swap:swapDoc,refund:refundForm}[r.kind]||inForm)(r)}
  };
  el.onchange=e=>{
    if(e.target.matches('[data-month]')){S.month=e.target.value;draw();return}
    if(e.target.matches('[data-prog]')){S.prog=e.target.value;draw();return}
    if(e.target.matches('[data-rsel]')){const id=e.target.dataset.rsel;e.target.checked?S.sel.add(id):S.sel.delete(id);draw();return}
    if(e.target.matches('[data-rselall]')){const q=S.q.trim().toLowerCase();const vis=S.split.filter(x=>left(x)>0&&(!S.prog||(x.program||'(프로그램 없음)')===S.prog)&&(!q||[x.name,x.parent,x.ref_name].join(' ').toLowerCase().includes(q)));
      vis.forEach(x=>e.target.checked?S.sel.add(x.id):S.sel.delete(x.id));draw();return}
    const a=e.target.closest('[data-amt][data-sid]');if(a){const x=S.split.find(s=>s.id===a.dataset.sid);if(!x)return;
      const k=a.dataset.amt,v=Math.max(0,Number(a.value)||0),st=k==='ref'?x.ref_status:x.mk_status;
      if(v===Number(k==='ref'?x.ref_fee:x.mk_fee))return;
      setSplit(x.id,k,v,st==='지급 완료'||st==='완료')}
  };
  el.onkeydown=e=>{if(e.key==='Enter'&&e.target.matches('[data-amt][data-sid]')){e.preventDefault();e.target.blur()}};
  el.oninput=e=>{if(e.target.matches('[data-q]')){S.q=e.target.value;const pos=e.target.selectionStart;draw();const i=root().querySelector('[data-q]');if(i){i.focus();try{i.setSelectionRange(pos,pos)}catch(_){}}}};
  load();
  return {reload:load};
}
window.LEDGER={mount};
})();
