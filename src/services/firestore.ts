import { initializeApp, getApps, getApp } from 'firebase/app';
import { 
  getFirestore, 
  collection, 
  doc, 
  getDoc, 
  getDocs, 
  setDoc, 
  deleteDoc, 
  query, 
  where, 
  orderBy, 
  limit, 
  writeBatch,
  getDocFromServer
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { Employee, Occurrence, Doctor, Secretaria, AppUser, AuditLog, TenantInfo, AgendamentoPericia } from '../types/index.ts';

// Initialize Firebase App
const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

// Initialize Firestore with specific database ID if configured
export const firestoreDb = firebaseConfig.firestoreDatabaseId 
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);

/**
 * Validates connection to Firestore server directly.
 */
export async function validateFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(firestoreDb, 'test', 'connection'));
    console.info('Cloud Firestore conectado com sucesso ao projeto:', firebaseConfig.projectId);
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.warn('Firestore offline ou aguardando conexão de rede.');
    } else {
      console.info('Firestore handshake:', (error as Error).message);
    }
    return false;
  }
}

// Collections references
export const COLLECTIONS = {
  TENANTS: 'tenants',
  EMPLOYEES: 'employees',
  OCCURRENCES: 'occurrences',
  DOCTORS: 'doctors',
  SECRETARIAS: 'secretarias',
  USERS: 'users',
  AUDIT_LOGS: 'audit_logs',
  AGENDAMENTOS: 'agendamentos',
} as const;

export function getTenantCollectionPath(colName: string, tenantId?: string): string {
  const tid = tenantId || (typeof window !== 'undefined' ? localStorage.getItem('ipme_active_tenant_id') || 'ipme_eusebio' : 'ipme_eusebio');
  const clean = tid.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'ipme_eusebio';
  return `tenants/${clean}/${colName}`;
}

/**
 * Firestore Service for IPME with Strict Tenant Isolation
 */
