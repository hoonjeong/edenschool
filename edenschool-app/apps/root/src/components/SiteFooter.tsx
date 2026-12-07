/**
 * 사이트 공통 푸터 — 학생용 크롬이 붙는 모든 페이지(관리자·/reading 제외)에 표시.
 * 학원법상 광고 표시(등록번호)와 개인정보 처리방침 링크(개인정보보호법 제30조)를 담는다.
 */
const BRANCHES = [
  { name: '이든배움국어상동2관입시학원', reg: '제6380호' },
  { name: '이든배움국어상동3관입시학원', reg: '제6646호' },
  { name: '이든국어독서교육원논술학원', reg: '제6673호' },
  { name: '이든배움국어상동5관입시학원', reg: '제6739호' },
];

export function SiteFooter() {
  return (
    <footer className="eden-site-footer">
      <div className="eden-site-footer-links">
        <a href="/privacy" className="eden-site-footer-privacy">개인정보 처리방침</a>
        <span aria-hidden="true">|</span>
        <a href="/board/notice/3-%EA%B5%90%EC%8A%B5%EB%B9%84-%EB%B0%8F-%EA%B5%90%EC%8A%B5%EB%B9%84-%EB%B0%98%ED%99%98%EA%B8%B0%EC%A4%80">교습비 및 반환기준</a>
      </div>
      <p>
        이든배움진학지도보습학원 · 대표 서효정 · 교육청등록 제5569호 · 사업자번호 130-92-61827
        <br />
        경기 부천시 소향로 29 (상동, 그린프라자) 503호, 504호 · 전화 <a href="tel:070-8728-9400">070-8728-9400</a>
      </p>
      <p className="eden-site-footer-branches">
        {BRANCHES.map((b) => (
          <span key={b.reg}>{b.name} 교육청등록 {b.reg}</span>
        ))}
      </p>
      <p className="eden-site-footer-copy">&copy; 이든배움진학지도보습학원 edenschool.kr</p>
    </footer>
  );
}
