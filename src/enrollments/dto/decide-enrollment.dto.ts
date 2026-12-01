import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';

export enum EnrollmentDecisionStatus {
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
  DROPPED = 'DROPPED',
  WITHDRAWN = 'WITHDRAWN',
}

export class DecideEnrollmentDto {
  @ApiProperty({
    enum: EnrollmentDecisionStatus,
    example: EnrollmentDecisionStatus.APPROVED,
    description: 'Decision for the enrollment request.',
  })
  @IsEnum(EnrollmentDecisionStatus)
  status: EnrollmentDecisionStatus;
}