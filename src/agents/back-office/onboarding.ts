// ─────────────────────────────────────────────────────────────
// src/agents/back-office/onboarding.ts
// Onboarding agent — KYC checklist, document monitoring, reminders
// ─────────────────────────────────────────────────────────────

import { BaseAgent } from '../base-agent';
import { AgentType, AgentResponse, TaskContext } from '../../types/agent';
import { ModelTier } from '../../config/models';
import { getHubSpotService } from '../../lib/hubspot';
import { getGraphService } from '../../lib/graph';
import logger from '../../lib/logger';

const KYC_STEPS = [
  { stepId: 'id-verification', label: 'Government-issued photo ID' },
  { stepId: 'address-proof', label: 'Proof of address (utility bill / bank statement)' },
  { stepId: 'w9', label: 'IRS W-9 form' },
  { stepId: 'risk-questionnaire', label: 'Risk tolerance questionnaire' },
  { stepId: 'ips', label: 'Investment Policy Statement (signed)' },
  { stepId: 'account-forms', label: 'New account application' },
  { stepId: 'disclosure', label: 'Form ADV Part 2 receipt' },
] as const;

export class OnboardingAgent extends BaseAgent {
  constructor(repId: string) {
    super(AgentType.BACK_OFFICE, repId);
  }

  async processRequest(input: string, context: TaskContext): Promise<AgentResponse> {
    // General-purpose entry point — routes based on input
    const sanitized = this.sanitizeInput(input);

    const output = await this.callLLM({
      messages: [
        {
          role: 'system',
          content: `You are a back-office onboarding assistant for a registered investment advisor.
Help track onboarding status, identify missing documents, and draft professional communication.
Be concise and accurate. Do not provide investment advice.`,
        },
        { role: 'user', content: sanitized },
      ],
      context,
      tier: ModelTier.STANDARD,
      action: 'ONBOARDING_ASSIST',
    });

    return this.buildResponse(output);
  }

  /**
   * Initiate onboarding for a new client.
   * Creates SharePoint folder, sends welcome email.
   */
  async initiateOnboarding(clientId: string, clientEmail: string, firstName: string): Promise<void> {
    logger.info('[Onboarding] Initiating for client', { clientId, clientEmail });

    // Create SharePoint folder structure
    try {
      const graph = getGraphService();
      const siteId = process.env['SHAREPOINT_SITE_ID'] ?? 'clients';
      const driveId = process.env['SHAREPOINT_DRIVE_ID'] ?? 'drive';

      await graph.createSharePointFolder(siteId, driveId, 'Clients', clientId);
      await graph.createSharePointFolder(siteId, driveId, `Clients/${clientId}`, 'KYC');
      await graph.createSharePointFolder(siteId, driveId, `Clients/${clientId}`, 'Statements');
      await graph.createSharePointFolder(siteId, driveId, `Clients/${clientId}`, 'Correspondence');

      logger.info('[Onboarding] SharePoint folders created', { clientId });
    } catch (err) {
      logger.warn('[Onboarding] Failed to create SharePoint folders', { error: String(err) });
    }

    // Send welcome email
    try {
      const graph = getGraphService();
      const welcomeBody = this.generateWelcomeEmail(firstName);

      await graph.sendEmail({
        from: `${this.repId}@firm.com`,
        to: [clientEmail],
        subject: `Welcome to ${process.env['FIRM_NAME'] ?? 'Our Firm'} — Getting Started`,
        body: welcomeBody,
        isHtml: true,
      });

      logger.info('[Onboarding] Welcome email sent', { clientId, clientEmail });
    } catch (err) {
      logger.warn('[Onboarding] Failed to send welcome email', { error: String(err) });
    }
  }

  /**
   * Check for missing KYC documents and generate reminders.
   */
  async checkAndSendReminders(
    clientId: string,
    clientEmail: string,
    firstName: string,
    completedStepIds: string[],
  ): Promise<void> {
    const missingSteps = KYC_STEPS.filter((step) => !completedStepIds.includes(step.stepId));

    if (missingSteps.length === 0) {
      logger.info('[Onboarding] All KYC steps complete', { clientId });
      return;
    }

    logger.info('[Onboarding] Sending reminder for missing items', {
      clientId,
      missing: missingSteps.map((s) => s.stepId),
    });

    const graph = getGraphService();
    const missingList = missingSteps.map((s, i) => `${i + 1}. ${s.label}`).join('\n');

    const emailBody = `
<p>Dear ${firstName},</p>

<p>We're making great progress on getting your account set up! To complete your onboarding, 
we still need the following items from you:</p>

<ul>
${missingSteps.map((s) => `<li>${s.label}</li>`).join('\n')}
</ul>

<p>You can upload documents securely through your client portal or reply to this email 
with the items attached.</p>

<p>If you have any questions, please don't hesitate to reach out.</p>

<p>Warm regards,<br>Your Advisory Team</p>

<hr>
<p><small>This communication is from your registered investment advisor. 
Please do not reply with sensitive personal information via email.</small></p>
    `.trim();

    try {
      await graph.sendEmail({
        from: `${this.repId}@firm.com`,
        to: [clientEmail],
        subject: 'Action Required: Completing Your Account Setup',
        body: emailBody,
        isHtml: true,
      });
    } catch (err) {
      logger.error('[Onboarding] Failed to send reminder email', { error: String(err) });
    }
  }

  /**
   * Flag incomplete onboarding to the advisor.
   */
  async flagToAdvisorQueue(clientId: string, missingItems: string[]): Promise<void> {
    const context: TaskContext = {
      sessionId: `onboarding-${clientId}`,
      repId: this.repId,
      clientId,
      conversationHistory: [],
    };

    await this.createApprovalRequest(
      context,
      `Missing KYC items for client ${clientId}:\n${missingItems.join('\n')}`,
      'ONBOARDING_INCOMPLETE',
      `Client ${clientId} has incomplete onboarding. Missing: ${missingItems.join(', ')}`,
    );
  }

  private generateWelcomeEmail(firstName: string): string {
    return `
<p>Dear ${firstName},</p>

<p>Welcome! We're excited to begin this investment journey with you. Your account has been 
initiated and we're ready to guide you through the next steps.</p>

<p><strong>To get started, we'll need a few documents from you:</strong></p>
<ul>
${KYC_STEPS.map((s) => `<li>${s.label}</li>`).join('\n')}
</ul>

<p>These documents allow us to meet our regulatory requirements and ensure we're building 
the right investment strategy for your situation.</p>

<p>We'll be in touch shortly to schedule our initial consultation. In the meantime, 
feel free to reach out with any questions.</p>

<p>Best regards,<br>Your Advisory Team</p>

<hr>
<p><small>This is an automated message from your registered investment advisor. 
This communication is for informational purposes only and does not constitute 
investment advice. Securities and investment advisory services involve risk.</small></p>
    `.trim();
  }
}
