import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ConfidentialClientApplication } from '@azure/msal-node';
import { Client } from '@microsoft/microsoft-graph-client';

/**
 * Outlook Calendar integration via Microsoft Graph API
 * DEV: Logs operations to console
 * PROD: Uses @azure/msal-node for auth + Microsoft Graph Client for calendar ops
 */
@Injectable()
export class OutlookService {
  private readonly logger = new Logger(OutlookService.name);
  private readonly isConfigured: boolean;
  private msalClient: ConfidentialClientApplication | null = null;
  private graphClient: Client | null = null;

  constructor(private readonly configService: ConfigService) {
    // Validate Microsoft Graph credentials at bootstrap
    const clientSecret = this.configService.get<string>('azure.graph.clientSecret');
    if (!clientSecret) {
      if (this.configService.get<boolean>('app.isProduction')) {
        throw new Error('MICROSOFT_GRAPH_CLIENT_SECRET required for Graph integration');
      }
      this.logger.warn('[Graph] Client secret not configured — calendar integration disabled');
    }

    const clientId = this.configService.get<string>('azure.graph.clientId');
    const tenantId = this.configService.get<string>('azure.graph.tenantId');

    // Validate that ALL THREE or NONE are set
    const configCount = [clientId, clientSecret, tenantId].filter(Boolean).length;
    if (configCount > 0 && configCount < 3) {
      this.logger.warn(
        `Partial Microsoft Graph configuration detected (${configCount}/3 values set) — requires all of: MICROSOFT_GRAPH_CLIENT_ID, MICROSOFT_GRAPH_CLIENT_SECRET, MICROSOFT_GRAPH_TENANT_ID`,
      );
    }

    this.isConfigured = !!(clientId && clientSecret && tenantId);

    if (this.isConfigured) {
      this.msalClient = new ConfidentialClientApplication({
        auth: {
          clientId: clientId!,
          clientSecret: clientSecret!,
          authority: `https://login.microsoftonline.com/${tenantId}`,
        },
      });

      this.graphClient = Client.init({
        authProvider: (done) => {
          this.msalClient!.acquireTokenByClientCredential({
            scopes: ['https://graph.microsoft.com/.default'],
          })
            .then((result) => {
              if (!result?.accessToken) {
                const error = new Error('Failed to acquire access token');
                this.logger.error(error.message);
                done(error, '');
              } else {
                done(null, result.accessToken);
              }
            })
            .catch((error: Error) => {
              this.logger.error(`Auth provider error: ${error.message}`);
              done(error, '');
            });
        },
      });

      this.logger.log('Outlook integration configured via Microsoft Graph');
    } else {
      this.logger.log('Outlook integration not configured (no-op)');
    }
  }

  /**
   * Create a calendar event for a provider's session.
   * Syncs sessions with status 'scheduled', 'confirmed', or 'for_confirmation'.
   * Skips sync for terminal statuses (completed, cancelled, no_show).
   */
  async syncSessionToCalendar(
    session: {
      providerId: string;
      providerEmail: string;
      employeeName: string;
      startTime: Date;
      endTime: Date;
      mode: string;
    },
    sessionStatus?: string,
  ): Promise<string | null> {
    if (sessionStatus && !['scheduled', 'confirmed', 'for_confirmation'].includes(sessionStatus)) {
      this.logger.log(
        `[Outlook] Skipping sync — session status '${sessionStatus}' not eligible for calendar sync`,
      );
      return null;
    }

    if (!this.graphClient) {
      this.logger.log(
        `[Outlook no-op] Sync session: ${session.providerEmail} at ${session.startTime.toISOString()}`,
      );
      return null;
    }

    try {
      const event = {
        subject: `EAP Session — ${session.employeeName}`,
        body: {
          contentType: 'HTML',
          content: `<p>Session mode: ${session.mode}</p>`,
        },
        start: {
          dateTime: session.startTime.toISOString(),
          timeZone: 'UTC',
        },
        end: {
          dateTime: session.endTime.toISOString(),
          timeZone: 'UTC',
        },
        isOnlineMeeting: session.mode === 'virtual',
      };

      const result = (await this.graphClient
        .api(`/users/${encodeURIComponent(session.providerEmail)}/events`)
        .post(event)) as { id: string };

      this.logger.log(`Calendar event created: ${result.id}`);
      return result.id;
    } catch (error) {
      this.logger.error(`Failed to create calendar event: ${(error as Error).message}`);
      return null;
    }
  }

  /**
   * Get provider's calendar events for a date range.
   * Filters out non-work-related events (showAs: 'free' or 'oof').
   * TODO: S3 — Product decision needed: define which Outlook categories map to "work-related".
   * Currently excludes 'free' and 'oof' (out-of-office) events as a baseline filter.
   */
  async getProviderCalendar(
    providerEmail: string,
    startDate: Date,
    endDate: Date,
  ): Promise<unknown[]> {
    if (!this.graphClient) {
      this.logger.log(
        `[Outlook no-op] Get calendar: ${providerEmail} from ${startDate.toISOString()} to ${endDate.toISOString()}`,
      );
      return [];
    }

    try {
      const result = (await this.graphClient
        .api(`/users/${encodeURIComponent(providerEmail)}/calendarView`)
        .query({
          startDateTime: startDate.toISOString(),
          endDateTime: endDate.toISOString(),
          $select: 'subject,start,end,isOnlineMeeting,showAs,categories',
          $orderby: 'start/dateTime',
        })
        .get()) as { value?: Array<{ showAs?: string; categories?: string[] }> };

      // Filter to work-related events only (exclude free slots and out-of-office).
      // TODO: S3 — Extend filter with category-based rules once product defines mapping.
      const workEvents = (result.value || []).filter(
        (e) => e.showAs !== 'free' && e.showAs !== 'oof',
      );

      return workEvents;
    } catch (error) {
      this.logger.error(`Failed to get calendar: ${(error as Error).message}`);
      return [];
    }
  }

  /**
   * Delete a calendar event
   */
  async deleteCalendarEvent(providerEmail: string, eventId: string): Promise<void> {
    if (!this.graphClient) {
      this.logger.log(`[Outlook no-op] Delete event: ${eventId}`);
      return;
    }

    try {
      await this.graphClient
        .api(`/users/${encodeURIComponent(providerEmail)}/events/${encodeURIComponent(eventId)}`)
        .delete();

      this.logger.log(`Calendar event deleted: ${eventId}`);
    } catch (error) {
      this.logger.error(`Failed to delete calendar event: ${(error as Error).message}`);
    }
  }
}
