// ─────────────────────────────────────────────────────────────
// src/agents/back-office/document-manager.ts
// Document classification and filing agent
// ─────────────────────────────────────────────────────────────

import { BaseAgent } from '../base-agent';
import { AgentType, AgentResponse, TaskContext } from '../../types/agent';
import { ModelTier } from '../../config/models';
import { getGraphService } from '../../lib/graph';
import logger from '../../lib/logger';

type DocumentCategory = 'KYC' | 'STATEMENTS' | 'CORRESPONDENCE' | 'TAX' | 'LEGAL' | 'OTHER';

interface ClassifiedDocument {
  fileName: string;
  category: DocumentCategory;
  subCategory: string;
  confidence: number;
  suggestedPath: string;
  retentionLabel: string;
}

export class DocumentManagerAgent extends BaseAgent {
  constructor(repId: string) {
    super(AgentType.BACK_OFFICE, repId);
  }

  async processRequest(input: string, context: TaskContext): Promise<AgentResponse> {
    const output = await this.callLLM({
      messages: [
        { role: 'system', content: 'You are a document management assistant for a financial advisory firm. Classify and route documents accurately.' },
        { role: 'user', content: this.sanitizeInput(input) },
      ],
      context,
      tier: ModelTier.ROUTING,
      action: 'DOCUMENT_CLASSIFY',
    });
    return this.buildResponse(output);
  }

  /**
   * Classify a document by name and preview content.
   * Uses ROUTING tier (GPT-4.1-mini) — fast, cheap, accurate for classification.
   */
  async classifyDocument(
    fileName: string,
    contentPreview: string,
    context: TaskContext,
  ): Promise<ClassifiedDocument> {
    const sanitizedPreview = this.sanitizeInput(contentPreview.substring(0, 2000));

    const result = await this.callLLM({
      messages: [
        {
          role: 'system',
          content: `You are a financial document classifier. Output JSON only.
Classify documents into: KYC, STATEMENTS, CORRESPONDENCE, TAX, LEGAL, OTHER.
Provide subcategory, confidence (0-1), suggested SharePoint path, and retention label.

RETENTION LABELS:
- KYC, LEGAL: permanent
- STATEMENTS: 7-year
- TAX: 7-year
- CORRESPONDENCE: 3-year
- OTHER: 1-year

Respond with JSON only: { "category": "...", "subCategory": "...", "confidence": 0.95, "suggestedPath": "...", "retentionLabel": "..." }`,
        },
        {
          role: 'user',
          content: `Classify this document:
File name: ${fileName}
Content preview (first 2000 chars):
${sanitizedPreview}`,
        },
      ],
      context,
      tier: ModelTier.ROUTING,
      action: 'DOCUMENT_CLASSIFY',
    });

    try {
      const jsonMatch = result.output.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]) as Partial<ClassifiedDocument>;
        return {
          fileName,
          category: (parsed.category as DocumentCategory) ?? 'OTHER',
          subCategory: parsed.subCategory ?? 'unclassified',
          confidence: parsed.confidence ?? 0.5,
          suggestedPath: parsed.suggestedPath ?? `Documents/Unclassified/${fileName}`,
          retentionLabel: parsed.retentionLabel ?? '1-year',
        };
      }
    } catch (err) {
      logger.warn('[DocManager] Failed to parse classification JSON', { error: String(err) });
    }

    return {
      fileName,
      category: 'OTHER',
      subCategory: 'unclassified',
      confidence: 0.5,
      suggestedPath: `Documents/Unclassified/${fileName}`,
      retentionLabel: '1-year',
    };
  }

  /**
   * File a document to the correct SharePoint location.
   */
  async fileDocument(
    clientId: string,
    fileBuffer: Buffer,
    fileName: string,
    classification: ClassifiedDocument,
  ): Promise<{ success: boolean; finalPath: string; sharePointUrl?: string }> {
    const siteId = process.env['SHAREPOINT_SITE_ID'] ?? 'clients';
    const driveId = process.env['SHAREPOINT_DRIVE_ID'] ?? 'drive';
    const targetPath = `Clients/${clientId}/${classification.category}`;

    try {
      const graph = getGraphService();

      // Create folder if needed
      try {
        await graph.createSharePointFolder(siteId, driveId, `Clients/${clientId}`, classification.category);
      } catch { /* folder may exist */ }

      const uploaded = await graph.uploadSharePointFile(
        siteId, driveId, targetPath, fileName, fileBuffer,
      );

      logger.info('[DocManager] Document filed', {
        clientId,
        fileName,
        category: classification.category,
        path: targetPath,
      });

      return {
        success: true,
        finalPath: `${targetPath}/${fileName}`,
        sharePointUrl: uploaded.webUrl,
      };
    } catch (err) {
      logger.error('[DocManager] Failed to file document', { clientId, fileName, error: String(err) });
      return { success: false, finalPath: '' };
    }
  }

  /**
   * Apply metadata tags to a filed document.
   */
  applyMetadataTags(classification: ClassifiedDocument): Record<string, string> {
    return {
      'molokai-category': classification.category,
      'molokai-subcategory': classification.subCategory,
      'molokai-retention': classification.retentionLabel,
      'molokai-classified-at': new Date().toISOString(),
      'molokai-confidence': String(classification.confidence),
    };
  }
}
