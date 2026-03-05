// ─────────────────────────────────────────────────────────────
// src/agents/front-office/post-meeting.ts
// Post-meeting agent — summary, action items, follow-up, CRM update
// ALL outputs go through approval queue before delivery
// ─────────────────────────────────────────────────────────────

import { BaseAgent } from '../base-agent';
import { AgentType, AgentResponse, TaskContext } from '../../types/agent';
import { ModelTier } from '../../config/models';
import logger from '../../lib/logger';

interface MeetingContext extends TaskContext {
  metadata?: {
    meetingDate?: string;
    attendees?: string[];
    [key: string]: unknown;
  };
}

export class PostMeetingAgent extends BaseAgent {
  constructor(repId: string) {
    super(AgentType.FRONT_OFFICE, repId);
  }

  async processRequest(transcript: string, context: MeetingContext): Promise<AgentResponse> {
    const sanitizedTranscript = this.sanitizeInput(transcript);
    const sessionId = context.sessionId;

    await this.startSession(context);
    logger.info('[PostMeeting] Processing transcript', {
      repId: this.repId,
      clientId: context.clientId,
      transcriptLength: transcript.length,
    });

    const meetingDate = context.metadata?.meetingDate
      ? new Date(context.metadata.meetingDate as string).toLocaleDateString()
      : new Date().toLocaleDateString();

    const attendeeList = Array.isArray(context.metadata?.attendees)
      ? (context.metadata.attendees as string[]).join(', ')
      : 'Attendees not specified';

    // Step 1: Generate structured meeting summary
    const summaryOutput = await this.callLLM({
      messages: [
        {
          role: 'system',
          content: `You are a financial advisor assistant. Extract and structure information from meeting transcripts.
Be factual and objective. Do not interpret or add commentary beyond what was discussed.
Do not include investment advice, trade recommendations, or specific securities suggestions in the summary.
Output only what was actually discussed in the meeting.`,
        },
        {
          role: 'user',
          content: `Meeting Date: ${meetingDate}
Attendees: ${attendeeList}
Client ID: ${context.clientId ?? 'Not specified'}

TRANSCRIPT:
${sanitizedTranscript}

Generate a structured post-meeting summary with these sections:

## Meeting Summary
2-3 paragraph overview of what was discussed.

## Key Topics Discussed
Bulleted list of main topics covered.

## Client Concerns & Questions
Any concerns or questions raised by the client.

## Action Items
Numbered list. Each item: Owner | Deadline | Description.

## Follow-Up Email Draft
Professional email from advisor to client. Include:
- Thank you for their time
- Summary of key points discussed
- Confirmed next steps
- Standard disclosure footer: "Past performance is not indicative of future results. This communication is for informational purposes only."

## CRM Update Notes
Brief notes for CRM (internal only). Key life events, financial changes, sentiment.

IMPORTANT: All output requires advisor review and approval before use.`,
        },
      ],
      context: { ...context, sessionId },
      tier: ModelTier.COMPLEX,
      action: 'DRAFT_CORRESPONDENCE',
      forceApproval: true, // POST-MEETING OUTPUT ALWAYS REQUIRES APPROVAL
    });

    await this.endSession(sessionId, summaryOutput.cost, summaryOutput.tokensUsed);

    logger.info('[PostMeeting] Summary generated, sent to approval queue', {
      approvalRequestId: summaryOutput.approvalRequestId,
      repId: this.repId,
    });

    return this.buildResponse(summaryOutput);
  }
}
