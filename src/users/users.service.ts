import { Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}
  list(role?: any) {
    return this.prisma.user.findMany({ where: role ? { role } : {}, select: {
      id:true,email:true,role:true,isActive:true,createdAt:true,profile:true
    }, orderBy:{id:'asc'} });
  }
  async create(dto:any) {
    const email = String(dto.email).toLowerCase().trim();
    if (await this.prisma.user.findUnique({where:{email}})) throw new ConflictException('Email already exists.');
    const passwordHash = await argon2.hash(dto.password, {type:argon2.argon2id});
    try {
  return await this.prisma.user.create({
    data: {
      email,
      passwordHash,
      role: dto.role,
      isActive: true,
      profile: {
        create: {
          firstName: dto.firstName,
          lastName: dto.lastName,
          institutionalId: dto.institutionalId,
          department: dto.department,
          programOrTitle: dto.programOrTitle,
          contactNumber: dto.contactNumber,
        },
      },
    },
    select: {
      id: true,
      email: true,
      role: true,
      isActive: true,
      profile: true,
    },
  });
} catch (error) {
  if (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  ) {
    throw new ConflictException(
      'Email or institutional ID already exists.',
    );
  }

  throw error;
}
  }
  async getProfile(id:number) {
    const profile = await this.prisma.profile.findUnique({where:{userId:id},include:{user:{select:{id:true,email:true,role:true,isActive:true}}}});
    if (!profile) throw new NotFoundException('Profile not found.');
    return profile;
  }
  async updateProfile(id:number, data:any) {
    await this.getProfile(id);
    return this.prisma.profile.update({where:{userId:id},data:{
      firstName:data.firstName,lastName:data.lastName,institutionalId:data.institutionalId,
      department:data.department,programOrTitle:data.programOrTitle,contactNumber:data.contactNumber
    }});
  }
}
