import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-local';
import { UsersService } from '../../users/users.service';
import { UserStatus } from '../../users/entities/user.entity';

/**
 * Local Passport Strategy
 *
 * Validates email/password credentials during login.
 * Future: SSO strategy can plug in alongside this.
 */
@Injectable()
export class LocalStrategy extends PassportStrategy(Strategy) {
  constructor(private readonly usersService: UsersService) {
    super({
      usernameField: 'email',
      passwordField: 'password',
    });
  }

  /**
   * Validate user credentials.
   * Called automatically by Passport when using AuthGuard('local').
   */
  async validate(email: string, password: string): Promise<any> {
    const user = await this.usersService.findByEmail(email);

    if (!user) {
      throw new UnauthorizedException('Invalid email or password');
    }

    if (user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException(
        user.status === UserStatus.PENDING
          ? 'Account is pending approval'
          : user.status === UserStatus.SUSPENDED
            ? 'Account has been suspended'
            : 'Account is deactivated',
      );
    }

    const isPasswordValid = await this.usersService.validatePassword(
      password,
      user.passwordHash,
    );

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    // Return user without sensitive fields
    const { passwordHash, jiraApiTokenEncrypted, refreshToken, ...result } = user;
    return result;
  }
}
