import {
  Injectable,
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateUserDto, actorId: string) {
    const role = await this.findRole(dto.roleId);
    const isStudent = role.name === 'student';

    let email: string | null = null;
    let password: string | null = null;
    const code = isStudent ? this.normalizeCode(dto.code) : null;

    if (isStudent) {
      if (code) await this.assertCodeAvailable(code);
    } else {
      if (!dto.email || !dto.password)
        throw new BadRequestException('Email and password are required for this role');
      await this.assertEmailAvailable(dto.email);
      email = dto.email;
      password = await bcrypt.hash(dto.password, 10);
    }

    const user = await this.prisma.user.create({
      data: {
        name: dto.name,
        lastname: dto.lastname,
        email,
        password,
        code,
        roleId: dto.roleId,
        createdUser: actorId,
      },
      include: { role: true },
    });

    return { message: 'User created', data: this.sanitize(user) };
  }

  async findAll() {
    const users = await this.prisma.user.findMany({
      where: { state: 1 },
      include: { role: true },
    });
    return { message: 'Users retrieved', data: users.map(this.sanitize) };
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findFirst({
      where: { id, state: 1 },
      include: { role: true },
    });
    if (!user) throw new NotFoundException('User not found');
    return { message: 'User retrieved', data: this.sanitize(user) };
  }

  async update(id: string, dto: UpdateUserDto, actorId: string) {
    const user = await this.prisma.user.findFirst({ where: { id, state: 1 } });
    if (!user) throw new NotFoundException('User not found');

    const role = await this.findRole(dto.roleId ?? user.roleId);
    const data: any = {
      name: dto.name,
      lastname: dto.lastname,
      roleId: dto.roleId,
      updatedUser: actorId,
    };

    if (role.name === 'student') {
      // Los estudiantes no tienen credenciales
      data.email = null;
      data.password = null;
      data.hashedRefreshToken = null;
      if (dto.code !== undefined) {
        data.code = this.normalizeCode(dto.code);
        if (data.code && data.code !== user.code) await this.assertCodeAvailable(data.code);
      }
    } else {
      const email = dto.email ?? user.email;
      if (!email || (!dto.password && !user.password))
        throw new BadRequestException('Email and password are required for this role');
      if (email !== user.email) await this.assertEmailAvailable(email);
      data.email = email;
      data.code = null;
      if (dto.password) data.password = await bcrypt.hash(dto.password, 10);
    }

    const updated = await this.prisma.user.update({
      where: { id },
      data,
      include: { role: true },
    });

    return { message: 'User updated', data: this.sanitize(updated) };
  }

  async remove(id: string, actorId: string) {
    const user = await this.prisma.user.findFirst({ where: { id, state: 1 } });
    if (!user) throw new NotFoundException('User not found');

    await this.prisma.user.update({
      where: { id },
      data: { state: 0, updatedUser: actorId },
    });

    return { message: 'User deleted', data: null };
  }

  private async findRole(roleId: string) {
    const role = await this.prisma.role.findFirst({ where: { id: roleId, state: 1 } });
    if (!role) throw new NotFoundException('Role not found');
    return role;
  }

  private normalizeCode(code?: string | null): string | null {
    const trimmed = code?.trim();
    return trimmed ? trimmed : null;
  }

  private async assertEmailAvailable(email: string) {
    const existing = await this.prisma.user.findFirst({ where: { email, state: 1 } });
    if (existing) throw new ConflictException('Email already in use');
  }

  private async assertCodeAvailable(code: string) {
    // La restricción única en BD incluye a los usuarios eliminados lógicamente
    const existing = await this.prisma.user.findFirst({ where: { code } });
    if (existing) throw new ConflictException('Student code already in use');
  }

  private sanitize(user: any) {
    const { password, hashedRefreshToken, ...safe } = user;
    return safe;
  }
}
