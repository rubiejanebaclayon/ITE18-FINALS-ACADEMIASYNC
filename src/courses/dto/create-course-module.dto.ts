import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateCourseModuleDto {
  @ApiProperty({
    example: 'Introduction to System Integration',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @ApiPropertyOptional({
    example: 'Overview of system integration concepts and architecture.',
  })
  @IsOptional()
  @IsString()
  summary?: string;

  @ApiProperty({
    example: 1,
    description: 'Position of the module in the course.',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sequenceOrder: number;

  @ApiPropertyOptional({
    example: true,
    description: 'Whether students can view this module.',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}