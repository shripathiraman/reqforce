import { ApiProperty } from '@nestjs/swagger';

export class TemplateResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ nullable: true })
  description!: string | null;

  @ApiProperty()
  isBuiltin!: boolean;

  @ApiProperty({ nullable: true, description: 'UUID of parent template this inherits from; null for root templates' })
  parentTemplateId!: string | null;

  @ApiProperty({ nullable: true, example: 'financial_services', description: 'Industry vertical: financial_services | healthcare | gaming | ecommerce | generic' })
  industry!: string | null;

  @ApiProperty({ enum: ['standard', 'premium'], example: 'standard' })
  tier!: string;

  @ApiProperty()
  rules!: any[];

  @ApiProperty()
  llmPromptBase!: string;

  @ApiProperty()
  llmInstructionTags!: any[];

  @ApiProperty()
  version!: number;

  @ApiProperty()
  createdBy!: string;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
