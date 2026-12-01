
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateMessageDto {
  @ApiProperty({ example: 2 })
  @IsInt()
  @Min(1)
  recipientId: number;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsInt()
  @Min(1)
  courseId?: number;

  @ApiProperty({ example: 'Question about Assignment 1' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  subject: string;

  @ApiProperty({
    example: 'Good morning, I would like to clarify the assignment instructions.',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(5000)
  body: string;
}
