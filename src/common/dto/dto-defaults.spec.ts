import { plainToInstance } from 'class-transformer';
import { CreateAccountDto } from '@/modules/accounts/dto/create-account.dto';
import { CreateUserDto } from '@/modules/users/dto/create-user.dto';
import { CreateCaseDto } from '@/modules/cases/dto/create-case.dto';
import { CreateCriticalCaseDto } from '@/modules/critical-cases/dto/create-critical-case.dto';
import { CreateEmployeeDto } from '@/modules/employees/dto/create-employee.dto';
import { CreateProviderDto } from '@/modules/providers/dto/create-provider.dto';
import { CreateSessionDto } from '@/modules/sessions/dto/create-session.dto';
import { SubmitAssessmentDto } from '@/modules/assessments/dto/submit-assessment.dto';
import { SetPermissionsDto } from '@/modules/roles/dto/set-permissions.dto';

describe('DTO default values', () => {
  it('CreateAccountDto should default country to USA', () => {
    const dto = new CreateAccountDto();
    expect(dto.country).toBe('USA');
  });

  it('CreateUserDto should default role to consultant', () => {
    const dto = new CreateUserDto();
    expect(dto.role).toBe('consultant');
  });

  it('CreateCaseDto should default status to open and priority to normal', () => {
    const dto = new CreateCaseDto();
    expect(dto.status).toBe('open');
    expect(dto.priority).toBe('normal');
  });

  it('CreateCriticalCaseDto should default status to active', () => {
    const dto = new CreateCriticalCaseDto();
    expect(dto.status).toBe('active');
  });

  it('CreateEmployeeDto should default status to pending', () => {
    const dto = new CreateEmployeeDto();
    expect(dto.status).toBe('pending');
  });

  it('CreateProviderDto should default isActive to true', () => {
    const dto = new CreateProviderDto();
    expect(dto.isActive).toBe(true);
  });

  it('CreateSessionDto should default status to scheduled', () => {
    const dto = new CreateSessionDto();
    expect(dto.status).toBe('scheduled');
  });
});

describe('DTO @Type transforms', () => {
  it('SubmitAssessmentDto should transform answers via @Type', () => {
    const dto = plainToInstance(SubmitAssessmentDto, {
      templateId: 'tmpl-1',
      employeeId: 'emp-1',
      answers: [{ questionId: 1, value: 3 }],
    });
    expect(dto.answers).toHaveLength(1);
    expect(dto.answers[0].questionId).toBe(1);
  });

  it('SetPermissionsDto should transform permissions via @Type', () => {
    const dto = plainToInstance(SetPermissionsDto, {
      permissions: [
        { module: 'users', canCreate: true, canRead: true, canUpdate: false, canDelete: false },
      ],
    });
    expect(dto.permissions).toHaveLength(1);
    expect(dto.permissions[0].module).toBe('users');
  });
});
