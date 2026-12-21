import React, { useMemo, useState } from 'react';
import { AgendamentoPericia } from '../types/index.ts';
import { formatarDataBR } from '../utils/validation.ts';
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';

interface AgendamentosMiniCalendarProps {
  agendamentos: AgendamentoPericia[];
  onSelectDate: (dateISO: string) => void;
  onOpenAgenda: () => void;
}

const MONTH_NAMES = [
  'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro',
];

const WEEKDAYS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];

const getTodayISO = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const AgendamentosMiniCalendar: React.FC<AgendamentosMiniCalendarProps> = ({
  agendamentos,
  onSelectDate,
  onOpenAgenda,
}) => {
  const today = useMemo(() => new Date(), []);
  const todayISO = useMemo(() => getTodayISO(), []);
  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth()); // 0-11

  const byDate = useMemo(() => {
    const map = new Map<string, AgendamentoPericia[]>();
    agendamentos.forEach(ag => {
      if (!ag?.data) return;
      const key = ag.data.slice(0, 10);
      const list = map.get(key) || [];
      list.push(ag);
      map.set(key, list);
    });
    return map;
  }, [agendamentos]);

  const calendarCells = useMemo(() => {
    const firstDayWeekday = new Date(viewYear, viewMonth, 1).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; iso: string | null }> = [];

    for (let i = 0; i < firstDayWeekday; i++) {
      cells.push({ day: null, iso: null });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const mStr = String(viewMonth + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      cells.push({ day: d, iso: `${viewYear}-${mStr}-${dStr}` });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-`;
  const monthScheduledCount = useMemo(() => {
    let total = 0;
    byDate.forEach((items, dateKey) => {
      if (dateKey.startsWith(monthPrefix)) total += items.length;
    });
    return total;
  }, [byDate, monthPrefix]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear(y => y - 1);
    } else {
      setViewMonth(m => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear(y => y + 1);
    } else {
      setViewMonth(m => m + 1);
    }
  };

  return (
    <div className="w-full sm:w-[232px] shrink-0 bg-white/10 backdrop-blur-xs border border-white/25 rounded-xl px-2.5 py-2 text-white shadow-sm">
      {/* Month navigation */}
      <div className="flex items-center justify-between mb-1">
        <button
          type="button"
          onClick={goPrevMonth}
          className="p-0.5 rounded hover:bg-white/15 text-blue-100 hover:text-white transition-colors cursor-pointer"
          title="Mês anterior"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>

        <div className="flex items-center gap-1 text-[11px] font-bold tracking-wide">
          <CalendarDays className="w-3 h-3 text-emerald-300" />
          <span>
            {MONTH_NAMES[viewMonth]} {viewYear}
          </span>
        </div>

        <button
          type="button"
          onClick={goNextMonth}
          className="p-0.5 rounded hover:bg-white/15 text-blue-100 hover:text-white transition-colors cursor-pointer"
          title="Próximo mês"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Weekday headers */}
      <div className="grid grid-cols-7 gap-0.5 mb-0.5">
        {WEEKDAYS.map((w, idx) => (
          <div
            key={`${w}-${idx}`}
            className="text-center text-[9px] font-bold text-blue-200/80 uppercase leading-tight"
          >
            {w}
          </div>
        ))}
      </div>

      {/* Day cells */}
      <div className="grid grid-cols-7 gap-0.5">
        {calendarCells.map((cell, idx) => {
          if (!cell.day || !cell.iso) {
            return <div key={`empty-${idx}`} className="h-5" />;
          }

          const items = byDate.get(cell.iso) || [];
          const hasSchedule = items.length > 0;
          const isToday = cell.iso === todayISO;
          const isPast = cell.iso < todayISO;

          const tooltipText = hasSchedule
            ? `${formatarDataBR(cell.iso)} — ${items.length} perícia(s) agendada(s):\n${items
                .slice(0, 5)
                .map(i => `• ${i.horario || '07:00'} — ${i.nome}${i.medico_nome ? ` (${i.medico_nome})` : ''}`)
                .join('\n')}${items.length > 5 ? `\n+ ${items.length - 5} outro(s)` : ''}`
            : formatarDataBR(cell.iso);

          if (hasSchedule) {
            return (
              <button
                key={cell.iso}
                type="button"
                onClick={() => onSelectDate(cell.iso!)}
                title={tooltipText}
                className={`h-5 w-full rounded text-[10px] font-bold flex items-center justify-center relative transition-transform hover:scale-105 cursor-pointer ${
                  isPast
                    ? 'bg-emerald-400/35 text-emerald-50 hover:bg-emerald-400/50'
                    : 'bg-emerald-500 text-white hover:bg-emerald-400 shadow-xs'
                } ${isToday ? 'ring-1 ring-white' : ''}`}
              >
                <span className="leading-none">{cell.day}</span>
                {items.length > 1 && (
                  <span className="absolute -top-0.5 -right-0.5 min-w-[11px] h-[11px] px-0.5 rounded-full bg-amber-400 text-[#0F223D] text-[7px] font-black leading-[11px] text-center">
                    {items.length}
                  </span>
                )}
              </button>
            );
          }

          return (
            <div
              key={cell.iso}
              title={tooltipText}
              className={`h-5 w-full rounded text-[10px] flex items-center justify-center leading-none ${
                isToday
                  ? 'ring-1 ring-white/80 font-bold text-white bg-white/15'
                  : isPast
                  ? 'text-blue-200/45'
                  : 'text-blue-50/90'
              }`}
            >
              {cell.day}
            </div>
          );
        })}
      </div>

      {/* Footer legend */}
      <div className="mt-1.5 pt-1.5 border-t border-white/15 flex items-center justify-between text-[9px]">
        <div className="flex items-center gap-1 text-blue-100/90">
          <span className="w-2 h-2 rounded-xs bg-emerald-500 shrink-0" />
          <span className="font-semibold">
            {monthScheduledCount} {monthScheduledCount === 1 ? 'agendamento' : 'agendamentos'}
          </span>
        </div>
        <button
          type="button"
          onClick={onOpenAgenda}
          className="font-bold text-emerald-300 hover:text-emerald-200 underline-offset-2 hover:underline cursor-pointer"
        >
          Ver agenda
        </button>
      </div>
    </div>
  );
};
