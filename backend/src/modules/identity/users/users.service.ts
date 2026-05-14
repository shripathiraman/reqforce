import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { ConfigService } from '@nestjs/config';
import { User, UserRole, UserStatus } from './entities/user.entity';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UpdateJiraTokenDto } from './dto/update-jira-token.dto';

/**
 * Users Service
 *
 * Handles user CRUD operations and Jira API token encryption.
 *
 * Security (per backend.md Section 8):
 * - Passwords: bcrypt, salt rounds 12
 * - Jira tokens: AES-256-GCM encryption at rest
 */
@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);
  private readonly BCRYPT_SALT_ROUNDS = 12;

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Create a new user (admin-created or self-registration).
   * When setupMethod is 'temp_password' and no password is supplied,
   * a secure random password is generated and returned once in the response.
   */
  async create(dto: CreateUserDto): Promise<{ user: User; tempPassword?: string }> {
    // Check for duplicate email
    const existingUser = await this.userRepository.findOne({
      where: { email: dto.email },
    });

    if (existingUser) {
      throw new ConflictException(`User with email ${dto.email} already exists`);
    }

    let plainPassword: string | undefined;

    if (dto.password) {
      plainPassword = dto.password;
    } else if (dto.setupMethod === 'temp_password' || !dto.setupMethod) {
      plainPassword = this.generateTempPassword();
    } else {
      // send_email flow — no password yet (future implementation)
      plainPassword = this.generateTempPassword();
    }

    // Hash password
    const passwordHash = await bcrypt.hash(plainPassword, this.BCRYPT_SALT_ROUNDS);

    const user = this.userRepository.create({
      email: dto.email,
      passwordHash,
      name: dto.name,
      role: dto.role || UserRole.QA_TESTER,
      status: UserStatus.PENDING,
      mustChangePassword: dto.requirePasswordReset ?? (dto.setupMethod === 'temp_password' || !dto.setupMethod),
      tenantId: (dto as any).tenantId ?? '00000000-0000-0000-0000-000000000001',
    });

    const savedUser = await this.userRepository.save(user);
    this.logger.log(`User created: ${savedUser.id} (${savedUser.email})`);

    const tempPassword = dto.password ? undefined : plainPassword;
    return { user: savedUser, tempPassword };
  }

  /**
   * Generate a cryptographically secure temporary password.
   * 16 characters — guaranteed upper, lower, digit, special.
   */
  private generateTempPassword(): string {
    const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const lower = 'abcdefghijklmnopqrstuvwxyz';
    const digits = '0123456789';
    const special = '@#$!';
    const all = upper + lower + digits + special;

    const bytes = crypto.randomBytes(16);
    const chars: string[] = [
      upper[bytes[0] % upper.length],
      lower[bytes[1] % lower.length],
      digits[bytes[2] % digits.length],
      special[bytes[3] % special.length],
    ];
    for (let i = 4; i < 16; i++) {
      chars.push(all[bytes[i] % all.length]);
    }

    // Fisher-Yates shuffle
    const shuffleBytes = crypto.randomBytes(16);
    for (let i = chars.length - 1; i > 0; i--) {
      const j = shuffleBytes[i] % (i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    return chars.join('');
  }

  /**
   * Find all users with pagination.
   */
  async findAll(page = 1, pageSize = 20): Promise<{
    data: User[];
    pagination: { page: number; pageSize: number; total: number; totalPages: number };
  }> {
    const [data, total] = await this.userRepository.findAndCount({
      skip: (page - 1) * pageSize,
      take: pageSize,
      order: { createdAt: 'DESC' },
      select: ['id', 'email', 'name', 'role', 'status', 'createdAt', 'updatedAt'],
    });

    return {
      data,
      pagination: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      },
    };
  }

  /**
   * Export all users as CSV string.
   */
  async exportCsv(): Promise<string> {
    const users = await this.userRepository.find({
      select: ['name', 'email', 'role', 'status', 'updatedAt', 'createdAt'],
      order: { createdAt: 'DESC' },
    });

    const header = 'Name,Email,Role,Status,Last Active,Created On';
    const escCsv = (val: string) => {
      if (val.includes(',') || val.includes('"') || val.includes('\n')) {
        return `"${val.replace(/"/g, '""')}"`;
      }
      return val;
    };
    const rows = users.map((u) => [
      escCsv(u.name || ''),
      escCsv(u.email),
      escCsv(u.role),
      escCsv(u.status),
      u.updatedAt ? new Date(u.updatedAt).toISOString() : '',
      u.createdAt ? new Date(u.createdAt).toISOString() : '',
    ].join(','));

    return [header, ...rows].join('\n');
  }

  /**
   * Find user by ID.
   */
  async findById(id: string): Promise<User> {
    const user = await this.userRepository.findOne({
      where: { id },
      select: ['id', 'email', 'name', 'role', 'status', 'createdAt', 'updatedAt'],
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    return user;
  }

  /**
   * Find user by ID including passwordHash (for internal auth flows).
   */
  async findByIdWithPassword(id: string): Promise<User> {
    const user = await this.userRepository.findOne({
      where: { id },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    return user;
  }

  /**
   * Find user by email (includes passwordHash for auth).
   */
  async findByEmail(email: string): Promise<User | null> {
    return this.userRepository.findOne({
      where: { email },
    });
  }

  /**
   * Find the first available admin user.
   * Used for background tasks that need a user context.
   */
  async findFirstAdmin(): Promise<User | null> {
    return this.userRepository.findOne({
      where: { role: UserRole.ADMIN },
    });
  }

  /**
   * Update user details.
   */
  async update(id: string, dto: UpdateUserDto): Promise<User> {
    await this.findById(id); // ensure user exists

    const updates: Partial<User> = {};
    if (dto.name !== undefined) updates.name = dto.name;
    if (dto.role !== undefined) updates.role = dto.role;

    await this.userRepository.update(id, updates);
    this.logger.log(`User updated: ${id}`);

    return this.findById(id);
  }

  /**
   * Soft-delete user (set status to deleted).
   */
  async softDelete(id: string): Promise<void> {
    const user = await this.findById(id);
    if (user.status === UserStatus.DELETED) {
      throw new BadRequestException('User is already deleted');
    }
    await this.userRepository.update(id, { status: UserStatus.DELETED });
    this.logger.log(`User soft-deleted: ${id}`);
  }

  /**
   * Activate a pending user (admin approval).
   */
  async activate(id: string): Promise<User> {
    const user = await this.findById(id);
    if (user.status !== UserStatus.PENDING) {
      throw new BadRequestException(
        `Cannot activate user with status '${user.status}'. Only pending users can be activated.`,
      );
    }
    await this.userRepository.update(id, { status: UserStatus.ACTIVE });
    this.logger.log(`User activated: ${id}`);
    return this.findById(id);
  }

  /**
   * Deactivate an active user.
   */
  async deactivate(id: string): Promise<User> {
    const user = await this.findById(id);
    if (user.status !== UserStatus.ACTIVE) {
      throw new BadRequestException(
        `Cannot deactivate user with status '${user.status}'. Only active users can be deactivated.`,
      );
    }
    await this.userRepository.update(id, { status: UserStatus.INACTIVE });
    this.logger.log(`User deactivated: ${id}`);
    return this.findById(id);
  }

  /**
   * Suspend a user (security hold).
   */
  async suspend(id: string): Promise<User> {
    const user = await this.findById(id);
    if (user.status === UserStatus.DELETED || user.status === UserStatus.SUSPENDED) {
      throw new BadRequestException(
        `Cannot suspend user with status '${user.status}'.`,
      );
    }
    await this.userRepository.update(id, { status: UserStatus.SUSPENDED });
    this.logger.log(`User suspended: ${id}`);
    return this.findById(id);
  }

  /**
   * Reactivate an inactive or suspended user.
   */
  async reactivate(id: string): Promise<User> {
    const user = await this.findById(id);
    if (user.status !== UserStatus.INACTIVE && user.status !== UserStatus.SUSPENDED) {
      throw new BadRequestException(
        `Cannot reactivate user with status '${user.status}'. Only inactive or suspended users can be reactivated.`,
      );
    }
    await this.userRepository.update(id, { status: UserStatus.ACTIVE });
    this.logger.log(`User reactivated: ${id}`);
    return this.findById(id);
  }

  /**
   * Store or update user's encrypted Jira API token.
   *
   * Per backend.md Section 8.4:
   * - Encrypted with AES-256-GCM
   * - IV + auth tag stored alongside ciphertext
   * - Decrypted only in memory when making Jira API calls
   */
  async updateJiraToken(id: string, dto: UpdateJiraTokenDto): Promise<void> {
    const user = await this.userRepository.findOne({ where: { id } });
    if (!user) {
      throw new NotFoundException(`User with ID ${id} not found`);
    }

    // Encrypt the Jira API token
    const encryptedData = this.encryptToken(
      JSON.stringify({ email: dto.jiraEmail, token: dto.jiraApiToken }),
    );

    user.jiraApiTokenEncrypted = encryptedData;
    await this.userRepository.save(user);
    this.logger.log(`Jira token updated for user: ${id}`);
  }

  /**
   * Decrypt and return the user's Jira API credentials.
   * Used internally by JiraService when making API calls.
   */
  async getDecryptedJiraToken(
    id: string,
  ): Promise<{ email: string; token: string } | null> {
    const user = await this.userRepository.findOne({
      where: { id },
      select: ['id', 'jiraApiTokenEncrypted'],
    });

    if (!user || !user.jiraApiTokenEncrypted) {
      return null;
    }

    try {
      const decrypted = this.decryptToken(user.jiraApiTokenEncrypted);
      return JSON.parse(decrypted);
    } catch (error) {
      this.logger.error(`Failed to decrypt Jira token for user ${id}`, error);
      return null;
    }
  }

  /**
   * Update the user's refresh token (used by AuthService).
   */
  async updateRefreshToken(id: string, refreshToken: string | null): Promise<void> {
    await this.userRepository.update(id, { refreshToken });
  }

  /**
   * Update password and clear mustChangePassword flag.
   */
  async updatePassword(id: string, newPassword: string): Promise<void> {
    const passwordHash = await bcrypt.hash(newPassword, this.BCRYPT_SALT_ROUNDS);
    await this.userRepository.update(id, { passwordHash, mustChangePassword: false });
    this.logger.log(`Password updated for user: ${id}`);
  }

  /**
   * Validate password against stored hash.
   */
  async validatePassword(plainPassword: string, hashedPassword: string): Promise<boolean> {
    return bcrypt.compare(plainPassword, hashedPassword);
  }

  /**
   * Admin-initiated password reset.
   * Generates a new temp password, hashes it, sets mustChangePassword = true,
   * and returns the plain-text password once so the admin can share it securely.
   */
  async adminResetPassword(id: string): Promise<{ tempPassword: string }> {
    await this.findById(id);
    const tempPassword = this.generateTempPassword();
    const passwordHash = await bcrypt.hash(tempPassword, this.BCRYPT_SALT_ROUNDS);
    await this.userRepository.update(id, { passwordHash, mustChangePassword: true });
    this.logger.log(`Admin reset password for user: ${id}`);
    return { tempPassword };
  }

  // ─── Encryption Helpers ────────────────────────────────────

  /**
   * Encrypt a string using AES-256-GCM.
   * Returns: iv:authTag:ciphertext (Base64 encoded)
   */
  private encryptToken(plainText: string): string {
    const key = Buffer.from(
      this.configService.get<string>('AES_ENCRYPTION_KEY', '0'.repeat(64)),
      'hex',
    );
    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);

    let encrypted = cipher.update(plainText, 'utf8', 'base64');
    encrypted += cipher.final('base64');

    const authTag = cipher.getAuthTag();

    // Format: iv:authTag:ciphertext (all Base64)
    return `${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted}`;
  }

  /**
   * Decrypt an AES-256-GCM encrypted string.
   */
  private decryptToken(encryptedData: string): string {
    const [ivBase64, authTagBase64, ciphertext] = encryptedData.split(':');

    const key = Buffer.from(
      this.configService.get<string>('AES_ENCRYPTION_KEY', '0'.repeat(64)),
      'hex',
    );
    const iv = Buffer.from(ivBase64, 'base64');
    const authTag = Buffer.from(authTagBase64, 'base64');

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(authTag);

    let decrypted = decipher.update(ciphertext, 'base64', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }
}

