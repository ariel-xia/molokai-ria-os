// ─────────────────────────────────────────────────────────────
// src/api/routes/documents.ts
// Document API — list, get, upload, routed through SharePoint
// ─────────────────────────────────────────────────────────────

import { Router, Request, Response } from 'express';
import multer from 'multer';
import { requirePermissions } from '../middleware/auth';
import { getGraphService } from '../../lib/graph';
import { getConfig } from '../../config';
import { UserRole } from '../../types/auth';
import logger from '../../lib/logger';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

function getSharePointIds() {
  const cfg = getConfig();
  return {
    siteId: process.env['SHAREPOINT_SITE_ID'] ?? `${cfg.app.firmId}-clients`,
    driveId: process.env['SHAREPOINT_DRIVE_ID'] ?? 'clients-drive',
  };
}

function clientFolderPath(clientId: string): string {
  return `Clients/${clientId}`;
}

// ── GET /api/documents/:clientId ─────────────────────────────
router.get(
  '/:clientId',
  requirePermissions('read:documents'),
  async (req: Request, res: Response): Promise<void> => {
    const { clientId } = req.params;
    const user = req.user!;

    if (user.role === UserRole.CLIENT && clientId !== user.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    try {
      const graph = getGraphService();
      const { siteId, driveId } = getSharePointIds();
      const files = await graph.listSharePointFiles(siteId, driveId, clientFolderPath(clientId));

      res.json({
        clientId,
        documents: files.map((f) => ({
          docId: f.id,
          name: f.name,
          size: f.size,
          createdAt: f.createdDateTime,
          updatedAt: f.lastModifiedDateTime,
          mimeType: f.mimeType,
          webUrl: user.role !== UserRole.CLIENT ? f.webUrl : undefined,
        })),
        total: files.length,
      });
    } catch (err) {
      logger.error('[Documents] Error listing files', { clientId, error: (err as Error).message });
      res.status(500).json({ error: 'Failed to list documents' });
    }
  },
);

// ── GET /api/documents/:clientId/:docId ──────────────────────
router.get(
  '/:clientId/:docId',
  requirePermissions('read:documents'),
  async (req: Request, res: Response): Promise<void> => {
    const { clientId, docId } = req.params;
    const user = req.user!;

    if (user.role === UserRole.CLIENT && clientId !== user.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    try {
      const graph = getGraphService();
      const { siteId, driveId } = getSharePointIds();
      const content = await graph.downloadSharePointFile(siteId, driveId, docId);

      res.setHeader('Content-Type', 'application/octet-stream');
      res.setHeader('Content-Disposition', `attachment; filename="document-${docId}"`);
      res.setHeader('Content-Length', content.length);
      res.send(content);
    } catch (err) {
      logger.error('[Documents] Error downloading file', { clientId, docId, error: (err as Error).message });
      res.status(500).json({ error: 'Failed to download document' });
    }
  },
);

// ── POST /api/documents/:clientId/upload ─────────────────────
router.post(
  '/:clientId/upload',
  requirePermissions('write:documents'),
  upload.single('file'),
  async (req: Request, res: Response): Promise<void> => {
    const { clientId } = req.params;
    const user = req.user!;

    if (user.role === UserRole.CLIENT && clientId !== user.id) {
      res.status(403).json({ error: 'Access denied' });
      return;
    }

    if (!req.file) {
      res.status(400).json({ error: 'No file provided' });
      return;
    }

    const { documentType = 'OTHER', description = '' } = req.body as {
      documentType?: string;
      description?: string;
    };

    try {
      const graph = getGraphService();
      const { siteId, driveId } = getSharePointIds();

      // Ensure client folder exists
      try {
        await graph.createSharePointFolder(siteId, driveId, 'Clients', clientId);
      } catch {
        // Folder likely already exists
      }

      const timestamp = Date.now();
      const safeName = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      const fileName = `${documentType}_${timestamp}_${safeName}`;

      const uploaded = await graph.uploadSharePointFile(
        siteId, driveId, clientFolderPath(clientId), fileName, req.file.buffer,
      );

      logger.info('[Documents] File uploaded', {
        clientId, fileName, size: req.file.size, uploadedBy: user.id,
      });

      res.status(201).json({
        docId: uploaded.id,
        name: uploaded.name,
        size: uploaded.size,
        documentType,
        description,
        uploadedAt: uploaded.createdDateTime,
        webUrl: user.role !== UserRole.CLIENT ? uploaded.webUrl : undefined,
      });
    } catch (err) {
      logger.error('[Documents] Upload failed', { clientId, error: (err as Error).message });
      res.status(500).json({ error: 'File upload failed' });
    }
  },
);

export default router;
