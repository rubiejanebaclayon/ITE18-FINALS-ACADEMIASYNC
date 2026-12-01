
import {
  IsArray,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUrl,
  MaxLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  ApiProperty,
  ApiPropertyOptional,
} from '@nestjs/swagger';

class SubmissionAttachmentDto {
  @ApiProperty({ example: 'ITE18_Activity1.pdf' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  fileName: string;

  @ApiProperty({
    example: 'https://example.com/files/ITE18_Activity1.pdf',
  })
  @IsString()
  @IsNotEmpty()
  @IsUrl({ require_protocol: true })
  fileUrl: string;

  @ApiPropertyOptional({ example: 'application/pdf' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  fileType?: string;
}

export class CreateSubmissionDto {
  @ApiProperty({
    example: 'https://example.com/submissions/ITE18_Activity1.pdf',
    description: 'URL pointing to the submitted assignment file or work.',
  })
  @IsString()
  @IsNotEmpty()
  @IsUrl({ require_protocol: true })
  contentUrl: string;

  @ApiPropertyOptional({
    type: [SubmissionAttachmentDto],
    description: 'Optional supporting file attachments.',
  })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SubmissionAttachmentDto)
  attachments?: SubmissionAttachmentDto[];
}
