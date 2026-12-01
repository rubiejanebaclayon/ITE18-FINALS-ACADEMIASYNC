import { ApiProperty } from '@nestjs/swagger';
import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MinLength,
} from 'class-validator';

export enum CreateUserRole {
  ADMIN = 'ADMIN',
  INSTRUCTOR = 'INSTRUCTOR',
  STUDENT = 'STUDENT',
}

export class CreateUserDto {
  @ApiProperty({ example: 'instructor01@academiasync.local' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Instructor123!' })
  @IsString()
  @MinLength(8)
  password: string;

  @ApiProperty({ enum: CreateUserRole, example: CreateUserRole.INSTRUCTOR })
  @IsEnum(CreateUserRole)
  role: CreateUserRole;

  @ApiProperty({ example: 'Maria' })
  @IsString()
  @IsNotEmpty()
  firstName: string;

  @ApiProperty({ example: 'Santos' })
  @IsString()
  @IsNotEmpty()
  lastName: string;

  @ApiProperty({ required: false, example: 'FAC-001' })
  @IsOptional()
  @IsString()
  institutionalId?: string;

  @ApiProperty({ required: false, example: 'CCIS' })
  @IsOptional()
  @IsString()
  department?: string;

  @ApiProperty({ required: false, example: 'Instructor' })
  @IsOptional()
  @IsString()
  programOrTitle?: string;

  @ApiProperty({ required: false, example: '09123456789' })
  @IsOptional()
  @IsString()
  contactNumber?: string;
}