import React, { useState, useRef, useEffect } from 'react';
import { AppUser, UserRole, TenantInfo } from '../types/index.ts';
import { useAppTheme } from '../context/ThemeContext.tsx';
import { ThemeSelectorModal } from './ThemeSelectorModal.tsx';
import { TenantSelectorModal } from './TenantSelectorModal.tsx';
import { CloudDatabaseModal } from './CloudDatabaseModal.tsx';
import { api } from '../services/api.ts';
import { 
  Building2, 
  Users, 
  FileText, 
  History, 
  ShieldCheck, 
  LogOut, 
  UserCheck, 
  ChevronDown,
  CheckCircle2,
  Lock,
  Plus,
  Landmark,
  FileSpreadsheet,
  Stethoscope,
  Layers,
  Upload,
  Palette,
  KeyRound,
  Database,
  FlaskConical,
  ShieldAlert,
  Cloud,
  CalendarDays
} from 'lucide-react';

interface HeaderProps {
  currentUser: AppUser;
  activeTab: 'dashboard' | 'employees' | 'secretarias' | 'doctors' | 'agendamentos' | 'occurrences' | 'audit' | 'users';
  setActiveTab: (tab: 'dashboard' | 'employees' | 'secretarias' | 'doctors' | 'agendamentos' | 'occurrences' | 'audit' | 'users') => void;
  onOpenNewOccurrence: () => void;
  onOpenNewEmployee: () => void;
  onOpenExecutiveReport?: () => void;
  onOpenImportCsv?: () => void;
  onSwitchUser?: (user: AppUser) => void;
  onOpenLoginModal?: () => void;
  onOpenChangePassword?: () => void;
  onLogout?: () => void;
  onTenantChanged?: (tenantId: string) => void;
}

