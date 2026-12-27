import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsWhere, Repository } from 'typeorm';
import { Template, TemplateTier } from './entities/template.entity';
import { CreateTemplateDto } from './dto/create-template.dto';
import { UpdateTemplateDto } from './dto/update-template.dto';
import { LangfuseService } from '../../../infrastructure/langfuse/langfuse.service';

@Injectable()
export class TemplatesService {
  private readonly logger = new Logger(TemplatesService.name);

  constructor(
    @InjectRepository(Template)
    private readonly templateRepository: Repository<Template>,
    private readonly langfuseService: LangfuseService,
  ) {}

  async findAll(industry?: string, tier?: string): Promise<Template[]> {
    const where: FindOptionsWhere<Template> = {};
    if (industry) where.industry = industry;
    if (tier) where.tier = tier as TemplateTier;
    return this.templateRepository.find({ where, order: { isBuiltin: 'DESC', name: 'ASC' } });
  }

  async findBuiltin(): Promise<Template[]> {
    return this.templateRepository.find({
      where: { isBuiltin: true },
      order: { name: 'ASC' },
    });
  }

  async findByIndustry(industry: string): Promise<Template[]> {
    return this.templateRepository.find({
      where: { industry },
      order: { tier: 'ASC', name: 'ASC' },
    });
  }

  async findPremium(): Promise<Template[]> {
    return this.templateRepository.find({
      where: { tier: 'premium' },
      order: { name: 'ASC' },
    });
  }

  async findOne(id: string): Promise<Template> {
    const template = await this.templateRepository.findOne({ where: { id } });
    if (!template) throw new NotFoundException(`Template ${id} not found`);
    return template;
  }

  async create(dto: CreateTemplateDto, createdBy: string): Promise<Template> {
    const rules = dto.rules || [];
    const llmInstructionTags = dto.llmInstructionTags || [];
    const llmPromptBase = dto.llmPromptBase || `You are a Senior QA Analyst validating a user story against its rule engine score.

Your task:
1. Review the RULE ENGINE score (0-9) produced by deterministic rules.
2. Validate whether the score is fair given the story's intent, context, and completeness.
3. Adjust if the rules were too harsh or too lenient for this specific story.
4. Provide concrete, actionable improvement suggestions.

Rules:
- adjustment must be exactly -1, 0, or +1
- improvementStrategy: "QUICK_FIX" if 1-2 improvements needed, "MAJOR_REVISION" if 3+ needed, "READY" if score >= 8
- confidence is 0-100 reflecting your certainty in the final score
- Respond ONLY with valid JSON — no markdown, no code blocks, no preamble

Response format:
{
  "validated": true,
  "adjustment": 0,
  "reasoning": "explanation of any adjustment",
  "improvements": ["improvement 1", "improvement 2", "improvement 3"],
  "improvementStrategy": "QUICK_FIX",
  "confidence": 85,
  "revisedStory": {
    "title": "improved title",
    "businessValue": "improved value with metric",
    "acceptanceCriteria": ["AC 1", "AC 2", "AC 3"],
    "constraints": ["constraint 1"]
  }
}`;

    const template = this.templateRepository.create({
      ...dto,
      rules,
      llmInstructionTags,
      llmPromptBase,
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

  async getPromptFromLangfuse(id: string): Promise<any> {
    const template = await this.findOne(id);
    if (!template.langfusePromptName) {
      return { prompt: template.llmPromptBase, isDynamic: false };
    }

    const prompt = await this.langfuseService.getPrompt(template.langfusePromptName, 'production');
    return {
      prompt: prompt?.prompt ?? template.llmPromptBase,
      version: prompt?.version,
      isDynamic: !!prompt,
    };
  }

  async syncPromptToLangfuse(id: string, prompt: string): Promise<void> {
    const template = await this.findOne(id);
    if (!template.langfusePromptName) {
      throw new BadRequestException(`Template ${id} is not linked to a Langfuse prompt`);
    }

    await this.langfuseService.createPrompt({
      name: template.langfusePromptName,
      prompt: prompt,
      labels: ['production'],
    });

    // Also update local fallback to keep them in sync
    template.llmPromptBase = prompt;
    await this.templateRepository.save(template);
    this.logger.log(`Synced prompt for template ${id} to Langfuse [${template.langfusePromptName}]`);
  }
}
