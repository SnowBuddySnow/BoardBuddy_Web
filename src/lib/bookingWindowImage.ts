import { bookingWindowSummary, type BookingWindowCalendarModel } from './bookingWindowCalendar';
import { parseStayDate } from './stayDate';

export const WEEKDAYS = ['월', '화', '수', '목', '금', '토', '일'];
export const BOOKING_COLORS = { navy: '#162660', open: '#0f766e', close: '#be123c' } as const;
const { navy: NAVY, open: OPEN, close: CLOSE } = BOOKING_COLORS;
const time = (kst: string) => kst.slice(11, 16);

/** Draws the calendar on a canvas (no DOM capture, so it looks the same on every device). */
export async function renderBookingWindowImage(model: BookingWindowCalendarModel, title?: string): Promise<Blob> {
  const W = 1080, pad = 56, gap = 10;
  const cell = (W - pad * 2 - gap * 6) / 7;
  const cellH = cell * 0.9;
  const summary = bookingWindowSummary(model);
  const headerH = 136 + summary.length * 46 + 90;
  const H = headerH + 44 + model.weeks.length * (cellH + gap) + 120;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  const font = (size: number, weight = 500) => `${weight} ${size}px Pretendard, "Apple SD Gothic Neo", "Noto Sans KR", sans-serif`;

  ctx.fillStyle = '#f5f7fc'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = NAVY; ctx.font = font(48, 800); ctx.textBaseline = 'top';
  ctx.fillText(title ? `${title} 예약 일정` : '시즌방 예약 일정', pad, 56);
  ctx.font = font(32, 600);
  summary.forEach((line, i) => { ctx.fillStyle = i === 1 ? NAVY : '#334155'; ctx.fillText(line, pad, 136 + i * 46, W - pad * 2); });

  // Legend
  let x = pad; const ly = 136 + summary.length * 46 + 18;
  ctx.font = font(26, 600);
  for (const [color, text, square] of [[OPEN, '예약 시작', false], [NAVY, '예약 가능 일자', true], [CLOSE, '예약 끝', false]] as const) {
    ctx.fillStyle = color;
    if (square) roundRect(ctx, x, ly + 4, 22, 22, 5); else { ctx.beginPath(); ctx.arc(x + 11, ly + 15, 11, 0, Math.PI * 2); }
    ctx.fill();
    ctx.fillStyle = '#334155'; ctx.fillText(text, x + 32, ly);
    x += 32 + ctx.measureText(text).width + 36;
  }

  ctx.textAlign = 'center'; ctx.font = font(26, 600); ctx.fillStyle = '#64748b';
  WEEKDAYS.forEach((d, i) => ctx.fillText(d, pad + i * (cell + gap) + cell / 2, headerH));
  model.weeks.forEach((week, w) => week.forEach((c, d) => {
    const cx = pad + d * (cell + gap), cy = headerH + 44 + w * (cellH + gap);
    ctx.fillStyle = c.inRange ? NAVY : '#ffffff';
    roundRect(ctx, cx, cy, cell, cellH, 16); ctx.fill();
    const ring = c.marks.includes('open') ? OPEN : c.marks.includes('close') ? CLOSE : null;
    if (ring) { ctx.lineWidth = 6; ctx.strokeStyle = ring; roundRect(ctx, cx + 3, cy + 3, cell - 6, cellH - 6, 14); ctx.stroke(); }
    const day = parseStayDate(c.date);
    ctx.fillStyle = c.inRange ? '#ffffff' : '#64748b'; ctx.font = font(30, c.inRange ? 800 : 500);
    ctx.fillText(day.getDate() === 1 || (w === 0 && d === 0) ? `${day.getMonth() + 1}/${day.getDate()}` : String(day.getDate()), cx + cell / 2, cy + 16);
    const labels = [
      c.marks.includes('open') && model.opensAt ? ['시작 ' + time(model.opensAt), OPEN] : null,
      c.marks.includes('close') && model.closesAt ? ['마감 ' + time(model.closesAt), CLOSE] : null,
      c.marks.includes('last') ? ['마지막 밤', CLOSE] : null,
    ].filter(Boolean) as [string, string][];
    ctx.font = font(20, 800);
    labels.slice(0, 2).forEach(([text, color], i) => { ctx.fillStyle = c.inRange ? '#ffffff' : color; ctx.fillText(text, cx + cell / 2, cy + 58 + i * 24, cell - 8); });
  }));

  ctx.textAlign = 'left'; ctx.font = font(24, 500); ctx.fillStyle = '#64748b';
  const footY = headerH + 44 + model.weeks.length * (cellH + gap) + 24;
  ctx.fillText('모든 시각은 한국 시간(KST) · 마지막 밤은 다음 날 퇴실', pad, footY);
  ctx.fillText('보드버디 www.boardbuddy.kr', pad, footY + 36);

  return new Promise((resolve, reject) => canvas.toBlob(b => (b ? resolve(b) : reject(new Error('empty image'))), 'image/png'));
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/** Phones get the share sheet (KakaoTalk is one tap away); desktops download the PNG. */
export async function shareOrDownload(blob: Blob, filename: string, title?: string) {
  const file = new File([blob], filename, { type: 'image/png' });
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  if (coarse && navigator.canShare?.({ files: [file] })) {
    await navigator.share({ files: [file], title: title ? `${title} 예약 일정` : '시즌방 예약 일정' });
    return;
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = filename;
  document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
