import 'server-only';
import { isVimeoHost, type VimeoRef } from './vimeo';

/**
 * Vimeo API 호출 (관리자 영상/자막 다운로드용).
 *
 * 필요 환경변수: VIMEO_ACCESS_TOKEN
 *   - Vimeo 개발자 페이지에서 영상 소유 계정으로 발급한 Personal Access Token
 *   - 스코프: public, private, video_files
 *   - 원본/파일 링크 조회(video_files)는 Vimeo 유료 플랜에서만 제공된다.
 */

const API = 'https://api.vimeo.com';

export class VimeoConfigError extends Error {}
export class VimeoApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

export interface VimeoDownloadOption {
  key: string; // 선택용 키 (rendition 또는 quality)
  label: string; // 화면 표시용
  size: number | null; // bytes
  link: string;
  /** Vimeo download 링크(첨부 다운로드 헤더 포함)면 true, 스트리밍용 files 링크면 false */
  attachment: boolean;
}

export interface VimeoTextTrack {
  id: string;
  label: string;
  language: string;
  link: string;
}

function token(): string {
  const t = process.env.VIMEO_ACCESS_TOKEN;
  if (!t) throw new VimeoConfigError('VIMEO_ACCESS_TOKEN 이 설정되지 않았습니다.');
  return t;
}

function videoPath(ref: VimeoRef): string {
  return ref.hash ? `/videos/${ref.id}:${ref.hash}` : `/videos/${ref.id}`;
}

async function vimeoGet<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, {
    headers: {
      Authorization: `bearer ${token()}`,
      Accept: 'application/vnd.vimeo.*+json;version=3.4',
    },
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new VimeoApiError(`Vimeo API ${res.status}`, res.status);
  }
  return (await res.json()) as T;
}

interface RawFile {
  quality?: string;
  rendition?: string;
  type?: string;
  width?: number;
  height?: number;
  size?: number;
  public_name?: string;
  link?: string;
}

function heightOf(f: RawFile): number {
  if (f.height) return f.height;
  const m = (f.rendition || '').match(/(\d+)p/);
  return m ? Number(m[1]) : 0;
}

/** 다운로드 가능한 화질 목록 (높은 화질 우선) */
export async function getVimeoDownloads(ref: VimeoRef): Promise<VimeoDownloadOption[]> {
  const data = await vimeoGet<{ download?: RawFile[]; files?: RawFile[] }>(
    `${videoPath(ref)}?fields=download,files`
  );

  const toOption = (f: RawFile, attachment: boolean): VimeoDownloadOption | null => {
    if (!f.link || !isVimeoHost(f.link)) return null;
    if (f.type && f.type !== 'video/mp4' && f.quality !== 'source') return null;
    const key = f.rendition || f.quality || 'video';
    const label =
      f.quality === 'source'
        ? '원본'
        : f.public_name || f.rendition || (f.height ? `${f.height}p` : f.quality || '영상');
    return { key, label, size: f.size ?? null, link: f.link, attachment };
  };

  const sortDesc = (list: RawFile[]) =>
    [...list].sort((a, b) =>
      a.quality === 'source' ? -1 : b.quality === 'source' ? 1 : heightOf(b) - heightOf(a)
    );

  // download 필드(첨부 다운로드 링크)를 우선 사용, 없으면 files(mp4)로 대체
  let opts = sortDesc(data.download ?? [])
    .map((f) => toOption(f, true))
    .filter((o): o is VimeoDownloadOption => !!o);
  if (opts.length === 0) {
    opts = sortDesc((data.files ?? []).filter((f) => f.type === 'video/mp4'))
      .map((f) => toOption(f, false))
      .filter((o): o is VimeoDownloadOption => !!o);
  }

  // 같은 키 중복 제거
  const seen = new Set<string>();
  return opts.filter((o) => (seen.has(o.key) ? false : (seen.add(o.key), true)));
}

/** 자막(텍스트 트랙) 목록 */
export async function getVimeoTextTracks(ref: VimeoRef): Promise<VimeoTextTrack[]> {
  const data = await vimeoGet<{
    data?: {
      uri?: string;
      type?: string;
      language?: string;
      display_language?: string;
      name?: string | null;
      link?: string;
    }[];
  }>(`${videoPath(ref)}/texttracks`);

  return (data.data ?? [])
    .filter((t) => t.link && isVimeoHost(t.link))
    .map((t) => {
      const id = (t.uri || '').split('/').pop() || '';
      const lang = t.language || '';
      const auto = /autogen/i.test(lang);
      const base = t.name || t.display_language || lang || '자막';
      return {
        id,
        label: auto && !/자동/.test(base) ? `${base} (자동 생성)` : base,
        language: lang,
        link: t.link as string,
      };
    })
    .filter((t) => /^\d+$/.test(t.id));
}
