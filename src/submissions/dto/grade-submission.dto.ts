
import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';

export class GradeSubmissionDto {
  @ApiProperty({
    example: 'GRADED',
    enum: ['GRADED', 'RETURNED'],
    description: 'Choose GRADED to assign a score or RETURNED to request revisions.',
  })
  @IsString()
  @IsNotEmpty()
  @IsIn(['GRADED', 'RETURNED'])
  status: 'GRADED' | 'RETURNED';

  @ApiPropertyOptional({
    example: 85,
    description: 'Required when status is GRADED. Must not exceed the assignment maximum score.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  rawScore?: number;

  @ApiPropertyOptional({
    example: 'Good work. Review the explanation of system architecture.',
  })
  @IsOptional()
  @IsString()
  feedback?: string;

  @ApiPropertyOptional({
    example: 'Please revise your explanation of the integration process.',
  })
  @IsOptional()
  @IsString()
  remarks?: string;
}
