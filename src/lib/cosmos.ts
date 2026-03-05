// ─────────────────────────────────────────────────────────────
// src/lib/cosmos.ts
// Azure Cosmos DB client — containers, CRUD, and analytics
// ─────────────────────────────────────────────────────────────

import { CosmosClient, Database, Container, SqlQuerySpec } from '@azure/cosmos';
import { v4 as uuidv4 } from 'uuid';
import { getConfig } from '../config';
import { AgentSession, AgentAction, ApprovalRequest } from '../types/agent';
import { ComplianceFlag, AuditLogEntry } from '../types/compliance';
import { UsageRecord, RepUsageSummary } from '../types/usage';
import logger from './logger';

const DB_NAME = 'molokai-ria';

const CONTAINERS = {
  agentSessions: 'agentSessions',
  agentActions: 'agentActions',
  complianceLogs: 'complianceLogs',
  auditLog: 'auditLog',
  usageTracking: 'usageTracking',
  approvalQueue: 'approvalQueue',
  clients: 'clients',
  goals: 'goals',
} as const;

export type ContainerName = typeof CONTAINERS[keyof typeof CONTAINERS];

export class CosmosService {
  private client: CosmosClient;
  private database!: Database;
  private containers: Map<ContainerName, Container> = new Map();

  constructor() {
    const cfg = getConfig().azure;
    this.client = new CosmosClient({
      endpoint: cfg.cosmosEndpoint,
      key: cfg.cosmosKey,
    });
  }

  async initialize(): Promise<void> {
    const { database } = await this.client.databases.createIfNotExists({ id: DB_NAME });
    this.database = database;

    // Provision all containers with appropriate partition keys
    const containerDefs: Array<{ id: ContainerName; partitionKey: string }> = [
      { id: 'agentSessions', partitionKey: '/repId' },
      { id: 'agentActions', partitionKey: '/repId' },
      { id: 'complianceLogs', partitionKey: '/repId' },
      { id: 'auditLog', partitionKey: '/actor' },
      { id: 'usageTracking', partitionKey: '/repId' },
      { id: 'approvalQueue', partitionKey: '/repId' },
      { id: 'clients', partitionKey: '/repId' },
      { id: 'goals', partitionKey: '/clientId' },
    ];

    for (const def of containerDefs) {
      const { container } = await this.database.containers.createIfNotExists({
        id: def.id,
        partitionKey: { paths: [def.partitionKey] },
      });
      this.containers.set(def.id, container);
    }

    logger.info('[Cosmos] Database initialized', { dbName: DB_NAME });
  }

  private getContainer(name: ContainerName): Container {
    const container = this.containers.get(name);
    if (!container) {
      throw new Error(`[Cosmos] Container "${name}" not initialized. Call initialize() first.`);
    }
    return container;
  }

  // ── Agent Sessions ────────────────────────────────────────

  async createAgentSession(session: AgentSession): Promise<AgentSession> {
    const container = this.getContainer('agentSessions');
    const { resource } = await container.items.create({
      ...session,
      id: session.sessionId,
    });
    return resource as AgentSession;
  }

  async getAgentSession(sessionId: string, repId: string): Promise<AgentSession | null> {
    const container = this.getContainer('agentSessions');
    const { resource } = await container.item(sessionId, repId).read<AgentSession>();
    return resource ?? null;
  }

  async updateAgentSession(session: Partial<AgentSession> & { sessionId: string; repId: string }): Promise<void> {
    const container = this.getContainer('agentSessions');
    const { resource: existing } = await container.item(session.sessionId, session.repId).read<AgentSession>();
    if (!existing) throw new Error(`Session ${session.sessionId} not found`);
    await container.item(session.sessionId, session.repId).replace({ ...existing, ...session });
  }

  async listSessionsForRep(repId: string, limit = 50): Promise<AgentSession[]> {
    const container = this.getContainer('agentSessions');
    const query: SqlQuerySpec = {
      query: 'SELECT * FROM c WHERE c.repId = @repId ORDER BY c.startTime DESC OFFSET 0 LIMIT @limit',
      parameters: [
        { name: '@repId', value: repId },
        { name: '@limit', value: limit },
      ],
    };
    const { resources } = await container.items.query<AgentSession>(query).fetchAll();
    return resources;
  }

  // ── Agent Actions ─────────────────────────────────────────

  async createAgentAction(action: AgentAction): Promise<AgentAction> {
    const container = this.getContainer('agentActions');
    const { resource } = await container.items.create({ ...action, id: action.id });
    return resource as AgentAction;
  }

  async getAgentAction(actionId: string, repId: string): Promise<AgentAction | null> {
    const container = this.getContainer('agentActions');
    const { resource } = await container.item(actionId, repId).read<AgentAction>();
    return resource ?? null;
  }

  // ── Compliance Logs ───────────────────────────────────────

