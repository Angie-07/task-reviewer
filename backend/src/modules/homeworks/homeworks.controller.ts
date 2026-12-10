import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { HomeworksService } from './homeworks.service';
import { CreateHomeworkDto } from './dto/create-homework.dto';
import { UpdateHomeworkDto } from './dto/update-homework.dto';
import { JwtAuthGuard } from '@/common/guards/jwt-auth.guard';
import { RolesGuard } from '@/common/guards/roles.guard';
import { Roles } from '@/common/decorators/roles.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('homeworks')
export class HomeworksController {
  constructor(private readonly homeworksService: HomeworksService) {}

  @Roles('teacher')
  @Post()
  create(@Body() dto: CreateHomeworkDto, @CurrentUser() user: any) {
    return this.homeworksService.create(dto, user.id);
  }

  @Get()
  findAll(
    @CurrentUser() user: any,
    @Query('courseId', new ParseUUIDPipe({ optional: true })) courseId?: string,
  ) {
    return this.homeworksService.findAll(user, courseId);
  }

  @Get(':id')
  findOne(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: any) {
    return this.homeworksService.findOne(id, user);
  }

  @Roles('teacher')
  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateHomeworkDto,
    @CurrentUser() user: any,
  ) {
    return this.homeworksService.update(id, dto, user.id);
  }

  @Roles('teacher')
  @Delete(':id')
  remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: any) {
    return this.homeworksService.remove(id, user.id);
  }
}
