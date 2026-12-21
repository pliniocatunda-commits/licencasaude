import React, { useState, useEffect, useMemo, useRef } from 'react';
import { AgendamentoPericia, Doctor, Employee } from '../types/index.ts';
import { formatarMatricula } from '../utils/validation.ts';
import {
  X,
  CalendarDays,
  Clock,
  Stethoscope,
  User,
  CheckCircle2,
  AlertCircle,
  Search,
  RefreshCw,
  Building2
} from 'lucide-react';

interface AgendamentoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: (ag: Partial<AgendamentoPericia>) => Promise<void>;
  employees: Employee[];
  doctors: Doctor[];
  initialAgendamento?: AgendamentoPericia | null;
}

const DEFAULT_HORARIO = '07:00';

const getTodayISO = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

export const AgendamentoModal: React.FC<AgendamentoModalProps> = ({
  isOpen,
  onClose,
  onSave,
  employees,
  doctors,
  initialAgendamento,
}) => {
  const [data, setData] = useState('');
  const [horario, setHorario] = useState(DEFAULT_HORARIO);
  const [matricula, setMatricula] = useState('');
  const [medicoId, setMedicoId] = useState('');
  const [employeeSearchTerm, setEmployeeSearchTerm] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const availableDoctors = useMemo(() => {
    const active = (doctors || []).filter(d => d && d.ativo !== false);
    if (
      initialAgendamento?.medico_id &&
      !active.some(d => d.id === initialAgendamento.medico_id)
    ) {
      const legacyDoc = (doctors || []).find(d => d.id === initialAgendamento.medico_id);
      if (legacyDoc) return [...active, legacyDoc];
    }
    return [...active].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }, [doctors, initialAgendamento]);

  useEffect(() => {
    if (isOpen) {
      if (initialAgendamento) {
        setData(initialAgendamento.data || '');
        setHorario(initialAgendamento.horario || DEFAULT_HORARIO);
        setMatricula(initialAgendamento.matricula || '');
        setMedicoId(initialAgendamento.medico_id || '');
        setEmployeeSearchTerm(!initialAgendamento.matricula ? initialAgendamento.nome || '' : '');
      } else {
        setData(getTodayISO());
        setHorario(DEFAULT_HORARIO);
        setMatricula('');
        setMedicoId('');
        setEmployeeSearchTerm('');
      }
      setIsDropdownOpen(false);
      setError(null);
    }
  }, [initialAgendamento, isOpen]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedEmployee = useMemo(() => {
    if (!matricula) return undefined;
    const formatted = formatarMatricula(matricula);
    return employees.find(
      e =>
        formatarMatricula(e.matricula) === formatted ||
        e.matricula.toUpperCase() === matricula.toUpperCase()
    );
  }, [employees, matricula]);

  const filteredEmployees = useMemo(() => {
    if (!Array.isArray(employees)) return [];
    const rawTerm = employeeSearchTerm.trim().toLowerCase();
    if (!rawTerm) {
      return employees.slice(0, 30);
    }
    const cleanTerm = rawTerm.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const cleanDigits = rawTerm.replace(/\D/g, '');
    return employees
      .filter(emp => {
        if (!emp) return false;
        const mat = String(emp.matricula || '').toLowerCase();
        const matDigits = mat.replace(/\D/g, '');
        const nome = String(emp.nome || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        const cargo = String(emp.cargo || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        const sec = String(emp.secretaria || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '');
        const cpfDigits = String(emp.cpf || '').replace(/\D/g, '');
        return (
          mat.includes(cleanTerm) ||
          (cleanDigits.length > 0 && matDigits.includes(cleanDigits)) ||
          nome.includes(cleanTerm) ||
          cargo.includes(cleanTerm) ||
          sec.includes(cleanTerm) ||
          (cleanDigits.length > 0 && cpfDigits.includes(cleanDigits))
        );
      })
      .slice(0, 30);
  }, [employees, employeeSearchTerm]);

  if (!isOpen) return null;

  const todayISO = getTodayISO();
  const isLegacyWithoutLink = Boolean(initialAgendamento && !initialAgendamento.matricula);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanData = data.trim();
    const cleanHorario = (horario || DEFAULT_HORARIO).trim();

    if (!cleanData || !/^\d{4}-\d{2}-\d{2}$/.test(cleanData)) {
      setError('Informe uma data válida para o agendamento.');
      return;
    }

    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(cleanHorario)) {
      setError('Informe um horário válido (ex.: 07:00).');
      return;
    }

    if (cleanData < todayISO) {
      setError('Não é permitido agendar perícia para uma data passada. Selecione a data de hoje ou uma data futura.');
      return;
    }

    if (!selectedEmployee) {
      setError('Selecione um servidor cadastrado na lista para realizar o agendamento.');
      return;
    }

    if (availableDoctors.length > 0 && !medicoId) {
      setError('Selecione o médico responsável pela perícia.');
      return;
    }

    const selectedDoctor = availableDoctors.find(d => d.id === medicoId);

    try {
      setLoading(true);
      await onSave({
        id: initialAgendamento?.id,
        data: cleanData,
        horario: cleanHorario,
        matricula: selectedEmployee.matricula,
        nome: selectedEmployee.nome,
        secretaria: selectedEmployee.secretaria,
        medico_id: selectedDoctor?.id,
        medico_nome: selectedDoctor?.nome,
        medico_crm: selectedDoctor?.crm,
      });
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Falha ao salvar agendamento.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#0F223D]/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full border border-[#BED4EF] shadow-2xl overflow-visible animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 bg-[#3868A0] text-white flex items-center justify-between border-b border-[#2B5485] rounded-t-2xl">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/20 border border-white/30 flex items-center justify-center text-white">
              <CalendarDays className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                {initialAgendamento ? 'Editar Agendamento' : 'Novo Agendamento de Perícia'}
              </h2>
              <p className="text-xs text-blue-100/80">
                Defina a data, horário, servidor e médico responsável
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-blue-100 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
            title="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl flex items-start gap-2.5 text-xs text-rose-800">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {isLegacyWithoutLink && !selectedEmployee && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-2.5 text-xs text-amber-900">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Este registro anterior foi salvo apenas com o nome{' '}
                <strong>"{initialAgendamento?.nome}"</strong>. Selecione o servidor correspondente abaixo para vincular à matrícula oficial.
              </span>
            </div>
          )}

          {/* Campos 1 e 2: Data e Horário */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-7">
              <label
                htmlFor="agendamento-data"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Data do Agendamento <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <CalendarDays className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="agendamento-data"
                  type="date"
                  min={todayISO}
                  value={data}
                  onChange={e => {
                    setData(e.target.value);
                    if (error) setError(null);
                  }}
                  required
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3868A0] focus:border-[#3868A0] focus:bg-white transition-colors"
                />
              </div>
            </div>

            <div className="sm:col-span-5">
              <label
                htmlFor="agendamento-horario"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
              >
                Horário <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <Clock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="agendamento-horario"
                  type="time"
                  value={horario}
                  onChange={e => {
                    setHorario(e.target.value);
                    if (error) setError(null);
                  }}
                  required
                  className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3868A0] focus:border-[#3868A0] focus:bg-white transition-colors"
                />
              </div>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 -mt-2.5">
            Permitido apenas hoje ou datas futuras. Horário padrão: 07:00.
          </p>

          {/* Campo 3: Servidor Municipal */}
          <div className="relative" ref={dropdownRef}>
            <label
              htmlFor="agendamento-servidor-search"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Servidor Municipal <span className="text-rose-500">*</span>
            </label>

            {selectedEmployee ? (
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-full bg-[#3868A0] text-white flex items-center justify-center font-bold text-sm shrink-0">
                    {selectedEmployee.nome.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-900 text-sm truncate">
                        {selectedEmployee.nome}
                      </span>
                      <span className="px-2 py-0.5 rounded font-mono font-bold text-[11px] bg-slate-200 text-slate-800">
                        Matrícula: {selectedEmployee.matricula}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 truncate mt-0.5 flex items-center gap-1">
                      <Building2 className="w-3 h-3 shrink-0" />
                      <span className="truncate">
                        {selectedEmployee.cargo} · {selectedEmployee.secretaria}
                      </span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMatricula('');
                    setEmployeeSearchTerm('');
                    setIsDropdownOpen(true);
                  }}
                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs border border-slate-300 transition-colors flex items-center gap-1.5 shrink-0 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#3868A0]" />
                  <span>Trocar</span>
                </button>
              </div>
            ) : (
              <div className="relative">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="agendamento-servidor-search"
                    type="text"
                    value={employeeSearchTerm}
                    onChange={e => {
                      setEmployeeSearchTerm(e.target.value);
                      setIsDropdownOpen(true);
                      if (error) setError(null);
                    }}
                    onFocus={() => setIsDropdownOpen(true)}
                    placeholder="Buscar por matrícula, nome ou CPF do servidor..."
                    autoComplete="off"
                    className="w-full pl-9 pr-8 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#3868A0] focus:border-[#3868A0] focus:bg-white transition-colors"
                  />
                  {employeeSearchTerm && (
                    <button
                      type="button"
                      onClick={() => setEmployeeSearchTerm('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5 rounded cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {isDropdownOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-50 overflow-hidden">
                    <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center justify-between">
                      <span>Servidores Cadastrados</span>
                      <span>{filteredEmployees.length} encontrado(s)</span>
                    </div>

                    <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {filteredEmployees.length === 0 ? (
                        <div className="p-4 text-center text-slate-500 text-xs">
                          <User className="w-6 h-6 text-slate-300 mx-auto mb-1" />
                          <p className="font-semibold text-slate-700">Nenhum servidor encontrado</p>
                          <p className="text-[11px] text-slate-400 mt-0.5">
                            Somente servidores cadastrados podem ser agendados.
                          </p>
                        </div>
                      ) : (
                        filteredEmployees.map(emp => (
                          <button
                            key={emp.matricula}
                            type="button"
                            onClick={() => {
                              setMatricula(emp.matricula);
                              setEmployeeSearchTerm('');
                              setIsDropdownOpen(false);
                              setError(null);
                            }}
                            className="w-full text-left px-3.5 py-2.5 hover:bg-blue-50/70 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-slate-900 text-xs truncate">
                                  {emp.nome}
                                </span>
                                <span className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 shrink-0">
                                  {emp.matricula}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                {emp.cargo} · {emp.secretaria}
                              </p>
                            </div>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded border shrink-0 ${
                                emp.status === 'Ativo'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200'
                              }`}
                            >
                              {emp.status}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Campo 4: Médico Perito */}
          <div>
            <label
              htmlFor="agendamento-medico"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              Médico Perito {availableDoctors.length > 0 && <span className="text-rose-500">*</span>}
            </label>
            <div className="relative">
              <Stethoscope className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="agendamento-medico"
                value={medicoId}
                onChange={e => {
                  setMedicoId(e.target.value);
                  if (error) setError(null);
                }}
                required={availableDoctors.length > 0}
                className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#3868A0] focus:border-[#3868A0] focus:bg-white transition-colors cursor-pointer"
              >
                <option value="">
                  {availableDoctors.length > 0
                    ? 'Selecione o médico perito...'
                    : 'Nenhum médico cadastrado'}
                </option>
                {availableDoctors.map(doc => (
                  <option key={doc.id} value={doc.id}>
                    {doc.nome} — {doc.crm}
                    {doc.ativo === false ? ' (Inativo)' : ''}
                  </option>
                ))}
              </select>
            </div>
            {availableDoctors.length === 0 && (
              <p className="text-[11px] text-amber-700 mt-1">
                Cadastre médicos em <strong>Cadastros → Médicos Peritos</strong> para vinculá-los aos agendamentos.
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading || !selectedEmployee}
              className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {loading
                  ? 'Salvando...'
                  : initialAgendamento
                  ? 'Salvar Alterações'
                  : 'Cadastrar Agendamento'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
