import { Employee, Occurrence, AuditLog, AppUser, DashboardMetrics, Secretaria, Doctor, TenantInfo, AgendamentoPericia } from '../types/index.ts';
import { clientDb } from './localDatabase.ts';
import { signOutGoogle } from './googleAuth.ts';
import { firestoreService } from './firestore.ts';

class ApiService {
  private currentUser: AppUser | null = null;
  private activeTenantId: string = typeof window !== 'undefined' 
    ? (localStorage.getItem('ipme_active_tenant_id') || (window.location.hostname.includes('ais-dev') ? 'studio_sandbox' : 'ipme_eusebio')) 
    : 'ipme_eusebio';


  public getActiveTenantId(): string {
    return this.activeTenantId || 'ipme_eusebio';
  }

  public setActiveTenantId(tenantId: string): void {
    const clean = tenantId.trim().toLowerCase();
    this.activeTenantId = clean || 'ipme_eusebio';
    try {
      localStorage.setItem('ipme_active_tenant_id', this.activeTenantId);
      // Notifica componentes e sincroniza base local
      clientDb.setActiveTenant(this.activeTenantId);
      window.dispatchEvent(new CustomEvent('ipme_tenant_changed', { detail: { tenantId: this.activeTenantId } }));
    } catch {}
  }

  public getCurrentUser(): AppUser | null {
    return this.currentUser;
  }

  public setCurrentUser(user: AppUser | null) {
    this.currentUser = user;
    try {
      if (user) {
        localStorage.setItem('ipme_current_user', JSON.stringify(user));
      } else {
        localStorage.removeItem('ipme_current_user');
      }
    } catch {}
  }

  public logout(): void {
    this.currentUser = null;
    try {
      localStorage.removeItem('ipme_current_user');
      sessionStorage.removeItem('ipme_current_user');
    } catch {}
    try {
      fetch('/api/auth/logout', { method: 'POST', headers: this.getHeaders() }).catch(() => {});
    } catch {}
    try {
      signOutGoogle().catch(() => {});
    } catch {}
  }

  public initUser(): AppUser | null {
    try {
      const stored = localStorage.getItem('ipme_current_user');
      if (stored) {
        this.currentUser = JSON.parse(stored);
        return this.currentUser;
      }
    } catch {}
    this.currentUser = null;
    return null;
  }

  public hasUserSession(): boolean {
    return !!this.currentUser && !!this.currentUser.email;
  }

  private get actorEmail(): string {
    return this.currentUser?.email || "";
  }

  private get actorRole(): "admin" | "operator" {
    return this.currentUser?.role || "operator";
  }

  private getHeaders(): HeadersInit {
    return {
      'Content-Type': 'application/json',
      'x-user-email': this.currentUser?.email || '',
      'x-user-role': this.currentUser?.role || 'operator',
      'x-tenant-id': this.getActiveTenantId(),
    };
  }

  /**
   * Helper unificado que tenta chamar o servidor Express (/api/...), mas se estiver
   * em ambiente estático (como Vercel sem serverless ou offline), recorre transparentemente
   * ao banco local em localStorage com todos os dados oficiais do IPME.
   */
  private async request<T>(
    url: string,
    options: RequestInit | undefined,
    fallbackFn: () => T | Promise<T>
  ): Promise<T> {
    try {
      const res = await fetch(url, {
        ...options,
        headers: {
          ...this.getHeaders(),
          ...(options?.headers || {}),
        },
      });

      const contentType = res.headers.get('content-type') || '';
      // Quando Vercel hospeda estático e recebe /api/*, costuma retornar text/html (index.html)
      if (!contentType.includes('application/json')) {
        return await fallbackFn();
      }

      if (!res.ok) {
        if (res.status === 404 || res.status === 502 || res.status === 503 || res.status === 504) {
          return await fallbackFn();
        }
        const errJson = await res.json().catch(() => null);
        if (res.status >= 400 && res.status < 500) {
          const businessErr: any = new Error(errJson?.message || `Erro no servidor IPME (${res.status})`);
          businessErr.isBusinessError = true;
          if (errJson && typeof errJson === 'object') {
            Object.assign(businessErr, errJson);
          }
          throw businessErr;
        }
        return await fallbackFn();
      }

      const json = await res.json();
      if (!json.success) {
        const businessErr = new Error(json.message || 'Falha na resposta do servidor.');
        (businessErr as any).isBusinessError = true;
        throw businessErr;
      }
      return json.data;
    } catch (err: any) {
      // Se for regra de negócio explícita do backend (validação de formulário/concessão), propagamos
      if (err?.isBusinessError) {
        throw err;
      }
      // Em falha de rede/timeout/Vercel estático, utiliza a base de contingência local
      return await fallbackFn();
    }
  }

  // --- Dashboard Stats & Metrics ---
  public async getStats(): Promise<DashboardMetrics> {
    return this.request(
      '/api/stats',
      { method: 'GET' },
      async () => {
        try {
          const tid = this.getActiveTenantId();
          const [cloudOccs, cloudEmps, cloudUsers] = await Promise.all([
            firestoreService.getOccurrences(undefined, tid),
            firestoreService.getEmployees(tid),
            firestoreService.getUsers(tid),
          ]);
          clientDb.syncFromCloud(
            cloudEmps && cloudEmps.length >= 1000 ? cloudEmps : undefined,
            cloudOccs && cloudOccs.length > 0 ? cloudOccs : undefined,
            undefined,
            undefined,
            cloudUsers && cloudUsers.length > 0 ? cloudUsers : undefined
          );
        } catch (e) {
          console.warn('[API] Falha ao carregar métricas da nuvem, usando cache local:', e);
        }
        return clientDb.getMetrics();
      }
    );
  }

