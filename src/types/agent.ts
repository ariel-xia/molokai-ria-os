// ─────────────────────────────────────────────────────────────
// src/types/agent.ts
// Types for the Molokai agent system
// ─────────────────────────────────────────────────────────────

export enum AgentType {
  FRONT_OFFICE = 'FRONT_OFFICE',
  BACK_OFFICE = 'BACK_OFFICE',
  CLIENT_FACING = 'CLIENT_FACING',
  COMPLIANCE = 'COMPLIANCE',
}

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'AUTO';

export interface AgentAction {
  id: string;
  agentType: AgentType;
  repId: string;
  clientId?: string;
  action: string;
  input: string; // sanitized — PII removed before storage
  output: string;
  modelUsed: string;
  tokenCount: number;
  estimatedCost: number; // USD
  timestamp: Date;
  approvalStatus: ApprovalStatus;
  approvedBy?: string;
  complianceFlags: string[]; // flagIds
}

export interface AgentMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
  timestamp: Date;
}

export interface AgentSession {
  sessionId: string;
  agentType: AgentType;
  repId: string;
  clientId?: string;
  startTime: Date;
  endTime?: Date;
  messages: AgentMessage[];
  totalTokens: number;
  totalCost: number;
  status: 'ACTIVE' | 'COMPLETED' | 'ESCALATED' | 'ERROR';
}

export interface ApprovalRequest {
  requestId: string;
  agentType: AgentType;
  repId: string;
  clientId?: string;
  action: string;
  draftContent: string;
  context: string;
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  createdAt: Date;
  resolvedAt?: Date;
  resolvedBy?: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewerNotes?: string;
}

export interface AgentResponse {
  success: boolean;
  output: string;
  approvalRequired: boolean;
  approvalRequestId?: string;
  complianceFlags: string[];
  tokensUsed: number;
  cost: number;
  modelUsed: string;
  sessionId: string;
}

export interface TaskContext {
  sessionId: string;
  repId: string;
  clientId?: string;
  conversationHistory: AgentMessage[];
  documentIds?: string[];
  metadata?: Record<string, unknown>;
}
