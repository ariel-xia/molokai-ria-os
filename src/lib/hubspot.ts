// ─────────────────────────────────────────────────────────────
// src/lib/hubspot.ts
// HubSpot CRM client — headless, no UI, full API integration
// ─────────────────────────────────────────────────────────────

import { Client as HubSpotClient } from '@hubspot/api-client';
import { getConfig } from '../config';
import logger from './logger';

// ── Custom property names in HubSpot ─────────────────────────
const CUSTOM_PROPS = {
  onboardingStatus: 'molokai_onboarding_status',
  riskProfile: 'molokai_risk_profile',
  aum: 'molokai_aum',
  repAssignment: 'molokai_rep_id',
  investableAssets: 'molokai_investable_assets',
  firmId: 'molokai_firm_id',
  clientId: 'molokai_client_id',
  lastMeetingDate: 'molokai_last_meeting_date',
} as const;

// ── Types ─────────────────────────────────────────────────────

export interface HubSpotContact {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone?: string;
  repId?: string;
  firmId?: string;
  clientId?: string;
  onboardingStatus?: string;
  riskProfile?: string;
  aum?: number;
  investableAssets?: number;
  createdAt: string;
  updatedAt: string;
  associations?: {
    deals?: string[];
    companies?: string[];
  };
}

export interface HubSpotDeal {
  id: string;
  dealName: string;
  stage: string;
  amount?: number;
  closeDate?: string;
  repId?: string;
  contactIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface HubSpotCompany {
  id: string;
  name: string;
  domain?: string;
  industry?: string;
  createdAt: string;
  updatedAt: string;
}

export interface HubSpotActivity {
  type: 'CALL' | 'EMAIL' | 'MEETING' | 'NOTE';
  title: string;
  body: string;
  timestamp: Date;
  contactId: string;
  repId?: string;
}

// ── Main Service Class ────────────────────────────────────────

export class HubSpotService {
  private client: HubSpotClient;

  constructor() {
    const cfg = getConfig().hubspot;
    this.client = new HubSpotClient({ accessToken: cfg.apiKey });
  }

  private mapContactProperties(props: Record<string, string>): Partial<HubSpotContact> {
    return {
      email: props['email'],
      firstName: props['firstname'],
      lastName: props['lastname'],
      phone: props['phone'],
      repId: props[CUSTOM_PROPS.repAssignment],
      firmId: props[CUSTOM_PROPS.firmId],
      clientId: props[CUSTOM_PROPS.clientId],
      onboardingStatus: props[CUSTOM_PROPS.onboardingStatus],
      riskProfile: props[CUSTOM_PROPS.riskProfile],
      aum: props[CUSTOM_PROPS.aum] ? parseFloat(props[CUSTOM_PROPS.aum]) : undefined,
      investableAssets: props[CUSTOM_PROPS.investableAssets]
        ? parseFloat(props[CUSTOM_PROPS.investableAssets])
        : undefined,
    };
  }

  private formatContactForAPI(params: Partial<HubSpotContact>): Record<string, string> {
    const props: Record<string, string> = {};
    if (params.email) props['email'] = params.email;
    if (params.firstName) props['firstname'] = params.firstName;
    if (params.lastName) props['lastname'] = params.lastName;
    if (params.phone) props['phone'] = params.phone;
    if (params.repId) props[CUSTOM_PROPS.repAssignment] = params.repId;
    if (params.firmId) props[CUSTOM_PROPS.firmId] = params.firmId;
    if (params.clientId) props[CUSTOM_PROPS.clientId] = params.clientId;
    if (params.onboardingStatus) props[CUSTOM_PROPS.onboardingStatus] = params.onboardingStatus;
    if (params.riskProfile) props[CUSTOM_PROPS.riskProfile] = params.riskProfile;
    if (params.aum !== undefined) props[CUSTOM_PROPS.aum] = String(params.aum);
    if (params.investableAssets !== undefined) props[CUSTOM_PROPS.investableAssets] = String(params.investableAssets);
    return props;
  }

  // ── Contacts ──────────────────────────────────────────────

  async createContact(params: Partial<HubSpotContact>): Promise<HubSpotContact> {
    const response = await this.client.crm.contacts.basicApi.create({
      properties: this.formatContactForAPI(params),
    });

    logger.info('[HubSpot] Contact created', { contactId: response.id, email: params.email });

    return {
      id: response.id,
      email: response.properties['email'] ?? '',
      firstName: response.properties['firstname'] ?? '',
      lastName: response.properties['lastname'] ?? '',
      createdAt: response.createdAt.toISOString(),
      updatedAt: response.updatedAt.toISOString(),
      ...this.mapContactProperties(response.properties),
    };
  }

