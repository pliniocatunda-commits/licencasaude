import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { Employee, Occurrence, OccurrenceType, AuditLog, AppUser, DashboardMetrics, Secretaria, Doctor, DoctorVinculo, TenantInfo, TenantEnvironment, AgendamentoPericia } from '../types/index.ts';
import { parseServidoresCSV } from '../utils/csvImporter.ts';
import { normalizeSecretaria, formatarMatricula, limparCaracteres, formatarCPF, calcularQuantidadeDias, formatarDataBR } from '../utils/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, '../../data');
const DB_FILE = path.join(DATA_DIR, 'ipme_database.json');
const TENANTS_DIR = path.join(DATA_DIR, 'tenants');
const REGISTRY_FILE = path.join(DATA_DIR, 'tenants_registry.json');

export const DEFAULT_TENANTS: TenantInfo[] = [
  {
    id: 'ipme_eusebio',
    nome: 'IPME - Instituto de Previdência do Município de Eusébio',
    sigla: 'IPME Eusébio',
    cnpj: '05.123.456/0001-78',
    cidade: 'Eusébio',
    uf: 'CE',
    ambiente: 'producao',
    ativo: true,
    created_at: '2026-01-01T08:00:00.000Z',
    descricao: 'Base Oficial de Produção Previdenciária do Município de Eusébio - CE. Isolada e auditada.',
  },
  {
    id: 'studio_sandbox',
    nome: 'Ambiente de Testes & Homologação Studio',
    sigla: 'Studio Sandbox',
    cnpj: '00.000.000/0001-00',
    cidade: 'Eusébio (Ambiente de Testes)',
    uf: 'CE',
    ambiente: 'homologacao',
    ativo: true,
    created_at: '2026-01-01T08:00:00.000Z',
    descricao: 'Ambiente seguro para testes no Google AI Studio. Os testes aqui realizados NUNCA afetam a base oficial do cliente.',
  },
];

interface DatabaseSchema {
  employees: Employee[];
  occurrences: Occurrence[];
  audit_logs: AuditLog[];
  users: AppUser[];
  secretarias: Secretaria[];
  doctors: Doctor[];
  agendamentos?: AgendamentoPericia[];
}

const DEFAULT_USERS: AppUser[] = [
  {
    id: 'user_master_admin',
    email: 'Pliniocatunda@gmail.com',
    name: 'Plínio Catunda (Administrador Master)',
    role: 'admin',
    auth_provider: 'google',
    department: 'IPME - Presidência & Governança',
    cargo: 'Administrador Master do Sistema',
    funcao_pericial: 'Administrador Master da Governança Previdenciária',
    is_presidente: false,
    avatar_url: '/logo-ipme.png',
    created_at: '2026-01-01T08:00:00.000Z',
    password: 'IpmeMaster@2026',
    email_verified: true,
    must_change_password: false,
  },
  {
    id: 'user_perito_medico',
    email: 'medico.perito@eusebio.ce.gov.br',
    name: 'Dr. Marcelo Cavalcante Holanda',
    role: 'operator',
    auth_provider: 'corporate',
    department: 'IPME - Junta Médica Pericial',
    cargo: 'Médico Perito Oficial',
    funcao_pericial: 'Coordenador da Junta Médica Pericial Oficial',
    is_presidente: false,
    avatar_url: '/src/assets/images/avatar_perito_1790337176942.jpg',
    created_at: '2026-01-15T09:30:00.000Z',
    password: 'Perito@2026',
    email_verified: true,
    must_change_password: false,
  },
  {
    id: 'user_rh_operador',
    email: 'rh.operador@eusebio.ce.gov.br',
    name: 'Mariana Vasconcelos de Albuquerque',
    role: 'operator',
    auth_provider: 'corporate',
    department: 'SME / IPME - Recursos Humanos & Benefícios',
    cargo: 'Analista de Recursos Humanos',
    funcao_pericial: 'Coordenação de Gestão de Pessoas & DHO',
    is_presidente: false,
    created_at: '2026-02-01T10:00:00.000Z',
    password: 'RhOperador@2026',
    email_verified: true,
    must_change_password: false,
  },
  {
    id: 'user_oper_luiz_plinio',
    email: 'plinio.catunda@ipmeusebio.ce.gov.br',
    name: 'Luiz Plinio',
    role: 'operator',
    auth_provider: 'corporate',
    department: 'IPME - Junta Médica Pericial',
    cargo: 'Assistente operacional',
    funcao_pericial: 'Assistente Operacional da Junta Médica',
    ativo: true,
    email_verified: true,
    password: 'Ipme@2026',
    tenant_id: 'ipme_eusebio',
    created_at: '2026-01-01T08:00:00.000Z',
  },
  {
    id: 'user_oper_plinio_camara',
    email: 'plinio.camara@ipmeusebio.ce.gov.br',
    name: 'Plinio Bezerra Camara Campos',
    role: 'operator',
    auth_provider: 'corporate',
    department: 'IPME - Junta Médica Pericial',
    cargo: 'Presidente do IPME',
    funcao_pericial: 'Presidente do IPME',
    ativo: true,
    email_verified: true,
    password: 'Ipme@2026',
    is_presidente: true,
    tenant_id: 'ipme_eusebio',
    created_at: '2026-01-01T08:00:00.000Z',
  },
];

const DEFAULT_EMPLOYEES: Employee[] = [
  {
    matricula: 'EUS-01042',
    nome: 'Maria das Graças Alencar',
    cpf: '452.891.033-72',
    telefone: '(85) 98842-1109',
    secretaria: 'SME - Secretaria Municipal de Educação',
    setor: 'Escola Municipal Neusa de Freitas Sá',
    cargo: 'Professor de Educação Básica II',
    status: 'Licenciado',
    data_admissao: '2014-03-10',
    email: 'maria.alencar@eusebio.ce.gov.br',
    created_at: '2026-01-10T10:00:00.000Z',
    updated_at: '2026-08-15T14:20:00.000Z',
    created_by: 'Pliniocatunda@gmail.com',
  },
  {
    matricula: 'EUS-02115',
    nome: 'Francisco Antunes de Oliveira',
    cpf: '619.340.283-91',
    telefone: '(85) 99123-4567',
    secretaria: 'SMS - Secretaria Municipal de Saúde',
    setor: 'Hospital Municipal Amadeu Sá',
    cargo: 'Enfermeiro Plantonista',
    status: 'Licenciado',
    data_admissao: '2016-07-01',
    email: 'francisco.oliveira@eusebio.ce.gov.br',
    created_at: '2026-02-12T09:00:00.000Z',
    updated_at: '2026-09-01T11:15:00.000Z',
    created_by: 'medico.perito@eusebio.ce.gov.br',
  },
  {
    matricula: 'EUS-03089',
    nome: 'Ana Patrícia Gomes da Silva',
    cpf: '832.190.473-50',
    telefone: '(85) 98765-4321',
    secretaria: 'SEFIN - Secretaria Municipal de Finanças',
    setor: 'Coordenação de Arrecadação e IPTU',
    cargo: 'Assistente Administrativo',
    status: 'Readaptado',
    data_admissao: '2018-02-15',
    email: 'ana.silva@eusebio.ce.gov.br',
    created_at: '2026-01-20T11:30:00.000Z',
    updated_at: '2026-07-10T16:45:00.000Z',
    created_by: 'rh.operador@eusebio.ce.gov.br',
  },
  {
    matricula: 'EUS-04192',
    nome: 'José Roberto Cavalcante',
    cpf: '304.782.913-68',
    telefone: '(85) 99654-7890',
    secretaria: 'SMSPC - Secretaria de Segurança Pública e Cidadania',
    setor: 'Guarda Municipal / Ronda Ostensiva Escolar',
    cargo: 'Guarda Municipal 1ª Classe',
    status: 'Readaptado',
    data_admissao: '2012-05-20',
    email: 'roberto.cavalcante@eusebio.ce.gov.br',
    created_at: '2026-01-18T14:10:00.000Z',
    updated_at: '2026-06-05T09:30:00.000Z',
    created_by: 'Pliniocatunda@gmail.com',
  },
  {
    matricula: 'EUS-05230',
    nome: 'Raimunda Nonata Bezerra',
    cpf: '571.209.833-44',
    telefone: '(85) 98456-1234',
    secretaria: 'SMS - Secretaria Municipal de Saúde',
    setor: 'UBS Novo Portugal',
    cargo: 'Agente Comunitário de Saúde',
    status: 'Ativo',
    data_admissao: '2015-11-03',
    email: 'nonata.bezerra@eusebio.ce.gov.br',
    created_at: '2026-02-05T08:45:00.000Z',
    updated_at: '2026-02-05T08:45:00.000Z',
    created_by: 'rh.operador@eusebio.ce.gov.br',
  },
  {
    matricula: 'EUS-06114',
    nome: 'Carlos Eduardo de Sousa',
    cpf: '728.940.163-15',
    telefone: '(85) 99789-3210',
    secretaria: 'SMS - Secretaria Municipal de Saúde',
    setor: 'Central de Transporte Sanitário',
    cargo: 'Motorista de Ambulância',
    status: 'Ativo',
    data_admissao: '2019-09-16',
    email: 'carlos.sousa@eusebio.ce.gov.br',
    created_at: '2026-02-18T13:20:00.000Z',
    updated_at: '2026-08-30T10:15:00.000Z',
    created_by: 'medico.perito@eusebio.ce.gov.br',
  },
  {
    matricula: 'EUS-07340',
    nome: 'Sandra Helena Pinheiro',
    cpf: '190.543.823-26',
    telefone: '(85) 98822-9900',
    secretaria: 'SMS - Secretaria Municipal de Saúde',
    setor: 'CAPS II Eusébio',
    cargo: 'Técnica em Enfermagem',
    status: 'Ativo',
    data_admissao: '2020-01-10',
    email: 'sandra.pinheiro@eusebio.ce.gov.br',
    created_at: '2026-03-01T09:10:00.000Z',
    updated_at: '2026-03-01T09:10:00.000Z',
    created_by: 'rh.operador@eusebio.ce.gov.br',
  },
  {
    matricula: 'EUS-08422',
    nome: 'Antônio Marcos Furtado',
    cpf: '921.408.373-85',
    telefone: '(85) 99111-2233',
    secretaria: 'SEINFRA - Secretaria de Infraestrutura e Obras',
    setor: 'Departamento de Fiscalização Urbana',
    cargo: 'Fiscal de Obras e Posturas',
    status: 'Ativo',
    data_admissao: '2017-04-12',
    email: 'antonio.furtado@eusebio.ce.gov.br',
    created_at: '2026-03-12T15:00:00.000Z',
    updated_at: '2026-03-12T15:00:00.000Z',
    created_by: 'Pliniocatunda@gmail.com',
  },
  {
    matricula: 'EUS-09156',
    nome: 'Juliana Ferreira Lima',
    cpf: '243.678.913-02',
    telefone: '(85) 98712-3498',
    secretaria: 'SME - Secretaria Municipal de Educação',
    setor: 'CEI Maria Tavares de Miranda',
    cargo: 'Coordenadora Pedagógica',
    status: 'Ativo',
    data_admissao: '2013-08-01',
    email: 'juliana.lima@eusebio.ce.gov.br',
    created_at: '2026-03-15T11:00:00.000Z',
    updated_at: '2026-03-15T11:00:00.000Z',
    created_by: 'rh.operador@eusebio.ce.gov.br',
  },
  {
    matricula: 'EUS-10287',
    nome: 'Paulo Henrique Mendes',
    cpf: '810.923.453-67',
    telefone: '(85) 99933-7744',
    secretaria: 'IPME - Instituto de Previdência do Município de Eusébio',
    setor: 'Diretoria de Benefícios Previdenciários',
    cargo: 'Analista Previdenciário',
    status: 'Ativo',
    data_admissao: '2021-06-01',
    email: 'paulo.mendes@eusebio.ce.gov.br',
    created_at: '2026-03-20T16:30:00.000Z',
    updated_at: '2026-03-20T16:30:00.000Z',
    created_by: 'Pliniocatunda@gmail.com',
  },
];

const DEFAULT_OCCURRENCES: Occurrence[] = [
  {
    id: '1',
    matricula: 'EUS-01042',
    employee_nome: 'Maria das Graças Alencar',
    employee_cargo: 'Professor de Educação Básica II',
    employee_secretaria: 'SME - Secretaria Municipal de Educação',
    tipo: 'Licença Saúde',
    data_inicio: '2026-08-15',
    data_termino: '2026-10-13',
    data_termino_inicial: '2026-10-13',
    quantidade_dias: 60,
    cid: 'F32.1 - Episódio depressivo moderado',
    medico_perito: 'Dr. Marcelo Cavalcante Holanda',
    crm: 'CRM/CE 14.890',
    status: 'Ativa',
    anexo_nome: 'Atestado_Pericia_Oficial_01042.pdf',
    observacoes: 'Servidora apresentou quadro severo de exaustão e depressão moderada decorrente de estresse em sala de aula.',
    parecer_tecnico: 'Junta Médica IPME homologou 60 dias de afastamento integral para tratamento psicoterapêutico e farmacológico. Retorno previsto com reavaliação pericial.',
    prorrogacoes: [],
    created_at: '2026-08-15T14:20:00.000Z',
    updated_at: '2026-08-15T14:20:00.000Z',
    created_by: 'medico.perito@eusebio.ce.gov.br',
  },
  {
    id: '2',
    matricula: 'EUS-02115',
    employee_nome: 'Francisco Antunes de Oliveira',
    employee_cargo: 'Enfermeiro Plantonista',
    employee_secretaria: 'SMS - Secretaria Municipal de Saúde',
    tipo: 'Licença Saúde',
    data_inicio: '2026-07-20',
    data_termino: '2026-10-05',
    data_termino_inicial: '2026-09-02',
    quantidade_dias: 78,
    cid: 'M54.5 - Dor lombar baixa (Lombalgia)',
    medico_perito: 'Dra. Camila Nogueira Dantas',
    crm: 'CRM/CE 19.340',
    status: 'Prorrogada',
    anexo_nome: 'Ressonancia_Lombossacra_02115.pdf',
    observacoes: 'Hérnia de disco L4-L5 incapacitante para movimentação de pacientes em leito hospitalar.',
    parecer_tecnico: 'Licença inicial concedida por 45 dias em 20/07/2026. Prorrogada em 01/09/2026 por mais 33 dias após reavaliação com laudo de ressonância magnética demonstrando compressão radicular ativa.',
    prorrogacoes: [
      {
        id: 'PRORR-2-1',
        sequencial: 1,
        data_anterior_termino: '2026-09-02',
        nova_data_termino: '2026-10-05',
        dias_adicionados: 33,
        dias_totais_acumulados: 78,
        dias_pagos_acumulados: 63,
        motivo: 'Reavaliação pericial com laudo de ressonância magnética demonstrando compressão radicular ativa em L4-L5. Recomendada extensão do repouso e sessões fisioterápicas especializadas.',
        medico_perito: 'Dra. Camila Nogueira Dantas',
        crm: 'CRM/CE 19.340',
        created_at: '2026-09-01T11:15:00.000Z',
        created_by: 'medico.perito@eusebio.ce.gov.br',
      }
    ],
    created_at: '2026-07-20T09:00:00.000Z',
    updated_at: '2026-09-01T11:15:00.000Z',
    created_by: 'medico.perito@eusebio.ce.gov.br',
  },
  {
    id: '3',
    matricula: 'EUS-03089',
    employee_nome: 'Ana Patrícia Gomes da Silva',
    employee_cargo: 'Assistente Administrativo',
    employee_secretaria: 'SEFIN - Secretaria Municipal de Finanças',
    tipo: 'Readaptação',
    data_inicio: '2026-07-10',
    data_termino: '2027-01-06',
    quantidade_dias: 180,
    cid: 'G56.0 - Síndrome do túnel do carpo',
    medico_perito: 'Dr. Roberto Bezerra Filho',
    crm: 'CRM/CE 12.115',
    status: 'Ativa',
    anexo_nome: 'Laudo_Eletroneuromiografia_03089.pdf',
    observacoes: 'Restrição de esforços repetitivos e digitação contínua superior a 2 horas diárias.',
    parecer_tecnico: 'Comissão Especial de Readaptação do IPME definiu remanejamento interno: a servidora foi alocada na recepção ao contribuinte e conferência física de certidões, isenta de digitação ininterrupta.',
    created_at: '2026-07-10T16:45:00.000Z',
    updated_at: '2026-07-10T16:45:00.000Z',
    created_by: 'rh.operador@eusebio.ce.gov.br',
  },
  {
    id: '4',
    matricula: 'EUS-04192',
    employee_nome: 'José Roberto Cavalcante',
    employee_cargo: 'Guarda Municipal 1ª Classe',
    employee_secretaria: 'SMSPC - Secretaria de Segurança Pública e Cidadania',
    tipo: 'Readaptação',
    data_inicio: '2026-06-05',
    data_termino: '2027-06-04',
    quantidade_dias: 365,
    cid: 'M75.1 - Síndrome do manguito rotador',
    medico_perito: 'Dra. Camila Nogueira Dantas',
    crm: 'CRM/CE 19.340',
    status: 'Ativa',
    anexo_nome: 'Laudo_Junta_Medica_Seguranca_04192.pdf',
    observacoes: 'Impossibilitado de realizar rondas externas armadas e carregar colete balístico pesado por mais de 4 horas.',
    parecer_tecnico: 'Parecer favorável à readaptação temporária por 12 meses na Central Integrada de Operações de Segurança (CIOPS Eusébio), operando monitoramento por câmeras de vídeo em ambiente climatizado.',
    created_at: '2026-06-05T09:30:00.000Z',
    updated_at: '2026-06-05T09:30:00.000Z',
    created_by: 'Pliniocatunda@gmail.com',
  },
  {
    id: '5',
    matricula: 'EUS-06114',
    employee_nome: 'Carlos Eduardo de Sousa',
    employee_cargo: 'Motorista de Ambulância',
    employee_secretaria: 'SMS - Secretaria Municipal de Saúde',
    tipo: 'Licença Saúde',
    data_inicio: '2026-05-10',
    data_termino: '2026-08-08',
    quantidade_dias: 90,
    cid: 'S52.5 - Fratura da extremidade inferior do rádio',
    medico_perito: 'Dr. Marcelo Cavalcante Holanda',
    crm: 'CRM/CE 14.890',
    status: 'Concluída',
    anexo_nome: 'Alta_Medica_Ortopedia_06114.pdf',
    observacoes: 'Acidente extra-laboral com fratura em punho direito tratada cirurgicamente com placa de titânio.',
    parecer_tecnico: 'Tratamento fisioterápico concluído com sucesso. Perícia de retorno realizada em 08/08/2026 constatou recuperação completa da força e amplitude de movimento. Apto para reassumir direção de viatura de emergência.',
    created_at: '2026-05-10T11:00:00.000Z',
    updated_at: '2026-08-30T10:15:00.000Z',
    created_by: 'medico.perito@eusebio.ce.gov.br',
  },
];

