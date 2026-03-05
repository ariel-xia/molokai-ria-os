// ─────────────────────────────────────────────────────────────
// src/api/routes/onboarding.ts
// Client onboarding API — workflow initiation, status, steps, KYC
// ─────────────────────────────────────────────────────────────

import { Router, Request, Response } from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import { requirePermissions } from '../middleware/auth';
import { OnboardingAgent } from '../../agents/back-office/onboarding';
import { getHubSpotService } from '../../lib/hubspot';
import { getGraphService } from '../../lib/graph';
import { getConfig } from '../../config';
import logger from '../../lib/logger';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

type OnboardingStepStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETE' | 'WAIVED';

interface OnboardingStep {
  stepId: string;
  name: string;
  description: string;
  required: boolean;
  status: OnboardingStepStatus;
  completedAt?: string;
  documentId?: string;
}

interface OnboardingRecord {
  clientId: string;
  repId: string;
  status: string;
  initiatedAt: string;
  steps: OnboardingStep[];
  hubspotContactId?: string;
}

// In-memory store — replace with Cosmos in production
const _onboardingRecords = new Map<string, OnboardingRecord>();

function buildDefaultChecklist(): OnboardingStep[] {
  return [
    { stepId: 'id-verification', name: 'Government ID', description: 'Valid government-issued photo ID', required: true, status: 'PENDING' },
    { stepId: 'address-proof', name: 'Proof of Address', description: 'Utility bill or bank statement (last 90 days)', required: true, status: 'PENDING' },
    { stepId: 'w9', name: 'W-9 Tax Form', description: 'IRS W-9 form completed and signed', required: true, status: 'PENDING' },
    { stepId: 'risk-questionnaire', name: 'Risk Questionnaire', description: 'Investment risk tolerance assessment', required: true, status: 'PENDING' },
    { stepId: 'ips', name: 'Investment Policy Statement', description: 'Signed IPS documenting investment objectives', required: true, status: 'PENDING' },
    { stepId: 'account-forms', name: 'Account Application', description: 'New account application forms', required: true, status: 'PENDING' },
    { stepId: 'beneficiary', name: 'Beneficiary Designation', description: 'Beneficiary designation form', required: false, status: 'PENDING' },
    { stepId: 'disclosure', name: 'Form ADV Part 2', description: 'Advisor disclosure document receipt', required: true, status: 'PENDING' },
  ];
}

function deriveStatus(steps: OnboardingStep[]): string {
  const required = steps.filter((s) => s.required);
  const allComplete = required.every((s) => s.status === 'COMPLETE' || s.status === 'WAIVED');
  const anyInProgress = steps.some((s) => s.status === 'IN_PROGRESS');
  const noneStarted = steps.every((s) => s.status === 'PENDING');

  if (allComplete) return 'ACTIVE';
  if (anyInProgress) return 'IN_PROGRESS';
  if (noneStarted) return 'NOT_STARTED';
  return 'DOCUMENTS_PENDING';
}

// ── POST /api/onboarding/initiate ─────────────────────────────
router.post(
  '/initiate',
  requirePermissions('write:client_data'),
  async (req: Request, res: Response): Promise<void> => {
    const { firstName, lastName, email, phone, repId: targetRepId } = req.body as {
      firstName: string;
      lastName: string;
      email: string;
      phone?: string;
      repId?: string;
    };

    if (!firstName || !lastName || !email) {
      res.status(400).json({ error: 'firstName, lastName, email are required' });
      return;
    }

    const user = req.user!;
    const repId = targetRepId ?? user.repId ?? user.id;
    const clientId = uuidv4();

    try {
      // Create HubSpot contact
      const hubspot = getHubSpotService();
      const contact = await hubspot.createContact({
        firstName, lastName, email, phone,
        repId,
        firmId: user.firmId,
        clientId,
        onboardingStatus: 'IN_PROGRESS',
      });

      const agent = new OnboardingAgent(repId);
      await agent.initiateOnboarding(clientId, email, firstName);

      const checklist = buildDefaultChecklist();
      const record: OnboardingRecord = {
        clientId,
        repId,
        status: 'NOT_STARTED',
        initiatedAt: new Date().toISOString(),
        steps: checklist,
        hubspotContactId: contact.id,
      };
      _onboardingRecords.set(clientId, record);

      logger.info('[Onboarding] Initiated', { clientId, email, repId });

      res.status(201).json({
        clientId,
        hubspotContactId: contact.id,
        status: record.status,
        steps: checklist,
        message: `Onboarding initiated for ${firstName} ${lastName}. Welcome email sent.`,
      });
    } catch (err) {
      logger.error('[Onboarding] Initiation failed', { email, error: (err as Error).message });
      res.status(500).json({ error: 'Failed to initiate onboarding' });
    }
  },
);

