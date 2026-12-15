import { useState, useMemo, useEffect } from 'react';
import { Button } from './Button';
import './reservation/reservation.css';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';

interface CalendarProps {
    month: string;
    year: number;
    startDayOfWeek: number; // 0 = Sunday, 1 = Monday, etc.
    totalDays: number;
    availableDays?: number[];
    selectedDays?: number[];
    onDayClick?: (day: number) => void;
    renderDay?: (day: number) => React.ReactNode;
    expandable?: boolean;
    hideHeader?: boolean;
    maxWeeks?: number;
    startWeekIndex?: number;
    isCollapsed?: boolean;
    dayDescription?: (day: number) => string;
    footer?: React.ReactNode;
    variant?: 'default' | 'crew-classic';
    compact?: boolean; // For compact spacing (14px row spacing)
    onPrevMonth?: () => void;
    onNextMonth?: () => void;
}

export const Calendar = ({
    month,
    year,
    startDayOfWeek,
    totalDays,
    availableDays = [],
    selectedDays = [],
    onDayClick,
    renderDay,
    expandable = false,
    hideHeader = false,
    maxWeeks,
    startWeekIndex = 0,
    headerRight,
    headerTop,
    className,
    isCollapsed,
    compact = false,
    variant = 'default',
    dayDescription,
    footer,
    onPrevMonth,
    onNextMonth,
}: CalendarProps & { headerRight?: React.ReactNode, headerTop?: React.ReactNode, className?: string }) => {
    const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
    const [focusedWeekIndex, setFocusedWeekIndex] = useState<number | null>(null);

    // Group days into weeks
    const weeks = useMemo(() => {
        const weeksArray: (number | null)[][] = [];
        let currentWeek: (number | null)[] = [];

        // Add empty slots for start of month
        for (let i = 0; i < startDayOfWeek; i++) {
            currentWeek.push(null);
        }

        // Add days
        for (let day = 1; day <= totalDays; day++) {
            currentWeek.push(day);
            if (currentWeek.length === 7) {
                weeksArray.push(currentWeek);
                currentWeek = [];
            }
        }

        // Fill remaining slots in last week
        if (currentWeek.length > 0) {
            while (currentWeek.length < 7) {
                currentWeek.push(null);
            }
            weeksArray.push(currentWeek);
        }

        if (maxWeeks) {
            return weeksArray.slice(startWeekIndex, startWeekIndex + maxWeeks);
        }

        return weeksArray;
    }, [startDayOfWeek, totalDays, maxWeeks, startWeekIndex]);

    // Handle external collapse state changes
    useEffect(() => {
        if (isCollapsed !== undefined) {
            if (isCollapsed) {
                setViewMode('week');
                // Auto-focus the week containing the selected day
                if (selectedDays.length > 0) {
                    const day = selectedDays[0];
                    const index = weeks.findIndex(w => w.includes(day));
                    if (index !== -1) setFocusedWeekIndex(index);
                } else if (focusedWeekIndex === null) {
                    // Default to first week if nothing select/focused
                    setFocusedWeekIndex(0);
                }
            } else {
                setViewMode('month');
            }
        }
    }, [isCollapsed, selectedDays, weeks, focusedWeekIndex]);

    const handleDayClick = (day: number, weekIndex: number) => {
        if (expandable && viewMode === 'month') {
            setFocusedWeekIndex(weekIndex);
            setViewMode('week');
        } else {
            onDayClick?.(day);
        }
    };

    const handleBackToMonth = () => {
        setViewMode('month');
    };

    return (
        <div className={`reservation-calendar ${compact ? 'is-compact' : ''} ${variant === 'crew-classic' ? 'is-classic' : ''} ${className || ''}`}>
            {/* Optional Header Top Content */}
            {headerTop && (
                <div className="mb-4 w-full">
                    {headerTop}
                </div>
            )}

            {/* Top Control Row */}
            {!hideHeader && (headerRight || variant === 'crew-classic') && <div className="calendar-toolbar">{variant === 'crew-classic' && <span className="calendar-year">{year}</span>}{headerRight}</div>}

            {/* Month Header Bar */}
            {!hideHeader && (
                <div className="calendar-month">
                    <Button
                        variant="ghost"
                        size="small"
                        className="calendar-nav"
                        aria-label="이전 달"
                        onClick={onPrevMonth}
                        disabled={!onPrevMonth}
                    >
                        <ChevronLeftIcon className="w-5 h-5" />
                    </Button>
                    <h2 className="flex-1 text-center">
                        {variant === 'crew-classic' ? month : `${year}년 ${month}`}
                    </h2>
                    <Button
                        variant="ghost"
                        size="small"
                        className="calendar-nav"
                        aria-label="다음 달"
                        onClick={onNextMonth}
                        disabled={!onNextMonth}
                    >
                        <ChevronRightIcon className="w-5 h-5" />
                    </Button>
                </div>
            )}

            {/* Calendar Card */}
            <div className="calendar-card">
                <div className="flex flex-col h-full overflow-visible">

                    {/* Calendar Grid Header */}
                    <div className="calendar-weekdays">
                        {['일', '월', '화', '수', '목', '금', '토'].map((day) => (
                            <div key={day} className="text-center text-zinc-500 dark:text-zinc-500 text-sm font-bold">
                                {day}
                            </div>
                        ))}
                    </div>

                    {/* Weeks Rows */}
                    <div className="flex flex-col">
                        {weeks.map((week, weekIndex) => {
                            // Determine if this row should be visible
                            // In month view: All visible
                            // In week view: Only the focused week is visible
                            const isFocused = focusedWeekIndex === weekIndex;
                            const isHidden = viewMode === 'week' && !isFocused;
                            const isLastWeek = weekIndex === weeks.length - 1;

                            return (
                                <div
                                    key={weekIndex}
                                    inert={isHidden}
                                    aria-hidden={isHidden || undefined}
                                    className={`
                                        calendar-week grid grid-cols-7 transition-all duration-200 ease-in-out
                                        ${isHidden ? 'max-h-0 opacity-0 py-0 overflow-hidden' : 'overflow-visible'}
                                        ${isHidden ? '' : compact ? 'min-h-[56px] opacity-100 py-[12px]' : 'min-h-[68px] opacity-100 py-1'}
                                        ${!isLastWeek && !isHidden ? 'border-b border-zinc-100 dark:border-zinc-700' : ''}
                                    `}
                                >
                                    {week.map((day, dayIndex) => {
                                        if (day === null) {
                                            return <div key={`empty-${weekIndex}-${dayIndex}`} className="h-full" />;
                                        }

                                        const isAvailable = availableDays.includes(day);
                                        const isSelected = selectedDays.includes(day);

                                        if (renderDay) {
                                            return (
                                                <div key={day} className="flex flex-col items-center justify-start h-full"
                                                    role={onDayClick || expandable ? 'button' : undefined}
                                                    tabIndex={onDayClick || expandable ? 0 : undefined}
                                                    aria-label={onDayClick || expandable ? `${year}년 ${month} ${day}일` : undefined}
                                                    aria-description={onDayClick || expandable ? dayDescription?.(day) || undefined : undefined}
                                                    aria-pressed={onDayClick || expandable ? isSelected : undefined}
                                                    data-calendar-day={day}
                                                    onKeyDown={event => {
                                                        if (!(onDayClick || expandable)) return;
                                                        if (event.key === 'Enter' || event.key === ' ') {
                                                            event.preventDefault(); handleDayClick(day, weekIndex);
                                                            return;
                                                        }
                                                        // Grid keyboard pattern: ←→ one day, ↑↓ one week, within this month.
                                                        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
                                                        if (!step) return;
                                                        const target = day + step;
                                                        if (target < 1 || target > totalDays) return;
                                                        event.preventDefault();
                                                        const grid = event.currentTarget.closest('.calendar-card');
                                                        const targetWeek = weeks.findIndex(row => row.includes(target));
                                                        handleDayClick(target, targetWeek);
                                                        grid?.querySelector<HTMLElement>(`[data-calendar-day="${target}"]`)?.focus();
                                                    }}
                                                    onClick={() => handleDayClick(day, weekIndex)}>
                                                    {renderDay(day)}
                                                </div>
                                            )
                                        }

                                        return (
                                            <div key={day} className="flex flex-col items-center justify-start h-full pt-1">
                                                <button
                                                    onClick={() => handleDayClick(day, weekIndex)}
                                                    disabled={!isAvailable && !expandable}
                                                    aria-label={`${year}년 ${month} ${day}일`}
                                                    aria-pressed={isSelected}
                                                    aria-description={dayDescription?.(day)}
                                                    className={`calendar-default-day ${isSelected ? 'is-selected' : ''} ${viewMode === 'week' ? 'mt-4' : ''}`}
                                                >
                                                    {day}
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            );
                        })}
                    </div>

                    {/* 월 전체 보기 Button (Bottom) - Only show if expandable is true */}
                    {expandable && viewMode === 'week' && (
                        <div className="mt-auto flex justify-center">
                            <Button variant="ghost" size="small" onClick={handleBackToMonth} className="calendar-full-month">
                                월 전체 보기
                            </Button>
                        </div>
                    )}
                </div>
            </div>
            {footer}
        </div>
    );
};
