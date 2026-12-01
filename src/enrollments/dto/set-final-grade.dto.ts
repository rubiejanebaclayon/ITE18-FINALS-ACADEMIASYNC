
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export enum FinalGradeStatusDto {
  GRADED = 'GRADED',
  INC = 'INC',
}

export class SetFinalGradeDto {
  @ApiProperty({
    enum: FinalGradeStatusDto,
    example: FinalGradeStatusDto.GRADED,
    description: 'Final course grading status.',
  })
  @IsEnum(FinalGradeStatusDto)
  status: FinalGradeStatusDto;

  @ApiPropertyOptional({
    example: 1.75,
    minimum: 1,
    maximum: 5,
    description: 'Numerical final grade. Required when status is GRADED.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(5)
  finalGrade?: number;

  @ApiPropertyOptional({
    example: 'Completed all course requirements.',
    description: 'Remarks about the final course grade.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  gradeRemarks?: string;
}
