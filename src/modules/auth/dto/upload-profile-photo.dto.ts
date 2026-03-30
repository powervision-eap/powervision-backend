import { IsNotEmpty, IsString, MaxLength, Matches } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * DTO for profile photo upload metadata — for OpenAPI/Swagger documentation only.
 *
 * NOTE: This DTO is NOT applied to the upload endpoint via @Body(). The controller
 * reads multipart data directly from `req.file()` (Fastify multipart) and validation
 * is enforced manually in `AuthService.uploadProfilePhoto` (MIME allowlist + size
 * guard). The class-validator decorators below describe the expected field constraints
 * for API consumers but are not executed during real HTTP requests.
 */
export class UploadProfilePhotoDto {
  @ApiProperty({ description: 'Original filename' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  filename: string;

  @ApiProperty({ description: 'MIME type', example: 'image/jpeg' })
  @IsString()
  @Matches(/^image\/(jpeg|png|gif)$/, { message: 'Only JPEG, PNG, and GIF images are allowed' })
  mimetype: string;
}
