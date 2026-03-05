// ─────────────────────────────────────────────────────────────
// src/lib/graph.ts
// Microsoft Graph API client — email, calendar, SharePoint, Teams
// Uses MSAL client credentials flow (daemon/service)
// ─────────────────────────────────────────────────────────────

import { ConfidentialClientApplication, ClientCredentialRequest } from '@azure/msal-node';
import { Client as GraphClient } from '@microsoft/microsoft-graph-client';
import { getConfig } from '../config';
import logger from './logger';

// ── Types for responses ───────────────────────────────────────

export interface GraphEmail {
  id: string;
  subject: string;
  bodyPreview: string;
  body?: { contentType: string; content: string };
  from: { emailAddress: { name: string; address: string } };
  toRecipients: Array<{ emailAddress: { name: string; address: string } }>;
  receivedDateTime: string;
  isRead: boolean;
  hasAttachments: boolean;
}

export interface GraphCalendarEvent {
  id: string;
  subject: string;
  start: { dateTime: string; timeZone: string };
  end: { dateTime: string; timeZone: string };
  attendees: Array<{ emailAddress: { address: string; name: string }; status: { response: string } }>;
  bodyPreview: string;
  isOnlineMeeting: boolean;
  onlineMeetingUrl?: string;
  location?: { displayName: string };
}

export interface GraphSharePointFile {
  id: string;
  name: string;
  size: number;
  createdDateTime: string;
  lastModifiedDateTime: string;
  downloadUrl?: string;
  mimeType?: string;
  webUrl: string;
  parentPath: string;
}

export interface GraphTeamsMessage {
  id: string;
  createdDateTime: string;
  from: { user: { displayName: string; id: string } };
  body: { content: string; contentType: string };
  channelIdentity?: { teamId: string; channelId: string };
}

export interface GraphUser {
  id: string;
  displayName: string;
  mail?: string;
  userPrincipalName: string;
  jobTitle?: string;
  department?: string;
  officeLocation?: string;
}

// ── Main Service Class ────────────────────────────────────────

export class GraphService {
  private msalApp: ConfidentialClientApplication;
  private graphEndpoint: string;
  private siteId?: string; // SharePoint site ID (cached)

  constructor() {
    const cfg = getConfig();
    this.graphEndpoint = cfg.m365.graphApiEndpoint;

    this.msalApp = new ConfidentialClientApplication({
      auth: {
        clientId: cfg.m365.clientId,
        clientSecret: cfg.m365.clientSecret,
        authority: `https://login.microsoftonline.com/${cfg.m365.tenantId}`,
      },
    });
  }

  private async getAccessToken(): Promise<string> {
    const tokenRequest: ClientCredentialRequest = {
      scopes: ['https://graph.microsoft.com/.default'],
    };

    const result = await this.msalApp.acquireTokenByClientCredential(tokenRequest);
    if (!result?.accessToken) {
      throw new Error('[Graph] Failed to acquire access token from MSAL');
    }
    return result.accessToken;
  }

  private async getClient(): Promise<GraphClient> {
    const token = await this.getAccessToken();
    return GraphClient.init({
      authProvider: (done) => done(null, token),
      baseUrl: this.graphEndpoint,
    });
  }

  // ── Email Operations ──────────────────────────────────────

  async listEmails(userEmail: string, top = 20, filter?: string): Promise<GraphEmail[]> {
    const client = await this.getClient();
    let request = client.api(`/users/${userEmail}/messages`).top(top).select(
      'id,subject,bodyPreview,from,toRecipients,receivedDateTime,isRead,hasAttachments',
    );
    if (filter) request = request.filter(filter);

    const result = await request.get();
    return result.value as GraphEmail[];
  }

  async searchEmails(userEmail: string, query: string, top = 10): Promise<GraphEmail[]> {
    const client = await this.getClient();
    const result = await client
      .api(`/users/${userEmail}/messages`)
      .search(`"${query}"`)
      .top(top)
      .select('id,subject,bodyPreview,from,toRecipients,receivedDateTime,isRead')
      .get();
    return result.value as GraphEmail[];
  }

  async getEmail(userEmail: string, messageId: string): Promise<GraphEmail> {
    const client = await this.getClient();
    return client.api(`/users/${userEmail}/messages/${messageId}`).get();
  }

