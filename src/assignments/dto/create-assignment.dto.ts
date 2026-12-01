
import {
  IsString,
  IsNotEmpty,
  IsEnum,
  IsInt,
  IsNumber,
  IsDateString,
  IsOptional,
  IsArray,
  ValidateNested,
  Min,
  Max,
  MaxLength,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';
import { AssignmentCategory } from '@prisma/client';

class CreateAssignmentRubricDto {
  @ApiProperty({ example: 'Technical Accuracy' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  criterionTitle: string;

  @ApiPropertyOptional({
    example: 'Evaluates correctness and completeness.',
  })
  @IsOptional()
  @IsString()
  criterionDesc?: string;

  @ApiProperty({ example: 40 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxPoints: number;

  @ApiProperty({ example: 40 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  weightPct: number;
}

export class CreateAssignmentDto {
  @ApiProperty({ example: 1, description: 'Course Outcome ID' })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  coId: number;

  @ApiPropertyOptional({
    example: 1,
    description: 'Optional course module ID',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  moduleId?: number;

  @ApiProperty({ example: 'Introduction to System Integration' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @ApiProperty({
    enum: AssignmentCategory,
    example: AssignmentCategory.QUIZ,
  })
  @IsEnum(AssignmentCategory)
  category: AssignmentCategory;

  @ApiProperty({ example: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  maxScore: number;

  @ApiProperty({ example: 75 })
  @Type(() => Number)
  @IsInt()
  @Min(0)
  passingScore: number;

  @ApiProperty({ example: 30 })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @Max(100)
  weightPercentage: number;

  @ApiProperty({
    example: '2026-12-15T23:59:00.000Z',
    description: 'Assignment deadline in ISO 8601 format',
  })
  @IsDateString()
  dueDate: string;

  @ApiPropertyOptional({ type: [CreateAssignmentRubricDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateAssignmentRubricDto)
  rubrics?: CreateAssignmentRubricDto[];
}