export const Header: React.FC<HeaderProps> = ({
  currentUser,
  activeTab,
  setActiveTab,
  onOpenNewOccurrence,
  onOpenNewEmployee,
  onOpenExecutiveReport,
  onOpenImportCsv,
  onSwitchUser,
  onOpenLoginModal,
  onOpenChangePassword,
  onLogout,
  onTenantChanged,
}) => {
  const { theme, themeConfig } = useAppTheme();
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [tenantModalOpen, setTenantModalOpen] = useState(false);
  const [cloudModalOpen, setCloudModalOpen] = useState(false);
  const [activeTenantId, setActiveTenantId] = useState<string>(() => api.getActiveTenantId());
  const [currentTenant, setCurrentTenant] = useState<TenantInfo | null>(null);
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false);
  const [cadastrosDropdownOpen, setCadastrosDropdownOpen] = useState(false);
  const [licencasDropdownOpen, setLicencasDropdownOpen] = useState(false);

  const isMasterAdmin = currentUser.email.toLowerCase() === 'pliniocatunda@gmail.com' || Boolean(currentUser.is_master_admin);

  const cadastrosRef = useRef<HTMLDivElement>(null);
  const licencasRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // Sync active tenant and tenant details
  useEffect(() => {
    let isMounted = true;
    api.getCurrentTenant().then(t => {
      if (isMounted && t) setCurrentTenant(t);
    }).catch(() => {});

    const handleTenantChange = (e: Event) => {
      const customEvent = e as CustomEvent<{ tenantId: string }>;
      if (customEvent.detail?.tenantId) {
        setActiveTenantId(customEvent.detail.tenantId);
        api.getCurrentTenant().then(t => {
          if (isMounted && t) setCurrentTenant(t);
        }).catch(() => {});
      }
    };
    const handleTenantUpdated = (e: Event) => {
      const customEvent = e as CustomEvent<{ tenant?: TenantInfo }>;
      const updated = customEvent.detail?.tenant;
      if (updated && updated.id === api.getActiveTenantId()) {
        setCurrentTenant(updated);
      }
    };
    window.addEventListener('ipme_tenant_changed', handleTenantChange);
    window.addEventListener('ipme_tenant_updated', handleTenantUpdated);
    return () => {
      isMounted = false;
      window.removeEventListener('ipme_tenant_changed', handleTenantChange);
      window.removeEventListener('ipme_tenant_updated', handleTenantUpdated);
    };
  }, []);

  // Close dropdowns cleanly when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (cadastrosRef.current && !cadastrosRef.current.contains(target)) {
        setCadastrosDropdownOpen(false);
      }
      if (licencasRef.current && !licencasRef.current.contains(target)) {
        setLicencasDropdownOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, []);

  const isCadastrosActive = ['employees', 'secretarias', 'doctors', 'agendamentos', 'users'].includes(activeTab);
  const isLicencasActive = activeTab === 'occurrences';

  const getActiveCadastroLabel = () => {
    if (activeTab === 'employees') return 'Servidores';
    if (activeTab === 'secretarias') return 'Secretarias';
    if (activeTab === 'doctors') return 'Médicos';
    if (activeTab === 'agendamentos') return 'Agendamentos';
    if (activeTab === 'users') return 'Operadores';
    return null;
  };

  const getActiveLicencaLabel = () => {
    if (activeTab === 'occurrences') return 'Ocorrências';
    return null;
  };

  // Helper dynamic branding data
  const tenantSigla = currentTenant?.sigla || (activeTenantId === 'studio_sandbox' ? 'STUDIO SANDBOX' : activeTenantId === 'ipme_eusebio' ? 'IPME' : 'CLIENTE');
  const tenantNome = currentTenant?.nome || (activeTenantId === 'studio_sandbox' ? 'AMBIENTE DE HOMOLOGAÇÃO & TESTES STUDIO' : 'INSTITUTO DE PREVIDÊNCIA DOS SERVIDORES PÚBLICOS MUNICIPAIS DE EUSÉBIO');
  const tenantCidadeUf = currentTenant ? `${currentTenant.cidade} / ${currentTenant.uf}` : 'Eusébio / CE';
  const isHomologacao = currentTenant?.ambiente === 'homologacao' || activeTenantId === 'studio_sandbox';

  const renderTenantLogo = () => {
    if (currentTenant?.logo_url) {
      return (
        <img
          src={currentTenant.logo_url}
          alt={`Logomarca Oficial ${tenantNome}`}
          className="w-full h-full object-contain"
          onError={(e) => {
            (e.target as HTMLElement).style.display = 'none';
          }}
        />
      );
    }

    if (!currentTenant || currentTenant.id === 'ipme_eusebio') {
      return (
        <img 
          src="/logo-ipme.png" 
          alt="Logomarca Oficial IPME - Instituto de Previdência dos Servidores Públicos Municipais de Eusébio" 
          className="w-full h-full object-contain"
          referrerPolicy="no-referrer"
          onError={(e) => {
            const target = e.target as HTMLImageElement;
            if (target.src !== '/logo-ipme.png') {
              target.src = '/logo-ipme.png';
            }
          }}
        />
      );
    }

    if (currentTenant.id === 'studio_sandbox') {
      return (
        <div className="w-full h-full rounded-xl bg-gradient-to-br from-amber-500 to-amber-700 flex flex-col items-center justify-center text-white shadow-inner p-1">
          <FlaskConical className="w-7 h-7 text-amber-100" />
          <span className="text-[9px] font-black tracking-wider uppercase text-amber-200 font-mono mt-0.5">SANDBOX</span>
        </div>
      );
    }

    // Custom Tenant (ex: INSTITUTO FUTURO TESTES / IFT)
    const initials = (currentTenant.sigla || currentTenant.nome || 'INST')
      .replace(/[^A-Za-z0-9]/g, '')
      .slice(0, 4)
      .toUpperCase();

    return (
      <div className="w-full h-full rounded-xl bg-gradient-to-br from-[#16325B] via-[#1E426D] to-[#2B5485] border border-blue-300/40 flex flex-col items-center justify-center text-white shadow-inner p-1">
        <Building2 className="w-7 h-7 text-sky-200" />
        <span className="text-[10px] font-black tracking-wider uppercase text-amber-300 font-sans mt-0.5">
          {initials}
        </span>
      </div>
    );
  };

  return (
    <header className={`sticky top-0 z-40 ${themeConfig.headerClass} border-b ${themeConfig.headerBorderClass} transition-colors duration-200`}>
      {/* Tier 1: Main Brand & User Profile Row (Logomarca e Nome Institucional Dinâmicos conforme Cliente Ativo) */}
      <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-2.5 sm:py-3.5 flex items-center justify-between gap-3 sm:gap-4">
        
        {/* Brand Block com Logomarca e Título Dinâmicos */}
        <div className="flex items-center gap-2.5 sm:gap-4 min-w-0 flex-1">
          {/* Logomarca Dinâmica do Cliente / Autarquia */}
          <div className="w-14 h-14 sm:w-16 sm:h-16 lg:w-20 lg:h-20 rounded-xl sm:rounded-2xl overflow-hidden border-2 border-white/35 bg-white flex items-center justify-center shrink-0 shadow-md p-1 sm:p-1.5 transition-transform hover:scale-[1.02]">
            {renderTenantLogo()}
          </div>

          {/* Textos de Identidade Visual e Nome Institucional Dinâmicos */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-lg sm:text-xl md:text-2xl font-black tracking-tight font-sans whitespace-nowrap ${themeConfig.brandTextClass}`}>
                {tenantSigla}
              </span>
              <span className={`text-[9px] sm:text-[10px] md:text-xs uppercase font-extrabold px-1.5 sm:px-2 py-0.5 rounded-md border tracking-wider shadow-2xs whitespace-nowrap ${
                isHomologacao
                  ? 'bg-amber-900/90 text-amber-300 border-amber-600/60'
                  : 'bg-emerald-900/90 text-emerald-300 border-emerald-600/60'
              }`}>
                {isHomologacao ? 'Homologação' : 'Previdência Oficial'}
              </span>
            </div>

            {/* Nome Institucional Completo do Cliente / Autarquia Ativa */}
            <h1 
              className={`text-xs sm:text-sm font-bold uppercase tracking-wide mt-0.5 leading-snug truncate ${
                theme === 'azul_ipme_light' ? 'text-[#1E426D]' : 'text-white/95'
              }`}
              title={tenantNome}
            >
              {tenantNome}
            </h1>
            <p className={`text-[10px] sm:text-[11px] md:text-xs font-medium mt-0.5 flex items-center gap-1.5 truncate ${themeConfig.brandSubtextClass}`}>
              <span className="truncate">Sistema Integrado de Perícia Médica & Gestão Previdenciária</span>
              <span className="opacity-40 hidden lg:inline">·</span>
              <span className="hidden lg:inline shrink-0">{tenantCidadeUf}</span>
            </p>
          </div>
        </div>

        {/* User Profile, Environment Badge & Direct Logout */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          {/* Indicador & Seletor de Ambiente / Cliente Isolado */}
          {isMasterAdmin ? (
            <button
              type="button"
              onClick={() => setTenantModalOpen(true)}
              title="Acesso Master: Clique para gerenciar ou alternar entre bases e clientes"
              className={`flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer shadow-xs active:scale-95 ${
                isHomologacao
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400/40 hover:bg-amber-500/30'
                  : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40 hover:bg-emerald-500/30'
              }`}
            >
              <div className="flex items-center gap-1 sm:gap-1.5">
                <span className={`w-2 h-2 rounded-full shrink-0 animate-pulse ${
                  isHomologacao ? 'bg-amber-400' : 'bg-emerald-400'
                }`} />
                <Database className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden lg:inline font-mono uppercase text-[10px] tracking-wider">
                  {isHomologacao ? 'Homologação' : 'Produção Oficial'}
                </span>
                <span className="hidden sm:inline lg:hidden font-mono uppercase text-[10px]">
                  {isHomologacao ? 'Testes' : 'Produção'}
                </span>
              </div>
              <span className="text-[10px] bg-black/30 px-1.5 py-0.2 rounded border border-white/20 font-sans font-semibold">
                {tenantSigla}
              </span>
            </button>
          ) : (
            <div
              title={`Base vinculada ao seu usuário: ${tenantNome}`}
              className={`flex items-center gap-1.5 sm:gap-2 px-2 sm:px-2.5 py-1.5 rounded-xl border text-xs font-bold shadow-xs select-none ${
                isHomologacao
                  ? 'bg-amber-500/20 text-amber-200 border-amber-400/40'
                  : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40'
              }`}
            >
              <div className="flex items-center gap-1 sm:gap-1.5">
                <span className={`w-2 h-2 rounded-full shrink-0 ${
                  isHomologacao ? 'bg-amber-400' : 'bg-emerald-400'
                }`} />
                <Database className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden lg:inline font-mono uppercase text-[10px] tracking-wider">
                  {isHomologacao ? 'Homologação' : 'Produção'}
                </span>
              </div>
              <span className="text-[10px] bg-black/30 px-1.5 py-0.2 rounded border border-white/20 font-sans font-semibold flex items-center gap-1">
                <Lock className="w-2.5 h-2.5 opacity-70" />
                <span>{tenantSigla}</span>
              </span>
            </div>
          )}




          {/* Direct Logout Button */}
          {onLogout && (
            <button
              type="button"
              onClick={onLogout}
              title="Encerrar sessão e voltar à tela de login"
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer shadow-2xs active:scale-95 ${
                theme === 'azul_ipme_light'
                  ? 'border-red-200 bg-red-50 hover:bg-red-100 text-red-700'
                  : 'border-red-400/30 bg-red-500/15 hover:bg-red-500/25 text-red-200'
              }`}
            >
              <LogOut className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Sair</span>
            </button>
          )}
        </div>
      </div>

      {/* Tier 2: Dedicated Navigation & Operations Bar (Linha dedicada abaixo para Menus com alinhamento perfeito) */}
      <div className={`relative z-30 border-t ${
        theme === 'azul_ipme_light' 
          ? 'bg-[#F2F6FC] border-[#C8DCF4]' 
          : 'bg-black/20 border-white/10'
      } shadow-inner transition-colors`}>
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 py-1.5 flex items-center justify-between gap-2 sm:gap-3 overflow-visible">
          
          {/* Menu Principal de Navegação (Deslocado para a linha de baixo com total destaque) */}
          <nav className={`flex items-center gap-1 sm:gap-1.5 md:gap-2 font-medium text-xs sm:text-sm ${themeConfig.navTextClass} py-0.5 shrink-0`}>
            {/* 1. Painel */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('dashboard');
                setCadastrosDropdownOpen(false);
                setLicencasDropdownOpen(false);
              }}
              className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer shrink-0 ${
                activeTab === 'dashboard'
                  ? themeConfig.navActiveBgClass
                  : themeConfig.navHoverClass
              }`}
            >
              <Building2 className="w-4 h-4 shrink-0 text-emerald-400" />
              <span>Painel</span>
            </button>

            {/* 2. MENU DROPDOWN DE CADASTROS */}
            <div ref={cadastrosRef} className="relative shrink-0 z-50">
              <button
                type="button"
                onClick={() => {
                  setCadastrosDropdownOpen(!cadastrosDropdownOpen);
                  setLicencasDropdownOpen(false);
                }}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
                  isCadastrosActive
                    ? themeConfig.navActiveBgClass
                    : themeConfig.navHoverClass
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <Layers className={`w-4 h-4 shrink-0 ${isCadastrosActive ? 'text-sky-400' : 'opacity-70'}`} />
                  <span>Cadastros</span>
                  {getActiveCadastroLabel() && (
                    <span className="text-[10px] font-bold bg-sky-500/20 text-sky-400 border border-sky-400/30 px-1.5 py-0.5 rounded leading-none">
                      {getActiveCadastroLabel()}
                    </span>
                  )}
                </div>
                <ChevronDown className={`w-3.5 h-3.5 shrink-0 opacity-70 transition-transform duration-200 ${cadastrosDropdownOpen ? 'rotate-180 opacity-100' : ''}`} />
              </button>

              {/* Dropdown Menu Box - Cadastros */}
              {cadastrosDropdownOpen && (
                <div 
                  onMouseDown={(e) => e.stopPropagation()}
                  className={`absolute left-0 top-full mt-2 w-64 rounded-xl ${themeConfig.dropdownBgClass} border ${themeConfig.dropdownBorderClass} z-50 py-1.5 shadow-2xl`}
                >
                  <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-200/80 border-b border-white/10 mb-1">
                    Módulos de Cadastro
                  </div>

                  {/* 1. Servidores */}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('employees');
                      setCadastrosDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 flex items-center gap-3 transition-colors cursor-pointer ${
                      activeTab === 'employees'
                        ? 'bg-white/20 text-white font-semibold'
                        : 'text-white/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-400 shrink-0">
                      <Users className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-white flex items-center justify-between">
                        <span>Servidores Ativos</span>
                        {activeTab === 'employees' && <span className="w-1.5 h-1.5 rounded-full bg-sky-400"></span>}
                      </div>
                      <p className="text-[10px] text-blue-100/70 truncate">
                        Quadro funcional e servidores
                      </p>
                    </div>
                  </button>

                  {/* 2. Secretarias */}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('secretarias');
                      setCadastrosDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 flex items-center gap-3 transition-colors cursor-pointer ${
                      activeTab === 'secretarias'
                        ? 'bg-white/20 text-white font-semibold'
                        : 'text-white/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-teal-500/20 border border-teal-400/30 flex items-center justify-center text-teal-400 shrink-0">
                      <Landmark className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-white flex items-center justify-between">
                        <span>Secretarias & Órgãos</span>
                        {activeTab === 'secretarias' && <span className="w-1.5 h-1.5 rounded-full bg-teal-400"></span>}
                      </div>
                      <p className="text-[10px] text-blue-100/70 truncate">
                        Pastas municipais de lotação
                      </p>
                    </div>
                  </button>

                  {/* 3. Médicos Peritos */}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('doctors');
                      setCadastrosDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 flex items-center gap-3 transition-colors cursor-pointer ${
                      activeTab === 'doctors'
                        ? 'bg-white/20 text-white font-semibold'
                        : 'text-white/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0">
                      <Stethoscope className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-white flex items-center justify-between">
                        <span>Médicos Peritos</span>
                        {activeTab === 'doctors' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>}
                      </div>
                      <p className="text-[10px] text-blue-100/70 truncate">
                        Registro de CRM e junta oficial
                      </p>
                    </div>
                  </button>

                  {/* 4. Agendamentos de Perícias */}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('agendamentos');
                      setCadastrosDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 flex items-center gap-3 transition-colors cursor-pointer ${
                      activeTab === 'agendamentos'
                        ? 'bg-white/20 text-white font-semibold'
                        : 'text-white/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center text-indigo-300 shrink-0">
                      <CalendarDays className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-white flex items-center justify-between">
                        <span>Agendamentos de Perícias</span>
                        {activeTab === 'agendamentos' && <span className="w-1.5 h-1.5 rounded-full bg-indigo-300"></span>}
                      </div>
                      <p className="text-[10px] text-blue-100/70 truncate">
                        Agenda de perícias médicas
                      </p>
                    </div>
                  </button>

                  {/* 5. Operadores & Acessos (Admin Master) */}
                  {currentUser.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveTab('users');
                        setCadastrosDropdownOpen(false);
                      }}
                      className={`w-full text-left px-3 py-2 flex items-center gap-3 transition-colors cursor-pointer ${
                        activeTab === 'users'
                          ? 'bg-white/20 text-white font-semibold'
                          : 'text-white/85 hover:bg-white/10 hover:text-white'
                      }`}
                    >
                      <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0">
                        <ShieldCheck className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold text-white flex items-center justify-between">
                          <span>Operadores & Acessos</span>
                          {activeTab === 'users' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>}
                        </div>
                        <p className="text-[10px] text-blue-100/70 truncate">
                          Usuários, senhas e permissões
                        </p>
                      </div>
                    </button>
                  )}

                  {/* 5. Importador CSV */}
                  {onOpenImportCsv && (
                    <>
                      <div className="my-1 border-t border-white/10"></div>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenImportCsv();
                          setCadastrosDropdownOpen(false);
                        }}
                        className="w-full text-left px-3 py-2 flex items-center gap-3 transition-colors cursor-pointer text-white/85 hover:bg-white/10 hover:text-white"
                      >
                        <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0">
                          <Upload className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-semibold text-emerald-300 flex items-center justify-between">
                            <span>Importar CSV</span>
                            <span className="text-[9px] bg-emerald-950 text-emerald-400 border border-emerald-700/50 px-1 py-0.2 rounded font-mono font-bold">Oficial</span>
                          </div>
                          <p className="text-[10px] text-blue-100/70 truncate">
                            Servidores & secretarias
                          </p>
                        </div>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* 3. MENU DROPDOWN DE LICENÇAS E READAPTAÇÕES */}
            <div ref={licencasRef} className="relative shrink-0 z-50">
              <button
                type="button"
                onClick={() => {
                  setLicencasDropdownOpen(!licencasDropdownOpen);
                  setCadastrosDropdownOpen(false);
                }}
                className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-2 cursor-pointer ${
                  isLicencasActive
                    ? themeConfig.navActiveBgClass
                    : themeConfig.navHoverClass
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <FileText className={`w-4 h-4 shrink-0 ${isLicencasActive ? 'text-amber-400' : 'opacity-70'}`} />
                  <span>Licenças e Readaptações</span>
                  {getActiveLicencaLabel() && (
                    <span className="text-[10px] font-bold bg-amber-500/20 text-amber-400 border border-amber-400/30 px-1.5 py-0.5 rounded leading-none">
                      {getActiveLicencaLabel()}
                    </span>
                  )}
                </div>
                <ChevronDown className={`w-3.5 h-3.5 shrink-0 opacity-70 transition-transform duration-200 ${licencasDropdownOpen ? 'rotate-180 opacity-100' : ''}`} />
              </button>

              {/* Dropdown Menu Box - Licenças e Readaptações */}
              {licencasDropdownOpen && (
                <div 
                  onMouseDown={(e) => e.stopPropagation()}
                  className={`absolute left-0 top-full mt-2 w-72 rounded-xl ${themeConfig.dropdownBgClass} border ${themeConfig.dropdownBorderClass} z-50 py-1.5 shadow-2xl`}
                >
                  <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-200/80 border-b border-white/10 mb-1">
                    Gestão Pericial & Afastamentos
                  </div>

                  {/* 1. Licenças e readaptações */}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('occurrences');
                      setLicencasDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 flex items-center gap-3 transition-colors cursor-pointer ${
                      activeTab === 'occurrences'
                        ? 'bg-white/20 text-white font-semibold'
                        : 'text-white/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-amber-500/20 border border-amber-400/30 flex items-center justify-center text-amber-400 shrink-0">
                      <FileText className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-white flex items-center justify-between">
                        <span>Licenças & Readaptações</span>
                        {activeTab === 'occurrences' && <span className="w-1.5 h-1.5 rounded-full bg-amber-400"></span>}
                      </div>
                      <p className="text-[10px] text-blue-100/70 truncate">
                        Listagem e gestão de afastamentos
                      </p>
                    </div>
                  </button>

                  {/* 2. Nova Ocorrência */}
                  <button
                    type="button"
                    onClick={() => {
                      onOpenNewOccurrence();
                      setLicencasDropdownOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 flex items-center gap-3 text-white/85 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                  >
                    <div className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400 shrink-0">
                      <Plus className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-white flex items-center justify-between">
                        <span>Nova Ocorrência</span>
                        <span className="text-[9px] font-bold bg-emerald-900 text-emerald-200 border border-emerald-700/50 px-1.5 py-0.5 rounded">
                          Novo +
                        </span>
                      </div>
                      <p className="text-[10px] text-blue-100/70 truncate">
                        Cadastrar nova licença médica
                      </p>
                    </div>
                  </button>

                  {/* 3. Auditoria */}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('audit');
                      setLicencasDropdownOpen(false);
                    }}
                    className={`w-full text-left px-3 py-2 flex items-center gap-3 transition-colors cursor-pointer ${
                      activeTab === 'audit'
                        ? 'bg-white/20 text-white font-semibold'
                        : 'text-white/85 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <div className="w-8 h-8 rounded-lg bg-purple-500/20 border border-purple-400/30 flex items-center justify-center text-purple-400 shrink-0">
                      <History className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-semibold text-white flex items-center justify-between">
                        <span>Trilha de Auditoria</span>
                        {activeTab === 'audit' && <span className="w-1.5 h-1.5 rounded-full bg-purple-400"></span>}
                      </div>
                      <p className="text-[10px] text-blue-100/70 truncate">
                        Histórico e conformidade pericial
                      </p>
                    </div>
                  </button>

                  {/* 4. Relatório Executivo */}
                  {onOpenExecutiveReport && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenExecutiveReport();
                        setLicencasDropdownOpen(false);
                      }}
                      className="w-full text-left px-3 py-2 flex items-center gap-3 text-white/85 hover:bg-white/10 hover:text-white transition-colors cursor-pointer border-t border-white/10 mt-1 pt-2"
                    >
                      <div className="w-8 h-8 rounded-lg bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-blue-300 shrink-0">
                        <FileSpreadsheet className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-semibold text-white flex items-center justify-between">
                          <span>Relatório Executivo</span>
                          <span className="text-[9px] font-bold bg-[#1E426D] text-blue-200 border border-[#5281B7]/60 px-1.5 py-0.5 rounded">
                            A4 Paisagem
                          </span>
                        </div>
                        <p className="text-[10px] text-blue-100/70 truncate">
                          Painel gerencial e download PDF
                        </p>
                      </div>
                    </button>
                  )}
                </div>
              )}
            </div>
          </nav>

          {/* Menu do Operador Logado posicionado na barra de navegação com alinhamento e proporção perfeitos */}
          <div ref={profileRef} className="relative shrink-0 z-50 ml-auto">
            <button
              type="button"
              onClick={() => {
                setProfileDropdownOpen(!profileDropdownOpen);
                setCadastrosDropdownOpen(false);
                setLicencasDropdownOpen(false);
              }}
              className={`flex items-center gap-2 px-2.5 sm:px-3 py-1.5 rounded-lg transition-all text-left border shadow-2xs cursor-pointer ${themeConfig.profileBtnHoverClass} ${themeConfig.profileBtnBorderClass}`}
              title={`Operador logado: ${currentUser.name} (${currentUser.role === 'admin' ? 'Administrador' : 'Operador'})`}
            >
              <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-emerald-700 border border-emerald-400/30 flex items-center justify-center text-[10px] font-bold text-white shrink-0 overflow-hidden shadow-xs">
                {currentUser.avatar_url ? (
                  <img 
                    src={currentUser.avatar_url} 
                    alt={currentUser.name} 
                    className="w-full h-full object-cover" 
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      (e.target as HTMLElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <span>{currentUser.name.charAt(0)}</span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <span className={`text-xs font-semibold truncate max-w-[120px] sm:max-w-[170px] md:max-w-[220px] ${theme === 'azul_ipme_light' ? 'text-slate-900' : 'text-white'}`}>
                  {currentUser.name}
                </span>
                <span className={`text-[10px] font-mono uppercase px-1.5 py-0.2 rounded font-bold ${
                  currentUser.role === 'admin' 
                    ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' 
                    : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                }`}>
                  {currentUser.role === 'admin' ? 'Admin' : 'Operador'}
                </span>
              </div>
              <ChevronDown className={`w-3.5 h-3.5 shrink-0 opacity-70 transition-transform duration-200 ${profileDropdownOpen ? 'rotate-180 opacity-100' : ''} ${theme === 'azul_ipme_light' ? 'text-slate-500' : 'text-blue-200'}`} />
            </button>

            {/* Profile Menu Dropdown */}
            {profileDropdownOpen && (
              <div 
                className={`absolute right-0 mt-2 w-72 sm:w-80 rounded-xl ${themeConfig.dropdownBgClass} border ${themeConfig.dropdownBorderClass} shadow-2xl py-2 z-50 text-white animate-in fade-in zoom-in-95 duration-100`}
              >
                <div className="px-4 py-2 border-b border-white/10">
                  <p className="text-xs font-semibold text-white">{currentUser.name}</p>
                  <p className="text-[11px] text-blue-100/80 truncate">{currentUser.email}</p>
                  <div className="mt-1 flex items-center gap-1.5 text-[11px] text-emerald-300">
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>{currentUser.department}</span>
                  </div>
                  <div className="mt-2 text-[10px] bg-white/10 p-1.5 rounded text-white/90 border border-white/10">
                    <span className="font-semibold text-white">Nível de Permissão:</span>{' '}
                    {currentUser.role === 'admin' 
                      ? 'Superusuário Admin (Acesso Total, Exclusão e RBAC)' 
                      : 'Operador Pericial (Leitura, Escrita, Prorrogação e Conclusão)'}
                  </div>
                </div>

                {/* Menu de Ações e Ferramentas do Operador */}
                <div className="p-2 border-b border-white/10 space-y-1">
                  {/* 1. HISTÓRICO & TRILHA DE AUDITORIA (Deslocado para cá conforme solicitado) */}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('audit');
                      setProfileDropdownOpen(false);
                      setCadastrosDropdownOpen(false);
                      setLicencasDropdownOpen(false);
                    }}
                    className={`w-full text-left px-2.5 py-2 rounded-lg text-xs flex items-center justify-between transition-colors cursor-pointer ${
                      activeTab === 'audit'
                        ? 'bg-purple-500/25 text-purple-200 border border-purple-400/40 font-semibold'
                        : 'text-purple-200 hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-md bg-purple-500/20 border border-purple-400/30 flex items-center justify-center text-purple-300 shrink-0">
                        <History className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="font-semibold block text-white">Histórico / Trilha</span>
                        <span className="text-[10px] text-purple-200/80">Trilha de auditoria e logs</span>
                      </div>
                    </div>
                    <span className="text-[9px] bg-purple-500/20 text-purple-300 border border-purple-400/30 px-1.5 py-0.5 rounded font-mono font-bold">
                      Acessar
                    </span>
                  </button>

                  {/* 2. Mudar Cores do Sistema */}
                  <button
                    type="button"
                    onClick={() => {
                      setProfileDropdownOpen(false);
                      setThemeModalOpen(true);
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-blue-100 hover:bg-white/10 flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-md bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
                        <Palette className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="font-semibold block text-white">Mudar Cores do Sistema</span>
                        <span className="text-[10px] text-blue-200/80">Ativo: {themeConfig.name}</span>
                      </div>
                    </div>
                    <span className="text-[10px] bg-white/20 text-white border border-white/30 px-1.5 py-0.5 rounded font-bold">
                      Trocar
                    </span>
                  </button>

                  {/* 3. Banco de Dados & Clientes */}
                  {isMasterAdmin ? (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileDropdownOpen(false);
                        setTenantModalOpen(true);
                      }}
                      className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-emerald-200 hover:bg-white/10 flex items-center justify-between transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-md bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300 shrink-0">
                          <Database className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <span className="font-semibold block text-white">Banco de Dados & Clientes</span>
                          <span className="text-[10px] text-emerald-200/90 truncate max-w-[150px] block">
                            {tenantNome}
                          </span>
                        </div>
                      </div>
                      <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 px-1.5 py-0.5 rounded font-bold">
                        Master
                      </span>
                    </button>
                  ) : (
                    <div className="w-full px-2.5 py-2 rounded-lg text-xs text-slate-300 bg-white/5 border border-white/10 flex items-center justify-between select-none">
                      <div className="flex items-center gap-2.5">
                        <div className="w-7 h-7 rounded-md bg-white/10 border border-white/20 flex items-center justify-center text-slate-300 shrink-0">
                          <Database className="w-3.5 h-3.5" />
                        </div>
                        <div>
                          <span className="font-semibold block text-white">Base Vinculada</span>
                          <span className="text-[10px] text-slate-300 truncate max-w-[150px] block">
                            {tenantNome}
                          </span>
                        </div>
                      </div>
                      <Lock className="w-3.5 h-3.5 text-slate-400" />
                    </div>
                  )}

                  {/* 4. Central de Nuvem & Backup Firestore */}
                  <button
                    type="button"
                    onClick={() => {
                      setProfileDropdownOpen(false);
                      setCloudModalOpen(true);
                    }}
                    className="w-full text-left px-2.5 py-2 rounded-lg text-xs text-sky-200 hover:bg-white/10 flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-md bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-300 shrink-0">
                        <Cloud className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <span className="font-semibold block text-white">Nuvem & Backup</span>
                        <span className="text-[10px] text-sky-200/80">Google Cloud Firestore</span>
                      </div>
                    </div>
                    <span className="text-[10px] bg-sky-500/20 text-sky-300 border border-sky-400/40 px-1.5 py-0.5 rounded font-bold">
                      Acessar
                    </span>
                  </button>
                </div>

                {/* Footer com Alterar Senha e Sair */}
                <div className="border-t border-white/10 mt-1 pt-1.5 px-2 space-y-1">
                  {onOpenChangePassword && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileDropdownOpen(false);
                        onOpenChangePassword();
                      }}
                      className="w-full text-left px-3 py-1.5 rounded-lg text-xs text-amber-200 hover:bg-white/10 hover:text-amber-100 flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <KeyRound className="w-3.5 h-3.5 text-amber-300" />
                      <span>Alterar Minha Senha</span>
                    </button>
                  )}
                  {onLogout && (
                    <button
                      type="button"
                      onClick={() => {
                        setProfileDropdownOpen(false);
                        onLogout();
                      }}
                      className="w-full text-left px-3 py-1.5 rounded-lg text-xs text-red-300 hover:bg-red-500/20 hover:text-red-100 flex items-center gap-2 cursor-pointer transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5 text-red-400" />
                      <span>Encerrar Sessão / Sair</span>
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
      {/* Theme Selector Modal */}
      <ThemeSelectorModal 
        isOpen={themeModalOpen} 
        onClose={() => setThemeModalOpen(false)} 
      />

      {/* Database Multi-Tenant / Environment Modal */}
      <TenantSelectorModal
        isOpen={tenantModalOpen}
        onClose={() => setTenantModalOpen(false)}
        onTenantChanged={(tenantId) => {
          setActiveTenantId(tenantId);
          onTenantChanged?.(tenantId);
        }}
      />

      {/* Cloud Firestore & Backup Modal */}
      <CloudDatabaseModal
        isOpen={cloudModalOpen}
        onClose={() => setCloudModalOpen(false)}
        onDataChanged={() => {
          onTenantChanged?.(activeTenantId);
        }}
      />
    </header>
  );
};
