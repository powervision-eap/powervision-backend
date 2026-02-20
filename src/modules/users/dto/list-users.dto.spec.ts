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
});
