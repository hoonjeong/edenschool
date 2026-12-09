import { describe, expect, it } from 'vitest';
import { attachmentHeader, isVimeoHost, parseVimeoUrl, safeFilename, vttToSrt } from './vimeo';

describe('parseVimeoUrl', () => {
  it('player URL + h 해시', () => {
    expect(parseVimeoUrl('https://player.vimeo.com/video/123456?h=ab12cd&badge=0')).toEqual({
      id: '123456',
      hash: 'ab12cd',
    });
  });
  it('vimeo.com/{id}/{hash}', () => {
    expect(parseVimeoUrl('https://vimeo.com/987654/ff00aa')).toEqual({ id: '987654', hash: 'ff00aa' });
  });
  it('해시 없음', () => {
    expect(parseVimeoUrl('https://player.vimeo.com/video/111')).toEqual({ id: '111' });
    expect(parseVimeoUrl('https://vimeo.com/channels/staff/222')).toEqual({ id: '222' });
  });
  it('Vimeo 가 아니거나 잘못된 URL', () => {
    expect(parseVimeoUrl('https://youtube.com/embed/111')).toBeNull();
    expect(parseVimeoUrl('https://evilvimeo.com/video/111')).toBeNull();
    expect(parseVimeoUrl('not a url')).toBeNull();
    expect(parseVimeoUrl('')).toBeNull();
    expect(parseVimeoUrl('https://vimeo.com/about')).toBeNull();
  });
});

describe('isVimeoHost', () => {
  it('vimeo/vimeocdn https 만 허용', () => {
    expect(isVimeoHost('https://player.vimeo.com/play/1')).toBe(true);
    expect(isVimeoHost('https://vod-progressive.akamaized.net/x')).toBe(false);
    expect(isVimeoHost('https://captions.cloud.vimeo.com/captions/1.vtt')).toBe(true);
    expect(isVimeoHost('https://f.vimeocdn.com/x.mp4')).toBe(true);
    expect(isVimeoHost('http://player.vimeo.com/x')).toBe(false);
    expect(isVimeoHost('https://vimeo.com.evil.com/x')).toBe(false);
  });
});

describe('safeFilename / attachmentHeader', () => {
  it('금지 문자 제거, 한글 유지', () => {
    expect(safeFilename('1/2 수업: "문법"?')).toBe('1_2 수업_ _문법__');
    expect(safeFilename('   ')).toBe('lecture');
  });
  it('filename* 에 UTF-8 인코딩', () => {
    const h = attachmentHeader('국어.srt');
    expect(h).toContain(`filename*=UTF-8''${encodeURIComponent('국어.srt')}`);
    expect(h).toContain('filename="__.srt"');
  });
});

describe('vttToSrt', () => {
  it('헤더/NOTE 제거, 번호·쉼표 타임스탬프, 시 단위 보정', () => {
    const vtt = [
      'WEBVTT',
      'Kind: captions',
      '',
      'NOTE 메모',
      '',
      'cue-1',
      '00:01.000 --> 00:03.500 align:start',
      '<v 선생님>안녕하세요',
      '',
      '01:00:02.100 --> 01:00:04.000',
      '첫 줄',
      '둘째 줄',
      '',
    ].join('\r\n');
    expect(vttToSrt(vtt)).toBe(
      '1\n00:00:01,000 --> 00:00:03,500\n안녕하세요\n\n2\n01:00:02,100 --> 01:00:04,000\n첫 줄\n둘째 줄\n'
    );
  });
  it('큐가 없으면 빈 문자열', () => {
    expect(vttToSrt('WEBVTT\n\n')).toBe('');
  });
});