const DEFAULT_AUDIT_LOGS: AuditLog[] = [
  {
    id: 'audit_001',
    entity_type: 'employee',
    entity_id: 'EUS-01042',
    action: 'UPDATE',
    details: 'Status do servidor alterado de "Ativo" para "Licenciado" devido ao início da Licença Saúde ID 1.',
    changed_by: 'medico.perito@eusebio.ce.gov.br',
    user_role: 'operator',
    timestamp: '2026-08-15T14:20:00.000Z',
  },
  {
    id: 'audit_002',
    entity_type: 'occurrence',
    entity_id: '2',
    action: 'PRORROGAR',
    details: 'Prorrogação de 33 dias homologada pela Dra. Camila Nogueira Dantas para ocorrência ID 2. Novo término: 05/10/2026.',
    changed_by: 'medico.perito@eusebio.ce.gov.br',
    user_role: 'operator',
    timestamp: '2026-09-01T11:15:00.000Z',
  },
  {
    id: 'audit_003',
    entity_type: 'occurrence',
    entity_id: '5',
    action: 'CONCLUIR',
    details: 'Licença médica ID 5 concluída após perícia de retorno. Servidor Carlos Eduardo de Sousa retornou ao status Ativo.',
    changed_by: 'medico.perito@eusebio.ce.gov.br',
    user_role: 'operator',
    timestamp: '2026-08-30T10:15:00.000Z',
  },
  {
    id: 'audit_004',
    entity_type: 'employee',
    entity_id: 'EUS-03089',
    action: 'UPDATE',
    details: 'Servidora Ana Patrícia Gomes da Silva readaptada funcionalmente para atendimento presencial e conferência documental.',
    changed_by: 'rh.operador@eusebio.ce.gov.br',
    user_role: 'operator',
    timestamp: '2026-07-10T16:45:00.000Z',
  },
  {
    id: 'audit_005',
    entity_type: 'user',
    entity_id: 'Pliniocatunda@gmail.com',
    action: 'CREATE',
    details: 'Cadastro e ativação do Superusuário Administrador Geral IPME.',
    changed_by: 'Sistema IPME',
    user_role: 'admin',
    timestamp: '2026-01-01T08:00:00.000Z',
  },
];

const DEFAULT_SECRETARIAS: Secretaria[] = [
  {
    id: 'SEC-SME',
    sigla: 'SME',
    nome: 'Secretaria Municipal de Educação',
    secretario: 'Profa. Josete Maria de Holanda',
    email: 'educacao@eusebio.ce.gov.br',
    telefone: '(85) 3260-1510',
    endereco: 'Rua Irmã Ambrosina, 260 - Centro, Eusébio - CE',
    ativa: true,
    created_at: '2026-01-01T08:00:00.000Z',
    updated_at: '2026-01-01T08:00:00.000Z',
    created_by: 'Sistema IPME',
  },
  {
    id: 'SEC-SMS',
    sigla: 'SMS',
    nome: 'Secretaria Municipal de Saúde',
    secretario: 'Dr. Josué de Castro',
    email: 'saude@eusebio.ce.gov.br',
    telefone: '(85) 3260-1920',
    endereco: 'Av. Eduardo Sá, 150 - Urucunema, Eusébio - CE',
    ativa: true,
    created_at: '2026-01-01T08:00:00.000Z',
    updated_at: '2026-01-01T08:00:00.000Z',
    created_by: 'Sistema IPME',
  },
  {
    id: 'SEC-SEFIN',
    sigla: 'SEFIN',
    nome: 'Secretaria Municipal de Finanças',
    secretario: 'Alexandre Cordeiro Maia',
    email: 'financas@eusebio.ce.gov.br',
    telefone: '(85) 3260-2200',
    endereco: 'Rua Prefeito Almir de Freitas, 10 - Centro, Eusébio - CE',
    ativa: true,
    created_at: '2026-01-01T08:00:00.000Z',
    updated_at: '2026-01-01T08:00:00.000Z',
    created_by: 'Sistema IPME',
  },
  {
    id: 'SEC-SDS',
    sigla: 'SDS',
    nome: 'Secretaria de Desenvolvimento Social',
    secretario: 'Michele Queiroz Rocha',
    email: 'social@eusebio.ce.gov.br',
    telefone: '(85) 3260-3100',
    endereco: 'Rua Carmelita Rebouças, 115 - Centro, Eusébio - CE',
    ativa: true,
    created_at: '2026-01-01T08:00:00.000Z',
    updated_at: '2026-01-01T08:00:00.000Z',
    created_by: 'Sistema IPME',
  },
  {
    id: 'SEC-SEINFRA',
    sigla: 'SEINFRA',
    nome: 'Secretaria de Infraestrutura e Obras',
    secretario: 'Eng. Sebastião Albuquerque',
    email: 'obras@eusebio.ce.gov.br',
    telefone: '(85) 3260-4400',
    endereco: 'Rua José Guimarães, 45 - Parque Havaí, Eusébio - CE',
    ativa: true,
    created_at: '2026-01-01T08:00:00.000Z',
    updated_at: '2026-01-01T08:00:00.000Z',
    created_by: 'Sistema IPME',
  },
  {
    id: 'SEC-SEAD',
    sigla: 'SEAD',
    nome: 'Secretaria de Administração e Planejamento',
    secretario: 'Rodrigo Medeiros Fonteles',
    email: 'administracao@eusebio.ce.gov.br',
    telefone: '(85) 3260-5500',
    endereco: 'Rua Prefeito Almir de Freitas, 10 - Centro, Eusébio - CE',
    ativa: true,
    created_at: '2026-01-01T08:00:00.000Z',
    updated_at: '2026-01-01T08:00:00.000Z',
    created_by: 'Sistema IPME',
  },
  {
    id: 'SEC-SMSPC',
    sigla: 'SMSPC',
    nome: 'Secretaria de Segurança Pública e Cidadania',
    secretario: 'Cel. Lauro Prado',
    email: 'seguranca@eusebio.ce.gov.br',
    telefone: '(85) 3260-6600',
    endereco: 'Av. Eusébio de Queiroz, 2400 - Tamatanduba, Eusébio - CE',
    ativa: true,
    created_at: '2026-01-01T08:00:00.000Z',
    updated_at: '2026-01-01T08:00:00.000Z',
    created_by: 'Sistema IPME',
  },
  {
    id: 'SEC-SECULT',
    sigla: 'SECULT',
    nome: 'Secretaria de Cultura e Turismo',
    secretario: 'Tarcísio da Silva Christiane',
    email: 'cultura@eusebio.ce.gov.br',
    telefone: '(85) 3260-7700',
    endereco: 'Av. Eusébio de Queiroz, 460 - Centro, Eusébio - CE',
    ativa: true,
    created_at: '2026-01-01T08:00:00.000Z',
    updated_at: '2026-01-01T08:00:00.000Z',
    created_by: 'Sistema IPME',
  },
  {
    id: 'SEC-SEMA',
    sigla: 'SEMA',
    nome: 'Secretaria de Meio Ambiente e Urbanismo',
    secretario: 'Bárbara Cavalcante Pontes',
    email: 'meioambiente@eusebio.ce.gov.br',
    telefone: '(85) 3260-8800',
    endereco: 'Rua Edmilson Pinheiro, 80 - Autódromo, Eusébio - CE',
    ativa: true,
    created_at: '2026-01-01T08:00:00.000Z',
    updated_at: '2026-01-01T08:00:00.000Z',
    created_by: 'Sistema IPME',
  },
  {
    id: 'SEC-GAB',
    sigla: 'GAB',
    nome: 'Gabinete do Prefeito',
    secretario: 'Chefe de Gabinete',
    email: 'gabinete@eusebio.ce.gov.br',
    telefone: '(85) 3260-1000',
    endereco: 'Rua Prefeito Almir de Freitas, 10 - Centro, Eusébio - CE',
    ativa: true,
    created_at: '2026-01-01T08:00:00.000Z',
    updated_at: '2026-01-01T08:00:00.000Z',
    created_by: 'Sistema IPME',
  },
  {
    id: 'SEC-IPME',
    sigla: 'IPME',
    nome: 'Instituto de Previdência do Município de Eusébio',
    secretario: 'Diretoria Executiva Previdenciária',
    email: 'atendimento@ipme.ce.gov.br',
    telefone: '(85) 3260-9900',
    endereco: 'Rua Irmã Ambrosina, 85 - Centro, Eusébio - CE',
    ativa: true,
    created_at: '2026-01-01T08:00:00.000Z',
    updated_at: '2026-01-01T08:00:00.000Z',
    created_by: 'Sistema IPME',
  },
];

const DEFAULT_DOCTORS: Doctor[] = [
  {
    id: '1',
    nome: 'Dr. Marcelo Cavalcante Holanda',
    crm: 'CRM/CE 14.892',
    especialidade: 'Medicina do Trabalho / Perícia Médica Oficial',
    vinculo: 'Efetivo',
    is_diretor: true,
    ativo: true,
    created_at: '2026-01-01T08:00:00.000Z',
    updated_at: '2026-01-01T08:00:00.000Z',
    created_by: 'Pliniocatunda@gmail.com',
  },
  {
    id: '2',
    nome: 'Dra. Juliana Vasconcelos Pontes',
    crm: 'CRM/CE 18.234',
    especialidade: 'Clínica Médica / Perícia Previdenciária',
    vinculo: 'Comissionado',
    is_diretor: false,
    ativo: true,
    created_at: '2026-01-05T09:00:00.000Z',
    updated_at: '2026-01-05T09:00:00.000Z',
    created_by: 'Pliniocatunda@gmail.com',
  },
  {
    id: '3',
    nome: 'Dr. Roberto Mendes Sampaio',
    crm: 'CRM/CE 12.450',
    especialidade: 'Ortopedia e Traumatologia',
    vinculo: 'Efetivo',
    is_diretor: false,
    ativo: true,
    created_at: '2026-01-10T10:00:00.000Z',
    updated_at: '2026-01-10T10:00:00.000Z',
    created_by: 'Pliniocatunda@gmail.com',
  },
  {
    id: '4',
    nome: 'Dra. Camila Nogueira Dantas',
    crm: 'CRM/CE 21.089',
    especialidade: 'Psiquiatria Ocupacional',
    vinculo: 'Temporário',
    is_diretor: false,
    ativo: true,
    created_at: '2026-01-15T14:30:00.000Z',
    updated_at: '2026-01-15T14:30:00.000Z',
    created_by: 'Pliniocatunda@gmail.com',
  },
];

export class TenantDatabaseScope {
  private manager: DatabaseManager;
  public readonly tenantId: string;

  constructor(manager: DatabaseManager, tenantId: string) {
    this.manager = manager;
    this.tenantId = tenantId;
  }

