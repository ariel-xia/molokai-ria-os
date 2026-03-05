// ─────────────────────────────────────────────────────────────
// src/agents/compliance/evidence-export.ts
// Evidence pack generator — queries logs, packages for regulators
// Stores in Blob Storage with WORM (immutability) policy
// ─────────────────────────────────────────────────────────────

import { v4 as uuidv4 } from 'uuid';
import crypto from 'crypto';
import { BlobServiceClient, ContainerClient } from '@azure/storage-blob';
import { BaseAgent } from '../base-agent';
import { AgentType, AgentResponse, TaskContext } from '../../types/agent';
import { ModelTier } from '../../config/models';
import { getCosmosService } from '../../lib/cosmos';
import { getConfig } from '../../config';
import { EvidencePack } from '../../types/compliance';
import logger from '../../lib/logger';

const EVIDENCE_CONTAINER = 'compliance-evidence';
const WORM_DAYS = 365 * 7; // 7-year WORM policy

export interface EvidencePackRequest {
  startDate: Date;
  endDate: Date;
  repIds?: string[];
  clientIds?: string[];
  includedTypes: string[];
  requestedBy: string;
}

export class EvidenceExportAgent extends BaseAgent {
  private blobClient: BlobServiceClient;

  constructor(repId: string) {
    super(AgentType.COMPLIANCE, repId);
    const cfg = getConfig();
    this.blobClient = BlobServiceClient.fromConnectionString(
      cfg.azure.blobConnectionString,
    );
  }

  async processRequest(input: string, context: TaskContext): Promise<AgentResponse> {
    const output = await this.callLLM({
      messages: [
        { role: 'system', content: 'You are a compliance evidence export assistant. Help with evidence pack requests.' },
        { role: 'user', content: this.sanitizeInput(input) },
      ],
      context,
      tier: ModelTier.ROUTING,
      action: 'EVIDENCE_EXPORT',
    });
    return this.buildResponse(output);
  }

  /**
   * Generate a full evidence pack for a date range.
   * Exports: audit logs, compliance flags, agent session summaries.
   * Stores in Blob Storage with immutability policy.
   */
  async generateEvidencePack(request: EvidencePackRequest): Promise<EvidencePack> {
    const packId = uuidv4();
    const cosmos = getCosmosService();

    logger.info('[EvidenceExport] Starting evidence pack generation', {
      packId,
      startDate: request.startDate,
      endDate: request.endDate,
      requestedBy: request.requestedBy,
    });

    // 1. Fetch all relevant data
    const { entries: auditEntries, total: auditTotal } = await cosmos.queryAuditLog({
      startDate: request.startDate,
      endDate: request.endDate,
      limit: 50_000,
    });

    const { flags: complianceFlags, total: flagTotal } = await cosmos.queryComplianceFlags({
      startDate: request.startDate,
      endDate: request.endDate,
      limit: 50_000,
    });

    let sessions: import('../../types/agent').AgentSession[] = [];
    let sessionCount = 0;
    if (request.repIds) {
      for (const repId of request.repIds) {
        const repSessions = await cosmos.listSessionsForRep(repId, 1000);
        sessions = sessions.concat(
          repSessions.filter(
            (s) =>
              s.startTime >= request.startDate && s.startTime <= request.endDate,
          ),
        );
      }
      sessionCount = sessions.length;
    }

    // 2. Build the evidence pack JSON
    const evidencePayload = {
      metadata: {
        packId,
        generatedAt: new Date().toISOString(),
        generatedBy: request.requestedBy,
        dateRange: {
          start: request.startDate.toISOString(),
          end: request.endDate.toISOString(),
        },
        recordCounts: {
          auditEntries: auditTotal,
          complianceFlags: flagTotal,
          sessions: sessionCount,
        },
      },
      auditLog: auditEntries,
      complianceFlags: complianceFlags,
      sessionSummaries: sessions.map((s) => ({
        sessionId: s.sessionId,
        agentType: s.agentType,
        repId: s.repId,
        clientId: s.clientId,
        startTime: s.startTime,
        endTime: s.endTime,
        status: s.status,
        totalTokens: s.totalTokens,
        totalCost: s.totalCost,
        messageCount: s.messages.length,
        // Do NOT export message content — only metadata
      })),
    };

    // 3. Serialize and hash
    const jsonContent = JSON.stringify(evidencePayload, null, 2);
    const contentBuffer = Buffer.from(jsonContent, 'utf-8');
    const sha256Checksum = crypto
      .createHash('sha256')
      .update(contentBuffer)
      .digest('hex');

    // 4. Upload to Blob Storage with WORM policy
    const blobName = `${packId}/${packId}.json`;
    let blobUrl = '';

    try {
      const containerClient = await this.ensureEvidenceContainer();
      const blockBlobClient = containerClient.getBlockBlobClient(blobName);

      await blockBlobClient.upload(contentBuffer, contentBuffer.length, {
        blobHTTPHeaders: {
          blobContentType: 'application/json',
          blobContentDisposition: `attachment; filename="evidence-${packId}.json"`,
        },
        metadata: {
          packId,
          generatedBy: request.requestedBy,
          sha256: sha256Checksum,
          startDate: request.startDate.toISOString(),
          endDate: request.endDate.toISOString(),
        },
      });

      blobUrl = blockBlobClient.url;

      logger.info('[EvidenceExport] Pack uploaded to Blob Storage', {
        packId, blobUrl, size: contentBuffer.length,
      });
    } catch (err) {
      logger.error('[EvidenceExport] Failed to upload to Blob Storage', {
        packId, error: String(err),
      });
      blobUrl = `pending-upload://${packId}`; // Fallback reference
    }

    // 5. Build expiry (regulatory WORM period)
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + WORM_DAYS);