  // --- Employees ---
  public async getEmployees(search?: string, secretaria?: string, status?: string): Promise<Employee[]> {
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (secretaria) params.append('secretaria', secretaria);
    if (status) params.append('status', status);

    const query = params.toString() ? `?${params.toString()}` : '';
    return this.request(
      `/api/employees${query}`,
      { method: 'GET' },
      async () => {
        try {
          const cloudEmps = await firestoreService.getEmployees(this.getActiveTenantId());
          if (cloudEmps && cloudEmps.length >= 1000) {
            clientDb.syncFromCloud(cloudEmps);
            return clientDb.getEmployees(search, secretaria, status);
          }
        } catch (e) {
          console.warn('[API] Falha ao ler servidores do Firestore:', e);
        }
        return clientDb.getEmployees(search, secretaria, status);
      }
    );
  }

  public async getEmployee(matricula: string): Promise<Employee & { history: Occurrence[] }> {
    return this.request(
      `/api/employees/${matricula}`,
      { method: 'GET' },
      () => {
        const emp = clientDb.getEmployeeByMatricula(matricula);
        if (!emp) throw new Error('Servidor não encontrado.');
        const history = clientDb.getOccurrences(emp.matricula);
        return { ...emp, history };
      }
    );
  }

  public async getEmployeeByMatricula(matricula: string): Promise<Employee & { history?: Occurrence[] }> {
    return this.getEmployee(matricula);
  }