  async updateContact(contactId: string, params: Partial<HubSpotContact>): Promise<HubSpotContact> {
    const response = await this.client.crm.contacts.basicApi.update(contactId, {
      properties: this.formatContactForAPI(params),
    });

    return {
      id: response.id,
      email: response.properties['email'] ?? '',
      firstName: response.properties['firstname'] ?? '',
      lastName: response.properties['lastname'] ?? '',
      createdAt: response.createdAt.toISOString(),
      updatedAt: response.updatedAt.toISOString(),
      ...this.mapContactProperties(response.properties),
    };
  }

  async getContact(contactId: string): Promise<HubSpotContact | null> {
    try {
      const allProps = [
        'email', 'firstname', 'lastname', 'phone',
        CUSTOM_PROPS.repAssignment,
        CUSTOM_PROPS.firmId,
        CUSTOM_PROPS.clientId,
        CUSTOM_PROPS.onboardingStatus,
        CUSTOM_PROPS.riskProfile,
        CUSTOM_PROPS.aum,
        CUSTOM_PROPS.investableAssets,
      ];

      const response = await this.client.crm.contacts.basicApi.getById(
        contactId,
        allProps,
      );

      return {
        id: response.id,
        email: response.properties['email'] ?? '',
        firstName: response.properties['firstname'] ?? '',
        lastName: response.properties['lastname'] ?? '',
        createdAt: response.createdAt.toISOString(),
        updatedAt: response.updatedAt.toISOString(),
        ...this.mapContactProperties(response.properties),
      };
    } catch (err: unknown) {
      const status = (err as { code?: number })?.code;
      if (status === 404) return null;
      throw err;
    }
  }

  async searchContacts(query: string, limit = 20): Promise<HubSpotContact[]> {
    const response = await this.client.crm.contacts.searchApi.doSearch({
      query,
      limit,
      properties: [
        'email', 'firstname', 'lastname', 'phone',
        CUSTOM_PROPS.repAssignment,
        CUSTOM_PROPS.onboardingStatus,
        CUSTOM_PROPS.clientId,
      ],
      filterGroups: [],
      sorts: [],
      after: 0,
    });

    return response.results.map((contact) => ({
      id: contact.id,
      email: contact.properties['email'] ?? '',
      firstName: contact.properties['firstname'] ?? '',
      lastName: contact.properties['lastname'] ?? '',
      createdAt: contact.createdAt.toISOString(),
      updatedAt: contact.updatedAt.toISOString(),
      ...this.mapContactProperties(contact.properties),
    }));
  }

  async listContactsByRep(repId: string, limit = 100): Promise<HubSpotContact[]> {
    const response = await this.client.crm.contacts.searchApi.doSearch({
      limit,
      filterGroups: [
        {
          filters: [
            {
              propertyName: CUSTOM_PROPS.repAssignment,
              operator: 'EQ',
              value: repId,
            },
          ],
        },
      ],
      properties: [
        'email', 'firstname', 'lastname', 'phone',
        CUSTOM_PROPS.repAssignment,
        CUSTOM_PROPS.onboardingStatus,
        CUSTOM_PROPS.riskProfile,
        CUSTOM_PROPS.aum,
        CUSTOM_PROPS.clientId,
      ],
      sorts: [],
      after: 0,
      query: '',
    });

    return response.results.map((contact) => ({
      id: contact.id,
      email: contact.properties['email'] ?? '',
      firstName: contact.properties['firstname'] ?? '',
      lastName: contact.properties['lastname'] ?? '',
      createdAt: contact.createdAt.toISOString(),
      updatedAt: contact.updatedAt.toISOString(),
      ...this.mapContactProperties(contact.properties),
    }));
  }

  // ── Deals ─────────────────────────────────────────────────

  async createDeal(params: {
    dealName: string;
    stage: string;
    amount?: number;
    closeDate?: Date;
    contactId: string;
    repId?: string;
  }): Promise<HubSpotDeal> {
    const properties: Record<string, string> = {
      dealname: params.dealName,
      dealstage: params.stage,
    };
    if (params.amount !== undefined) properties['amount'] = String(params.amount);
    if (params.closeDate) properties['closedate'] = params.closeDate.toISOString().split('T')[0]!;
    if (params.repId) properties[CUSTOM_PROPS.repAssignment] = params.repId;

    const deal = await this.client.crm.deals.basicApi.create({ properties });

    // Associate with contact
    await this.client.crm.deals.associationsApi.create(
      deal.id,
      'contacts',
      params.contactId,
      [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 3 }],
    );

    return {
      id: deal.id,
      dealName: deal.properties['dealname'] ?? '',
      stage: deal.properties['dealstage'] ?? '',
      amount: deal.properties['amount'] ? parseFloat(deal.properties['amount']) : undefined,
      repId: params.repId,
      contactIds: [params.contactId],
      createdAt: deal.createdAt.toISOString(),
      updatedAt: deal.updatedAt.toISOString(),
    };
  }

