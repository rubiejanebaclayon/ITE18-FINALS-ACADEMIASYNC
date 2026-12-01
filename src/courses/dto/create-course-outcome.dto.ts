import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateCourseOutcomeDto {
  @ApiProperty({
    example: 'CLO1',
    description: 'Unique learning outcome code within the course.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  coCode: string;

  @ApiProperty({
    example: 'Explain the fundamental concepts of system integration and software architecture.',
  })
  @IsString()
  @IsNotEmpty()
  description: string;

  @ApiPropertyOptional({
    example: 60,
    description: 'Target achievement percentage. Defaults to 60.',
    default: 60,
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  targetPct?: number;
}