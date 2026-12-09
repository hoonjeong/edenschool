import { NextRequest, NextResponse } from 'next/server';
import { requireAdminApiSession } from '@/lib/admin-session';
import { withErrorHandler } from '@/lib/api-handler';
import { selectLectureById } from '@edenschool/common/queries/lecture';
import { toId } from '@/lib/params';
import { attachmentHeader, isVimeoHost, parseVimeoUrl, safeFilename, vttToSrt } from '@/lib/vimeo';
import {
  getVimeoDownloads,
  getVimeoTextTracks,
  VimeoApiError,
  VimeoConfigError,
} from '@/lib/vimeo-api';

/**
 * 관리자/선생님 강의 영상·자막 다운로드 (/admin/lecture-view 전용, 학생 페이지와 무관)
 *
 *  GET ?id={lectureId}                                 → 다운로드 가능한 화질·자막 목록(JSON)
 *  GET ?id={lectureId}&type=video&quality={key}        → 영상 다운로드
 *  GET ?id={lectureId}&type=subtitle&track={id}&format=vtt|srt → 자막 다운로드
 */
export const GET = withErrorHandler(async (req: NextRequest) => {
  await requireAdminApiSession();

  const sp = req.nextUrl.searchParams;
  const lectureId = toId(sp.get('id'));
  if (!lectureId) return NextResponse.json({ error: '잘못된 요청입니다.' }, { status: 400 });

  const lecture = await selectLectureById(lectureId);
  if (!lecture) return NextResponse.json({ error: '강의를 찾을 수 없습니다.' }, { status: 404 });

  const ref = parseVimeoUrl(lecture.url);
  if (!ref) return NextResponse.json({ error: 'Vimeo 영상이 아닙니다.' }, { status: 400 });

  const baseName = safeFilename(lecture.subject || `lecture-${lectureId}`);
  const type = sp.get('type');

  try {
    // ── 목록 ──
    if (!type) {
      const [videos, tracks] = await Promise.all([
        getVimeoDownloads(ref).catch((e) => {
          if (e instanceof VimeoConfigError) throw e;
          return null; // 권한/플랜 문제 → 영상만 불가로 표시
        }),
        getVimeoTextTracks(ref).catch((e) => {
          if (e instanceof VimeoConfigError) throw e;
          return null;
        }),
      ]);
      return NextResponse.json({
        videos: videos?.map(({ key, label, size }) => ({ key, label, size })) ?? null,
        tracks: tracks?.map(({ id, label, language }) => ({ id, label, language })) ?? null,
      });
    }

    // ── 영상 다운로드 ──
    if (type === 'video') {
      const options = await getVimeoDownloads(ref);
      const quality = sp.get('quality');
      const opt = (quality && options.find((o) => o.key === quality)) || options[0];
      if (!opt || !isVimeoHost(opt.link)) {
        return new NextResponse('다운로드 가능한 영상 파일이 없습니다.', { status: 404 });
      }
      // Vimeo download 링크는 자체적으로 첨부(attachment) 응답 → 바로 이동
      if (opt.attachment) return NextResponse.redirect(opt.link, 302);

      // files 링크는 브라우저에서 재생돼 버리므로 서버에서 첨부로 중계
      const upstream = await fetch(opt.link, { cache: 'no-store' });
      if (!upstream.ok || !upstream.body) {
        return new NextResponse('영상 파일을 가져오지 못했습니다.', { status: 502 });
      }
      const headers = new Headers({
        'Content-Type': 'video/mp4',
        'Content-Disposition': attachmentHeader(`${baseName}_${opt.key}.mp4`),
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
      });
      const len = upstream.headers.get('content-length');
      if (len) headers.set('Content-Length', len);
      return new Response(upstream.body, { headers });
    }

    // ── 자막 다운로드 ──
    if (type === 'subtitle') {
      const trackId = sp.get('track');
      const format = sp.get('format') === 'srt' ? 'srt' : 'vtt';
      const tracks = await getVimeoTextTracks(ref);
      const track = tracks.find((t) => t.id === trackId) ?? (trackId ? undefined : tracks[0]);
      if (!track) return new NextResponse('자막을 찾을 수 없습니다.', { status: 404 });

      const upstream = await fetch(track.link, { cache: 'no-store' });
      if (!upstream.ok) return new NextResponse('자막 파일을 가져오지 못했습니다.', { status: 502 });
      const vtt = await upstream.text();
      const body = format === 'srt' ? vttToSrt(vtt) : vtt;
      const lang = track.language ? `_${safeFilename(track.language, '')}` : '';

      return new NextResponse(body, {
        headers: {
          'Content-Type': format === 'srt' ? 'application/x-subrip; charset=utf-8' : 'text/vtt; charset=utf-8',
          'Content-Disposition': attachmentHeader(`${baseName}${lang}.${format}`),
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control': 'no-store',
        },
      });
    }

    return NextResponse.json({ error: '잘못된 요청입니다.' }, { status: 400 });
  } catch (e) {
    if (e instanceof VimeoConfigError) {
      return NextResponse.json({ error: 'Vimeo 연동 설정(VIMEO_ACCESS_TOKEN)이 없습니다.' }, { status: 503 });
    }
    if (e instanceof VimeoApiError) {
      const msg =
        e.status === 401 || e.status === 403
          ? 'Vimeo 접근 권한이 없습니다. (토큰 스코프 또는 플랜 확인)'
          : e.status === 404
            ? 'Vimeo 에서 영상을 찾을 수 없습니다.'
            : 'Vimeo 서버 오류가 발생했습니다.';
      return NextResponse.json({ error: msg }, { status: 502 });
    }
    throw e;
  }
});
