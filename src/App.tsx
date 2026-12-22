import React, { useState, useEffect, useCallback } from 'react';
import { 
  Employee, 
  Occurrence, 
  AuditLog, 
  AppUser, 
  DashboardMetrics,
  Secretaria,
  Doctor,
  AgendamentoPericia,
  TenantInfo
} from './types/index.ts';
import { api } from './services/api.ts';
import { firestoreService } from './services/firestore.ts';
import { formatarDataBR } from './utils/validation.ts';
import { Header } from './components/Header.tsx';
import { DashboardView } from './components/DashboardView.tsx';
import { EmployeesView } from './components/EmployeesView.tsx';
import { SecretariasView } from './components/SecretariasView.tsx';
import { DoctorsView } from './components/DoctorsView.tsx';
import { AgendamentosView } from './components/AgendamentosView.tsx';
import { OccurrencesView } from './components/OccurrencesView.tsx';
import { AuditTrailView } from './components/AuditTrailView.tsx';
import { UsersView } from './components/UsersView.tsx';
import { EmployeeModal } from './components/EmployeeModal.tsx';
import { EmployeeDetailModal } from './components/EmployeeDetailModal.tsx';
import { ProrrogacoesHistoryModal } from './components/ProrrogacoesHistoryModal.tsx';
import { SecretariaModal } from './components/SecretariaModal.tsx';
import { DoctorModal } from './components/DoctorModal.tsx';
import { AgendamentoModal } from './components/AgendamentoModal.tsx';
import { OccurrenceModal } from './components/OccurrenceModal.tsx';
import { 
  ProrrogarModal, 
  ConcluirModal, 
  CancelarModal,
  ConverterDefinitivaModal,
  ConverterPermanenteModal,
  RetornoTrabalhoModal
} from './components/OccurrenceActionsModal.tsx';
import { PrintCertificateModal } from './components/PrintCertificateModal.tsx';
import { ExecutiveReportLandscapeModal } from './components/ExecutiveReportLandscapeModal.tsx';
import { ImportCsvModal } from './components/ImportCsvModal.tsx';
import { LoginModal } from './components/LoginModal.tsx';
import { LoginScreen } from './components/LoginScreen.tsx';
import { ChangePasswordModal } from './components/ChangePasswordModal.tsx';
import { CloudDatabaseModal } from './components/CloudDatabaseModal.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { useAppTheme } from './context/ThemeContext.tsx';
import { CheckCircle2, AlertCircle, Info, X, Cloud, CloudUpload, MapPin, Phone } from 'lucide-react';

interface ToastNotification {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export default function App() {
  const { themeConfig } = useAppTheme();
  const [currentUser, setCurrentUser] = useState<AppUser | null>(() => api.initUser());
  const [currentTenantId, setCurrentTenantId] = useState<string>(() => api.getActiveTenantId());
  const [currentTenant, setCurrentTenant] = useState<TenantInfo | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [changePasswordModalOpen, setChangePasswordModalOpen] = useState(false);
  const [cloudDatabaseModalOpen, setCloudDatabaseModalOpen] = useState(false);
  const [cloudOccurrencesCount, setCloudOccurrencesCount] = useState<number | null>(null);
  const [cloudSyncBannerDismissed, setCloudSyncBannerDismissed] = useState(false);
  const [activeTab, setActiveTab] = useState<'dashboard' | 'employees' | 'secretarias' | 'doctors' | 'agendamentos' | 'occurrences' | 'audit' | 'users'>('dashboard');


