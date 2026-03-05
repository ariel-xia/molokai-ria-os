// ─────────────────────────────────────────────────────────────
// src/agents/front-office/meeting-prep.ts
// Meeting prep agent — generates structured client briefs
// ─────────────────────────────────────────────────────────────

import { v4 as uuidv4 } from 'uuid';
import { BaseAgent } from '../base-agent';
import { AgentType, AgentResponse, TaskContext } from '../../types/agent';
import { ModelTier } from '../../config/models';
import { getHubSpotService } from '../../lib/hubspot';
import { getGraphService } from '../../lib/graph';
import logger from '../../lib/logger';

export class MeetingPrepAgent extends BaseAgent {
  constructor(repId: string) {
    super(AgentType.FRONT_OFFICE, repId);
  }

  async processRequest(
    input: string,
    context: TaskContext,
    meetingDate?: Date,
  ): Promise<AgentResponse> {
    const clientId = input; // input is clientId for this agent
    const sessionId = context.sessionId;

    await this.startSession(context);
    logger.info('[MeetingPrep] Generating brief', { clientId, repId: this.repId });

    // Gather all data in parallel
    const [clientData, recentEmails, upcomingMeetings, recentFiles] = await Promise.allSettled([
      this.fetchClientData(clientId),
      this.fetchRecentCommunications(clientId),
      this.fetchUpcomingMeetings(this.repId, meetingDate ?? new Date()),
      this.fetchClientDocuments(clientId),
    ]);

    const client = clientData.status === 'fulfilled' ? clientData.value : null;
    const emails = recentEmails.status === 'fulfilled' ? recentEmails.value : [];
    const meetings = upcomingMeetings.status === 'fulfilled' ? upcomingMeetings.value : [];
    const files = recentFiles.status === 'fulfilled' ? recentFiles.value : [];

    const contextBlock = this.buildContextBlock(clientId, client, emails, meetings, files);

    const systemPrompt = `You are a professional financial advisor assistant generating a pre-meeting brief.
Your output must be factual, professional, and strictly based on the provided data.
Do NOT provide investment advice or portfolio recommendations.
Do NOT mention specific stock picks or trade ideas.
Format the brief in clear sections as instructed.`;

    const userPrompt = `Generate a comprehensive meeting preparation brief for advisor ${this.repId} meeting with client ${clientId} on ${(meetingDate ?? new Date()).toLocaleDateString()}.

${contextBlock}

Structure the brief with these exact sections:
## Client Summary
Brief overview: name, AUM, risk profile, relationship duration, key characteristics.

## Portfolio Status
Summary of current holdings, recent performance, notable changes. Keep factual — no recommendations.

## Pending Tasks & Action Items
Outstanding items from previous meetings or onboarding checklist.

## Life Events & Personal Context
Any noted life changes, upcoming milestones, family events from CRM notes.

## Market Context
Relevant market developments that may be relevant for discussion (macro only).

## Suggested Discussion Topics
3-5 natural discussion points based on the client's situation and goals. Frame as questions or topics, not advice.

## Documents to Review
Any recent or pending documents the advisor should be aware of.

Keep the tone professional and concise. This is internal advisor use only.`;

    const output = await this.callLLM({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      context: { ...context, sessionId },
      tier: ModelTier.COMPLEX,
      action: 'MEETING_PREP',
      forceApproval: false,
    });

    await this.endSession(sessionId, output.cost, output.tokensUsed);

    return this.buildResponse(output);
  }

  private async fetchClientData(clientId: string): Promise<Record<string, unknown> | null> {
    try {
      const hubspot = getHubSpotService();
      const contacts = await hubspot.searchContacts(clientId, 1);
      return contacts[0] ?? null;
    } catch {
      return null;
    }
  }

  private async fetchRecentCommunications(clientId: string): Promise<string[]> {
    try {
      const graph = getGraphService();
      const emails = await graph.searchEmails(
        `${this.repId}@firm.com`,
        clientId,
        5,
      );
      return emails.map((e) => `[${e.receivedDateTime}] ${e.subject}: ${e.bodyPreview}`);
    } catch {
      return ['Unable to fetch recent communications'];
    }
  }

  private async fetchUpcomingMeetings(repEmail: string, around: Date): Promise<string[]> {
    try {
      const graph = getGraphService();
      const start = new Date(around);
      start.setDate(start.getDate() - 7);
      const end = new Date(around);
      end.setDate(end.getDate() + 7);

      const events = await graph.listCalendarEvents(`${repEmail}@firm.com`, start, end);
      return events.slice(0, 3).map(
        (e) => `${e.subject} — ${e.start.dateTime} (${e.attendees.length} attendees)`,
      );
    } catch {
      return [];
    }
  }

  private async fetchClientDocuments(clientId: string): Promise<string[]> {
    try {
      const graph = getGraphService();
      const siteId = process.env['SHAREPOINT_SITE_ID'] ?? 'clients';
      const driveId = process.env['SHAREPOINT_DRIVE_ID'] ?? 'drive';
      const files = await graph.listSharePointFiles(siteId, driveId, `Clients/${clientId}`);
      return files.slice(0, 5).map((f) => `${f.name} (updated ${f.lastModifiedDateTime})`);
    } catch {
      return [];
    }
  }

  private buildContextBlock(
    clientId: string,
    client: Record<string, unknown> | null,
    emails: string[],
    meetings: string[],
    files: string[],
  ): string {
    const parts: string[] = [`CLIENT ID: ${clientId}`];

    if (client) {
      parts.push(`CRM DATA:\n${JSON.stringify(client, null, 2)}`);
    } else {
      parts.push('CRM DATA: Not available');
    }

    parts.push(`RECENT COMMUNICATIONS (last 5):\n${emails.length ? emails.join('\n') : 'None found'}`);
    parts.push(`CALENDAR CONTEXT:\n${meetings.length ? meetings.join('\n') : 'No meetings found'}`);
    parts.push(`RECENT DOCUMENTS:\n${files.length ? files.join('\n') : 'No documents'}`);

    return parts.join('\n\n');
  }
}