  public getEmployees(search?: string, secretaria?: string, status?: string) {
    return this.manager.withTenant(this.tenantId, () => this.manager.getEmployees(search, secretaria, status));
  }
  public getEmployeeByMatricula(matricula: string) {
    return this.manager.withTenant(this.tenantId, () => this.manager.getEmployeeByMatricula(matricula));
  }
  public saveEmployee(emp: any, actorEmail: string, actorRole: 'admin' | 'operator') {
    return this.manager.withTenant(this.tenantId, () => this.manager.saveEmployee(emp, actorEmail, actorRole));
  }
  public deleteEmployee(matricula: string, actorEmail: string, actorRole: 'admin' | 'operator') {
    return this.manager.withTenant(this.tenantId, () => this.manager.deleteEmployee(matricula, actorEmail, actorRole));
  }
  public clearAllEmployees(actorEmail: string, actorRole: 'admin' | 'operator') {
    return this.manager.withTenant(this.tenantId, () => this.manager.clearAllEmployees(actorEmail, actorRole));
  }
  public getOccurrences(matricula?: string, tipo?: string, status?: string, dataInicio?: string, dataTermino?: string) {
    return this.manager.withTenant(this.tenantId, () => this.manager.getOccurrences(matricula, tipo, status, dataInicio, dataTermino));
  }
  public getOccurrenceById(id: string) {
    return this.manager.withTenant(this.tenantId, () => this.manager.getOccurrenceById(id));
  }
  public saveOccurrence(occ: any, actorEmail: string, actorRole: 'admin' | 'operator') {
    return this.manager.withTenant(this.tenantId, () => this.manager.saveOccurrence(occ, actorEmail, actorRole));
  }
  public prorrogarOccurrence(...args: any[]) {
    return this.manager.withTenant(this.tenantId, () => (this.manager.prorrogarOccurrence as any)(...args));
  }
  public concluirOccurrence(...args: any[]) {
    return this.manager.withTenant(this.tenantId, () => (this.manager.concluirOccurrence as any)(...args));
  }
  public retornarTrabalhoOccurrence(...args: any[]) {
    return this.manager.withTenant(this.tenantId, () => (this.manager.retornarTrabalhoOccurrence as any)(...args));
  }
  public converterOccurrenceDefinitiva(...args: any[]) {
    return this.manager.withTenant(this.tenantId, () => (this.manager.converterOccurrenceDefinitiva as any)(...args));
  }
  public converterOccurrencePermanente(...args: any[]) {
    return this.manager.withTenant(this.tenantId, () => (this.manager.converterOccurrencePermanente as any)(...args));
  }
  public cancelarOccurrence(...args: any[]) {
    return this.manager.withTenant(this.tenantId, () => (this.manager.cancelarOccurrence as any)(...args));
  }
  public deleteOccurrence(id: string, actorEmail: string, actorRole: 'admin' | 'operator') {
    return this.manager.withTenant(this.tenantId, () => this.manager.deleteOccurrence(id, actorEmail, actorRole));
  }
  public clearOccurrences(actorEmail: string, actorRole: 'admin' | 'operator') {
    return this.manager.withTenant(this.tenantId, () => this.manager.clearOccurrences(actorEmail, actorRole));
  }
  public getDoctors(search?: string, ativoOnly?: boolean) {
    return this.manager.withTenant(this.tenantId, () => this.manager.getDoctors(search, ativoOnly));
  }
  public getDoctorById(idOrCrm: string) {
    return this.manager.withTenant(this.tenantId, () => this.manager.getDoctorById(idOrCrm));
  }
  public saveDoctor(doc: any, actorEmail: string, actorRole: 'admin' | 'operator') {
    return this.manager.withTenant(this.tenantId, () => this.manager.saveDoctor(doc, actorEmail, actorRole));
  }
  public deleteDoctor(idOrCrm: string, actorEmail: string, actorRole: 'admin' | 'operator') {
    return this.manager.withTenant(this.tenantId, () => this.manager.deleteDoctor(idOrCrm, actorEmail, actorRole));
  }
  public toggleDoctorStatus(id: string, actorEmail: string, actorRole: 'admin' | 'operator') {
    return this.manager.withTenant(this.tenantId, () => this.manager.toggleDoctorStatus(id, actorEmail, actorRole));
  }
  public setDoctorDiretor(id: string, actorEmail: string, actorRole: 'admin' | 'operator') {
    return this.manager.withTenant(this.tenantId, () => this.manager.setDoctorDiretor(id, actorEmail, actorRole));
  }
  public getAgendamentos(search?: string, dataFiltro?: string) {
    return this.manager.withTenant(this.tenantId, () => this.manager.getAgendamentos(search, dataFiltro));
  }
  public saveAgendamento(ag: any, actorEmail: string, actorRole: 'admin' | 'operator') {
    return this.manager.withTenant(this.tenantId, () => this.manager.saveAgendamento(ag, actorEmail, actorRole));
  }
  public deleteAgendamento(id: string, actorEmail: string, actorRole: 'admin' | 'operator') {
    return this.manager.withTenant(this.tenantId, () => this.manager.deleteAgendamento(id, actorEmail, actorRole));
  }
  public getSecretarias(search?: string, ativaOnly?: boolean) {
    return this.manager.withTenant(this.tenantId, () => this.manager.getSecretarias(search, ativaOnly));
  }
  public getSecretariaById(id: string) {
    return this.manager.withTenant(this.tenantId, () => this.manager.getSecretariaById(id));
  }
  public saveSecretaria(sec: any, actorEmail: string, actorRole: 'admin' | 'operator') {
    return this.manager.withTenant(this.tenantId, () => this.manager.saveSecretaria(sec, actorEmail, actorRole));
  }
  public deleteSecretaria(id: string, actorEmail: string, actorRole: 'admin' | 'operator') {
    return this.manager.withTenant(this.tenantId, () => this.manager.deleteSecretaria(id, actorEmail, actorRole));
  }
  public getUsers() {
    return this.manager.withTenant(this.tenantId, () => this.manager.getUsers());
  }
  public saveUser(user: any, actorEmail: string, actorRole: 'admin' | 'operator') {
    return this.manager.withTenant(this.tenantId, () => this.manager.saveUser(user, actorEmail, actorRole));
  }
  public confirmEmail(...args: any[]) {
    return this.manager.withTenant(this.tenantId, () => (this.manager.confirmEmail as any)(...args));
  }
  public resendConfirmationEmail(...args: any[]) {
    return this.manager.withTenant(this.tenantId, () => (this.manager.resendConfirmationEmail as any)(...args));
  }
  public changePassword(...args: any[]) {
    return this.manager.withTenant(this.tenantId, () => (this.manager.changePassword as any)(...args));
  }
  public getMetrics() {
    return this.manager.withTenant(this.tenantId, () => this.manager.getMetrics());
  }
  public getAuditLogs(entityType?: string, search?: string) {
    return this.manager.withTenant(this.tenantId, () => this.manager.getAuditLogs(entityType, search));
  }
  public importCadastroCSV(...args: any[]) {
    return this.manager.withTenant(this.tenantId, () => (this.manager.importCadastroCSV as any)(...args));
  }
}

class DatabaseManager {
  private activeTenantId: string = 'ipme_eusebio';
  private tenantCaches: Map<string, DatabaseSchema> = new Map();
  private tenants: TenantInfo[] = [];

  constructor() {
    this.initTenants();
  }

  public resolveTenant(tenantId?: string): string {
    if (!tenantId || typeof tenantId !== 'string') return 'ipme_eusebio';
    const clean = tenantId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');
    return clean || 'ipme_eusebio';
  }

  private initTenants() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      if (!fs.existsSync(TENANTS_DIR)) {
        fs.mkdirSync(TENANTS_DIR, { recursive: true });
      }

