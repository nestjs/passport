import {
  Controller,
  ExecutionContext,
  Get,
  Injectable,
  Module,
  Post,
  Req,
  UseGuards
} from '@nestjs/common';
import fastifyPassport from '@fastify/passport';
import { AuthGuard, PassportSerializer } from '../../lib/index.js';
import {
  HeaderStrategy,
  RedirectOrPassStrategy
} from './fastify.strategies.js';

@Injectable()
export class LogInGuard extends AuthGuard('header') {
  async canActivate(context: ExecutionContext) {
    await super.canActivate(context);
    await super.logIn(context.switchToHttp().getRequest());
    return true;
  }
}

@Injectable()
export class SessionSerializer extends PassportSerializer {
  getPassportInstance() {
    return fastifyPassport;
  }

  serializeUser(user: any, done: Function) {
    if (user.id === 'unserializable') {
      return done(new Error('Cannot serialize'));
    }
    done(null, user.id);
  }

  async deserializeUser(id: any, done: Function) {
    if (id === 'broken') {
      throw new Error('Cannot deserialize');
    }
    done(null, id === 'deleted' ? false : { id });
  }
}

@Controller()
export class FastifyController {
  static redirectHandlerCalls = 0;

  @UseGuards(AuthGuard('redirect-or-pass'))
  @Get('redirect')
  redirect(@Req() req: any) {
    FastifyController.redirectHandlerCalls++;
    return { user: req.user ?? null };
  }

  @UseGuards(LogInGuard)
  @Post('login')
  login(@Req() req: any) {
    return req.user;
  }

  @Get('me')
  me(@Req() req: any) {
    return { user: req.user ?? null, authenticated: req.isAuthenticated() };
  }

  @Post('logout')
  async logout(@Req() req: any) {
    await req.logOut();
    return {};
  }
}

@Module({
  controllers: [FastifyController],
  providers: [RedirectOrPassStrategy, HeaderStrategy]
})
export class FastifyAppModule {}

@Module({
  imports: [FastifyAppModule],
  providers: [SessionSerializer]
})
export class FastifySessionModule {}