  // Core Data States
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [secretarias, setSecretarias] = useState<Secretaria[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [agendamentos, setAgendamentos] = useState<AgendamentoPericia[]>([]);
  const [occurrences, setOccurrences] = useState<Occurrence[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);

  // Modal States
  const [employeeModalOpen, setEmployeeModalOpen] = useState(false);
  const [selectedEmployeeForEdit, setSelectedEmployeeForEdit] = useState<Employee | null>(null);

  const [secretariaModalOpen, setSecretariaModalOpen] = useState(false);
  const [selectedSecretariaForEdit, setSelectedSecretariaForEdit] = useState<Secretaria | null>(null);
  const [initialSecretariaFilterForEmployees, setInitialSecretariaFilterForEmployees] = useState<string | undefined>(undefined);
  const [initialStatusFilterForEmployees, setInitialStatusFilterForEmployees] = useState<string | undefined>(undefined);
  const [initialTipoFilterForOccurrences, setInitialTipoFilterForOccurrences] = useState<string | undefined>(undefined);
  const [initialStatusFilterForOccurrences, setInitialStatusFilterForOccurrences] = useState<string | undefined>(undefined);
  const [initialSearchTermForOccurrences, setInitialSearchTermForOccurrences] = useState<string | undefined>(undefined);
  const [initialDateFilterForAgendamentos, setInitialDateFilterForAgendamentos] = useState<string | undefined>(undefined);

  const handleNavigateFromDashboard = (
    tab: 'dashboard' | 'employees' | 'secretarias' | 'doctors' | 'agendamentos' | 'occurrences' | 'audit' | 'users',
    filter?: {
      tipo?: string;
      status?: string;
      secretaria?: string;
      employeeStatus?: string;
      search?: string;
      agendamentoDate?: string;
    }
  ) => {
    if (tab === 'occurrences') {
      setInitialTipoFilterForOccurrences(filter?.tipo ?? 'ALL');
      setInitialStatusFilterForOccurrences(filter?.status ?? 'ALL');
      setInitialSearchTermForOccurrences(filter?.search ?? '');
    } else if (tab === 'employees') {
      if (filter?.secretaria !== undefined) {
        setInitialSecretariaFilterForEmployees(filter.secretaria);
      }
      if (filter?.employeeStatus !== undefined) {
        setInitialStatusFilterForEmployees(filter.employeeStatus);
      }
    } else if (tab === 'agendamentos') {
      setInitialDateFilterForAgendamentos(filter?.agendamentoDate ?? '');
    }
    setActiveTab(tab);
  };

  const [doctorModalOpen, setDoctorModalOpen] = useState(false);
  const [selectedDoctorForEdit, setSelectedDoctorForEdit] = useState<Doctor | null>(null);

  const [agendamentoModalOpen, setAgendamentoModalOpen] = useState(false);
  const [selectedAgendamentoForEdit, setSelectedAgendamentoForEdit] = useState<AgendamentoPericia | null>(null);

  const [employeeDetailModalOpen, setEmployeeDetailModalOpen] = useState(false);
  const [selectedEmployeeForDetail, setSelectedEmployeeForDetail] = useState<(Employee & { history?: Occurrence[] }) | null>(null);

  const [occurrenceModalOpen, setOccurrenceModalOpen] = useState(false);
  const [selectedOccurrenceForEdit, setSelectedOccurrenceForEdit] = useState<Occurrence | null>(null);
  const [preselectedMatriculaForOcc, setPreselectedMatriculaForOcc] = useState<string | undefined>(undefined);

  const [prorrogarModalOpen, setProrrogarModalOpen] = useState(false);
  const [concluirModalOpen, setConcluirModalOpen] = useState(false);
  const [cancelarModalOpen, setCancelarModalOpen] = useState(false);
  const [converterDefinitivaModalOpen, setConverterDefinitivaModalOpen] = useState(false);
  const [converterPermanenteModalOpen, setConverterPermanenteModalOpen] = useState(false);
  const [targetOccurrence, setTargetOccurrence] = useState<Occurrence | null>(null);
  const [occurrenceToConvert, setOccurrenceToConvert] = useState<Occurrence | null>(null);
  const [occurrenceToConvertPermanente, setOccurrenceToConvertPermanente] = useState<Occurrence | null>(null);
  const [occurrenceToRetornar, setOccurrenceToRetornar] = useState<Occurrence | null>(null);
  const [historyModalOccurrence, setHistoryModalOccurrence] = useState<Occurrence | null>(null);

  const [printModalOpen, setPrintModalOpen] = useState(false);
  const [printOccurrence, setPrintOccurrence] = useState<Occurrence | null>(null);

  const [executiveReportModalOpen, setExecutiveReportModalOpen] = useState(false);
  const [importCsvModalOpen, setImportCsvModalOpen] = useState(false);

  const [loginModalOpen, setLoginModalOpen] = useState(false);

  // Toasts
  const [toasts, setToasts] = useState<ToastNotification[]>([]);

  const addToast = (type: 'success' | 'error' | 'info', message: string) => {
    const id = `toast_${Date.now()}_${Math.random()}`;
    setToasts(prev => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts(prev => prev.filter(t => t.id !== id));
    }, 4500);
  };

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  // Data Loading
  const loadAllData = useCallback(async () => {
    try {
      setLoading(true);
      const [m, emps, secs, docs, ags, occs, logs, usrs] = await Promise.all([
        api.getStats(),
        api.getEmployees(),
        api.getSecretarias(),
        api.getDoctors(),
        api.getAgendamentos(),
        api.getOccurrences(),
        api.getAuditLogs(),
        api.getUsers(),
      ]);
      setMetrics(m);
      setEmployees(emps);
      setSecretarias(secs);
      setDoctors(docs);
      setAgendamentos(ags);
      setOccurrences(occs);
      setAuditLogs(logs);
      setUsers(usrs);

      // Verifica status de sincronização da nuvem Firestore
      api.getCloudSummary().then(sum => {
        if (sum.connected) {
          setCloudOccurrencesCount(sum.occurrencesCount);
        }
      }).catch(() => {});
    } catch (error) {
      console.error('Failed to load data:', error);
      addToast('error', 'Erro ao carregar dados do servidor IPME.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const user = api.initUser();
    setCurrentUser(user);
    if (user) {
      loadAllData();
      api.getUsers().catch(() => {});
    }
  }, [loadAllData]);

  // Sincroniza reload quando o cliente/ambiente for alternado ou editado
  useEffect(() => {
    let isMounted = true;
    api.getCurrentTenant().then(t => {
      if (isMounted && t) setCurrentTenant(t);
    }).catch(() => {});

    const handleTenantEvent = (e: any) => {
      const tid = e?.detail?.tenantId || api.getActiveTenantId();
      setCurrentTenantId(tid);
      api.getCurrentTenant().then(t => {
        if (isMounted && t) setCurrentTenant(t);
      }).catch(() => {});
      loadAllData();
    };
    const handleTenantUpdated = (e: Event) => {
      const customEvent = e as CustomEvent<{ tenant?: TenantInfo }>;
      const updated = customEvent.detail?.tenant;
      if (updated && updated.id === api.getActiveTenantId()) {
        setCurrentTenant(updated);
      }
    };
    window.addEventListener('ipme_tenant_changed', handleTenantEvent);
    window.addEventListener('ipme_tenant_updated', handleTenantUpdated);
    return () => {
      isMounted = false;
      window.removeEventListener('ipme_tenant_changed', handleTenantEvent);
      window.removeEventListener('ipme_tenant_updated', handleTenantUpdated);
    };
  }, [loadAllData]);

  const handleTenantChanged = async (tenantId: string) => {
    api.setActiveTenantId(tenantId);
    setCurrentTenantId(tenantId);
    addToast('info', `Ambiente alterado para ${tenantId === 'studio_sandbox' ? 'Sandbox de Testes (Studio)' : tenantId === 'ipme_eusebio' ? 'IPME Eusébio (Produção Oficial)' : tenantId}. Dados 100% isolados.`);
  };


  // Auth & User switching
  const handleSwitchUser = (user: AppUser) => {
    api.setCurrentUser(user);
    setCurrentUser(user);
    addToast('info', `Perfil ativo alterado para ${user.name} (${user.role.toUpperCase()})`);
    loadAllData();
  };

  const handleLogin = async (email: string, name?: string, provider: 'google' | 'corporate' = 'corporate', password?: string, tenantId?: string) => {
    try {
      setAuthLoading(true);
      const user = await api.login(email, name, provider, password, tenantId);
      const isMaster = user.email.toLowerCase() === 'pliniocatunda@gmail.com' || Boolean(user.is_master_admin);
      let targetTenant = tenantId || api.getActiveTenantId();
      if (!isMaster && user.tenant_id) {
        targetTenant = user.tenant_id;
      }
      if (targetTenant) {
        api.setActiveTenantId(targetTenant);
        setCurrentTenantId(targetTenant);
      }
      setCurrentUser(user);
      addToast('success', `Bem-vindo(a), ${user.name}!`);
      await loadAllData();
      if (user.must_change_password) {
        setChangePasswordModalOpen(true);
      }
    } catch (err) {
      addToast('error', (err as Error).message || 'Falha ao autenticar.');
      throw err;
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = () => {
    api.logout();
    setCurrentUser(null);
    setMetrics(null);
    setEmployees([]);
    setSecretarias([]);
    setDoctors([]);
    setOccurrences([]);
    setAuditLogs([]);
    setUsers([]);
    setActiveTab('dashboard');
    setLoginModalOpen(false);
    addToast('info', 'Sessão encerrada com sucesso. Faça login para acessar o sistema.');
  };

  const handleSavePassword = async (currentPass: string, newPass: string) => {
    if (!currentUser) return;
    try {
      const updated = await api.changePassword(currentUser.email, currentPass, newPass);
      setCurrentUser(updated);
      addToast('success', 'Sua senha de acesso foi alterada com sucesso!');
      await loadAllData();
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao alterar senha.');
      throw err;
    }
  };

  // Employee Handlers
  const handleOpenNewEmployee = () => {
    setSelectedEmployeeForEdit(null);
    setEmployeeModalOpen(true);
  };

  const handleOpenEditEmployee = (emp?: Employee) => {
    setSelectedEmployeeForEdit(emp || null);
    setEmployeeModalOpen(true);
  };

  const handleSaveEmployee = async (empData: Partial<Employee>) => {
    try {
      if (selectedEmployeeForEdit) {
        await api.updateEmployee(selectedEmployeeForEdit.matricula, empData);
        addToast('success', `Cadastro de ${empData.nome} atualizado com sucesso.`);
      } else {
        await api.createEmployee(empData);
        addToast('success', `Servidor ${empData.nome} (${empData.matricula}) cadastrado com sucesso.`);
      }
      loadAllData();
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao salvar servidor.');
      throw err;
    }
  };

  const handleDeleteEmployee = async (matricula: string) => {
    try {
      await api.deleteEmployee(matricula);
      addToast('success', `Servidor ${matricula} excluído com sucesso.`);
      loadAllData();
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao excluir servidor.');
    }
  };

  const handleViewEmployeeDetail = async (emp: Employee) => {
    try {
      const full = await api.getEmployee(emp.matricula);
      setSelectedEmployeeForDetail(full);
      setEmployeeDetailModalOpen(true);
    } catch {
      setSelectedEmployeeForDetail({ ...emp, history: occurrences.filter(o => o.matricula === emp.matricula) });
      setEmployeeDetailModalOpen(true);
    }
  };

  const handleViewEmployeeDetailByMatricula = async (matricula: string) => {
    try {
      const full = await api.getEmployee(matricula);
      setSelectedEmployeeForDetail(full);
      setEmployeeDetailModalOpen(true);
    } catch (err) {
      addToast('error', 'Servidor não encontrado.');
    }
  };

  // Secretaria Handlers
  const handleOpenNewSecretaria = () => {
    setSelectedSecretariaForEdit(null);
    setSecretariaModalOpen(true);
  };

  const handleEditSecretaria = (sec: Secretaria) => {
    setSelectedSecretariaForEdit(sec);
    setSecretariaModalOpen(true);
  };

  const handleSaveSecretaria = async (secData: Partial<Secretaria>) => {
    try {
      if (selectedSecretariaForEdit) {
        await api.updateSecretaria(selectedSecretariaForEdit.id, secData);
        addToast('success', `Secretaria ${secData.sigla} (${secData.nome}) atualizada com sucesso.`);
      } else {
        const created = await api.createSecretaria(secData);
        addToast('success', `Secretaria ${created.sigla} (${created.nome}) cadastrada com sucesso.`);
      }
      loadAllData();
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao salvar secretaria.');
      throw err;
    }
  };

  const handleDeleteSecretaria = async (id: string) => {
    try {
      await api.deleteSecretaria(id);
      addToast('success', 'Secretaria excluída com sucesso.');
      loadAllData();
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao excluir secretaria.');
      throw err;
    }
  };

  const handleToggleStatusSecretaria = async (sec: Secretaria) => {
    try {
      await api.updateSecretaria(sec.id, { ativa: !sec.ativa });
      addToast('info', `Status da Secretaria ${sec.sigla} alterado para ${!sec.ativa ? 'Ativa' : 'Inativa'}.`);
      loadAllData();
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao alterar status da secretaria.');
    }
  };

  const handleFilterEmployeesBySecretaria = (secName: string) => {
    setInitialSecretariaFilterForEmployees(secName);
    setActiveTab('employees');
  };

  // Doctor Handlers
  const handleOpenNewDoctor = () => {
    setSelectedDoctorForEdit(null);
    setDoctorModalOpen(true);
  };

  const handleOpenEditDoctor = (doc: Doctor) => {
    setSelectedDoctorForEdit(doc);
    setDoctorModalOpen(true);
  };

  const handleSaveDoctor = async (docData: Partial<Doctor>) => {
    try {
      if (selectedDoctorForEdit) {
        await api.updateDoctor(selectedDoctorForEdit.id, docData);
        addToast('success', `Cadastro do Dr(a). ${docData.nome} atualizado com sucesso.`);
      } else {
        const created = await api.createDoctor(docData);
        addToast('success', `Médico ${created.nome} (${created.crm}) cadastrado com sucesso.`);
      }
      loadAllData();
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao salvar médico.');
      throw err;
    }
  };

  const handleDeleteDoctor = async (id: string) => {
    try {
      await api.deleteDoctor(id);
      addToast('success', 'Médico excluído com sucesso.');
      await loadAllData();
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao excluir médico.');
      throw err;
    }
  };

  const handleToggleStatusDoctor = async (id: string) => {
    try {
      const updated = await api.toggleDoctorStatus(id);
      addToast('info', `Status do Dr(a). ${updated.nome} alterado para ${updated.ativo ? 'Ativo' : 'Inativo'}.`);
      await loadAllData();
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao alterar status do médico.');
      throw err;
    }
  };

  const handleSetDiretorDoctor = async (id: string) => {
    try {
      const updated = await api.setDoctorDiretor(id);
      addToast('success', `${updated.nome} definido como Médico Diretor da Junta Pericial Oficial.`);
      await loadAllData();
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao definir médico diretor.');
      throw err;
    }
  };

  // Agendamento de Perícia Handlers
  const handleOpenNewAgendamento = () => {
    setSelectedAgendamentoForEdit(null);
    setAgendamentoModalOpen(true);
  };

  const handleOpenEditAgendamento = (ag: AgendamentoPericia) => {
    setSelectedAgendamentoForEdit(ag);
    setAgendamentoModalOpen(true);
  };

  const handleSaveAgendamento = async (agData: Partial<AgendamentoPericia>) => {
    try {
      if (selectedAgendamentoForEdit) {
        await api.updateAgendamento(selectedAgendamentoForEdit.id, agData);
        addToast('success', `Agendamento de ${agData.nome} atualizado com sucesso.`);
      } else {
        const created = await api.createAgendamento(agData);
        addToast('success', `Agendamento de ${created.nome} cadastrado com sucesso.`);
      }
      await loadAllData();
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao salvar agendamento.');
      throw err;
    }
  };

  const handleDeleteAgendamento = async (id: string) => {
    try {
      await api.deleteAgendamento(id);
      addToast('success', 'Agendamento excluído com sucesso.');
      await loadAllData();
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao excluir agendamento.');
      throw err;
    }
  };

  // Occurrence Handlers
  const handleOpenNewOccurrence = (preselectedMatricula?: string) => {
    setSelectedOccurrenceForEdit(null);
    setPreselectedMatriculaForOcc(preselectedMatricula);
    setOccurrenceModalOpen(true);
  };

  const handleOpenEditOccurrence = (occ: Occurrence) => {
    setSelectedOccurrenceForEdit(occ);
    setOccurrenceModalOpen(true);
  };

  const handleSaveOccurrence = async (occData: Partial<Occurrence>) => {
    try {
      if (selectedOccurrenceForEdit) {
        await api.updateOccurrence(selectedOccurrenceForEdit.id, occData);
        addToast('success', `Registro ${selectedOccurrenceForEdit.id} atualizado com sucesso.`);
      } else {
        const created = await api.createOccurrence(occData);
        addToast('success', `Ocorrência ${created.id} (${created.tipo}) homologada com sucesso.`);
      }
      loadAllData();
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao salvar ocorrência.');
      throw err;
    }
  };

  const handleDeleteOccurrence = async (id: string) => {
    try {
      await api.deleteOccurrence(id);
      addToast('success', `Ocorrência ${id} excluída permanentemente.`);
      loadAllData();
      if (selectedEmployeeForDetail) {
        // Refresh details for modal if open
        const updated = await api.getEmployeeByMatricula(selectedEmployeeForDetail.matricula);
        setSelectedEmployeeForDetail(updated);
      }
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao excluir ocorrência.');
    }
  };

  const handleClearAllOccurrences = async () => {
    try {
      const res = await api.clearOccurrences();
      addToast('success', `${res.deletedOccurrences} ocorrência(s) excluída(s). Todos os servidores foram mantidos e estão no status Ativo.`);
      loadAllData();
      if (selectedEmployeeForDetail) {
        setSelectedEmployeeForDetail(prev => prev ? { ...prev, status: 'Ativo', history: [] } : null);
      }
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao limpar licenças.');
    }
  };

  const handleOpenProrrogar = (occ: Occurrence) => {
    setTargetOccurrence(occ);
    setProrrogarModalOpen(true);
  };

  const handleConfirmProrrogar = async (data: { novaDataTermino: string; motivo: string; medico?: string; crm?: string }) => {
    if (!targetOccurrence) return;
    try {
      await api.prorrogarOccurrence(targetOccurrence.id, data);
      addToast('success', `Afastamento ${targetOccurrence.id} prorrogado até ${data.novaDataTermino}.`);
      loadAllData();
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao prorrogar afastamento.');
      throw err;
    }
  };

  const handleOpenConcluir = (occ: Occurrence) => {
    setTargetOccurrence(occ);
    setConcluirModalOpen(true);
  };

  const handleConfirmConcluir = async (parecerFinal: string, dataConcessao?: string, atoConcessao?: string, dataConclusao?: string) => {
    if (!targetOccurrence) return;
    try {
      await api.concluirOccurrence(targetOccurrence.id, parecerFinal, dataConcessao, atoConcessao, dataConclusao);
      if (targetOccurrence.tipo === 'Licença Definitiva') {
        addToast('success', `Aposentadoria homologada com sucesso! Ocorrência Nº ${targetOccurrence.id} arquivada e servidor classificado como Aposentado.`);
      } else if ((targetOccurrence.tipo === 'Readaptação' || targetOccurrence.tipo === 'Readaptação Permanente') && dataConclusao) {
        addToast('success', `${targetOccurrence.tipo} concluída em ${formatarDataBR(dataConclusao)}. Servidor ${targetOccurrence.employee_nome} restaurado para status Ativo.`);
      } else {
        addToast('success', `Perícia concluída. Servidor ${targetOccurrence.employee_nome} restaurado para status Ativo.`);
      }
      await loadAllData();
      if (selectedEmployeeForDetail) {
        const empOccurrences = await api.getOccurrences(selectedEmployeeForDetail.matricula);
        const updatedEmp = await api.getEmployeeByMatricula(selectedEmployeeForDetail.matricula);
        setSelectedEmployeeForDetail(prev => prev ? { ...prev, status: updatedEmp?.status || prev.status, history: empOccurrences } : null);
      }
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao concluir perícia.');
      throw err;
    }
  };

  const handleOpenRetornoTrabalho = (occ: Occurrence) => {
    setOccurrenceToRetornar(occ);
  };

  const handleConfirmRetornoTrabalho = async (data: {
    dataRetorno: string;
    motivoRetorno: string;
    medico?: string;
    crm?: string;
    atoReversao?: string;
  }) => {
    if (!occurrenceToRetornar) return;
    try {
      const updated = await api.retornarTrabalhoOccurrence(occurrenceToRetornar.id, data);
      addToast('success', `Reversão homologada com sucesso! Servidor ${updated.employee_nome} retornou às atividades funcionais (Status: Ativo).`);
      await loadAllData();
      if (selectedEmployeeForDetail) {
        const empOccurrences = await api.getOccurrences(selectedEmployeeForDetail.matricula);
        const updatedEmp = await api.getEmployeeByMatricula(selectedEmployeeForDetail.matricula);
        setSelectedEmployeeForDetail(prev => prev ? { ...prev, status: updatedEmp?.status || 'Ativo', history: empOccurrences } : null);
      }
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao homologar retorno ao trabalho.');
      throw err;
    }
  };

  const handleOpenCancelar = (occ: Occurrence) => {
    setTargetOccurrence(occ);
    setCancelarModalOpen(true);
  };

  const handleConfirmCancelar = async (motivo: string) => {
    if (!targetOccurrence) return;
    try {
      await api.cancelarOccurrence(targetOccurrence.id, motivo);
      addToast('info', `Registro ${targetOccurrence.id} cancelado.`);
      loadAllData();
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao cancelar ocorrência.');
      throw err;
    }
  };

  const handleOpenConverterDefinitiva = (occ: Occurrence) => {
    setOccurrenceToConvert(occ);
    setConverterDefinitivaModalOpen(true);
  };

  const handleConfirmConverterDefinitiva = async (data: {
    dataConcessao: string;
    atoConcessao?: string;
    motivo?: string;
    medico?: string;
    crm?: string;
    parecerTecnico?: string;
  }) => {
    if (!occurrenceToConvert) return;
    try {
      const updated = await api.converterOccurrenceDefinitiva(occurrenceToConvert.id, data);
      addToast('success', `Afastamento Nº ${updated.id} convertido em Licença Definitiva com sucesso. Data da Concessão: ${data.dataConcessao.split('-').reverse().join('/')}.`);
      await loadAllData();
      if (selectedEmployeeForDetail) {
        const empOccurrences = await api.getOccurrences(selectedEmployeeForDetail.matricula);
        setSelectedEmployeeForDetail(prev => prev ? { ...prev, history: empOccurrences } : null);
      }
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao converter para Licença Definitiva.');
      throw err;
    }
  };

  const handleOpenConverterPermanente = (occ: Occurrence) => {
    setOccurrenceToConvertPermanente(occ);
    setConverterPermanenteModalOpen(true);
  };

  const handleConfirmConverterPermanente = async (data: {
    dataConcessao: string;
    atoConcessao?: string;
    motivo?: string;
    medico?: string;
    crm?: string;
    parecerTecnico?: string;
  }) => {
    if (!occurrenceToConvertPermanente) return;
    try {
      const updated = await api.converterOccurrencePermanente(occurrenceToConvertPermanente.id, data);
      addToast('success', `Ocorrência Nº ${updated.id} homologada como Readaptação Permanente com sucesso. Concessão: ${data.dataConcessao.split('-').reverse().join('/')}.`);
      await loadAllData();
      if (selectedEmployeeForDetail) {
        const empOccurrences = await api.getOccurrences(selectedEmployeeForDetail.matricula);
        setSelectedEmployeeForDetail(prev => prev ? { ...prev, history: empOccurrences } : null);
      }
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao homologar Readaptação Permanente.');
      throw err;
    }
  };

  const handlePrintOccurrence = (occ: Occurrence) => {
    setPrintOccurrence(occ);
    setPrintModalOpen(true);
  };

  const handleSaveUser = async (userData: Partial<AppUser>) => {
    try {
      await api.saveUser(userData);
      addToast('success', `Permissões de ${userData.email} atualizadas.`);
      loadAllData();
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao gerenciar operador.');
      throw err;
    }
  };

  const handleDeleteUser = async (email: string) => {
    try {
      await api.deleteUser(email);
      addToast('success', `Operador ${email} excluído do sistema.`);
      loadAllData();
    } catch (err) {
      addToast('error', (err as Error).message || 'Erro ao excluir operador.');
      throw err;
    }
  };

  if (!currentUser) {
    return (
      <>
        {/* Floating Toast Container */}
        <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
          {toasts.map(toast => (
            <div
              key={toast.id}
              className={`pointer-events-auto flex items-start gap-2.5 p-3 rounded-xl shadow-xl text-xs font-medium border animate-in slide-in-from-bottom-3 duration-200 ${
                toast.type === 'success'
                  ? 'bg-emerald-900/95 text-emerald-100 border-emerald-700'
                  : toast.type === 'error'
                  ? 'bg-red-900/95 text-red-100 border-red-700'
                  : 'bg-slate-900/95 text-slate-100 border-slate-700'
              }`}
            >
              {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />}
              {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />}
              {toast.type === 'info' && <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />}
              <span className="flex-1">{toast.message}</span>
              <button
                onClick={() => removeToast(toast.id)}
                className="text-white/60 hover:text-white ml-1 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>

        <LoginScreen
          onLogin={handleLogin}
          loading={authLoading}
        />
      </>
    );
  }

  return (
    <div className={`min-h-screen ${themeConfig.pageBgClass} flex flex-col font-sans transition-colors duration-200`}>
      {/* Top Header */}
      <Header
        currentUser={currentUser}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenNewOccurrence={() => handleOpenNewOccurrence()}
        onOpenNewEmployee={handleOpenNewEmployee}
        onOpenExecutiveReport={() => setExecutiveReportModalOpen(true)}
        onOpenImportCsv={() => setImportCsvModalOpen(true)}
        onSwitchUser={handleSwitchUser}
        onOpenLoginModal={() => setLoginModalOpen(true)}
        onOpenChangePassword={() => setChangePasswordModalOpen(true)}
        onLogout={handleLogout}
        onTenantChanged={handleTenantChanged}
      />

      {/* Indicador & Alerta de Proteção de Produção Oficial */}
      {currentTenantId !== 'ipme_eusebio' && (
        <div className="bg-amber-500/10 border-b border-amber-500/30 px-4 py-2 text-xs text-amber-950 backdrop-blur-xs">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
              <span className="font-bold text-amber-950">🛡️ Proteção de Produção Ativa:</span>
              <span className="text-amber-900">
                Você está no <strong>{currentTenantId === 'studio_sandbox' ? 'Ambiente de Testes / Sandbox' : currentTenantId}</strong>. Todas as ações aqui são 100% isoladas e <strong>NUNCA afetam o banco oficial do IPME Eusébio</strong>.
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleTenantChanged('ipme_eusebio')}
              className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-[11px] transition-colors cursor-pointer shrink-0 shadow-2xs"
            >
              Ir para Produção Oficial
            </button>
          </div>
        </div>
      )}

      {/* Banner de Sincronização em Nuvem (quando este navegador tem mais ocorrências que a nuvem, ex: as 64 licenças no Chrome) */}
      {cloudOccurrencesCount !== null && occurrences.length > cloudOccurrencesCount && occurrences.length >= 10 && !cloudSyncBannerDismissed && (
        <div className="bg-gradient-to-r from-[#173252] via-[#1E426D] to-[#255285] text-white border-b border-sky-400/30 px-4 py-3 shadow-md animate-in slide-in-from-top-2 duration-200">
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/40 flex items-center justify-center shrink-0">
                <Cloud className="w-4 h-4 text-sky-300" />
              </div>
              <div>
                <p className="text-xs font-bold text-white flex items-center gap-2">
                  <span>Base deste Navegador Pronta para Publicação na Nuvem</span>
                  <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 px-2 py-0.2 rounded-full font-bold">
                    {occurrences.length} Licenças & {employees.length} Servidores
                  </span>
                </p>
                <p className="text-[11px] text-blue-100/80">
                  Publique seus dados no <strong>Google Cloud Firestore</strong> para que fiquem disponíveis no <strong>Mozilla Firefox</strong>, em celulares e outros computadores em tempo real.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCloudDatabaseModalOpen(true)}
                className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-xs transition-all flex items-center gap-1.5 cursor-pointer active:scale-95"
              >
                <CloudUpload className="w-3.5 h-3.5" />
                <span>Publicar no Cloud Firestore</span>
              </button>
              <button
                type="button"
                onClick={() => api.exportBackup()}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-xs border border-white/20 transition-all cursor-pointer"
                title="Gera arquivo de backup JSON no seu computador"
              >
                Baixar Backup JSON
              </button>
              <button
                type="button"
                onClick={() => setCloudSyncBannerDismissed(true)}
                className="text-white/60 hover:text-white p-1 rounded-md cursor-pointer ml-1"
                title="Dispensar aviso"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Viewport Content */}

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {activeTab === 'dashboard' && (
          <DashboardView
            metrics={metrics}
            occurrences={occurrences}
            agendamentos={agendamentos}
            loading={loading}
            onNavigateTab={handleNavigateFromDashboard}
            onOpenNewOccurrence={handleOpenNewOccurrence}
            onOpenNewEmployee={handleOpenNewEmployee}
            onOpenNewAgendamento={handleOpenNewAgendamento}
            onOpenProrrogar={handleOpenProrrogar}
            onOpenConcluir={handleOpenConcluir}
            onViewOccurrence={handlePrintOccurrence}
            onOpenExecutiveReport={() => setExecutiveReportModalOpen(true)}
          />
        )}

        {activeTab === 'employees' && (
          <ErrorBoundary fallbackTitle="Erro ao carregar o Cadastro de Servidores" onReset={loadAllData}>
            <EmployeesView
              employees={employees}
              userRole={currentUser.role}
              onRefresh={loadAllData}
              onOpenEmployeeModal={handleOpenEditEmployee}
              onViewEmployeeDetail={handleViewEmployeeDetail}
              onOpenNewOccurrenceForEmployee={matricula => handleOpenNewOccurrence(matricula)}
              onDeleteEmployee={handleDeleteEmployee}
              onOpenImportCsv={() => setImportCsvModalOpen(true)}
              secretariasList={secretarias}
              initialSecretariaFilter={initialSecretariaFilterForEmployees}
              initialStatusFilter={initialStatusFilterForEmployees}
              onClearSecretariaFilter={() => {
                setInitialSecretariaFilterForEmployees(undefined);
                setInitialStatusFilterForEmployees(undefined);
              }}
            />
          </ErrorBoundary>
        )}

        {activeTab === 'secretarias' && (
          <SecretariasView
            secretarias={secretarias}
            employees={employees}
            currentUser={currentUser}
            onOpenNewSecretaria={handleOpenNewSecretaria}
            onEditSecretaria={handleEditSecretaria}
            onDeleteSecretaria={handleDeleteSecretaria}
            onToggleStatusSecretaria={handleToggleStatusSecretaria}
            onFilterEmployeesBySecretaria={handleFilterEmployeesBySecretaria}
          />
        )}

        {activeTab === 'doctors' && (
          <DoctorsView
            doctors={doctors}
            userRole={currentUser.role}
            onRefresh={loadAllData}
            onOpenNewDoctor={handleOpenNewDoctor}
            onEditDoctor={handleOpenEditDoctor}
            onDeleteDoctor={handleDeleteDoctor}
            onToggleStatusDoctor={handleToggleStatusDoctor}
            onSetDiretorDoctor={handleSetDiretorDoctor}
          />
        )}

        {activeTab === 'agendamentos' && (
          <AgendamentosView
            agendamentos={agendamentos}
            employees={employees}
            onRefresh={loadAllData}
            onOpenNewAgendamento={handleOpenNewAgendamento}
            onEditAgendamento={handleOpenEditAgendamento}
            onDeleteAgendamento={handleDeleteAgendamento}
            initialDateFilter={initialDateFilterForAgendamentos}
            onClearInitialDateFilter={() => setInitialDateFilterForAgendamentos(undefined)}
          />
        )}

        {activeTab === 'occurrences' && (
          <OccurrencesView
            occurrences={occurrences}
            employees={employees}
            userRole={currentUser.role}
            onRefresh={loadAllData}
            onOpenNewOccurrence={() => handleOpenNewOccurrence()}
            onOpenEditOccurrence={handleOpenEditOccurrence}
            onOpenProrrogar={handleOpenProrrogar}
            onOpenConcluir={handleOpenConcluir}
            onOpenConverterDefinitiva={handleOpenConverterDefinitiva}
            onOpenConverterPermanente={handleOpenConverterPermanente}
            onOpenRetornoTrabalho={handleOpenRetornoTrabalho}
            onOpenCancelar={handleOpenCancelar}
            onPrintOccurrence={handlePrintOccurrence}
            onDeleteOccurrence={handleDeleteOccurrence}
            onViewEmployeeDetailByMatricula={handleViewEmployeeDetailByMatricula}
            onOpenExecutiveReport={() => setExecutiveReportModalOpen(true)}
            onOpenAuditTrail={() => setActiveTab('audit')}
            initialTipoFilter={initialTipoFilterForOccurrences}
            initialStatusFilter={initialStatusFilterForOccurrences}
            initialSearchTerm={initialSearchTermForOccurrences}
            onClearInitialFilters={() => {
              setInitialTipoFilterForOccurrences(undefined);
              setInitialStatusFilterForOccurrences(undefined);
              setInitialSearchTermForOccurrences(undefined);
            }}
          />
        )}

        {activeTab === 'audit' && (
          <AuditTrailView
            logs={auditLogs}
            loading={loading}
            onRefresh={loadAllData}
          />
        )}

        {activeTab === 'users' && currentUser.role === 'admin' && (
          <UsersView
            users={users}
            currentUser={currentUser}
            secretarias={secretarias}
            onRefresh={loadAllData}
            onSaveUser={handleSaveUser}
            onDeleteUser={handleDeleteUser}
          />
        )}
      </main>

      {/* Institutional Footer */}
      {(() => {
        const footerSigla = currentTenant?.sigla || 'IPME';
        const footerNome = currentTenant?.nome || 'Instituto de Previdência do Município de Eusébio';
        const footerCidadeUf = currentTenant?.cidade && currentTenant?.uf
          ? `${currentTenant.cidade} - ${currentTenant.uf}`
          : 'Eusébio - CE';
        const footerAddressParts = [
          currentTenant?.endereco?.trim(),
          currentTenant?.bairro?.trim() ? `Bairro ${currentTenant.bairro.trim()}` : '',
          currentTenant?.cep?.trim() ? `CEP ${currentTenant.cep.trim()}` : '',
        ].filter(Boolean);
        const footerTelefone = currentTenant?.telefone?.trim() || '';
        const hasContactInfo = footerAddressParts.length > 0 || Boolean(footerTelefone);

        return (
          <footer className={`${themeConfig.footerClass} border-t ${themeConfig.footerBorderClass} ${themeConfig.footerTextClass} py-5 text-xs transition-colors duration-200`}>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
              <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap justify-center sm:justify-start">
                  <span className="font-bold text-white">{footerSigla}</span>
                  <span>·</span>
                  <span className="font-medium text-white/90">{footerNome}</span>
                  <span className="opacity-40">|</span>
                  <span className="opacity-80 font-mono">Regime Próprio de Previdência Social (RPPS)</span>
                </div>
                <div className="flex items-center gap-3 opacity-80 flex-wrap justify-center sm:justify-end">
                  <span>{footerCidadeUf}</span>
                  <span>·</span>
                  <span>Auditoria e Compliance em Tempo Real</span>
                </div>
              </div>

              {hasContactInfo && (
                <div className="mt-3 pt-3 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] opacity-85">
                  {footerAddressParts.length > 0 && (
                    <div className="flex items-center gap-1.5 text-center sm:text-left">
                      <MapPin className="w-3.5 h-3.5 shrink-0 opacity-80" />
                      <span>{footerAddressParts.join(' · ')}</span>
                    </div>
                  )}
                  {footerTelefone && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <Phone className="w-3.5 h-3.5 shrink-0 opacity-80" />
                      <span>{footerTelefone}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </footer>
        );
      })()}

      {/* Modals */}
      <EmployeeModal
        isOpen={employeeModalOpen}
        onClose={() => setEmployeeModalOpen(false)}
        onSave={handleSaveEmployee}
        initialEmployee={selectedEmployeeForEdit}
        existingEmployees={employees}
        secretariasList={secretarias}
        onQuickCreateSecretaria={handleOpenNewSecretaria}
      />

      <SecretariaModal
        isOpen={secretariaModalOpen}
        onClose={() => setSecretariaModalOpen(false)}
        onSave={handleSaveSecretaria}
        initialSecretaria={selectedSecretariaForEdit}
      />

      <EmployeeDetailModal
        isOpen={employeeDetailModalOpen}
        onClose={() => setEmployeeDetailModalOpen(false)}
        employee={selectedEmployeeForDetail}
        onOpenNewOccurrence={matricula => {
          setEmployeeDetailModalOpen(false);
          handleOpenNewOccurrence(matricula);
        }}
        onPrintOccurrence={handlePrintOccurrence}
        onOpenProrrogar={handleOpenProrrogar}
        onOpenConcluir={handleOpenConcluir}
        onOpenConverterDefinitiva={handleOpenConverterDefinitiva}
        onOpenConverterPermanente={handleOpenConverterPermanente}
        onOpenRetornoTrabalho={handleOpenRetornoTrabalho}
        onOpenHistory={occ => setHistoryModalOccurrence(occ)}
        onDeleteOccurrence={handleDeleteOccurrence}
        userRole={currentUser.role}
      />

      <DoctorModal
        isOpen={doctorModalOpen}
        onClose={() => setDoctorModalOpen(false)}
        onSave={handleSaveDoctor}
        initialDoctor={selectedDoctorForEdit}
      />

      <AgendamentoModal
        isOpen={agendamentoModalOpen}
        onClose={() => setAgendamentoModalOpen(false)}
        onSave={handleSaveAgendamento}
        employees={employees}
        doctors={doctors}
        initialAgendamento={selectedAgendamentoForEdit}
      />

      <OccurrenceModal
        isOpen={occurrenceModalOpen}
        onClose={() => setOccurrenceModalOpen(false)}
        onSave={handleSaveOccurrence}
        employees={employees}
        occurrences={occurrences}
        doctors={doctors}
        initialOccurrence={selectedOccurrenceForEdit}
        preselectedMatricula={preselectedMatriculaForOcc}
      />

      <ProrrogarModal
        isOpen={prorrogarModalOpen}
        onClose={() => setProrrogarModalOpen(false)}
        occurrence={targetOccurrence}
        onConfirm={handleConfirmProrrogar}
      />

      <ConcluirModal
        isOpen={concluirModalOpen}
        onClose={() => setConcluirModalOpen(false)}
        occurrence={targetOccurrence}
        onConfirm={handleConfirmConcluir}
      />

      <CancelarModal
        isOpen={cancelarModalOpen}
        onClose={() => setCancelarModalOpen(false)}
        occurrence={targetOccurrence}
        onConfirm={handleConfirmCancelar}
      />

      <ConverterDefinitivaModal
        isOpen={converterDefinitivaModalOpen}
        onClose={() => {
          setConverterDefinitivaModalOpen(false);
          setOccurrenceToConvert(null);
        }}
        occurrence={occurrenceToConvert}
        doctors={doctors}
        onConfirm={handleConfirmConverterDefinitiva}
      />

      <ConverterPermanenteModal
        isOpen={converterPermanenteModalOpen}
        onClose={() => {
          setConverterPermanenteModalOpen(false);
          setOccurrenceToConvertPermanente(null);
        }}
        occurrence={occurrenceToConvertPermanente}
        doctors={doctors}
        onConfirm={handleConfirmConverterPermanente}
      />

      <RetornoTrabalhoModal
        isOpen={Boolean(occurrenceToRetornar)}
        onClose={() => setOccurrenceToRetornar(null)}
        occurrence={occurrenceToRetornar}
        doctors={doctors}
        onConfirm={handleConfirmRetornoTrabalho}
      />

      <PrintCertificateModal
        isOpen={printModalOpen}
        onClose={() => setPrintModalOpen(false)}
        occurrence={printOccurrence}
        employee={printOccurrence ? employees.find(e => e.matricula === printOccurrence.matricula) : undefined}
      />

      <ExecutiveReportLandscapeModal
        isOpen={executiveReportModalOpen}
        onClose={() => setExecutiveReportModalOpen(false)}
        occurrences={occurrences}
        employees={employees}
        secretarias={secretarias}
        metrics={metrics}
        doctors={doctors}
        currentUser={currentUser}
        users={users}
      />

      <ImportCsvModal
        isOpen={importCsvModalOpen}
        onClose={() => setImportCsvModalOpen(false)}
        onSuccess={() => {
          loadAllData();
          addToast('success', 'Base cadastral e secretarias importadas com sucesso!');
        }}
      />

      <ProrrogacoesHistoryModal
        isOpen={Boolean(historyModalOccurrence)}
        onClose={() => setHistoryModalOccurrence(null)}
        occurrence={historyModalOccurrence}
        onOpenPrint={handlePrintOccurrence}
        onOpenNewProrrogacao={handleOpenProrrogar}
        onOpenAuditTrail={() => {
          setHistoryModalOccurrence(null);
          setActiveTab('audit');
        }}
        canEdit={currentUser.role === 'admin' || currentUser.role === 'operator'}
      />

      <LoginModal
        isOpen={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        onLogin={handleLogin}
        currentUser={currentUser}
      />

      <ChangePasswordModal
        isOpen={changePasswordModalOpen}
        onClose={() => setChangePasswordModalOpen(false)}
        currentUser={currentUser}
        onSavePassword={handleSavePassword}
        isForcedFirstAccess={Boolean(currentUser?.must_change_password)}
      />

      {/* Central de Nuvem & Backup Modal */}
      <CloudDatabaseModal
        isOpen={cloudDatabaseModalOpen}
        onClose={() => setCloudDatabaseModalOpen(false)}
        onDataChanged={loadAllData}
      />

      {/* Floating Toast Container */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map(toast => (
          <div
            key={toast.id}
            className={`pointer-events-auto flex items-start gap-2.5 p-3 rounded-xl shadow-xl text-xs font-medium border animate-in slide-in-from-bottom-3 duration-200 ${
              toast.type === 'success'
                ? 'bg-emerald-900/95 text-emerald-100 border-emerald-700'
                : toast.type === 'error'
                ? 'bg-red-900/95 text-red-100 border-red-700'
                : 'bg-slate-900/95 text-slate-100 border-slate-700'
            }`}
          >
            {toast.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />}
            {toast.type === 'error' && <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />}
            {toast.type === 'info' && <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />}
            <span className="flex-1 leading-snug">{toast.message}</span>
            <button
              onClick={() => removeToast(toast.id)}
              className="text-slate-400 hover:text-white p-0.5 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
