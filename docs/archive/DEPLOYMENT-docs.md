# Deployment Checklist

## Database Setup

- [ ] Run migrations: `npm run migration:run`
- [ ] Seed templates: `npm run db:seed`
- [ ] Verify `PASSWORD_RESET` template exists:

```sql
SELECT * FROM email_templates WHERE code = 'PASSWORD_RESET';
```

## Email Configuration

- [ ] Verify `AZURE_COMMUNICATION_ENDPOINT` in ConfigMap
- [ ] Verify `FRONTEND_URL` points to correct environment
- [ ] Test password reset email sends successfully

## Environment Variables

### Required for Email Functionality

- `AZURE_COMMUNICATION_ENDPOINT` - Azure Communication Services endpoint (preferred for Managed Identity)
- `AZURE_COMMUNICATION_CONNECTION_STRING` - Fallback for local dev without Managed Identity
- `AZURE_EMAIL_SENDER` - Sender email address
- `FRONTEND_URL` - Frontend URL for email links

### Database

- `DATABASE_HOST`
- `DATABASE_PORT`
- `DATABASE_NAME`
- `DATABASE_USERNAME`
- `DATABASE_PASSWORD`

## Post-Deployment Verification

1. **Health Check**: Verify `/health` endpoint returns 200
2. **Database Connection**: Check application logs for successful DB connection
3. **Email Templates**: Verify all required templates exist in database
4. **Email Sending**: Test password reset flow end-to-end

## Rollback Procedure

1. Revert to previous image tag in Kubernetes deployment
2. Run any pending down migrations if schema changed
3. Verify application health after rollback

## Troubleshooting

### Email Not Sending

- Check `AZURE_COMMUNICATION_ENDPOINT` or `AZURE_COMMUNICATION_CONNECTION_STRING` is set
- Verify Azure Communication Services resource is accessible
- Check Managed Identity has "Communication Services Email Sender" role
- Review application logs for Azure SDK errors

### Missing Email Templates

- Run `npm run db:seed` to initialize templates
- Verify seed script completed without errors
- Check database connection permissions

### Database Migration Issues

- Review migration history: `npm run migration:show`
- Check for pending migrations
- Verify database user has DDL permissions
