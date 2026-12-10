import { ensureEmployeeProfileMigration } from "./lib/migrations/ensureEmployeeProfileMigration";
import { ensureCalendar } from "./routes/calendar";
import app from "./app";
import { logger } from "./lib/logger";
import { seedDefaultUser, ensureSuperAdmin, migrateUserRoles } from "./routes/auth";
import { ensureQuoteDispatchColumn } from "./lib/migrations/ensureQuoteDispatchColumn";
import { ensureProductCatalogMigration } from "./lib/migrations/ensureProductCatalogMigration";
import { ensureNotificationSettingsMigration } from "./lib/migrations/ensureNotificationSettingsMigration";
import { ensureLineIntegrationMigration } from "./lib/migrations/ensureLineIntegrationMigration";
import { ensureLineBindingCodesMigration } from "./lib/migrations/ensureLineBindingCodesMigration";
import { ensurePaymentAuditMigration } from "./lib/migrations/ensurePaymentAuditMigration";
import { ensureAiBriefingMigration } from "./lib/migrations/ensureAiBriefingMigration";
import { ensureUserLineNotificationPrefsMigration } from "./lib/migrations/ensureUserLineNotificationPrefsMigration";
import { ensureWorkOrderFieldProgressMigration } from "./lib/migrations/ensureWorkOrderFieldProgressMigration";
import { ensureLinkedEmployeeIdMigration } from "./lib/migrations/ensureLinkedEmployeeIdMigration";
import { ensurePartnerBoardMigration } from "./lib/migrations/ensurePartnerBoardMigration";
import { ensureUserExtendedFieldsMigration, migrateUserFeaturePermissions } from "./lib/migrations/ensureUserExtendedFieldsMigration";
import { ensureDispatchNotificationsMigration } from "./lib/migrations/ensureDispatchNotificationsMigration";
import { ensureFieldProgressSnapshotsMigration } from "./lib/migrations/ensureFieldProgressSnapshotsMigration";
import { ensureUnifiedNotificationsMigration } from "./lib/migrations/ensureUnifiedNotificationsMigration";
import { getSpeechService, resolveActiveSpeechProviderId } from "./lib/voice/speech/speechServiceFactory.ts";
import { ensureAiWorkReminderMigration } from "./lib/migrations/ensureAiWorkReminderMigration";
import { ensureNotificationRolePrefsMigration } from "./lib/migrations/ensureNotificationRolePrefsMigration";
import { ensureUserNotificationPrefsMigration } from "./lib/migrations/ensureUserNotificationPrefsMigration";
import { ensureInventoryMigration } from "./lib/migrations/ensureInventoryMigration";
import { ensureRepairCaseSubsidyMigration } from "./lib/migrations/ensureRepairCaseSubsidyMigration";
import { ensureReceivableSubsidyMigration } from "./lib/migrations/ensureReceivableSubsidyMigration";
import { ensureAdminWorkflowMigration } from "./lib/migrations/ensureAdminWorkflowMigration";
import { ensureSubsidyTablesMigration } from "./lib/migrations/ensureSubsidyTablesMigration";
import { ensureSubsidyHandlingMigration } from "./lib/migrations/ensureSubsidyHandlingMigration";
import { ensureSubsidyInvoiceKindMigration } from "./lib/migrations/ensureSubsidyInvoiceKindMigration";
import { ensureSubsidyAcceptanceMigration } from "./lib/migrations/ensureSubsidyAcceptanceMigration";
import { ensureWholesalePaymentRecordsMigration } from "./lib/migrations/ensureWholesalePaymentRecordsMigration";
import { ensureWorkOrderCategorySubsidySyncMigration } from "./lib/migrations/ensureWorkOrderCategorySubsidySyncMigration";
import { ensureQuoteWinDispatchMigration } from "./lib/migrations/ensureQuoteWinDispatchMigration";
import { ensureQuoteIntentAndSignatureMigration } from "./lib/migrations/ensureQuoteIntentAndSignatureMigration";
import { ensureRepairCaseSalesUserMigration } from "./lib/migrations/ensureRepairCaseSalesUserMigration";
import { ensureWorkOrderDispatchUpgradeMigration } from "./lib/migrations/ensureWorkOrderDispatchUpgradeMigration";
import { ensureAttendancePayrollMigration } from "./lib/migrations/ensureAttendancePayrollMigration";
import { startReminderScheduler } from "./lib/reminders/scheduler.ts";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

await ensureEmployeeProfileMigration();

app.listen(port, async (err) => {
  if (err) {
    logger.error({ err }, "Error listening on port");
    process.exit(1);
  }

  logger.info({ port }, "Server listening");

  const speech = getSpeechService();
  logger.info(
    {
      speechProvider: speech.name,
      configuredSpeech: resolveActiveSpeechProviderId(),
      speechAvailable: speech.isAvailable(),
    },
    "Voice speech provider ready",
  );

  await seedDefaultUser();
  await ensureSuperAdmin();
  await migrateUserRoles();
  await ensureQuoteDispatchColumn();
  await ensureProductCatalogMigration();
  await ensureNotificationSettingsMigration();
  await ensureLineIntegrationMigration();
  await ensureLineBindingCodesMigration();
  await ensurePaymentAuditMigration();
  await ensureAiBriefingMigration();
  await ensureUserLineNotificationPrefsMigration();
  await ensureWorkOrderFieldProgressMigration();
  await ensureLinkedEmployeeIdMigration();
  await ensurePartnerBoardMigration();
  await ensureUserExtendedFieldsMigration();
  await migrateUserFeaturePermissions();
  await ensureDispatchNotificationsMigration();
  await ensureFieldProgressSnapshotsMigration();
  await ensureUnifiedNotificationsMigration();
  await ensureAiWorkReminderMigration();
  await ensureNotificationRolePrefsMigration();
  await ensureUserNotificationPrefsMigration();
  await ensureInventoryMigration();
  await ensureRepairCaseSubsidyMigration();
  await ensureReceivableSubsidyMigration();
  await ensureAdminWorkflowMigration();
  await ensureSubsidyTablesMigration();
  await ensureSubsidyHandlingMigration();
  await ensureSubsidyInvoiceKindMigration();
  await ensureSubsidyAcceptanceMigration();
  await ensureWholesalePaymentRecordsMigration();
  await ensureWorkOrderCategorySubsidySyncMigration();
  await ensureQuoteWinDispatchMigration();
  await ensureQuoteIntentAndSignatureMigration();
  await ensureRepairCaseSalesUserMigration();
  await ensureWorkOrderDispatchUpgradeMigration();
  await ensureAttendancePayrollMigration();
  await ensureCalendar();
  startReminderScheduler();
});
