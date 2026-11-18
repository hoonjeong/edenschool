import pool from '@edenschool/common/db';
import type { RowDataPacket } from 'mysql2';

/**
 * 내신 기출 검색 — 대시보드(/admin/prev-test-dashboard)와
 * 관리 페이지(/admin/prev-test-add) 하단 목록에서 공용으로 사용한다.
 */

export interface PrevTestRow {
  id: number;
  school_name: string;
  grade: number;
  year: number;
  term: number;
  test_type: number;
  section: string;
  publisher: string;
  file_type: string;
  file_name: string;
  file_id: number;
}

export interface PrevTestSearchParams {
  year?: string;
  search?: string;
  school?: string;
  section?: string;
  publisher?: string;
  term?: string;
  test_type?: string;
  region?: string;
}

export interface PrevTestSearchResult {
  region: string;
  testList: PrevTestRow[];
  schools: string[];
  publishers: string[];
  years: number[];
}

/** 과목 필터 별칭: 키를 선택하면 값의 모든 표기를 LIKE로 검색 */
const SECTION_ALIASES: Record<string, string[]> = {
  화법과언어: ['화법과언어', '화언'],
};

export async function searchPrevTests(params: PrevTestSearchParams): Promise<PrevTestSearchResult> {
  const region = params.region || '부천';
  const selectedYears = params.year?.split(',').filter(Boolean) || [];
  const selectedSections = params.section?.split(',').filter(Boolean) || [];
  const selectedPublishers = params.publisher?.split(',').filter(Boolean) || [];
  const selectedTerms = params.term?.split(',').filter(Boolean) || [];
  const selectedTestTypes = params.test_type?.split(',').filter(Boolean) || [];
  const search = params.search || '';
  const schoolFilter = params.school || '';

  let query = `
    SELECT ptm.*, ptfi.file_name, ptfi.id as file_id
    FROM prev_test_meta_info ptm
    LEFT JOIN prev_test_file_info ptfi ON ptfi.info_id = ptm.id
    WHERE ptm.region=?
  `;
  const queryParams: any[] = [region];

  if (selectedYears.length > 0) {
    query += ` AND ptm.year IN (${selectedYears.map(() => '?').join(',')})`;
    queryParams.push(...selectedYears.map(Number));
  }
  if (selectedSections.length > 0) {
    // 체크박스 하나가 여러 표기를 포괄하도록 별칭 확장 (예: 화법과언어 ↔ 화언)
    const terms = selectedSections.flatMap((s) => SECTION_ALIASES[s] ?? [s]);
    const likeConds = terms.map(() => 'ptm.section LIKE ?');
    query += ` AND (${likeConds.join(' OR ')})`;
    queryParams.push(...terms.map((s) => `%${s}%`));
  }
  if (selectedPublishers.length > 0) {
    query += ` AND ptm.publisher IN (${selectedPublishers.map(() => '?').join(',')})`;
    queryParams.push(...selectedPublishers);
  }
  if (selectedTerms.length > 0) {
    query += ` AND ptm.term IN (${selectedTerms.map(() => '?').join(',')})`;
    queryParams.push(...selectedTerms.map(Number));
  }
  if (selectedTestTypes.length > 0) {
    query += ` AND ptm.test_type IN (${selectedTestTypes.map(() => '?').join(',')})`;
    queryParams.push(...selectedTestTypes.map(Number));
  }
  if (search) {
    query += ' AND ptfi.file_name LIKE ?';
    queryParams.push(`%${search}%`);
  }
  if (schoolFilter) {
    query += ' AND ptm.school_name=?';
    queryParams.push(schoolFilter);
  }

  query += ' ORDER BY ptm.school_name ASC, ptm.year DESC, ptm.term ASC, ptm.test_type ASC';

  const [rows] = await pool.query<RowDataPacket[]>(query, queryParams);
  const testList = rows as PrevTestRow[];

  // 필터 옵션 조회 (해당 지역만)
  const [schoolRows] = await pool.query<RowDataPacket[]>(
    "SELECT DISTINCT school_name FROM prev_test_meta_info WHERE region=? AND school_name IS NOT NULL AND school_name != '' ORDER BY school_name ASC",
    [region]
  );
  const schools = schoolRows.map((r) => r.school_name as string);

  const [publisherRows] = await pool.query<RowDataPacket[]>(
    "SELECT DISTINCT publisher FROM prev_test_meta_info WHERE region=? AND publisher IS NOT NULL AND publisher != '' ORDER BY publisher ASC",
    [region]
  );
  const publishers = publisherRows.map((r) => r.publisher as string);

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: currentYear - 2018 + 1 }, (_, i) => currentYear - i);

  return { region, testList, schools, publishers, years };
}
