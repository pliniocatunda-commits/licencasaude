import React, { useState, useMemo, useEffect } from 'react';
import { AgendamentoPericia, Employee } from '../types/index.ts';
import { formatarDataBR, formatarMatricula } from '../utils/validation.ts';
import { WhatsAppAgendamentoModal } from './WhatsAppAgendamentoModal.tsx';
import {
  CalendarDays,
  Plus,
  Search,
  Edit2,
  Trash2,
  RefreshCw,
  X,
  CalendarCheck2,
  Clock,
  AlertCircle,
  Check,
  MessageCircle,
  Stethoscope
} from 'lucide-react';

interface AgendamentosViewProps {
  agendamentos: AgendamentoPericia[];
  employees?: Employee[];
  onRefresh: () => void;
  onOpenNewAgendamento: () => void;
  onEditAgendamento: (ag: AgendamentoPericia) => void;
  onDeleteAgendamento: (id: string) => Promise<void>;
  initialDateFilter?: string;
  onClearInitialDateFilter?: () => void;
}

const getTodayISO = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const AgendamentosView: React.FC<AgendamentosViewProps> = ({
  agendamentos,
  employees = [],
  onRefresh,
  onOpenNewAgendamento,
  onEditAgendamento,
  onDeleteAgendamento,
  initialDateFilter,
  onClearInitialDateFilter,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [dateFilter, setDateFilter] = useState(initialDateFilter || '');
  const [periodFilter, setPeriodFilter] = useState<'ALL' | 'TODAY' | 'UPCOMING' | 'PAST'>('ALL');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [whatsAppTarget, setWhatsAppTarget] = useState<AgendamentoPericia | null>(null);

  useEffect(() => {
    if (initialDateFilter !== undefined) {
      setDateFilter(initialDateFilter);
      if (initialDateFilter) {
        setPeriodFilter('ALL');
      }
      onClearInitialDateFilter?.();
    }
  }, [initialDateFilter, onClearInitialDateFilter]);

  const todayISO = getTodayISO();

  const stats = useMemo(() => {
    const total = agendamentos.length;
    const hoje = agendamentos.filter(a => a.data === todayISO).length;
    const proximos = agendamentos.filter(a => a.data > todayISO).length;
    return { total, hoje, proximos };
  }, [agendamentos, todayISO]);

  const employeeByMatricula = useMemo(() => {
    const map = new Map<string, Employee>();
    employees.forEach(emp => {
      if (emp?.matricula) {
        map.set(formatarMatricula(emp.matricula), emp);
        map.set(emp.matricula.toUpperCase(), emp);
      }
    });
    return map;
  }, [employees]);

  const filteredAgendamentos = useMemo(() => {
    return agendamentos
      .filter(ag => {
        if (dateFilter && ag.data !== dateFilter) return false;
        if (!dateFilter) {
          if (periodFilter === 'TODAY' && ag.data !== todayISO) return false;
          if (periodFilter === 'UPCOMING' && ag.data < todayISO) return false;
          if (periodFilter === 'PAST' && ag.data >= todayISO) return false;
        }
        if (searchTerm.trim()) {
          const q = searchTerm.toLowerCase().trim();
          const qNorm = q.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          const qDigits = q.replace(/\D/g, '');
          const emp = ag.matricula
            ? employeeByMatricula.get(formatarMatricula(ag.matricula)) ||
              employeeByMatricula.get(ag.matricula.toUpperCase())
            : undefined;
          const displayNome = (emp?.nome || ag.nome || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          const displayMat = String(ag.matricula || '').toLowerCase();
          const displayMatDigits = displayMat.replace(/\D/g, '');
          const displaySec = String(emp?.secretaria || ag.secretaria || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          const displayMedico = String(ag.medico_nome || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
          const displayCrm = String(ag.medico_crm || '').toLowerCase();
          const displayHorario = String(ag.horario || '07:00');
          const empCpfDigits = String(emp?.cpf || '').replace(/\D/g, '');
          const matchDataBR = formatarDataBR(ag.data).includes(q);
          const matchDataISO = ag.data.includes(q);
          if (
            !displayNome.includes(qNorm) &&
            !displayMat.includes(q) &&
            !(qDigits.length > 0 && displayMatDigits.includes(qDigits)) &&
            !displaySec.includes(qNorm) &&
            !displayMedico.includes(qNorm) &&
            !displayCrm.includes(q) &&
            !displayHorario.includes(q) &&
            !(qDigits.length > 0 && empCpfDigits.includes(qDigits)) &&
            !matchDataBR &&
            !matchDataISO
          ) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        if (a.data !== b.data) return a.data.localeCompare(b.data);
        const ha = a.horario || '07:00';
        const hb = b.horario || '07:00';
        if (ha !== hb) return ha.localeCompare(hb);
        return a.nome.localeCompare(b.nome, 'pt-BR');
      });
  }, [agendamentos, employeeByMatricula, searchTerm, dateFilter, periodFilter, todayISO]);

  const hasFilters = Boolean(searchTerm.trim() || dateFilter || periodFilter !== 'ALL');

  const handleClearFilters = () => {
    setSearchTerm('');
    setDateFilter('');
    setPeriodFilter('ALL');
  };

  const handleDelete = async (id: string) => {
    setActionError(null);
    setIsDeletingId(id);
    try {
      await onDeleteAgendamento(id);
      setDeleteConfirmId(null);
    } catch (err) {
      setActionError((err as Error).message || 'Erro ao excluir agendamento.');
    } finally {
      setIsDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-[#1E426D]" />
            <span>Agendamentos de Perícias</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Controle e cadastro de agendamentos de perícias médicas exclusivo para servidores municipais cadastrados.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onRefresh}
            className="p-2 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold shadow-2xs transition-colors cursor-pointer"
            title="Atualizar lista de agendamentos"
          >
            <RefreshCw className="w-4 h-4 text-slate-600" />
          </button>

          <button
            type="button"
            onClick={onOpenNewAgendamento}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Novo Agendamento</span>
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        <button
          type="button"
          onClick={() => {
            setDateFilter('');
            setPeriodFilter('ALL');
          }}
          className={`text-left bg-gradient-to-br from-[#1E426D]/10 via-blue-50/70 to-white rounded-xl p-4 border shadow-2xs transition-all cursor-pointer ${
            periodFilter === 'ALL' && !dateFilter
              ? 'border-[#1E426D] ring-1 ring-[#1E426D]/20'
              : 'border-blue-200 hover:border-blue-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold text-[#1E426D] uppercase tracking-wider">
              Total Agendados
            </span>
            <CalendarDays className="w-4 h-4 text-[#1E426D]" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-[#0F223D] mt-1.5 tabular-nums">
            {stats.total}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setDateFilter('');
            setPeriodFilter('TODAY');
          }}
          className={`text-left bg-gradient-to-br from-emerald-500/10 via-emerald-50/70 to-white rounded-xl p-4 border shadow-2xs transition-all cursor-pointer ${
            periodFilter === 'TODAY' && !dateFilter
              ? 'border-emerald-500 ring-1 ring-emerald-500/20'
              : 'border-emerald-200 hover:border-emerald-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold text-emerald-900 uppercase tracking-wider">
              Agendados para Hoje
            </span>
            <CalendarCheck2 className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-emerald-950 mt-1.5 tabular-nums">
            {stats.hoje}
          </div>
        </button>

        <button
          type="button"
          onClick={() => {
            setDateFilter('');
            setPeriodFilter('UPCOMING');
          }}
          className={`text-left bg-gradient-to-br from-sky-500/10 via-sky-50/70 to-white rounded-xl p-4 border shadow-2xs transition-all cursor-pointer ${
            periodFilter === 'UPCOMING' && !dateFilter
              ? 'border-sky-500 ring-1 ring-sky-500/20'
              : 'border-sky-200 hover:border-sky-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-extrabold text-sky-900 uppercase tracking-wider">
              Próximas Datas
            </span>
            <Clock className="w-4 h-4 text-sky-700" />
          </div>
          <div className="text-2xl font-extrabold font-mono text-sky-950 mt-1.5 tabular-nums">
            {stats.proximos}
          </div>
        </button>
      </div>

      {actionError && (
        <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-center gap-2 text-xs text-rose-800">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Search & Filter Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Search */}
          <div className="md:col-span-6 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar por servidor, matrícula, CPF, secretaria ou data..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3868A0] focus:bg-white text-slate-900 placeholder-slate-400"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Period Select */}
          <div className="md:col-span-3">
            <select
              value={periodFilter}
              onChange={e => {
                setDateFilter('');
                setPeriodFilter(e.target.value as 'ALL' | 'TODAY' | 'UPCOMING' | 'PAST');
              }}
              className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3868A0] text-slate-800 font-medium cursor-pointer"
            >
              <option value="ALL">Todos os Períodos</option>
              <option value="TODAY">Somente Hoje</option>
              <option value="UPCOMING">Hoje e Próximos</option>
              <option value="PAST">Datas Anteriores</option>
            </select>
          </div>

          {/* Specific Date */}
          <div className="md:col-span-3 flex items-center gap-2">
            <input
              type="date"
              value={dateFilter}
              onChange={e => setDateFilter(e.target.value)}
              title="Filtrar por data específica"
              className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#3868A0] text-slate-800 font-medium"
            />
            {hasFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="px-2.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors shrink-0 cursor-pointer"
                title="Limpar filtros"
              >
                Limpar
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center justify-between text-xs text-slate-500 pt-2 border-t border-slate-100">
          <div>
            Exibindo{' '}
            <span className="font-semibold text-slate-900 font-mono tabular-nums">
              {filteredAgendamentos.length}
            </span>{' '}
            de{' '}
            <span className="font-semibold text-slate-900 font-mono tabular-nums">
              {agendamentos.length}
            </span>{' '}
            agendamento(s)
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                <th className="py-3 px-5 w-52">Data / Horário</th>
                <th className="py-3 px-4 w-32">Matrícula</th>
                <th className="py-3 px-5">Servidor</th>
                <th className="py-3 px-4 w-56">Médico Perito</th>
                <th className="py-3 px-5 text-right w-36">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredAgendamentos.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-14 text-slate-400">
                    <CalendarDays className="w-8 h-8 mx-auto text-slate-300 mb-2" />
                    <p className="text-sm font-semibold text-slate-600">
                      {hasFilters
                        ? 'Nenhum agendamento encontrado para os filtros aplicados.'
                        : 'Nenhum agendamento de perícia cadastrado ainda.'}
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      {hasFilters
                        ? 'Ajuste a busca ou limpe os filtros para visualizar todos os registros.'
                        : 'Clique em "Novo Agendamento" para selecionar a data e o servidor cadastrado.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredAgendamentos.map(ag => {
                  const isToday = ag.data === todayISO;
                  const isPast = ag.data < todayISO;
                  const emp = ag.matricula
                    ? employeeByMatricula.get(formatarMatricula(ag.matricula)) ||
                      employeeByMatricula.get(ag.matricula.toUpperCase())
                    : undefined;
                  const displayNome = emp?.nome || ag.nome;
                  const displaySecretaria = emp?.secretaria || ag.secretaria;

                  return (
                    <tr
                      key={ag.id}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isToday ? 'bg-emerald-50/30' : ''
                      }`}
                    >
                      {/* Data / Horário */}
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`font-mono font-bold tabular-nums px-2.5 py-1 rounded-lg border text-xs ${
                              isToday
                                ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                : isPast
                                ? 'bg-slate-100 text-slate-600 border-slate-200'
                                : 'bg-blue-50 text-[#1E426D] border-blue-200'
                            }`}
                          >
                            {formatarDataBR(ag.data)}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono font-semibold text-[11px] text-slate-700 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded">
                            <Clock className="w-3 h-3 text-slate-500" />
                            {ag.horario || '07:00'}
                          </span>
                          {isToday && (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                              Hoje
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Matrícula */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {ag.matricula ? (
                          <span className="font-mono font-bold text-slate-800 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded text-xs">
                            {ag.matricula}
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
                            Vincular
                          </span>
                        )}
                      </td>

                      {/* Servidor */}
                      <td className="py-3.5 px-5">
                        <div className="font-semibold text-slate-900 text-sm">
                          {displayNome}
                        </div>
                        {displaySecretaria && (
                          <div className="text-[11px] text-slate-500 mt-0.5 truncate max-w-md">
                            {displaySecretaria}
                          </div>
                        )}
                      </td>

                      {/* Médico Perito */}
                      <td className="py-3.5 px-4">
                        {ag.medico_nome ? (
                          <div className="flex items-start gap-1.5">
                            <Stethoscope className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-800 text-xs truncate max-w-[190px]">
                                {ag.medico_nome}
                              </div>
                              {ag.medico_crm && (
                                <div className="text-[10px] font-mono text-slate-500">
                                  {ag.medico_crm}
                                </div>
                              )}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">
                            Não definido
                          </span>
                        )}
                      </td>

                      {/* Ações */}
                      <td className="py-3.5 px-5 whitespace-nowrap text-right">
                        {deleteConfirmId === ag.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleDelete(ag.id)}
                              disabled={isDeletingId === ag.id}
                              className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-md text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50"
                              title="Confirmar exclusão"
                            >
                              <Check className="w-3 h-3" />
                              <span>{isDeletingId === ag.id ? '...' : 'Confirmar'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(null)}
                              className="p-1 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-md cursor-pointer"
                              title="Cancelar exclusão"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setWhatsAppTarget(ag)}
                              className="p-1.5 text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition-colors cursor-pointer"
                              title="Avisar servidor via WhatsApp"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onEditAgendamento(ag)}
                              className="p-1.5 text-slate-500 hover:text-[#1E426D] hover:bg-blue-50 rounded-lg transition-colors cursor-pointer"
                              title="Editar agendamento"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmId(ag.id)}
                              className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                              title="Excluir agendamento"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      <WhatsAppAgendamentoModal
        isOpen={Boolean(whatsAppTarget)}
        onClose={() => setWhatsAppTarget(null)}
        agendamento={whatsAppTarget}
        employee={
          whatsAppTarget?.matricula
            ? employeeByMatricula.get(formatarMatricula(whatsAppTarget.matricula)) ||
              employeeByMatricula.get(whatsAppTarget.matricula.toUpperCase())
            : undefined
        }
      />
    </div>
  );
};
