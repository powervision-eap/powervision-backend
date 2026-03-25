// Entity classes only (no enums/types)
export { BaseEntity } from './base.entity';
export { User } from './user.entity';
export { Account } from './account.entity';
export { Contract } from './contract.entity';
export { Employee } from './employee.entity';
export { Provider } from './provider.entity';
export { ProblemCategory } from './problem-category.entity';
export { ProblemSubcategory } from './problem-subcategory.entity';
export { Case } from './case.entity';
export { Session } from './session.entity';
export { CriticalCase } from './critical-case.entity';
export { HotlineLog } from './hotline-log.entity';
export { ServiceCode } from './service-code.entity';
export { ServiceOrder } from './service-order.entity';
export { AuditLog } from './audit-log.entity';
export { HeadcountHistory } from './headcount-history.entity';

// Phase 2 entities
export { Otp } from './otp.entity';
export { PasswordResetToken } from './password-reset-token.entity';
export { UserSession } from './user-session.entity';
export { Role } from './role.entity';
export { RolePermission } from './role-permission.entity';

// Phase 3 entities
export { AccountPoc, ACCOUNT_POC_STATUS, type AccountPocStatus } from './account-poc.entity';
export { ProgramScope } from './program-scope.entity';
export { CategorySet } from './category-set.entity';

// Phase 4 entities
export { ProviderAvailability } from './provider-availability.entity';
export { ServiceAssignment } from './service-assignment.entity';
export { EmailTemplate } from './email-template.entity';
export { ImportJob } from './import-job.entity';
export { Dependent } from './dependent.entity';

// Phase 6 entities
export { CaseNote } from './case-note.entity';
export { AccountDocument } from './account-document.entity';

// Phase 7 entities
export { RiskFactor } from './risk-factor.entity';
export { SafetyPlan } from './safety-plan.entity';

// Phase 9 entities
export { AssessmentTemplate } from './assessment-template.entity';
export { AssessmentResponse } from './assessment-response.entity';
export { AccountAssessmentConfig } from './account-assessment-config.entity';

// Phase 10 entities
export { DataPrivacyConsent } from './data-privacy-consent.entity';
export { SatisfactionSurvey } from './satisfaction-survey.entity';
export { PushNotificationToken } from './push-notification-token.entity';
export { Faq } from './faq.entity';
export { ChatMessage } from './chat-message.entity';

// Phase 13 entities (security audit)
export { PasswordHistory } from './password-history.entity';

// System configuration
export { SystemSetting } from './system-setting.entity';

// Reference Data entities
export { ReferenceItem } from './reference-item.entity';

// Custom Field entities
export { CustomFieldDefinition } from './custom-field-definition.entity';

// Source/Trigger entities
export { SourceTrigger } from './source-trigger.entity';
export { SourceTriggerSubcategory } from './source-trigger-subcategory.entity';

// Import entity classes for array
import { User } from './user.entity';
import { Account } from './account.entity';
import { Contract } from './contract.entity';
import { Employee } from './employee.entity';
import { Provider } from './provider.entity';
import { ProblemCategory } from './problem-category.entity';
import { ProblemSubcategory } from './problem-subcategory.entity';
import { Case } from './case.entity';
import { Session } from './session.entity';
import { CriticalCase } from './critical-case.entity';
import { HotlineLog } from './hotline-log.entity';
import { ServiceCode } from './service-code.entity';
import { ServiceOrder } from './service-order.entity';
import { AuditLog } from './audit-log.entity';
import { HeadcountHistory } from './headcount-history.entity';
import { Otp } from './otp.entity';
import { PasswordResetToken } from './password-reset-token.entity';
import { UserSession } from './user-session.entity';
import { Role } from './role.entity';
import { RolePermission } from './role-permission.entity';
import { AccountPoc } from './account-poc.entity';
import { ProgramScope } from './program-scope.entity';
import { CategorySet } from './category-set.entity';
import { ProviderAvailability } from './provider-availability.entity';
import { ServiceAssignment } from './service-assignment.entity';
import { EmailTemplate } from './email-template.entity';
import { ImportJob } from './import-job.entity';
import { Dependent } from './dependent.entity';
import { CaseNote } from './case-note.entity';
import { AccountDocument } from './account-document.entity';
import { RiskFactor } from './risk-factor.entity';
import { SafetyPlan } from './safety-plan.entity';
import { AssessmentTemplate } from './assessment-template.entity';
import { AssessmentResponse } from './assessment-response.entity';
import { AccountAssessmentConfig } from './account-assessment-config.entity';
import { DataPrivacyConsent } from './data-privacy-consent.entity';
import { SatisfactionSurvey } from './satisfaction-survey.entity';
import { PushNotificationToken } from './push-notification-token.entity';
import { Faq } from './faq.entity';
import { ChatMessage } from './chat-message.entity';
import { PasswordHistory } from './password-history.entity';
import { SystemSetting } from './system-setting.entity';
import { ReferenceItem } from './reference-item.entity';
import { SourceTrigger } from './source-trigger.entity';
import { SourceTriggerSubcategory } from './source-trigger-subcategory.entity';
import { CustomFieldDefinition } from './custom-field-definition.entity';

/**
 * Shared entity array for TypeORM configuration
 * DRY principle - single source of truth for all entities
 */
export const ALL_ENTITIES = [
  User,
  Account,
  Contract,
  Employee,
  Provider,
  ProblemCategory,
  ProblemSubcategory,
  Case,
  Session,
  CriticalCase,
  HotlineLog,
  ServiceCode,
  ServiceOrder,
  AuditLog,
  HeadcountHistory,
  Otp,
  PasswordResetToken,
  UserSession,
  Role,
  RolePermission,
  AccountPoc,
  ProgramScope,
  CategorySet,
  ProviderAvailability,
  ServiceAssignment,
  EmailTemplate,
  ImportJob,
  Dependent,
  CaseNote,
  AccountDocument,
  RiskFactor,
  SafetyPlan,
  AssessmentTemplate,
  AssessmentResponse,
  AccountAssessmentConfig,
  DataPrivacyConsent,
  SatisfactionSurvey,
  PushNotificationToken,
  Faq,
  ChatMessage,
  PasswordHistory,
  SystemSetting,
  ReferenceItem,
  SourceTrigger,
  SourceTriggerSubcategory,
  CustomFieldDefinition,
];

// Re-export enums and types for convenience
export * from './user.entity';
export * from './contract.entity';
export * from './employee.entity';
export * from './case.entity';
export * from './session.entity';
export * from './critical-case.entity';
export * from './hotline-log.entity';
export * from './service-order.entity';
export * from './audit-log.entity';
export * from './otp.entity';
export * from './problem-category.entity';
export * from './program-scope.entity';
export * from './import-job.entity';
export * from './risk-factor.entity';
export * from './account-assessment-config.entity';
export * from './push-notification-token.entity';
export * from './chat-message.entity';
export * from './source-trigger.entity';
export * from './custom-field-definition.entity';
