import { BadRequestException } from '@nestjs/common';
import { ParseUuidPipe } from './parse-uuid.pipe';

describe('ParseUuidPipe', () => {
  let pipe: ParseUuidPipe;

  beforeEach(() => {
    pipe = new ParseUuidPipe();
  });

  describe('transform', () => {
    it('should return valid UUID v4', () => {
      const validUuid = '550e8400-e29b-41d4-a716-446655440000';
      const result = pipe.transform(validUuid);
      expect(result).toBe(validUuid);
    });

    it('should return valid UUID v1', () => {
      const validUuid = 'c56a4180-65aa-11ed-9022-0242ac120002';
      const result = pipe.transform(validUuid);
      expect(result).toBe(validUuid);
    });

    it('should throw BadRequestException for invalid UUID', () => {
      const invalidUuid = 'not-a-valid-uuid';
      expect(() => pipe.transform(invalidUuid)).toThrow(BadRequestException);
      expect(() => pipe.transform(invalidUuid)).toThrow('Invalid UUID format');
    });

    it('should throw BadRequestException for empty string', () => {
      expect(() => pipe.transform('')).toThrow(BadRequestException);
      expect(() => pipe.transform('')).toThrow('Invalid UUID format');
    });

    it('should throw BadRequestException for UUID with invalid characters', () => {
      const invalidUuid = '550e8400-e29b-41d4-a716-44665544000g';
      expect(() => pipe.transform(invalidUuid)).toThrow(BadRequestException);
    });

    it('should throw BadRequestException for UUID with wrong format', () => {
      const invalidUuid = '550e8400e29b41d4a716446655440000'; // Missing dashes
      expect(() => pipe.transform(invalidUuid)).toThrow(BadRequestException);
    });

    it('should throw BadRequestException for null', () => {
      expect(() => pipe.transform(null as any)).toThrow(BadRequestException);
    });

    it('should throw BadRequestException for undefined', () => {
      expect(() => pipe.transform(undefined as any)).toThrow(BadRequestException);
    });

    it('should throw BadRequestException for number', () => {
      expect(() => pipe.transform(123 as any)).toThrow(BadRequestException);
    });

    it('should throw BadRequestException for UUID with extra characters', () => {
      const invalidUuid = '550e8400-e29b-41d4-a716-446655440000-extra';
      expect(() => pipe.transform(invalidUuid)).toThrow(BadRequestException);
    });

    it('should throw BadRequestException for UUID with spaces', () => {
      const invalidUuid = '550e8400 e29b 41d4 a716 446655440000';
      expect(() => pipe.transform(invalidUuid)).toThrow(BadRequestException);
    });

    it('should handle uppercase UUID', () => {
      const validUuid = '550E8400-E29B-41D4-A716-446655440000';
      const result = pipe.transform(validUuid);
      expect(result).toBe(validUuid);
    });

    it('should handle mixed case UUID', () => {
      const validUuid = '550e8400-E29b-41D4-a716-446655440000';
      const result = pipe.transform(validUuid);
      expect(result).toBe(validUuid);
    });

    it('should throw BadRequestException for almost valid UUID', () => {
      const invalidUuid = '550e8400-e29b-41d4-a716-44665544000'; // One character short
      expect(() => pipe.transform(invalidUuid)).toThrow(BadRequestException);
    });
  });
});
