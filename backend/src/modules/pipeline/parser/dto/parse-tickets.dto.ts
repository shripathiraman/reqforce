import { IsArray, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

/**
 * DTO for parsing tickets
 */
export class ParseTicketsDto {
  @ApiProperty({
    description: 'List of Jira ticket IDs to parse',
    example: ['17be166f-8b21-4dd6-aedd-dbf7e838bacd'],
  })
  @IsArray()
  @IsUUID('all', { each: true })
  ticketIds!: string[];
}
