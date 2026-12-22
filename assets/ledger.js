/* 인투유학 입금·송금 장부 — 인투유학 담당자(into.html)와 우리 재정(admin 캠프 매출·정산)이 같은 화면을 씀
   LEDGER.mount(el, {sb, title?})
   · 입금: 날짜 · 입금자명 · 금액 · 학생 연결(→ 학생 결제에 자동 반영) · 소개처 · 소개 수수료
   · 미국 송금: 날짜 · 미국본부로 보낸 금액 · 해외송금 수수료
   · 미결제 = 입금 − 소개 수수료 − 미국 송금 − 송금 수수료 (누적) */
(function(){
const CSS=`
.ldg{--ldg-line:#e4e8ef;--ldg-ink:#141c2b;--ldg-muted:#6b7487;--ldg-navy:#2C4C8C;--ldg-soft:#f6f8fb;color:var(--ldg-ink);font-size:.92rem}
.ldg *{box-sizing:border-box}
.ldg-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}
.ldg-head h2{margin:0;font-size:1.15rem}
.ldg-head p{margin:4px 0 0;color:var(--ldg-muted);font-size:.84rem}
.ldg-acts{display:flex;gap:8px;flex-wrap:wrap}
.ldg-btn{height:38px;padding:0 14px;border-radius:10px;border:1px solid var(--ldg-line);background:#fff;font:inherit;font-size:.86rem;font-weight:600;color:var(--ldg-ink);cursor:pointer;display:inline-flex;align-items:center;gap:6px;white-space:nowrap}
.ldg-btn.pri{background:var(--ldg-navy);border-color:var(--ldg-navy);color:#fff}
.ldg-btn.out{background:#fff7ec;border-color:#f1d9b6;color:#8a5410}
.ldg-btn:disabled{opacity:.5;cursor:default}
.ldg-sum{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px;margin-bottom:14px}
.ldg-sum div{background:#fff;border:1px solid var(--ldg-line);border-radius:14px;padding:12px 14px;min-width:0}
.ldg-sum small{display:block;color:var(--ldg-muted);font-size:.76rem;margin-bottom:4px}
.ldg-sum b{font-size:1.08rem;font-variant-numeric:tabular-nums;white-space:nowrap}
.ldg-sum .due{background:#fff7ec;border-color:#f1d9b6}.ldg-sum .due b{color:#8a5410}
.ldg-sum .neg b{color:#c8412f}
.ldg-filt{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px}
.ldg-filt select,.ldg-filt input{height:36px;border:1px solid var(--ldg-line);border-radius:9px;padding:0 10px;font:inherit;font-size:.86rem;background:#fff;color:var(--ldg-ink)}
.ldg-filt input{min-width:180px;flex:1 1 180px;max-width:280px}
.ldg-tw{background:#fff;border:1px solid var(--ldg-line);border-radius:14px;overflow:auto}
.ldg-t{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums;min-width:920px}
.ldg-t th,.ldg-t td{padding:9px 10px;border-bottom:1px solid var(--ldg-line);text-align:left;white-space:nowrap;font-size:.86rem}
.ldg-t thead th{background:var(--ldg-soft);color:var(--ldg-muted);font-weight:600;font-size:.78rem}
.ldg-t thead tr:first-child th{text-align:center;color:var(--ldg-ink);font-size:.82rem}
.ldg-t .r{text-align:right}
.ldg-t .sep{border-left:2px solid var(--ldg-line)}
.ldg-t tbody tr{cursor:pointer}
.ldg-t tbody tr:hover{background:#fafbfd}
.ldg-t tr.out td.sep,.ldg-t tr.out td.sep~td{background:#fffaf2}
.ldg-t td small{color:var(--ldg-muted);font-size:.76rem;margin-left:6px}
.ldg-t tfoot td{font-weight:700;background:var(--ldg-soft);border-bottom:0}
.ldg-t .neg{color:#c8412f}
.ldg-t .tag{display:inline-block;font-size:.7rem;font-weight:600;border-radius:999px;padding:1px 7px;margin-left:6px;background:#e8eef9;color:var(--ldg-navy)}
.ldg-t .tag.no{background:#f2f4f7;color:var(--ldg-muted)}
.ldg-empty{padding:28px;text-align:center;color:var(--ldg-muted)}
.ldg-cards{display:none}
.ldg-modal{position:fixed;inset:0;background:rgba(16,24,40,.42);display:none;align-items:flex-start;justify-content:center;z-index:200;padding:40px 16px;overflow:auto}
.ldg-modal.on{display:flex}
.ldg-box{background:#fff;border-radius:18px;width:min(560px,100%);padding:20px 20px 18px;box-shadow:0 24px 60px rgba(16,24,40,.25)}
.ldg-box h3{margin:0 0 4px;font-size:1.05rem}
.ldg-box .sub{color:var(--ldg-muted);font-size:.82rem;margin:0 0 14px}
.ldg-g{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.ldg-f{display:flex;flex-direction:column;gap:5px;font-size:.8rem;color:var(--ldg-muted);min-width:0}
.ldg-f.full{grid-column:1/-1}
.ldg-f input,.ldg-f select,.ldg-f textarea{height:40px;border:1px solid #d6dce6;border-radius:9px;padding:0 10px;font:inherit;font-size:16px;color:var(--ldg-ink);background:#fff;width:100%}
.ldg-f textarea{height:64px;padding:8px 10px;resize:vertical}
.ldg-f .hint{font-size:.76rem;color:var(--ldg-muted)}
.ldg-f .hint.ok{color:#1f7a4d}
.ldg-foot{display:flex;gap:8px;justify-content:flex-end;margin-top:16px;flex-wrap:wrap}
.ldg-foot .del{margin-right:auto;color:#c8412f}
.ldg-err{color:#c8412f;font-size:.84rem;margin-top:8px;min-height:1em}
@media(max-width:860px){ .ldg-sum{grid-template-columns:repeat(2,minmax(0,1fr))} .ldg-sum .due{grid-column:1/-1} }
@media(max-width:640px){
  .ldg-tw{display:none} .ldg-cards{display:flex;flex-direction:column;gap:8px}
  .ldg-c{background:#fff;border:1px solid var(--ldg-line);border-radius:14px;padding:12px 14px;display:grid;grid-template-columns:1fr auto;gap:2px 10px;cursor:pointer}
  .ldg-c.out{background:#fffaf2;border-color:#f1d9b6}
  .ldg-c .k{font-size:.74rem;color:var(--ldg-muted)} .ldg-c .a{font-weight:700;text-align:right;font-variant-numeric:tabular-nums}
  .ldg-c .n{font-weight:600} .ldg-c .s{font-size:.78rem;color:var(--ldg-muted)} .ldg-c .bal{font-size:.76rem;color:var(--ldg-muted);text-align:right}
  .ldg-g{grid-template-columns:1fr} .ldg-filt input{max-width:none}
  .ldg-head .ldg-acts{width:100%} .ldg-head .ldg-acts .ldg-btn{flex:1 1 auto;justify-content:center}
}`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const won=n=>(Number(n)||0).toLocaleString('ko-KR');
const wonS=n=>{const v=Number(n)||0;return v<0?'('+won(-v)+')':won(v)};
const md=d=>{if(!d)return '';const [y,m,dd]=String(d).split('-');return Number(m)+'월 '+Number(dd)+'일'};
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const ITEMS=['계약금','잔금','캠프비','항공비','기타'];

function mount(el,o){
  if(!el)return; const sb=o.sb;
  if(!document.getElementById('ldg-css')){const st=document.createElement('style');st.id='ldg-css';st.textContent=CSS;document.head.appendChild(st)}
  const S={rows:[],stu:[],month:'',q:'',err:''};
  el.innerHTML='<div class="ldg"><div class="ldg-empty">장부를 불러오는 중…</div></div>';
  const root=()=>el.querySelector('.ldg');

  async function load(){
    const [a,b]=await Promise.all([
      sb.from('into_ledger').select('*').order('date',{ascending:true}).order('created_at',{ascending:true}),
      sb.rpc('into_ledger_students')]);
    if(a.error){root().innerHTML='<div class="ldg-empty">장부를 불러오지 못했어요: '+esc(a.error.message)+'</div>';return}
    S.rows=a.data||[];S.stu=(b&&!b.error&&b.data)||[];draw();
  }
  const stuOf=id=>S.stu.find(s=>s.id===id)||null;
  // 행마다 소개처·소개 수수료 (직접 적은 값 > 학생 기준: 그 학생의 첫 입금 줄에만)
  function calc(){
    const firstIn={};
    for(const r of S.rows)if(r.kind==='in'&&r.student_id&&!firstIn[r.student_id])firstIn[r.student_id]=r.id;
    let bal=0;
    return S.rows.map(r=>{const s=r.student_id?stuOf(r.student_id):null;let refName='',refFee=0,auto=false;
      if(r.kind==='in'){refName=r.ref_name||(s&&s.referrer)||'';
        if(r.ref_fee!=null)refFee=Number(r.ref_fee);else if(s&&firstIn[s.id]===r.id){refFee=Number(s.ref_fee)||0;auto=true}
        bal+=Number(r.amount)-refFee}
      else bal-=Number(r.amount)+Number(r.fee||0);
      return {r,s,refName,refFee,auto,bal}});
  }
  function draw(){
    const all=calc();
    const months=[...new Set(S.rows.map(r=>String(r.date).slice(0,7)))].sort().reverse();
    const q=S.q.trim().toLowerCase();
    const list=all.filter(x=>(!S.month||String(x.r.date).slice(0,7)===S.month)&&(!q||[x.r.payer,x.s&&x.s.name,x.s&&x.s.parent,x.refName,x.r.memo].join(' ').toLowerCase().includes(q)));
    const sum=k=>list.reduce((a,x)=>a+k(x),0);
    const tin=sum(x=>x.r.kind==='in'?Number(x.r.amount):0),tref=sum(x=>x.refFee),tout=sum(x=>x.r.kind==='out'?Number(x.r.amount):0),tfee=sum(x=>x.r.kind==='out'?Number(x.r.fee||0):0);
    const due=tin-tref-tout-tfee;
    const who=x=>x.r.kind==='in'?esc(x.r.payer||(x.s&&x.s.parent)||'')+(x.s?'<span class="tag">'+esc(x.s.name)+'</span>':(x.r.payer?'<span class="tag no">학생 미연결</span>':'')):'';
    const rowsH=list.map(x=>{const r=x.r,i=r.kind==='in';
      return '<tr class="'+r.kind+'" data-id="'+esc(r.id)+'">'+
        '<td>'+(i?md(r.date):'')+'</td><td>'+who(x)+(i&&r.item?'<small>'+esc(r.item)+'</small>':'')+'</td><td class="r">'+(i?won(r.amount):'')+'</td><td>'+(i?esc(x.refName):'')+'</td><td class="r">'+(i?(x.refFee?won(x.refFee):'-'):'')+'</td>'+
        '<td class="sep">'+(i?'':md(r.date))+'</td><td class="r">'+(i?'':won(r.amount))+'</td><td class="r">'+(i?'':(Number(r.fee)?won(r.fee):'-'))+'</td>'+
        '<td class="r sep'+(x.bal<0?' neg':'')+'">'+wonS(x.bal)+'</td></tr>'}).join('');
    const cardsH=list.map(x=>{const r=x.r,i=r.kind==='in';
      return '<div class="ldg-c '+r.kind+'" data-id="'+esc(r.id)+'"><span class="k">'+md(r.date)+' · '+(i?'입금':'미국 송금')+'</span><span class="a">'+(i?'+':'−')+won(r.amount)+'</span>'+
        '<span class="n">'+(i?(esc(r.payer||'')+(x.s?' · '+esc(x.s.name):'')):'미국본부')+'</span><span class="bal">미결제 '+wonS(x.bal)+'</span>'+
        '<span class="s">'+(i?[r.item,x.refName&&('소개 '+x.refName+(x.refFee?' '+won(x.refFee):''))].filter(Boolean).map(esc).join(' · '):(Number(r.fee)?'송금 수수료 '+won(r.fee):''))+'</span><span></span></div>'}).join('');
    root().innerHTML=
      '<div class="ldg-head"><div><h2>'+esc(o.title||'인투유학 입금·송금 장부')+'</h2><p>입금을 학생에 연결하면 학생 결제에도 바로 반영돼요. 미결제 = 입금 − 소개 수수료 − 미국 송금 − 송금 수수료</p></div>'+
      '<div class="ldg-acts"><button type="button" class="ldg-btn pri" data-new="in">+ 입금 기록</button><button type="button" class="ldg-btn out" data-new="out">+ 미국 송금 기록</button><button type="button" class="ldg-btn" data-csv>엑셀로 받기</button><button type="button" class="ldg-btn" data-print>인쇄</button></div></div>'+
      '<div class="ldg-sum"><div><small>입금 합계</small><b>'+won(tin)+'</b></div><div><small>소개 수수료</small><b>'+won(tref)+'</b></div><div><small>미국본부 송금</small><b>'+won(tout)+'</b></div><div><small>해외송금 수수료</small><b>'+won(tfee)+'</b></div><div class="due'+(due<0?' neg':'')+'"><small>미결제 (아직 안 보낸 돈)</small><b>'+wonS(due)+'</b></div></div>'+
      '<div class="ldg-filt"><select data-month aria-label="기간"><option value="">전체 기간</option>'+months.map(m=>'<option value="'+m+'"'+(m===S.month?' selected':'')+'>'+m.replace('-','년 ')+'월</option>').join('')+'</select><input data-q placeholder="입금자·학생·소개처 검색" value="'+esc(S.q)+'"></div>'+
      (list.length?'<div class="ldg-tw"><table class="ldg-t"><thead><tr><th colspan="5">입금</th><th colspan="3" class="sep">출금</th><th class="sep"></th></tr>'+
        '<tr><th>입금일자</th><th>입금자명</th><th class="r">입금액</th><th>소개처</th><th class="r">소개수수료</th><th class="sep">출금일자</th><th class="r">미국본부</th><th class="r">해외송금수수료</th><th class="r sep">미결제</th></tr></thead><tbody>'+rowsH+'</tbody>'+
        '<tfoot><tr><td colspan="2">합계</td><td class="r">'+won(tin)+'</td><td></td><td class="r">'+won(tref)+'</td><td class="sep"></td><td class="r">'+won(tout)+'</td><td class="r">'+won(tfee)+'</td><td class="r sep'+(due<0?' neg':'')+'">'+wonS(due)+'</td></tr></tfoot></table></div>'+
        '<div class="ldg-cards">'+cardsH+'</div>'
      :'<div class="ldg-tw" style="display:block"><div class="ldg-empty">'+(S.rows.length?'조건에 맞는 기록이 없어요.':'아직 기록이 없어요. 위의 “+ 입금 기록”으로 시작해 주세요.')+'</div></div>')+
      '<div class="ldg-modal" data-modal></div>';
    S.view={list,tin,tref,tout,tfee,due};
  }
  function form(r,kind){
    kind=r?r.kind:kind;const i=kind==='in';const m=root().querySelector('[data-modal]');
    const stuOpts='<option value="">연결 안 함</option>'+S.stu.map(s=>'<option value="'+esc(s.id)+'"'+(r&&r.student_id===s.id?' selected':'')+'>'+esc(s.name+(s.parent?' (학부모 '+s.parent+')':'')+(s.program?' · '+s.program:''))+'</option>').join('');
    m.innerHTML='<form class="ldg-box" data-form="'+kind+'"><h3>'+(r?'기록 고치기':i?'입금 기록':'미국 송금 기록')+'</h3><p class="sub">'+(i?'통장에 들어온 캠프비를 적어 주세요. 학생을 고르면 그 학생 결제에도 반영돼요.':'미국본부로 보낸 금액과 해외송금 수수료를 적어 주세요.')+'</p>'+
      '<div class="ldg-g">'+
      '<label class="ldg-f">'+(i?'입금일':'송금일')+'<input type="date" name="date" required value="'+esc((r&&r.date)||today())+'"></label>'+
      '<label class="ldg-f">'+(i?'입금액 (원)':'미국본부로 보낸 금액 (원)')+'<input type="number" name="amount" min="0" step="1" required inputmode="numeric" value="'+esc(r?r.amount:'')+'"></label>'+
      (i?'<label class="ldg-f">입금자명<input name="payer" maxlength="80" placeholder="통장에 찍힌 이름" value="'+esc((r&&r.payer)||'')+'"></label>'+
        '<label class="ldg-f">항목<select name="item">'+ITEMS.map(t=>'<option'+(((r&&r.item)||'캠프비')===t?' selected':'')+'>'+t+'</option>').join('')+'</select></label>'+
        '<label class="ldg-f full">학생 연결<select name="student_id">'+stuOpts+'</select><span class="hint" data-shint></span></label>'+
        '<label class="ldg-f">소개처<input name="ref_name" maxlength="80" placeholder="학생 기준 자동" value="'+esc((r&&r.ref_name)||'')+'"></label>'+
        '<label class="ldg-f">소개 수수료 (원)<input type="number" name="ref_fee" min="0" step="1" inputmode="numeric" placeholder="학생 기준 자동" value="'+esc(r&&r.ref_fee!=null?r.ref_fee:'')+'"></label>'
       :'<label class="ldg-f">해외송금 수수료 (원)<input type="number" name="fee" min="0" step="1" inputmode="numeric" value="'+esc(r?r.fee:'')+'"></label><span></span>')+
      '<label class="ldg-f full">메모<textarea name="memo" maxlength="500">'+esc((r&&r.memo)||'')+'</textarea></label></div>'+
      '<div class="ldg-err" data-err></div>'+
      '<div class="ldg-foot">'+(r?'<button type="button" class="ldg-btn del" data-del="'+esc(r.id)+'">삭제</button>':'')+'<button type="button" class="ldg-btn" data-close>취소</button><button type="submit" class="ldg-btn pri">저장</button></div></form>';
    m.classList.add('on');
    const f=m.querySelector('form');
    const hint=()=>{const h=f.querySelector('[data-shint]');if(!h)return;const s=stuOf(f.student_id.value);h.className='hint'+(s?' ok':'');
      h.textContent=s?('저장하면 '+s.name+' 학생 결제에 '+(f.item.value||'')+' 입금으로 반영돼요'+(s.referrer?' · 소개 '+s.referrer+(Number(s.ref_fee)?' '+won(s.ref_fee)+'원 (첫 입금에만)':' · 수수료 없음'):'')):'학생을 고르지 않으면 장부에만 남아요'};
    if(f.student_id){f.student_id.addEventListener('change',hint);f.item.addEventListener('change',hint);hint()}
    setTimeout(()=>{const a=f.querySelector(r?'[name=amount]':'[name=date]');a&&a.focus()},40);
    f.addEventListener('submit',async e=>{e.preventDefault();const g=n=>f[n]?String(f[n].value).trim():'';const num=n=>g(n)===''?null:Math.max(0,Number(g(n))||0);
      const v={kind,date:g('date'),amount:num('amount')??0,memo:g('memo')||null};
      if(i){Object.assign(v,{payer:g('payer')||null,item:g('item')||null,student_id:g('student_id')||null,ref_name:g('ref_name')||null,ref_fee:num('ref_fee')})}
      else v.fee=num('fee')??0;
      if(!v.date||!(v.amount>0)){f.querySelector('[data-err]').textContent='날짜와 금액을 확인해 주세요.';return}
      const bt=f.querySelector('[type=submit]');bt.disabled=true;
      const res=r?await sb.from('into_ledger').update(v).eq('id',r.id):await sb.from('into_ledger').insert(v);
      bt.disabled=false;
      if(res.error){f.querySelector('[data-err]').textContent='저장하지 못했어요: '+res.error.message;return}
      m.classList.remove('on');if(o.onChange)o.onChange();await load();});
  }
  function csv(){const v=S.view;if(!v)return;
    const head=['입금일자','입금자명','학생','항목','입금액','소개처','소개수수료','출금일자','미국본부','해외송금수수료','미결제','메모'];
    const lines=v.list.map(x=>{const r=x.r,i=r.kind==='in';return [i?r.date:'',i?(r.payer||''):'',i&&x.s?x.s.name:'',i?(r.item||''):'',i?r.amount:'',i?x.refName:'',i?x.refFee:'',i?'':r.date,i?'':r.amount,i?'':(r.fee||0),x.bal,r.memo||'']});
    lines.push(['합계','','','',v.tin,'',v.tref,'',v.tout,v.tfee,v.due,'']);
    const q=c=>{const s=String(c??'');return /[",\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s};
    const blob=new Blob(['\ufeff'+[head,...lines].map(l=>l.map(q).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='인투유학_거래내역_'+(S.month||today())+'.csv';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},500);}
  function printIt(){const t=root().querySelector('.ldg-t');if(!t)return;const w=window.open('','_blank');if(!w)return;
    w.document.write('<!doctype html><meta charset="utf-8"><title>인투유학 한국본부 / 미국본부간 거래 내역서</title><style>body{font-family:-apple-system,"Apple SD Gothic Neo","Malgun Gothic",sans-serif;margin:24px;color:#111}h1{text-align:center;font-size:20px;margin:0 0 4px}p{text-align:right;margin:0 0 10px;font-size:12px}table{width:100%;border-collapse:collapse;font-size:11.5px}th,td{border:1px solid #333;padding:5px 6px;white-space:nowrap}th{background:#f1f3f6}.r{text-align:right}.tag{margin-left:4px;font-size:10px;color:#555}.tag:before{content:"("}.tag:after{content:")"}small{margin-left:4px;color:#555}tfoot td{font-weight:700}.neg{color:#c00}</style>'+
      '<h1>인투유학 한국본부 / 미국본부간 거래 내역서</h1><p>'+(S.month?S.month.replace('-','년 ')+'월 · ':'')+today().replace(/-/g,'.')+'</p>'+t.outerHTML);
    w.document.close();setTimeout(()=>{w.focus();w.print()},300);}

  el.onclick=async e=>{
    const n=e.target.closest('[data-new]');if(n)return form(null,n.dataset.new);
    if(e.target.closest('[data-csv]'))return csv();
    if(e.target.closest('[data-print]'))return printIt();
    if(e.target.closest('[data-close]')||e.target.matches('[data-modal]')){root().querySelector('[data-modal]').classList.remove('on');return}
    const d=e.target.closest('[data-del]');if(d){if(!confirm('이 기록을 삭제할까요?\n(학생에 연결된 입금이면 장부가 만든 학생 결제 기록도 함께 지워져요)'))return;
      const res=await sb.from('into_ledger').delete().eq('id',d.dataset.del);if(res.error){alert('삭제하지 못했어요: '+res.error.message);return}
      root().querySelector('[data-modal]').classList.remove('on');if(o.onChange)o.onChange();return load()}
    const row=e.target.closest('tr[data-id],.ldg-c[data-id]');if(row&&!e.target.closest('.ldg-box')){const r=S.rows.find(x=>x.id===row.dataset.id);if(r)form(r)}
  };
  el.onchange=e=>{if(e.target.matches('[data-month]')){S.month=e.target.value;draw()}};
  el.oninput=e=>{if(e.target.matches('[data-q]')){S.q=e.target.value;const pos=e.target.selectionStart;draw();const i=root().querySelector('[data-q]');if(i){i.focus();try{i.setSelectionRange(pos,pos)}catch(_){}}}};
  load();
  return {reload:load};
}
window.LEDGER={mount};
})();
