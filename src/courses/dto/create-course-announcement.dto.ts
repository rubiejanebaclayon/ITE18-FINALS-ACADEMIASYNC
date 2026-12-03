import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateCourseAnnouncementDto {
  @ApiProperty({
    example: 'Welcome to ITE18!',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title!: string;

  @ApiProperty({
    example: 'Welcome to Systems Integration and Architecture. Please check the course materials regularly.',
  })
  @IsString()
  @IsNotEmpty()
  content!: string;

  @ApiPropertyOptional({
    example: false,
    description: 'Whether this announcement should be pinned.',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  isPinned?: boolean;

  @ApiPropertyOptional({
    example: true,
    description: 'Whether this announcement is visible to students.',
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  isPublished?: boolean;
}
