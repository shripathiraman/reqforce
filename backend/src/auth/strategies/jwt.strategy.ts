import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';

/**
 * JWT Passport Strategy
 *
 * Validates JWT access tokens extracted from the Authorization header.
 * The decoded payload is attached to `request.user`.
 *
 * JWT payload structure:
 *   { sub: userId, email, name, role, tenantId, iat, exp }
 */
export interface JwtPayload {
  sub: string;
  email: string;
  name: string;
  role: string;
  tenantId: string;
  iat: number;
  exp: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(configService: ConfigService) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('jwt.secret', 'default-secret'),
    });
  }

  /**
   * Called after JWT signature verification succeeds.
   * Returns the payload which gets attached to `request.user`.
   */
  async validate(payload: JwtPayload): Promise<JwtPayload & { id: string }> {
    return { ...payload, id: payload.sub };
  }
}
