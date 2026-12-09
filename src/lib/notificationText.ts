import { parseStayDate, stayKey, validStayKey } from './stayDate';

interface NotificationText { title: string; contextDate?: string | null; }

const STAY_DAY_TITLE = '오늘은 시즌방 숙박일이에요';

/** A stay-day reminder only says "오늘" on its own day; later it reads as a dated notice. */
export function displayTitle(item: NotificationText, today = stayKey(new Date())) {
    if (item.title !== STAY_DAY_TITLE || !validStayKey(item.contextDate) || item.contextDate === today) return item.title;
    const date = parseStayDate(item.contextDate);
    return `${date.getMonth() + 1}월 ${date.getDate()}일 숙박일 안내`;
}

/** "스노버디 시즌방 (스노버디)" names the crew twice; keep the house name alone when it already starts with the crew. */
export const displayBody = (body: string) => body.replace(/^(.+?) \(([^()]+)\)( · )/, (whole, house: string, crew: string, separator: string) =>
    house === crew || house.startsWith(`${crew} `) ? `${house}${separator}` : whole);
