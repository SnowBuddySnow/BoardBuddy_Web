// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it } from 'vitest';
import ResortShortcuts from './ResortShortcuts';

it('links to the original Phoenix pass destination and explains the separate login', () => {
  const container = document.createElement('div');
  container.innerHTML = renderToStaticMarkup(<ResortShortcuts />);
  const links = container.querySelectorAll('a');
  expect(links).toHaveLength(3);
  const pass = container.querySelector<HTMLAnchorElement>('a[aria-label*="모바일 시즌권"]')!;
  expect(pass.href).toBe('https://phoenixhnr.co.kr/m/page/mypage/history/snowpark');
  expect(pass.textContent).toContain('휘닉스파크 로그인 필요');
  expect(pass.target).toBe('_blank');
  expect(pass.relList.contains('noopener')).toBe(true);
  expect(pass.relList.contains('noreferrer')).toBe(true);
});
