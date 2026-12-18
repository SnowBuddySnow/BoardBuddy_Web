/** Korea-time local timestamp ("2026-12-05T21:00:00") as an absolute Date. */
export function kstToDate(kstLocal: string): Date {
    // Some APIs (events) may send an explicit offset; honour it instead of assuming KST.
    if (/(?:[zZ]|[+-]\d{2}:?\d{2})$/.test(kstLocal)) return new Date(kstLocal);
    const [date, time = '00:00:00'] = kstLocal.split('T');
    const [y, mo, d] = date.split('-').map(Number);
    const [h, mi, s = 0] = time.split(':').map(Number);
    return new Date(Date.UTC(y, mo - 1, d, h - 9, mi, Math.floor(s)));
}
