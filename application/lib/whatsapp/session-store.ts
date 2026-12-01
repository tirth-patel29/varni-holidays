/**
 * VARNI HOLIDAYS - WhatsApp Bot Session Store
 * Tracks active conversational state and context per user phone number,
 * backed by Neon PostgreSQL (whatsapp_sessions) with in-memory fallback.
 */

import { prisma } from '@/lib/prisma';
import { WhatsAppSessionData, BotFlowType } from './types';

class WhatsAppSessionStore {
  private sessions: Map<string, WhatsAppSessionData> = new Map();
  private readonly SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
  private dbTableMissing = false;

  private isMissingTableError(err: any): boolean {
    const msg = String(err?.message || '');
    return err?.code === 'P2021' || msg.includes('does not exist');
  }

  public hydrateSession(
    phone: string,
    snapshot?: Partial<WhatsAppSessionData> | null
  ): WhatsAppSessionData | null {
    if (!snapshot || !snapshot.flow) return null;
    const cleanPhone = phone.replace(/\D/g, '') || phone.trim();
    const now = Date.now();
    const lastActivityAt = Number(snapshot.lastActivityAt || now);
    if (now - lastActivityAt > this.SESSION_TTL_MS) {
      return null;
    }
    const hydrated: WhatsAppSessionData = {
      phone: cleanPhone,
      customerName: snapshot.customerName || undefined,
      customerEmail: snapshot.customerEmail || undefined,
      flow: (snapshot.flow as BotFlowType) || 'IDLE',
      step: snapshot.step || 'START',
      data:
        snapshot.data && typeof snapshot.data === 'object' && !Array.isArray(snapshot.data)
          ? { ...snapshot.data }
          : {},
      lastActivityAt: now,
    };
    this.sessions.set(cleanPhone, hydrated);
    return hydrated;
  }

  public async loadSession(phone: string): Promise<WhatsAppSessionData> {
    const cleanPhone = phone.replace(/\D/g, '') || phone.trim();
    const now = Date.now();

    if (!this.dbTableMissing) {
      try {
        const record = await prisma.whatsAppSession.findUnique({
          where: { phone: cleanPhone },
        });

        if (record) {
          const lastActivityAt = record.lastActivityAt.getTime();
          if (now - lastActivityAt > this.SESSION_TTL_MS) {
            return this.resetSession(cleanPhone);
          }
          const loaded: WhatsAppSessionData = {
            phone: cleanPhone,
            customerName: record.customerName || undefined,
            customerEmail: record.customerEmail || undefined,
            flow: (record.flow as BotFlowType) || 'IDLE',
            step: record.step || 'START',
            data:
              record.dataJson && typeof record.dataJson === 'object' && !Array.isArray(record.dataJson)
                ? (record.dataJson as Record<string, any>)
                : {},
            lastActivityAt: now,
          };
          this.sessions.set(cleanPhone, loaded);
          return loaded;
        }
      } catch (err: any) {
        if (this.isMissingTableError(err)) this.dbTableMissing = true;
        console.warn('[WhatsAppSessionStore] DB load fallback to memory:', err?.message);
      }
    }

    return this.getSession(cleanPhone);
  }

  public async saveSession(session: WhatsAppSessionData): Promise<void> {
    const cleanPhone = session.phone.replace(/\D/g, '') || session.phone.trim();
    this.sessions.set(cleanPhone, session);

    if (this.dbTableMissing) return;

    try {
      await prisma.whatsAppSession.upsert({
        where: { phone: cleanPhone },
        create: {
          phone: cleanPhone,
          customerName: session.customerName || null,
          customerEmail: session.customerEmail || null,
          flow: session.flow,
          step: session.step,
          dataJson: (session.data || {}) as any,
          lastActivityAt: new Date(session.lastActivityAt || Date.now()),
        },
        update: {
          customerName: session.customerName || null,
          customerEmail: session.customerEmail || null,
          flow: session.flow,
          step: session.step,
          dataJson: (session.data || {}) as any,
          lastActivityAt: new Date(),
        },
      });
    } catch (err: any) {
      if (this.isMissingTableError(err)) this.dbTableMissing = true;
      console.warn('[WhatsAppSessionStore] DB save skipped (using memory):', err?.message);
    }
  }

  public getSession(phone: string): WhatsAppSessionData {
    const cleanPhone = phone.replace(/\D/g, '') || phone.trim();
    const now = Date.now();
    const existing = this.sessions.get(cleanPhone);

    if (existing) {
      if (now - existing.lastActivityAt > this.SESSION_TTL_MS) {
        return this.resetSession(cleanPhone);
      }
      existing.lastActivityAt = now;
      return existing;
    }

    const newSession: WhatsAppSessionData = {
      phone: cleanPhone,
      flow: 'IDLE',
      step: 'START',
      data: {},
      lastActivityAt: now,
    };
    this.sessions.set(cleanPhone, newSession);
    return newSession;
  }

  public updateSession(
    phone: string,
    updates: Partial<Omit<WhatsAppSessionData, 'phone'>>
  ): WhatsAppSessionData {
    const cleanPhone = phone.replace(/\D/g, '') || phone.trim();
    const current = this.getSession(cleanPhone);
    const updated: WhatsAppSessionData = {
      ...current,
      ...updates,
      phone: cleanPhone,
      data: {
        ...current.data,
        ...(updates.data || {}),
      },
      lastActivityAt: Date.now(),
    };
    this.sessions.set(cleanPhone, updated);
    return updated;
  }

  public resetSession(phone: string, keepCustomerIdentity: boolean = true): WhatsAppSessionData {
    const cleanPhone = phone.replace(/\D/g, '') || phone.trim();
    const existing = this.sessions.get(cleanPhone);
    const newSession: WhatsAppSessionData = {
      phone: cleanPhone,
      customerName: keepCustomerIdentity ? existing?.customerName : undefined,
      customerEmail: keepCustomerIdentity ? existing?.customerEmail : undefined,
      flow: 'IDLE',
      step: 'START',
      data: {},
      lastActivityAt: Date.now(),
    };
    this.sessions.set(cleanPhone, newSession);
    return newSession;
  }

  public setFlow(
    phone: string,
    flow: BotFlowType,
    step: string = 'START',
    initialData: Record<string, any> = {}
  ): WhatsAppSessionData {
    return this.updateSession(phone, {
      flow,
      step,
      data: initialData,
    });
  }
}

// Global singleton instance
export const waSessionStore = new WhatsAppSessionStore();