  public async createEmployee(emp: Partial<Employee>): Promise<Employee> {
    return this.request(
      '/api/employees',
      {
        method: 'POST',
        body: JSON.stringify({ ...emp, actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      async () => {
        const saved = clientDb.saveEmployee(emp, this.actorEmail, this.actorRole);
        firestoreService.saveEmployee(saved, this.getActiveTenantId()).catch(err => {
          console.warn('[Firestore] Erro ao salvar servidor na nuvem:', err);
        });
        return saved;
      }
    );
  }

  public async updateEmployee(matricula: string, emp: Partial<Employee>): Promise<Employee> {
    return this.request(
      `/api/employees/${matricula}`,
      {
        method: 'PUT',
        body: JSON.stringify({ ...emp, actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      async () => {
        const saved = clientDb.saveEmployee({ ...emp, matricula }, this.actorEmail, this.actorRole);
        firestoreService.saveEmployee(saved, this.getActiveTenantId()).catch(err => {
          console.warn('[Firestore] Erro ao atualizar servidor na nuvem:', err);
        });
        return saved;
      }
    );
  }

  public async deleteEmployee(matricula: string): Promise<boolean> {
    return this.request(
      `/api/employees/${matricula}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      async () => {
        const deleted = clientDb.deleteEmployee(matricula, this.actorEmail, this.actorRole);
        if (deleted) {
          firestoreService.deleteEmployee(matricula, this.getActiveTenantId()).catch(err => {
            console.warn('[Firestore] Erro ao deletar servidor na nuvem:', err);
          });
        }
        return deleted;
      }
    );
  }

  // --- Occurrences ---
  public async getOccurrences(matricula?: string, tipo?: string, status?: string, dataInicio?: string, dataTermino?: string): Promise<Occurrence[]> {
    const params = new URLSearchParams();
    if (matricula) params.append('matricula', matricula);
    if (tipo) params.append('tipo', tipo);
    if (status) params.append('status', status);
    if (dataInicio) params.append('dataInicio', dataInicio);
    if (dataTermino) params.append('dataTermino', dataTermino);

    const query = params.toString() ? `?${params.toString()}` : '';
    return this.request(
      `/api/occurrences${query}`,
      { method: 'GET' },
      async () => {
        try {
          const cloudOccs = await firestoreService.getOccurrences(matricula, this.getActiveTenantId());
          if (cloudOccs && cloudOccs.length > 0) {
            clientDb.syncFromCloud(undefined, cloudOccs);
            return clientDb.getOccurrences(matricula, tipo, status, dataInicio, dataTermino);
          }
        } catch (e) {
          console.warn('[API] Falha ao ler ocorrências do Firestore:', e);
        }
        return clientDb.getOccurrences(matricula, tipo, status, dataInicio, dataTermino);
      }
    );
  }

  public async getOccurrence(id: string): Promise<Occurrence> {
    return this.request(
      `/api/occurrences/${id}`,
      { method: 'GET' },
      () => {
        const occ = clientDb.getOccurrenceById(id);
        if (!occ) throw new Error('Ocorrência não encontrada.');
        return occ;
      }
    );
  }

  public async createOccurrence(occ: Partial<Occurrence>): Promise<Occurrence> {
    return this.request(
      '/api/occurrences',
      {
        method: 'POST',
        body: JSON.stringify({ ...occ, actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      async () => {
        const saved = clientDb.saveOccurrence(occ, this.actorEmail, this.actorRole);
        firestoreService.saveOccurrence(saved, this.getActiveTenantId()).catch(err => {
          console.warn('[Firestore] Erro ao salvar ocorrência na nuvem:', err);
        });
        return saved;
      }
    );
  }

  public async updateOccurrence(id: string, occ: Partial<Occurrence>): Promise<Occurrence> {
    return this.request(
      `/api/occurrences/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify({ ...occ, actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      async () => {
        const saved = clientDb.saveOccurrence({ ...occ, id }, this.actorEmail, this.actorRole);
        firestoreService.saveOccurrence(saved, this.getActiveTenantId()).catch(err => {
          console.warn('[Firestore] Erro ao atualizar ocorrência na nuvem:', err);
        });
        return saved;
      }
    );
  }

  public async prorrogarOccurrence(
    id: string,
    data: { novaDataTermino: string; motivo: string; medico?: string; crm?: string }
  ): Promise<Occurrence> {
    return this.request(
      `/api/occurrences/${id}/prorrogar`,
      {
        method: 'POST',
        body: JSON.stringify({ ...data, actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      async () => {
        const updated = clientDb.prorrogarOccurrence(id, data, this.actorEmail, this.actorRole);
        firestoreService.saveOccurrence(updated, this.getActiveTenantId()).catch(err => {
          console.warn('[Firestore] Erro ao prorrogar ocorrência na nuvem:', err);
        });
        return updated;
      }
    );
  }

  public async concluirOccurrence(
    id: string,
    parecerFinal: string,
    dataConcessao?: string,
    atoConcessao?: string,
    dataConclusao?: string
  ): Promise<Occurrence> {
    return this.request(
      `/api/occurrences/${id}/concluir`,
      {
        method: 'POST',
        body: JSON.stringify({
          parecerFinal,
          dataConcessao,
          atoConcessao,
          dataConclusao,
          actorEmail: this.actorEmail,
          actorRole: this.actorRole,
        }),
      },
      async () => {
        const updated = clientDb.concluirOccurrence(id, parecerFinal, this.actorEmail, this.actorRole, dataConcessao, atoConcessao, dataConclusao);
        firestoreService.saveOccurrence(updated, this.getActiveTenantId()).catch(err => {
          console.warn('[Firestore] Erro ao concluir ocorrência na nuvem:', err);
        });
        return updated;
      }
    );
  }

  public async retornarTrabalhoOccurrence(
    id: string,
    data: { dataRetorno: string; motivoRetorno: string; medico?: string; crm?: string; atoReversao?: string }
  ): Promise<Occurrence> {
    return this.request(
      `/api/occurrences/${id}/retorno-trabalho`,
      {
        method: 'POST',
        body: JSON.stringify({ ...data, actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      async () => {
        const updated = clientDb.retornarTrabalhoOccurrence(id, data, this.actorEmail, this.actorRole);
        firestoreService.saveOccurrence(updated, this.getActiveTenantId()).catch(err => {
          console.warn('[Firestore] Erro ao registrar retorno na nuvem:', err);
        });
        return updated;
      }
    );
  }

  public async converterOccurrenceDefinitiva(
    id: string,
    data: { dataConcessao: string; atoConcessao?: string; motivo?: string; medico?: string; crm?: string; parecerTecnico?: string }
  ): Promise<Occurrence> {
    return this.request(
      `/api/occurrences/${id}/converter-definitiva`,
      {
        method: 'POST',
        body: JSON.stringify({ ...data, actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      async () => {
        const updated = clientDb.converterOccurrenceDefinitiva(id, data, this.actorEmail, this.actorRole);
        firestoreService.saveOccurrence(updated, this.getActiveTenantId()).catch(err => {
          console.warn('[Firestore] Erro ao converter ocorrência na nuvem:', err);
        });
        return updated;
      }
    );
  }

  public async converterOccurrencePermanente(
    id: string,
    data: { dataConcessao: string; atoConcessao?: string; motivo?: string; medico?: string; crm?: string; parecerTecnico?: string }
  ): Promise<Occurrence> {
    return this.request(
      `/api/occurrences/${id}/converter-permanente`,
      {
        method: 'POST',
        body: JSON.stringify({ ...data, actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      async () => {
        const updated = clientDb.converterOccurrencePermanente(id, data, this.actorEmail, this.actorRole);
        firestoreService.saveOccurrence(updated, this.getActiveTenantId()).catch(err => {
          console.warn('[Firestore] Erro ao converter readaptação permanente na nuvem:', err);
        });
        return updated;
      }
    );
  }

  public async cancelarOccurrence(id: string, motivo: string): Promise<Occurrence> {
    return this.request(
      `/api/occurrences/${id}/cancelar`,
      {
        method: 'POST',
        body: JSON.stringify({ motivo, actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      async () => {
        const updated = clientDb.cancelarOccurrence(id, motivo, this.actorEmail, this.actorRole);
        firestoreService.saveOccurrence(updated, this.getActiveTenantId()).catch(err => {
          console.warn('[Firestore] Erro ao cancelar ocorrência na nuvem:', err);
        });
        return updated;
      }
    );
  }

  public async deleteOccurrence(id: string): Promise<boolean> {
    return this.request(
      `/api/occurrences/${id}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      async () => {
        const deleted = clientDb.deleteOccurrence(id, this.actorEmail, this.actorRole);
        if (deleted) {
          firestoreService.deleteOccurrence(id, this.getActiveTenantId()).catch(err => {
            console.warn('[Firestore] Erro ao deletar ocorrência na nuvem:', err);
          });
        }
        return deleted;
      }
    );
  }

  public async clearOccurrences(): Promise<{ deletedOccurrences: number }> {
    return this.request(
      '/api/admin/clear-occurrences',
      {
        method: 'POST',
        body: JSON.stringify({ actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      () => clientDb.clearOccurrences(this.actorEmail, this.actorRole)
    );
  }

  // --- Secretarias ---
  public async getSecretarias(): Promise<Secretaria[]> {
    return this.request(
      '/api/secretarias',
      { method: 'GET' },
      async () => {
        try {
          const cloudSecs = await firestoreService.getSecretarias(this.getActiveTenantId());
          if (cloudSecs && cloudSecs.length > 0) {
            clientDb.syncFromCloud(undefined, undefined, undefined, cloudSecs);
          }
        } catch (e) {
          console.warn('[API] Falha ao carregar secretarias da nuvem:', e);
        }
        return clientDb.getSecretarias();
      }
    );
  }

  public async createSecretaria(sec: Partial<Secretaria>): Promise<Secretaria> {
    return this.request(
      '/api/secretarias',
      {
        method: 'POST',
        body: JSON.stringify({ ...sec, actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      async () => {
        const saved = clientDb.saveSecretaria(sec, this.actorEmail, this.actorRole);
        firestoreService.saveSecretaria(saved, this.getActiveTenantId()).catch(() => {});
        return saved;
      }
    );
  }

  public async updateSecretaria(id: string, sec: Partial<Secretaria>): Promise<Secretaria> {
    return this.request(
      `/api/secretarias/${id}`,
      {
        method: 'PUT',
        body: JSON.stringify({ ...sec, actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      async () => {
        const saved = clientDb.saveSecretaria({ ...sec, id }, this.actorEmail, this.actorRole);
        firestoreService.saveSecretaria(saved, this.getActiveTenantId()).catch(() => {});
        return saved;
      }
    );
  }

  public async deleteSecretaria(id: string): Promise<boolean> {
    return this.request(
      `/api/secretarias/${id}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      async () => {
        const deleted = clientDb.deleteSecretaria(id, this.actorEmail, this.actorRole);
        if (deleted) {
          firestoreService.deleteSecretaria(id, this.getActiveTenantId()).catch(() => {});
        }
        return deleted;
      }
    );
  }

  // --- Doctors ---
  public async getDoctors(): Promise<Doctor[]> {
    return this.request(
      '/api/doctors',
      { method: 'GET' },
      async () => {
        try {
          const cloudDocs = await firestoreService.getDoctors(this.getActiveTenantId());
          if (cloudDocs && cloudDocs.length > 0) {
            clientDb.syncFromCloud(undefined, undefined, cloudDocs);
          }
        } catch (e) {
          console.warn('[API] Falha ao carregar médicos da nuvem:', e);
        }
        return clientDb.getDoctors();
      }
    );
  }

  public async createDoctor(doc: Partial<Doctor>): Promise<Doctor> {
    return this.request(
      '/api/doctors',
      {
        method: 'POST',
        body: JSON.stringify({ ...doc, actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      async () => {
        const saved = clientDb.saveDoctor(doc, this.actorEmail, this.actorRole);
        firestoreService.saveDoctor(saved, this.getActiveTenantId()).catch(() => {});
        return saved;
      }
    );
  }

  public async updateDoctor(idOrCrm: string, doc: Partial<Doctor>): Promise<Doctor> {
    return this.request(
      `/api/doctors/${encodeURIComponent(idOrCrm)}`,
      {
        method: 'PUT',
        body: JSON.stringify({ ...doc, actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      async () => {
        const saved = clientDb.saveDoctor({ ...doc, id: doc.id || idOrCrm }, this.actorEmail, this.actorRole);
        firestoreService.saveDoctor(saved, this.getActiveTenantId()).catch(() => {});
        return saved;
      }
    );
  }

  public async deleteDoctor(idOrCrm: string): Promise<boolean> {
    return this.request(
      `/api/doctors/${encodeURIComponent(idOrCrm)}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      async () => {
        const deleted = clientDb.deleteDoctor(idOrCrm, this.actorEmail, this.actorRole);
        if (deleted) {
          firestoreService.deleteDoctor(idOrCrm, this.getActiveTenantId()).catch(() => {});
        }
        return deleted;
      }
    );
  }

  public async toggleDoctorStatus(idOrCrm: string): Promise<Doctor> {
    return this.request(
      `/api/doctors/${encodeURIComponent(idOrCrm)}/toggle`,
      {
        method: 'PATCH',
        body: JSON.stringify({ actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      () => clientDb.toggleDoctorStatus(idOrCrm, this.actorEmail, this.actorRole)
    );
  }

  public async setDoctorDiretor(idOrCrm: string): Promise<Doctor> {
    return this.request(
      `/api/doctors/${encodeURIComponent(idOrCrm)}/set-diretor`,
      {
        method: 'PATCH',
        body: JSON.stringify({ actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      () => clientDb.setDoctorDiretor(idOrCrm, this.actorEmail, this.actorRole)
    );
  }

  // --- Agendamentos de Perícias ---
  public async getAgendamentos(): Promise<AgendamentoPericia[]> {
    const tid = this.getActiveTenantId();
    return this.request(
      '/api/agendamentos',
      { method: 'GET' },
      async () => {
        try {
          const cloudAgs = await firestoreService.getAgendamentos(tid);
          if (cloudAgs && Array.isArray(cloudAgs)) {
            clientDb.syncAgendamentos(cloudAgs);
            return clientDb.getAgendamentos();
          }
        } catch (e) {
          console.warn('[API] Falha ao ler agendamentos do Firestore:', e);
        }
        return clientDb.getAgendamentos();
      }
    );
  }

  public async createAgendamento(ag: Partial<AgendamentoPericia>): Promise<AgendamentoPericia> {
    const tid = this.getActiveTenantId();
    const created = await this.request(
      '/api/agendamentos',
      {
        method: 'POST',
        body: JSON.stringify({ ...ag, actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      () => clientDb.saveAgendamento(ag, this.actorEmail, this.actorRole)
    );
    if (created) {
      clientDb.upsertAgendamento(created);
      firestoreService.saveAgendamento(created, tid).catch(err => {
        console.warn('[Firestore] Erro ao salvar agendamento na nuvem:', err);
      });
    }
    return created;
  }

  public async updateAgendamento(id: string, ag: Partial<AgendamentoPericia>): Promise<AgendamentoPericia> {
    const tid = this.getActiveTenantId();
    const updated = await this.request(
      `/api/agendamentos/${encodeURIComponent(id)}`,
      {
        method: 'PUT',
        body: JSON.stringify({ ...ag, actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      () => clientDb.saveAgendamento({ ...ag, id }, this.actorEmail, this.actorRole)
    );
    if (updated) {
      clientDb.upsertAgendamento(updated);
      firestoreService.saveAgendamento(updated, tid).catch(err => {
        console.warn('[Firestore] Erro ao atualizar agendamento na nuvem:', err);
      });
    }
    return updated;
  }

  public async deleteAgendamento(id: string): Promise<boolean> {
    const tid = this.getActiveTenantId();
    const deleted = await this.request(
      `/api/agendamentos/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      () => clientDb.deleteAgendamento(id, this.actorEmail, this.actorRole)
    );
    if (deleted) {
      clientDb.removeAgendamento(id);
      firestoreService.deleteAgendamento(id, tid).catch(err => {
        console.warn('[Firestore] Erro ao excluir agendamento na nuvem:', err);
      });
    }
    return deleted;
  }

  // --- Audit Trail ---
  public async getAuditLogs(entityType?: string, entityId?: string, action?: string): Promise<AuditLog[]> {
    const params = new URLSearchParams();
    if (entityType) params.append('entityType', entityType);
    if (entityId) params.append('entityId', entityId);
    if (action) params.append('action', action);

    const query = params.toString() ? `?${params.toString()}` : '';
    return this.request(
      `/api/audit-logs${query}`,
      { method: 'GET' },
      () => clientDb.getAuditLogs(entityType, entityId, action)
    );
  }

  // --- Users ---
  public async getUsers(): Promise<AppUser[]> {
    const tid = this.getActiveTenantId();
    try {
      const cloudUsers = await firestoreService.getUsers(tid);
      if (cloudUsers && cloudUsers.length > 0) {
        clientDb.syncUsers(cloudUsers);
      } else {
        // Se a nuvem estiver vazia para este ambiente, sobe os operadores deste ambiente para o Firestore
        const localUsers = clientDb.getUsers();
        if (localUsers.length > 0) {
          localUsers.forEach(u => firestoreService.saveUser(u, tid).catch(() => {}));
        }
      }
    } catch (e) {
      console.warn(`[API] Falha ao carregar usuários da nuvem para o ambiente ${tid}:`, e);
    }
    return clientDb.getUsers();
  }

  public async createUser(user: Partial<AppUser>): Promise<AppUser> {
    const actorEmail = this.currentUser?.email || 'Pliniocatunda@gmail.com';
    const actorRole = this.currentUser?.role || 'admin';
    const tid = this.getActiveTenantId();
    const created = await this.request(
      '/api/users',
      {
        method: 'POST',
        body: JSON.stringify({ ...user, actorEmail, actorRole, tenantId: tid }),
      },
      () => clientDb.saveUser({ ...user, tenant_id: tid }, actorEmail, actorRole)
    );
    if (created) {
      clientDb.upsertUser(created);
      firestoreService.saveUser(created, tid).catch(err => {
        console.warn(`[Firestore] Erro ao salvar operador na nuvem (${tid}):`, err);
      });
    }
    return created;
  }

  public async saveUser(user: Partial<AppUser>): Promise<AppUser> {
    const targetEmail = (user.email || '').trim().toLowerCase();
    const existing = clientDb.getUsers().find(u => u.email.toLowerCase() === targetEmail);
    if (existing) {
      return this.updateUser(targetEmail, user);
    }
    return this.createUser(user);
  }

  public async updateUser(email: string, user: Partial<AppUser>): Promise<AppUser> {
    const actorEmail = this.currentUser?.email || 'Pliniocatunda@gmail.com';
    const actorRole = this.currentUser?.role || 'admin';
    const tid = this.getActiveTenantId();
    const updated = await this.request(
      `/api/users/${email}`,
      {
        method: 'PUT',
        body: JSON.stringify({ ...user, actorEmail, actorRole, tenantId: tid }),
      },
      () => clientDb.saveUser({ ...user, email, tenant_id: tid }, actorEmail, actorRole)
    );
    if (updated) {
      clientDb.upsertUser(updated);
      firestoreService.saveUser(updated, tid).catch(err => {
        console.warn(`[Firestore] Erro ao atualizar operador na nuvem (${tid}):`, err);
      });
    }
    return updated;
  }

  public async deleteUser(email: string): Promise<boolean> {
    const actorEmail = this.currentUser?.email || 'Pliniocatunda@gmail.com';
    const actorRole = this.currentUser?.role || 'admin';
    const tid = this.getActiveTenantId();
    const deleted = await this.request(
      `/api/users/${email}`,
      {
        method: 'DELETE',
        body: JSON.stringify({ actorEmail, actorRole, tenantId: tid }),
      },
      () => clientDb.deleteUser(email, actorEmail, actorRole)
    );
    if (deleted) {
      clientDb.deleteUser(email, actorEmail, actorRole);
      firestoreService.deleteUser(email, tid).catch(err => {
        console.warn(`[Firestore] Erro ao excluir operador na nuvem (${tid}):`, err);
      });
    }
    return deleted;
  }

  public async login(email: string, name?: string, provider: 'google' | 'corporate' = 'corporate', password?: string, tenantId?: string): Promise<AppUser> {
    const tid = tenantId || this.getActiveTenantId();
    if (tenantId && email.toLowerCase() !== 'pliniocatunda@gmail.com') {
      this.setActiveTenantId(tenantId);
    }

    // Antes de validar o login, sincroniza operadores com o Google Cloud Firestore
    try {
      const emailNorm = email.trim().toLowerCase();
      const localUser = clientDb.getUsers().find(u => u.email.toLowerCase() === emailNorm);
      if (!localUser || provider === 'corporate') {
        const cloudUsers = await firestoreService.getUsers(tid);
        if (cloudUsers && cloudUsers.length > 0) {
          clientDb.syncUsers(cloudUsers);
        }
      }
    } catch (e) {
      console.warn('[API] Aviso ao buscar operadores da nuvem antes de logar:', e);
    }

    const user = await this.request(
      '/api/auth/login',
      {
        method: 'POST',
        body: JSON.stringify({ email, name, provider, password, tenantId }),
      },
      () => clientDb.login(email, name, provider, password, tenantId)
    );
    if (user) {
      if (user.email.toLowerCase() === 'pliniocatunda@gmail.com') {
        user.is_master_admin = true;
      }
      if (!user.is_master_admin && user.tenant_id) {
        this.setActiveTenantId(user.tenant_id);
      }
      clientDb.upsertUser(user);
      // Persiste o último login no Firestore
      firestoreService.saveUser(user, tid).catch(() => {});
    }
    this.setCurrentUser(user);
    return user;
  }

  public async confirmEmail(email: string, codeOrToken: string): Promise<AppUser> {
    const actorEmail = this.currentUser?.email || 'Sistema IPME';
    const user = await this.request(
      '/api/auth/confirm-email',
      {
        method: 'POST',
        body: JSON.stringify({ email, code: codeOrToken, actorEmail }),
      },
      () => clientDb.confirmEmail(email, codeOrToken, actorEmail)
    );
    if (user) {
      clientDb.upsertUser(user);
    }
    return user;
  }

  public async resendConfirmationEmail(email: string): Promise<{ success: boolean; code: string; token: string; email: string; name: string }> {
    const actorEmail = this.currentUser?.email || 'Sistema IPME';
    return this.request(
      '/api/auth/resend-confirmation',
      {
        method: 'POST',
        body: JSON.stringify({ email, actorEmail }),
      },
      () => clientDb.resendConfirmationEmail(email, actorEmail)
    );
  }

  public async changePassword(email: string, currentPass: string, newPass: string): Promise<AppUser> {
    const actorEmail = this.currentUser?.email || email;
    const user = await this.request(
      '/api/auth/change-password',
      {
        method: 'POST',
        body: JSON.stringify({ email, currentPassword: currentPass, newPassword: newPass, actorEmail }),
      },
      () => clientDb.changePassword(email, currentPass, newPass, actorEmail)
    );
    if (user) {
      clientDb.upsertUser(user);
    }
    if (this.currentUser && this.currentUser.email.toLowerCase() === email.toLowerCase()) {
      this.setCurrentUser(user);
    }
    return user;
  }

  public async importCadastroCSV(
    csvText: string,
    substituirExistentes: boolean
  ): Promise<{
    totalLinhas: number;
    servidoresImportados: number;
    servidoresAtualizados: number;
    secretariasImportadas: number;
    secretariasAtualizadas: number;
    telefonesFormatados: number;
    telefonesIgnorados: number;
    erros: string[];
  }> {
    return this.request(
      '/api/admin/import-csv',
      {
        method: 'POST',
        body: JSON.stringify({
          csvText,
          substituirExistentes,
          actorEmail: this.actorEmail,
          actorRole: this.actorRole,
        }),
      },
      () => clientDb.importCadastroCSV(csvText, substituirExistentes, this.actorEmail, this.actorRole)
    );
  }

  // --- Tenants & Environment APIs ---
  public async getTenants(): Promise<TenantInfo[]> {
    return this.request(
      '/api/tenants',
      { method: 'GET' },
      async () => {
        const defaultTenants: TenantInfo[] = [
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

        let customTenants: TenantInfo[] = [];
        if (typeof window !== 'undefined') {
          try {
            const raw = localStorage.getItem('ipme_custom_tenants');
            if (raw) {
              customTenants = JSON.parse(raw);
            }
          } catch {}
        }

        try {
          const remoteTenants = await firestoreService.getTenants();
          if (remoteTenants && remoteTenants.length > 0) {
            for (const rt of remoteTenants) {
              const existingIdx = customTenants.findIndex(ct => ct.id === rt.id);
              if (existingIdx >= 0) {
                const ctTime = Date.parse(customTenants[existingIdx].updated_at || customTenants[existingIdx].created_at || '0') || 0;
                const rtTime = Date.parse(rt.updated_at || rt.created_at || '0') || 0;
                if (rtTime >= ctTime) {
                  customTenants[existingIdx] = { ...customTenants[existingIdx], ...rt };
                }
              } else {
                customTenants.push(rt);
              }
            }
          }
        } catch {}

        const all = [...defaultTenants];
        for (const ct of customTenants) {
          const idx = all.findIndex(t => t.id === ct.id);
          if (idx >= 0) {
            all[idx] = { ...all[idx], ...ct };
          } else {
            all.push(ct);
          }
        }
        return all;
      }
    );
  }

  public async getCurrentTenant(): Promise<TenantInfo> {
    return this.request(
      '/api/tenants/current',
      { method: 'GET' },
      async () => {
        const list = await this.getTenants();
        return list.find(t => t.id === this.getActiveTenantId()) || list[0];
      }
    );
  }

  private persistTenantLocalCache(saved: TenantInfo, initPartitionSeed = false): void {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem('ipme_custom_tenants');
      const list: TenantInfo[] = raw ? JSON.parse(raw) : [];
      const idx = list.findIndex(t => t.id === saved.id);
      if (idx >= 0) {
        list[idx] = { ...list[idx], ...saved };
      } else {
        list.push(saved);
      }
      localStorage.setItem('ipme_custom_tenants', JSON.stringify(list));

      if (initPartitionSeed) {
        const storageKey = `ipme_browser_db_tenant_${saved.id}`;
        if (!localStorage.getItem(storageKey)) {
          const freshSeed = {
            employees: [],
            occurrences: [],
            secretarias: [],
            doctors: [],
            users: [
              {
                id: 'admin_tenant',
                email: this.actorEmail || 'admin@instituto.gov.br',
                name: 'Administrador Local',
                role: 'admin',
                ativo: true,
                is_presidente: true,
                is_medico_perito: false,
                cargo: 'Gestor Previdenciário',
                departamento: saved.nome,
                created_at: new Date().toISOString(),
              }
            ],
            audit_logs: [
              {
                id: `audit_init_${Date.now()}`,
                entity_type: 'user',
                entity_id: saved.id,
                action: 'CREATE',
                details: `Partição de banco de dados para ${saved.nome} criada com isolamento total.`,
                changed_by: this.actorEmail || 'Sistema',
                user_role: 'admin',
                timestamp: new Date().toISOString(),
              }
            ],
          };
          localStorage.setItem(storageKey, JSON.stringify(freshSeed));
        }
      }
    } catch (e) {
      console.error('Erro ao salvar tenant localmente:', e);
    }
  }

  public async saveTenant(tenant: Partial<TenantInfo> & { nome: string; sigla: string }): Promise<TenantInfo> {
    const isExistingId = Boolean(tenant.id && tenant.id.trim());
    const rawId = isExistingId
      ? tenant.id!.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '')
      : tenant.sigla.toLowerCase().replace(/[^a-z0-9]/g, '_');
    const id = isExistingId ? rawId : (rawId.startsWith('tenant_') ? rawId : `tenant_${rawId}`);

    const saved = await this.request(
      '/api/tenants',
      {
        method: 'POST',
        body: JSON.stringify({ ...tenant, id }),
      },
      async () => {
        const now = new Date().toISOString();
        const created: TenantInfo = {
          id,
          nome: tenant.nome.trim(),
          sigla: tenant.sigla.trim(),
          cnpj: tenant.cnpj?.trim() || '00.000.000/0001-00',
          endereco: tenant.endereco?.trim() || '',
          bairro: tenant.bairro?.trim() || '',
          cep: tenant.cep?.trim() || '',
          telefone: tenant.telefone?.trim() || '',
          cidade: tenant.cidade?.trim() || 'Município',
          uf: tenant.uf?.trim().toUpperCase().slice(0, 2) || 'CE',
          ambiente: tenant.ambiente || 'producao',
          ativo: tenant.ativo !== undefined ? tenant.ativo : true,
          created_at: tenant.created_at || now,
          updated_at: now,
          descricao: tenant.descricao?.trim() || `Instância de banco de dados isolada para ${tenant.nome}.`,
        };
        this.persistTenantLocalCache(created, !isExistingId);
        return created;
      }
    );

    this.persistTenantLocalCache(saved, !isExistingId);
    firestoreService.saveTenant(saved).catch(() => {});
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ipme_tenant_updated', { detail: { tenant: saved } }));
    }
    return saved;
  }

  public async updateTenant(id: string, tenant: Partial<TenantInfo> & { nome: string; sigla: string }): Promise<TenantInfo> {
    const cleanId = id.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '');

    const updated = await this.request(
      `/api/tenants/${encodeURIComponent(cleanId)}`,
      {
        method: 'PUT',
        body: JSON.stringify({ ...tenant, id: cleanId }),
      },
      async () => {
        const list = await this.getTenants();
        const current = list.find(t => t.id === cleanId);
        const now = new Date().toISOString();
        const next: TenantInfo = {
          ...(current || {
            id: cleanId,
            nome: tenant.nome.trim(),
            sigla: tenant.sigla.trim(),
            cnpj: '00.000.000/0001-00',
            cidade: 'Município',
            uf: 'CE',
            ambiente: 'producao',
            ativo: true,
            created_at: now,
          }),
          id: cleanId,
          nome: tenant.nome.trim(),
          sigla: tenant.sigla.trim(),
          cnpj: tenant.cnpj !== undefined ? (tenant.cnpj.trim() || '00.000.000/0001-00') : (current?.cnpj || '00.000.000/0001-00'),
          endereco: tenant.endereco !== undefined ? tenant.endereco.trim() : (current?.endereco || ''),
          bairro: tenant.bairro !== undefined ? tenant.bairro.trim() : (current?.bairro || ''),
          cep: tenant.cep !== undefined ? tenant.cep.trim() : (current?.cep || ''),
          telefone: tenant.telefone !== undefined ? tenant.telefone.trim() : (current?.telefone || ''),
          cidade: tenant.cidade !== undefined ? (tenant.cidade.trim() || 'Município') : (current?.cidade || 'Município'),
          uf: tenant.uf !== undefined ? (tenant.uf.trim().toUpperCase().slice(0, 2) || 'CE') : (current?.uf || 'CE'),
          ambiente: tenant.ambiente || current?.ambiente || 'producao',
          ativo: tenant.ativo !== undefined ? tenant.ativo : (current?.ativo ?? true),
          descricao: tenant.descricao !== undefined ? tenant.descricao.trim() : current?.descricao,
          updated_at: now,
        };
        this.persistTenantLocalCache(next, false);
        return next;
      }
    );

    this.persistTenantLocalCache(updated, false);
    firestoreService.saveTenant(updated).catch(() => {});
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('ipme_tenant_updated', { detail: { tenant: updated } }));
    }
    return updated;
  }

  public async resetSandbox(): Promise<boolean> {
    return this.request(
      '/api/tenants/reset-sandbox',
      {
        method: 'POST',
        body: JSON.stringify({ actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      () => {
        clientDb.resetSandbox();
        return true;
      }
    );
  }

  public async resetEusebioOfficial(): Promise<boolean> {
    return this.request(
      '/api/tenants/reset-eusebio',
      {
        method: 'POST',
        body: JSON.stringify({ actorEmail: this.actorEmail, actorRole: this.actorRole }),
      },
      () => {
        clientDb.resetEusebioOfficial();
        return true;
      }
    );
  }

  // --- Central de Nuvem Firestore & Backup de Contingência ---
  public exportBackup(): void {
    clientDb.downloadBackupFile();
  }

  public importBackup(data: any): { success: boolean; employees: number; occurrences: number } {
    return clientDb.importFullData(data);
  }

  public async publishToCloud(onProgress?: (msg: string, pct: number) => void): Promise<{ success: boolean; totalUploaded: number; message: string }> {
    const fullData = clientDb.getFullData();
    return firestoreService.uploadFullDatabaseToFirestore(this.getActiveTenantId(), fullData, onProgress);
  }

  public async getCloudSummary(): Promise<{ connected: boolean; occurrencesCount: number; employeesCount: number; usersCount?: number }> {
    return firestoreService.getCloudSummary(this.getActiveTenantId());
  }

  public getLocalSummary(): { employeesCount: number; occurrencesCount: number; doctorsCount: number; secretariasCount: number; usersCount: number } {
    const data = clientDb.getFullData();
    return {
      employeesCount: data.employees?.length || 0,
      occurrencesCount: data.occurrences?.length || 0,
      doctorsCount: data.doctors?.length || 0,
      secretariasCount: data.secretarias?.length || 0,
      usersCount: data.users?.length || 0,
    };
  }

  public async downloadFromCloud(): Promise<{ success: boolean; employees: number; occurrences: number }> {
    const cloudData = await firestoreService.downloadFullDatabaseFromFirestore(this.getActiveTenantId());
    if (!cloudData) {
      throw new Error('Nenhum dado encontrado no Cloud Firestore para este ambiente.');
    }
    return clientDb.importFullData(cloudData);
  }
}

export const api = new ApiService();


