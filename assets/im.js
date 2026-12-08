/* IM Genesis shared nav/footer strings + reveal-on-scroll.
   각 페이지의 T 사전에 IMNAV 문구를 합친 뒤 setLang 을 호출하세요:
   imMerge(T); */
window.IMNAV = {
  ko: { nWeb:"홈페이지", nApp:"앱", nPrint:"홍보물", nAbout:"소개", nOrg:"조직도", nReq:"제작 의뢰", nHome:"홈",
        fAbout:"텍사스의 AI 기반 IT 회사. 웹·앱·소프트웨어로 사람과 비즈니스를 돕습니다.",
        fExplore:"Explore", fStudio:"Studio", fContact:"Contact", fChurch:"교회", fEmail:"이메일 문의", fLoc:"Texas, USA",
        fCopy:"© 2026 IM America Group Corp · Texas, USA", fDba:"IM Genesis는 IM America Group Corp의 영업명(DBA)입니다.", fMy:"말레이시아 대표 · Johan Choi" },
  en: { nWeb:"Websites", nApp:"Apps", nPrint:"Print", nAbout:"About", nOrg:"Team", nReq:"Start a project", nHome:"Home",
        fAbout:"An AI-driven IT company in Texas, helping people and businesses through web, apps and software.",
        fExplore:"Explore", fStudio:"Studio", fContact:"Contact", fChurch:"Church", fEmail:"Email us", fLoc:"Texas, USA",
        fCopy:"© 2026 IM America Group Corp · Texas, USA", fDba:"IM Genesis is a registered DBA of IM America Group Corp.", fMy:"Malaysia Representative · Johan Choi" }
};
window.imMerge = function (T) {
  ['ko', 'en'].forEach(function (l) { if (T[l]) for (var k in IMNAV[l]) if (T[l][k] === undefined) T[l][k] = IMNAV[l][k]; });
  return T;
};
window.imReveal = function (root) {
  var els = (root || document).querySelectorAll('.rv:not(.in)');
  if (!('IntersectionObserver' in window)) { els.forEach(function (e) { e.classList.add('in'); }); return; }
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } });
  }, { threshold: .08 });
  els.forEach(function (e) { io.observe(e); });
};