// ── GET /api/onboarding/:clientId/status ─────────────────────
router.get(
  '/:clientId/status',
  requirePermissions('read:client_portfolio'),
  async (req: Request, res: Response): Promise<void> => {
    const { clientId } = req.params;
    const record = _onboardingRecords.get(clientId);

    if (!record) {
      res.status(404).json({ error: 'Onboarding record not found' });
      return;
    }

    const completedSteps = record.steps.filter((s) => s.status === 'COMPLETE').length;
    const requiredSteps = record.steps.filter((s) => s.required).length;
    const completedRequired = record.steps.filter((s) => s.required && s.status === 'COMPLETE').length;

    res.json({
      clientId,
      status: record.status,
      initiatedAt: record.initiatedAt,
      progress: {
        completedSteps,
        totalSteps: record.steps.length,
        completedRequired,
        totalRequired: requiredSteps,
        percentComplete: Math.round((completedRequired / requiredSteps) * 100),
      },
      steps: record.steps,
    });
  },
);

// ── PUT /api/onboarding/:clientId/step/:stepId ────────────────
router.put(
  '/:clientId/step/:stepId',
  requirePermissions('write:client_data'),
  async (req: Request, res: Response): Promise<void> => {
    const { clientId, stepId } = req.params;
    const { status, notes } = req.body as {
      status: OnboardingStepStatus;
      notes?: string;
    };

    const validStatuses: OnboardingStepStatus[] = ['PENDING', 'IN_PROGRESS', 'COMPLETE', 'WAIVED'];
    if (!validStatuses.includes(status)) {
      res.status(400).json({ error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` });
      return;
    }

    const record = _onboardingRecords.get(clientId);
    if (!record) {
      res.status(404).json({ error: 'Onboarding record not found' });
      return;
    }

    const step = record.steps.find((s) => s.stepId === stepId);
    if (!step) {
      res.status(404).json({ error: 'Step not found' });
      return;
    }

    step.status = status;
    if (status === 'COMPLETE') step.completedAt = new Date().toISOString();
    record.status = deriveStatus(record.steps);
    _onboardingRecords.set(clientId, record);

    // Update HubSpot
    try {
      const hubspot = getHubSpotService();
      if (record.hubspotContactId) {
        await hubspot.updateContact(record.hubspotContactId, { onboardingStatus: record.status });
      }
    } catch (err) {
      logger.warn('[Onboarding] Failed to update HubSpot', { error: (err as Error).message });
    }

    res.json({ clientId, stepId, status, overallStatus: record.status });
  },
);

// ── POST /api/onboarding/:clientId/documents ─────────────────
router.post(
  '/:clientId/documents',
  requirePermissions('write:documents'),
  upload.single('file'),
  async (req: Request, res: Response): Promise<void> => {
    const { clientId } = req.params;
    const { stepId, documentType = 'KYC' } = req.body as { stepId?: string; documentType?: string };

    if (!req.file) {
      res.status(400).json({ error: 'No file provided' });
      return;
    }

    const cfg = getConfig();
    const siteId = process.env['SHAREPOINT_SITE_ID'] ?? `${cfg.app.firmId}-clients`;
    const driveId = process.env['SHAREPOINT_DRIVE_ID'] ?? 'clients-drive';

    try {
      const graph = getGraphService();

      // Create KYC subfolder if needed
      try {
        await graph.createSharePointFolder(siteId, driveId, `Clients/${clientId}`, 'KYC');
      } catch { /* folder exists */ }

      const safeName = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      const fileName = `${documentType}_${Date.now()}_${safeName}`;

      const uploaded = await graph.uploadSharePointFile(
        siteId, driveId, `Clients/${clientId}/KYC`, fileName, req.file.buffer,
      );

      // Mark step complete if stepId provided
      const record = _onboardingRecords.get(clientId);
      if (record && stepId) {
        const step = record.steps.find((s) => s.stepId === stepId);
        if (step) {
          step.status = 'COMPLETE';
          step.completedAt = new Date().toISOString();
          step.documentId = uploaded.id;
          record.status = deriveStatus(record.steps);
          _onboardingRecords.set(clientId, record);
        }
      }

      logger.info('[Onboarding] KYC document uploaded', { clientId, fileName, stepId });

      res.status(201).json({
        docId: uploaded.id,
        name: uploaded.name,
        stepId,
        documentType,
        uploadedAt: uploaded.createdDateTime,
        overallStatus: record?.status,
      });
    } catch (err) {
      logger.error('[Onboarding] Document upload failed', { clientId, error: (err as Error).message });
      res.status(500).json({ error: 'Document upload failed' });
    }
  },
);

export default router;