  async sendEmail(params: {
    from: string;
    to: string[];
    subject: string;
    body: string;
    isHtml?: boolean;
    saveToSentItems?: boolean;
  }): Promise<void> {
    const client = await this.getClient();
    await client.api(`/users/${params.from}/sendMail`).post({
      message: {
        subject: params.subject,
        body: {
          contentType: params.isHtml ? 'HTML' : 'Text',
          content: params.body,
        },
        toRecipients: params.to.map((addr) => ({
          emailAddress: { address: addr },
        })),
      },
      saveToSentItems: params.saveToSentItems ?? true,
    });
    logger.info('[Graph] Email sent', { from: params.from, to: params.to, subject: params.subject });
  }

  // ── Calendar Operations ───────────────────────────────────

  async listCalendarEvents(
    userEmail: string,
    startDateTime: Date,
    endDateTime: Date,
  ): Promise<GraphCalendarEvent[]> {
    const client = await this.getClient();
    const result = await client
      .api(`/users/${userEmail}/calendar/calendarView`)
      .query({
        startDateTime: startDateTime.toISOString(),
        endDateTime: endDateTime.toISOString(),
      })
      .select('id,subject,start,end,attendees,bodyPreview,isOnlineMeeting,onlineMeetingUrl,location')
      .orderby('start/dateTime')
      .top(50)
      .get();
    return result.value as GraphCalendarEvent[];
  }

  async createCalendarEvent(params: {
    organizerEmail: string;
    subject: string;
    body: string;
    startDateTime: Date;
    endDateTime: Date;
    attendeeEmails: string[];
    location?: string;
    isOnlineMeeting?: boolean;
  }): Promise<GraphCalendarEvent> {
    const client = await this.getClient();
    const event = {
      subject: params.subject,
      body: { contentType: 'HTML', content: params.body },
      start: {
        dateTime: params.startDateTime.toISOString(),
        timeZone: 'UTC',
      },
      end: {
        dateTime: params.endDateTime.toISOString(),
        timeZone: 'UTC',
      },
      attendees: params.attendeeEmails.map((email) => ({
        emailAddress: { address: email },
        type: 'required',
      })),
      location: params.location ? { displayName: params.location } : undefined,
      isOnlineMeeting: params.isOnlineMeeting ?? false,
    };
    return client.api(`/users/${params.organizerEmail}/events`).post(event);
  }

  // ── SharePoint Operations ─────────────────────────────────

  private async getSharePointSiteId(siteName: string): Promise<string> {
    if (this.siteId) return this.siteId;

    const client = await this.getClient();
    const cfg = getConfig();
    const tenantHost = cfg.m365.tenantId.includes('.')
      ? cfg.m365.tenantId
      : `${cfg.m365.tenantId}.sharepoint.com`;

    const site = await client
      .api(`/sites/${tenantHost}:/sites/${siteName}`)
      .select('id')
      .get();

    this.siteId = site.id as string;
    return this.siteId;
  }

  async listSharePointFiles(siteId: string, driveId: string, folderPath: string): Promise<GraphSharePointFile[]> {
    const client = await this.getClient();
    const encodedPath = encodeURIComponent(folderPath);
    const result = await client
      .api(`/sites/${siteId}/drives/${driveId}/root:/${encodedPath}:/children`)
      .select('id,name,size,createdDateTime,lastModifiedDateTime,@microsoft.graph.downloadUrl,file,webUrl,parentReference')
      .get();

    return (result.value as Record<string, unknown>[]).map((item) => ({
      id: item['id'] as string,
      name: item['name'] as string,
      size: item['size'] as number,
      createdDateTime: item['createdDateTime'] as string,
      lastModifiedDateTime: item['lastModifiedDateTime'] as string,
      downloadUrl: item['@microsoft.graph.downloadUrl'] as string | undefined,
      mimeType: (item['file'] as Record<string, string> | undefined)?.['mimeType'],
      webUrl: item['webUrl'] as string,
      parentPath: folderPath,
    }));
  }

  async uploadSharePointFile(
    siteId: string,
    driveId: string,
    folderPath: string,
    fileName: string,
    content: Buffer,
  ): Promise<GraphSharePointFile> {
    const client = await this.getClient();
    const uploadPath = `${folderPath}/${fileName}`;
    const encodedPath = encodeURIComponent(uploadPath);

    const result = await client
      .api(`/sites/${siteId}/drives/${driveId}/root:/${encodedPath}:/content`)
      .put(content);

    return {
      id: result.id as string,
      name: result.name as string,
      size: result.size as number,
      createdDateTime: result.createdDateTime as string,
      lastModifiedDateTime: result.lastModifiedDateTime as string,
      webUrl: result.webUrl as string,
      parentPath: folderPath,
    };
  }

