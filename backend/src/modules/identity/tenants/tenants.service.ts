import { Injectable, Logger, NotFoundException, ConflictException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Tenant, TenantPlan, TenantStatus } from './entities/tenant.entity';
import { CreateTenantDto, UpdateTenantDto } from './dto/tenant.dto';

@Injectable()
export class TenantsService {
  private readonly logger = new Logger(TenantsService.name);

  constructor(
    @InjectRepository(Tenant)
    private readonly tenantRepo: Repository<Tenant>,
  ) {}

  async create(dto: CreateTenantDto): Promise<Tenant> {
    const existing = await this.tenantRepo.findOne({ where: { slug: dto.slug } });
    if (existing) {
      throw new ConflictException(`Tenant with slug '${dto.slug}' already exists`);
    }

    const tenant = this.tenantRepo.create({
      name: dto.name,
      slug: dto.slug,
      plan: dto.plan ?? TenantPlan.STANDARD,
      status: TenantStatus.ACTIVE,
      monthlyBudget: dto.monthlyBudget ?? 50,
      ownerId: dto.ownerId,
    });

    const saved = await this.tenantRepo.save(tenant);
    this.logger.log(`Tenant created: ${saved.id} (${saved.slug})`);
    return saved;
  }

  async findById(id: string): Promise<Tenant> {
    const tenant = await this.tenantRepo.findOne({ where: { id } });
    if (!tenant) throw new NotFoundException(`Tenant ${id} not found`);
    return tenant;
  }

  async findBySlug(slug: string): Promise<Tenant | null> {
    return this.tenantRepo.findOne({ where: { slug } });
  }

  async findAll(): Promise<Tenant[]> {
    return this.tenantRepo.find({ order: { createdAt: 'DESC' } });
  }

  async update(id: string, dto: UpdateTenantDto): Promise<Tenant> {
    const tenant = await this.findById(id);
    Object.assign(tenant, dto);
    return this.tenantRepo.save(tenant);
  }

  async getOrCreateDefault(): Promise<Tenant> {
    let tenant = await this.tenantRepo.findOne({ where: { slug: 'default' } });
    if (!tenant) {
      tenant = await this.create({
        name: 'Default Tenant',
        slug: 'default',
        plan: TenantPlan.STANDARD,
        monthlyBudget: 1000,
        ownerId: '00000000-0000-0000-0000-000000000000',
      });
      this.logger.log('Created default tenant for single-tenant mode');
    }
    return tenant;
  }
}
