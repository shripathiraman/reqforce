import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Template } from './entities/template.entity';
import { CreateTemplateDto } from './dto/create-template.dto';
import { UpdateTemplateDto } from './dto/update-template.dto';

@Injectable()
export class TemplatesService {
  private readonly logger = new Logger(TemplatesService.name);

  constructor(
    @InjectRepository(Template)
    private readonly templateRepository: Repository<Template>,
  ) {}

  async findAll(): Promise<Template[]> {
    return this.templateRepository.find({ order: { isBuiltin: 'DESC', name: 'ASC' } });
  }

  async findBuiltin(): Promise<Template[]> {
    return this.templateRepository.find({
      where: { isBuiltin: true },
      order: { name: 'ASC' },
    });
  }

  async findOne(id: string): Promise<Template> {
    const template = await this.templateRepository.findOne({ where: { id } });
    if (!template) throw new NotFoundException(`Template ${id} not found`);
    return template;
  }

  async create(dto: CreateTemplateDto, createdBy: string): Promise<Template> {
    if (!dto.rules.length) {
      throw new BadRequestException('A template must have at least one rule');
    }
    const template = this.templateRepository.create({
      ...dto,
      isBuiltin: false,
      createdBy,
      version: 1,
    } as any) as unknown as Template;
    const saved = await this.templateRepository.save(template) as Template;
    this.logger.log(`Template created: ${saved.id} "${saved.name}" by ${createdBy}`);
    return saved;
  }

  async update(id: string, dto: UpdateTemplateDto): Promise<Template> {
    const template = await this.findOne(id);

    if (template.isBuiltin) {
      throw new BadRequestException('Built-in templates cannot be modified');
    }
    if (dto.rules !== undefined && dto.rules.length === 0) {
      throw new BadRequestException('A template must have at least one rule');
    }

    Object.assign(template, dto);
    template.version += 1;

    const saved = await this.templateRepository.save(template);
    this.logger.log(`Template updated: ${saved.id} → version ${saved.version}`);
    return saved;
  }

  async remove(id: string): Promise<void> {
    const template = await this.findOne(id);
    if (template.isBuiltin) {
      throw new BadRequestException('Built-in templates cannot be deleted');
    }
    await this.templateRepository.remove(template);
    this.logger.log(`Template deleted: ${id}`);
  }
}
