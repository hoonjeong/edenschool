/**
 * Vimeo 관련 순수 함수 (관리자 영상/자막 다운로드용).
 * 네트워크 호출은 vimeo-api.ts 에 있다.
 */

export interface VimeoRef {
  id: string;
  /** 비공개(unlisted) 영상의 해시. 없으면 undefined */
  hash?: string;
}

/**
 * 강의 URL 에서 Vimeo 영상 ID/해시를 뽑는다.
 *  - https://player.vimeo.com/video/123456789?h=abcdef
 *  - https://vimeo.com/123456789/abcdef
 *  - https://vimeo.com/123456789
 *  - https://vimeo.com/channels/foo/123456789
 */
export function parseVimeoUrl(url: string | null | undefined): VimeoRef | null {
  if (!url) return null;
  let u: URL;
  try {
    u = new URL(url.trim());
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  if (host !== 'vimeo.com' && !host.endsWith('.vimeo.com')) return null;

  const segs = u.pathname.split('/').filter(Boolean);
  const idx = segs.findIndex((s) => /^\d+$/.test(s));
  if (idx < 0) return null;
  const id = segs[idx];

  const qh = u.searchParams.get('h');
  const pathHash = segs[idx + 1];
  const hash = qh || (pathHash && /^[0-9a-f]+$/i.test(pathHash) ? pathHash : undefined);
  return hash && /^[0-9a-z]+$/i.test(hash) ? { id, hash } : { id };
}

/** 다운로드 링크로 쓸 수 있는 Vimeo 호스트인지 (리다이렉트/프록시 대상 검증) */
export function isVimeoHost(link: string): boolean {
  try {
    const u = new URL(link);
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    return (
      h === 'vimeo.com' ||
      h.endsWith('.vimeo.com') ||
      h === 'vimeocdn.com' ||
      h.endsWith('.vimeocdn.com')
    );
  } catch {
    return false;
  }
}

/** 파일명에 못 쓰는 문자를 정리한다 */
export function safeFilename(name: string, fallback = 'lecture'): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 100);
  return cleaned || fallback;
}

/** Content-Disposition 헤더 (한글 파일명 대응) */
export function attachmentHeader(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '');
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

/**
 * WebVTT → SRT 변환.
 * 헤더·NOTE·STYLE·REGION 블록과 큐 설정(align:start 등)은 버리고, 타임스탬프를 SRT 형식으로 바꾼다.
 */
export function vttToSrt(vtt: string): string {
  const blocks = vtt
    .replace(/^﻿/, '')
    .replace(/\r\n?/g, '\n')
    .split(/\n{2,}/);

  const out: string[] = [];
  let n = 0;
  for (const block of blocks) {
    const lines = block.split('\n').filter((l, i) => i > 0 || l.trim() !== '');
    const tIdx = lines.findIndex((l) => l.includes('-->'));
    if (tIdx < 0) continue; // WEBVTT 헤더, NOTE, STYLE 등
    const m = lines[tIdx].match(/^\s*(\S+)\s+-->\s+(\S+)/);
    if (!m) continue;
    const start = toSrtTime(m[1]);
    const end = toSrtTime(m[2]);
    if (!start || !end) continue;
    const text = lines
      .slice(tIdx + 1)
      .map((l) => l.replace(/<[^>]+>/g, ''))
      .join('\n')
      .trim();
    if (!text) continue;
    n += 1;
    out.push(`${n}\n${start} --> ${end}\n${text}`);
  }
  return out.length ? out.join('\n\n') + '\n' : '';
}

function toSrtTime(t: string): string | null {
  const m = t.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})$/);
  if (!m) return null;
  const h = (m[1] ?? '0').padStart(2, '0');
  const mm = m[2].padStart(2, '0');
  const ms = m[4].padEnd(3, '0');
  return `${h}:${mm}:${m[3]},${ms}`;
}
