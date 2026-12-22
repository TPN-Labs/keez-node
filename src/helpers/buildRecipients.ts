import { KeezValidationError } from '@/errors/KeezError';
import { SendInvoiceEmailParams } from '@/dto/invoices';

function requireEmail(email: unknown, field: string): string {
    // Only catches missing, blank and obviously wrong values; it is not a full format check
    if (typeof email !== 'string' || !email.includes('@')) {
        throw new KeezValidationError(`Invalid "${field}" recipient: expected an email address`);
    }
    return email;
}

function joinEmails(emails: unknown, field: string): string {
    if (!Array.isArray(emails)) {
        throw new KeezValidationError(`Invalid "${field}" recipients: expected an array of email addresses`);
    }
    return emails.map(email => requireEmail(email, field)).join(',');
}

/**
 * Builds the recipients of an invoice email. Keez does not validate them: it reports success
 * even when there is no recipient, so invalid ones are rejected here.
 */
export function buildRecipients(email: string | SendInvoiceEmailParams | undefined): Record<string, string> {
    const params = typeof email === 'string' ? { to: email } : email;
    const recipients: Record<string, string> = { to: requireEmail(params?.to, 'to') };

    const cc = joinEmails(params?.cc ?? [], 'cc');
    if (cc) recipients.cc = cc;
    const bcc = joinEmails(params?.bcc ?? [], 'bcc');
    if (bcc) recipients.bcc = bcc;

    return recipients;
}
