import React, { useState, useEffect } from 'react';
import { AgendamentoPericia, Employee, TenantInfo } from '../types/index.ts';
import { formatarDataBR, formatarTelefone } from '../utils/validation.ts';
import { api } from '../services/api.ts';
import {
  X,
  MessageCircle,
  Copy,
  Check,
  ExternalLink,
  AlertCircle,
  Phone,
  CalendarDays,
  Clock,
  Stethoscope,
  Globe,
  Smartphone
} from 'lucide-react';

interface WhatsAppAgendamentoModalProps {
  isOpen: boolean;
  onClose: () => void;
  agendamento: AgendamentoPericia | null;
  employee?: Employee;
}

type WhatsAppChannel = 'web' | 'app';

const PREFERRED_CHANNEL_KEY = 'ipme_whatsapp_preferred_channel';

const getInitialChannel = (): WhatsAppChannel => {
  try {
    const saved = localStorage.getItem(PREFERRED_CHANNEL_KEY);
    if (saved === 'web' || saved === 'app') return saved;
  } catch {
    // ignore storage errors
  }
  const isMobile = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  return isMobile ? 'app' : 'web';
};

const normalizeWhatsAppPhone = (raw: string): string | null => {
  let digits = String(raw || '').replace(/\D/g, '');
  if (digits.startsWith('0')) {
    digits = digits.replace(/^0+/, '');
  }
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    return digits;
  }
  return null;
};

const applyPhoneMask = (raw: string): string => {
  let digits = String(raw || '').replace(/\D/g, '');
  if ((digits.length === 12 || digits.length === 13) && digits.startsWith('55')) {
    digits = digits.slice(2);
  } else if (digits.length > 11 && digits.startsWith('0')) {
    digits = digits.replace(/^0+/, '');
  }
  return formatarTelefone(digits.slice(0, 11));
};

const buildDefaultMessage = (
  nome: string,
  dataISO: string,
  horario: string | undefined,
  tenant: Partial<TenantInfo> | null
): string => {
  const dataBR = formatarDataBR(dataISO);
  const hora = (horario || '07:00').trim();
  const nomeOrgao = tenant?.nome?.trim() || 'Instituto de Previdência do Município de Eusébio';

  const endereco = tenant?.endereco?.trim() || '';
  const bairro = tenant?.bairro?.trim() || '';
  const cidade = tenant?.cidade?.trim() || '';
  const uf = tenant?.uf?.trim() || '';
  const cep = tenant?.cep?.trim() || '';
  const telefone = tenant?.telefone?.trim() || '';

  const addressLine1 = [endereco, bairro].filter(Boolean).join(' - ');
  const cityState = [cidade, uf].filter(Boolean).join('-');
  const addressLine2 = [cityState, cep ? `CEP ${cep}` : ''].filter(Boolean).join(', ');

  const lines: string[] = [
    'Bom dia',
    'CONFIRMAÇÃO DE PERÍCIA MÉDICA',
    '',
    `Data: ${dataBR}`,
    `Horário: ${hora}h - Atendimento presencial.`,
    'Modalidade de atendimento: Ordem de chegada',
    '',
    'Prezado(a) Servidor(a),',
    nome,
    'Solicitamos a gentileza de confirmar a sua presença no agendamento de perícia médica.',
    '',
    'Agradecemos antecipadamente pela sua confirmação.',
    '',
    '',
    nomeOrgao,
  ];

  if (addressLine1) {
    lines.push(addressLine1);
  }
  if (addressLine2) {
    lines.push(addressLine2);
  }
  if (telefone) {
    lines.push('', `Telefone: ${telefone}`);
  }

  return lines.join('\n');
};

