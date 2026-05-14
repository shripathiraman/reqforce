import { IsString, IsNotEmpty, MinLength, MaxLength, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ChangePasswordDto {
  @ApiProperty({ description: 'Short-lived signed token returned in the mustChangePassword login response' })
  @IsString()
  @IsNotEmpty()
  changePasswordToken!: string;

  @ApiProperty({ example: 'TempP@ssw0rd!' })
  @IsString()
  currentPassword!: string;

  @ApiProperty({ example: 'MyNewSecureP@ss1', minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  newPassword!: string;

  @ApiProperty({ required: false })
  @IsString()
  @IsOptional()
  userId?: string;
}
