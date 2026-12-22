import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Occurrence, UserRole, Employee } from '../types/index.ts';
import { ProrrogacoesHistoryModal } from './ProrrogacoesHistoryModal.tsx';
import { 
  formatarDataBR, 
  exportarCSV,
  calcularDiasPagos,
  isPrevisaoRetornoEmAtraso,
  calcularDiasAtraso
} from '../utils/validation.ts';
import { 
  Search, 
  Filter, 
  Download, 
  Plus, 
  FileText, 
  Clock, 
  CheckCircle2, 
  AlertCircle, 
  AlertTriangle,
  RefreshCw, 
  Printer, 
  Trash2, 
  Edit2, 
  ChevronLeft, 
  ChevronRight, 
  ChevronsLeft,
  ChevronsRight,
  X,
  Stethoscope,
  Calendar,
  FileCheck,
  Paperclip,
  Eye,
  History,
  FileSpreadsheet,
  FileBadge,
  ShieldCheck,
  Undo2,
  Archive,
  Pin,
  ArrowUp,
  ArrowDown,
  ArrowUpDown
} from 'lucide-react';

interface OccurrencesViewProps {
  occurrences: Occurrence[];
  employees: Employee[];
  userRole: UserRole;
  onRefresh: () => void;
  onOpenNewOccurrence: (matricula?: string) => void;
  onOpenEditOccurrence: (occ: Occurrence) => void;
  onOpenProrrogar: (occ: Occurrence) => void;
  onOpenConcluir: (occ: Occurrence) => void;
  onOpenCancelar: (occ: Occurrence) => void;
  onOpenConverterDefinitiva: (occ: Occurrence) => void;
  onOpenConverterPermanente?: (occ: Occurrence) => void;
  onOpenRetornoTrabalho?: (occ: Occurrence) => void;
  onPrintOccurrence: (occ: Occurrence) => void;
  onDeleteOccurrence: (id: string) => void;
  onViewEmployeeDetailByMatricula: (matricula: string) => void;
  onOpenExecutiveReport?: () => void;
  onOpenAuditTrail?: () => void;
  initialTipoFilter?: string;
  initialStatusFilter?: string;
  initialSearchTerm?: string;
  onClearInitialFilters?: () => void;
}

