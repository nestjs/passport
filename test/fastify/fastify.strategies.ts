import { Injectable } from '@nestjs/common';
import passport from 'passport';
import { PassportStrategy } from '../../lib/index.js';

class RedirectOrPassBase extends passport.Strategy {
  name = 'redirect-or-pass';

  constructor(_verify: Function) {
    super();
  }

  async authenticate(req: any) {
    // OAuth strategies redirect asynchronously, once the state is stored
    await Promise.resolve();
    return req.query.pass
      ? this.pass()
      : this.redirect('https://idp.example/authorize?state=1', 307);
  }
}

@Injectable()
export class RedirectOrPassStrategy extends PassportStrategy(
  RedirectOrPassBase
) {
  validate() {
    return null;
  }
}

class HeaderBase extends passport.Strategy {
  name = 'header';

  constructor(private readonly verify: Function) {
    super();
  }

  authenticate(req: any) {
    this.verify(req.headers['x-user'], (err: any, user: any) =>
      err ? this.error(err) : user ? this.success(user) : this.fail(401)
    );
  }
}

@Injectable()
export class HeaderStrategy extends PassportStrategy(HeaderBase) {
  validate(id?: string) {
    return id ? { id } : null;
  }
}
