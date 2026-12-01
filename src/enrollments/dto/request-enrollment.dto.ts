import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Min } from 'class-validator';

export class RequestEnrollmentDto {
  @ApiProperty({
    example: 1,
    description: 'ID of the course the student wants to enroll in.',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  courseId: number;
}