  async downloadSharePointFile(siteId: string, driveId: string, fileId: string): Promise<Buffer> {
    const client = await this.getClient();
    const response = await client
      .api(`/sites/${siteId}/drives/${driveId}/items/${fileId}/content`)
      .getStream();

    const chunks: Buffer[] = [];
    for await (const chunk of response) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array));
    }
    return Buffer.concat(chunks);
  }

  async searchSharePointFiles(siteId: string, query: string): Promise<GraphSharePointFile[]> {
    const client = await this.getClient();
    const result = await client
      .api(`/sites/${siteId}/drive/root/search(q='${encodeURIComponent(query)}')`)
      .top(20)
      .get();

    return (result.value as Record<string, unknown>[]).map((item) => ({
      id: item['id'] as string,
      name: item['name'] as string,
      size: item['size'] as number,
      createdDateTime: item['createdDateTime'] as string,
      lastModifiedDateTime: item['lastModifiedDateTime'] as string,
      webUrl: item['webUrl'] as string,
      parentPath: '',
    }));
  }

  async createSharePointFolder(siteId: string, driveId: string, parentPath: string, folderName: string): Promise<void> {
    const client = await this.getClient();
    await client.api(`/sites/${siteId}/drives/${driveId}/root:/${parentPath}:/children`).post({
      name: folderName,
      folder: {},
      '@microsoft.graph.conflictBehavior': 'rename',
    });
  }

  // ── Teams Operations ──────────────────────────────────────

  async sendTeamsMessage(teamId: string, channelId: string, content: string): Promise<GraphTeamsMessage> {
    const client = await this.getClient();
    return client.api(`/teams/${teamId}/channels/${channelId}/messages`).post({
      body: { contentType: 'html', content },
    });
  }

  async listTeamsChannels(teamId: string): Promise<Array<{ id: string; displayName: string }>> {
    const client = await this.getClient();
    const result = await client.api(`/teams/${teamId}/channels`).select('id,displayName').get();
    return result.value as Array<{ id: string; displayName: string }>;
  }

  async getTeamsMeetingTranscript(meetingId: string, userId: string): Promise<string> {
    const client = await this.getClient();
    // List transcripts for the meeting
    const transcripts = await client
      .api(`/users/${userId}/onlineMeetings/${meetingId}/transcripts`)
      .get();

    if (!transcripts.value?.length) return '';

    // Get the latest transcript content
    const latestTranscriptId = (transcripts.value[0] as Record<string, string>)['id'];
    const content = await client
      .api(`/users/${userId}/onlineMeetings/${meetingId}/transcripts/${latestTranscriptId}/content`)
      .header('Accept', 'text/vtt')
      .get();

    return typeof content === 'string' ? content : '';
  }

  async sendChatMessage(userId: string, recipientEmail: string, content: string): Promise<void> {
    const client = await this.getClient();
    // Create or get chat
    const chat = await client.api('/chats').post({
      chatType: 'oneOnOne',
      members: [
        {
          '@odata.type': '#microsoft.graph.aadUserConversationMember',
          'user@odata.bind': `https://graph.microsoft.com/v1.0/users/${userId}`,
          roles: ['owner'],
        },
        {
          '@odata.type': '#microsoft.graph.aadUserConversationMember',
          'user@odata.bind': `https://graph.microsoft.com/v1.0/users/${recipientEmail}`,
          roles: ['owner'],
        },
      ],
    });

    await client.api(`/chats/${chat.id}/messages`).post({
      body: { contentType: 'text', content },
    });
  }

  // ── User Management ───────────────────────────────────────

  async getUser(userId: string): Promise<GraphUser> {
    const client = await this.getClient();
    return client
      .api(`/users/${userId}`)
      .select('id,displayName,mail,userPrincipalName,jobTitle,department,officeLocation')
      .get();
  }

  async listUsers(filter?: string, top = 100): Promise<GraphUser[]> {
    const client = await this.getClient();
    let request = client
      .api('/users')
      .select('id,displayName,mail,userPrincipalName,jobTitle,department')
      .top(top);

    if (filter) request = request.filter(filter);
    const result = await request.get();
    return result.value as GraphUser[];
  }
}

// Singleton
let _graphService: GraphService | null = null;

export function getGraphService(): GraphService {
  if (!_graphService) {
    _graphService = new GraphService();
  }
  return _graphService;
}

export default getGraphService;