export const firestoreService = {
  // Test connection
  testConnection: validateFirestoreConnection,

  getTenantId(tenantId?: string): string {
    return tenantId || (typeof window !== 'undefined' ? localStorage.getItem('ipme_active_tenant_id') || 'ipme_eusebio' : 'ipme_eusebio');
  },

  // --- Tenants Registry ---
  async getTenants(): Promise<TenantInfo[]> {
    const snap = await getDocs(collection(firestoreDb, COLLECTIONS.TENANTS));
    return snap.docs.map(d => d.data() as TenantInfo);
  },

  async saveTenant(tenant: TenantInfo): Promise<void> {
    const cleanPayload: Record<string, any> = {
      id: String(tenant.id || '').trim().slice(0, 100),
      nome: String(tenant.nome || '').trim().slice(0, 200),
      sigla: String(tenant.sigla || '').trim().slice(0, 60),
      cnpj: String(tenant.cnpj || '00.000.000/0001-00').trim().slice(0, 30),
      cidade: String(tenant.cidade || 'Município').trim().slice(0, 120),
      uf: String(tenant.uf || 'CE').trim().toUpperCase().slice(0, 2),
      ambiente: tenant.ambiente === 'homologacao' ? 'homologacao' : 'producao',
      ativo: tenant.ativo !== undefined ? Boolean(tenant.ativo) : true,
      created_at: tenant.created_at || new Date().toISOString(),
      updated_at: tenant.updated_at || new Date().toISOString(),
      endereco: tenant.endereco !== undefined ? String(tenant.endereco).trim().slice(0, 250) : '',
      bairro: tenant.bairro !== undefined ? String(tenant.bairro).trim().slice(0, 120) : '',
      cep: tenant.cep !== undefined ? String(tenant.cep).trim().slice(0, 20) : '',
      telefone: tenant.telefone !== undefined ? String(tenant.telefone).trim().slice(0, 30) : '',
    };
    if (tenant.descricao !== undefined) {
      cleanPayload.descricao = String(tenant.descricao).trim().slice(0, 500);
    }
    if (tenant.logo_url) {
      cleanPayload.logo_url = String(tenant.logo_url).trim();
    }
    await setDoc(doc(firestoreDb, COLLECTIONS.TENANTS, cleanPayload.id), cleanPayload, { merge: true });
  },

  // --- Employees (Tenant Isolated) ---
  async getEmployees(tenantId?: string): Promise<Employee[]> {
    const tid = this.getTenantId(tenantId);
    const snap = await getDocs(collection(firestoreDb, getTenantCollectionPath(COLLECTIONS.EMPLOYEES, tid)));
    return snap.docs.map(d => d.data() as Employee);
  },

  async saveEmployee(emp: Employee, tenantId?: string): Promise<void> {
    const tid = this.getTenantId(tenantId);
    await setDoc(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.EMPLOYEES, tid), emp.matricula), emp, { merge: true });
  },

  async deleteEmployee(matricula: string, tenantId?: string): Promise<void> {
    const tid = this.getTenantId(tenantId);
    await deleteDoc(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.EMPLOYEES, tid), matricula));
  },

  // --- Occurrences (Tenant Isolated) ---
  async getOccurrences(matricula?: string, tenantId?: string): Promise<Occurrence[]> {
    const tid = this.getTenantId(tenantId);
    const colRef = collection(firestoreDb, getTenantCollectionPath(COLLECTIONS.OCCURRENCES, tid));
    let q;
    if (matricula) {
      q = query(colRef, where('matricula', '==', matricula));
    } else {
      q = query(colRef);
    }
    const snap = await getDocs(q);
    return snap.docs.map(d => d.data() as Occurrence);
  },

  async saveOccurrence(occ: Occurrence, tenantId?: string): Promise<void> {
    const tid = this.getTenantId(tenantId);
    await setDoc(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.OCCURRENCES, tid), String(occ.id)), occ, { merge: true });
  },

  async deleteOccurrence(id: string, tenantId?: string): Promise<void> {
    const tid = this.getTenantId(tenantId);
    await deleteDoc(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.OCCURRENCES, tid), String(id)));
  },

  // --- Doctors (Tenant Isolated) ---
  async getDoctors(tenantId?: string): Promise<Doctor[]> {
    const tid = this.getTenantId(tenantId);
    const snap = await getDocs(collection(firestoreDb, getTenantCollectionPath(COLLECTIONS.DOCTORS, tid)));
    return snap.docs.map(d => d.data() as Doctor);
  },

  async saveDoctor(docItem: Doctor, tenantId?: string): Promise<void> {
    const tid = this.getTenantId(tenantId);
    await setDoc(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.DOCTORS, tid), String(docItem.id)), docItem, { merge: true });
  },

  async deleteDoctor(id: string, tenantId?: string): Promise<void> {
    const tid = this.getTenantId(tenantId);
    await deleteDoc(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.DOCTORS, tid), String(id)));
  },

  // --- Secretarias (Tenant Isolated) ---
  async getSecretarias(tenantId?: string): Promise<Secretaria[]> {
    const tid = this.getTenantId(tenantId);
    const snap = await getDocs(collection(firestoreDb, getTenantCollectionPath(COLLECTIONS.SECRETARIAS, tid)));
    return snap.docs.map(d => d.data() as Secretaria);
  },

  async saveSecretaria(sec: Secretaria, tenantId?: string): Promise<void> {
    const tid = this.getTenantId(tenantId);
    await setDoc(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.SECRETARIAS, tid), sec.id), sec, { merge: true });
  },

  async deleteSecretaria(id: string, tenantId?: string): Promise<void> {
    const tid = this.getTenantId(tenantId);
    await deleteDoc(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.SECRETARIAS, tid), id));
  },

  // --- Agendamentos de Perícias (Tenant Isolated) ---
  async getAgendamentos(tenantId?: string): Promise<AgendamentoPericia[]> {
    const tid = this.getTenantId(tenantId);
    const snap = await getDocs(
      query(
        collection(firestoreDb, getTenantCollectionPath(COLLECTIONS.AGENDAMENTOS, tid)),
        limit(1000)
      )
    );
    return snap.docs.map(d => d.data() as AgendamentoPericia);
  },

  async saveAgendamento(item: AgendamentoPericia, tenantId?: string): Promise<void> {
    const tid = this.getTenantId(tenantId);
    const cleanNome = String(item.nome || '').trim().slice(0, 200);
    const cleanData = String(item.data || '').trim().slice(0, 10);
    const cleanHorario = String(item.horario || '07:00').trim().slice(0, 5);
    const cleanMatricula = String(item.matricula || '').trim().slice(0, 30);
    const cleanSecretaria = String(item.secretaria || '').trim().slice(0, 200);
    const cleanMedicoId = String(item.medico_id || '').trim().slice(0, 100);
    const cleanMedicoNome = String(item.medico_nome || '').trim().slice(0, 200);
    const cleanMedicoCrm = String(item.medico_crm || '').trim().slice(0, 50);
    const payload: AgendamentoPericia = {
      id: String(item.id).trim(),
      data: cleanData,
      horario: /^\d{2}:\d{2}$/.test(cleanHorario) ? cleanHorario : '07:00',
      nome: cleanNome,
      created_at: item.created_at || new Date().toISOString(),
      updated_at: item.updated_at || new Date().toISOString(),
      created_by: String(item.created_by || '').trim().slice(0, 200),
    };
    if (cleanMatricula) payload.matricula = cleanMatricula;
    if (cleanSecretaria) payload.secretaria = cleanSecretaria;
    if (cleanMedicoId) payload.medico_id = cleanMedicoId;
    if (cleanMedicoNome) payload.medico_nome = cleanMedicoNome;
    if (cleanMedicoCrm) payload.medico_crm = cleanMedicoCrm;
    await setDoc(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.AGENDAMENTOS, tid), payload.id), payload, { merge: true });
  },

  async deleteAgendamento(id: string, tenantId?: string): Promise<void> {
    const tid = this.getTenantId(tenantId);
    await deleteDoc(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.AGENDAMENTOS, tid), String(id)));
  },

  // --- Audit Logs (Tenant Isolated) ---
  async getAuditLogs(max = 100, tenantId?: string): Promise<AuditLog[]> {
    const tid = this.getTenantId(tenantId);
    const q = query(collection(firestoreDb, getTenantCollectionPath(COLLECTIONS.AUDIT_LOGS, tid)), orderBy('timestamp', 'desc'), limit(max));
    const snap = await getDocs(q);
    return snap.docs.map(d => d.data() as AuditLog);
  },

  async addAuditLog(log: AuditLog, tenantId?: string): Promise<void> {
    const tid = this.getTenantId(tenantId);
    await setDoc(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.AUDIT_LOGS, tid), log.id), log);
  },

  // --- Users (Isolamento Estrito por Tenant) ---
  async getUsers(tenantId?: string): Promise<AppUser[]> {
    const tid = this.getTenantId(tenantId);
    const usersMap = new Map<string, AppUser>();
    
    // Consulta exclusivamente a partição do Tenant no Firestore: tenants/{tid}/users
    try {
      const snapTenant = await getDocs(collection(firestoreDb, getTenantCollectionPath(COLLECTIONS.USERS, tid)));
      snapTenant.docs.forEach(d => {
        const u = d.data() as AppUser;
        if (u && u.email) usersMap.set(u.email.toLowerCase().trim(), u);
      });
    } catch (e) {
      console.warn(`[Firestore] Falha ao carregar operadores da partição ${tid}:`, e);
    }

    return Array.from(usersMap.values());
  },

  async saveUser(user: AppUser, tenantId?: string): Promise<void> {
    const tid = this.getTenantId(tenantId);
    const docId = user.email.toLowerCase().trim();
    const userToSave: AppUser = {
      ...user,
      tenant_id: tid,
    };
    // Grava exclusivamente na partição do Tenant
    await setDoc(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.USERS, tid), docId), userToSave, { merge: true });
  },

  async deleteUser(email: string, tenantId?: string): Promise<void> {
    const tid = this.getTenantId(tenantId);
    const docId = email.toLowerCase().trim();
    // Exclui exclusivamente da partição do Tenant
    await deleteDoc(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.USERS, tid), docId)).catch(() => {});
  },

  /**
   * Retorna um resumo rápido do que está atualmente gravado no Cloud Firestore para o Tenant
   */
  async getCloudSummary(tenantId?: string): Promise<{
    connected: boolean;
    occurrencesCount: number;
    employeesCount: number;
    usersCount?: number;
    lastUpdated?: string;
  }> {
    const tid = this.getTenantId(tenantId);
    try {
      const isOnline = await validateFirestoreConnection();
      if (!isOnline) {
        return { connected: false, occurrencesCount: 0, employeesCount: 0 };
      }
      const [occSnap, empSnap, usrSnap] = await Promise.all([
        getDocs(collection(firestoreDb, getTenantCollectionPath(COLLECTIONS.OCCURRENCES, tid))),
        getDocs(collection(firestoreDb, getTenantCollectionPath(COLLECTIONS.EMPLOYEES, tid))),
        getDocs(collection(firestoreDb, getTenantCollectionPath(COLLECTIONS.USERS, tid))),
      ]);
      return {
        connected: true,
        occurrencesCount: occSnap.size,
        employeesCount: empSnap.size,
        usersCount: usrSnap.size,
      };
    } catch (err) {
      console.warn('[Firestore] Erro ao obter resumo da nuvem:', err);
      return { connected: false, occurrencesCount: 0, employeesCount: 0 };
    }
  },

  /**
   * Faz upload completo e em lotes de toda a base (servidores, licenças, médicos, secretarias, operadores)
   * para a partição isolada do Tenant no Google Cloud Firestore.
   */
  async uploadFullDatabaseToFirestore(
    tenantId: string,
    data: {
      employees: Employee[];
      occurrences: Occurrence[];
      doctors?: Doctor[];
      secretarias?: Secretaria[];
      agendamentos?: AgendamentoPericia[];
      users?: AppUser[];
      audit_logs?: AuditLog[];
    },
    onProgress?: (message: string, percent: number) => void
  ): Promise<{ success: boolean; totalUploaded: number; message: string }> {
    const tid = this.getTenantId(tenantId);
    let totalUploaded = 0;

    onProgress?.('Conectando ao Google Cloud Firestore...', 5);

    // 0. Operadores e Usuários Credenciados
    if (data.users && data.users.length > 0) {
      onProgress?.(`Enviando ${data.users.length} operadores do sistema...`, 10);
      const batchUser = writeBatch(firestoreDb);
      for (const u of data.users) {
        if (!u.email) continue;
        const docId = u.email.toLowerCase().trim();
        const tenantUser = { ...u, tenant_id: tid };
        batchUser.set(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.USERS, tid), docId), tenantUser, { merge: true });
        totalUploaded++;
      }
      await batchUser.commit();
    }

    // 1. Médicos Peritos
    if (data.doctors && data.doctors.length > 0) {
      onProgress?.(`Enviando ${data.doctors.length} médicos peritos...`, 15);
      const batchDoc = writeBatch(firestoreDb);
      for (const d of data.doctors) {
        batchDoc.set(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.DOCTORS, tid), String(d.id)), d, { merge: true });
        totalUploaded++;
      }
      await batchDoc.commit();
    }

    // 2. Secretarias Municipais
    if (data.secretarias && data.secretarias.length > 0) {
      onProgress?.(`Enviando catálogo de ${data.secretarias.length} secretarias...`, 20);
      const batchSec = writeBatch(firestoreDb);
      for (const s of data.secretarias) {
        batchSec.set(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.SECRETARIAS, tid), s.id), s, { merge: true });
        totalUploaded++;
      }
      await batchSec.commit();
    }

    // 2.1 Agendamentos de Perícias
    if (data.agendamentos && data.agendamentos.length > 0) {
      onProgress?.(`Enviando ${data.agendamentos.length} agendamentos de perícias...`, 25);
      const agChunks: AgendamentoPericia[][] = [];
      for (let i = 0; i < data.agendamentos.length; i += 400) {
        agChunks.push(data.agendamentos.slice(i, i + 400));
      }
      for (const chunk of agChunks) {
        const batchAg = writeBatch(firestoreDb);
        for (const a of chunk) {
          if (!a.id) continue;
          batchAg.set(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.AGENDAMENTOS, tid), String(a.id)), a, { merge: true });
          totalUploaded++;
        }
        await batchAg.commit();
      }
    }

    // 3. Ocorrências (Licenças de Saúde, Readaptações, Maternidade)
    if (data.occurrences && data.occurrences.length > 0) {
      onProgress?.(`Enviando ${data.occurrences.length} licenças e ocorrências periciais...`, 30);
      const occChunks: Occurrence[][] = [];
      for (let i = 0; i < data.occurrences.length; i += 400) {
        occChunks.push(data.occurrences.slice(i, i + 400));
      }
      for (let idx = 0; idx < occChunks.length; idx++) {
        const chunk = occChunks[idx];
        const batchOcc = writeBatch(firestoreDb);
        for (const o of chunk) {
          batchOcc.set(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.OCCURRENCES, tid), String(o.id)), o, { merge: true });
          totalUploaded++;
        }
        await batchOcc.commit();
      }
    }

    // 4. Servidores em lotes de 400 (limite seguro do Firestore)
    if (data.employees && data.employees.length > 0) {
      const empChunks: Employee[][] = [];
      for (let i = 0; i < data.employees.length; i += 400) {
        empChunks.push(data.employees.slice(i, i + 400));
      }
      for (let idx = 0; idx < empChunks.length; idx++) {
        const chunk = empChunks[idx];
        const pct = 40 + Math.round(((idx + 1) / empChunks.length) * 50);
        onProgress?.(`Enviando servidores para a nuvem (${Math.min((idx + 1) * 400, data.employees.length)} de ${data.employees.length})...`, pct);
        const batchEmp = writeBatch(firestoreDb);
        for (const e of chunk) {
          if (!e.matricula || !String(e.matricula).trim()) continue;
          const cleanMatricula = String(e.matricula).trim().replace(/[\/\\]/g, '_');
          batchEmp.set(doc(firestoreDb, getTenantCollectionPath(COLLECTIONS.EMPLOYEES, tid), cleanMatricula), e, { merge: true });
          totalUploaded++;
        }
        await batchEmp.commit();
      }
    }

    // 5. Atualiza Metadados do Tenant
    onProgress?.('Gravando metadados e selo de segurança...', 95);
    await setDoc(doc(firestoreDb, COLLECTIONS.TENANTS, tid), {
      id: tid,
      updated_at: new Date().toISOString(),
      occurrences_count: data.occurrences?.length || 0,
      employees_count: data.employees?.length || 0,
      status: 'ativo_nuvem',
    }, { merge: true });

    onProgress?.('Publicação concluída com sucesso!', 100);

    return {
      success: true,
      totalUploaded,
      message: `Sucesso! ${data.employees?.length || 0} servidores e ${data.occurrences?.length || 0} licenças foram gravados com sucesso no Cloud Firestore.`
    };
  },

  /**
   * Baixa a base completa do Tenant a partir do Cloud Firestore
   */
  async downloadFullDatabaseFromFirestore(tenantId?: string): Promise<{
    employees: Employee[];
    occurrences: Occurrence[];
    doctors: Doctor[];
    secretarias: Secretaria[];
    agendamentos: AgendamentoPericia[];
    users: AppUser[];
    audit_logs: AuditLog[];
  } | null> {
    const tid = this.getTenantId(tenantId);
    try {
      const occs = await this.getOccurrences(undefined, tid);
      if (occs.length === 0) {
        return null;
      }
      const [emps, docs, secs, ags, logs, usrs] = await Promise.all([
        this.getEmployees(tid),
        this.getDoctors(tid),
        this.getSecretarias(tid),
        this.getAgendamentos(tid).catch(() => []),
        this.getAuditLogs(100, tid),
        this.getUsers(tid),
      ]);

      return {
        employees: emps,
        occurrences: occs,
        doctors: docs,
        secretarias: secs,
        agendamentos: ags,
        users: usrs,
        audit_logs: logs,
      };
    } catch (err) {
      console.warn('Erro ao carregar dados completos do Firestore:', err);
      return null;
    }
  },

  /**
   * Sincronização automática para primeira carga se o Firestore estiver vazio
   */
  async syncInitialDataIfEmpty(initialData: {
    employees: Employee[];
    occurrences: Occurrence[];
    doctors: Doctor[];
    secretarias: Secretaria[];
    users: AppUser[];
  }): Promise<{ synced: boolean; message: string }> {
    try {
      const tid = this.getTenantId();
      const snap = await getDocs(query(collection(firestoreDb, getTenantCollectionPath(COLLECTIONS.OCCURRENCES, tid)), limit(1)));
      if (!snap.empty) {
        return { synced: false, message: 'Cloud Firestore já possui dados cadastrados.' };
      }
      const res = await this.uploadFullDatabaseToFirestore(tid, initialData);
      return { synced: res.success, message: res.message };
    } catch (err) {
      return { synced: false, message: (err as Error).message };
    }
  }
};
