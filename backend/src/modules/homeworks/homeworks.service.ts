import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { CreateHomeworkDto } from './dto/create-homework.dto';
import { UpdateHomeworkDto } from './dto/update-homework.dto';

@Injectable()
export class HomeworksService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateHomeworkDto, actorId: string) {
    const course = await this.prisma.course.findFirst({
      where: { id: dto.courseId, state: 1 },
    });
    if (!course) throw new NotFoundException('Course not found');
    if (course.teacherId !== actorId) throw new ForbiddenException();

    const rubric = await this.prisma.rubric.findFirst({
      where: { id: dto.rubricId, state: 1, ownerId: actorId },
    });
    if (!rubric) throw new NotFoundException('Rubric not found or not owned by you');

    const homework = await this.prisma.homework.create({
      data: {
        courseId: dto.courseId,
        rubricId: dto.rubricId,
        name: dto.name,
        description: dto.description,
        startDate: new Date(dto.startDate),
        endDate: new Date(dto.endDate),
        status: dto.status ?? 'draft',
        createdUser: actorId,
      },
      include: { course: true, rubric: true },
    });

    return { message: 'Homework created', data: homework };
  }

  async findAll(user: { id: string; role: string }, courseId?: string) {
    const where: any = { state: 1 };

    if (user.role === 'teacher') {
      const courses = await this.prisma.course.findMany({
        where: { teacherId: user.id, state: 1 },
        select: { id: true },
      });
      where.courseId = { in: courses.map((c) => c.id) };
    }
    if (courseId) where.AND = [{ courseId }];

    const homeworks = await this.prisma.homework.findMany({
      where,
      include: {
        course: true,
        rubric: true,
        _count: { select: { submissions: { where: { state: 1 } } } },
      },
      orderBy: { createdAt: 'desc' },
    });

    return { message: 'Homeworks retrieved', data: homeworks };
  }

  async findOne(id: string, user: { id: string; role: string }) {
    const homework = await this.prisma.homework.findFirst({
      where: { id, state: 1 },
      include: {
        course: true,
        rubric: {
          include: {
            criteria: { where: { state: 1 }, include: { levelDescriptors: true } },
          },
        },
      },
    });
    if (!homework) throw new NotFoundException('Homework not found');

    if (user.role === 'teacher' && homework.course.teacherId !== user.id)
      throw new ForbiddenException();

    return { message: 'Homework retrieved', data: homework };
  }

  async update(id: string, dto: UpdateHomeworkDto, actorId: string) {
    const homework = await this.prisma.homework.findFirst({
      where: { id, state: 1 },
      include: { course: true },
    });
    if (!homework) throw new NotFoundException('Homework not found');
    if (homework.course.teacherId !== actorId) throw new ForbiddenException();

    const updated = await this.prisma.homework.update({
      where: { id },
      data: { ...dto, updatedUser: actorId },
      include: { course: true, rubric: true },
    });

    return { message: 'Homework updated', data: updated };
  }

  async remove(id: string, actorId: string) {
    const homework = await this.prisma.homework.findFirst({
      where: { id, state: 1 },
      include: { course: true },
    });
    if (!homework) throw new NotFoundException('Homework not found');
    if (homework.course.teacherId !== actorId) throw new ForbiddenException();

    await this.prisma.homework.update({
      where: { id },
      data: { state: 0, updatedUser: actorId },
    });

    return { message: 'Homework deleted', data: null };
  }
}
