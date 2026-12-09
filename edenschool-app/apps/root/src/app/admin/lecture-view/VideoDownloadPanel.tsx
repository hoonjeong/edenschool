'use client';

import { useEffect, useState } from 'react';

interface VideoOption {
  key: string;
  label: string;
  size: number | null;
}

interface TrackOption {
  id: string;
  label: string;
  language: string;
}

interface Info {
  videos: VideoOption[] | null;
  tracks: TrackOption[] | null;
}

function formatSize(bytes: number | null): string {
  if (!bytes) return '';
  const mb = bytes / 1024 / 1024;
  return mb >= 1024 ? `${(mb / 1024).toFixed(2)}GB` : `${mb.toFixed(0)}MB`;
}

/** 관리자/선생님 강의 보기 화면의 영상·자막 다운로드 버튼 (학생 화면에는 쓰지 않음) */
export default function VideoDownloadPanel({ lectureId }: { lectureId: number }) {
  const [info, setInfo] = useState<Info | null>(null);
  const [error, setError] = useState('');
  const [quality, setQuality] = useState('');

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/admin/lecture/vimeo?id=${lectureId}`, { cache: 'no-store' })
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (!res.ok) {
          setError(data.error || '다운로드 정보를 불러오지 못했습니다.');
          return;
        }
        setInfo(data as Info);
        if (data.videos?.length) setQuality(data.videos[0].key);
      })
      .catch(() => {
        if (!cancelled) setError('다운로드 정보를 불러오지 못했습니다.');
      });
    return () => {
      cancelled = true;
    };
  }, [lectureId]);

  const base = `/api/admin/lecture/vimeo?id=${lectureId}`;

  return (
    <div className="card mt-2">
      <div className="card-body py-2">
        {!info && !error && (
          <span className="text-muted small">
            <i className="fas fa-spinner fa-spin mr-1" />
            다운로드 정보를 불러오는 중...
          </span>
        )}
        {error && (
          <span className="text-danger small">
            <i className="fas fa-exclamation-circle mr-1" />
            {error}
          </span>
        )}

        {info && (
          <>
            {/* 영상 다운로드 */}
            <div className="d-flex flex-wrap align-items-center mb-2" style={{ gap: 8 }}>
              <strong className="small" style={{ minWidth: 70 }}>영상</strong>
              {info.videos && info.videos.length > 0 ? (
                <>
                  <select
                    className="form-control form-control-sm"
                    style={{ width: 'auto' }}
                    value={quality}
                    onChange={(e) => setQuality(e.target.value)}
                  >
                    {info.videos.map((v) => (
                      <option key={v.key} value={v.key}>
                        {v.label}
                        {v.size ? ` (${formatSize(v.size)})` : ''}
                      </option>
                    ))}
                  </select>
                  <a
                    className="btn btn-primary btn-sm"
                    href={`${base}&type=video&quality=${encodeURIComponent(quality)}`}
                    download
                  >
                    <i className="fas fa-download mr-1" />
                    영상 다운로드
                  </a>
                </>
              ) : (
                <span className="text-muted small">
                  {info.videos === null
                    ? '영상 다운로드 권한이 없습니다. (Vimeo 토큰 스코프·플랜 확인)'
                    : '다운로드 가능한 영상 파일이 없습니다.'}
                </span>
              )}
            </div>

            {/* 자막 다운로드 */}
            <div className="d-flex flex-wrap align-items-center" style={{ gap: 8 }}>
              <strong className="small" style={{ minWidth: 70 }}>자막</strong>
              {info.tracks && info.tracks.length > 0 ? (
                info.tracks.map((t) => (
                  <span key={t.id} className="d-inline-flex align-items-center" style={{ gap: 4 }}>
                    <span className="small">{t.label}</span>
                    <a
                      className="btn btn-outline-success btn-sm"
                      href={`${base}&type=subtitle&track=${t.id}&format=srt`}
                      download
                    >
                      <i className="fas fa-closed-captioning mr-1" />
                      SRT
                    </a>
                    <a
                      className="btn btn-outline-secondary btn-sm"
                      href={`${base}&type=subtitle&track=${t.id}&format=vtt`}
                      download
                    >
                      VTT
                    </a>
                  </span>
                ))
              ) : (
                <span className="text-muted small">
                  {info.tracks === null ? '자막 정보를 불러오지 못했습니다.' : '등록된 자막이 없습니다.'}
                </span>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
