import { registerDecorator, ValidationOptions } from 'class-validator';

/**
 * Allowed domain for email sub-addressing (the + tag feature).
 * e.g. mikee.quimson+admin@powervisioneap.com is valid,
 *      user+tag@gmail.com is NOT valid.
 */
const SUBADDRESS_ALLOWED_DOMAIN = 'powervisioneap.com';

/**
 * Returns true when the email is safe to use:
 *   - No '+' in the local part → any domain is fine
 *   - '+' in the local part    → domain MUST be SUBADDRESS_ALLOWED_DOMAIN
 *
 * Case-insensitive — safe to call on raw input before normalization.
 */
export function isSubaddressAllowed(email: string): boolean {
  if (typeof email !== 'string') return false;
  const lower = email.toLowerCase();
  const atIndex = lower.lastIndexOf('@');
  if (atIndex === -1) return false;

  const localPart = lower.slice(0, atIndex);
  const domain = lower.slice(atIndex + 1);

  if (!localPart.includes('+')) return true; // no sub-address — always allowed

  return domain === SUBADDRESS_ALLOWED_DOMAIN;
}

/**
 * Class-validator decorator that enforces the sub-address domain policy.
 *
 * Usage (after @IsEmail() and @Transform to lowercase):
 *   @IsEmail()
 *   @Transform(({ value }) => value?.toLowerCase().trim())
 *   @IsAllowedEmailSubaddress()
 *   email: string;
 */
export function IsAllowedEmailSubaddress(options?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isAllowedEmailSubaddress',
      target: object.constructor,
      propertyName,
      options: {
        message: `Email sub-addressing (+) is only permitted for @${SUBADDRESS_ALLOWED_DOMAIN} addresses`,
        ...options,
      },
      validator: {
        validate(value: unknown) {
          if (typeof value !== 'string') return false;
          return isSubaddressAllowed(value);
        },
      },
    });
  };
}
