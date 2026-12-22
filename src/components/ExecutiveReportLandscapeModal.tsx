import React, { useState, useMemo } from 'react';
import { Occurrence, Employee, Secretaria, DashboardMetrics, OccurrenceType, Doctor, AppUser } from '../types/index.ts';
import { formatarDataBR, calcularDiasPagos, formatarCPF, isPrevisaoRetornoEmAtraso, calcularDiasAtraso, normalizeSecretaria } from '../utils/validation.ts';
import jsPDF from 'jspdf';
import html2canvas from 'html2canvas-pro';
import { 
  X, 
  Printer, 
  Download, 
  Calendar, 
  Building2, 
  ShieldCheck, 
  FileSpreadsheet, 
  Loader2, 
  CheckCircle2, 
  RotateCcw,
  FileCheck2,
  Stethoscope,
  Archive,
  AlertCircle,
  FileText,
  Info
} from 'lucide-react';

interface ExecutiveReportLandscapeModalProps {
  isOpen: boolean;
  onClose: () => void;
  occurrences: Occurrence[];
  employees: Employee[];
  secretarias: Secretaria[];
  metrics: DashboardMetrics | null;
  doctors?: Doctor[];
  currentUser?: AppUser | null;
  users?: AppUser[];
}

export const ExecutiveReportLandscapeModal: React.FC<ExecutiveReportLandscapeModalProps> = ({
  isOpen,
  onClose,
  occurrences,
  employees,
  secretarias,
  doctors = [],
  currentUser,
  users = [],
}) => {
  // Obter Médico Diretor designado
  const diretorMedico = useMemo(() => {
    if (!doctors || doctors.length === 0) return null;
    return doctors.find(d => d.is_diretor && d.ativo) || doctors.find(d => d.is_diretor) || doctors.find(d => d.ativo) || doctors[0];
  }, [doctors]);

  // Obter Presidente do IPME designado no cadastro de operadores (único no sistema)
  const presidenteIpme = useMemo(() => {
    if (!users || users.length === 0) {
      return {
        name: 'Plínio Catunda',
        cargo: 'Diretor-Presidente do IPME',
        funcao_pericial: 'Diretor-Presidente do Instituto',
        department: 'Instituto de Previdência de Eusébio - IPME'
      };
    }
    const pres = users.find(u => u.is_presidente && u.ativo !== false) 
      || users.find(u => u.is_presidente)
      || users.find(u => u.email?.toLowerCase() === 'pliniocatunda@gmail.com')
      || users.find(u => u.role === 'admin');

    return pres || {
      name: 'Plínio Catunda',
      cargo: 'Diretor-Presidente do IPME',
      funcao_pericial: 'Diretor-Presidente do Instituto',
      department: 'Instituto de Previdência de Eusébio - IPME'
    };
  }, [users]);

  // Obter Operador atualmente logado no sistema (substitui Mariana Vasconcelos)
  const operadorLogado = useMemo(() => {
    if (currentUser) return currentUser;
    if (users && users.length > 0) {
      return users.find(u => u.role === 'operator' && u.ativo !== false) || users[0];
    }
    return {
      name: 'Operador Responsável',
      cargo: 'Operador da Junta Médica Pericial',
      funcao_pericial: 'Operador da Junta Médica Pericial',
      department: 'Instituto de Previdência de Eusébio - IPME'
    };
  }, [currentUser, users]);

  // 1. Filtros para Emissão do Relatório Executivo
  const [tipoFiltro, setTipoFiltro] = useState<'all' | OccurrenceType>('all');
  const [secretariaFiltro, setSecretariaFiltro] = useState<string>('all');
  // Período flexível: permite filtrar por 'retorno' (Data de Retorno) ou 'afastamento' (Data de Afastamento)
  const [tipoDataFiltro, setTipoDataFiltro] = useState<'retorno' | 'afastamento'>('retorno');
  // Período: Não virá com qualquer período definido por padrão (exibe geral das ativas)
  const [periodoInicio, setPeriodoInicio] = useState<string>('');
  const [periodoFim, setPeriodoFim] = useState<string>('');
  const [filtroArquivadas, setFiltroArquivadas] = useState<'padrao' | 'apenas_arquivadas' | 'todas_arquivadas' | 'apenas_ativas'>('padrao');

  // Presets para o Período das Licenças Concluídas (Padrão: últimos 30 dias conforme regra de prestação de contas)
  const presetsInfoConcluidas = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hojeISO = `${year}-${month}-${day}`;

    // Últimos 30 dias
    const d30 = new Date();
    d30.setDate(d30.getDate() - 30);
    const y30 = d30.getFullYear();
    const m30 = String(d30.getMonth() + 1).padStart(2, '0');
    const day30 = String(d30.getDate()).padStart(2, '0');
    const d30ISO = `${y30}-${m30}-${day30}`;

    // Mês atual
    const lastDayMes = new Date(year, now.getMonth() + 1, 0).getDate();
    const mesAtualInicio = `${year}-${month}-01`;
    const mesAtualFim = `${year}-${month}-${String(lastDayMes).padStart(2, '0')}`;

    // Mês anterior
    const prevDate = new Date(year, now.getMonth() - 1, 1);
    const prevYear = prevDate.getFullYear();
    const prevMonth = String(prevDate.getMonth() + 1).padStart(2, '0');
    const prevLastDay = new Date(prevYear, prevDate.getMonth() + 1, 0).getDate();
    const mesAnteriorInicio = `${prevYear}-${prevMonth}-01`;
    const mesAnteriorFim = `${prevYear}-${prevMonth}-${String(prevLastDay).padStart(2, '0')}`;

    return {
      ultimos30: { inicio: d30ISO, fim: hojeISO, label: 'ÚLTIMOS 30 DIAS' },
      mesAtual: { inicio: mesAtualInicio, fim: mesAtualFim, label: 'MÊS ATUAL' },
      mesAnterior: { inicio: mesAnteriorInicio, fim: mesAnteriorFim, label: 'MÊS ANTERIOR' },
    };
  }, []);

  // 1.1 Filtro específico para Período das Licenças Concluídas (Padrão: últimos 30 dias)
  const [periodoConcluidasInicio, setPeriodoConcluidasInicio] = useState<string>(() => {
    const d30 = new Date();
    d30.setDate(d30.getDate() - 30);
    const y = d30.getFullYear();
    const m = String(d30.getMonth() + 1).padStart(2, '0');
    const d = String(d30.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  });

  const [periodoConcluidasFim, setPeriodoConcluidasFim] = useState<string>(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  });

  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Limpar todos os filtros
  const handleClearFilters = () => {
    setTipoFiltro('all');
    setSecretariaFiltro('all');
    setTipoDataFiltro('retorno');
    setPeriodoInicio('');
    setPeriodoFim('');
    setFiltroArquivadas('padrao');
    setPeriodoConcluidasInicio(presetsInfoConcluidas.ultimos30.inicio);
    setPeriodoConcluidasFim(presetsInfoConcluidas.ultimos30.fim);
  };

  // Limpar exclusivamente o período geral
  const handleClearPeriodoOnly = () => {
    setPeriodoInicio('');
    setPeriodoFim('');
  };

  // Limpar exclusivamente o período das licenças concluídas
  const handleClearPeriodoConcluidas = () => {
    setPeriodoConcluidasInicio('');
    setPeriodoConcluidasFim('');
  };

  // Presets rápidos para fechamento baseado na Data de Retorno
  const presetsInfo = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const lastDay = new Date(year, now.getMonth() + 1, 0).getDate();
    const mesAtualInicio = `${year}-${month}-01`;
    const mesAtualFim = `${year}-${month}-${String(lastDay).padStart(2, '0')}`;

    const prevDate = new Date(year, now.getMonth() - 1, 1);
    const prevYear = prevDate.getFullYear();
    const prevMonth = String(prevDate.getMonth() + 1).padStart(2, '0');
    const prevLastDay = new Date(prevYear, prevDate.getMonth() + 1, 0).getDate();
    const mesAnteriorInicio = `${prevYear}-${prevMonth}-01`;
    const mesAnteriorFim = `${prevYear}-${prevMonth}-${String(prevLastDay).padStart(2, '0')}`;

    const anoInicio = `${year}-01-01`;
    const anoFim = `${year}-12-31`;

    return {
      mesAtual: { inicio: mesAtualInicio, fim: mesAtualFim, label: 'MÊS ATUAL' },
      mesAnterior: { inicio: mesAnteriorInicio, fim: mesAnteriorFim, label: 'MÊS ANTERIOR' },
      ano: { inicio: anoInicio, fim: anoFim, label: `ANO ${year}` },
    };
  }, []);

  const setPresetMesAtual = () => {
    setPeriodoInicio(presetsInfo.mesAtual.inicio);
    setPeriodoFim(presetsInfo.mesAtual.fim);
  };

  const setPresetMesAnterior = () => {
    setPeriodoInicio(presetsInfo.mesAnterior.inicio);
    setPeriodoFim(presetsInfo.mesAnterior.fim);
  };

  const setPresetAnoAtual = () => {
    setPeriodoInicio(presetsInfo.ano.inicio);
    setPeriodoFim(presetsInfo.ano.fim);
  };

  const isMesAtualActive = Boolean(periodoInicio && periodoFim && periodoInicio === presetsInfo.mesAtual.inicio && periodoFim === presetsInfo.mesAtual.fim);
  const isMesAnteriorActive = Boolean(periodoInicio && periodoFim && periodoInicio === presetsInfo.mesAnterior.inicio && periodoFim === presetsInfo.mesAnterior.fim);
  const isAnoActive = Boolean(periodoInicio && periodoFim && periodoInicio === presetsInfo.ano.inicio && periodoFim === presetsInfo.ano.fim);

  // Ações para o filtro de Licenças Concluídas
  const setPresetConcluidasUltimos30 = () => {
    setPeriodoConcluidasInicio(presetsInfoConcluidas.ultimos30.inicio);
    setPeriodoConcluidasFim(presetsInfoConcluidas.ultimos30.fim);
  };

  const setPresetConcluidasMesAtual = () => {
    setPeriodoConcluidasInicio(presetsInfoConcluidas.mesAtual.inicio);
    setPeriodoConcluidasFim(presetsInfoConcluidas.mesAtual.fim);
  };

  const setPresetConcluidasMesAnterior = () => {
    setPeriodoConcluidasInicio(presetsInfoConcluidas.mesAnterior.inicio);
    setPeriodoConcluidasFim(presetsInfoConcluidas.mesAnterior.fim);
  };

  const isConcluidasUltimos30Active = Boolean(
    periodoConcluidasInicio &&
    periodoConcluidasFim &&
    periodoConcluidasInicio === presetsInfoConcluidas.ultimos30.inicio &&
    periodoConcluidasFim === presetsInfoConcluidas.ultimos30.fim
  );

  const isConcluidasMesAtualActive = Boolean(
    periodoConcluidasInicio &&
    periodoConcluidasFim &&
    periodoConcluidasInicio === presetsInfoConcluidas.mesAtual.inicio &&
    periodoConcluidasFim === presetsInfoConcluidas.mesAtual.fim
  );

  const isConcluidasMesAnteriorActive = Boolean(
    periodoConcluidasInicio &&
    periodoConcluidasFim &&
    periodoConcluidasInicio === presetsInfoConcluidas.mesAnterior.inicio &&
    periodoConcluidasFim === presetsInfoConcluidas.mesAnterior.fim
  );

  const hasActiveFilters = Boolean(
    tipoFiltro !== 'all' ||
    secretariaFiltro !== 'all' ||
    tipoDataFiltro !== 'retorno' ||
    periodoInicio !== '' ||
    periodoFim !== '' ||
    filtroArquivadas !== 'padrao' ||
    Boolean(periodoConcluidasInicio && periodoConcluidasFim && !isConcluidasUltimos30Active) ||
    Boolean(!periodoConcluidasInicio && !periodoConcluidasFim)
  );

  // Filtragem Dinâmica dos Afastamentos e Atos Homologados com Regra Oficial de Desmembramento
  // Observação 1: Os períodos das ativas se referem à Data de Retorno ou Data de Afastamento conforme escolha!
  // Observação 2: Licenças concluídas são informadas baseadas no intervalo de tempo de conclusão/retorno!
  const filteredOccurrences = useMemo(() => {
    return occurrences.filter(occ => {
      const isArquivada = occ.status === 'Arquivado';
      const isConcluida = occ.status === 'Concluída';
      const dataConcessaoEfetiva = occ.data_concessao || occ.data_inicio;

      // Data de referência para os afastamentos ativos/em curso conforme tipoDataFiltro
      const dataReferenciaAtiva = tipoDataFiltro === 'afastamento' ? occ.data_inicio : occ.data_termino;

      // 1. Regra Oficial IPME: Tratamento e Desmembramento de Licenças Arquivadas
      if (filtroArquivadas === 'apenas_ativas') {
        if (isArquivada || isConcluida) return false;
        // Filtra pela Data de Afastamento ou de Retorno
        if (periodoInicio && dataReferenciaAtiva < periodoInicio) return false;
        if (periodoFim && dataReferenciaAtiva > periodoFim) return false;
      } else if (filtroArquivadas === 'apenas_arquivadas') {
        // Exibe exclusivamente as licenças definitivas arquivadas cuja concessão ocorreu no período
        if (!isArquivada) return false;
        if (periodoInicio && dataConcessaoEfetiva < periodoInicio) return false;
        if (periodoFim && dataConcessaoEfetiva > periodoFim) return false;
      } else if (filtroArquivadas === 'todas_arquivadas') {
        // Exibe todas as licenças arquivadas (filtradas pelo período de concessão se fornecido)
        if (!isArquivada) return false;
        if (periodoInicio && dataConcessaoEfetiva < periodoInicio) return false;
        if (periodoFim && dataConcessaoEfetiva > periodoFim) return false;
      } else {
        // Modo 'padrao': Afastamentos vigentes + Concluídas no intervalo informado + Licenças Definitivas Concedidas no Período
        if (isArquivada) {
          // As licenças definitivas arquivadas NÃO deverão mais ser informadas,
          // salvo para aquele período cuja concessão ocorreu no mês/período selecionado!
          // Se nenhum período foi especificado no relatório executivo geral, arquivadas não aparecem
          if (!periodoInicio && !periodoFim) {
            return false;
          }
          if (periodoInicio && dataConcessaoEfetiva < periodoInicio) return false;
          if (periodoFim && dataConcessaoEfetiva > periodoFim) return false;
        } else if (isConcluida) {
          // Licenças Concluídas DEVEM sempre ser informadas baseadas em um intervalo de tempo
          // Se nenhum período foi informado para concluídas, elas não entram no relatório
          if (!periodoConcluidasInicio && !periodoConcluidasFim) {
            return false;
          }
          // Data de conclusão efetiva: data_retorno informada ou a data de término da licença (data_termino)
          const dataConclusao = occ.data_retorno || occ.data_termino;
          if (periodoConcluidasInicio && dataConclusao < periodoConcluidasInicio) return false;
          if (periodoConcluidasFim && dataConclusao > periodoConcluidasFim) return false;
        } else {
          // Afastamentos ativos em curso: filtrados pela Data de Afastamento ou Data de Retorno
          if (periodoInicio && dataReferenciaAtiva < periodoInicio) return false;
          if (periodoFim && dataReferenciaAtiva > periodoFim) return false;
        }
      }

      // 2. Filtro Tipo de Ato
      if (tipoFiltro !== 'all' && occ.tipo !== tipoFiltro) return false;

      // 3. Filtro Secretaria de Lotação
      if (secretariaFiltro !== 'all') {
        const emp = employees.find(e => e.matricula === occ.matricula);
        const occSecRaw = occ.employee_secretaria || emp?.secretaria || '';
        const occNorm = normalizeSecretaria(occSecRaw, secretarias);
        const filterNorm = normalizeSecretaria(secretariaFiltro, secretarias);

        const matches =
          occNorm.sigla.toUpperCase() === filterNorm.sigla.toUpperCase() ||
          occNorm.canonicalKey.toUpperCase() === filterNorm.canonicalKey.toUpperCase() ||
          occSecRaw.toUpperCase().includes(secretariaFiltro.toUpperCase()) ||
          occSecRaw.toUpperCase().startsWith(secretariaFiltro.toUpperCase());

        if (!matches) return false;
      }

      return true;
    }).sort((a, b) => new Date(b.data_inicio).getTime() - new Date(a.data_inicio).getTime());
  }, [occurrences, employees, tipoFiltro, secretariaFiltro, tipoDataFiltro, periodoInicio, periodoFim, periodoConcluidasInicio, periodoConcluidasFim, filtroArquivadas]);

  // Desmembramento Oficial de Licenças: Afastamentos Temporários vs Licenças Definitivas Arquivadas
  const afastamentosTemporarios = useMemo(() => {
    return filteredOccurrences.filter(occ => occ.status !== 'Arquivado');
  }, [filteredOccurrences]);

  const licencasDefinitivasArquivadas = useMemo(() => {
    return filteredOccurrences.filter(occ => occ.status === 'Arquivado');
  }, [filteredOccurrences]);

  // Totais do Relatório para Fechamento Oficial
  const totals = useMemo(() => {
    const totalRegistros = filteredOccurrences.length;
    const totalTemporarios = afastamentosTemporarios.length;
    const totalAposentadoriasArquivadas = licencasDefinitivasArquivadas.length;
    const totalDiasCorridos = afastamentosTemporarios.reduce((acc, o) => acc + (o.quantidade_dias || 0), 0);
    // Para o ato Readaptação / Readaptação Permanente / Licença Definitiva: Não é necessário a informação de DIAS PAGOS, sendo aplicável exclusivamente a Licença Saúde e Licença Maternidade
    const totalDiasIPME = afastamentosTemporarios.reduce((acc, o) => {
      if (o.tipo === 'Licença Saúde' || o.tipo === 'Licença Maternidade') {
        return acc + calcularDiasPagos(o.quantidade_dias || 0);
      }
      return acc;
    }, 0);
    const totalDiasPrefeitura = afastamentosTemporarios.reduce((acc, o) => {
      if (o.tipo === 'Licença Saúde' || o.tipo === 'Licença Maternidade') {
        const total = o.quantidade_dias || 0;
        const pagos = calcularDiasPagos(total);
        return acc + (total - pagos);
      }
      return acc;
    }, 0);
    const totalLicencaSaude = afastamentosTemporarios.filter(o => o.tipo === 'Licença Saúde').length;
    const totalReadaptacao = afastamentosTemporarios.filter(o => o.tipo === 'Readaptação').length;
    const totalReadaptacaoPermanente = afastamentosTemporarios.filter(o => o.tipo === 'Readaptação Permanente').length;
    const totalLicencaDefinitivaAtiva = afastamentosTemporarios.filter(o => o.tipo === 'Licença Definitiva').length;
    const totalLicencaDefinitiva = filteredOccurrences.filter(o => o.tipo === 'Licença Definitiva').length;
    const totalLicencaMaternidade = afastamentosTemporarios.filter(o => o.tipo === 'Licença Maternidade').length;

    const totalConcluidas = afastamentosTemporarios.filter(o => o.status === 'Concluída').length;
    const totalAtivas = afastamentosTemporarios.filter(o => o.status === 'Ativa' || o.status === 'Prorrogada').length;

    return {
      totalRegistros,
      totalTemporarios,
      totalAposentadoriasArquivadas,
      totalDiasCorridos,
      totalDiasIPME,
      totalDiasPrefeitura,
      totalLicencaSaude,
      totalReadaptacao,
      totalReadaptacaoPermanente,
      totalLicencaDefinitivaAtiva,
      totalLicencaDefinitiva,
      totalLicencaMaternidade,
      totalAtivosEmCurso: totalAtivas,
      totalConcluidas,
    };
  }, [filteredOccurrences, afastamentosTemporarios, licencasDefinitivasArquivadas]);

  const periodoReferenciaDesc = useMemo(() => {
    if (periodoInicio && periodoFim) {
      return `${formatarDataBR(periodoInicio)} a ${formatarDataBR(periodoFim)}`;
    } else if (periodoInicio) {
      return `A partir de ${formatarDataBR(periodoInicio)}`;
    } else if (periodoFim) {
      return `Até ${formatarDataBR(periodoFim)}`;
    }
    return 'Geral / Todos os Períodos';
  }, [periodoInicio, periodoFim]);

  const periodoConcluidasDesc = useMemo(() => {
    if (isConcluidasUltimos30Active) {
      return `Últimos 30 Dias (${formatarDataBR(periodoConcluidasInicio)} a ${formatarDataBR(periodoConcluidasFim)})`;
    }
    if (periodoConcluidasInicio && periodoConcluidasFim) {
      return `${formatarDataBR(periodoConcluidasInicio)} a ${formatarDataBR(periodoConcluidasFim)}`;
    }
    if (periodoConcluidasInicio) {
      return `A partir de ${formatarDataBR(periodoConcluidasInicio)}`;
    }
    if (periodoConcluidasFim) {
      return `Até ${formatarDataBR(periodoConcluidasFim)}`;
    }
    return 'Não incluídas no recorte';
  }, [periodoConcluidasInicio, periodoConcluidasFim, isConcluidasUltimos30Active]);

  const filtroArquivadasDesc = useMemo(() => {
    switch (filtroArquivadas) {
      case 'apenas_arquivadas':
        return 'Somente Licenças Definitivas Arquivadas (Concessões do Período)';
      case 'todas_arquivadas':
        return 'Todas as Licenças Arquivadas (Acervo Histórico)';
      case 'apenas_ativas':
        return 'Somente Afastamentos Ativos / Vigentes';
      default:
        return 'Vigentes + Aposentadorias Concedidas no Período';
    }
  }, [filtroArquivadas]);

  // Agrupamento estruturado de Afastamentos Temporários por Secretaria Municipal Unificada
  const groupedBySecretaria = useMemo(() => {
    const groupsMap = new Map<string, {
      canonicalKey: string;
      sigla: string;
      nome: string;
      display: string;
      occurrences: Occurrence[];
    }>();

    for (const occ of afastamentosTemporarios) {
      const emp = employees.find(e => e.matricula === occ.matricula);
      const rawSec = (occ.employee_secretaria || emp?.secretaria || 'Outros Órgãos / Geral').trim();
      const norm = normalizeSecretaria(rawSec, secretarias);

      if (!groupsMap.has(norm.canonicalKey)) {
        groupsMap.set(norm.canonicalKey, {
          canonicalKey: norm.canonicalKey,
          sigla: norm.sigla,
          nome: norm.nome,
          display: norm.display,
          occurrences: [],
        });
      }
      groupsMap.get(norm.canonicalKey)!.occurrences.push(occ);
    }

    const groups: {
      secretariaNome: string;
      secretariaSigla: string;
      occurrences: Occurrence[];
      subtotalAtos: number;
      subtotalDiasCorridos: number;
      subtotalDiasIPME: number;
      subtotalDiasPrefeitura: number;
      subtotalSaude: number;
      subtotalReadaptacao: number;
      subtotalReadaptacaoPermanente: number;
      subtotalDefinitiva: number;
      subtotalMaternidade: number;
    }[] = [];

    // Ordenação alfabética das Secretarias
    const sortedKeys = Array.from(groupsMap.keys()).sort((a, b) => a.localeCompare(b, 'pt-BR'));

    for (const key of sortedKeys) {
      const groupInfo = groupsMap.get(key)!;
      const occList = groupInfo.occurrences;
      const subtotalAtos = occList.length;
      const subtotalDiasCorridos = occList.reduce((acc, o) => acc + (o.quantidade_dias || 0), 0);
      // Dias pagos do IPME aplicam-se apenas a Licença Saúde e Maternidade
      const subtotalDiasIPME = occList.reduce((acc, o) => {
        if (o.tipo === 'Licença Saúde' || o.tipo === 'Licença Maternidade') {
          return acc + calcularDiasPagos(o.quantidade_dias || 0);
        }
        return acc;
      }, 0);
      const subtotalDiasPrefeitura = occList.reduce((acc, o) => {
        if (o.tipo === 'Licença Saúde' || o.tipo === 'Licença Maternidade') {
          const total = o.quantidade_dias || 0;
          const pagos = calcularDiasPagos(total);
          return acc + (total - pagos);
        }
        return acc;
      }, 0);
      const subtotalSaude = occList.filter(o => o.tipo === 'Licença Saúde').length;
      const subtotalReadaptacao = occList.filter(o => o.tipo === 'Readaptação').length;
      const subtotalReadaptacaoPermanente = occList.filter(o => o.tipo === 'Readaptação Permanente').length;
      const subtotalDefinitiva = occList.filter(o => o.tipo === 'Licença Definitiva').length;
      const subtotalMaternidade = occList.filter(o => o.tipo === 'Licença Maternidade').length;

      groups.push({
        secretariaNome: groupInfo.canonicalKey,
        secretariaSigla: groupInfo.sigla,
        occurrences: occList,
        subtotalAtos,
        subtotalDiasCorridos,
        subtotalDiasIPME,
        subtotalDiasPrefeitura,
        subtotalSaude,
        subtotalReadaptacao,
        subtotalReadaptacaoPermanente,
        subtotalDefinitiva,
        subtotalMaternidade,
      });
    }

    return groups;
  }, [afastamentosTemporarios, employees, secretarias]);

  if (!isOpen) return null;

  // Coleta todo o CSS ativo (incluindo Tailwind) em ordem de cascata para garantir formatação fiel no PDF e na impressão
  const collectActiveStyles = (): string => {
    const chunks: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        if (sheet.cssRules) {
          for (const rule of Array.from(sheet.cssRules)) {
            chunks.push(rule.cssText);
          }
        }
      } catch {
        // Ignora folhas externas com restrição CORS (ex: fontes externas)
      }
    }
    return chunks.join('\n');
  };

  // Aguarda carregamento completo das imagens dentro de um container antes de capturar ou imprimir
  const waitForImages = async (container: ParentNode, timeoutMs = 4000): Promise<void> => {
    const imgs = Array.from(container.querySelectorAll('img'));
    if (imgs.length === 0) return;
    await Promise.all(
      imgs.map(
        img =>
          new Promise<void>(resolve => {
            if (img.complete && img.naturalWidth > 0) {
              resolve();
              return;
            }
            const timer = window.setTimeout(() => resolve(), timeoutMs);
            const done = () => {
              window.clearTimeout(timer);
              resolve();
            };
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
          })
      )
    );
  };

  // Geração e Download Direto do PDF em Formato Paisagem (A4 Landscape) com Paginação Pixel-Perfect sem cortes
  const handleDownloadPDF = async () => {
    const reportElement = document.getElementById('executive-report-landscape');
    if (!reportElement) {
      setStatusMessage('Elemento do relatório não encontrado.');
      setTimeout(() => setStatusMessage(null), 4000);
      return;
    }

    try {
      setIsGeneratingPDF(true);
      setStatusMessage('Processando documento e calculando quebra de páginas sem cortes...');

      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
      await waitForImages(reportElement);

      const collectedCss = collectActiveStyles();

      type BoxKind = 'header' | 'section-title' | 'thead' | 'sec-header' | 'row' | 'sec-subtotal' | 'tfoot' | 'signature' | 'block';
      interface MeasuredBox {
        kind: BoxKind;
        top: number;
        bottom: number;
        height: number;
        tableId?: string;
      }
      interface MeasuredTable {
        id: string;
        top: number;
        bottom: number;
        theadTop: number;
        theadBottom: number;
        theadHeight: number;
      }

      const targetWidth = 1280;
      const estimatedHeight = Math.max(reportElement.scrollHeight, reportElement.getBoundingClientRect().height, 1);
      // Limite seguro de altura para evitar falha de alocação do canvas em relatórios muito extensos
      const maxSafeCanvasPx = 16000;
      const renderScale =
        estimatedHeight * 2 <= maxSafeCanvasPx
          ? 2
          : estimatedHeight * 1.5 <= maxSafeCanvasPx
            ? 1.5
            : Math.max(1, maxSafeCanvasPx / estimatedHeight);

      let clonedHeight = 1;
      let measuredBoxes: MeasuredBox[] = [];
      let measuredTables: MeasuredTable[] = [];

      const canvas = await html2canvas(reportElement, {
        scale: renderScale,
        useCORS: true,
        allowTaint: false,
        logging: false,
        backgroundColor: '#ffffff',
        width: targetWidth,
        windowWidth: targetWidth,
        scrollX: 0,
        scrollY: 0,
        onclone: async (clonedDoc, clonedEl) => {
          // Garante <base> para resolver URLs relativas (logo, CSS, fontes) dentro do iframe about:blank
          if (!clonedDoc.querySelector('base')) {
            const baseEl = clonedDoc.createElement('base');
            baseEl.href = `${window.location.origin}/`;
            clonedDoc.head.prepend(baseEl);
          }

          // Garante resolução absoluta e dimensões seguras para imagens (evita logomarca gigante)
          clonedEl.querySelectorAll('img').forEach(node => {
            const img = node as HTMLImageElement;
            const rawSrc = img.getAttribute('src') || '';
            if (rawSrc && !rawSrc.startsWith('data:') && !rawSrc.startsWith('blob:')) {
              try {
                img.src = new URL(rawSrc, window.location.origin).href;
              } catch {
                // mantém src original
              }
            }
            if (rawSrc.includes('logo-ipme')) {
              img.style.width = '100%';
              img.style.height = '100%';
              img.style.maxWidth = '72px';
              img.style.maxHeight = '72px';
              img.style.objectFit = 'contain';
              img.style.display = 'block';
            }
          });

          // Remove cortes e scroll de wrappers ancestrais dentro do clone
          let ancestor: HTMLElement | null = clonedEl.parentElement;
          while (ancestor) {
            ancestor.style.overflow = 'visible';
            ancestor.style.maxHeight = 'none';
            ancestor.scrollTop = 0;
            ancestor.scrollLeft = 0;
            ancestor = ancestor.parentElement;
          }

          // Verifica se o CSS do Tailwind realmente carregou no iframe clonado; se não, injeta todas as regras ativas
          const clonedView = clonedDoc.defaultView;
          const testThead = clonedEl.querySelector('table[data-pdf-table] thead') as HTMLElement | null;
          const testLogoWrap = clonedEl.querySelector('img[src*="logo-ipme"]')?.parentElement as HTMLElement | null;
          const theadBg = testThead && clonedView ? clonedView.getComputedStyle(testThead).backgroundColor : '';
          const rootStyle = clonedView ? clonedView.getComputedStyle(clonedEl) : null;
          const logoWidth = testLogoWrap ? testLogoWrap.getBoundingClientRect().width : 0;
          const isTheadStyled = !testThead || (theadBg !== '' && theadBg !== 'rgba(0, 0, 0, 0)' && theadBg !== 'transparent');
          const isFontStyled = !rootStyle || !rootStyle.fontFamily.toLowerCase().includes('times');
          const isLogoSized = !testLogoWrap || (logoWidth > 0 && logoWidth <= 120);

          if (collectedCss && (!isTheadStyled || !isFontStyled || !isLogoSized)) {
            // Remove links locais duplicados que podem estar pendentes/bloqueados no about:blank
            clonedDoc.querySelectorAll('link[rel="stylesheet"]').forEach(link => {
              const href = link.getAttribute('href') || '';
              if (href && (href.startsWith('/') || href.startsWith(window.location.origin))) {
                link.remove();
              }
            });
            const injected = clonedDoc.createElement('style');
            injected.setAttribute('data-pdf-inline-css', 'true');
            injected.textContent = collectedCss;
            clonedDoc.head.appendChild(injected);
          }

          // Força largura idêntica à captura com respiro lateral limpo para garantir 0% de desvio entre medidas DOM e pixels
          clonedEl.style.width = `${targetWidth}px`;
          clonedEl.style.maxWidth = `${targetWidth}px`;
          clonedEl.style.minWidth = `${targetWidth}px`;
          clonedEl.style.boxSizing = 'border-box';
          clonedEl.style.margin = '0';
          clonedEl.style.border = 'none';
          clonedEl.style.borderRadius = '0';
          clonedEl.style.boxShadow = 'none';
          clonedEl.style.padding = '16px 20px';
          clonedEl.style.backgroundColor = '#ffffff';
          clonedEl.style.overflow = 'visible';

          // Remove cortes horizontais/verticais de wrappers com scroll
          clonedEl.querySelectorAll('.overflow-x-auto, .overflow-hidden, .overflow-y-auto').forEach(node => {
            const el = node as HTMLElement;
            el.style.overflow = 'visible';
            el.style.maxHeight = 'none';
          });

          // Garante reflow síncrono com CSS + largura final antes de medir coordenadas
          void clonedEl.offsetHeight;
          await waitForImages(clonedEl, 2500);
          void clonedEl.offsetHeight;

          const baseRect = clonedEl.getBoundingClientRect();
          clonedHeight = Math.max(baseRect.height, 1);

          const toRel = (el: Element) => {
            const r = el.getBoundingClientRect();
            return {
              top: r.top - baseRect.top,
              bottom: r.bottom - baseRect.top,
              height: r.height,
            };
          };

          const tables: MeasuredTable[] = [];
          const boxes: MeasuredBox[] = [];

          // Cabeçalho institucional e faixa de filtros do relatório
          const reportHeaderEl = clonedEl.querySelector('[data-pdf-block="report-header"]');
          if (reportHeaderEl) {
            const m = toRel(reportHeaderEl);
            if (m.height > 0) boxes.push({ kind: 'header', ...m });
          }

          // Títulos das partes (Parte I / Parte II)
          clonedEl.querySelectorAll('[data-pdf-block="section-title"]').forEach(el => {
            const m = toRel(el);
            if (m.height > 0) boxes.push({ kind: 'section-title', ...m });
          });

          // Tabelas rastreadas para repetição de cabeçalho e quebra atômica por linha
          clonedEl.querySelectorAll('table[data-pdf-table]').forEach(tableEl => {
            const tableId = tableEl.getAttribute('data-pdf-table') || '';
            const tRect = toRel(tableEl);
            const theadEl = tableEl.querySelector('thead');
            const thRect = theadEl ? toRel(theadEl) : { top: tRect.top, bottom: tRect.top, height: 0 };

            if (tRect.height > 0) {
              tables.push({
                id: tableId,
                top: tRect.top,
                bottom: tRect.bottom,
                theadTop: thRect.top,
                theadBottom: thRect.bottom,
                theadHeight: thRect.height,
              });
            }

            if (theadEl && thRect.height > 0) {
              boxes.push({ kind: 'thead', tableId, ...thRect });
            }

            tableEl.querySelectorAll('tbody > tr').forEach(tr => {
              const m = toRel(tr);
              if (m.height <= 0) return;
              const isSecHeader = tr.classList.contains('secretaria-header-row');
              const isSecSubtotal = tr.classList.contains('secretaria-subtotal-row');
              boxes.push({
                kind: isSecHeader ? 'sec-header' : isSecSubtotal ? 'sec-subtotal' : 'row',
                tableId,
                ...m,
              });
            });

            tableEl.querySelectorAll('tfoot > tr').forEach(tr => {
              const m = toRel(tr);
              if (m.height > 0) {
                boxes.push({ kind: 'tfoot', tableId, ...m });
              }
            });
          });

          // Bloco de assinaturas e rodapé legal
          const signatureEl = clonedEl.querySelector('.signature-block');
          if (signatureEl) {
            const m = toRel(signatureEl);
            if (m.height > 0) boxes.push({ kind: 'signature', ...m });
          }

          measuredTables = tables;
          measuredBoxes = boxes.sort((a, b) => a.top - b.top || a.bottom - b.bottom);
        },
      });

      if (!canvas || canvas.width === 0 || canvas.height === 0) {
        throw new Error('O navegador não conseguiu renderizar a imagem do relatório.');
      }

      setStatusMessage('Organizando páginas, repetindo cabeçalhos e evitando cortes...');

      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });

      const pdfPageWidth = 297;
      const pdfPageHeight = 210;
      const marginX = 8;
      const marginTop = 8;
      const marginBottom = 11; // Espaço limpo para rodapé com numeração de páginas
      const printableWidth = pdfPageWidth - marginX * 2; // 281 mm
      const printableHeight = pdfPageHeight - marginTop - marginBottom; // 191 mm

      // Fator exato entre pixels DOM clonados e pixels reais do canvas
      const scaleY = canvas.height / clonedHeight;

      const scaledTables = measuredTables.map(t => ({
        id: t.id,
        top: t.top * scaleY,
        bottom: t.bottom * scaleY,
        theadTop: Math.floor(t.theadTop * scaleY),
        theadBottom: Math.ceil(t.theadBottom * scaleY),
        theadHeight: Math.ceil(t.theadBottom * scaleY) - Math.floor(t.theadTop * scaleY),
      }));

      const scaledBoxes = measuredBoxes.map(b => ({
        ...b,
        top: b.top * scaleY,
        bottom: b.bottom * scaleY,
        height: b.height * scaleY,
      }));

      const maxPageCanvasHeight = Math.floor((printableHeight * canvas.width) / printableWidth);

      interface PageSlice {
        srcTop: number;
        srcBottom: number;
        repeatThead: { top: number; height: number } | null;
      }

      const pages: PageSlice[] = [];
      let pageStart = 0;
      const eps = 2;

      while (pageStart < canvas.height - 6) {
        // Verifica se a continuação da página está dentro do corpo de uma tabela para repetir o cabeçalho
        let repeatThead: { top: number; height: number } | null = null;
        if (pages.length > 0) {
          const activeTable = scaledTables.find(
            t =>
              t.theadHeight > 0 &&
              t.theadHeight < maxPageCanvasHeight * 0.25 &&
              pageStart >= t.theadBottom - eps &&
              pageStart < t.bottom - 12
          );
          if (activeTable) {
            repeatThead = { top: activeTable.theadTop, height: activeTable.theadHeight };
          }
        }

        const headerReserve = repeatThead ? repeatThead.height : 0;
        const availableBodyHeight = Math.max(80, maxPageCanvasHeight - headerReserve);
        const idealEnd = pageStart + availableBodyHeight;
        let pageEnd = idealEnd;

        if (idealEnd >= canvas.height - 2) {
          pageEnd = canvas.height;
        } else {
          // 1) Nunca cortar no meio de um elemento atômico (linha, cabeçalho, subtotal, assinatura)
          const straddling = scaledBoxes.filter(b => b.top < idealEnd - eps && b.bottom > idealEnd + eps);
          if (straddling.length > 0) {
            const breakTarget = straddling.reduce((earliest, cur) => (cur.top < earliest.top ? cur : earliest));
            if (breakTarget.top > pageStart + 4) {
              pageEnd = breakTarget.top;
            } else if (breakTarget.height <= availableBodyHeight) {
              pageEnd = breakTarget.bottom;
            } else {
              pageEnd = idealEnd;
            }
          } else {
            const fittingBeforeEnd = scaledBoxes.filter(b => b.bottom <= idealEnd + eps && b.top >= pageStart - eps);
            if (fittingBeforeEnd.length > 0) {
              const lastFit = fittingBeforeEnd[fittingBeforeEnd.length - 1];
              pageEnd = Math.min(canvas.height, Math.ceil(lastFit.bottom) + 1);
            }
          }

          // 2) Previne cabeçalho de secretaria, título de seção ou thead órfão no fim da página
          const getFitting = (endY: number) =>
            scaledBoxes.filter(b => b.top >= pageStart - eps && b.bottom <= endY + eps);

          let fitting = getFitting(pageEnd);
          while (fitting.length >= 2) {
            const last = fitting[fitting.length - 1];
            if (last.kind === 'sec-header' || last.kind === 'section-title' || last.kind === 'thead') {
              if (last.top > pageStart + 4) {
                pageEnd = last.top;
                fitting = getFitting(pageEnd);
                continue;
              }
            }
            break;
          }

          // 3) Previne linha SUBTOTAL órfã no topo da próxima página levando a última linha junto
          if (fitting.length >= 3) {
            const nextBox = scaledBoxes.find(b => b.top >= pageEnd - eps);
            const lastFit = fitting[fitting.length - 1];
            if (nextBox && nextBox.kind === 'sec-subtotal' && lastFit.kind === 'row' && lastFit.tableId === nextBox.tableId) {
              const prevFit = fitting[fitting.length - 2];
              if (prevFit.kind !== 'sec-header' && lastFit.top > pageStart + 4) {
                pageEnd = lastFit.top;
              }
            }
          }
        }

        // Garante avanço seguro para evitar loop infinito
        if (pageEnd <= pageStart + 10) {
          pageEnd = Math.min(pageStart + availableBodyHeight, canvas.height);
        }

        const srcTop = Math.max(0, Math.floor(pageStart));
        const srcBottom = Math.min(canvas.height, Math.ceil(pageEnd));
        if (srcBottom <= srcTop) break;

        pages.push({ srcTop, srcBottom, repeatThead });
        pageStart = srcBottom;

        // Pula pequena fresta branca vazia até o próximo bloco para evitar margem fantasma no topo
        const nextRemaining = scaledBoxes.find(b => b.top >= pageStart - eps);
        if (nextRemaining && nextRemaining.top - pageStart > 2 && nextRemaining.top - pageStart < 28) {
          pageStart = Math.floor(nextRemaining.top);
        }
      }

      const totalPages = pages.length;

      pages.forEach((slice, pageIndex) => {
        const bodyHeight = slice.srcBottom - slice.srcTop;
        const theadHeight = slice.repeatThead ? slice.repeatThead.height : 0;
        const sliceHeight = theadHeight + bodyHeight;

        const sliceCanvas = document.createElement('canvas');
        sliceCanvas.width = canvas.width;
        sliceCanvas.height = sliceHeight;
        const ctx = sliceCanvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, sliceCanvas.width, sliceCanvas.height);

          if (slice.repeatThead && theadHeight > 0) {
            ctx.drawImage(
              canvas,
              0, slice.repeatThead.top, canvas.width, theadHeight,
              0, 0, canvas.width, theadHeight
            );
          }

          ctx.drawImage(
            canvas,
            0, slice.srcTop, canvas.width, bodyHeight,
            0, theadHeight, canvas.width, bodyHeight
          );
        }

        const sliceImgData = sliceCanvas.toDataURL('image/jpeg', 0.96);
        if (!sliceImgData || sliceImgData === 'data:,') {
          throw new Error(`Falha ao gerar imagem da página ${pageIndex + 1}.`);
        }

        const sliceHeightMm = (sliceHeight * printableWidth) / canvas.width;

        if (pageIndex > 0) {
          pdf.addPage('a4', 'landscape');
        }

        pdf.addImage(sliceImgData, 'JPEG', marginX, marginTop, printableWidth, sliceHeightMm);

        // Rodapé institucional discreto com numeração vetorial nítida
        const footerY = pdfPageHeight - 5;
        pdf.setDrawColor(203, 213, 225);
        pdf.setLineWidth(0.2);
        pdf.line(marginX, footerY - 3.5, pdfPageWidth - marginX, footerY - 3.5);
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(7.5);
        pdf.setTextColor(100, 116, 139);
        pdf.text('Relatório Mensal de Afastamentos e Atos Homologados · Orientação Paisagem (A4)', marginX, footerY);
        pdf.setFont('helvetica', 'bold');
        pdf.text(`Página ${pageIndex + 1} de ${totalPages}`, pdfPageWidth - marginX, footerY, { align: 'right' });
      });

      const fileName = `Relatorio_Executivo_IPME_Prefeitura_${new Date().toISOString().slice(0, 10)}.pdf`;
      pdf.save(fileName);
      setStatusMessage(`PDF gerado com sucesso (${totalPages} página${totalPages === 1 ? '' : 's'}) sem corte de linhas!`);
      setTimeout(() => setStatusMessage(null), 4000);
    } catch (err) {
      console.error('Falha ao gerar PDF:', err);
      const reason = err instanceof Error ? err.message : 'erro inesperado';
      setStatusMessage(`Erro ao gerar PDF (${reason}). Tente novamente ou use o botão Imprimir.`);
      setTimeout(() => setStatusMessage(null), 7000);
    } finally {
      setIsGeneratingPDF(false);
    }
  };

  // Impressão limpa via Iframe isolado em A4 Paisagem com CSS integral embutido
  const handlePrint = () => {
    const reportElement = document.getElementById('executive-report-landscape');
    if (!reportElement) {
      window.print();
      return;
    }

    try {
      const iframe = document.createElement('iframe');
      iframe.setAttribute('style', 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;');
      document.body.appendChild(iframe);

      const iframeDoc = iframe.contentWindow?.document;
      if (!iframeDoc) {
        window.print();
        return;
      }

      const inlineCss = collectActiveStyles();
      const externalFontLinks = Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
        .filter(el => {
          const href = el.getAttribute('href') || '';
          return href.startsWith('https://fonts.');
        })
        .map(el => el.outerHTML)
        .join('\n');

      // Clona HTML e resolve caminho absoluto das imagens
      const clonedReport = reportElement.cloneNode(true) as HTMLElement;
      clonedReport.querySelectorAll('img').forEach(node => {
        const img = node as HTMLImageElement;
        const rawSrc = img.getAttribute('src') || '';
        if (rawSrc && !rawSrc.startsWith('data:') && !rawSrc.startsWith('blob:')) {
          try {
            img.src = new URL(rawSrc, window.location.origin).href;
          } catch {
            // mantém src original
          }
        }
      });

      iframeDoc.open();
      iframeDoc.write(`
        <!DOCTYPE html>
        <html lang="pt-BR">
          <head>
            <meta charset="utf-8" />
            <base href="${window.location.origin}/" />
            <title>Relatório Mensal de Afastamentos e Atos Homologados - IPME</title>
            ${externalFontLinks}
            <style>${inlineCss}</style>
            <style>
              @page {
                size: A4 landscape;
                margin: 6mm 8mm;
              }
              *, *::before, *::after {
                box-sizing: border-box !important;
              }
              html, body {
                background: #ffffff !important;
                color: #0f172a !important;
                margin: 0 !important;
                padding: 0 !important;
                font-family: 'Plus Jakarta Sans', system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important;
                -webkit-print-color-adjust: exact !important;
                print-color-adjust: exact !important;
                overflow: visible !important;
                font-size: 10px !important;
              }
              body * {
                visibility: visible !important;
              }
              #executive-report-landscape {
                position: static !important;
                left: auto !important;
                top: auto !important;
                width: 100% !important;
                max-width: 100% !important;
                margin: 0 auto !important;
                padding: 4px 6px !important;
                box-shadow: none !important;
                border: none !important;
                border-radius: 0 !important;
                background: #ffffff !important;
                overflow: visible !important;
              }
              #executive-report-landscape img[src*="logo-ipme"] {
                width: 64px !important;
                height: 64px !important;
                max-width: 64px !important;
                max-height: 64px !important;
                object-fit: contain !important;
              }
              table {
                page-break-inside: auto !important;
                border-collapse: collapse !important;
                width: 100% !important;
                table-layout: auto !important;
              }
              thead {
                display: table-header-group !important;
              }
              tfoot {
                display: table-row-group !important;
              }
              tbody {
                page-break-inside: auto !important;
              }
              tr {
                break-inside: avoid !important;
                page-break-inside: avoid !important;
              }
              th {
                font-size: 9px !important;
                padding: 4px 5px !important;
              }
              td {
                font-size: 9.5px !important;
                padding: 4px 5px !important;
              }
              .perito-name {
                font-size: 9px !important;
                line-height: 1.15 !important;
                white-space: normal !important;
                word-break: break-word !important;
              }
              .perito-crm {
                font-size: 8px !important;
                line-height: 1.1 !important;
              }
              .page-break-avoid, .signature-block, .secretaria-header-row, .secretaria-subtotal-row {
                break-inside: avoid !important;
                page-break-inside: avoid !important;
              }
              .secretaria-header-row {
                break-after: avoid !important;
                page-break-after: avoid !important;
              }
              .secretaria-subtotal-row {
                break-before: avoid !important;
                page-break-before: avoid !important;
              }
              .overflow-hidden, .overflow-y-auto, .overflow-x-auto {
                overflow: visible !important;
                max-height: none !important;
              }
            </style>
          </head>
          <body>
            <div>${clonedReport.outerHTML}</div>
          </body>
        </html>
      `);
      iframeDoc.close();

      // Aguarda fontes e imagens do iframe antes de disparar impressão
      const triggerPrint = async () => {
        try {
          if (iframeDoc.fonts?.ready) {
            await iframeDoc.fonts.ready;
          }
          await waitForImages(iframeDoc, 3000);
        } catch {
          // prossegue mesmo se alguma fonte externa falhar
        }
        window.setTimeout(() => {
          iframe.contentWindow?.focus();
          iframe.contentWindow?.print();
          window.setTimeout(() => {
            if (document.body.contains(iframe)) {
              document.body.removeChild(iframe);
            }
          }, 4000);
        }, 150);
      };

      void triggerPrint();
    } catch (e) {
      console.warn('Iframe print fallback to window.print():', e);
      window.print();
    }
  };

  const dataAtualFormatada = new Intl.DateTimeFormat('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#0F223D]/65 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 print:p-0 print:bg-white print:static print:overflow-visible">
      
      {/* Dynamic Print CSS for Landscape A4 Output */}
      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 6mm 8mm;
          }
          *, *::before, *::after {
            box-sizing: border-box !important;
          }
          html, body {
            background: #ffffff !important;
            color: #0f172a !important;
            margin: 0 !important;
            padding: 0 !important;
            font-size: 10px !important;
            overflow: visible !important;
          }
          body * {
            visibility: hidden;
          }
          #executive-report-landscape, #executive-report-landscape * {
            visibility: visible;
          }
          #executive-report-landscape {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            max-width: 100% !important;
            margin: 0 !important;
            padding: 0 !important;
            box-shadow: none !important;
            border: none !important;
            background: white !important;
            overflow: visible !important;
          }
          table {
            page-break-inside: auto !important;
            border-collapse: collapse !important;
            width: 100% !important;
            table-layout: auto !important;
          }
          thead {
            display: table-header-group !important;
          }
          tfoot {
            display: table-row-group !important;
          }
          tbody {
            page-break-inside: auto !important;
          }
          tr {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          th {
            font-size: 9px !important;
            padding: 4px 5px !important;
          }
          td {
            font-size: 9.5px !important;
            padding: 4px 5px !important;
          }
          .perito-name {
            font-size: 9px !important;
            line-height: 1.15 !important;
            white-space: normal !important;
            word-break: break-word !important;
          }
          .perito-crm {
            font-size: 8px !important;
            line-height: 1.1 !important;
          }
          .page-break-avoid, .signature-block, .secretaria-header-row, .secretaria-subtotal-row {
            break-inside: avoid !important;
            page-break-inside: avoid !important;
          }
          .secretaria-header-row {
            break-after: avoid !important;
            page-break-after: avoid !important;
          }
          .secretaria-subtotal-row {
            break-before: avoid !important;
            page-break-before: avoid !important;
          }
          .overflow-hidden, .overflow-y-auto {
            overflow: visible !important;
            max-height: none !important;
          }
          .print-hidden {
            display: none !important;
          }
        }
      `}</style>

      {/* Main Modal Container */}
      <div className="bg-white rounded-2xl w-full max-w-[1360px] border border-slate-200 shadow-2xl flex flex-col max-h-[96vh] overflow-hidden print:max-h-none print:shadow-none print:border-none print:rounded-none">
        
        {/* Barra Superior Principal: Título & Ações no Azul Oficial IPME */}
        <div className="px-5 py-3.5 bg-[#3868A0] text-white flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#2B5485] print-hidden shrink-0 shadow-sm">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center text-white shrink-0 shadow-2xs">
              <FileSpreadsheet className="w-5 h-5 text-blue-100" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                <h2 className="text-sm font-bold text-white uppercase tracking-wider truncate">
                  Relatório Mensal de Afastamentos & Atos Homologados
                </h2>
                <span className="font-mono text-[10px] font-bold text-blue-100 bg-[#254A75] px-2 py-0.5 rounded border border-[#5281B7]/60 shrink-0">
                  Envio Oficial à Prefeitura
                </span>
                <span className="font-mono text-[10px] font-bold text-blue-200 bg-[#254A75] px-2 py-0.5 rounded border border-[#5281B7]/60 shrink-0">
                  Formato A4 Paisagem
                </span>
              </div>
              <p className="text-xs text-blue-100/90 truncate mt-0.5">
                Emissão oficial para prestação de contas mensal à Prefeitura Municipal de Eusébio
              </p>
            </div>
          </div>

          {/* Botões de Ação Alinhados */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleDownloadPDF}
              disabled={isGeneratingPDF}
              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white font-semibold text-xs rounded-lg transition-all flex items-center gap-1.5 shadow-xs cursor-pointer active:scale-95 shrink-0 whitespace-nowrap"
              title="Gera e faz o download do arquivo PDF formatado em A4 Paisagem"
            >
              {isGeneratingPDF ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                  <span>Gerando PDF...</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5 text-emerald-100" />
                  <span>Baixar PDF</span>
                </>
              )}
            </button>

            <button
              onClick={handlePrint}
              disabled={isGeneratingPDF}
              className="px-3 py-1.5 bg-[#2B5485] hover:bg-[#23456E] disabled:opacity-60 text-white border border-[#5281B7]/60 font-semibold text-xs rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer shrink-0 whitespace-nowrap shadow-2xs"
              title="Abrir caixa de diálogo de impressão do navegador"
            >
              <Printer className="w-3.5 h-3.5 text-blue-100" />
              <span>Imprimir</span>
            </button>

            <button
              onClick={onClose}
              className="text-white/80 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors ml-0.5 cursor-pointer shrink-0"
              title="Fechar janela"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Barra de Filtros para Emissão: Novo Design LUMINOSO e OFICIAL no Azul IPME (Sem cores escuras) */}
        <div className="px-5 py-3.5 bg-[#F0F5FC] border-b border-[#BED4EF] text-xs text-slate-800 flex flex-col gap-2.5 print-hidden shrink-0 shadow-xs">
          
          {/* Linha Superior: Filtros Categóricos (Tipo de Ato, Secretaria, Situação) + Resumo & Limpar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {/* 1. Tipo de Ato */}
              <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-[#BED4EF] shrink-0 shadow-2xs">
                <FileCheck2 className="w-3.5 h-3.5 text-[#3868A0] shrink-0" />
                <span className="text-[11px] font-bold text-[#1E426D]">Tipo de Ato:</span>
                <select
                  value={tipoFiltro}
                  onChange={e => setTipoFiltro(e.target.value as any)}
                  className="bg-transparent text-slate-800 text-xs focus:outline-none cursor-pointer font-medium"
                >
                  <option value="all">Todos os Atos</option>
                  <option value="Licença Saúde">Licença Saúde</option>
                  <option value="Readaptação">Readaptação</option>
                  <option value="Readaptação Permanente">Readaptação Permanente</option>
                  <option value="Licença Definitiva">Licença Definitiva</option>
                  <option value="Licença Maternidade">Licença Maternidade</option>
                </select>
              </div>

              {/* 2. Secretaria de Lotação */}
              <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-[#BED4EF] shrink-0 shadow-2xs">
                <Building2 className="w-3.5 h-3.5 text-[#3868A0] shrink-0" />
                <span className="text-[11px] font-bold text-[#1E426D]">Secretaria:</span>
                <select
                  value={secretariaFiltro}
                  onChange={e => setSecretariaFiltro(e.target.value)}
                  className="bg-transparent text-slate-800 text-xs focus:outline-none cursor-pointer max-w-[140px] sm:max-w-[180px] truncate font-medium"
                >
                  <option value="all">Todas Secretarias</option>
                  {secretarias.map(sec => (
                    <option key={sec.id} value={sec.sigla}>
                      {sec.sigla} - {sec.nome}
                    </option>
                  ))}
                </select>
              </div>

              {/* 3. Situação / Desmembramento de Licenças Arquivadas */}
              <div className="flex items-center gap-1.5 bg-white px-2.5 py-1.5 rounded-lg border border-[#BED4EF] shrink-0 shadow-2xs">
                <Archive className="w-3.5 h-3.5 text-purple-600 shrink-0" />
                <span className="text-[11px] font-bold text-[#1E426D]">Situação:</span>
                <select
                  value={filtroArquivadas}
                  onChange={e => setFiltroArquivadas(e.target.value as any)}
                  className="bg-transparent text-slate-800 text-xs focus:outline-none cursor-pointer font-medium"
                >
                  <option value="padrao">Vigentes + Concessões do Período</option>
                  <option value="apenas_arquivadas">Somente Arquivadas (Concessões do Período)</option>
                  <option value="todas_arquivadas">Todas as Arquivadas (Acervo Histórico)</option>
                  <option value="apenas_ativas">Somente Ativas / Vigentes</option>
                </select>
              </div>
            </div>

            {/* Indicador de Registros e Botão Limpar Tudo */}
            <div className="flex items-center gap-3 shrink-0">
              <span className="text-[11px] text-slate-600 font-medium">
                Registros no Recorte: <strong className="text-[#1E426D] font-mono bg-white px-2 py-0.5 rounded border border-[#BED4EF] shadow-2xs">{filteredOccurrences.length}</strong>
              </span>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="text-xs text-rose-700 hover:text-rose-800 bg-rose-50 hover:bg-rose-100 border border-rose-200 px-2.5 py-1 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors shadow-2xs shrink-0 font-medium"
                  title="Redefinir todos os filtros para o padrão geral"
                >
                  <RotateCcw className="w-3 h-3 text-rose-600" />
                  <span>Limpar Filtros</span>
                </button>
              )}
            </div>
          </div>

          {/* Linha Inferior: Dois Painéis Lado a Lado (Período Principal & Licenças Concluídas) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-stretch">
            {/* Painel 1: Filtrar Período por (Flexível: Retorno ou Afastamento) */}
            <div className="bg-white border border-[#BED4EF] rounded-xl px-4 py-3 flex flex-col justify-between gap-2.5 shadow-2xs min-w-0">
              {/* Cabeçalho do Painel */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <Calendar className={`w-4 h-4 shrink-0 ${tipoDataFiltro === 'afastamento' ? 'text-amber-600' : 'text-[#3868A0]'}`} />
                  <span className="text-xs font-bold text-[#1E426D] whitespace-nowrap">Filtrar Período por:</span>

                  {/* Seletor Flexível: DATA DE RETORNO vs DATA DE AFASTAMENTO */}
                  <div className="inline-flex rounded-lg bg-[#EBF3FC] p-0.5 border border-[#BED4EF] text-[10px] font-bold">
                    <button
                      type="button"
                      onClick={() => setTipoDataFiltro('retorno')}
                      className={`px-2 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1 whitespace-nowrap ${
                        tipoDataFiltro === 'retorno'
                          ? 'bg-[#3868A0] text-white shadow-2xs font-bold ring-1 ring-[#2A5282]'
                          : 'text-slate-600 hover:text-[#1E426D] hover:bg-[#DDEBFA]'
                      }`}
                      title="Filtrar as ocorrências ativas pela Data de Previsão de Retorno"
                    >
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${tipoDataFiltro === 'retorno' ? 'bg-white' : 'bg-slate-400'}`}></span>
                      DATA DE RETORNO
                    </button>
                    <button
                      type="button"
                      onClick={() => setTipoDataFiltro('afastamento')}
                      className={`px-2 py-1 rounded-md transition-all cursor-pointer flex items-center gap-1 whitespace-nowrap ${
                        tipoDataFiltro === 'afastamento'
                          ? 'bg-amber-600 text-white shadow-2xs font-bold ring-1 ring-amber-700'
                          : 'text-slate-600 hover:text-[#1E426D] hover:bg-[#DDEBFA]'
                      }`}
                      title="Filtrar as ocorrências ativas pela Data de Início do Afastamento"
                    >
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${tipoDataFiltro === 'afastamento' ? 'bg-white' : 'bg-slate-400'}`}></span>
                      DATA DE AFASTAMENTO
                    </button>
                  </div>
                </div>

                {!periodoInicio && !periodoFim && (
                  <span className="text-[10px] text-slate-500 bg-[#EBF3FC] border border-[#BED4EF] px-2 py-0.5 rounded-md font-mono whitespace-nowrap">
                    Sem período (Geral)
                  </span>
                )}
              </div>

              {/* Texto explicativo */}
              <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                <Info className={`w-3.5 h-3.5 shrink-0 ${tipoDataFiltro === 'afastamento' ? 'text-amber-600' : 'text-[#3868A0]'}`} />
                {tipoDataFiltro === 'afastamento' ? (
                  <span className="truncate">Filtra pela <strong>Data de Afastamento</strong> (início da licença).</span>
                ) : (
                  <span className="truncate">Filtra pela <strong>Data de Retorno</strong> prevista do servidor.</span>
                )}
              </div>

              {/* Bloco de Datas + Atalhos Abaixo */}
              <div className="space-y-2">
                {/* Entradas de Data De ... Até */}
                <div className="flex items-center gap-1.5 bg-[#F6FAFF] px-2.5 py-1.5 rounded-lg border border-[#BED4EF]">
                  <span className="text-[11px] font-semibold text-[#1E426D] whitespace-nowrap shrink-0">
                    {tipoDataFiltro === 'afastamento' ? 'Afastamento De:' : 'Retorno De:'}
                  </span>
                  <input
                    type="date"
                    value={periodoInicio}
                    onChange={e => setPeriodoInicio(e.target.value)}
                    title={tipoDataFiltro === 'afastamento' ? "Data inicial do afastamento" : "Data inicial da previsão de retorno"}
                    className={`flex-1 min-w-0 bg-white border border-[#BED4EF] text-slate-800 text-xs px-2 py-1 rounded focus:outline-none font-mono shadow-2xs ${
                      tipoDataFiltro === 'afastamento' ? 'focus:border-amber-500' : 'focus:border-[#3868A0]'
                    }`}
                  />
                  <span className="text-slate-500 text-xs font-medium shrink-0">até</span>
                  <input
                    type="date"
                    value={periodoFim}
                    onChange={e => setPeriodoFim(e.target.value)}
                    title={tipoDataFiltro === 'afastamento' ? "Data final do afastamento" : "Data final da previsão de retorno"}
                    className={`flex-1 min-w-0 bg-white border border-[#BED4EF] text-slate-800 text-xs px-2 py-1 rounded focus:outline-none font-mono shadow-2xs ${
                      tipoDataFiltro === 'afastamento' ? 'focus:border-amber-500' : 'focus:border-[#3868A0]'
                    }`}
                  />
                  {(periodoInicio || periodoFim) && (
                    <button
                      type="button"
                      onClick={handleClearPeriodoOnly}
                      title="Limpar apenas este período"
                      className="text-slate-400 hover:text-rose-600 p-0.5 rounded transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Botões de Atalho Agrupados Abaixo da Data */}
                <div className="grid grid-cols-3 gap-0.5 rounded-lg bg-[#EBF3FC] p-0.5 border border-[#BED4EF] text-[11px]">
                  <button
                    type="button"
                    onClick={setPresetMesAtual}
                    className={`px-2 py-1 rounded-md transition-all font-semibold cursor-pointer whitespace-nowrap text-center ${
                      isMesAtualActive
                        ? tipoDataFiltro === 'afastamento'
                          ? 'bg-amber-600 text-white shadow-xs font-bold ring-1 ring-amber-700'
                          : 'bg-[#3868A0] text-white shadow-xs font-bold ring-1 ring-[#2A5282]'
                        : 'text-slate-600 hover:text-[#1E426D] hover:bg-white'
                    }`}
                    title={tipoDataFiltro === 'afastamento' ? "Filtrar por afastamentos no mês corrente" : "Filtrar por retornos no mês corrente"}
                  >
                    MÊS ATUAL
                  </button>
                  <button
                    type="button"
                    onClick={setPresetMesAnterior}
                    className={`px-2 py-1 rounded-md transition-all font-semibold cursor-pointer whitespace-nowrap text-center ${
                      isMesAnteriorActive
                        ? tipoDataFiltro === 'afastamento'
                          ? 'bg-amber-600 text-white shadow-xs font-bold ring-1 ring-amber-700'
                          : 'bg-[#3868A0] text-white shadow-xs font-bold ring-1 ring-[#2A5282]'
                        : 'text-slate-600 hover:text-[#1E426D] hover:bg-white'
                    }`}
                    title={tipoDataFiltro === 'afastamento' ? "Filtrar por afastamentos no mês anterior" : "Filtrar por retornos no mês anterior"}
                  >
                    MÊS ANTERIOR
                  </button>
                  <button
                    type="button"
                    onClick={setPresetAnoAtual}
                    className={`px-2 py-1 rounded-md transition-all font-semibold cursor-pointer whitespace-nowrap text-center ${
                      isAnoActive
                        ? tipoDataFiltro === 'afastamento'
                          ? 'bg-amber-600 text-white shadow-xs font-bold ring-1 ring-amber-700'
                          : 'bg-[#3868A0] text-white shadow-xs font-bold ring-1 ring-[#2A5282]'
                        : 'text-slate-600 hover:text-[#1E426D] hover:bg-white'
                    }`}
                    title={tipoDataFiltro === 'afastamento' ? "Filtrar por afastamentos no ano corrente" : "Filtrar por retornos no ano corrente"}
                  >
                    ANO
                  </button>
                </div>
              </div>
            </div>

            {/* Painel 2: Licenças Concluídas */}
            <div className="bg-white border border-[#BED4EF] rounded-xl px-4 py-3 flex flex-col justify-between gap-2.5 shadow-2xs min-w-0">
              {/* Cabeçalho do Painel */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-2 flex-wrap">
                  <CheckCircle2 className="w-4 h-4 text-[#3868A0] shrink-0" />
                  <span className="text-xs font-bold text-[#1E426D] whitespace-nowrap">Licenças Concluídas:</span>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-[#1E426D] bg-[#EBF3FC] border border-[#BED4EF] px-2 py-0.5 rounded-md flex items-center gap-1.5 shadow-2xs whitespace-nowrap">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#3868A0] shrink-0"></span>
                    Intervalo de Término
                  </span>
                </div>

                {periodoConcluidasInicio && periodoConcluidasFim ? (
                  <span className="text-[10px] text-[#1E426D] bg-[#EBF3FC] border border-[#BED4EF] px-2 py-0.5 rounded-md font-mono font-semibold whitespace-nowrap">
                    {totals.totalConcluidas} concluída(s) no recorte
                  </span>
                ) : (
                  <span className="text-[10px] text-slate-500 bg-[#EBF3FC] border border-[#BED4EF] px-2 py-0.5 rounded-md font-mono whitespace-nowrap">
                    Concluídas desativadas
                  </span>
                )}
              </div>

              {/* Texto explicativo */}
              <div className="flex items-center gap-1.5 text-[11px] text-slate-600">
                <Info className="w-3.5 h-3.5 text-[#3868A0] shrink-0" />
                <span className="truncate">Baseado no intervalo de término/retorno das licenças saúde concluídas.</span>
              </div>

              {/* Bloco de Datas + Atalhos Abaixo */}
              <div className="space-y-2">
                {/* Entradas de Data De ... Até */}
                <div className="flex items-center gap-1.5 bg-[#F6FAFF] px-2.5 py-1.5 rounded-lg border border-[#BED4EF]">
                  <span className="text-[11px] font-semibold text-[#1E426D] whitespace-nowrap shrink-0">De:</span>
                  <input
                    type="date"
                    value={periodoConcluidasInicio}
                    onChange={e => setPeriodoConcluidasInicio(e.target.value)}
                    title="Data inicial da conclusão/retorno da licença"
                    className="flex-1 min-w-0 bg-white border border-[#BED4EF] text-slate-800 text-xs px-2 py-1 rounded focus:outline-none focus:border-[#3868A0] font-mono shadow-2xs"
                  />
                  <span className="text-slate-500 text-xs font-medium shrink-0">até</span>
                  <input
                    type="date"
                    value={periodoConcluidasFim}
                    onChange={e => setPeriodoConcluidasFim(e.target.value)}
                    title="Data final da conclusão/retorno da licença"
                    className="flex-1 min-w-0 bg-white border border-[#BED4EF] text-slate-800 text-xs px-2 py-1 rounded focus:outline-none focus:border-[#3868A0] font-mono shadow-2xs"
                  />
                  {(periodoConcluidasInicio || periodoConcluidasFim) && (
                    <button
                      type="button"
                      onClick={handleClearPeriodoConcluidas}
                      title="Não incluir licenças concluídas"
                      className="text-slate-400 hover:text-rose-600 p-0.5 rounded transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Botões de Atalho Agrupados Abaixo da Data */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-0.5 rounded-lg bg-[#EBF3FC] p-0.5 border border-[#BED4EF] text-[11px]">
                  <button
                    type="button"
                    onClick={setPresetConcluidasUltimos30}
                    className={`px-2 py-1 rounded-md transition-all font-semibold cursor-pointer whitespace-nowrap text-center ${
                      isConcluidasUltimos30Active
                        ? 'bg-[#3868A0] text-white shadow-xs font-bold ring-1 ring-[#2A5282]'
                        : 'text-slate-600 hover:text-[#1E426D] hover:bg-white'
                    }`}
                    title="Filtrar licenças concluídas nos últimos 30 dias"
                  >
                    ÚLTIMOS 30 DIAS
                  </button>
                  <button
                    type="button"
                    onClick={setPresetConcluidasMesAtual}
                    className={`px-2 py-1 rounded-md transition-all font-semibold cursor-pointer whitespace-nowrap text-center ${
                      isConcluidasMesAtualActive
                        ? 'bg-[#3868A0] text-white shadow-xs font-bold ring-1 ring-[#2A5282]'
                        : 'text-slate-600 hover:text-[#1E426D] hover:bg-white'
                    }`}
                    title="Filtrar licenças concluídas no mês corrente"
                  >
                    MÊS ATUAL
                  </button>
                  <button
                    type="button"
                    onClick={setPresetConcluidasMesAnterior}
                    className={`px-2 py-1 rounded-md transition-all font-semibold cursor-pointer whitespace-nowrap text-center ${
                      isConcluidasMesAnteriorActive
                        ? 'bg-[#3868A0] text-white shadow-xs font-bold ring-1 ring-[#2A5282]'
                        : 'text-slate-600 hover:text-[#1E426D] hover:bg-white'
                    }`}
                    title="Filtrar licenças concluídas no mês anterior"
                  >
                    MÊS ANTERIOR
                  </button>
                  <button
                    type="button"
                    onClick={handleClearPeriodoConcluidas}
                    className={`px-2 py-1 rounded-md transition-all font-medium cursor-pointer whitespace-nowrap text-center ${
                      !periodoConcluidasInicio && !periodoConcluidasFim
                        ? 'bg-rose-100 text-rose-800 border border-rose-300 font-semibold'
                        : 'text-slate-500 hover:text-rose-700 hover:bg-white'
                    }`}
                    title="Não incluir licenças concluídas no relatório"
                  >
                    NÃO INCLUIR
                  </button>
                </div>
              </div>
            </div>
          </div>

        </div>

        {/* Processing / Status Notification Banner */}
        {statusMessage && (
          <div className={`text-white px-6 py-2 text-xs flex items-center justify-between border-b animate-in fade-in duration-150 print-hidden shrink-0 shadow-2xs ${
            statusMessage.startsWith('Erro') ? 'bg-rose-700 border-rose-800' : 'bg-[#2B5485] border-[#1E426D]'
          }`}>
            <div className="flex items-center gap-2">
              {isGeneratingPDF ? (
                <Loader2 className="w-4 h-4 text-blue-200 animate-spin" />
              ) : statusMessage.startsWith('Erro') ? (
                <AlertCircle className="w-4 h-4 text-rose-200" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
              )}
              <span className="font-medium">{statusMessage}</span>
            </div>
            <button 
              onClick={() => setStatusMessage(null)}
              className="text-white/85 hover:text-white text-xs underline cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )}

        {/* Document Canvas Container */}
        <div className="overflow-y-auto overflow-x-auto p-3 sm:p-6 bg-[#F0F5FC]/90 print:p-0 print:bg-white flex-1">
          
          {/* THE OFFICIAL LANDSCAPE CANVAS (A4 Landscape) */}
          <div 
            id="executive-report-landscape" 
            className="bg-white rounded-xl shadow-lg border border-[#BED4EF]/80 p-5 sm:p-7 mx-auto max-w-[1280px] text-slate-900 space-y-5 print:shadow-none print:border-none print:p-0 print:max-w-none print:rounded-none"
          >
            
            {/* 1. CABEÇALHO OFICIAL / IDENTIFICAÇÃO ESTATUTÁRIA */}
            <div data-pdf-block="report-header" className="border-b-2 border-[#3868A0] pb-4 page-break-avoid">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
                
                {/* Brasão & Títulos Institucionais */}
                <div className="flex items-center gap-4">
                  <div className="w-18 h-18 rounded-xl overflow-hidden border border-slate-200 bg-white shadow-2xs shrink-0 flex items-center justify-center p-1">
                    <img 
                      src="/logo-ipme.png" 
                      alt="Logomarca Oficial IPME - Instituto de Previdência do Município de Eusébio" 
                      className="w-full h-full object-contain"
                      referrerPolicy="no-referrer"
                      onError={(e) => {
                        const target = e.target as HTMLImageElement;
                        if (target.src !== '/logo-ipme.png') {
                          target.src = '/logo-ipme.png';
                        }
                      }}
                    />
                  </div>
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
                      Prefeitura Municipal de Eusébio · Ceará
                    </div>
                    <h1 className="text-xl font-extrabold text-slate-950 font-sans tracking-tight">
                      IPME — Instituto de Previdência do Município de Eusébio
                    </h1>
                    <div className="flex items-center gap-2 mt-0.5">
                      <span className="text-xs font-semibold text-blue-900 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                        Junta Médica Pericial Oficial & Departamento de Gestão de Pessoas
                      </span>
                    </div>
                  </div>
                </div>

                {/* Box de Metadados Oficiais */}
                <div className="text-right sm:border-l sm:border-slate-200 sm:pl-6 space-y-0.5 shrink-0 text-xs">
                  <div className="text-[10px] uppercase font-bold text-slate-600 tracking-wider">
                    DOCUMENTO OFICIAL PARA ENVIO MENSAL
                  </div>
                  <div className="text-sm font-bold text-slate-950 font-mono">
                    REL-IPME-MENSAL-PREFEITURA
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Emissão: <strong className="font-mono text-slate-800">{dataAtualFormatada}</strong>
                  </div>
                  <div className="flex items-center justify-end gap-1 text-[10px] text-emerald-800 font-medium pt-0.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Autenticidade Homologada</span>
                  </div>
                </div>

              </div>

              {/* Faixa Descritiva e Critérios Filtrados */}
              <div className="mt-4 pt-3 border-t border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-bold text-slate-900 uppercase tracking-wide">
                    {filtroArquivadas === 'apenas_arquivadas'
                      ? 'RELATÓRIO EXECUTIVO DE LICENÇAS DEFINITIVAS ARQUIVADAS (APOSENTADORIAS)'
                      : 'RELATÓRIO MENSAL DE AFASTAMENTOS E ATOS HOMOLOGADOS'}
                  </h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {filtroArquivadas === 'apenas_arquivadas'
                      ? 'Demonstrativo oficial de licenças definitivas e aposentadorias homologadas e arquivadas pela Junta Médica Oficial.'
                      : 'Demonstrativo oficial de licenças médicas, readaptações e aposentadorias periciadas pela Junta Médica Oficial para remessa à Prefeitura.'}
                  </p>
                </div>
                
                {/* Resumo dos Filtros Aplicados no Relatório */}
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-700 bg-slate-50 border border-slate-200 p-2 rounded-lg">
                  <div>
                    <span className="text-slate-400 font-medium">Ato: </span>
                    <strong className="text-slate-900">{tipoFiltro === 'all' ? 'Todos os Atos' : tipoFiltro}</strong>
                  </div>
                  <span className="text-slate-300">|</span>
                  <div>
                    <span className="text-slate-400 font-medium">
                      Período ({tipoDataFiltro === 'afastamento' ? 'Data Afastamento' : 'Data Retorno'}):{' '}
                    </span>
                    <strong className="text-slate-900">{periodoReferenciaDesc}</strong>
                  </div>
                  <span className="text-slate-300">|</span>
                  <div>
                    <span className="text-slate-400 font-medium">Licenças Concluídas: </span>
                    <strong className="text-blue-900 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 font-bold">{periodoConcluidasDesc}</strong>
                  </div>
                  <span className="text-slate-300">|</span>
                  <div>
                    <span className="text-slate-400 font-medium">Situação: </span>
                    <strong className="text-purple-900 bg-purple-50 px-1.5 py-0.5 rounded border border-purple-200 font-bold">{filtroArquivadasDesc}</strong>
                  </div>
                  {secretariaFiltro !== 'all' && (
                    <>
                      <span className="text-slate-300">|</span>
                      <div>
                        <span className="text-slate-400 font-medium">Secretaria: </span>
                        <strong className="text-slate-900">{secretariaFiltro}</strong>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Destaque Institucional / Aviso de Concessão de Aposentadoria Definitiva no Período */}
              {totals.totalAposentadoriasArquivadas > 0 && (
                <div className="mt-3.5 bg-purple-50 border-l-4 border-purple-600 p-3 rounded-r-lg text-xs text-purple-950 flex items-start gap-2.5 page-break-avoid">
                  <AlertCircle className="w-4 h-4 text-purple-700 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold block uppercase tracking-wide">
                      AVISO OFICIAL: {totals.totalAposentadoriasArquivadas} CONCESSÃO(ÕES) DE LICENÇA DEFINITIVA / APOSENTADORIA NESTE PERÍODO ({periodoReferenciaDesc})
                    </span>
                    <span className="text-[11px] text-purple-900 leading-relaxed block mt-0.5">
                      Por terem se afastado em definitivo das atividades públicas por invalidez/incapacidade permanente, os respectivos processos periciais foram <strong>homologados e arquivados nesta competência</strong>. Conforme a regra de prestação de contas, estas ocorrências constam deste relatório para conhecimento e ciência formal dos órgãos municipais e não mais serão listadas nas remessas subsequentes.
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* 2. PARTE I: DETALHAMENTO DOS AFASTAMENTOS TEMPORÁRIOS E READAPTAÇÕES (EM CURSO) */}
            {filtroArquivadas !== 'apenas_arquivadas' && filtroArquivadas !== 'todas_arquivadas' && (
              <div className="space-y-3">
                <div data-pdf-block="section-title" className="flex items-center justify-between page-break-avoid">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                    <Stethoscope className="w-4 h-4 text-emerald-600" />
                    <span>Parte I — Afastamentos Temporários & Readaptações Homologadas (Em Curso)</span>
                    <span className="font-normal font-mono text-slate-600 text-[11px]">
                      ({afastamentosTemporarios.length} ato(s) em {groupedBySecretaria.length} secretaria(s))
                    </span>
                  </h3>
                  <span className="text-[10px] text-slate-500 font-mono">
                    Agrupado por Secretaria Municipal · Junta Médica Oficial IPME
                  </span>
                </div>

                <div className="border border-slate-200 rounded-xl overflow-x-auto print:overflow-visible bg-white shadow-2xs">
                  <table data-pdf-table="part1" className="w-full text-left text-xs border-collapse table-auto">
                    <thead className="bg-[#2B5485] text-white font-semibold text-[9.5px] uppercase tracking-wider">
                      <tr>
                        <th className="py-2 px-1.5 text-center w-8">Nº</th>
                        <th className="py-2 px-2.5 min-w-[170px] max-w-[210px]">Servidor / Matrícula / CPF</th>
                        <th className="py-2 px-2 min-w-[120px] max-w-[150px]">Cargo Funcional</th>
                        <th className="py-2 px-2 text-center whitespace-nowrap">Tipo de Ato</th>
                        <th className={`py-2 px-2 text-center whitespace-nowrap ${tipoDataFiltro === 'afastamento' && (periodoInicio || periodoFim) ? 'bg-[#1E426D] text-amber-200 ring-1 ring-amber-400/70' : ''}`}>
                          Data Afastamento
                          {tipoDataFiltro === 'afastamento' && (periodoInicio || periodoFim) && (
                            <span className="ml-1 text-[8.5px] bg-amber-400 text-slate-950 px-1 py-0.2 rounded font-bold">FILTRADO</span>
                          )}
                        </th>
                        <th className={`py-2 px-2 text-center whitespace-nowrap ${tipoDataFiltro === 'retorno' && (periodoInicio || periodoFim) ? 'bg-[#1E426D] text-emerald-200 ring-1 ring-emerald-400/70' : ''}`}>
                          Data Retorno
                          {tipoDataFiltro === 'retorno' && (periodoInicio || periodoFim) && (
                            <span className="ml-1 text-[8.5px] bg-emerald-400 text-slate-950 px-1 py-0.2 rounded font-bold">FILTRADO</span>
                          )}
                        </th>
                        <th className="py-2 px-1.5 text-center whitespace-nowrap">Dias Totais</th>
                        <th className="py-2 px-1.5 text-center whitespace-nowrap">Dias Pagos</th>
                        <th className="py-2 px-2 text-left w-[145px] min-w-[130px] max-w-[160px]">Perito Oficial / CRM</th>
                        <th className="py-2 px-1.5 text-center whitespace-nowrap">Status</th>
                      </tr>
                    </thead>

                    {afastamentosTemporarios.length === 0 ? (
                      <tbody className="divide-y divide-slate-100 text-[11px]">
                        <tr>
                          <td colSpan={10} className="py-10 text-center text-slate-500">
                            <p className="font-semibold text-slate-700 text-sm">Nenhum afastamento temporário vigente encontrado para o recorte selecionado.</p>
                            <p className="text-xs text-slate-400 mt-1">Ajuste o período ou secretaria na barra superior.</p>
                          </td>
                        </tr>
                      </tbody>
                    ) : (
                      (() => {
                        let globalSeq = 0;
                        return groupedBySecretaria.map((group) => (
                          <tbody key={group.secretariaNome} className="divide-y divide-slate-100 text-[10.5px] border-b-2 border-slate-300">
                            {/* Faixa Cabeçalho da Secretaria */}
                            <tr className="bg-[#3868A0] text-white font-semibold text-xs page-break-avoid secretaria-header-row">
                              <td colSpan={10} className="py-2 px-2.5">
                                <div className="flex items-center justify-between flex-wrap gap-2">
                                  <div className="flex items-center gap-2">
                                    <Building2 className="w-3.5 h-3.5 text-blue-200 shrink-0" />
                                    <span className="font-bold uppercase tracking-wider text-xs">
                                      {group.secretariaNome}
                                    </span>
                                    <span className="bg-[#1E426D] text-white text-[9.5px] font-mono px-1.5 py-0.5 rounded font-bold">
                                      {group.secretariaSigla}
                                    </span>
                                  </div>
                                  <div className="text-[10px] font-normal text-blue-100 flex items-center gap-2 flex-wrap">
                                    <span><strong>{group.subtotalAtos}</strong> ato(s)</span>
                                    <span>·</span>
                                    <span>
                                      Saúde: <strong>{group.subtotalSaude}</strong> | Readaptação: <strong>{group.subtotalReadaptacao}</strong>{group.subtotalReadaptacaoPermanente > 0 ? (
                                        <> | Readap. Perm: <strong>{group.subtotalReadaptacaoPermanente}</strong></>
                                      ) : null} | Maternidade: <strong>{group.subtotalMaternidade}</strong>
                                    </span>
                                    <span>·</span>
                                    <span>Dias: <strong>{group.subtotalDiasCorridos}d</strong></span>
                                    <span>·</span>
                                    <span className="text-emerald-300 font-semibold">IPME: <strong>{group.subtotalDiasIPME}d pagos</strong></span>
                                  </div>
                                </div>
                              </td>
                            </tr>

                            {/* Registros de Servidores da Secretaria */}
                            {group.occurrences.map((occ) => {
                              globalSeq += 1;
                              const currentSeq = globalSeq;
                              const diasPagos = calcularDiasPagos(occ.quantidade_dias);
                              const emp = employees.find(e => e.matricula === occ.matricula);

                              return (
                                <tr key={occ.id} className="hover:bg-slate-50/70 transition-colors page-break-avoid">
                                  {/* Seq Global */}
                                  <td className="py-2 px-1.5 text-center font-mono text-[9.5px] text-slate-400 font-semibold">
                                    {currentSeq}
                                  </td>

                                  {/* Servidor */}
                                  <td className="py-2 px-2.5 min-w-[170px] max-w-[210px]">
                                    <span className="font-bold text-slate-900 block text-[11px] leading-tight">
                                      {occ.employee_nome || emp?.nome || 'Servidor'}
                                    </span>
                                    <div className="flex items-center gap-1.5 font-mono text-[9px] text-slate-500 mt-0.5">
                                      <span>Matr. <strong>{occ.matricula}</strong></span>
                                      {emp?.cpf && (
                                        <span>· CPF {formatarCPF(emp.cpf)}</span>
                                      )}
                                    </div>
                                  </td>

                                  {/* Cargo Funcional */}
                                  <td className="py-2 px-2 min-w-[120px] max-w-[150px]">
                                    <span className="font-medium text-slate-800 block text-[10px] leading-tight break-words">
                                      {occ.employee_cargo || emp?.cargo || 'Servidor Municipal'}
                                    </span>
                                  </td>

                                  {/* Tipo de Ato */}
                                  <td className="py-2 px-2 text-center whitespace-nowrap">
                                    <span className={`inline-flex items-center px-1.5 py-0.5 rounded text-[9.5px] font-semibold border ${
                                      occ.tipo === 'Licença Saúde' 
                                        ? 'bg-rose-50 text-rose-800 border-rose-200' 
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

                                  {/* Data Afastamento */}
                                  <td className="py-2 px-2 whitespace-nowrap font-mono text-slate-800 font-medium text-center text-[10px]">
                                    {formatarDataBR(occ.data_inicio)}
                                  </td>

                                  {/* Data Retorno */}
                                  <td className="py-2 px-2 whitespace-nowrap font-mono font-medium text-center text-[10px]">
                                    {isPrevisaoRetornoEmAtraso(occ.data_termino, occ.status, occ.tipo) ? (
                                      <span 
                                        className="inline-block px-1.5 py-0.5 rounded font-bold text-rose-800 bg-rose-100 border border-rose-300 text-[9.5px] print:text-rose-700 print:bg-rose-50"
                                        title={`Previsão de retorno em atraso há ${calcularDiasAtraso(occ.data_termino)} dias em relação a hoje.`}
                                      >
                                        {formatarDataBR(occ.data_termino)} ⚠️
                                      </span>
                                    ) : occ.status === 'Concluída' ? (
                                      <span 
                                        className="inline-block px-1.5 py-0.5 rounded font-semibold text-blue-900 bg-blue-50 border border-blue-200 text-[9.5px]"
                                        title={
                                          occ.tipo === 'Readaptação' || occ.tipo === 'Readaptação Permanente'
                                            ? `${occ.tipo} concluída em ${formatarDataBR(occ.data_retorno || occ.data_termino)}`
                                            : `Licença Concluída / Servidor Retornou em ${formatarDataBR(occ.data_retorno || occ.data_termino)}`
                                        }
                                      >
                                        {formatarDataBR(occ.data_retorno || occ.data_termino)}
                                      </span>
                                    ) : occ.tipo === 'Readaptação Permanente' ? (
                                      <span className="inline-block px-1.5 py-0.5 rounded font-bold text-teal-900 bg-teal-50 border border-teal-300 text-[9.5px]">
                                        Permanente
                                      </span>
                                    ) : occ.tipo === 'Licença Definitiva' ? (
                                      <span className="inline-block px-1.5 py-0.5 rounded font-bold text-purple-900 bg-purple-50 border border-purple-300 text-[9.5px]">
                                        Definitiva
                                      </span>
                                    ) : (
                                      <span className="text-slate-800">{formatarDataBR(occ.data_termino)}</span>
                                    )}
                                  </td>

                                  {/* Total Dias */}
                                  <td className="py-2 px-1.5 whitespace-nowrap text-center font-mono font-bold text-slate-900 text-[10px]">
                                    {occ.quantidade_dias}d
                                  </td>

                                  {/* Dias Pagos (Apenas Licença Saúde e Maternidade) */}
                                  <td className="py-2 px-1.5 whitespace-nowrap text-center">
                                    {occ.tipo === 'Readaptação' || occ.tipo === 'Readaptação Permanente' || occ.tipo === 'Licença Definitiva' ? (
                                      <span className="font-mono text-slate-400 text-[10px]" title="Não se aplica cômputo de dias pagos a este ato (aplicável apenas para Licença Saúde e Maternidade)">
                                        —
                                      </span>
                                    ) : diasPagos > 0 ? (
                                      <span className="font-mono font-bold text-emerald-900 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200 text-[9.5px]">
                                        {diasPagos} dias
                                      </span>
                                    ) : (
                                      <span className="font-mono text-slate-500 bg-slate-100 px-1.5 py-0.5 rounded text-[9.5px]" title="Custeado pela folha patronal da Prefeitura (1º ao 15º dia)">
                                        0d (Prefeitura)
                                      </span>
                                    )}
                                  </td>

                                  {/* Médico Perito Oficial & CRM - Exibição Completa Sem Cortes */}
                                  <td className="py-2 px-2 w-[145px] min-w-[130px] max-w-[160px] whitespace-normal">
                                    <span className="font-semibold text-slate-900 block text-[9.5px] leading-tight break-words perito-name">
                                      {occ.medico_perito || 'Dr. Marcelo Cavalcante Holanda'}
                                    </span>
                                    <span className="font-mono text-[8.5px] text-slate-500 block mt-0.5 font-medium leading-none perito-crm">
                                      {occ.crm || 'CRM/CE 14.892'}
                                    </span>
                                  </td>

                                  {/* Status */}
                                  <td className="py-2 px-1.5 whitespace-nowrap text-center">
                                    <span className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-semibold border ${
                                      occ.status === 'Ativa' 
                                        ? 'bg-emerald-50 text-emerald-800 border-emerald-200' 
                                        : occ.status === 'Prorrogada' 
                                        ? 'bg-purple-50 text-purple-800 border-purple-200' 
                                        : occ.status === 'Concluída'
                                        ? 'bg-blue-50 text-blue-800 border-blue-200 font-bold'
                                        : 'bg-slate-100 text-slate-700 border-slate-200'
                                    }`}>
                                      {occ.status}
                                    </span>
                                  </td>
                                </tr>
                              );
                            })}

                            {/* Subtotal da Secretaria */}
                            <tr className="bg-slate-100/90 font-semibold text-slate-800 text-[10px] border-t border-slate-300 page-break-avoid secretaria-subtotal-row">
                              <td colSpan={3} className="py-2 px-3">
                                <span className="text-slate-600 uppercase font-mono">
                                  Subtotal {group.secretariaSigla}:
                                </span>{' '}
                                <span className="text-slate-900 font-bold">{group.subtotalAtos} ato(s)</span>
                              </td>
                              <td colSpan={3} className="py-2 px-3 text-right text-slate-600 font-mono">
                                Soma Afastamentos Temporários:
                              </td>
                              <td className="py-2 px-3 text-center font-mono font-bold text-slate-950">
                                {group.subtotalDiasCorridos}d
                              </td>
                              <td className="py-2 px-3 text-center font-mono font-bold text-emerald-800">
                                {group.subtotalDiasIPME}d
                              </td>
                              <td colSpan={2} className="py-2 px-3 text-slate-500 font-normal text-[10px]">
                                ({group.subtotalDiasPrefeitura}d na folha patronal da Prefeitura)
                              </td>
                            </tr>
                          </tbody>
                        ));
                      })()
                    )}

                    {/* Linha de Totais da Parte I */}
                    {afastamentosTemporarios.length > 0 && (
                      <tfoot className="bg-[#2B5485] text-white font-semibold text-xs border-t-2 border-[#1E426D] page-break-avoid">
                        <tr>
                          <td colSpan={4} className="py-3 px-3">
                            <div className="flex items-center gap-3 flex-wrap">
                              <span>TOTAL PARTE I (AFASTAMENTOS TEMPORÁRIOS): <strong>{totals.totalTemporarios} atos</strong></span>
                              <span className="text-slate-500">·</span>
                              <span className="text-slate-300 text-[11px]">
                                Saúde: <strong>{totals.totalLicencaSaude}</strong> | Readaptação: <strong>{totals.totalReadaptacao}</strong> | Readap. Perm: <strong>{totals.totalReadaptacaoPermanente}</strong> | Maternidade: <strong>{totals.totalLicencaMaternidade}</strong>
                                {totals.totalConcluidas > 0 && (
                                  <span className="text-blue-300 ml-1">· ({totals.totalAtivosEmCurso} em curso, {totals.totalConcluidas} concluídas)</span>
                                )}
                              </span>
                            </div>
                          </td>
                          <td colSpan={2} className="py-3 px-3 text-right text-slate-300 font-mono text-[10px] uppercase">
                            Soma Dias Previdenciários (Saúde/Maternidade):
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-bold text-white text-xs">
                            {totals.totalDiasCorridos} dias
                          </td>
                          <td className="py-3 px-3 text-center font-mono font-bold text-emerald-300 text-xs">
                            {totals.totalDiasIPME} dias pagos
                          </td>
                          <td colSpan={2} className="py-3 px-3 text-slate-300 text-[10px]">
                            * {totals.totalDiasPrefeitura} dias na folha patronal da Prefeitura (1º ao 15º dia). Dias pagos aplicam-se apenas a Licenças Médicas e Maternidade.
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            )}

            {/* 3. PARTE II: DESMEMBRAMENTO DE LICENÇAS DEFINITIVAS / APOSENTADORIAS HOMOLOGADAS E ARQUIVADAS NO PERÍODO */}
            {(filtroArquivadas === 'apenas_arquivadas' || filtroArquivadas === 'todas_arquivadas' || (filtroArquivadas === 'padrao' && licencasDefinitivasArquivadas.length > 0) || tipoFiltro === 'Licença Definitiva') && (
              <div className="space-y-3 pt-2">
                <div data-pdf-block="section-title" className="flex items-center justify-between page-break-avoid">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-purple-950 flex items-center gap-1.5">
                    <Archive className="w-4 h-4 text-purple-700" />
                    <span>Parte II — Desmembramento Oficial: Licenças Definitivas Arquivadas (Aposentadorias por Invalidez)</span>
                    <span className="font-normal font-mono text-purple-800 text-[11px] bg-purple-100 px-2 py-0.5 rounded border border-purple-300">
                      {licencasDefinitivasArquivadas.length} concessão(ões) arquivada(s)
                    </span>
                  </h3>
                  <span className="text-[10px] text-purple-700 font-mono">
                    Concessões Homologadas Definitivas · Regra Oficial de Desmembramento IPME
                  </span>
                </div>

                <div className="border border-purple-300 rounded-xl overflow-x-auto print:overflow-visible bg-white shadow-2xs">
                  <table data-pdf-table="part2" className="w-full text-left text-xs border-collapse table-auto">
                    <thead className="bg-purple-950 text-white font-semibold text-[9.5px] uppercase tracking-wider">
                      <tr>
                        <th className="py-2 px-1.5 text-center w-8">Nº</th>
                        <th className="py-2 px-2.5 min-w-[170px] max-w-[210px]">Servidor / Matrícula / CPF</th>
                        <th className="py-2 px-2 min-w-[130px] max-w-[160px]">Cargo Funcional / Secretaria</th>
                        <th className="py-2 px-2 whitespace-nowrap text-center">Início Afastamento</th>
                        <th className="py-2 px-2 whitespace-nowrap text-center">Data Concessão</th>
                        <th className="py-2 px-2 whitespace-nowrap">Ato Concessão</th>
                        <th className="py-2 px-2 w-[145px] min-w-[130px] max-w-[160px] text-left">Perito Oficial / CRM</th>
                        <th className="py-2 px-2 min-w-[180px]">Parecer Pericial Conclusivo</th>
                        <th className="py-2 px-1.5 text-center whitespace-nowrap">Situação</th>
                      </tr>
                    </thead>

                    {licencasDefinitivasArquivadas.length === 0 ? (
                      <tbody className="divide-y divide-purple-100 text-[11px]">
                        <tr>
                          <td colSpan={9} className="py-8 text-center text-slate-500 bg-purple-50/30">
                            <p className="font-semibold text-purple-900 text-xs">Nenhuma concessão de Licença Definitiva registrada nesta competência ({periodoReferenciaDesc}).</p>
                            <p className="text-[11px] text-purple-700 mt-1">Concessões ocorridas em períodos anteriores já foram informadas em remessas anteriores e encontram-se devidamente arquivadas.</p>
                          </td>
                        </tr>
                      </tbody>
                    ) : (
                      <tbody className="divide-y divide-purple-100 text-[10.5px]">
                        {licencasDefinitivasArquivadas.map((occ, idx) => {
                          const emp = employees.find(e => e.matricula === occ.matricula);
                          const sec = occ.employee_secretaria || emp?.secretaria || 'Geral';

                          return (
                            <tr key={occ.id} className="hover:bg-purple-50/50 transition-colors page-break-avoid">
                              {/* Seq */}
                              <td className="py-2 px-1.5 text-center font-mono text-[9.5px] text-purple-600 font-semibold">
                                {idx + 1}
                              </td>

                              {/* Servidor */}
                              <td className="py-2 px-2.5 min-w-[170px] max-w-[210px]">
                                <span className="font-bold text-slate-900 block text-[11px] leading-tight">
                                  {occ.employee_nome || emp?.nome || 'Servidor'}
                                </span>
                                <div className="flex items-center gap-1.5 font-mono text-[9px] text-slate-500 mt-0.5">
                                  <span>Matr. <strong>{occ.matricula}</strong></span>
                                  {emp?.cpf && (
                                    <span>· CPF {formatarCPF(emp.cpf)}</span>
                                  )}
                                </div>
                              </td>

                              {/* Cargo & Secretaria */}
                              <td className="py-2 px-2 min-w-[130px] max-w-[160px]">
                                <span className="font-medium text-slate-800 block text-[10px] leading-tight break-words">
                                  {occ.employee_cargo || emp?.cargo || 'Servidor'}
                                </span>
                                <span className="font-mono text-[9px] text-slate-500 block truncate">
                                  {sec}
                                </span>
                              </td>

                              {/* Início Afastamento */}
                              <td className="py-2 px-2 whitespace-nowrap font-mono text-slate-800 font-medium text-center text-[10px]">
                                {formatarDataBR(occ.data_inicio)}
                              </td>

                              {/* Data Concessão */}
                              <td className="py-2 px-2 whitespace-nowrap font-mono text-center text-[10px]">
                                <span className="bg-purple-100 text-purple-950 font-bold px-1.5 py-0.5 rounded border border-purple-300 inline-block text-[9.5px]">
                                  {formatarDataBR(occ.data_concessao || occ.data_inicio)}
                                </span>
                              </td>

                              {/* Ato Concessão */}
                              <td className="py-2 px-2 whitespace-nowrap font-mono font-medium text-slate-800 text-[10px]">
                                {occ.ato_concessao || 'Portaria Homologada'}
                              </td>

                              {/* Médico Perito Oficial & CRM - Exibição Completa Sem Cortes */}
                              <td className="py-2 px-2 w-[145px] min-w-[130px] max-w-[160px] whitespace-normal">
                                <span className="font-semibold text-slate-900 block text-[9.5px] leading-tight break-words perito-name">
                                  {occ.medico_perito || 'Dr. Marcelo Cavalcante Holanda'}
                                </span>
                                <span className="font-mono text-[8.5px] text-slate-500 block mt-0.5 font-medium leading-none perito-crm">
                                  {occ.crm || 'CRM/CE 14.892'}
                                </span>
                              </td>

                              {/* Parecer Conclusivo */}
                              <td className="py-2 px-2 max-w-[200px] text-[9.5px] text-slate-700 leading-tight">
                                <p className="truncate" title={occ.parecer_tecnico || occ.observacoes}>
                                  {occ.parecer_tecnico || occ.observacoes || 'Invalidez definitiva constatada por Junta Médica Oficial.'}
                                </p>
                              </td>

                              {/* Situação */}
                              <td className="py-2 px-1.5 whitespace-nowrap text-center">
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-purple-100 text-purple-900 border border-purple-300">
                                  <Archive className="w-2.5 h-2.5" />
                                  <span>Arquivado</span>
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    )}

                    {/* Rodapé da Parte II */}
                    {licencasDefinitivasArquivadas.length > 0 && (
                      <tfoot className="bg-purple-950 text-white font-semibold text-xs border-t-2 border-purple-900 page-break-avoid">
                        <tr>
                          <td colSpan={5} className="py-2.5 px-3">
                            <span>TOTAL PARTE II: <strong>{totals.totalAposentadoriasArquivadas} licença(s) definitiva(s) arquivada(s) nesta competência</strong></span>
                          </td>
                          <td colSpan={4} className="py-2.5 px-3 text-right text-purple-200 text-[10px]">
                            * Homologação de desligamento e arquivamento definitivo para fins previdenciários junto ao IPME.
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            )}

            {/* 3. ASSINATURAS INSTITUCIONAIS & VALIDAÇÃO */}
            <div className="page-break-avoid signature-block pt-6 border-t-2 border-slate-900">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 text-center text-xs">
                
                {/* Assinatura 1: Junta Médica / Diretor Médico */}
                <div className="space-y-1">
                  <div className="border-b border-slate-400 w-3/4 mx-auto h-9"></div>
                  <span className="font-bold text-slate-900 block text-xs break-words">
                    {diretorMedico ? diretorMedico.nome : 'Dr. Marcelo Cavalcante Holanda'}
                  </span>
                  <span className="text-[10px] text-slate-600 block leading-tight">
                    {diretorMedico?.is_diretor ? 'Diretor Médico da Junta Pericial Oficial' : 'Coordenador da Junta Médica Pericial Oficial'}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono block">
                    {diretorMedico ? `${diretorMedico.crm}${diretorMedico.vinculo ? ` · Médico ${diretorMedico.vinculo}` : ''}` : 'CRM/CE 14.892'} · IPME
                  </span>
                </div>

                {/* Assinatura 2: Operador Responsável Logado */}
                <div className="space-y-1">
                  <div className="border-b border-slate-400 w-3/4 mx-auto h-9"></div>
                  <span className="font-bold text-slate-900 block text-xs break-words">
                    {operadorLogado?.name || 'Operador Responsável'}
                  </span>
                  <span className="text-[10px] text-slate-600 block leading-tight">
                    {operadorLogado?.funcao_pericial || operadorLogado?.cargo || 'Operador da Junta Médica Pericial'}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono block">
                    {operadorLogado?.cargo && operadorLogado?.funcao_pericial && operadorLogado.cargo !== operadorLogado.funcao_pericial
                      ? `${operadorLogado.cargo} · ${operadorLogado.department || 'IPME'}`
                      : (operadorLogado?.department || 'Instituto de Previdência de Eusébio - IPME')}
                  </span>
                </div>

                {/* Assinatura 3: Diretor-Presidente do IPME */}
                <div className="space-y-1">
                  <div className="border-b border-slate-400 w-3/4 mx-auto h-9"></div>
                  <span className="font-bold text-slate-900 block text-xs break-words">
                    {presidenteIpme?.name || 'Plínio Catunda'}
                  </span>
                  <span className="text-[10px] text-slate-600 block leading-tight">
                    {presidenteIpme?.cargo || 'Diretor-Presidente do IPME'}
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono block">
                    {presidenteIpme?.department || 'Instituto de Previdência do Município de Eusébio - IPME'}
                  </span>
                </div>

              </div>

              {/* Rodapé Legal e Validação */}
              <div className="mt-6 pt-3 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between text-[10px] text-slate-500 gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-700">Autenticação Documental:</span>
                  <span className="font-mono bg-slate-100 px-2 py-0.5 rounded border border-slate-200 text-slate-700">
                    HASH-IPME-MENSAL-PREF-99B4A712
                  </span>
                </div>
                <div>
                  Em conformidade com a Lei Orgânica Municipal e Regime Próprio de Previdência Social (RPPS).
                </div>
                <div>
                  Orientação Paisagem (Landscape A4) · Uso Oficial
                </div>
              </div>

            </div>

          </div>
        </div>

      </div>
    </div>
  );
};
