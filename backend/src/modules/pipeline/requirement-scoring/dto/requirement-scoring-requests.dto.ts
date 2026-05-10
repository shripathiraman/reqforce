import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsArray, IsUUID, MinLength } from 'class-validator';

export class SimulateScoreDto {
  @ApiProperty({
    example: 'As a user, I want to be able to login with my Google account so that I don\'t have to remember another password.',
    description: 'The requirement description to simulate scoring for (replaces the stored description).',
    minLength: 10,
  })
  @IsString()
  @MinLength(10)
  descriptionOverride!: string;
}

export class BatchScoreDto {
  @ApiProperty({
    example: ['550e8400-e29b-41d4-a716-446655440000', '550e8400-e29b-41d4-a716-446655440001'],
    description: 'Array of Jira ticket UUIDs to enqueue for background scoring.',
    type: [String],
  })
  @IsArray()
  @IsUUID('4', { each: true })
  ticketIds!: string[];
}
