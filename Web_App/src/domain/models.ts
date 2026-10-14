export type Role =
  | "Citizen"
  | "Billing Clerk"
  | "Municipal Manager"
  | "System Administrator"
  | "Auditor";
export interface User {
  id: string;
  name: string;
  email: string;
  role: Role;
  customerId?: string;
  enabled: boolean;
  phone?: string;
}
export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string;
  reference: string;
}
export interface Property {
  id: string;
  address: string;
  erf: string;
  type: string;
  valuation: number;
  category: string;
  valuationPeriod: string;
}
export interface Account {
  id: string;
  customerId: string;
  propertyId: string;
  number: string;
  balance: number;
  overdue: number;
  dueDate: string;
  status: string;
  type: string;
}
export interface MunicipalService {
  id: string;
  name: string;
  unit: string;
}
export interface Tariff {
  id: string;
  service: string;
  rate: number;
  effective: string;
  basis: string;
}
export interface InvoiceLine {
  service: string;
  quantity: number;
  unit: string;
  rate: number;
  amount: number;
  estimated: boolean;
}
export interface Bill {
  id: string;
  accountId: string;
  period: string;
  date: string;
  dueDate: string;
  previousBalance: number;
  payments: number;
  credits: number;
  adjustments: number;
  lines: InvoiceLine[];
  currentCharges: number;
  total: number;
  status: string;
}
export type Invoice = Bill;
export interface Meter {
  id: string;
  accountId: string;
  number: string;
  service: string;
  unit: string;
}
export interface MeterReading {
  id: string;
  meterId: string;
  reading: number;
  date: string;
  consumption: number;
  type: string;
  status: string;
  notes?: string;
  photoId?: string;
}
export interface Payment {
  id: string;
  accountId: string;
  amount: number;
  method: string;
  status: string;
  date: string;
  reference: string;
  allocated: number;
  idempotencyKey: string;
}
export interface PaymentAllocation {
  id: string;
  paymentId: string;
  accountId: string;
  amount: number;
  date: string;
  actor: string;
}
export interface QueryEvent {
  status: string;
  date: string;
  message: string;
  actor: string;
  internal: boolean;
}
export interface BillingQuery {
  id: string;
  accountId: string;
  invoiceId?: string;
  category: string;
  description: string;
  status: string;
  priority: string;
  assigned?: string;
  timeline: QueryEvent[];
  evidenceIds: string[];
  channel: string;
  dueDate: string;
}
export interface Adjustment {
  id: string;
  accountId: string;
  invoiceId: string;
  amount: number;
  reason: string;
  evidence: string;
  requestedBy: string;
  status: string;
  decisionReason?: string;
  decidedBy?: string;
}
export interface Approval {
  id: string;
  adjustmentId: string;
  actor: string;
  decision: string;
  reason: string;
  date: string;
}
export interface PaymentArrangement {
  id: string;
  accountId: string;
  amount: number;
  duration: number;
  startDate: string;
  status: string;
  evidenceIds: string[];
}
export interface Rebate {
  id: string;
  accountId: string;
  type: string;
  status: string;
  date: string;
  evidenceIds: string[];
}
export interface Refund {
  id: string;
  accountId: string;
  amount: number;
  reason: string;
  status: string;
  date: string;
  evidenceIds: string[];
}
export interface Document {
  id: string;
  accountId: string;
  name: string;
  type: string;
  date: string;
  mime: string;
  data?: string;
  size?: number;
}
export interface Notification {
  id: string;
  userId: string;
  title: string;
  body: string;
  date: string;
  read: boolean;
  type: string;
}
export interface AuditEvent {
  id: string;
  timestamp: string;
  actor: string;
  role: Role;
  action: string;
  entity: string;
  entityId: string;
  outcome: string;
  correlationId: string;
  ip: string;
}
export interface IntegrationStatus {
  id: string;
  name: string;
  status: string;
  latency: number;
  lastSuccess: string;
  lastFailure?: string;
  retryCount: number;
  failureCount: number;
}
export interface Permission {
  id: string;
  description: string;
  roles: Role[];
}
export interface State {
  arrearsItems: ArrearsItem[];
  valuations: PropertyValuation[];
  users: User[];
  customers: Customer[];
  properties: Property[];
  accounts: Account[];
  bills: Bill[];
  meters: Meter[];
  readings: MeterReading[];
  payments: Payment[];
  allocations: PaymentAllocation[];
  queries: BillingQuery[];
  adjustments: Adjustment[];
  approvals: Approval[];
  arrangements: PaymentArrangement[];
  rebates: Rebate[];
  refunds: Refund[];
  documents: Document[];
  notifications: Notification[];
  audit: AuditEvent[];
  integrations: IntegrationStatus[];
  preferences: Record<string, boolean>;
  config: { adjustmentThreshold: number; readingPhotoRequired: boolean };
}

export interface ArrearsItem {
  id: string;
  accountId: string;
  dueDate: string;
  service: string;
  amount: number;
}
export interface PropertyValuation {
  id: string;
  propertyId: string;
  period: string;
  value: number;
  category: string;
}
