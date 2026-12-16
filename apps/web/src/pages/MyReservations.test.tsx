// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
const http=vi.hoisted(()=>({get:vi.fn(),post:vi.fn(),delete:vi.fn()}));
vi.mock('@boardbuddy/shared/lib/axios',()=>({default:http}));
import MyReservations from './MyReservations';
import PersonalCalendarPreview from '../components/PersonalCalendarPreview';
let container:HTMLDivElement; let root:ReturnType<typeof createRoot>; let teaching=false;
beforeEach(()=>{
 vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT',true); vi.useFakeTimers({toFake:['Date']}); vi.setSystemTime(new Date('2026-11-13T03:00:00Z')); vi.clearAllMocks(); teaching=false;
 const result=(data:unknown)=>({data:{data}});
 http.get.mockImplementation(async(path:string)=>{
  if(path.endsWith('/season-stays/pass'))return result({registered:false});
  if(path==='/users/me')return result({crew:{crewId:17}});
  if(path==='/crews/17')return result({teachingEnabled:true});
  if(path.includes('/reservations/days/'))return result({bookable:true});
  if(path.includes('/calendar/my?'))return result({usage_count:1,my_reservations:[{date:'2026-11-15',status:'CONFIRMED',reservation_id:81,teaching},{date:'2026-11-16',status:'WAITING',reservation_id:82,waiting_order:3},{date:'2026-11-17',status:'CANCELED',reservation_id:83}]});
  throw Error(path);
 });
 http.post.mockImplementation(async()=>{teaching=true;return result({});});
 container=document.createElement('div');document.body.append(container);root=createRoot(container);
});
afterEach(async()=>{await act(async()=>root.unmount());container.remove();vi.useRealTimers();vi.unstubAllGlobals();});
it('renders confirmed and waiting on their exact dates, excludes canceled, and persists teaching',async()=>{
 await act(async()=>root.render(<MyReservations onBack={vi.fn()}/>));
 const day=(n:number)=>container.querySelector(`[aria-label="2026년 11월 ${n}일"]`) as HTMLElement;
 expect(day(15).querySelector('.reservation-confirmed')).toBeTruthy();
 expect(day(16).querySelector('.reservation-pending')).toBeTruthy();
 expect(day(17).querySelector('.reservation-pending')).toBeNull();
 await act(async()=>day(16).click());expect(container.textContent).toContain('대기 3번');expect(container.querySelector('[aria-label="강습 신청"]')).toBeNull();
 await act(async()=>day(15).click());
 await act(async()=>(container.querySelector('[aria-label="강습 신청"]') as HTMLInputElement).click());
 expect(http.post).toHaveBeenCalledWith('/crews/17/reservations/81/teaching');
 expect((container.querySelector('[aria-label="강습 신청"]') as HTMLInputElement).checked).toBe(true);
});
it('loads only the two required months for a 14-day home preview crossing month end',async()=>{
 vi.setSystemTime(new Date('2026-11-28T03:00:00Z'));
 await act(async()=>root.render(<PersonalCalendarPreview crewId={17} onOpen={vi.fn()}/>));
 expect(http.get.mock.calls.map(([path])=>path)).toEqual(['/crews/17/calendar/my?date=2026-11-01','/crews/17/calendar/my?date=2026-12-01']);
 expect(container.querySelectorAll('button[aria-label]')).toHaveLength(14);
 expect(container.textContent).not.toContain('—');
 expect([...container.querySelectorAll('span')].filter(node=>node.textContent==='일')).toHaveLength(1);
});

it('does not present a failed account/calendar load as an empty reservation',async()=>{
 http.get.mockRejectedValue(new Error('offline'));
 await act(async()=>root.render(<MyReservations onBack={vi.fn()}/>));
 expect(container.textContent).toContain('예약 현황을 확인할 수 없습니다.');
 expect(container.textContent).not.toContain('예약 내역이 없습니다.');
});

it('keeps history visible while the crew has stopped taking new bookings',async()=>{
 await act(async()=>root.render(<MyReservations onBack={vi.fn()} canBook={false} initialDate="2026-11-17" />));
 expect(container.querySelector('[aria-label="2026년 11월 15일"] .reservation-confirmed')).toBeTruthy();
 expect(container.textContent).toContain('현재 신규 예약을 받지 않습니다.');
 expect([...container.querySelectorAll('button')].find(b=>b.textContent==='예약하기')!.disabled).toBe(true);
 expect(http.post).not.toHaveBeenCalled();
});
it('does not let an off-season date link enable a new booking',async()=>{
 await act(async()=>root.render(<MyReservations onBack={vi.fn()} initialDate="2027-07-12" />));
 expect(container.textContent).toContain('2027.07.12');
 expect([...container.querySelectorAll('button')].find(b=>b.textContent==='예약하기')!.disabled).toBe(true);
 expect(container.querySelector('[aria-label="숙박일 기준을 확인하고 동의합니다. *"]')).toBeNull();
 expect(http.post).not.toHaveBeenCalled();
});

it('refreshes through the calendar header while preserving the selected date and month',async()=>{
 const onDateChange=vi.fn();
 await act(async()=>root.render(<MyReservations onBack={vi.fn()} initialDate="2027-01-12" onDateChange={onDateChange}/>));
 await act(async()=>container.querySelector<HTMLElement>('[aria-label="2027년 1월 17일"]')!.click());
 const refresh=container.querySelector<HTMLButtonElement>('.calendar-toolbar button[aria-label="새로고침"]')!;
 expect(refresh).not.toBeNull();
 expect(refresh.disabled).toBe(false);
 const calendarReads=()=>http.get.mock.calls.filter(([path])=>path==='/crews/17/calendar/my?date=2027-01-12').length;
 const before=calendarReads();
 await act(async()=>refresh.click());
 expect(calendarReads()).toBe(before+1);
 expect(container.textContent).toContain('2027.01.17');
 expect(container.querySelector('[aria-label="2027년 1월 17일"]')?.getAttribute('aria-pressed')).toBe('true');
 expect(onDateChange).toHaveBeenCalledExactlyOnceWith('2027-01-17');
 expect(container.querySelector('input[type="month"]')).toBeNull();
});

it.each([
 ['2026-10-15','이전 달','2026-09-01'],
 ['2027-01-12','이전 달','2026-12-01'],
 ['2026-12-10','다음 달','2027-01-01'],
 ['2027-03-12','다음 달','2027-04-01'],
])('keeps history and date handoff available from %s through %s',async(initialDate,direction,target)=>{
 const onDateChange=vi.fn(); const onCrewClick=vi.fn();
 await act(async()=>root.render(<MyReservations onBack={vi.fn()} initialDate={initialDate} canBook={false} onDateChange={onDateChange} onCrewClick={onCrewClick}/>));
 expect(container.querySelector('input[type="month"]')).toBeNull();
 const arrow=container.querySelector<HTMLButtonElement>(`button[aria-label="${direction}"]`)!;
 expect(arrow.disabled).toBe(false);
 await act(async()=>arrow.click());
 expect(container.textContent).toContain(target.replace(/-/g,'.'));
 expect(onDateChange).toHaveBeenLastCalledWith(target);
 expect(http.get).toHaveBeenCalledWith(`/crews/17/calendar/my?date=${target}`);
 expect([...container.querySelectorAll('button')].find(b=>b.textContent==='예약하기')!.disabled).toBe(true);
 await act(async()=>[...container.querySelectorAll('button')].find(b=>b.textContent==='크루 달력 →')!.click());
 expect(onCrewClick).toHaveBeenCalledWith(target);
 expect(http.post).not.toHaveBeenCalled();
});