export const WhatsAppAgendamentoModal: React.FC<WhatsAppAgendamentoModalProps> = ({
  isOpen,
  onClose,
  agendamento,
  employee,
}) => {
  const [phoneInput, setPhoneInput] = useState('');
  const [message, setMessage] = useState('');
  const [copied, setCopied] = useState(false);
  const [channel, setChannel] = useState<WhatsAppChannel>(() => getInitialChannel());
  const [currentTenant, setCurrentTenant] = useState<TenantInfo | null>(null);

  useEffect(() => {
    if (!isOpen || !agendamento) return;
    let mounted = true;
    const displayNome = employee?.nome || agendamento.nome;
    const initialPhone = employee?.telefone || '';
    setPhoneInput(applyPhoneMask(initialPhone));
    setCopied(false);
    setChannel(getInitialChannel());

    setMessage(
      buildDefaultMessage(
        displayNome,
        agendamento.data,
        agendamento.horario,
        null
      )
    );

    api.getCurrentTenant()
      .then(t => {
        if (mounted && t) {
          setCurrentTenant(t);
          setMessage(
            buildDefaultMessage(
              displayNome,
              agendamento.data,
              agendamento.horario,
              t
            )
          );
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [isOpen, agendamento, employee]);

  const handleSelectChannel = (next: WhatsAppChannel) => {
    setChannel(next);
    try {
      localStorage.setItem(PREFERRED_CHANNEL_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  if (!isOpen || !agendamento) return null;

  const displayNome = employee?.nome || agendamento.nome;
  const normalizedPhone = normalizeWhatsAppPhone(phoneInput);
  const hasRegisteredPhone = Boolean(employee?.telefone && normalizeWhatsAppPhone(employee.telefone));
  const encodedText = encodeURIComponent(message);

  // Links diretos que pulam a tela intermediária do api.whatsapp.com
  const waWebUrl = normalizedPhone
    ? `https://web.whatsapp.com/send?phone=${normalizedPhone}&text=${encodedText}`
    : null;
  const waAppUrl = normalizedPhone
    ? `whatsapp://send?phone=${normalizedPhone}&text=${encodedText}`
    : null;

  const activeUrl = channel === 'web' ? waWebUrl : waAppUrl;
  const canOpen = Boolean(activeUrl && message.trim());

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = message;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.focus();
      textarea.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 2500);
      } finally {
        document.body.removeChild(textarea);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#0F223D]/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-lg w-full max-h-[92vh] flex flex-col border border-emerald-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 bg-emerald-700 text-white flex items-center justify-between border-b border-emerald-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-white/20 border border-white/30 flex items-center justify-center text-white">
              <MessageCircle className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white uppercase tracking-wider">
                Avisar Servidor via WhatsApp
              </h2>
              <p className="text-xs text-emerald-100/90">
                Abertura direta no WhatsApp Web ou App, sem tela intermediária
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-emerald-100 hover:text-white p-1 rounded-lg transition-colors cursor-pointer"
            title="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4 overflow-y-auto flex-1">
          {/* Resumo do Agendamento */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="font-bold text-slate-900 text-sm truncate">
                {displayNome}
              </div>
              <div className="flex items-center gap-2 mt-1 flex-wrap text-[11px] text-slate-600">
                {agendamento.matricula && (
                  <span className="font-mono font-bold bg-white border border-slate-200 px-1.5 py-0.5 rounded text-slate-800">
                    Mat: {agendamento.matricula}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 font-semibold text-[#1E426D]">
                  <CalendarDays className="w-3.5 h-3.5" />
                  {formatarDataBR(agendamento.data)}
                </span>
                <span className="inline-flex items-center gap-1 font-mono font-semibold text-slate-700">
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  {agendamento.horario || '07:00'}
                </span>
                {agendamento.medico_nome && (
                  <span className="inline-flex items-center gap-1 font-medium text-emerald-800">
                    <Stethoscope className="w-3.5 h-3.5 text-emerald-600" />
                    {agendamento.medico_nome}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Telefone */}
          <div>
            <label
              htmlFor="wa-phone-input"
              className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5"
            >
              WhatsApp do Servidor (com DDD)
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="wa-phone-input"
                type="tel"
                inputMode="tel"
                maxLength={15}
                value={phoneInput}
                onChange={e => setPhoneInput(applyPhoneMask(e.target.value))}
                placeholder="(85) 99999-9999"
                className="w-full pl-9 pr-3 py-2.5 bg-slate-50 border border-slate-300 rounded-xl text-sm font-mono font-medium text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 focus:bg-white transition-colors"
              />
            </div>

            {!hasRegisteredPhone && (
              <div className="mt-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 flex items-start gap-2 text-[11px] text-amber-900">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  Este servidor não possui telefone válido no cadastro. Digite o número acima com DDD para abrir o WhatsApp, ou atualize o cadastro em <strong>Servidores Ativos</strong>.
                </span>
              </div>
            )}

            {phoneInput.trim() && !normalizedPhone && (
              <p className="mt-1.5 text-[11px] text-rose-600 font-medium">
                Informe um número válido com DDD (10 ou 11 dígitos, ex.: 85999999999).
              </p>
            )}
          </div>

          {/* Escolha Direta: WhatsApp Web vs App (memorizada no navegador) */}
          <div>
            <span className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Onde abrir (salvo como preferência)
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleSelectChannel('web')}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  channel === 'web'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-900 ring-1 ring-emerald-500/20'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Globe className={`w-4 h-4 ${channel === 'web' ? 'text-emerald-600' : 'text-slate-400'}`} />
                <span>WhatsApp Web</span>
              </button>
              <button
                type="button"
                onClick={() => handleSelectChannel('app')}
                className={`px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                  channel === 'app'
                    ? 'bg-emerald-50 border-emerald-500 text-emerald-900 ring-1 ring-emerald-500/20'
                    : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Smartphone className={`w-4 h-4 ${channel === 'app' ? 'text-emerald-600' : 'text-slate-400'}`} />
                <span>Aplicativo (PC/Celular)</span>
              </button>
            </div>
            <p className="text-[11px] text-slate-500 mt-1.5">
              {channel === 'web'
                ? 'O WhatsApp Web bloqueia o reaproveitamento da mesma aba pelo navegador. Para enviar várias mensagens seguidas sem abrir várias abas, prefira a opção "Aplicativo (PC/Celular)".'
                : 'Abre diretamente o aplicativo instalado no computador ou celular, sem abrir novas abas no navegador.'}
            </p>
          </div>

          {/* Mensagem */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="wa-message-input"
                className="block text-xs font-bold text-slate-700 uppercase tracking-wider"
              >
                Mensagem
              </label>
              <button
                type="button"
                onClick={() =>
                  setMessage(
                    buildDefaultMessage(
                      displayNome,
                      agendamento.data,
                      agendamento.horario,
                      currentTenant
                    )
                  )
                }
                className="text-[11px] font-semibold text-[#1E426D] hover:underline cursor-pointer"
              >
                Restaurar texto padrão
              </button>
            </div>
            <textarea
              id="wa-message-input"
              rows={11}
              value={message}
              onChange={e => setMessage(e.target.value)}
              className="w-full p-3 bg-slate-50 border border-slate-300 rounded-xl text-xs leading-relaxed text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-600 focus:border-emerald-600 focus:bg-white transition-colors resize-y"
            />
          </div>

          {/* Actions */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={handleCopyMessage}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-600" />
                  <span className="text-emerald-700">Copiada!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4 text-slate-500" />
                  <span>Copiar mensagem</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer"
              >
                Fechar
              </button>

              {canOpen && activeUrl ? (
                channel === 'web' ? (
                  <a
                    href={activeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5"
                  >
                    <Globe className="w-4 h-4" />
                    <span>Abrir no WhatsApp Web</span>
                    <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                  </a>
                ) : (
                  <a
                    href={activeUrl}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors flex items-center gap-1.5"
                  >
                    <Smartphone className="w-4 h-4" />
                    <span>Abrir no App</span>
                  </a>
                )
              ) : (
                <span
                  className="px-4 py-2 rounded-xl bg-slate-200 text-slate-500 text-xs font-bold flex items-center gap-1.5 cursor-not-allowed"
                  title="Informe um telefone válido com DDD e a mensagem"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>{channel === 'web' ? 'Abrir no WhatsApp Web' : 'Abrir no App'}</span>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
