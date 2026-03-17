import { plainToInstance } from 'class-transformer';
import { ListUsersDto } from './list-users.dto';

describe('ListUsersDto', () => {
  it('should transform string page and limit to numbers via @Type', () => {
    const dto = plainToInstance(ListUsersDto, { page: '3', limit: '10' });
    expect(dto.page).toBe(3);
    expect(dto.limit).toBe(10);
  });

  it('should use default values when fields are omitted', () => {
    const dto = plainToInstance(ListUsersDto, {});
    expect(dto.page).toBe(1);
    expect(dto.limit).toBe(20);
  });

  describe('boolean Transform fields (isProvider, isHrPoc, unlinked)', () => {
    it.each(['isProvider', 'isHrPoc', 'unlinked'] as const)('%s: string "true" → true', (field) => {
      const dto = plainToInstance(ListUsersDto, { [field]: 'true' });
      expect(dto[field]).toBe(true);
    });

    it.each(['isProvider', 'isHrPoc', 'unlinked'] as const)('%s: boolean true → true', (field) => {
      const dto = plainToInstance(ListUsersDto, { [field]: true });
      expect(dto[field]).toBe(true);
    });

    it.each(['isProvider', 'isHrPoc', 'unlinked'] as const)(
      '%s: string "false" → false',
      (field) => {
        const dto = plainToInstance(ListUsersDto, { [field]: 'false' });
        expect(dto[field]).toBe(false);
      },
    );

    it.each(['isProvider', 'isHrPoc', 'unlinked'] as const)(
      '%s: boolean false → false',
      (field) => {
        const dto = plainToInstance(ListUsersDto, { [field]: false });
        expect(dto[field]).toBe(false);
      },
    );

    it.each(['isProvider', 'isHrPoc', 'unlinked'] as const)(
      '%s: unexpected value → undefined',
      (field) => {
        const dto = plainToInstance(ListUsersDto, { [field]: 'maybe' });
        expect(dto[field]).toBeUndefined();
      },
    );
  });
});