  async updateDeal(dealId: string, params: {
    stage?: string;
    amount?: number;
    closeDate?: Date;
  }): Promise<HubSpotDeal> {
    const properties: Record<string, string> = {};
    if (params.stage) properties['dealstage'] = params.stage;
    if (params.amount !== undefined) properties['amount'] = String(params.amount);
    if (params.closeDate) properties['closedate'] = params.closeDate.toISOString().split('T')[0]!;

    const deal = await this.client.crm.deals.basicApi.update(dealId, { properties });

    return {
      id: deal.id,
      dealName: deal.properties['dealname'] ?? '',
      stage: deal.properties['dealstage'] ?? '',
      amount: deal.properties['amount'] ? parseFloat(deal.properties['amount']) : undefined,
      contactIds: [],
      createdAt: deal.createdAt.toISOString(),
      updatedAt: deal.updatedAt.toISOString(),
    };
  }

  async listDealsByRep(repId: string): Promise<HubSpotDeal[]> {
    const response = await this.client.crm.deals.searchApi.doSearch({
      filterGroups: [
        {
          filters: [
            {
              propertyName: CUSTOM_PROPS.repAssignment,
              operator: 'EQ',
              value: repId,
            },
          ],
        },
      ],
      limit: 100,
      properties: ['dealname', 'dealstage', 'amount', 'closedate'],
      sorts: [],
      after: 0,
      query: '',
    });

    return response.results.map((deal) => ({
      id: deal.id,
      dealName: deal.properties['dealname'] ?? '',
      stage: deal.properties['dealstage'] ?? '',
      amount: deal.properties['amount'] ? parseFloat(deal.properties['amount']) : undefined,
      closeDate: deal.properties['closedate'],
      repId,
      contactIds: [],
      createdAt: deal.createdAt.toISOString(),
      updatedAt: deal.updatedAt.toISOString(),
    }));
  }

  // ── Companies ─────────────────────────────────────────────

  async createCompany(params: { name: string; domain?: string; industry?: string }): Promise<HubSpotCompany> {
    const properties: Record<string, string> = { name: params.name };
    if (params.domain) properties['domain'] = params.domain;
    if (params.industry) properties['industry'] = params.industry;

    const company = await this.client.crm.companies.basicApi.create({ properties });
    return {
      id: company.id,
      name: company.properties['name'] ?? '',
      domain: company.properties['domain'],
      industry: company.properties['industry'],
      createdAt: company.createdAt.toISOString(),
      updatedAt: company.updatedAt.toISOString(),
    };
  }

  async getCompany(companyId: string): Promise<HubSpotCompany | null> {
    try {
      const company = await this.client.crm.companies.basicApi.getById(companyId);
      return {
        id: company.id,
        name: company.properties['name'] ?? '',
        domain: company.properties['domain'],
        industry: company.properties['industry'],
        createdAt: company.createdAt.toISOString(),
        updatedAt: company.updatedAt.toISOString(),
      };
    } catch {
      return null;
    }
  }

  // ── Activity Logging ──────────────────────────────────────

  async logActivity(activity: HubSpotActivity): Promise<void> {
    const engagementTypes = {
      CALL: 'calls',
      EMAIL: 'emails',
      MEETING: 'meetings',
      NOTE: 'notes',
    };

    if (activity.type === 'NOTE') {
      await this.client.crm.objects.notes.basicApi.create({
        properties: {
          hs_timestamp: activity.timestamp.getTime().toString(),
          hs_note_body: activity.body,
        },
        associations: [
          {
            to: { id: activity.contactId },
            types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 202 }],
          },
        ],
      });
    } else if (activity.type === 'MEETING') {
      await this.client.crm.objects.meetings.basicApi.create({
        properties: {
          hs_timestamp: activity.timestamp.getTime().toString(),
          hs_meeting_title: activity.title,
          hs_meeting_body: activity.body,
          hs_internal_meeting_notes: activity.body,
        },
        associations: [
          {
            to: { id: activity.contactId },
            types: [{ associationCategory: 'HUBSPOT_DEFINED', associationTypeId: 200 }],
          },
        ],
      });
    }

    logger.info('[HubSpot] Activity logged', {
      type: activity.type,
      contactId: activity.contactId,
    });
  }

  // ── Pipeline Management ───────────────────────────────────

  async getOnboardingPipelineStages(): Promise<Array<{ id: string; label: string; displayOrder: number }>> {
    const pipelines = await this.client.crm.pipelines.pipelinesApi.getAll('deals');
    const onboardingPipeline = pipelines.results.find(
      (p) => p.label.toLowerCase().includes('onboarding'),
    ) ?? pipelines.results[0];

    if (!onboardingPipeline) return [];

    const stages = await this.client.crm.pipelines.pipelineStagesApi.getAll(
      'deals',
      onboardingPipeline.id,
    );

    return stages.results.map((s) => ({
      id: s.id,
      label: s.label,
      displayOrder: s.displayOrder,
    }));
  }
}

// Singleton
let _hubspotService: HubSpotService | null = null;

export function getHubSpotService(): HubSpotService {
  if (!_hubspotService) {
    _hubspotService = new HubSpotService();
  }
  return _hubspotService;
}

export default getHubSpotService;