      // 1. Carrega ou cria registro de tenants
      if (fs.existsSync(REGISTRY_FILE)) {
        try {
          const raw = fs.readFileSync(REGISTRY_FILE, 'utf-8');
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            this.tenants = parsed;
          } else {
            this.tenants = [...DEFAULT_TENANTS];
            this.saveRegistry();
          }
        } catch {
          this.tenants = [...DEFAULT_TENANTS];
          this.saveRegistry();
        }
      } else {
        this.tenants = [...DEFAULT_TENANTS];
        this.saveRegistry();
      }

      if (!this.tenants.some(t => t.id === 'ipme_eusebio')) {
        this.tenants.unshift(DEFAULT_TENANTS[0]);
        this.saveRegistry();
      }
      if (!this.tenants.some(t => t.id === 'studio_sandbox')) {
        this.tenants.push(DEFAULT_TENANTS[1]);
        this.saveRegistry();
      }

      // 2. Garante partição de produção: ipme_eusebio.json
      const prodFile = path.join(TENANTS_DIR, 'ipme_eusebio.json');
      if (!fs.existsSync(prodFile)) {
        if (fs.existsSync(DB_FILE)) {
          try {
            fs.copyFileSync(DB_FILE, prodFile);
          } catch (e) {
            console.error('Erro ao migrar base legado para ipme_eusebio:', e);
          }
        }
      }

      // 3. Garante partição de homologação: studio_sandbox.json
      const sandboxFile = path.join(TENANTS_DIR, 'studio_sandbox.json');
      if (!fs.existsSync(sandboxFile)) {
        const sandboxSeed: DatabaseSchema = {
          employees: DEFAULT_EMPLOYEES,
          occurrences: DEFAULT_OCCURRENCES,
          audit_logs: DEFAULT_AUDIT_LOGS,
          users: DEFAULT_USERS,
          secretarias: DEFAULT_SECRETARIAS,
          doctors: DEFAULT_DOCTORS,
        };
        fs.writeFileSync(sandboxFile, JSON.stringify(sandboxSeed, null, 2), 'utf-8');
      }
    } catch (e) {
      console.error('Erro ao inicializar diretório de tenants:', e);
    }
  }

  private saveRegistry() {
    try {
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      fs.writeFileSync(REGISTRY_FILE, JSON.stringify(this.tenants, null, 2), 'utf-8');
    } catch (e) {
      console.error('Erro ao salvar registro de tenants:', e);
    }
  }

  public getTenants(): TenantInfo[] {
    return this.tenants;
  }

  public getTenantById(id: string): TenantInfo | undefined {
    const tid = this.resolveTenant(id);
    return this.tenants.find(t => t.id === tid);
  }

  public saveTenant(tenantData: Partial<TenantInfo> & { nome: string; sigla: string }): TenantInfo {
    const cleanNome = String(tenantData.nome || '').trim();
    const cleanSigla = String(tenantData.sigla || '').trim();
    if (!cleanNome || !cleanSigla) {
      throw new Error('Nome e Sigla do cliente são obrigatórios.');
    }

    const rawId = tenantData.id ? String(tenantData.id) : cleanSigla.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const id = this.resolveTenant(rawId);
    const existingIndex = this.tenants.findIndex(t => t.id === id);
    const now = new Date().toISOString();

    const cleanEndereco = tenantData.endereco !== undefined ? String(tenantData.endereco).trim().slice(0, 250) : undefined;
    const cleanBairro = tenantData.bairro !== undefined ? String(tenantData.bairro).trim().slice(0, 120) : undefined;
    const cleanCep = tenantData.cep !== undefined ? String(tenantData.cep).trim().slice(0, 20) : undefined;
    const cleanTelefone = tenantData.telefone !== undefined ? String(tenantData.telefone).trim().slice(0, 30) : undefined;

    if (existingIndex >= 0) {
      const current = this.tenants[existingIndex];
      const updated: TenantInfo = {
        ...current,
        id: current.id,
        nome: cleanNome.slice(0, 200),
        sigla: cleanSigla.slice(0, 60),
        cnpj: tenantData.cnpj !== undefined ? (String(tenantData.cnpj).trim().slice(0, 30) || '00.000.000/0001-00') : current.cnpj,
        endereco: cleanEndereco !== undefined ? cleanEndereco : (current.endereco || ''),
        bairro: cleanBairro !== undefined ? cleanBairro : (current.bairro || ''),
        cep: cleanCep !== undefined ? cleanCep : (current.cep || ''),
        telefone: cleanTelefone !== undefined ? cleanTelefone : (current.telefone || ''),
        cidade: tenantData.cidade !== undefined ? (String(tenantData.cidade).trim().slice(0, 120) || 'Município Conveniado') : current.cidade,
        uf: tenantData.uf !== undefined ? (String(tenantData.uf).trim().toUpperCase().slice(0, 2) || 'CE') : current.uf,
        ambiente: tenantData.ambiente === 'homologacao' ? 'homologacao' : (tenantData.ambiente === 'producao' ? 'producao' : current.ambiente),
        ativo: tenantData.ativo !== undefined ? Boolean(tenantData.ativo) : current.ativo,
        descricao: tenantData.descricao !== undefined ? String(tenantData.descricao).trim().slice(0, 500) : current.descricao,
        created_at: current.created_at || now,
        updated_at: now,
      };
      this.tenants[existingIndex] = updated;
      this.saveRegistry();
      return updated;
    } else {
      const created: TenantInfo = {
        id,
        nome: cleanNome.slice(0, 200),
        sigla: cleanSigla.slice(0, 60),
        cnpj: tenantData.cnpj?.trim().slice(0, 30) || '00.000.000/0001-00',
        endereco: cleanEndereco || '',
        bairro: cleanBairro || '',
        cep: cleanCep || '',
        telefone: cleanTelefone || '',
        cidade: tenantData.cidade?.trim().slice(0, 120) || 'Município Conveniado',
        uf: tenantData.uf?.trim().toUpperCase().slice(0, 2) || 'CE',
        ambiente: tenantData.ambiente === 'homologacao' ? 'homologacao' : 'producao',
        ativo: tenantData.ativo !== undefined ? Boolean(tenantData.ativo) : true,
        created_at: now,
        updated_at: now,
        descricao: tenantData.descricao?.trim().slice(0, 500) || `Partição de banco de dados isolada para ${cleanNome}.`,
      };
      this.tenants.push(created);
      this.saveRegistry();

      const tenantFile = path.join(TENANTS_DIR, `${id}.json`);
      if (!fs.existsSync(tenantFile)) {
        const seed: DatabaseSchema = {
          employees: [],
          occurrences: [],
          audit_logs: [
            {
              id: `audit_init_${Date.now()}`,
              entity_type: 'user',
              entity_id: id,
              action: 'CREATE',
              details: `Partição de dados isolada criada para o cliente ${created.nome} (${created.sigla}).`,
              changed_by: 'Sistema Multi-Tenant',
              user_role: 'admin',
              timestamp: now,
            }
          ],
          users: DEFAULT_USERS,
          secretarias: DEFAULT_SECRETARIAS,
          doctors: DEFAULT_DOCTORS,
        };
        fs.writeFileSync(tenantFile, JSON.stringify(seed, null, 2), 'utf-8');
      }

      return created;
    }
  }

  public resetSandbox(actorEmail: string): void {
    const sandboxFile = path.join(TENANTS_DIR, 'studio_sandbox.json');
    const sandboxSeed: DatabaseSchema = {
      employees: DEFAULT_EMPLOYEES,
      occurrences: DEFAULT_OCCURRENCES,
      audit_logs: [
        {
          id: `audit_reset_${Date.now()}`,
          entity_type: 'user',
          entity_id: 'studio_sandbox',
          action: 'DELETE',
          details: `Ambiente de Homologação / Testes Studio reinicializado com dados simulados por ${actorEmail}. Produção oficial intacta.`,
          changed_by: actorEmail,
          user_role: 'admin',
          timestamp: new Date().toISOString(),
        }
      ],
      users: DEFAULT_USERS,
      secretarias: DEFAULT_SECRETARIAS,
      doctors: DEFAULT_DOCTORS,
    };
    this.tenantCaches.set('studio_sandbox', sandboxSeed);
    fs.writeFileSync(sandboxFile, JSON.stringify(sandboxSeed, null, 2), 'utf-8');
  }

  public resetEusebioOfficial(actorEmail: string): void {
    const eusebioFile = path.join(TENANTS_DIR, 'ipme_eusebio.json');
    if (fs.existsSync(eusebioFile)) {
      try {
        const raw = fs.readFileSync(eusebioFile, 'utf-8');
        const parsed = JSON.parse(raw);
        this.tenantCaches.set('ipme_eusebio', parsed);
      } catch (err) {
        console.error('Erro ao recarregar dados de ipme_eusebio:', err);
      }
    }
  }

  public withTenant<T>(tenantId: string, fn: () => T): T {

    const prevTenant = this.activeTenantId;
    try {
      this.activeTenantId = this.resolveTenant(tenantId);
      return fn();
    } finally {
      this.activeTenantId = prevTenant;
    }
  }

  public forTenant(tenantId: string = 'ipme_eusebio'): TenantDatabaseScope {
    return new TenantDatabaseScope(this, this.resolveTenant(tenantId));
  }

  private get data(): DatabaseSchema {
    return this.getData(this.activeTenantId);
  }

  private getData(tenantId?: string): DatabaseSchema {
    const tid = this.resolveTenant(tenantId || this.activeTenantId);
    if (!this.tenantCaches.has(tid)) {
      this.tenantCaches.set(tid, this.load(tid));
    }
    return this.tenantCaches.get(tid)!;
  }

  private load(tenantId: string = 'ipme_eusebio'): DatabaseSchema {
    const tid = this.resolveTenant(tenantId);
    const tenantFile = path.join(TENANTS_DIR, `${tid}.json`);

    try {
      if (!fs.existsSync(TENANTS_DIR)) {
        fs.mkdirSync(TENANTS_DIR, { recursive: true });
      }

      let fileToRead = tenantFile;
      if (!fs.existsSync(fileToRead)) {
        const altSrcPath = path.resolve(__dirname, `../data/tenants/${tid}.json`);
        if (fs.existsSync(altSrcPath)) {
          fileToRead = altSrcPath;
        } else if (tid === 'ipme_eusebio' && fs.existsSync(DB_FILE)) {
          fileToRead = DB_FILE;
        }
      }

      if (fs.existsSync(fileToRead)) {
        const raw = fs.readFileSync(fileToRead, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.employees) && Array.isArray(parsed.occurrences)) {
          let needsSave = false;

          // Sanitização de secretarias corrompidas com CPF
          if (parsed.secretarias && Array.isArray(parsed.secretarias)) {
            const initialCount = parsed.secretarias.length;
            parsed.secretarias = parsed.secretarias.filter((s: Secretaria) => 
              !/SEC-\d{3}\.\d{3}\.\d{3}-\d{2}/.test(s.id) &&
              !/\d{3}\.\d{3}\.\d{3}-\d{2}/.test(s.sigla) &&
              !/^\d{3}$/.test(s.nome)
            );
            if (parsed.secretarias.length !== initialCount) {
              needsSave = true;
            }
          }

          if (!parsed.secretarias || !Array.isArray(parsed.secretarias) || parsed.secretarias.length === 0) {
            parsed.secretarias = DEFAULT_SECRETARIAS;
            needsSave = true;
          }

          if (!parsed.doctors || !Array.isArray(parsed.doctors) || parsed.doctors.length === 0) {
            parsed.doctors = DEFAULT_DOCTORS;
            needsSave = true;
          }

          if (!parsed.agendamentos || !Array.isArray(parsed.agendamentos)) {
            parsed.agendamentos = [];
          }

          // Normalize doctor IDs to clean sequential numbers (1, 2, 3...)
          if (parsed.doctors && Array.isArray(parsed.doctors)) {
            let docSeq = 1;
            let hasDiretor = parsed.doctors.some((d: Doctor) => d.is_diretor === true);
            for (const doc of parsed.doctors) {
              if (doc.id && (doc.id.includes('DOC-') || isNaN(Number(doc.id)))) {
                const match = doc.id.match(/\d+$/);
                doc.id = match ? String(parseInt(match[0], 10)) : String(docSeq);
                needsSave = true;
              }
              const currentDocNum = parseInt(doc.id, 10);
              if (!isNaN(currentDocNum) && currentDocNum >= docSeq) {
                docSeq = currentDocNum + 1;
              }
              if (!doc.vinculo) {
                if (doc.nome?.includes('Juliana')) {
                  doc.vinculo = 'Comissionado';
                } else if (doc.nome?.includes('Camila')) {
                  doc.vinculo = 'Temporário';
                } else {
                  doc.vinculo = 'Efetivo';
                }
                needsSave = true;
              }
              if (doc.is_diretor === undefined) {
                doc.is_diretor = false;
                needsSave = true;
              }
            }
            if (!hasDiretor && parsed.doctors.length > 0) {
              const marcelo = parsed.doctors.find((d: Doctor) => d.nome?.includes('Marcelo')) || parsed.doctors[0];
              marcelo.is_diretor = true;
              needsSave = true;
            }
          }

          if (parsed.users && Array.isArray(parsed.users)) {
            let hasPresidente = parsed.users.some((u: AppUser) => u.is_presidente === true);
            for (const u of parsed.users) {
              if (u.email_verified !== true) {
                u.email_verified = true;
                needsSave = true;
              }
              if (u.email.toLowerCase() === 'pliniocatunda@gmail.com') {
                if (!u.password) {
                  u.password = 'IpmeMaster@2026';
                  needsSave = true;
                }
                if (!u.cargo || u.cargo.includes('Administrador')) {
                  u.cargo = 'Diretor-Presidente do IPME';
                  needsSave = true;
                }
                if (!u.funcao_pericial) {
                  u.funcao_pericial = 'Diretor-Presidente do Instituto';
                  needsSave = true;
                }
                if (!hasPresidente) {
                  u.is_presidente = true;
                  hasPresidente = true;
                  needsSave = true;
                }
              }
            }
            if (!hasPresidente && parsed.users.length > 0) {
              parsed.users[0].is_presidente = true;
              needsSave = true;
            }
          }

          let seqCounter = 1;
          for (const occ of parsed.occurrences) {
            if (occ.id && (occ.id.includes('LIC-') || occ.id.includes('READ-') || isNaN(Number(occ.id)))) {
              const oldId = occ.id;
              const match = oldId.match(/\d+$/);
              const newId = match ? String(parseInt(match[0], 10)) : String(seqCounter);
              occ.id = newId;
              needsSave = true;
            }
            const currentNum = parseInt(occ.id, 10);
            if (!isNaN(currentNum) && currentNum >= seqCounter) {
              seqCounter = currentNum + 1;
            }

            if (!occ.prorrogacoes) {
              occ.prorrogacoes = [];
              needsSave = true;
            }
            if (!occ.data_termino_inicial) {
              occ.data_termino_inicial = occ.data_termino;
              needsSave = true;
            }

            const emp = parsed.employees?.find((e: Employee) => e.matricula === occ.matricula);
            const rawSec = occ.employee_secretaria || emp?.secretaria;
            if (rawSec) {
              const norm = normalizeSecretaria(rawSec, parsed.secretarias || []);
              if (occ.employee_secretaria !== norm.canonicalKey) {
                occ.employee_secretaria = norm.canonicalKey;
                needsSave = true;
              }
            }
          }

          // Normaliza secretarias de servidores existentes
          if (parsed.employees && Array.isArray(parsed.employees)) {
            const secCatalog = parsed.secretarias || [];
            for (const emp of parsed.employees) {
              if (emp.secretaria) {
                const norm = normalizeSecretaria(emp.secretaria, secCatalog);
                if (emp.secretaria !== norm.canonicalKey) {
                  emp.secretaria = norm.canonicalKey;
                  needsSave = true;
                }
              }
            }
          }

          if (needsSave || !fs.existsSync(tenantFile)) {
            this.saveTenantToDisk(tid, parsed);
          }
          return parsed;
        }
      }
    } catch (e) {
      console.error(`Error loading database for tenant ${tid}, initializing fresh seed:`, e);
    }

    const initial: DatabaseSchema = {
      employees: tid === 'studio_sandbox' ? DEFAULT_EMPLOYEES : [],
      occurrences: tid === 'studio_sandbox' ? DEFAULT_OCCURRENCES : [],
      audit_logs: DEFAULT_AUDIT_LOGS,
      users: DEFAULT_USERS,
      secretarias: DEFAULT_SECRETARIAS,
      doctors: DEFAULT_DOCTORS,
      agendamentos: [],
    };
    this.saveTenantToDisk(tid, initial);
    return initial;
  }

  private saveToDisk(dataToSave: DatabaseSchema) {
    this.saveTenantToDisk(this.activeTenantId, dataToSave);
  }

  private saveTenantToDisk(tenantId: string, dataToSave: DatabaseSchema) {
    const tid = this.resolveTenant(tenantId);
    try {
      if (!fs.existsSync(TENANTS_DIR)) {
        fs.mkdirSync(TENANTS_DIR, { recursive: true });
      }
      this.tenantCaches.set(tid, dataToSave);
      const tenantFile = path.join(TENANTS_DIR, `${tid}.json`);
      const tmp = `${tenantFile}.tmp`;
      fs.writeFileSync(tmp, JSON.stringify(dataToSave, null, 2), 'utf-8');
      fs.renameSync(tmp, tenantFile);

      // Sincroniza DB_FILE se for a base de produção
      if (tid === 'ipme_eusebio') {
        try {
          const dbTmp = `${DB_FILE}.tmp`;
          fs.writeFileSync(dbTmp, JSON.stringify(dataToSave, null, 2), 'utf-8');
          fs.renameSync(dbTmp, DB_FILE);
        } catch {}
      }
    } catch (e) {
      console.error(`Error writing database for tenant ${tid} to disk:`, e);
    }
  }

  public getEmployees(search?: string, secretaria?: string, status?: string): Employee[] {
    let list = [...this.data.employees];
    if (secretaria && secretaria !== 'ALL') {
      const secNorm = secretaria.toLowerCase().trim();
      list = list.filter(e => e && String(e.secretaria || '').toLowerCase().includes(secNorm));
    }
    if (status && status !== 'ALL') {
      list = list.filter(e => e && e.status === status);
    }
    if (search && search.trim()) {
      const q = search.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      const qClean = search.replace(/\D/g, '');
      list = list.filter(e => {
        if (!e) return false;
        const matchMatricula = String(e.matricula || '').toLowerCase().includes(q);
        const matchNome = String(e.nome || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q);
        const matchCpf = (qClean.length > 0 && String(e.cpf || '').replace(/\D/g, '').includes(qClean)) || String(e.cpf || '').toLowerCase().includes(q);
        const matchCargo = String(e.cargo || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q);
        return matchMatricula || matchNome || matchCpf || matchCargo;
      });
    }
    return list.sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || '')));
  }

  public getEmployeeByMatricula(matricula: string): Employee | undefined {
    return this.data.employees.find(e => e.matricula.toUpperCase() === matricula.toUpperCase());
  }

  public saveEmployee(employee: Partial<Employee> & { matricula: string; nome: string; cpf: string }, actorEmail: string, actorRole: 'admin' | 'operator'): Employee {
    const rawMatricula = String(employee.matricula || '').trim().toUpperCase();
    const cleanMatricula = formatarMatricula(rawMatricula);
    const cleanCpf = limparCaracteres(employee.cpf || '');

    const existingIndex = this.data.employees.findIndex(
      e => formatarMatricula(e.matricula) === cleanMatricula
    );
    const now = new Date().toISOString();
    const normalizedSec = employee.secretaria
      ? normalizeSecretaria(employee.secretaria, this.data.secretarias).canonicalKey
      : 'SME - SECRETARIA DE EDUCACAO';

    if (existingIndex >= 0) {
      const existing = this.data.employees[existingIndex];
      const updated: Employee = {
        ...existing,
        ...employee,
        secretaria: normalizedSec,
        matricula: cleanMatricula,
        cpf: employee.cpf ? formatarCPF(employee.cpf) : existing.cpf,
        updated_at: now,
      };
      this.data.employees[existingIndex] = updated;

      // Sincroniza também ocorrências do servidor
      for (const occ of this.data.occurrences) {
        if (formatarMatricula(occ.matricula) === cleanMatricula) {
          occ.employee_secretaria = normalizedSec;
        }
      }

      this.addAuditLog({
        entity_type: 'employee',
        entity_id: updated.matricula,
        action: 'UPDATE',
        details: `Dados do servidor ${updated.nome} (Matrícula: ${updated.matricula}) foram atualizados.`,
        changed_by: actorEmail,
        user_role: actorRole,
      });

      this.saveToDisk(this.data);
      return updated;
    } else {
      // Regra de integridade: Matrícula exclusiva
      const existingSameMatricula = this.data.employees.find(
        e => formatarMatricula(e.matricula) === cleanMatricula
      );
      if (existingSameMatricula) {
        throw new Error(`A Matrícula ${cleanMatricula} já está vinculada ao servidor ${existingSameMatricula.nome}. A matrícula deve ser exclusiva.`);
      }

      const created: Employee = {
        matricula: cleanMatricula,
        nome: employee.nome.trim(),
        cpf: employee.cpf ? formatarCPF(employee.cpf) : '',
        telefone: employee.telefone || '',
        secretaria: normalizedSec,
        setor: employee.setor || 'Geral',
        cargo: employee.cargo || 'Servidor Municipal',
        status: employee.status || 'Ativo',
        data_admissao: employee.data_admissao || now.split('T')[0],
        email: employee.email || '',
        created_at: now,
        updated_at: now,
        created_by: actorEmail,
      };
      this.data.employees.push(created);

      this.addAuditLog({
        entity_type: 'employee',
        entity_id: created.matricula,
        action: 'CREATE',
        details: `Novo servidor cadastrado: ${created.nome} (${created.matricula}), Cargo: ${created.cargo}, Secretaria: ${created.secretaria}.`,
        changed_by: actorEmail,
        user_role: actorRole,
      });

      this.saveToDisk(this.data);
      return created;
    }
  }

  public deleteEmployee(matricula: string, actorEmail: string, actorRole: 'admin' | 'operator'): boolean {
    if (actorRole !== 'admin') {
      throw new Error('Apenas Administradores podem excluir cadastros de servidores.');
    }
    const emp = this.getEmployeeByMatricula(matricula);
    if (!emp) return false;

    // Check if there are active occurrences
    const activeOccurrences = this.data.occurrences.filter(
      o => o.matricula.toUpperCase() === matricula.toUpperCase() && (o.status === 'Ativa' || o.status === 'Prorrogada')
    );
    if (activeOccurrences.length > 0) {
      throw new Error(`Não é possível excluir o servidor ${emp.nome} pois existem afastamentos ativos vinculados a ele.`);
    }

    this.data.employees = this.data.employees.filter(e => e.matricula.toUpperCase() !== matricula.toUpperCase());

    this.addAuditLog({
      entity_type: 'employee',
      entity_id: matricula,
      action: 'DELETE',
      details: `Servidor ${emp.nome} (${matricula}) excluído permanentemente pelo administrador.`,
      changed_by: actorEmail,
      user_role: actorRole,
    });

    this.saveToDisk(this.data);
    return true;
  }

  public clearAllEmployees(actorEmail: string, actorRole: 'admin' | 'operator'): { deletedEmployees: number; deletedOccurrences: number } {
    const deletedEmployees = this.data.employees.length;
    const deletedOccurrences = this.data.occurrences.length;

    this.data.employees = [];
    this.data.occurrences = [];

    this.addAuditLog({
      entity_type: 'employee',
      entity_id: 'ALL',
      action: 'DELETE',
      details: `Limpeza geral de cadastro: ${deletedEmployees} servidores e ${deletedOccurrences} ocorrências foram apagados para início de homologação com dados reais.`,
      changed_by: actorEmail,
      user_role: actorRole,
    });

    this.saveToDisk(this.data);
    return { deletedEmployees, deletedOccurrences };
  }

  public getOccurrences(matricula?: string, tipo?: string, status?: string, dataInicio?: string, dataTermino?: string): Occurrence[] {
    let list = [...this.data.occurrences];

    if (matricula && matricula !== 'ALL') {
      list = list.filter(o => o.matricula.toUpperCase() === matricula.toUpperCase());
    }
    if (tipo && tipo !== 'ALL') {
      list = list.filter(o => o.tipo === tipo);
    }
    if (status && status !== 'ALL') {
      list = list.filter(o => o.status === status);
    }
    if (dataInicio) {
      list = list.filter(o => o.data_inicio >= dataInicio);
    }
    if (dataTermino) {
      list = list.filter(o => o.data_termino <= dataTermino);
    }

    // Attach latest employee metadata
    return list
      .map(o => {
        const emp = this.getEmployeeByMatricula(o.matricula);
        return {
          ...o,
          employee_nome: emp ? emp.nome : o.employee_nome,
          employee_cargo: emp ? emp.cargo : o.employee_cargo,
          employee_secretaria: normalizeSecretaria(emp ? emp.secretaria : o.employee_secretaria, this.data.secretarias).canonicalKey,
        };
      })
      .sort((a, b) => {
        const numA = parseInt(a.id.replace(/\D/g, ""), 10);
        const numB = parseInt(b.id.replace(/\D/g, ""), 10);
        if (!isNaN(numA) && !isNaN(numB) && numA !== numB) {
          return numA - numB;
        }
        return a.id.localeCompare(b.id, undefined, { numeric: true });
      });
  }

  public getOccurrenceById(id: string): Occurrence | undefined {
    const occ = this.data.occurrences.find(o => o.id === id);
    if (!occ) return undefined;
    const emp = this.getEmployeeByMatricula(occ.matricula);
    return {
      ...occ,
      employee_nome: emp ? emp.nome : occ.employee_nome,
      employee_cargo: emp ? emp.cargo : occ.employee_cargo,
      employee_secretaria: emp ? emp.secretaria : occ.employee_secretaria,
    };
  }

  public saveOccurrence(occurrenceData: Partial<Occurrence> & { matricula: string; tipo: OccurrenceType; data_inicio: string; data_termino: string }, actorEmail: string, actorRole: 'admin' | 'operator'): Occurrence {
    const employee = this.getEmployeeByMatricula(occurrenceData.matricula);
    if (!employee) {
      throw new Error(`Servidor com matrícula ${occurrenceData.matricula} não encontrado.`);
    }

    const now = new Date().toISOString();
    const days = occurrenceData.quantidade_dias || this.calculateDays(occurrenceData.data_inicio, occurrenceData.data_termino);

    if (occurrenceData.id) {
      // Update
      const index = this.data.occurrences.findIndex(o => o.id === occurrenceData.id);
      if (index === -1) throw new Error('Ocorrência não encontrada.');
      const existing = this.data.occurrences[index];

      if (occurrenceData.tipo === 'Licença Definitiva' && occurrenceData.data_concessao && occurrenceData.data_termino) {
        if (occurrenceData.data_concessao <= occurrenceData.data_termino) {
          throw new Error(`A licença permanente não poderá ser concedida dentro do prazo vigente de licença (término em ${occurrenceData.data_termino}). A Data da Concessão deve ser posterior a essa data.`);
        }
      }

      const updated: Occurrence = {
        ...existing,
        ...occurrenceData,
        quantidade_dias: days,
        employee_nome: employee.nome,
        employee_cargo: employee.cargo,
        employee_secretaria: employee.secretaria,
        updated_at: now,
      };

      this.data.occurrences[index] = updated;
      this.syncEmployeeStatus(employee.matricula);

      this.addAuditLog({
        entity_type: 'occurrence',
        entity_id: updated.id,
        action: 'UPDATE',
        details: `Atualização da ocorrência ${updated.id} (${updated.tipo}) vinculada ao servidor ${employee.nome}. Status: ${updated.status}.`,
        changed_by: actorEmail,
        user_role: actorRole,
      });

      this.saveToDisk(this.data);
      return updated;
    } else {
      // Regra de Negócio: Licença Definitiva não pode ser criada diretamente como nova ocorrência
      if (occurrenceData.tipo === 'Licença Definitiva') {
        throw new Error('A Licença Definitiva não pode ser cadastrada diretamente como uma nova ocorrência. Ela deve ser originada a partir da transformação de uma licença já ativa ou prorrogada com a devida Data da Concessão.');
      }

      // Regra de Integridade: Não permitir criar nova licença se o servidor já tiver uma licença com status Ativa ou Prorrogada (mesmo em atraso)
      const existingActiveOcc = this.data.occurrences.find(
        o => o.matricula.toUpperCase() === employee.matricula.toUpperCase() &&
             (o.status === 'Ativa' || o.status === 'Prorrogada')
      );
      if (existingActiveOcc) {
        const isAtrasado = existingActiveOcc.data_termino < new Date().toISOString().split('T')[0];
        const atrasoMsg = isAtrasado ? ' (atualmente com previsão de retorno em atraso)' : '';
        throw new Error(
          `Bloqueio de Integridade: O servidor ${employee.nome} (${employee.matricula}) já possui um afastamento ativo em andamento (Ocorrência Nº ${existingActiveOcc.id} - ${existingActiveOcc.tipo}${atrasoMsg}, término previsto: ${existingActiveOcc.data_termino}). Para garantir a integridade cadastral e evitar sobreposição de licenças, conclua a perícia de retorno, homologue a prorrogação ou cancele o afastamento existente antes de registrar uma nova licença.`
        );
      }

      // Create - Unique sequential numeric ID without prefix
      let maxId = 0;
      for (const o of this.data.occurrences) {
        const num = parseInt(o.id.replace(/\D/g, ''), 10);
        if (!isNaN(num) && num > maxId) {
          maxId = num;
        }
      }
      const nextId = String(maxId + 1);

      const created: Occurrence = {
        id: nextId,
        matricula: employee.matricula,
        employee_nome: employee.nome,
        employee_cargo: employee.cargo,
        employee_secretaria: normalizeSecretaria(employee.secretaria, this.data.secretarias).canonicalKey,
        tipo: occurrenceData.tipo,
        data_inicio: occurrenceData.data_inicio,
        data_termino: occurrenceData.data_termino,
        data_termino_inicial: occurrenceData.data_termino,
        quantidade_dias: days,
        cid: occurrenceData.cid || '',
        medico_perito: occurrenceData.medico_perito || 'Junta Médica Oficial IPME',
        crm: occurrenceData.crm || 'CRM/CE',
        status: occurrenceData.status || 'Ativa',
        anexo_url: occurrenceData.anexo_url || '',
        anexo_nome: occurrenceData.anexo_nome || '',
        observacoes: occurrenceData.observacoes || '',
        parecer_tecnico: occurrenceData.parecer_tecnico || '',
        prorrogacoes: [],
        created_at: now,
        updated_at: now,
        created_by: actorEmail,
      };

      this.data.occurrences.push(created);
      this.syncEmployeeStatus(employee.matricula);

      this.addAuditLog({
        entity_type: 'occurrence',
        entity_id: created.id,
        action: 'CREATE',
        details: `Novo registro de ${created.tipo} aberto para ${employee.nome} (${employee.matricula}). Período: ${created.data_inicio} até ${created.data_termino} (${created.quantidade_dias} dias).`,
        changed_by: actorEmail,
        user_role: actorRole,
      });

      this.saveToDisk(this.data);
      return created;
    }
  }

  public prorrogarOccurrence(id: string, novaDataTermino: string, motivo: string, medico: string, crm: string, actorEmail: string, actorRole: 'admin' | 'operator'): Occurrence {
    const occ = this.getOccurrenceById(id);
    if (!occ) throw new Error('Ocorrência não encontrada.');

    const oldTermino = occ.data_termino;
    const now = new Date().toISOString();
    const newDays = this.calculateDays(occ.data_inicio, novaDataTermino);

    // Initialise prorrogacoes array if not exists
    if (!occ.prorrogacoes) {
      occ.prorrogacoes = [];
    }
    if (!occ.data_termino_inicial) {
      occ.data_termino_inicial = oldTermino;
    }

    // Calculate added days and new paid days
    const addedDays = Math.max(1, Math.round((new Date(novaDataTermino + 'T12:00:00').getTime() - new Date(oldTermino + 'T12:00:00').getTime()) / (1000 * 60 * 60 * 24)));
    const diasPagosAcumulados = Math.max(0, newDays - 15);

    const sequencial = occ.prorrogacoes.length + 1;
    const extensionRecord = {
      id: `PRORR-${occ.id}-${sequencial}`,
      sequencial,
      data_anterior_termino: oldTermino,
      nova_data_termino: novaDataTermino,
      dias_adicionados: addedDays,
      dias_totais_acumulados: newDays,
      dias_pagos_acumulados: diasPagosAcumulados,
      motivo: motivo || 'Necessidade de continuidade do tratamento médico prescrito.',
      medico_perito: medico || occ.medico_perito,
      crm: crm || occ.crm,
      created_at: now,
      created_by: actorEmail,
    };

    occ.prorrogacoes.push(extensionRecord);
    occ.status = 'Prorrogada';
    occ.data_termino = novaDataTermino;
    occ.quantidade_dias = newDays;
    occ.updated_at = now;
    if (medico) occ.medico_perito = medico;
    if (crm) occ.crm = crm;

    const dataHoraBR = new Date().toLocaleDateString('pt-BR');
    const notaProrrogacao = `\n[${sequencial}ª Prorrogação em ${dataHoraBR} por ${actorEmail}]: Data de término estendida de ${oldTermino} para ${novaDataTermino} (+${addedDays} dias, total ${newDays}d). Perito: ${extensionRecord.medico_perito} (${extensionRecord.crm}). Motivo: ${motivo}`;
    occ.parecer_tecnico = (occ.parecer_tecnico || '') + notaProrrogacao;

    const index = this.data.occurrences.findIndex(o => o.id === id);
    this.data.occurrences[index] = occ;

    this.syncEmployeeStatus(occ.matricula);

    this.addAuditLog({
      entity_type: 'occurrence',
      entity_id: occ.id,
      action: 'PRORROGAR',
      details: `${sequencial}ª Prorrogação da ${occ.tipo} Nº ${occ.id} concedida até ${novaDataTermino} (+${addedDays} dias, total ${newDays}d, ${diasPagosAcumulados}d pagos). Perito: ${extensionRecord.medico_perito}. Motivo: ${motivo}.`,
      changed_by: actorEmail,
      user_role: actorRole,
      diff: {
        before: { data_termino: oldTermino, quantidade_dias: occ.quantidade_dias - addedDays },
        after: { data_termino: novaDataTermino, quantidade_dias: newDays, dias_adicionados: addedDays, prorrogacao_id: extensionRecord.id }
      }
    });

    this.saveToDisk(this.data);
    return occ;
  }

  public concluirOccurrence(
    id: string,
    parecerFinal: string,
    actorEmail: string,
    actorRole: 'admin' | 'operator',
    dataConcessao?: string,
    atoConcessao?: string,
    dataConclusao?: string
  ): Occurrence {
    const occ = this.getOccurrenceById(id);
    if (!occ) throw new Error('Ocorrência não encontrada.');

    const now = new Date().toISOString();
    const dataHoraBR = new Date().toLocaleDateString('pt-BR');
    const isDefinitiva = occ.tipo === 'Licença Definitiva';
    const isReadaptacao = occ.tipo === 'Readaptação' || occ.tipo === 'Readaptação Permanente';

    if (isDefinitiva) {
      if (!dataConcessao || !dataConcessao.trim()) {
        throw new Error('A Data de Concessão é obrigatória para a conclusão e arquivamento da Licença Definitiva.');
      }
      occ.data_concessao = dataConcessao.trim();
      if (atoConcessao && atoConcessao.trim()) {
        occ.ato_concessao = atoConcessao.trim();
      }
      occ.status = 'Arquivado';
      occ.updated_at = now;
      occ.parecer_tecnico = (occ.parecer_tecnico || '') + `\n[Conclusão / Arquivamento em ${dataHoraBR} por ${actorEmail}]: Homologada a aposentadoria definitiva do servidor. Data de Concessão: ${occ.data_concessao}. Ato: ${occ.ato_concessao || 'N/A'}. Parecer: ${parecerFinal || 'Afastamento definitivo homologado em perícia oficial.'}`;

      const index = this.data.occurrences.findIndex(o => o.id === id);
      this.data.occurrences[index] = occ;

      this.syncEmployeeStatus(occ.matricula);

      this.addAuditLog({
        entity_type: 'occurrence',
        entity_id: occ.id,
        action: 'ARQUIVAR',
        details: `Conclusão e arquivamento definitivo da Licença Definitiva Nº ${occ.id} (Aposentadoria homologada). Data de Concessão: ${occ.data_concessao}. Ato: ${occ.ato_concessao || 'N/A'}. Parecer: ${parecerFinal}.`,
        changed_by: actorEmail,
        user_role: actorRole,
      });
    } else if (isReadaptacao) {
      const cleanDate = (dataConclusao || '').trim().split('T')[0];
      if (!cleanDate || !/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
        throw new Error(`A Data de Conclusão é obrigatória para encerrar a ocorrência de ${occ.tipo}.`);
      }
      if (occ.data_inicio && cleanDate < occ.data_inicio.split('T')[0]) {
        throw new Error(`A Data de Conclusão (${formatarDataBR(cleanDate)}) não pode ser anterior à data de início (${formatarDataBR(occ.data_inicio)}).`);
      }

      const prevTermino = occ.data_termino;
      if (!occ.data_termino_inicial) {
        occ.data_termino_inicial = prevTermino;
      }
      occ.data_retorno = cleanDate;
      occ.data_termino = cleanDate;
      occ.quantidade_dias = calcularQuantidadeDias(occ.data_inicio.split('T')[0], cleanDate);
      occ.status = 'Concluída';
      occ.updated_at = now;

      const obsPrevisao = occ.tipo === 'Readaptação Permanente'
        ? 'Originalmente permanente'
        : prevTermino && prevTermino.split('T')[0] !== cleanDate
          ? `Previsão original: ${formatarDataBR(prevTermino)}`
          : `Confirmada na data prevista (${formatarDataBR(prevTermino)})`;

      const conclusaoNote = `[Conclusão Confirmada em ${dataHoraBR} por ${actorEmail}]: Encerramento efetivo em ${formatarDataBR(cleanDate)} (${obsPrevisao}). Duração efetiva: ${occ.quantidade_dias} dia(s). ${parecerFinal ? `Parecer: ${parecerFinal}` : ''}`.trim();
      occ.parecer_tecnico = (occ.parecer_tecnico ? occ.parecer_tecnico + '\n' : '') + conclusaoNote;

      const index = this.data.occurrences.findIndex(o => o.id === id);
      this.data.occurrences[index] = occ;

      // Restore employee status if no other active occurrence exists
      this.syncEmployeeStatus(occ.matricula);

      this.addAuditLog({
        entity_type: 'occurrence',
        entity_id: occ.id,
        action: 'CONCLUIR',
        details: `Conclusão da ${occ.tipo} Nº ${occ.id} em ${formatarDataBR(cleanDate)} (${obsPrevisao}). Duração efetiva: ${occ.quantidade_dias} dia(s). Parecer: ${parecerFinal || 'Encerramento confirmado.'}`,
        changed_by: actorEmail,
        user_role: actorRole,
      });
    } else {
      occ.status = 'Concluída';
      occ.updated_at = now;
      occ.parecer_tecnico = (occ.parecer_tecnico || '') + `\n[Conclusão em ${dataHoraBR}]: ${parecerFinal || 'Perícia de retorno realizada. Servidor apto.'}`;

      const index = this.data.occurrences.findIndex(o => o.id === id);
      this.data.occurrences[index] = occ;

      // Restore employee status if no other active occurrence exists
      this.syncEmployeeStatus(occ.matricula);

      this.addAuditLog({
        entity_type: 'occurrence',
        entity_id: occ.id,
        action: 'CONCLUIR',
        details: `Conclusão e encerramento pericial da ${occ.tipo} ${occ.id}. Parecer: ${parecerFinal}.`,
        changed_by: actorEmail,
        user_role: actorRole,
      });
    }

    this.saveToDisk(this.data);
    return occ;
  }

  public retornarTrabalhoOccurrence(
    id: string,
    dataRetorno: string,
    motivoRetorno: string,
    medico: string,
    crm: string,
    atoReversao: string,
    actorEmail: string,
    actorRole: 'admin' | 'operator'
  ): Occurrence {
    const occ = this.getOccurrenceById(id);
    if (!occ) throw new Error('Ocorrência não encontrada.');

    if (occ.tipo !== 'Licença Definitiva') {
      throw new Error('A ação de Retorno ao Trabalho por reversão pericial aplica-se à Licença Definitiva.');
    }

    if (!dataRetorno || !dataRetorno.trim()) {
      throw new Error('A Data do Retorno ao Trabalho é obrigatória.');
    }

    const now = new Date().toISOString();
    const dataHoraBR = new Date().toLocaleDateString('pt-BR');

    occ.status = 'Concluída';
    occ.data_retorno = dataRetorno.trim();
    occ.motivo_retorno = motivoRetorno?.trim() || 'Reversão pericial homologada pela Junta Médica Oficial.';
    occ.updated_at = now;
    if (medico) occ.medico_perito = medico;
    if (crm) occ.crm = crm;

    occ.parecer_tecnico = (occ.parecer_tecnico || '') + `\n[Reversão / Retorno ao Trabalho em ${dataHoraBR} por ${actorEmail}]: Reversão homologada com retorno às atividades funcionais em ${occ.data_retorno}. Ato: ${atoReversao || 'N/A'}. Perito: ${occ.medico_perito} (${occ.crm}). Parecer: ${occ.motivo_retorno}`;

    const index = this.data.occurrences.findIndex(o => o.id === id);
    this.data.occurrences[index] = occ;

    // Sincroniza o servidor para Ativo
    this.syncEmployeeStatus(occ.matricula);

    this.addAuditLog({
      entity_type: 'occurrence',
      entity_id: occ.id,
      action: 'RETORNO_TRABALHO',
      details: `Reversão pericial e retorno ao trabalho da Licença Definitiva Nº ${occ.id} (Servidor: ${occ.employee_nome}). Data de Retorno: ${occ.data_retorno}. Perito: ${occ.medico_perito} (${occ.crm}).`,
      changed_by: actorEmail,
      user_role: actorRole,
    });

    this.saveToDisk(this.data);
    return occ;
  }

  public converterOccurrenceDefinitiva(
    id: string,
    dataConcessao: string,
    atoConcessao: string,
    motivo: string,
    medico: string,
    crm: string,
    parecerTecnico: string,
    actorEmail: string,
    actorRole: 'admin' | 'operator'
  ): Occurrence {
    const occ = this.getOccurrenceById(id);
    if (!occ) throw new Error('Ocorrência não encontrada.');

    if (occ.status !== 'Ativa' && occ.status !== 'Prorrogada') {
      throw new Error(`Apenas licenças com status Ativa ou Prorrogada podem ser convertidas em definitiva. Status atual: ${occ.status}.`);
    }

    if (!dataConcessao || !dataConcessao.trim()) {
      throw new Error('A Data da Concessão é obrigatória para tornar a licença definitiva.');
    }

    // Regra Legal IPME: A licença permanente não poderá ser concedida dentro do prazo vigente de licença (só após essa data)
    if (occ.data_termino && dataConcessao.trim() <= occ.data_termino) {
      throw new Error(`A licença permanente não poderá ser concedida dentro do prazo vigente de licença (vigente até ${occ.data_termino}). A Data da Concessão deve ser posterior ao término da licença atual.`);
    }

    const now = new Date().toISOString();
    const oldTipo = occ.tipo;
    occ.tipo = 'Licença Definitiva';
    occ.status = 'Ativa';
    occ.data_concessao = dataConcessao.trim();
    occ.ato_concessao = atoConcessao?.trim() || '';
    occ.motivo_definitiva = motivo?.trim() || 'Incapacidade laborativa definitiva homologada em junta pericial.';
    occ.data_conversao = now;
    occ.updated_at = now;
    if (medico) occ.medico_perito = medico;
    if (crm) occ.crm = crm;

    const dataHoraBR = new Date().toLocaleDateString('pt-BR');
    const notaConversao = `\n[Conversão em Licença Definitiva em ${dataHoraBR} por ${actorEmail}]: Licença transformada de "${oldTipo}" para "Licença Definitiva". Data da Concessão: ${dataConcessao}${occ.ato_concessao ? ` | Ato Concessório: ${occ.ato_concessao}` : ''}. Médico Responsável: ${occ.medico_perito} (${occ.crm}). Justificativa: ${occ.motivo_definitiva}${parecerTecnico ? ` | Parecer Conclusivo: ${parecerTecnico}` : ''}`;
    occ.parecer_tecnico = (occ.parecer_tecnico || '') + notaConversao;

    const index = this.data.occurrences.findIndex(o => o.id === id);
    this.data.occurrences[index] = occ;

    this.syncEmployeeStatus(occ.matricula);

    this.addAuditLog({
      entity_type: 'occurrence',
      entity_id: occ.id,
      action: 'CONVERTER_DEFINITIVA',
      details: `Ocorrência Nº ${occ.id} do servidor ${occ.employee_nome} convertida em Licença Definitiva. Data de Concessão: ${dataConcessao}.${occ.ato_concessao ? ` Ato: ${occ.ato_concessao}.` : ''}`,
      changed_by: actorEmail,
      user_role: actorRole,
      diff: {
        before: { tipo: oldTipo },
        after: { tipo: 'Licença Definitiva', data_concessao: dataConcessao, ato_concessao: occ.ato_concessao }
      }
    });

    this.saveToDisk(this.data);
    return occ;
  }

  public converterOccurrencePermanente(
    id: string,
    dataConcessao: string,
    atoConcessao: string,
    motivo: string,
    medico: string,
    crm: string,
    parecerTecnico: string,
    actorEmail: string,
    actorRole: 'admin' | 'operator'
  ): Occurrence {
    const occ = this.getOccurrenceById(id);
    if (!occ) throw new Error('Ocorrência não encontrada.');

    // REGRA DE NEGÓCIO IPME:
    // "ela será aplicada apenas para os servidores que se encontram de com um READAPTAÇÃO FUNCIONAL em curso, e se tornara dessa forma PERMANENTE"
    // "A readaptação permanente só será aplicada para que já possui uma readaptação."
    if (occ.tipo !== 'Readaptação') {
      throw new Error(`A Readaptação Permanente só pode ser aplicada a servidores com Readaptação Funcional em curso. Tipo atual: ${occ.tipo}.`);
    }

    if (occ.status !== 'Ativa' && occ.status !== 'Prorrogada') {
      throw new Error(`Apenas readaptações com status Ativa ou Prorrogada podem ser convertidas em permanente. Status atual: ${occ.status}.`);
    }

    if (!dataConcessao || !dataConcessao.trim()) {
      throw new Error('A Data da Concessão é obrigatória para homologar a readaptação permanente.');
    }

    const now = new Date().toISOString();
    const oldTipo = occ.tipo;
    occ.tipo = 'Readaptação Permanente';
    occ.status = 'Ativa';
    occ.data_concessao = dataConcessao.trim();
    occ.ato_concessao = atoConcessao?.trim() || '';
    occ.motivo_permanente = motivo?.trim() || 'Readaptação funcional definitiva homologada em junta médica pericial do IPME.';
    occ.data_conversao = now;
    occ.updated_at = now;
    if (medico) occ.medico_perito = medico;
    if (crm) occ.crm = crm;

    const dataHoraBR = new Date().toLocaleDateString('pt-BR');
    const notaConversao = `\n[Conversão em Readaptação Permanente em ${dataHoraBR} por ${actorEmail}]: Readaptação funcional transformada de "${oldTipo}" para "Readaptação Permanente". Data da Concessão: ${dataConcessao}${occ.ato_concessao ? ` | Ato Concessório: ${occ.ato_concessao}` : ''}. Médico Responsável: ${occ.medico_perito} (${occ.crm}). Parecer Pericial: ${occ.motivo_permanente}${parecerTecnico ? ` | Atribuições / Parecer Conclusivo: ${parecerTecnico}` : ''}`;
    occ.parecer_tecnico = (occ.parecer_tecnico || '') + notaConversao;

    const index = this.data.occurrences.findIndex(o => o.id === id);
    this.data.occurrences[index] = occ;

    this.syncEmployeeStatus(occ.matricula);

    this.addAuditLog({
      entity_type: 'occurrence',
      entity_id: occ.id,
      action: 'CONVERTER_PERMANENTE',
      details: `Ocorrência Nº ${occ.id} do servidor ${occ.employee_nome} homologada como Readaptação Permanente. Data de Concessão: ${dataConcessao}.${occ.ato_concessao ? ` Ato: ${occ.ato_concessao}.` : ''}`,
      changed_by: actorEmail,
      user_role: actorRole,
      diff: {
        before: { tipo: oldTipo },
        after: { tipo: 'Readaptação Permanente', data_concessao: dataConcessao, ato_concessao: occ.ato_concessao }
      }
    });

    this.saveToDisk(this.data);
    return occ;
  }

  public cancelarOccurrence(id: string, motivo: string, actorEmail: string, actorRole: 'admin' | 'operator'): Occurrence {
    const occ = this.getOccurrenceById(id);
    if (!occ) throw new Error('Ocorrência não encontrada.');

    const now = new Date().toISOString();
    occ.status = 'Cancelada';
    occ.updated_at = now;
    const dataHoraBR = new Date().toLocaleDateString('pt-BR');
    occ.observacoes = (occ.observacoes || '') + `\n[Cancelamento em ${dataHoraBR} por ${actorEmail}]: ${motivo}`;

    const index = this.data.occurrences.findIndex(o => o.id === id);
    this.data.occurrences[index] = occ;

    this.syncEmployeeStatus(occ.matricula);

    this.addAuditLog({
      entity_type: 'occurrence',
      entity_id: occ.id,
      action: 'CANCELAR',
      details: `Cancelamento da ocorrência ${occ.id}. Justificativa: ${motivo}.`,
      changed_by: actorEmail,
      user_role: actorRole,
    });

    this.saveToDisk(this.data);
    return occ;
  }

  public deleteOccurrence(id: string, actorEmail: string, actorRole: 'admin' | 'operator'): boolean {
    if (actorRole !== 'admin') {
      throw new Error('Apenas Administradores podem excluir registros de afastamentos permanentemente.');
    }
    const occ = this.getOccurrenceById(id);
    if (!occ) return false;

    this.data.occurrences = this.data.occurrences.filter(o => o.id !== id);
    this.syncEmployeeStatus(occ.matricula);

    this.addAuditLog({
      entity_type: 'occurrence',
      entity_id: id,
      action: 'DELETE',
      details: `Registro de ${occ.tipo} ${id} (Servidor: ${occ.employee_nome}) excluído definitivamente do sistema.`,
      changed_by: actorEmail,
      user_role: actorRole,
    });

    this.saveToDisk(this.data);
    return true;
  }

  public clearOccurrences(actorEmail: string, actorRole: 'admin' | 'operator'): number {
    const count = this.data.occurrences.length;
    this.data.occurrences = [];
    // Reset all employee statuses to Ativo
    for (const emp of this.data.employees) {
      emp.status = 'Ativo';
      emp.updated_at = new Date().toISOString();
    }
    this.addAuditLog({
      entity_type: 'occurrence',
      entity_id: 'ALL',
      action: 'DELETE',
      details: `Limpeza geral de ocorrências: ${count} afastamentos removidos para novos testes. Servidores mantidos com status Ativo.`,
      changed_by: actorEmail,
      user_role: actorRole,
    });
    this.saveToDisk(this.data);
    return count;
  }

  private syncEmployeeStatus(matricula: string) {
    const empIndex = this.data.employees.findIndex(e => e.matricula.toUpperCase() === matricula.toUpperCase());
    if (empIndex === -1) return;

    // Look for active leaves/readaptações
    const activeOccurrences = this.data.occurrences.filter(
      o => o.matricula.toUpperCase() === matricula.toUpperCase() && (o.status === 'Ativa' || o.status === 'Prorrogada')
    );

    // Look for archived definitive leaves (retired)
    const hasArchivedDefinitiva = this.data.occurrences.some(
      o => o.matricula.toUpperCase() === matricula.toUpperCase() && o.tipo === 'Licença Definitiva' && o.status === 'Arquivado'
    );

    let nextStatus: 'Ativo' | 'Licenciado' | 'Readaptado' | 'Aposentado' = 'Ativo';
    if (activeOccurrences.length > 0) {
      // Prioritize medical licenses over Readaptação / Readaptação Permanente
      const hasLicenca = activeOccurrences.some(o => o.tipo !== 'Readaptação' && o.tipo !== 'Readaptação Permanente');
      nextStatus = hasLicenca ? 'Licenciado' : 'Readaptado';
    } else if (hasArchivedDefinitiva) {
      nextStatus = 'Aposentado';
    }

    if (this.data.employees[empIndex].status !== nextStatus) {
      const prev = this.data.employees[empIndex].status;
      this.data.employees[empIndex].status = nextStatus;
      this.data.employees[empIndex].updated_at = new Date().toISOString();

      this.addAuditLog({
        entity_type: 'employee',
        entity_id: matricula,
        action: 'UPDATE',
        details: `Status funcional sincronizado automaticamente: de "${prev}" para "${nextStatus}".`,
        changed_by: 'Sistema IPME (Automação)',
        user_role: 'admin',
      });
    }
  }

  public getAuditLogs(entityType?: string, search?: string): AuditLog[] {
    let list = [...this.data.audit_logs];
    if (entityType && entityType !== 'ALL') {
      list = list.filter(l => l.entity_type === entityType);
    }
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(l => l.details.toLowerCase().includes(q) || l.entity_id.toLowerCase().includes(q) || l.changed_by.toLowerCase().includes(q));
    }
    return list.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }

  public getUsers(): AppUser[] {
    return this.data.users;
  }

  public saveUser(userData: Partial<AppUser> & { email: string }, actorEmail: string, actorRole: 'admin' | 'operator'): AppUser {
    if (actorRole !== 'admin') {
      throw new Error('Apenas o Administrador Master pode cadastrar ou alterar operadores.');
    }
    const emailNorm = (userData.email || '').trim().toLowerCase();
    if (!emailNorm) throw new Error('E-mail é obrigatório.');

    const isMaster = emailNorm === 'pliniocatunda@gmail.com';
    const existingIndex = this.data.users.findIndex(u => u.email.toLowerCase() === emailNorm);
    const now = new Date().toISOString();

    // Regra institucional: Apenas um único usuário pode ser designado como Presidente do IPME
    if (userData.is_presidente === true) {
      this.data.users.forEach(u => {
        if (u.email.toLowerCase() !== emailNorm) {
          u.is_presidente = false;
        }
      });
    }

    if (existingIndex >= 0) {
      const existing = this.data.users[existingIndex];
      const updated: AppUser = {
        ...existing,
        ...userData,
        email: existing.email,
        role: isMaster ? 'admin' : (userData.role || 'operator'),
        auth_provider: isMaster ? 'google' : 'corporate',
        cargo: userData.cargo !== undefined ? userData.cargo.trim() : existing.cargo,
        funcao_pericial: userData.funcao_pericial !== undefined ? userData.funcao_pericial.trim() : existing.funcao_pericial,
        is_presidente: userData.is_presidente !== undefined ? !!userData.is_presidente : (existing.is_presidente ?? (isMaster ? true : false)),
        ativo: isMaster ? true : (userData.ativo !== undefined ? userData.ativo : existing.ativo ?? true),
        password: userData.password ? userData.password.trim() : existing.password || 'Ipme@2026',
        email_verified: isMaster ? true : (userData.email_verified !== undefined ? userData.email_verified : existing.email_verified ?? true),
        must_change_password: isMaster ? false : (userData.must_change_password !== undefined ? userData.must_change_password : existing.must_change_password ?? false),
      };
      this.data.users[existingIndex] = updated;

      this.addAuditLog({
        entity_type: 'user',
        entity_id: updated.email,
        action: 'UPDATE',
        details: `Operador ${updated.name} (${updated.email}) atualizado. Cargo: ${updated.cargo || 'N/A'}. Função: ${updated.funcao_pericial || 'N/A'}. Presidente: ${updated.is_presidente ? 'Sim' : 'Não'}. Lotação: ${updated.department}. Status: ${updated.ativo !== false ? 'Ativo' : 'Inativo'}.`,
        changed_by: actorEmail,
        user_role: actorRole,
      });

      this.saveToDisk(this.data);
      return updated;
    } else {
      const initialPassword = userData.password && userData.password.trim()
        ? userData.password.trim()
        : `Ipme@${Math.floor(1000 + Math.random() * 9000)}`;

      const confirmationCode = Math.floor(100000 + Math.random() * 900000).toString();
      const confirmationToken = `act_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

      const created: AppUser = {
        id: userData.id || `user_${Date.now()}`,
        email: emailNorm,
        name: userData.name || emailNorm.split('@')[0],
        role: isMaster ? 'admin' : (userData.role || 'operator'),
        auth_provider: isMaster ? 'google' : 'corporate',
        department: userData.department || 'IPME - Junta Médica',
        cargo: userData.cargo ? userData.cargo.trim() : (isMaster ? 'Diretor-Presidente do IPME' : 'Operador Pericial'),
        funcao_pericial: userData.funcao_pericial ? userData.funcao_pericial.trim() : (isMaster ? 'Diretor-Presidente do Instituto' : 'Operador da Junta Médica Pericial'),
        is_presidente: userData.is_presidente !== undefined ? !!userData.is_presidente : (isMaster ? true : false),
        telefone: userData.telefone || '',
        ativo: userData.ativo !== undefined ? userData.ativo : true,
        avatar_url: userData.avatar_url || (isMaster ? '/logo-ipme.png' : ''),
        password: initialPassword,
        email_verified: true,
        must_change_password: isMaster ? false : (userData.must_change_password !== undefined ? userData.must_change_password : false),
        created_at: now,
      };
      this.data.users.push(created);

      this.addAuditLog({
        entity_type: 'user',
        entity_id: created.email,
        action: 'CREATE',
        details: `Novo operador cadastrado pelo Administrador: ${created.name} (${created.email}), Cargo: ${created.cargo}. Função: ${created.funcao_pericial}. Presidente: ${created.is_presidente ? 'Sim' : 'Não'}. Lotação: ${created.department}. Senha inicial definida. Acesso liberado.`,
        changed_by: actorEmail,
        user_role: actorRole,
      });

      this.saveToDisk(this.data);
      return created;
    }
  }

  public confirmEmail(email: string, codeOrToken: string, actorEmail: string = 'Sistema IPME'): AppUser {
    const emailNorm = (email || '').trim().toLowerCase();
    const user = this.data.users.find(u => u.email.toLowerCase() === emailNorm);
    if (!user) {
      throw new Error(`Operador com o e-mail "${email}" não encontrado.`);
    }

    const trimmedInput = (codeOrToken || '').trim();
    const matchesCode = user.confirmation_code && user.confirmation_code === trimmedInput;
    const matchesToken = user.confirmation_token && user.confirmation_token === trimmedInput;

    if (!matchesCode && !matchesToken) {
      throw new Error('Código ou link de confirmação inválido ou expirado. Verifique o código de 6 dígitos enviado para seu e-mail.');
    }

    user.email_verified = true;
    user.confirmation_code = undefined;
    user.confirmation_token = undefined;

    this.addAuditLog({
      entity_type: 'user',
      entity_id: user.email,
      action: 'UPDATE',
      details: `Cadastro do operador ${user.name} (${user.email}) confirmado e ativado com sucesso via validação de e-mail institucional.`,
      changed_by: actorEmail,
      user_role: 'operator',
    });

    this.saveToDisk(this.data);
    return user;
  }

  public resendConfirmationEmail(email: string, actorEmail: string = 'Sistema IPME'): { success: boolean; code: string; token: string; email: string; name: string } {
    const emailNorm = (email || '').trim().toLowerCase();
    const user = this.data.users.find(u => u.email.toLowerCase() === emailNorm);
    if (!user) {
      throw new Error(`Operador com o e-mail "${email}" não encontrado.`);
    }

    const confirmationCode = Math.floor(100000 + Math.random() * 900000).toString();
    const confirmationToken = `act_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date().toISOString();

    user.confirmation_code = confirmationCode;
    user.confirmation_token = confirmationToken;
    user.confirmation_sent_at = now;
    user.email_verified = false;

    this.addAuditLog({
      entity_type: 'user',
      entity_id: user.email,
      action: 'UPDATE',
      details: `Novo e-mail institucional de confirmação de cadastro despachado para ${user.name} (${user.email}) com código ${confirmationCode}.`,
      changed_by: actorEmail,
      user_role: 'admin',
    });

    this.saveToDisk(this.data);
    return {
      success: true,
      code: confirmationCode,
      token: confirmationToken,
      email: user.email,
      name: user.name,
    };
  }

  public changePassword(email: string, currentPass: string, newPass: string, actorEmail?: string): AppUser {
    const emailNorm = (email || '').trim().toLowerCase();
    const user = this.data.users.find(u => u.email.toLowerCase() === emailNorm);
    if (!user) {
      throw new Error(`Usuário "${email}" não encontrado no sistema.`);
    }

    if (!newPass || newPass.trim().length < 6) {
      throw new Error('A nova senha deve possuir no mínimo 6 caracteres.');
    }

    const currentTrim = (currentPass || '').trim();
    const newTrim = newPass.trim();

    // Verify current password if user has one configured
    if (user.password && user.password !== currentTrim) {
      throw new Error('A senha atual informada está incorreta. Verifique e tente novamente.');
    }

    if (user.password && user.password === newTrim) {
      throw new Error('A nova senha não pode ser idêntica à senha atual.');
    }

    user.password = newTrim;
    user.must_change_password = false;

    this.addAuditLog({
      entity_type: 'user',
      entity_id: user.email,
      action: 'UPDATE',
      details: `Senha de acesso alterada pelo próprio usuário (${user.name} - ${user.email}).`,
      changed_by: actorEmail || user.email,
      user_role: user.role,
    });

    this.saveToDisk(this.data);
    return user;
  }

  public deleteUser(email: string, actorEmail: string, actorRole: 'admin' | 'operator'): boolean {
    if (email.toLowerCase() === 'pliniocatunda@gmail.com') {
      throw new Error('A conta do Administrador Master (pliniocatunda@gmail.com) é permanente e não pode ser excluída.');
    }
    if (actorRole !== 'admin') {
      throw new Error('Apenas o Administrador Master pode excluir operadores.');
    }
    const index = this.data.users.findIndex(u => u.email.toLowerCase() === email.toLowerCase());
    if (index === -1) throw new Error('Operador não encontrado.');
    const user = this.data.users[index];

    this.data.users.splice(index, 1);
    this.addAuditLog({
      entity_type: 'user',
      entity_id: email,
      action: 'DELETE',
      details: `Operador ${user.name} (${user.email}) excluído pelo Administrador Master.`,
      changed_by: actorEmail,
      user_role: actorRole,
    });
    this.saveToDisk(this.data);
    return true;
  }

  public getSecretarias(search?: string, apenasAtivas?: boolean): Secretaria[] {
    let list = [...(this.data.secretarias || [])];
    if (apenasAtivas) {
      list = list.filter(s => s.ativa);
    }
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        s =>
          s.sigla.toLowerCase().includes(q) ||
          s.nome.toLowerCase().includes(q) ||
          (s.secretario && s.secretario.toLowerCase().includes(q))
      );
    }

    // Attach count of servidores lotados
    return list.map(s => {
      const siglaNorm = (s.sigla || "").toLowerCase().trim();
      const nomeNorm = (s.nome || "").toLowerCase().trim();
      const servidoresCount = (this.data.employees || []).filter(e => {
        const sec = (e.secretaria || "").toLowerCase().trim();
        return sec === siglaNorm ||
               sec.startsWith(siglaNorm + " -") ||
               sec.endsWith("- " + siglaNorm) ||
               (nomeNorm && sec.includes(nomeNorm));
      }).length;
      return {
        ...s,
        servidores_count: servidoresCount,
      };
    }).sort((a, b) => a.sigla.localeCompare(b.sigla));
  }

  public getSecretariaById(id: string): Secretaria | undefined {
    const sec = this.data.secretarias?.find(s => s.id === id || s.sigla.toUpperCase() === id.toUpperCase());
    if (!sec) return undefined;
    const servidoresCount = this.data.employees.filter(
      e =>
        e.secretaria.toLowerCase().includes(sec.sigla.toLowerCase()) ||
        e.secretaria.toLowerCase().includes(sec.nome.toLowerCase())
    ).length;
    return { ...sec, servidores_count: servidoresCount };
  }

  public saveSecretaria(
    secretariaData: Partial<Secretaria> & { sigla: string; nome: string },
    actorEmail: string,
    actorRole: 'admin' | 'operator'
  ): Secretaria {
    if (!this.data.secretarias) {
      this.data.secretarias = [...DEFAULT_SECRETARIAS];
    }

    const cleanSigla = secretariaData.sigla.trim().toUpperCase();
    const cleanNome = secretariaData.nome.trim();
    const now = new Date().toISOString();

    const existingIndex = this.data.secretarias.findIndex(
      s => s.id === secretariaData.id || s.sigla.toUpperCase() === cleanSigla
    );

    if (existingIndex >= 0) {
      const existing = this.data.secretarias[existingIndex];
      const updated: Secretaria = {
        ...existing,
        ...secretariaData,
        sigla: cleanSigla,
        nome: cleanNome,
        ativa: secretariaData.ativa !== undefined ? secretariaData.ativa : existing.ativa,
        updated_at: now,
      };
      this.data.secretarias[existingIndex] = updated;

      this.addAuditLog({
        entity_type: 'user',
        entity_id: updated.sigla,
        action: 'UPDATE',
        details: `Secretaria ${updated.sigla} - ${updated.nome} atualizada pelo usuário.`,
        changed_by: actorEmail,
        user_role: actorRole,
      });

      this.saveToDisk(this.data);
      return updated;
    } else {
      const id = `SEC-${cleanSigla}`;
      const created: Secretaria = {
        id,
        sigla: cleanSigla,
        nome: cleanNome,
        secretario: secretariaData.secretario?.trim() || '',
        email: secretariaData.email?.trim() || '',
        telefone: secretariaData.telefone?.trim() || '',
        endereco: secretariaData.endereco?.trim() || '',
        ativa: secretariaData.ativa !== undefined ? secretariaData.ativa : true,
        created_at: now,
        updated_at: now,
        created_by: actorEmail,
      };
      this.data.secretarias.push(created);

      this.addAuditLog({
        entity_type: 'user',
        entity_id: created.sigla,
        action: 'CREATE',
        details: `Nova Secretaria cadastrada no IPME: ${created.sigla} - ${created.nome}.`,
        changed_by: actorEmail,
        user_role: actorRole,
      });

      this.saveToDisk(this.data);
      return created;
    }
  }

  public deleteSecretaria(id: string, actorEmail: string, actorRole: 'admin' | 'operator'): boolean {
    if (actorRole !== 'admin') {
      throw new Error('Apenas Administradores podem excluir secretarias do sistema.');
    }
    const sec = this.getSecretariaById(id);
    if (!sec) return false;

    // Check if there are employees assigned to this secretaria
    const assignedEmployees = this.data.employees.filter(
      e =>
        e.secretaria.toLowerCase().includes(sec.sigla.toLowerCase()) ||
        e.secretaria.toLowerCase().includes(sec.nome.toLowerCase())
    );

    if (assignedEmployees.length > 0) {
      throw new Error(
        `Não é possível excluir a secretaria ${sec.sigla} pois existem ${assignedEmployees.length} servidor(es) lotado(s) nela. Desative-a ou transfira os servidores antes de excluir.`
      );
    }

    this.data.secretarias = this.data.secretarias.filter(s => s.id !== sec.id && s.sigla.toUpperCase() !== sec.sigla.toUpperCase());

    this.addAuditLog({
      entity_type: 'user',
      entity_id: sec.sigla,
      action: 'DELETE',
      details: `Secretaria ${sec.sigla} - ${sec.nome} excluída definitivamente do sistema.`,
      changed_by: actorEmail,
      user_role: actorRole,
    });

    this.saveToDisk(this.data);
    return true;
  }

  // --- Doctors CRUD ---

  public getDoctors(search?: string, ativoOnly?: boolean): Doctor[] {
    if (!this.data.doctors) {
      this.data.doctors = [...DEFAULT_DOCTORS];
    }
    let result = [...this.data.doctors];
    if (ativoOnly) {
      result = result.filter(d => d.ativo);
    }
    if (search && search.trim()) {
      const q = search.toLowerCase().trim();
      result = result.filter(
        d =>
          d.nome.toLowerCase().includes(q) ||
          d.crm.toLowerCase().includes(q) ||
          (d.especialidade && d.especialidade.toLowerCase().includes(q))
      );
    }
    return result.sort((a, b) => {
      const numA = parseInt(a.id, 10);
      const numB = parseInt(b.id, 10);
      if (!isNaN(numA) && !isNaN(numB)) {
        return numA - numB;
      }
      return a.id.localeCompare(b.id);
    });
  }

  public getDoctorById(idOrCrm: string): Doctor | undefined {
    if (!idOrCrm) return undefined;
    const search = String(idOrCrm).trim();
    const searchLower = search.toLowerCase();
    const searchDigits = search.replace(/\D/g, '');
    return this.getDoctors().find(d => {
      if (String(d.id).trim() === search) return true;
      if (d.crm.trim().toLowerCase() === searchLower) return true;
      if (searchDigits && searchDigits.length >= 4 && d.crm.replace(/\D/g, '') === searchDigits) return true;
      if (d.nome.toLowerCase().trim() === searchLower) return true;
      return false;
    });
  }

  public saveDoctor(
    doctorData: Partial<Doctor>,
    actorEmail: string,
    actorRole: 'admin' | 'operator'
  ): Doctor {
    if (!this.data.doctors) {
      this.data.doctors = [...DEFAULT_DOCTORS];
    }

    const cleanNome = doctorData.nome?.trim();
    const cleanCrm = doctorData.crm?.trim();

    if (!cleanNome) {
      throw new Error('O Nome do Médico é obrigatório.');
    }
    if (!cleanCrm) {
      throw new Error('O Número do Registro CRM é obrigatório.');
    }

    const now = new Date().toISOString();
    const targetIsDiretor = doctorData.is_diretor !== undefined ? Boolean(doctorData.is_diretor) : undefined;
    if (targetIsDiretor === true) {
      for (const d of this.data.doctors) {
        d.is_diretor = false;
      }
    }

    if (doctorData.id) {
      const index = this.data.doctors.findIndex(d => d.id === doctorData.id);
      if (index === -1) {
        throw new Error('Médico não encontrado para atualização.');
      }
      const existing = this.data.doctors[index];
      const updated: Doctor = {
        ...existing,
        nome: cleanNome,
        crm: cleanCrm,
        especialidade: doctorData.especialidade?.trim() || existing.especialidade || '',
        vinculo: doctorData.vinculo || existing.vinculo || 'Efetivo',
        is_diretor: targetIsDiretor !== undefined ? targetIsDiretor : Boolean(existing.is_diretor),
        ativo: doctorData.ativo !== undefined ? doctorData.ativo : existing.ativo,
        updated_at: now,
      };

      this.data.doctors[index] = updated;

      this.addAuditLog({
        entity_type: 'doctor',
        entity_id: updated.crm,
        action: 'UPDATE',
        details: `Cadastro do Médico ${updated.nome} (${updated.crm}) atualizado no IPME. Vínculo: ${updated.vinculo}.${updated.is_diretor ? ' Definido como Médico Diretor da Junta Pericial.' : ''}`,
        changed_by: actorEmail,
        user_role: actorRole,
      });

      this.saveToDisk(this.data);
      return updated;
    } else {
      // Check duplicate CRM
      const duplicate = this.data.doctors.find(d => d.crm.toLowerCase() === cleanCrm.toLowerCase());
      if (duplicate) {
        throw new Error(`Já existe um médico cadastrado com o CRM ${cleanCrm} (${duplicate.nome}).`);
      }

      // Generate next sequential ID: 1, 2, 3...
      const maxId = this.data.doctors.reduce((max, d) => {
        const num = parseInt(d.id, 10);
        return !isNaN(num) && num > max ? num : max;
      }, 0);
      const id = String(maxId + 1);

      const created: Doctor = {
        id,
        nome: cleanNome,
        crm: cleanCrm,
        especialidade: doctorData.especialidade?.trim() || 'Medicina Pericial / Clínica',
        vinculo: doctorData.vinculo || 'Efetivo',
        is_diretor: targetIsDiretor === true,
        ativo: doctorData.ativo !== undefined ? doctorData.ativo : true,
        created_at: now,
        updated_at: now,
        created_by: actorEmail,
      };

      this.data.doctors.push(created);

      this.addAuditLog({
        entity_type: 'doctor',
        entity_id: created.crm,
        action: 'CREATE',
        details: `Novo Médico Perito cadastrado no IPME: ${created.nome} (${created.crm}). Vínculo: ${created.vinculo}.${created.is_diretor ? ' Definido como Diretor Médico.' : ''}`,
        changed_by: actorEmail,
        user_role: actorRole,
      });

      this.saveToDisk(this.data);
      return created;
    }
  }

  public setDoctorDiretor(id: string, actorEmail: string, actorRole: 'admin' | 'operator'): Doctor {
    const doc = this.getDoctorById(id);
    if (!doc) {
      throw new Error('Médico não encontrado.');
    }
    // Set all doctors is_diretor = false
    for (const d of this.data.doctors) {
      d.is_diretor = false;
    }
    doc.is_diretor = true;
    doc.ativo = true; // Ensure active
    doc.updated_at = new Date().toISOString();

    this.addAuditLog({
      entity_type: 'doctor',
      entity_id: doc.crm,
      action: 'UPDATE',
      details: `Dr(a). ${doc.nome} (${doc.crm}) definido como Médico Diretor da Junta Médica Pericial Oficial.`,
      changed_by: actorEmail,
      user_role: actorRole,
    });

    this.saveToDisk(this.data);
    return doc;
  }

  public deleteDoctor(idOrCrm: string, actorEmail: string, actorRole: 'admin' | 'operator'): boolean {
    if (actorRole !== 'admin') {
      throw new Error('Apenas Administradores podem excluir médicos do cadastro.');
    }
    const doc = this.getDoctorById(idOrCrm);
    if (!doc) return false;

    const wasDirector = Boolean(doc.is_diretor);
    const docIdStr = String(doc.id);
    const docCrmStr = doc.crm.trim().toLowerCase();

    this.data.doctors = this.data.doctors.filter(d => 
      String(d.id) !== docIdStr && d.crm.trim().toLowerCase() !== docCrmStr
    );

    // Se o médico excluído era o diretor oficial e ainda restarem médicos, definir o primeiro ativo como diretor
    if (wasDirector && this.data.doctors.length > 0) {
      const nextDirector = this.data.doctors.find(d => d.ativo) || this.data.doctors[0];
      nextDirector.is_diretor = true;
    }

    this.addAuditLog({
      entity_type: 'doctor',
      entity_id: doc.crm,
      action: 'DELETE',
      details: `Médico ${doc.nome} (${doc.crm}) excluído do sistema IPME por ${actorEmail}. Histórico pericial arquivado preservado.`,
      changed_by: actorEmail,
      user_role: actorRole,
    });

    this.saveToDisk(this.data);
    return true;
  }

  public toggleDoctorStatus(id: string, actorEmail: string, actorRole: 'admin' | 'operator'): Doctor {
    const doc = this.getDoctorById(id);
    if (!doc) {
      throw new Error('Médico não encontrado.');
    }
    doc.ativo = !doc.ativo;
    doc.updated_at = new Date().toISOString();

    this.addAuditLog({
      entity_type: 'doctor',
      entity_id: doc.crm,
      action: 'UPDATE',
      details: `Status do médico ${doc.nome} (${doc.crm}) alterado para: ${doc.ativo ? 'ATIVO' : 'INATIVO'}.`,
      changed_by: actorEmail,
      user_role: actorRole,
    });

    this.saveToDisk(this.data);
    return doc;
  }

  public getAgendamentos(search?: string, dataFiltro?: string): AgendamentoPericia[] {
    if (!this.data.agendamentos || !Array.isArray(this.data.agendamentos)) {
      this.data.agendamentos = [];
    }
    let result = [...this.data.agendamentos];
    if (dataFiltro) {
      result = result.filter(a => a.data === dataFiltro);
    }
    if (search && search.trim()) {
      const q = search.trim().toLowerCase();
      const qDigits = q.replace(/\D/g, '');
      result = result.filter(a => {
        const mat = String(a.matricula || '').toLowerCase();
        const matDigits = mat.replace(/\D/g, '');
        return (
          a.nome.toLowerCase().includes(q) ||
          a.data.includes(q) ||
          String(a.horario || '').includes(q) ||
          mat.includes(q) ||
          (qDigits.length > 0 && matDigits.includes(qDigits)) ||
          String(a.secretaria || '').toLowerCase().includes(q) ||
          String(a.medico_nome || '').toLowerCase().includes(q) ||
          String(a.medico_crm || '').toLowerCase().includes(q)
        );
      });
    }
    return result.sort((a, b) => {
      if (a.data !== b.data) return a.data.localeCompare(b.data);
      const ha = a.horario || '07:00';
      const hb = b.horario || '07:00';
      if (ha !== hb) return ha.localeCompare(hb);
      return a.nome.localeCompare(b.nome, 'pt-BR');
    });
  }

  public saveAgendamento(
    agData: Partial<AgendamentoPericia>,
    actorEmail: string,
    actorRole: 'admin' | 'operator'
  ): AgendamentoPericia {
    if (!this.data.agendamentos || !Array.isArray(this.data.agendamentos)) {
      this.data.agendamentos = [];
    }
    const cleanData = String(agData.data || '').trim().slice(0, 10);
    const cleanHorario = String(agData.horario || '07:00').trim().slice(0, 5);
    const rawMatricula = String(agData.matricula || '').trim();

    if (!cleanData || !/^\d{4}-\d{2}-\d{2}$/.test(cleanData)) {
      throw new Error('A data do agendamento é obrigatória (formato válido).');
    }
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(cleanHorario)) {
      throw new Error('O horário do agendamento é inválido (use o formato HH:MM).');
    }
    const todayISO = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Fortaleza',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    if (cleanData < todayISO) {
      throw new Error('Não é permitido agendar perícia para uma data passada. Selecione a data de hoje ou uma data futura.');
    }
    if (!rawMatricula) {
      throw new Error('Selecione um servidor cadastrado (matrícula obrigatória) para realizar o agendamento.');
    }

    const formattedMatricula = formatarMatricula(rawMatricula);
    const emp = (this.data.employees || []).find(
      e => formatarMatricula(e.matricula) === formattedMatricula || e.matricula.toUpperCase() === rawMatricula.toUpperCase()
    );
    if (!emp) {
      throw new Error(`Servidor com matrícula "${rawMatricula}" não encontrado no cadastro oficial.`);
    }

    const cleanMatricula = emp.matricula.trim().slice(0, 30);
    const cleanNome = String(emp.nome || '').trim().slice(0, 200);
    const cleanSecretaria = String(emp.secretaria || '').trim().slice(0, 200);

    let cleanMedicoId = '';
    let cleanMedicoNome = '';
    let cleanMedicoCrm = '';
    const rawMedicoId = String(agData.medico_id || '').trim();
    if (rawMedicoId) {
      const doc = (this.data.doctors || []).find(d => String(d.id) === rawMedicoId);
      if (doc) {
        cleanMedicoId = String(doc.id).trim().slice(0, 100);
        cleanMedicoNome = String(doc.nome || '').trim().slice(0, 200);
        cleanMedicoCrm = String(doc.crm || '').trim().slice(0, 50);
      } else {
        cleanMedicoId = rawMedicoId.slice(0, 100);
        cleanMedicoNome = String(agData.medico_nome || '').trim().slice(0, 200);
        cleanMedicoCrm = String(agData.medico_crm || '').trim().slice(0, 50);
      }
    } else if (agData.medico_nome) {
      cleanMedicoNome = String(agData.medico_nome).trim().slice(0, 200);
      cleanMedicoCrm = String(agData.medico_crm || '').trim().slice(0, 50);
    }

    const now = new Date().toISOString();
    const existingIndex = agData.id
      ? this.data.agendamentos.findIndex(a => String(a.id) === String(agData.id))
      : -1;

    const medicoAuditText = cleanMedicoNome ? ` | Médico: ${cleanMedicoNome}${cleanMedicoCrm ? ` (${cleanMedicoCrm})` : ''}` : '';

    if (existingIndex >= 0) {
      const existing = this.data.agendamentos[existingIndex];
      const updated: AgendamentoPericia = {
        ...existing,
        data: cleanData,
        horario: cleanHorario,
        matricula: cleanMatricula,
        nome: cleanNome,
        secretaria: cleanSecretaria,
        updated_at: now,
      };
      if (cleanMedicoId) updated.medico_id = cleanMedicoId;
      else delete updated.medico_id;
      if (cleanMedicoNome) updated.medico_nome = cleanMedicoNome;
      else delete updated.medico_nome;
      if (cleanMedicoCrm) updated.medico_crm = cleanMedicoCrm;
      else delete updated.medico_crm;

      this.data.agendamentos[existingIndex] = updated;
      this.addAuditLog({
        entity_type: 'agendamento',
        entity_id: updated.id,
        action: 'UPDATE',
        details: `Agendamento de perícia atualizado: ${updated.nome} (Matrícula ${updated.matricula}) em ${updated.data} às ${updated.horario}${medicoAuditText}.`,
        changed_by: actorEmail,
        user_role: actorRole,
      });
      this.saveToDisk(this.data);
      return updated;
    } else {
      const newId = agData.id
        ? String(agData.id).trim()
        : `ag_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const created: AgendamentoPericia = {
        id: newId,
        data: cleanData,
        horario: cleanHorario,
        matricula: cleanMatricula,
        nome: cleanNome,
        secretaria: cleanSecretaria,
        created_at: now,
        updated_at: now,
        created_by: actorEmail || 'Sistema',
      };
      if (cleanMedicoId) created.medico_id = cleanMedicoId;
      if (cleanMedicoNome) created.medico_nome = cleanMedicoNome;
      if (cleanMedicoCrm) created.medico_crm = cleanMedicoCrm;

      this.data.agendamentos.push(created);
      this.addAuditLog({
        entity_type: 'agendamento',
        entity_id: created.id,
        action: 'CREATE',
        details: `Agendamento de perícia cadastrado para servidor: ${created.nome} (Matrícula ${created.matricula}) em ${created.data} às ${created.horario}${medicoAuditText}.`,
        changed_by: actorEmail,
        user_role: actorRole,
      });
      this.saveToDisk(this.data);
      return created;
    }
  }

  public deleteAgendamento(id: string, actorEmail: string, actorRole: 'admin' | 'operator'): boolean {
    if (!this.data.agendamentos || !Array.isArray(this.data.agendamentos)) {
      return false;
    }
    const index = this.data.agendamentos.findIndex(a => String(a.id) === String(id));
    if (index < 0) return false;
    const removed = this.data.agendamentos[index];
    this.data.agendamentos.splice(index, 1);
    this.addAuditLog({
      entity_type: 'agendamento',
      entity_id: removed.id,
      action: 'DELETE',
      details: `Agendamento de perícia removido: ${removed.nome} (${removed.data}).`,
      changed_by: actorEmail,
      user_role: actorRole,
    });
    this.saveToDisk(this.data);
    return true;
  }

  public getMetrics(): DashboardMetrics {
    const totalEmployees = this.data.employees.length;
    const totalAtivos = this.data.employees.filter(e => e.status === 'Ativo').length;
    const totalLicencaSaude = this.data.occurrences.filter(o => o.tipo === 'Licença Saúde').length;
    const totalReadaptados = this.data.occurrences.filter(o => o.tipo === 'Readaptação' || o.tipo === 'Readaptação Permanente').length;
    const totalReadaptacaoPermanente = this.data.occurrences.filter(o => o.tipo === 'Readaptação Permanente').length;
    const totalLicencaMaternidade = this.data.occurrences.filter(o => o.tipo === 'Licença Maternidade').length;
    const totalLicencaDefinitiva = this.data.occurrences.filter(o => o.tipo === 'Licença Definitiva').length;
    const totalAposentados = this.data.employees.filter(e => e.status === 'Aposentado').length;

    // Recent active occurrences
    const recentOccurrences = this.getOccurrences().slice(0, 5);

    // Expiring soon: within next 30 days
    const todayStr = new Date().toISOString().split('T')[0];
    const thirtyDaysAgoStr = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    const next30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const totalLicencaSaudeConcluida30d = this.data.occurrences.filter(o => {
      if (o.tipo !== 'Licença Saúde' || o.status !== 'Concluída') return false;
      const d = (o.data_retorno || o.updated_at || o.data_termino || '').split('T')[0];
      return d >= thirtyDaysAgoStr && d <= todayStr;
    }).length;

    const expiringSoon = this.data.occurrences
      .filter(o => (o.status === 'Ativa' || o.status === 'Prorrogada') && o.data_termino >= todayStr && o.data_termino <= next30Days)
      .sort((a, b) => a.data_termino.localeCompare(b.data_termino));

    // Secretarias breakdown
    const secMap: Record<string, { count: number; licencaCount: number; readaptadoCount: number }> = {};
    for (const emp of this.data.employees) {
      const shortSec = emp.secretaria.split(' - ')[0] || emp.secretaria;
      if (!secMap[shortSec]) {
        secMap[shortSec] = { count: 0, licencaCount: 0, readaptadoCount: 0 };
      }
      secMap[shortSec].count++;
    }

    // Contabiliza afastamentos ativos por secretaria estritamente pelo tipo de ato
    for (const occ of this.data.occurrences) {
      if (occ.status === 'Ativa' || occ.status === 'Prorrogada') {
        const rawSec = occ.employee_secretaria || '';
        const shortSec = rawSec.split(' - ')[0].trim() || 'Outros';
        if (secMap[shortSec]) {
          if (occ.tipo === 'Licença Saúde') {
            secMap[shortSec].licencaCount++;
          } else if (occ.tipo === 'Readaptação' || occ.tipo === 'Readaptação Permanente') {
            secMap[shortSec].readaptadoCount++;
          }
        }
      }
    }

    const secretariaBreakdown = Object.entries(secMap).map(([secretaria, stats]) => ({
      secretaria,
      ...stats,
    }));

    const leaveTypeBreakdown = [
      { name: 'Licença Saúde', value: this.data.occurrences.filter(o => o.tipo === 'Licença Saúde' && (o.status === 'Ativa' || o.status === 'Prorrogada')).length },
      { name: 'Licença Maternidade', value: this.data.occurrences.filter(o => o.tipo === 'Licença Maternidade' && (o.status === 'Ativa' || o.status === 'Prorrogada')).length },
      { name: 'Licença Definitiva', value: this.data.occurrences.filter(o => o.tipo === 'Licença Definitiva' && (o.status === 'Ativa' || o.status === 'Prorrogada')).length },
      { name: 'Readaptação', value: this.data.occurrences.filter(o => o.tipo === 'Readaptação' && (o.status === 'Ativa' || o.status === 'Prorrogada')).length },
      { name: 'Readaptação Permanente', value: this.data.occurrences.filter(o => o.tipo === 'Readaptação Permanente' && (o.status === 'Ativa' || o.status === 'Prorrogada')).length },
      { name: 'Concluídas / Históricas', value: this.data.occurrences.filter(o => o.status === 'Concluída' || o.status === 'Cancelada').length },
    ];

    return {
      totalEmployees,
      totalAtivos,
      totalLicencaSaude,
      totalReadaptados,
      totalReadaptacaoPermanente,
      totalLicencaMaternidade,
      totalLicencaDefinitiva,
      totalLicencaSaudeConcluida30d,
      totalAposentados,
      recentOccurrences,
      expiringSoon,
      secretariaBreakdown,
      leaveTypeBreakdown,
    };
  }

  private addAuditLog(log: Omit<AuditLog, 'id' | 'timestamp'>) {
    const entry: AuditLog = {
      id: `audit_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      timestamp: new Date().toISOString(),
      ...log,
    };
    this.data.audit_logs.unshift(entry);
    // keep max 500 audit entries
    if (this.data.audit_logs.length > 500) {
      this.data.audit_logs = this.data.audit_logs.slice(0, 500);
    }
  }

  private calculateDays(start: string, end: string): number {
    if (!start || !end) return 0;
    const s = new Date(start + 'T00:00:00');
    const e = new Date(end + 'T00:00:00');
    if (isNaN(s.getTime()) || isNaN(e.getTime())) return 0;
    const diff = e.getTime() - s.getTime();
    if (diff < 0) return 0;
    return Math.ceil(diff / (1000 * 60 * 60 * 24)) + 1;
  }

  public importCadastroCSV(
    csvText: string,
    substituirExistentes: boolean,
    actorEmail: string,
    actorRole: 'admin' | 'operator'
  ): {
    totalLinhas: number;
    servidoresImportados: number;
    servidoresAtualizados: number;
    secretariasImportadas: number;
    secretariasAtualizadas: number;
    telefonesFormatados: number;
    telefonesIgnorados: number;
    erros: string[];
  } {
    const parsed = parseServidoresCSV(csvText);

    if (parsed.erros.length > 0 && parsed.rows.length === 0) {
      throw new Error(`Erro ao processar CSV: ${parsed.erros.join('; ')}`);
    }

    const now = new Date().toISOString();

    // Reset base if user requested replacement
    if (substituirExistentes) {
      const totalAntigo = this.data.employees.length;
      const totalLicencasAntigo = this.data.occurrences.length;
      this.data.employees = [];
      this.data.occurrences = [];

      this.addAuditLog({
        entity_type: 'employee',
        entity_id: 'ALL',
        action: 'DELETE',
        details: `Reset total de servidores e licenças para nova importação CSV. Removidos: ${totalAntigo} servidores e ${totalLicencasAntigo} licenças anteriores.`,
        changed_by: actorEmail,
        user_role: actorRole,
      });
    }

    let secretariasImportadas = 0;
    let secretariasAtualizadas = 0;

    // 1. Cadastrar / Atualizar Secretarias
    for (const secItem of parsed.secretarias) {
      if (
        /SEC-\d{3}\.\d{3}\.\d{3}-\d{2}/.test(secItem.id) ||
        /\d{3}\.\d{3}\.\d{3}-\d{2}/.test(secItem.sigla) ||
        /^\d{3}$/.test(secItem.nome)
      ) {
        continue;
      }

      const idx = this.data.secretarias.findIndex(
        s => s.id === secItem.id || s.sigla.toUpperCase() === secItem.sigla.toUpperCase() || s.nome.toLowerCase() === secItem.nome.toLowerCase()
      );

      if (idx >= 0) {
        this.data.secretarias[idx].nome = secItem.nome;
        this.data.secretarias[idx].sigla = secItem.sigla;
        this.data.secretarias[idx].updated_at = now;
        secretariasAtualizadas++;
      } else {
        this.data.secretarias.push({
          id: secItem.id,
          sigla: secItem.sigla,
          nome: secItem.nome,
          ativa: true,
          created_at: now,
          updated_at: now,
          created_by: actorEmail,
        });
        secretariasImportadas++;
      }
    }

    let servidoresImportados = 0;
    let servidoresAtualizados = 0;

    // 2. Cadastrar / Atualizar Servidores
    for (const row of parsed.rows) {
      const idx = this.data.employees.findIndex(e => e.matricula.trim() === row.matricula.trim());
      if (idx >= 0) {
        this.data.employees[idx] = {
          ...this.data.employees[idx],
          nome: row.nome,
          cargo: row.cargo || this.data.employees[idx].cargo,
          telefone: row.telefone || this.data.employees[idx].telefone,
          cpf: row.cpf || this.data.employees[idx].cpf,
          secretaria: row.secretaria_completa,
          data_admissao: row.data_admissao || this.data.employees[idx].data_admissao,
          email: row.email || this.data.employees[idx].email,
          updated_at: now,
        };

        // Sincroniza o cargo nas licenças existentes do servidor para manter prontuários consistentes
        if (row.cargo) {
          this.data.occurrences.forEach(occ => {
            if (occ.matricula.trim() === row.matricula.trim()) {
              occ.employee_cargo = row.cargo;
              occ.employee_nome = row.nome;
              occ.employee_secretaria = row.secretaria_completa;
            }
          });
        }

        servidoresAtualizados++;
      } else {
        this.data.employees.push({
          matricula: row.matricula,
          nome: row.nome,
          cpf: row.cpf,
          telefone: row.telefone,
          secretaria: row.secretaria_completa,
          cargo: row.cargo || 'Servidor Municipal',
          status: 'Ativo',
          data_admissao: row.data_admissao,
          email: row.email,
          created_at: now,
          updated_at: now,
          created_by: actorEmail,
        });
        servidoresImportados++;
      }
    }

    this.addAuditLog({
      entity_type: 'employee',
      entity_id: 'IMPORT_CSV',
      action: 'CREATE',
      details: `Importação em lote via CSV concluída: ${servidoresImportados} novos servidores inseridos, ${servidoresAtualizados} atualizados, ${secretariasImportadas} secretarias criadas. Telefones formatados: ${parsed.telefonesValidos}, ignorados: ${parsed.telefonesIgnorados}.`,
      changed_by: actorEmail,
      user_role: actorRole,
    });

    this.saveToDisk(this.data);

    return {
      totalLinhas: parsed.totalRows,
      servidoresImportados,
      servidoresAtualizados,
      secretariasImportadas,
      secretariasAtualizadas,
      telefonesFormatados: parsed.telefonesValidos,
      telefonesIgnorados: parsed.telefonesIgnorados,
      erros: parsed.erros,
    };
  }
}

export const db = new DatabaseManager();