export const OccurrencesView: React.FC<OccurrencesViewProps> = ({
  occurrences,
  employees,
  userRole,
  onRefresh,
  onOpenNewOccurrence,
  onOpenEditOccurrence,
  onOpenProrrogar,
  onOpenConcluir,
  onOpenCancelar,
  onOpenConverterDefinitiva,
  onOpenConverterPermanente,
  onOpenRetornoTrabalho,
  onPrintOccurrence,
  onDeleteOccurrence,
  onViewEmployeeDetailByMatricula,
  onOpenExecutiveReport,
  onOpenAuditTrail,
  initialTipoFilter,
  initialStatusFilter,
  initialSearchTerm,
  onClearInitialFilters,
}) => {
  const [searchTerm, setSearchTerm] = useState(initialSearchTerm || '');
  const [selectedTipo, setSelectedTipo] = useState(initialTipoFilter || 'ALL');
  const [selectedStatus, setSelectedStatus] = useState(initialStatusFilter || 'ALL');
  const [dataInicioFilter, setDataInicioFilter] = useState('');
  const [dataTerminoFilter, setDataTerminoFilter] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [historyModalOccurrence, setHistoryModalOccurrence] = useState<Occurrence | null>(null);
  const [occurrenceToDelete, setOccurrenceToDelete] = useState<Occurrence | null>(null);
  const [isProcessingDelete, setIsProcessingDelete] = useState(false);
  const [sortField, setSortField] = useState<'id' | 'employee_nome' | 'tipo' | 'employee_secretaria' | 'data_inicio' | 'data_termino'>('id');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  // Sincroniza filtros recebidos via navegação externa (ex: cliques nos painéis do Dashboard)
  useEffect(() => {
    if (initialTipoFilter !== undefined) {
      setSelectedTipo(initialTipoFilter);
      setCurrentPage(1);
    }
  }, [initialTipoFilter]);

  useEffect(() => {
    if (initialStatusFilter !== undefined) {
      setSelectedStatus(initialStatusFilter);
      setCurrentPage(1);
    }
  }, [initialStatusFilter]);

  useEffect(() => {
    if (initialSearchTerm !== undefined) {
      setSearchTerm(initialSearchTerm);
      setCurrentPage(1);
    }
  }, [initialSearchTerm]);

  const handleToggleSort = (field: 'id' | 'employee_nome' | 'tipo' | 'employee_secretaria' | 'data_inicio' | 'data_termino') => {
    if (sortField === field) {
      setSortOrder(prev => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortOrder('asc');
    }
    setCurrentPage(1);
  };

  const [freezeColumns, setFreezeColumns] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('ipme_freeze_occurrences_columns');
      return saved !== 'false'; // Padrão: ativado para facilitar visualização
    } catch {
      return true;
    }
  });
  const pageSize = 8;

  // Referências para a tabela e barra de rolagem superior sincronizada
  const tableContainerRef = useRef<HTMLDivElement>(null);
  const topScrollRef = useRef<HTMLDivElement>(null);
  const topScrollInnerRef = useRef<HTMLDivElement>(null);

  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const [isTableInView, setIsTableInView] = useState(true);
  const [buttonHorizontalPos, setButtonHorizontalPos] = useState({ left: 16, right: 16 });

  const isMouseDownRef = useRef(false);
  const startXRef = useRef(0);
  const scrollLeftRef = useRef(0);
  const hasMovedRef = useRef(false);

  // Sincronização direta unidirecional entre barra superior e tabela (Zero loops, zero tremores)
  useEffect(() => {
    const tableEl = tableContainerRef.current;
    const topEl = topScrollRef.current;
    if (!tableEl || !topEl) return;

    let activeSource: 'top' | 'table' | null = null;
    let releaseTimer: ReturnType<typeof setTimeout> | null = null;

    const onTableScroll = () => {
      // Se quem está no controle da rolagem é a barra superior, NÃO reescrevemos na barra superior!
      if (activeSource === 'top') return;
      activeSource = 'table';
      if (releaseTimer) clearTimeout(releaseTimer);
      releaseTimer = setTimeout(() => { activeSource = null; }, 80);

      topEl.scrollLeft = tableEl.scrollLeft;

      const leftActive = tableEl.scrollLeft > 15;
      const rightActive = tableEl.scrollWidth - tableEl.clientWidth - tableEl.scrollLeft > 15;
      setCanScrollLeft(prev => (prev !== leftActive ? leftActive : prev));
      setCanScrollRight(prev => (prev !== rightActive ? rightActive : prev));
    };

    const onTopScroll = () => {
      // Se quem está no controle da rolagem é a tabela, NÃO reescrevemos na tabela!
      if (activeSource === 'table') return;
      activeSource = 'top';
      if (releaseTimer) clearTimeout(releaseTimer);
      releaseTimer = setTimeout(() => { activeSource = null; }, 80);

      tableEl.scrollLeft = topEl.scrollLeft;

      const leftActive = tableEl.scrollLeft > 15;
      const rightActive = tableEl.scrollWidth - tableEl.clientWidth - tableEl.scrollLeft > 15;
      setCanScrollLeft(prev => (prev !== leftActive ? leftActive : prev));
      setCanScrollRight(prev => (prev !== rightActive ? rightActive : prev));
    };

    tableEl.addEventListener('scroll', onTableScroll, { passive: true });
    topEl.addEventListener('scroll', onTopScroll, { passive: true });

    return () => {
      if (releaseTimer) clearTimeout(releaseTimer);
      tableEl.removeEventListener('scroll', onTableScroll);
      topEl.removeEventListener('scroll', onTopScroll);
    };
  }, []);

  // Medição da largura exata da tabela e alinhamento dos botões (Apenas ao redimensionar / trocar de página)
  useEffect(() => {
    const tableEl = tableContainerRef.current;
    if (!tableEl) return;

    const measureLayout = () => {
      if (topScrollInnerRef.current && tableEl.scrollWidth > 0) {
        topScrollInnerRef.current.style.width = `${tableEl.scrollWidth}px`;
      }
      const rect = tableEl.getBoundingClientRect();
      setButtonHorizontalPos({
        left: Math.max(rect.left + 8, 12),
        right: Math.max(window.innerWidth - rect.right + 8, 12)
      });
      const leftActive = tableEl.scrollLeft > 15;
      const rightActive = tableEl.scrollWidth - tableEl.clientWidth - tableEl.scrollLeft > 15;
      setCanScrollLeft(prev => (prev !== leftActive ? leftActive : prev));
      setCanScrollRight(prev => (prev !== rightActive ? rightActive : prev));
    };

    measureLayout();
    const timer = setTimeout(measureLayout, 80);
    window.addEventListener('resize', measureLayout);

    return () => {
      clearTimeout(timer);
      window.removeEventListener('resize', measureLayout);
    };
  }, [currentPage, occurrences]);

  // Monitora visibilidade da tabela na tela de forma otimizada (IntersectionObserver, roda fora da main thread)
  useEffect(() => {
    const tableEl = tableContainerRef.current;
    if (!tableEl) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        setIsTableInView(entry.isIntersecting);
      },
      { threshold: 0.05 }
    );

    observer.observe(tableEl);
    return () => observer.disconnect();
  }, []);

  const animationFrameRef = useRef<number | null>(null);
  const targetScrollRef = useRef<number | null>(null);
  const holdTimerRef = useRef<NodeJS.Timeout | null>(null);
  const holdIntervalRef = useRef<NodeJS.Timeout | null>(null);

  // Navegação horizontal instantânea e ultra-rápida (140ms com aceleração acumulativa em cliques rápidos)
  const scrollFast = (direction: 'left' | 'right') => {
    const el = tableContainerRef.current;
    if (!el) return;

    // Avança 580px (aproximadamente metade da tabela / 3 a 4 colunas de uma vez só)
    const step = 580;
    const maxScroll = el.scrollWidth - el.clientWidth;
    const currentTarget = targetScrollRef.current !== null ? targetScrollRef.current : el.scrollLeft;
    const nextTarget = direction === 'right' 
      ? Math.min(maxScroll, currentTarget + step) 
      : Math.max(0, currentTarget - step);

    targetScrollRef.current = nextTarget;

    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
    }

    const startPos = el.scrollLeft;
    const distance = nextTarget - startPos;
    const startTime = performance.now();
    const duration = 140; // 140ms: super ágil e instantâneo

    const stepAnimation = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      // Easing veloz e suave (easeOutQuad)
      const ease = progress * (2 - progress);
      el.scrollLeft = startPos + distance * ease;

      if (progress < 1) {
        animationFrameRef.current = requestAnimationFrame(stepAnimation);
      } else {
        el.scrollLeft = nextTarget;
        targetScrollRef.current = null;
        animationFrameRef.current = null;
      }
    };

    animationFrameRef.current = requestAnimationFrame(stepAnimation);
  };

  // Salto direto para o início ou final da tabela ao dar duplo clique
  const handleDoubleClickNav = (direction: 'left' | 'right') => {
    const el = tableContainerRef.current;
    if (!el) return;
    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
    targetScrollRef.current = null;
    el.scrollLeft = direction === 'right' ? el.scrollWidth : 0;
  };

  // Suporte a pressionar e segurar o botão com o mouse para deslizar em alta velocidade contínua
  const handleStartHold = (direction: 'left' | 'right') => {
    scrollFast(direction);
    holdTimerRef.current = setTimeout(() => {
      holdIntervalRef.current = setInterval(() => {
        const el = tableContainerRef.current;
        if (!el) return;
        el.scrollLeft += direction === 'right' ? 38 : -38;
      }, 16);
    }, 200);
  };

  const handleEndHold = () => {
    if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
    if (holdIntervalRef.current) clearInterval(holdIntervalRef.current);
  };

  useEffect(() => {
    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current);
      if (holdTimerRef.current) clearTimeout(holdTimerRef.current);
      if (holdIntervalRef.current) clearInterval(holdIntervalRef.current);
    };
  }, []);

  // Drag-to-scroll com o mouse (arraste fluido estilo celular/tablet)
  const handleMouseDown = (e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.closest('button, a, input, select, textarea, [role="button"]')) {
      return;
    }
    isMouseDownRef.current = true;
    hasMovedRef.current = false;
    startXRef.current = e.pageX - (tableContainerRef.current?.offsetLeft || 0);
    scrollLeftRef.current = tableContainerRef.current?.scrollLeft || 0;
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isMouseDownRef.current || !tableContainerRef.current) return;
    e.preventDefault();
    const x = e.pageX - (tableContainerRef.current.offsetLeft || 0);
    const walk = x - startXRef.current;
    if (Math.abs(walk) > 4) {
      hasMovedRef.current = true;
      if (!isDragging) setIsDragging(true);
    }
    tableContainerRef.current.scrollLeft = scrollLeftRef.current - walk;
  };

  const handleMouseUpOrLeave = () => {
    isMouseDownRef.current = false;
    setIsDragging(false);
  };

  const handleClickCapture = (e: React.MouseEvent) => {
    if (hasMovedRef.current) {
      e.stopPropagation();
      e.preventDefault();
      hasMovedRef.current = false;
    }
  };

  // Suporte a Shift + Wheel para rolagem horizontal
  const handleWheel = (e: React.WheelEvent) => {
    if (e.shiftKey && tableContainerRef.current) {
      tableContainerRef.current.scrollLeft += e.deltaY;
    }
  };

  // Total de ocorrências com previsão de retorno em atraso
  const totalEmAtraso = useMemo(() => {
    return occurrences.filter(occ => isPrevisaoRetornoEmAtraso(occ.data_termino, occ.status, occ.tipo)).length;
  }, [occurrences]);

  // Total de perícias vencendo nos próximos 30 dias
  const totalVencendo30d = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    const next30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    return occurrences.filter(
      occ => (occ.status === 'Ativa' || occ.status === 'Prorrogada') &&
             occ.data_termino >= todayStr && 
             occ.data_termino <= next30Days
    ).length;
  }, [occurrences]);

  // Total de licenças saúde concluídas nos últimos 30 dias
  const totalSaudeConcluidas30d = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    const thirtyDaysAgoStr = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    return occurrences.filter(occ => {
      if (occ.tipo !== 'Licença Saúde' || occ.status !== 'Concluída') return false;
      const d = (occ.data_retorno || occ.updated_at || occ.data_termino || '').split('T')[0];
      return d >= thirtyDaysAgoStr && d <= todayStr;
    }).length;
  }, [occurrences]);

  // Filter and sort occurrences - Ordenação Automática Interativa com Padrão Código ID crescente
  const filteredOccurrences = useMemo(() => {
    const todayStr = new Date().toISOString().split('T')[0];
    const next30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const thirtyDaysAgoStr = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const list = occurrences.filter(occ => {
      // Tipo
      if (selectedTipo !== 'ALL' && occ.tipo !== selectedTipo) return false;

      // Status
      if (selectedStatus === 'EM_ATRASO') {
        if (!isPrevisaoRetornoEmAtraso(occ.data_termino, occ.status, occ.tipo)) return false;
      } else if (selectedStatus === 'VENCENDO_30_DIAS') {
        const isExpiring = (occ.status === 'Ativa' || occ.status === 'Prorrogada') &&
          occ.data_termino >= todayStr && occ.data_termino <= next30Days;
        if (!isExpiring) return false;
      } else if (selectedStatus === 'CONCLUIDAS_30_DIAS') {
        const d = (occ.data_retorno || occ.updated_at || occ.data_termino || '').split('T')[0];
        const isRecent = d >= thirtyDaysAgoStr && d <= todayStr;
        if (occ.status !== 'Concluída' || !isRecent) return false;
      } else if (selectedStatus !== 'ALL' && occ.status !== selectedStatus) {
        return false;
      }

      // Date start
      if (dataInicioFilter && occ.data_inicio < dataInicioFilter) return false;

      // Date end
      if (dataTerminoFilter && occ.data_termino > dataTerminoFilter) return false;

      // Search term
      if (searchTerm.trim()) {
        const q = searchTerm.trim().toLowerCase();
        const matchId = occ.id.toLowerCase().includes(q);
        const matchMatricula = occ.matricula.toLowerCase().includes(q);
        const matchNome = (occ.employee_nome || '').toLowerCase().includes(q);
        const matchCargo = (occ.employee_cargo || '').toLowerCase().includes(q);
        const matchSecretaria = (occ.employee_secretaria || '').toLowerCase().includes(q);
        const matchCid = (occ.cid || '').toLowerCase().includes(q);
        const matchPerito = (occ.medico_perito || '').toLowerCase().includes(q);

        return matchId || matchMatricula || matchNome || matchCargo || matchSecretaria || matchCid || matchPerito;
      }

      return true;
    });

    return [...list].sort((a, b) => {
      let comparison = 0;
      if (sortField === 'id') {
        const numA = parseInt(a.id.replace(/\D/g, ''), 10);
        const numB = parseInt(b.id.replace(/\D/g, ''), 10);
        if (!isNaN(numA) && !isNaN(numB) && numA !== numB) {
          comparison = numA - numB;
        } else {
          comparison = a.id.localeCompare(b.id, 'pt-BR', { numeric: true });
        }
      } else if (sortField === 'employee_nome') {
        const nameA = a.employee_nome || '';
        const nameB = b.employee_nome || '';
        comparison = nameA.localeCompare(nameB, 'pt-BR', { sensitivity: 'base' });
      } else if (sortField === 'tipo') {
        const tipoA = a.tipo || '';
        const tipoB = b.tipo || '';
        comparison = tipoA.localeCompare(tipoB, 'pt-BR');
      } else if (sortField === 'employee_secretaria') {
        const secA = a.employee_secretaria || '';
        const secB = b.employee_secretaria || '';
        comparison = secA.localeCompare(secB, 'pt-BR', { sensitivity: 'base' });
      } else if (sortField === 'data_inicio') {
        const dA = a.data_inicio || '';
        const dB = b.data_inicio || '';
        comparison = dA.localeCompare(dB);
      } else if (sortField === 'data_termino') {
        const dA = a.data_termino || '';
        const dB = b.data_termino || '';
        comparison = dA.localeCompare(dB);
      }
      return sortOrder === 'asc' ? comparison : -comparison;
    });
  }, [occurrences, searchTerm, selectedTipo, selectedStatus, dataInicioFilter, dataTerminoFilter, sortField, sortOrder]);

  // Pagination
  const totalPages = Math.ceil(filteredOccurrences.length / pageSize) || 1;
  const paginatedOccurrences = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredOccurrences.slice(start, start + pageSize);
  }, [filteredOccurrences, currentPage, pageSize]);

  // Export to CSV
  const handleExportCSV = () => {
    const headers = [
      'Código ID',
      'Matrícula',
      'Nome do Servidor',
      'Cargo',
      'Secretaria',
      'Tipo',
      'Data de Afastamento',
      'Previsão de Retorno',
      'Total de Dias',
      'Dias Pagos',
      'CID-10',
      'Médico Perito',
      'CRM',
      'Status',
      'Data de Cadastro',
    ];
    const rows = filteredOccurrences.map(o => [
      o.id,
      o.matricula,
      o.employee_nome || '',
      o.employee_cargo || '',
      o.employee_secretaria || '',
      o.tipo,
      formatarDataBR(o.data_inicio),
      formatarDataBR(o.data_termino),
      o.quantidade_dias,
      calcularDiasPagos(o.quantidade_dias),
      o.cid || '',
      o.medico_perito,
      o.crm,
      o.status,
      formatarDataBR(o.created_at),
    ]);
    exportarCSV('IPME_Licencas_e_Readaptacoes_Eusebio', headers, rows);
  };

  return (
    <div className="space-y-6">
      {/* View Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-slate-900">
            Acompanhamento de Licenças Saúde & Readaptações
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Junta Médica Pericial Oficial · Instituto de Previdência do Município de Eusébio (IPME).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-2.5">
          {onOpenExecutiveReport && (
            <button
              onClick={onOpenExecutiveReport}
              className="h-9 px-3.5 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 rounded-lg text-xs font-semibold shadow-2xs transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              title="Emitir Relatório Gerencial em PDF Paisagem (Landscape)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-blue-700 shrink-0" />
              <span className="whitespace-nowrap">Relatório Executivo PDF</span>
            </button>
          )}

          {onOpenAuditTrail && (
            <button
              onClick={onOpenAuditTrail}
              className="h-9 px-3.5 bg-purple-50 hover:bg-purple-100 text-purple-800 border border-purple-200 rounded-lg text-xs font-semibold shadow-2xs transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              title="Acessar a Trilha de Auditoria e Histórico Completo de Alterações"
            >
              <History className="w-3.5 h-3.5 text-purple-700 shrink-0" />
              <span className="whitespace-nowrap">Histórico / Trilha</span>
            </button>
          )}

          <button
            onClick={handleExportCSV}
            className="h-9 px-3.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold shadow-2xs transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            title="Exportar dados para Excel / CSV"
          >
            <Download className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="whitespace-nowrap">Exportar CSV</span>
          </button>

          <button
            onClick={() => onOpenNewOccurrence()}
            className="h-9 px-4 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-semibold shadow-xs transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            title="Cadastrar nova ocorrência pericial"
          >
            <Plus className="w-4 h-4 shrink-0" />
            <span className="whitespace-nowrap">Nova Ocorrência</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          {/* Global Search */}
          <div className="md:col-span-4 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Buscar por ID, Servidor, Cargo, Matrícula, CID ou Perito..."
              value={searchTerm}
              onChange={e => {
                setSearchTerm(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full pl-9 pr-8 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white text-slate-900 placeholder-slate-400"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Tipo Filter */}
          <div className="md:col-span-2">
            <select
              value={selectedTipo}
              onChange={e => {
                setSelectedTipo(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full py-2 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 text-slate-800 font-medium"
            >
              <option value="ALL">Todos os Tipos de Ocorrência</option>
              <option value="Licença Saúde">Licença Saúde</option>
              <option value="Readaptação">Readaptação Funcional</option>
              <option value="Readaptação Permanente">Readaptação Permanente</option>
              <option value="Licença Definitiva">Licença Definitiva</option>
              <option value="Licença Maternidade">Licença Maternidade</option>
            </select>
          </div>

          {/* Status Filter */}
          <div className="md:col-span-2">
            <select
              value={selectedStatus}
              onChange={e => {
                setSelectedStatus(e.target.value);
                setCurrentPage(1);
              }}
              className={`w-full py-2 px-3 text-xs border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 font-medium ${
                selectedStatus === 'EM_ATRASO'
                  ? 'bg-rose-50 border-rose-300 text-rose-800 font-bold'
                  : selectedStatus === 'VENCENDO_30_DIAS'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800 font-bold'
                  : selectedStatus === 'CONCLUIDAS_30_DIAS'
                  ? 'bg-indigo-50 border-indigo-300 text-indigo-800 font-bold'
                  : 'bg-slate-50 border-slate-200 text-slate-800'
              }`}
            >
              <option value="ALL">Todos os Status</option>
              {totalVencendo30d > 0 && (
                <option value="VENCENDO_30_DIAS">⏳ Vencem em até 30 dias ({totalVencendo30d})</option>
              )}
              {totalEmAtraso > 0 && (
                <option value="EM_ATRASO">⚠️ Em Atraso ({totalEmAtraso})</option>
              )}
              <option value="CONCLUIDAS_30_DIAS">✅ Concluídas nos últimos 30 dias {totalSaudeConcluidas30d > 0 ? `(${totalSaudeConcluidas30d})` : ''}</option>
              <option value="Ativa">Ativa</option>
              <option value="Prorrogada">Ativa Prorrogada</option>
              <option value="Arquivado">Arquivado (Aposentado)</option>
              <option value="Concluída">Concluída</option>
              <option value="Cancelada">Cancelada</option>
            </select>
          </div>

          {/* Date range filters */}
          <div className="md:col-span-2">
            <input
              type="date"
              value={dataInicioFilter}
              onChange={e => {
                setDataInicioFilter(e.target.value);
                setCurrentPage(1);
              }}
              title="Filtrar por data de início a partir de"
              className="w-full py-2 px-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono text-slate-800"
            />
          </div>

          <div className="md:col-span-2 flex items-center gap-1.5">
            <input
              type="date"
              value={dataTerminoFilter}
              onChange={e => {
                setDataTerminoFilter(e.target.value);
                setCurrentPage(1);
              }}
              title="Filtrar por data de término até"
              className="w-full py-2 px-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500 font-mono text-slate-800"
            />
            {(dataInicioFilter || dataTerminoFilter) && (
              <button
                onClick={() => {
                  setDataInicioFilter('');
                  setDataTerminoFilter('');
                }}
                className="p-1.5 text-slate-400 hover:text-slate-600 rounded"
                title="Limpar filtro de datas"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {/* Active Filter Chips Banner */}
        {(selectedTipo !== 'ALL' || selectedStatus !== 'ALL' || searchTerm) && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
            <span className="font-semibold text-slate-600">Filtro aplicado:</span>
            {selectedTipo !== 'ALL' && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 text-blue-800 border border-blue-200 font-medium">
                Tipo: <strong>{selectedTipo}</strong>
                <button
                  type="button"
                  onClick={() => { setSelectedTipo('ALL'); setCurrentPage(1); }}
                  className="hover:text-blue-950 cursor-pointer"
                  title="Remover filtro de tipo"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}
            {selectedStatus !== 'ALL' && (
              <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border font-medium ${
                selectedStatus === 'VENCENDO_30_DIAS'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                  : selectedStatus === 'EM_ATRASO'
                  ? 'bg-rose-50 text-rose-800 border-rose-300'
                  : 'bg-slate-100 text-slate-800 border-slate-300'
              }`}>
                Status: <strong>{selectedStatus === 'VENCENDO_30_DIAS' ? 'Vencem em até 30 dias' : selectedStatus === 'EM_ATRASO' ? 'Em Atraso' : selectedStatus}</strong>
                <button
                  type="button"
                  onClick={() => { setSelectedStatus('ALL'); setCurrentPage(1); }}
                  className="hover:text-slate-950 cursor-pointer"
                  title="Remover filtro de status"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}
            {searchTerm && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200 font-medium">
                Busca: <strong>"{searchTerm}"</strong>
                <button
                  type="button"
                  onClick={() => { setSearchTerm(''); setCurrentPage(1); }}
                  className="hover:text-amber-950 cursor-pointer"
                  title="Remover termo de busca"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            )}
            <span className="text-slate-500 font-medium ml-1">
              ({filteredOccurrences.length} registro(s) encontrado(s))
            </span>
            <button
              type="button"
              onClick={() => {
                setSelectedTipo('ALL');
                setSelectedStatus('ALL');
                setSearchTerm('');
                setDataInicioFilter('');
                setDataTerminoFilter('');
                setCurrentPage(1);
                if (onClearInitialFilters) onClearInitialFilters();
              }}
              className="ml-auto text-xs font-semibold text-blue-700 hover:text-blue-900 underline cursor-pointer"
            >
              Limpar todos os filtros
            </button>
          </div>
        )}

        {/* Counts strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-3">
            <div>
              Mostrando <span className="font-semibold text-slate-900 font-mono tabular-nums">{filteredOccurrences.length}</span> registros de afastamento
            </div>

            {/* Toggle de Congelar/Fixar Colunas */}
            <button
              type="button"
              onClick={() => {
                const nextVal = !freezeColumns;
                setFreezeColumns(nextVal);
                try {
                  localStorage.setItem('ipme_freeze_occurrences_columns', String(nextVal));
                } catch {}
              }}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold transition-all cursor-pointer shadow-2xs whitespace-nowrap ${
                freezeColumns
                  ? 'bg-blue-50 text-blue-800 border border-blue-300 hover:bg-blue-100 ring-1 ring-blue-300/50'
                  : 'bg-slate-100 text-slate-600 border border-slate-200 hover:bg-slate-200'
              }`}
              title="Congelar ou descongelar as colunas de Servidor e Tipo para mantê-las sempre visíveis ao navegar para as ações à direita"
            >
              <Pin className={`w-3.5 h-3.5 ${freezeColumns ? 'text-blue-600 fill-blue-600 rotate-45' : 'text-slate-400'} shrink-0`} />
              <span className="whitespace-nowrap">{freezeColumns ? 'Colunas Fixadas: Ativo' : 'Fixar Servidor & Tipo'}</span>
            </button>
          </div>
          <div className="flex items-center gap-3 flex-wrap">
            {totalEmAtraso > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedStatus(selectedStatus === 'EM_ATRASO' ? 'ALL' : 'EM_ATRASO');
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  selectedStatus === 'EM_ATRASO'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-rose-100 text-rose-800 border border-rose-300 hover:bg-rose-200'
                }`}
                title="Clique para filtrar apenas as ocorrências com retorno em atraso"
              >
                <AlertCircle className={`w-3.5 h-3.5 ${selectedStatus === 'EM_ATRASO' ? 'text-white' : 'text-rose-600'} shrink-0`} />
                <span className="whitespace-nowrap">{totalEmAtraso} em Atraso</span>
              </button>
            )}
            {totalSaudeConcluidas30d > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedStatus(selectedStatus === 'CONCLUIDAS_30_DIAS' ? 'ALL' : 'CONCLUIDAS_30_DIAS');
                  setCurrentPage(1);
                }}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                  selectedStatus === 'CONCLUIDAS_30_DIAS'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'bg-indigo-50 text-indigo-800 border border-indigo-200 hover:bg-indigo-100'
                }`}
                title="Clique para filtrar apenas as licenças saúde concluídas nos últimos 30 dias"
              >
                <CheckCircle2 className={`w-3.5 h-3.5 ${selectedStatus === 'CONCLUIDAS_30_DIAS' ? 'text-white' : 'text-indigo-600'} shrink-0`} />
                <span className="whitespace-nowrap">{totalSaudeConcluidas30d} Concluídas (30d)</span>
              </button>
            )}
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0"></span>
              <span className="whitespace-nowrap">{occurrences.filter(o => o.status === 'Ativa').length} Ativas</span>
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-purple-500 shrink-0"></span>
              <span className="whitespace-nowrap">{occurrences.filter(o => o.status === 'Prorrogada').length} Ativas Prorrogadas</span>
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <span className="w-2 h-2 rounded-full bg-slate-400 shrink-0"></span>
              <span className="whitespace-nowrap">{occurrences.filter(o => o.status === 'Concluída').length} Concluídas</span>
            </span>
          </div>
        </div>
      </div>

      {/* Occurrences Data Table */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-2xs overflow-hidden relative">


        {/* Barra de Rolagem Horizontal Superior Sincronizada (Imediata no topo dos registros com largura exata da tabela) */}
        <div 
          ref={topScrollRef}
          className="overflow-x-auto overflow-y-hidden h-[18px] bg-slate-100 border-b border-slate-300 select-none"
          title="Barra de rolagem horizontal superior sincronizada"
        >
          <div 
            ref={topScrollInnerRef}
            className="h-[1px] min-w-[1750px] pointer-events-none" 
          />
        </div>

        {/* Container da Tabela com Suporte a Drag-to-Scroll e Botões Flutuantes GPU-Accelerated */}
        <div className="relative">
          {/* Botão flutuante esquerdo - Centrado verticalmente na tela (100% CSS / GPU, alta velocidade) */}
          {isTableInView && canScrollLeft && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                handleStartHold('left');
              }}
              onMouseUp={handleEndHold}
              onMouseLeave={handleEndHold}
              onDoubleClick={(e) => {
                e.preventDefault();
                handleDoubleClickNav('left');
              }}
              style={{
                top: '50%',
                transform: 'translateY(-50%)',
                left: `${buttonHorizontalPos.left}px`
              }}
              className="fixed z-40 w-11 h-11 rounded-full bg-white/95 hover:bg-white text-slate-800 hover:text-blue-700 shadow-2xl border border-slate-300 flex items-center justify-center transition-transform hover:scale-115 active:scale-90 cursor-pointer backdrop-blur-md ring-3 ring-slate-300/60 select-none"
              title="Clique para voltar rápido • Segure para deslizar contínuo • Duplo clique para início"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
          )}

          {/* Botão flutuante direito - Centrado verticalmente na tela (100% CSS / GPU, alta velocidade) */}
          {isTableInView && canScrollRight && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                handleStartHold('right');
              }}
              onMouseUp={handleEndHold}
              onMouseLeave={handleEndHold}
              onDoubleClick={(e) => {
                e.preventDefault();
                handleDoubleClickNav('right');
              }}
              style={{
                top: '50%',
                transform: 'translateY(-50%)',
                right: `${buttonHorizontalPos.right}px`
              }}
              className="fixed z-40 w-11 h-11 rounded-full bg-blue-600/95 hover:bg-blue-600 text-white shadow-2xl border border-blue-500 flex items-center justify-center transition-transform hover:scale-115 active:scale-90 cursor-pointer backdrop-blur-md ring-3 ring-blue-400/50 select-none"
              title="Clique para avançar rápido • Segure para deslizar contínuo • Duplo clique para ir ao fim"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
          )}

          <div 
            ref={tableContainerRef}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUpOrLeave}
            onMouseLeave={handleMouseUpOrLeave}
            onClickCapture={handleClickCapture}
            onWheel={handleWheel}
            className={`overflow-x-auto select-text ${isDragging ? 'cursor-grabbing select-none' : 'cursor-grab'}`}
          >
            <table className="w-full text-left border-collapse min-w-[1220px]">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                  {/* 1. Código ID (Fixado com Ordenação Crescente por Padrão) */}
                  <th 
                    onClick={() => handleToggleSort('id')}
                    title="Clique para alternar ordenação por Código ID (Crescente / Decrescente)"
                    className={`py-3 px-3.5 whitespace-nowrap transition-colors cursor-pointer select-none hover:bg-slate-100/90 ${
                      freezeColumns ? 'sticky left-0 z-20 bg-slate-50 min-w-[95px] w-[95px] max-w-[95px]' : 'min-w-[95px]'
                    }`}
                  >
                  <div className="flex items-center gap-1.5">
                    <span className={sortField === 'id' ? 'text-sky-950 font-bold' : ''}>Código ID</span>
                    {sortField === 'id' ? (
                      sortOrder === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0 opacity-60" />
                    )}
                    {freezeColumns && (
                      <span title="Coluna fixada na rolagem" className="ml-auto">
                        <Pin className="w-2.5 h-2.5 text-blue-600 fill-blue-600 rotate-45 shrink-0" />
                      </span>
                    )}
                  </div>
                </th>

                {/* 2. Servidor (Fixado com Ordenação por Nome) */}
                <th 
                  onClick={() => handleToggleSort('employee_nome')}
                  title="Clique para ordenar por Nome do Servidor"
                  className={`py-3 px-4 whitespace-nowrap transition-colors cursor-pointer select-none hover:bg-slate-100/90 ${
                    freezeColumns ? 'sticky left-[85px] z-20 bg-slate-50 min-w-[240px] w-[240px] max-w-[240px]' : 'min-w-[220px]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className={sortField === 'employee_nome' ? 'text-sky-950 font-bold' : ''}>Servidor (Nome)</span>
                    {sortField === 'employee_nome' ? (
                      sortOrder === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0 opacity-60" />
                    )}
                    {freezeColumns && (
                      <span title="Nome e Matrícula fixados durante a navegação" className="ml-auto">
                        <Pin className="w-2.5 h-2.5 text-blue-600 fill-blue-600 rotate-45 shrink-0" />
                      </span>
                    )}
                  </div>
                </th>

                {/* 3. Tipo (Fixado com Ordenação) */}
                <th 
                  onClick={() => handleToggleSort('tipo')}
                  title="Clique para ordenar por Tipo de Afastamento"
                  className={`py-3 px-4 whitespace-nowrap transition-colors cursor-pointer select-none hover:bg-slate-100/90 ${
                    freezeColumns ? 'sticky left-[325px] z-20 bg-slate-50 min-w-[155px] w-[155px] max-w-[155px] border-r-2 border-slate-300 shadow-[4px_0_12px_-3px_rgba(0,0,0,0.08)]' : 'min-w-[140px]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span className={sortField === 'tipo' ? 'text-sky-950 font-bold' : ''}>Tipo</span>
                    {sortField === 'tipo' ? (
                      sortOrder === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0 opacity-60" />
                    )}
                    {freezeColumns && (
                      <span title="Tipo de afastamento fixado durante a navegação" className="ml-auto">
                        <Pin className="w-2.5 h-2.5 text-blue-600 fill-blue-600 rotate-45 shrink-0" />
                      </span>
                    )}
                  </div>
                </th>

                {/* 4. Cargo / Função */}
                <th className="py-3 px-4 whitespace-nowrap">Cargo / Função</th>

                {/* 5. Secretaria (Ordenação) */}
                <th 
                  onClick={() => handleToggleSort('employee_secretaria')}
                  title="Clique para ordenar por Secretaria"
                  className="py-3 px-4 whitespace-nowrap cursor-pointer select-none hover:bg-slate-100/90 transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span className={sortField === 'employee_secretaria' ? 'text-sky-950 font-bold' : ''}>Secretaria</span>
                    {sortField === 'employee_secretaria' ? (
                      sortOrder === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0 opacity-60" />
                    )}
                  </div>
                </th>

                {/* 6. Data Afastamento (Ordenação) */}
                <th 
                  onClick={() => handleToggleSort('data_inicio')}
                  title="Clique para ordenar por Data de Afastamento"
                  className="py-3 px-4 whitespace-nowrap cursor-pointer select-none hover:bg-slate-100/90 transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span className={sortField === 'data_inicio' ? 'text-sky-950 font-bold' : ''}>Data Afastamento</span>
                    {sortField === 'data_inicio' ? (
                      sortOrder === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0 opacity-60" />
                    )}
                  </div>
                </th>

                {/* 7. Previsão de Retorno (Ordenação) */}
                <th 
                  onClick={() => handleToggleSort('data_termino')}
                  title="Clique para ordenar por Previsão de Retorno"
                  className="py-3 px-4 whitespace-nowrap cursor-pointer select-none hover:bg-slate-100/90 transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    <span className={sortField === 'data_termino' ? 'text-sky-950 font-bold' : ''}>Prev. Retorno</span>
                    {sortField === 'data_termino' ? (
                      sortOrder === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-sky-700 shrink-0" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3 h-3 text-slate-400 shrink-0 opacity-60" />
                    )}
                    {totalEmAtraso > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full text-[9px] font-bold bg-rose-100 text-rose-800 border border-rose-300">
                        {totalEmAtraso} em atraso
                      </span>
                    )}
                  </div>
                </th>

                {/* 8. Dias Pagos */}
                <th className="py-3 px-4 text-center whitespace-nowrap" title="Dias pagos pelo IPME (os primeiros 15 dias são assumidos pela Prefeitura)">Dias Pagos</th>

                {/* 9. Perito Oficial */}
                <th className="py-3 px-4 whitespace-nowrap">Perito Oficial</th>

                {/* 10. Status */}
                <th className="py-3 px-4 whitespace-nowrap">Status</th>

                {/* 11. Ações */}
                <th className="py-3 px-4 text-right whitespace-nowrap">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {paginatedOccurrences.length === 0 ? (
                <tr>
                  <td colSpan={11} className="text-center py-12 text-slate-400">
                    <p className="text-sm font-medium text-slate-600">Nenhum afastamento ou readaptação encontrado.</p>
                    <p className="text-xs text-slate-400 mt-1">Ajuste os filtros de status, tipo ou datas.</p>
                  </td>
                </tr>
              ) : (
                paginatedOccurrences.map(occ => {
                  const isAtrasado = isPrevisaoRetornoEmAtraso(occ.data_termino, occ.status, occ.tipo);
                  const diasAtraso = isAtrasado ? calcularDiasAtraso(occ.data_termino) : 0;
                  const stickyBgClass = isAtrasado
                    ? 'bg-[#FFF8F8] group-hover:bg-rose-100/70'
                    : 'bg-white group-hover:bg-slate-50/90';

                  return (
                    <tr key={occ.id} className={`hover:bg-slate-50/70 transition-colors group ${isAtrasado ? 'bg-rose-50/25' : ''}`}>
                      {/* 1. Código ID (Fixado) */}
                      <td className={`py-3 px-3.5 font-mono font-bold whitespace-nowrap transition-colors ${
                        freezeColumns ? `sticky left-0 z-10 ${stickyBgClass} min-w-[85px] w-[85px] max-w-[85px]` : ''
                      }`}>
                        <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-xs font-mono text-slate-900">
                          {occ.id}
                        </span>
                      </td>

                      {/* 2. Servidor (Fixado - Matrícula + Nome) */}
                      <td className={`py-3 px-4 whitespace-nowrap transition-colors ${
                        freezeColumns ? `sticky left-[85px] z-10 ${stickyBgClass} min-w-[240px] w-[240px] max-w-[240px]` : ''
                      }`}>
                        <div className="flex items-center gap-2 max-w-[225px]">
                          <span className="font-mono text-xs font-semibold text-slate-700 bg-slate-100 px-1.5 py-0.5 rounded border border-slate-200 shrink-0">
                            {occ.matricula}
                          </span>
                          <button
                            onClick={() => onViewEmployeeDetailByMatricula(occ.matricula)}
                            className="font-semibold text-slate-900 hover:text-blue-700 text-left transition-colors truncate block"
                            title={`Ver prontuário do servidor: ${occ.employee_nome || occ.matricula}`}
                          >
                            {occ.employee_nome || occ.matricula}
                          </button>
                        </div>
                      </td>

                      {/* 3. Tipo (Fixado - Badge da ocorrência com divisor à direita) */}
                      <td className={`py-3 px-4 whitespace-nowrap transition-colors ${
                        freezeColumns ? `sticky left-[325px] z-10 ${stickyBgClass} min-w-[155px] w-[155px] max-w-[155px] border-r-2 border-slate-300 shadow-[4px_0_12px_-3px_rgba(0,0,0,0.08)]` : ''
                      }`}>
                        <span className={`inline-block px-2.5 py-0.5 rounded text-[11px] font-semibold border ${
                          occ.tipo === 'Licença Saúde' 
                            ? 'bg-amber-50 text-amber-800 border-amber-200' 
                            : occ.tipo === 'Readaptação'
                            ? 'bg-sky-50 text-sky-800 border-sky-200'
                            : occ.tipo === 'Readaptação Permanente'
                            ? 'bg-teal-50 text-teal-800 border-teal-300 font-bold'
                            : occ.tipo === 'Licença Definitiva'
                            ? 'bg-purple-50 text-purple-800 border-purple-200'
                            : 'bg-pink-50 text-pink-800 border-pink-200'
                        }`}>
                          {occ.tipo}
                        </span>
                      </td>

                      {/* 4. Cargo / Função */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-medium text-slate-800 text-xs">
                          {occ.employee_cargo || 'Servidor Municipal'}
                        </span>
                      </td>

                      {/* 5. Secretaria */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span className="font-medium text-slate-700 text-xs" title={occ.employee_secretaria}>
                          {occ.employee_secretaria || '-'}
                        </span>
                      </td>

                      {/* 6. Data Afastamento */}
                      <td className="py-3 px-4 whitespace-nowrap font-mono tabular-nums text-slate-800 font-medium text-xs">
                        {formatarDataBR(occ.data_inicio)}
                      </td>

                      {/* 7. Data Previsão Retorno */}
                      <td className="py-3 px-4 whitespace-nowrap font-mono tabular-nums text-xs">
                        {occ.tipo === 'Licença Definitiva' ? (
                          <div className="flex flex-col">
                            <span className="font-bold text-purple-900 text-xs">Definitiva</span>
                            <span className="text-[10px] text-purple-700 font-mono">
                              Concessão: {formatarDataBR(occ.data_concessao || occ.data_inicio)}
                            </span>
                          </div>
                        ) : (occ.tipo === 'Readaptação' || occ.tipo === 'Readaptação Permanente') && occ.status === 'Concluída' && occ.data_retorno ? (
                          <div className="flex flex-col">
                            <span className="font-bold text-teal-900 text-xs">
                              Concluída: {formatarDataBR(occ.data_retorno)}
                            </span>
                            {occ.tipo === 'Readaptação Permanente' ? (
                              <span className="text-[10px] text-slate-500 font-mono">
                                Era permanente
                              </span>
                            ) : occ.data_termino_inicial && occ.data_termino_inicial.split('T')[0] !== occ.data_retorno.split('T')[0] ? (
                              <span className="text-[10px] text-slate-500 font-mono" title="Data de previsão original antes da conclusão antecipada/alterada">
                                Prev. orig.: {formatarDataBR(occ.data_termino_inicial)}
                              </span>
                            ) : null}
                          </div>
                        ) : occ.tipo === 'Readaptação Permanente' ? (
                          <div className="flex flex-col">
                            <span className="font-bold text-teal-900 text-xs">Permanente</span>
                            <span className="text-[10px] text-teal-700 font-mono">
                              Concessão: {formatarDataBR(occ.data_concessao || occ.data_inicio)}
                            </span>
                          </div>
                        ) : isAtrasado ? (
                          <div className="flex flex-col items-start gap-1">
                            <span 
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-extrabold text-xs bg-rose-100 text-rose-800 border-2 border-rose-400 shadow-2xs group-hover:bg-rose-200 transition-colors"
                              title={`⚠️ Previsão de retorno expirada! Afastamento em atraso há ${diasAtraso} ${diasAtraso === 1 ? 'dia' : 'dias'} em relação à data de hoje.`}
                            >
                              <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 animate-pulse" />
                              <span className="underline decoration-rose-500 font-black tracking-tight">{formatarDataBR(occ.data_termino)}</span>
                            </span>
                            <span className="text-[10px] text-rose-600 font-bold font-mono flex items-center gap-1 pl-0.5">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-ping"></span>
                              <span>Em atraso ({diasAtraso}d)</span>
                            </span>
                          </div>
                        ) : (
                          <span className="font-medium text-slate-800 text-xs">
                            {formatarDataBR(occ.data_termino)}
                          </span>
                        )}
                      </td>

                      {/* 8. Dias Pagos (Aplicável apenas para Licença Saúde e Maternidade) */}
                      <td className="py-3 px-4 whitespace-nowrap text-center">
                        {occ.tipo === 'Readaptação' || occ.tipo === 'Readaptação Permanente' || occ.tipo === 'Licença Definitiva' ? (
                          <span className="font-mono text-slate-400 text-xs" title="Não se aplica cômputo de dias pagos a este ato (aplicável apenas para Licença Saúde e Maternidade)">
                            —
                          </span>
                        ) : occ.quantidade_dias > 15 ? (
                          <div className="inline-flex flex-col items-center">
                            <span className="font-mono font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded text-xs tabular-nums shadow-2xs">
                              {calcularDiasPagos(occ.quantidade_dias)} {calcularDiasPagos(occ.quantidade_dias) === 1 ? 'dia' : 'dias'}
                            </span>
                            <span className="text-[10px] text-slate-400 font-mono mt-0.5" title={`Total de afastamento: ${occ.quantidade_dias} dias (15 dias prefeitura + ${calcularDiasPagos(occ.quantidade_dias)} dias pagos IPME)`}>
                              total: {occ.quantidade_dias}d
                            </span>
                          </div>
                        ) : (
                          <div className="inline-flex flex-col items-center">
                            <span className="font-mono font-medium text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded text-xs tabular-nums">
                              0 dias
                            </span>
                            <span className="text-[10px] text-amber-700 font-medium mt-0.5" title="Afastamento de até 15 dias assumido integralmente pela Prefeitura">
                              Prefeitura (≤15d)
                            </span>
                          </div>
                        )}
                      </td>

                      {/* 9. Perito & CRM */}
                      <td className="py-3 px-4">
                        <div className="font-medium text-slate-800 truncate max-w-[150px]">
                          {occ.medico_perito}
                        </div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {occ.crm}
                        </div>
                      </td>

                      {/* 10. Status */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          {/* Badge Principal: Se for Ativa ou Prorrogada, exibe 'Ativa' (verde) */}
                          {(occ.status === 'Ativa' || occ.status === 'Prorrogada') && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                              Ativa
                            </span>
                          )}

                          {/* Se for Prorrogada, exibe abaixo do badge Ativa o registro com número de vezes */}
                          {occ.status === 'Prorrogada' && (
                            <button
                              type="button"
                              onClick={() => setHistoryModalOccurrence(occ)}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold text-purple-700 hover:text-purple-900 bg-purple-50 hover:bg-purple-100 border border-purple-200 hover:border-purple-300 transition-colors shadow-2xs group/btn cursor-pointer whitespace-nowrap"
                              title="Clique para ver o histórico detalhado de prorrogações deste afastamento"
                            >
                              <History className="w-3 h-3 text-purple-600 group-hover/btn:rotate-[-45deg] transition-transform shrink-0" />
                              <span>Prorrogada ({occ.prorrogacoes?.length || 1}x)</span>
                            </button>
                          )}

                          {occ.status === 'Arquivado' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-purple-100 text-purple-900 border border-purple-300">
                              <Archive className="w-3 h-3 text-purple-700" />
                              <span>Arquivado</span>
                            </span>
                          )}
                          {occ.status === 'Concluída' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-slate-100 text-slate-700 border border-slate-200">
                              Concluída
                            </span>
                          )}
                          {occ.status === 'Cancelada' && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-red-50 text-red-700 border border-red-200">
                              Cancelada
                            </span>
                          )}

                          {/* Em Atraso: exibe abaixo */}
                          {isAtrasado && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800 border border-rose-300" title={`Previsão de retorno expirada há ${diasAtraso} dias`}>
                              <AlertTriangle className="w-3 h-3 text-rose-600 shrink-0" />
                              <span>Atraso ({diasAtraso}d)</span>
                            </span>
                          )}
                        </div>
                      </td>

                      {/* 11. Ações */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5 whitespace-nowrap">
                          
                          {/* Print Certificate Sheet */}
                          <button
                            onClick={() => onPrintOccurrence(occ)}
                            className="h-7 w-7 p-0 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md transition-colors inline-flex items-center justify-center shrink-0 cursor-pointer"
                            title={`Visualizar e Imprimir Laudo Pericial Oficial de ${occ.employee_nome || occ.matricula} (${occ.tipo})`}
                          >
                            <Printer className="w-4 h-4 shrink-0" />
                          </button>

                          {/* View Extension and Modification History */}
                          <button
                            onClick={() => setHistoryModalOccurrence(occ)}
                            className="h-7 px-2.5 text-[11px] font-semibold text-purple-800 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-md transition-colors cursor-pointer inline-flex items-center gap-1 shadow-2xs whitespace-nowrap shrink-0"
                            title={`Ver Histórico Cronológico e Prorrogações de ${occ.employee_nome || occ.matricula}`}
                          >
                            <History className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                            <span className="whitespace-nowrap">Histórico</span>
                          </button>

                          {/* Reversão de Aposentadoria / Retorno ao Trabalho para Licença Definitiva */}
                          {occ.tipo === 'Licença Definitiva' && onOpenRetornoTrabalho && (
                            <button
                              onClick={() => onOpenRetornoTrabalho(occ)}
                              className="h-7 px-2.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-md shadow-2xs transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                              title={`Reversão pericial: homologar retorno de ${occ.employee_nome || occ.matricula} ao trabalho ativo`}
                            >
                              <Undo2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                              <span className="whitespace-nowrap">Retornar ao Trabalho</span>
                            </button>
                          )}

                          {/* Quick Lifecycle Controls: Prorrogar -> Concluir -> Tornar Definitiva */}
                          {(occ.status === 'Ativa' || occ.status === 'Prorrogada') && (
                            <>
                              {/* 1. Prorrogar */}
                              {occ.tipo !== 'Licença Definitiva' && (
                                <button
                                  onClick={() => onOpenProrrogar(occ)}
                                  className="h-7 px-2.5 text-[11px] font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 inline-flex items-center justify-center"
                                  title={`Homologar prorrogação com novo período para ${occ.employee_nome || occ.matricula} (${occ.tipo})`}
                                >
                                  <span className="whitespace-nowrap">Prorrogar</span>
                                </button>
                              )}

                              {/* 2. Concluir */}
                              <button
                                onClick={() => onOpenConcluir(occ)}
                                className={`h-7 px-2.5 text-[11px] font-semibold rounded-md transition-colors cursor-pointer inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                                  occ.tipo === 'Licença Definitiva'
                                    ? 'text-purple-900 bg-purple-100 hover:bg-purple-200 border border-purple-300'
                                    : 'text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200'
                                }`}
                                title={occ.tipo === 'Licença Definitiva' ? `Concluir perícia e arquivar aposentadoria de ${occ.employee_nome || occ.matricula}` : `Concluir licença após perícia de retorno de ${occ.employee_nome || occ.matricula} (${occ.tipo})`}
                              >
                                {occ.tipo === 'Licença Definitiva' ? (
                                  <>
                                    <Archive className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                                    <span className="whitespace-nowrap">Concluir / Arquivar</span>
                                  </>
                                ) : (
                                  <span className="whitespace-nowrap">Concluir</span>
                                )}
                              </button>

                              {/* 3. Tornar Definitiva (Apenas Licença Saúde) */}
                              {occ.tipo === 'Licença Saúde' && (
                                <button
                                  onClick={() => onOpenConverterDefinitiva(occ)}
                                  className="h-7 px-2.5 text-[11px] font-bold text-purple-900 bg-purple-100 hover:bg-purple-200 border border-purple-300 rounded-md shadow-2xs transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                                  title={`Converter licença em Licença Definitiva por incapacidade permanente para ${occ.employee_nome || occ.matricula}`}
                                >
                                  <FileBadge className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                                  <span className="whitespace-nowrap">Tornar Definitiva</span>
                                </button>
                              )}

                              {/* 4. Readaptação Permanente (Apenas servidores com Readaptação em curso) */}
                              {occ.tipo === 'Readaptação' && onOpenConverterPermanente && (
                                <button
                                  onClick={() => onOpenConverterPermanente(occ)}
                                  className="h-7 px-2.5 text-[11px] font-bold text-teal-900 bg-teal-100 hover:bg-teal-200 border border-teal-300 rounded-md shadow-2xs transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                                  title={`Homologar Readaptação Permanente para ${occ.employee_nome || occ.matricula}`}
                                >
                                  <ShieldCheck className="w-3.5 h-3.5 text-teal-700 shrink-0" />
                                  <span className="whitespace-nowrap">Readaptação Permanente</span>
                                </button>
                              )}
                            </>
                          )}

                          {/* Edit */}
                          <button
                            onClick={() => onOpenEditOccurrence(occ)}
                            className="h-7 w-7 p-0 text-sky-600 hover:text-sky-700 hover:bg-sky-50 rounded-md transition-colors inline-flex items-center justify-center shrink-0 cursor-pointer"
                            title={`Editar dados da ocorrência de ${occ.employee_nome || occ.matricula}`}
                          >
                            <Edit2 className="w-4 h-4 shrink-0" />
                          </button>

                          {/* Cancel */}
                          {occ.status !== 'Cancelada' && occ.status !== 'Concluída' && (
                            <button
                              onClick={() => onOpenCancelar(occ)}
                              className="h-7 w-7 p-0 text-amber-600 hover:text-amber-700 hover:bg-amber-50 rounded-md transition-colors inline-flex items-center justify-center shrink-0 cursor-pointer"
                              title={`Registrar cancelamento da licença de ${occ.employee_nome || occ.matricula}`}
                            >
                              <X className="w-4 h-4 shrink-0" />
                            </button>
                          )}

                          {/* Delete (Admin only) */}
                          {userRole === 'admin' && (
                            <button
                              onClick={() => setOccurrenceToDelete(occ)}
                              className="h-7 w-7 p-0 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-md transition-colors cursor-pointer inline-flex items-center justify-center shrink-0"
                              title={`Excluir ocorrência de ${occ.employee_nome || occ.matricula} (Requer Administrador)`}
                            >
                              <Trash2 className="w-4 h-4 shrink-0" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

        {/* Pagination Footer */}
        {totalPages > 1 && (
          <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
            <div>
              Página <span className="font-semibold text-slate-900 font-mono">{currentPage}</span> de{' '}
              <span className="font-semibold text-slate-900 font-mono">{totalPages}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage(1)}
                disabled={currentPage === 1}
                className="p-1.5 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-blue-900 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-2xs"
                title="Ir para a primeira página"
              >
                <ChevronsLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-blue-900 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-2xs"
                title="Página anterior"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-blue-900 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-2xs"
                title="Próxima página"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCurrentPage(totalPages)}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 hover:text-blue-900 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer shadow-2xs"
                title="Ir para a última página"
              >
                <ChevronsRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Prorrogações History Modal */}
      <ProrrogacoesHistoryModal
        isOpen={!!historyModalOccurrence}
        occurrence={historyModalOccurrence}
        onClose={() => setHistoryModalOccurrence(null)}
        onOpenPrint={onPrintOccurrence}
        onOpenNewProrrogacao={onOpenProrrogar}
        canEdit={userRole === 'admin' || userRole === 'operator'}
      />

      {/* Modal In-App: Confirmação de Exclusão de Ocorrência Individual */}
      {occurrenceToDelete && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#0F223D]/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full border border-rose-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="px-6 py-4 bg-rose-900 text-white flex items-center justify-between border-b border-rose-800">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-rose-200" />
                <h3 className="text-sm font-bold">Confirmar Exclusão de Ocorrência</h3>
              </div>
              <button
                onClick={() => setOccurrenceToDelete(null)}
                className="text-rose-200 hover:text-white p-1 rounded transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-800 flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Esta ação removerá o afastamento definitivamente.</p>
                  <p className="text-[11px] text-red-700 mt-0.5">
                    O servidor vinculado terá seu status recalculado automaticamente (retornando a Ativo se não possuir outras licenças).
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 text-xs space-y-2">
                <div className="flex justify-between items-center pb-1.5 border-b border-slate-200">
                  <span className="text-slate-500">Registro:</span>
                  <span className="font-mono font-bold text-slate-900 bg-slate-200 px-2 py-0.5 rounded">Nº {occurrenceToDelete.id}</span>
                </div>
                <div className="flex justify-between items-center pb-1.5 border-b border-slate-200">
                  <span className="text-slate-500">Servidor:</span>
                  <span className="font-bold text-slate-900">{occurrenceToDelete.employee_nome} ({occurrenceToDelete.matricula})</span>
                </div>
                <div className="flex justify-between items-center pb-1.5 border-b border-slate-200">
                  <span className="text-slate-500">Tipo de Afastamento:</span>
                  <span className="font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">{occurrenceToDelete.tipo}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Período:</span>
                  <span className="font-mono text-slate-800">{formatarDataBR(occurrenceToDelete.data_inicio)} até {formatarDataBR(occurrenceToDelete.data_termino)} ({occurrenceToDelete.quantidade_dias} dias)</span>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setOccurrenceToDelete(null)}
                  disabled={isProcessingDelete}
                  className="flex-1 py-2.5 px-3 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const id = occurrenceToDelete.id;
                    setIsProcessingDelete(true);
                    try {
                      await onDeleteOccurrence(id);
                      setOccurrenceToDelete(null);
                    } finally {
                      setIsProcessingDelete(false);
                    }
                  }}
                  disabled={isProcessingDelete}
                  className="flex-1 py-2.5 px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>{isProcessingDelete ? 'Excluindo...' : 'Excluir Definitivamente'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
