import { IsString, IsUUID, MinLength, MaxLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ChangePasswordDto {
  @ApiProperty({ description: 'The user ID (returned in mustChangePassword response)' })
  @IsUUID()
  userId!: string;

  @ApiProperty({ example: 'TempP@ssw0rd!' })
  @IsString()
  currentPassword!: string;

  @ApiProperty({ example: 'MyNewSecureP@ss1', minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  newPassword!: string;
}