  async createComplianceFlag(flag: ComplianceFlag): Promise<ComplianceFlag> {
    const container = this.getContainer('complianceLogs');
    const { resource } = await container.items.create({ ...flag, id: flag.flagId });
    return resource as ComplianceFlag;
  }

  async queryComplianceFlags(params: {
    repId?: string;
    severity?: string;
    type?: string;
    startDate?: Date;
    endDate?: Date;
    resolved?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<{ flags: ComplianceFlag[]; total: number }> {
    const container = this.getContainer('complianceLogs');
    const conditions: string[] = [];
    const queryParams: Array<{ name: string; value: unknown }> = [];

    if (params.repId) {
      conditions.push('c.repId = @repId');
      queryParams.push({ name: '@repId', value: params.repId });
    }
    if (params.severity) {
      conditions.push('c.severity = @severity');
      queryParams.push({ name: '@severity', value: params.severity });
    }
    if (params.type) {
      conditions.push('c.type = @type');
      queryParams.push({ name: '@type', value: params.type });
    }
    if (params.startDate) {
      conditions.push('c.detectedAt >= @startDate');
      queryParams.push({ name: '@startDate', value: params.startDate.toISOString() });
    }
    if (params.endDate) {
      conditions.push('c.detectedAt <= @endDate');
      queryParams.push({ name: '@endDate', value: params.endDate.toISOString() });
    }
    if (params.resolved !== undefined) {
      if (params.resolved) {
        conditions.push('IS_DEFINED(c.resolution)');
      } else {
        conditions.push('NOT IS_DEFINED(c.resolution)');
      }
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = params.limit ?? 50;
    const offset = params.offset ?? 0;

    const countQuery: SqlQuerySpec = {
      query: `SELECT VALUE COUNT(1) FROM c ${where}`,
      parameters: queryParams,
    };
    const dataQuery: SqlQuerySpec = {
      query: `SELECT * FROM c ${where} ORDER BY c.detectedAt DESC OFFSET ${offset} LIMIT ${limit}`,
      parameters: queryParams,
    };

    const [countResult, dataResult] = await Promise.all([
      container.items.query<number>(countQuery).fetchAll(),
      container.items.query<ComplianceFlag>(dataQuery).fetchAll(),
    ]);

    return {
      flags: dataResult.resources,
      total: countResult.resources[0] ?? 0,
    };
  }

  async resolveComplianceFlag(
    flagId: string,
    repId: string,
    resolution: string,
    reviewedBy: string,
    notes?: string,
  ): Promise<ComplianceFlag | null> {
    const container = this.getContainer('complianceLogs');
    const { resource: existing } = await container.item(flagId, repId).read<ComplianceFlag>();
    if (!existing) return null;

    const updated: ComplianceFlag = {
      ...existing,
      resolution: resolution as ComplianceFlag['resolution'],
      reviewedBy,
      reviewedAt: new Date(),
      resolutionNotes: notes,
    };
    const { resource } = await container.item(flagId, repId).replace({ ...updated, id: flagId });
    return resource as ComplianceFlag;
  }

  // ── Audit Log ─────────────────────────────────────────────

  async createAuditLogEntry(entry: AuditLogEntry): Promise<AuditLogEntry> {
    const container = this.getContainer('auditLog');
    const { resource } = await container.items.create({ ...entry, id: entry.entryId });
    return resource as AuditLogEntry;
  }

  async queryAuditLog(params: {
    actor?: string;
    action?: string;
    startDate?: Date;
    endDate?: Date;
    limit?: number;
    offset?: number;
  }): Promise<{ entries: AuditLogEntry[]; total: number }> {
    const container = this.getContainer('auditLog');
    const conditions: string[] = [];
    const queryParams: Array<{ name: string; value: unknown }> = [];

    if (params.actor) {
      conditions.push('c.actor = @actor');
      queryParams.push({ name: '@actor', value: params.actor });
    }
    if (params.action) {
      conditions.push('CONTAINS(c.action, @action)');
      queryParams.push({ name: '@action', value: params.action });
    }
    if (params.startDate) {
      conditions.push('c.timestamp >= @startDate');
      queryParams.push({ name: '@startDate', value: params.startDate.toISOString() });
    }
    if (params.endDate) {
      conditions.push('c.timestamp <= @endDate');
      queryParams.push({ name: '@endDate', value: params.endDate.toISOString() });
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const limit = params.limit ?? 100;
    const offset = params.offset ?? 0;

    const countQuery: SqlQuerySpec = {
      query: `SELECT VALUE COUNT(1) FROM c ${where}`,
      parameters: queryParams,
    };
    const dataQuery: SqlQuerySpec = {
      query: `SELECT * FROM c ${where} ORDER BY c.timestamp DESC OFFSET ${offset} LIMIT ${limit}`,
      parameters: queryParams,
    };

    const [countResult, dataResult] = await Promise.all([
      container.items.query<number>(countQuery).fetchAll(),
      container.items.query<AuditLogEntry>(dataQuery).fetchAll(),
    ]);

    return {
      entries: dataResult.resources,
      total: countResult.resources[0] ?? 0,
    };
  }

  // ── Usage Tracking ────────────────────────────────────────

  async createUsageRecord(record: UsageRecord): Promise<UsageRecord> {
    const container = this.getContainer('usageTracking');
    const { resource } = await container.items.create({ ...record, id: record.recordId });
    return resource as UsageRecord;
  }

  async getRepMonthlyCost(repId: string, month: string): Promise<number> {
    const container = this.getContainer('usageTracking');
    const query: SqlQuerySpec = {
      query: `SELECT VALUE SUM(c.estimatedCost) FROM c
              WHERE c.repId = @repId
              AND STARTSWITH(c.timestamp, @month)`,
      parameters: [
        { name: '@repId', value: repId },
        { name: '@month', value: month },
      ],
    };
    const { resources } = await container.items.query<number>(query).fetchAll();
    return resources[0] ?? 0;
  }

  async getRepUsageSummary(repId: string, month: string): Promise<RepUsageSummary | null> {
    const container = this.getContainer('usageTracking');
    const query: SqlQuerySpec = {
      query: `SELECT * FROM c WHERE c.repId = @repId AND STARTSWITH(c.timestamp, @month)`,
      parameters: [
        { name: '@repId', value: repId },
        { name: '@month', value: month },
      ],
    };
    const { resources } = await container.items.query<UsageRecord>(query).fetchAll();
    if (resources.length === 0) return null;

    const summary: RepUsageSummary = {
      repId,
      firmId: resources[0]?.firmId ?? '',
      month,
      totalInteractions: resources.length,
      totalInputTokens: resources.reduce((s, r) => s + r.inputTokens, 0),
      totalOutputTokens: resources.reduce((s, r) => s + r.outputTokens, 0),
      totalTokens: resources.reduce((s, r) => s + r.totalTokens, 0),
      totalCost: resources.reduce((s, r) => s + r.estimatedCost, 0),
      costLimit: 80,
      warningThreshold: 60,
      isThrottled: false,
      byAgentType: {} as RepUsageSummary['byAgentType'],
      byModel: {} as RepUsageSummary['byModel'],
      dailyBreakdown: [],
    };

    return summary;
  }

  async aggregateUsageByRepMonth(firmId: string, month: string): Promise<UsageRecord[]> {
    const container = this.getContainer('usageTracking');
    const query: SqlQuerySpec = {
      query: `SELECT * FROM c WHERE c.firmId = @firmId AND STARTSWITH(c.timestamp, @month)`,
      parameters: [
        { name: '@firmId', value: firmId },
        { name: '@month', value: month },
      ],
    };
    const { resources } = await container.items.query<UsageRecord>(query).fetchAll();
    return resources;
  }

  // ── Approval Queue ────────────────────────────────────────

  async createApprovalRequest(request: ApprovalRequest): Promise<ApprovalRequest> {
    const container = this.getContainer('approvalQueue');
    const { resource } = await container.items.create({ ...request, id: request.requestId });
    return resource as ApprovalRequest;
  }

  async getPendingApprovals(repId: string): Promise<ApprovalRequest[]> {
    const container = this.getContainer('approvalQueue');
    const query: SqlQuerySpec = {
      query: `SELECT * FROM c WHERE c.repId = @repId AND c.status = 'PENDING' ORDER BY c.createdAt DESC`,
      parameters: [{ name: '@repId', value: repId }],
    };
    const { resources } = await container.items.query<ApprovalRequest>(query).fetchAll();
    return resources;
  }

  async resolveApprovalRequest(
    requestId: string,
    repId: string,
    status: 'APPROVED' | 'REJECTED',
    resolvedBy: string,
    notes?: string,
  ): Promise<ApprovalRequest | null> {
    const container = this.getContainer('approvalQueue');
    const { resource: existing } = await container.item(requestId, repId).read<ApprovalRequest>();
    if (!existing) return null;

    const updated: ApprovalRequest = {
      ...existing,
      status,
      resolvedBy,
      resolvedAt: new Date(),
      reviewerNotes: notes,
    };
    const { resource } = await container.item(requestId, repId).replace({ ...updated, id: requestId });
    return resource as ApprovalRequest;
  }

  async getApprovalRequest(requestId: string, repId: string): Promise<ApprovalRequest | null> {
    const container = this.getContainer('approvalQueue');
    const { resource } = await container.item(requestId, repId).read<ApprovalRequest>();
    return resource ?? null;
  }
}

// Singleton
let _cosmosService: CosmosService | null = null;

export function getCosmosService(): CosmosService {
  if (!_cosmosService) {
    _cosmosService = new CosmosService();
  }
  return _cosmosService;
}

export default getCosmosService;
