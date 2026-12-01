import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateCourseDto {
  @ApiProperty({ example: 'ITE18' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(50)
  courseCode: string;

  @ApiProperty({ example: 'Systems Integration and Architecture' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @ApiPropertyOptional({
    example: 'A course covering system integration and backend development.',
  })
  @IsOptional()
  @IsString()
  description?: string;

  @ApiProperty({
    example: 2,
    description: 'ID of the instructor assigned to this course.',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  instructorId: number;
}