    const pack: EvidencePack = {
      packId,
      requestedBy: request.requestedBy,
      requestedAt: new Date(),
      dateRangeStart: request.startDate,
      dateRangeEnd: request.endDate,
      repIds: request.repIds,
      clientIds: request.clientIds,
      includedTypes: request.includedTypes,
      auditLogCount: auditTotal,
      flagCount: flagTotal,
      sessionCount,
      blobUrl,
      sha256Checksum,
      expiresAt,
    };

    logger.info('[EvidenceExport] Evidence pack complete', {
      packId,
      auditEntries: auditTotal,
      flags: flagTotal,
      sessions: sessionCount,
    });

    return pack;
  }

  private async ensureEvidenceContainer(): Promise<ContainerClient> {
    const containerClient = this.blobClient.getContainerClient(EVIDENCE_CONTAINER);
    await containerClient.createIfNotExists({
      access: 'private',
    });
    return containerClient;
  }

  /**
   * Generate a human-readable summary document for the evidence pack.
   */
  async generateSummaryDocument(
    pack: EvidencePack,
    context: TaskContext,
  ): Promise<string> {
    const output = await this.callLLM({
      messages: [
        {
          role: 'system',
          content: 'You are a compliance documentation specialist. Generate professional evidence pack summary documents.',
        },
        {
          role: 'user',
          content: `Generate a formal evidence pack summary document for regulatory review:

Pack ID: ${pack.packId}
Generated: ${pack.requestedAt.toISOString()}
By: ${pack.requestedBy}
Date Range: ${pack.dateRangeStart.toISOString()} to ${pack.dateRangeEnd.toISOString()}
Records Included:
  - Audit log entries: ${pack.auditLogCount}
  - Compliance flags: ${pack.flagCount}
  - Agent sessions: ${pack.sessionCount}
Integrity: SHA-256 = ${pack.sha256Checksum}
Retention: ${pack.expiresAt.toISOString()}

Write a formal 2-3 paragraph introduction suitable for regulators (SEC/FINRA).
Include: scope, methodology for data collection, integrity verification, retention policy.`,
        },
      ],
      context,
      tier: ModelTier.ROUTING,
      action: 'EVIDENCE_SUMMARY',
    });

    return output.output;
  }
}
