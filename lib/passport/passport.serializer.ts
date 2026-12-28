import passport from 'passport';

/**
 * @publicApi
 */
export abstract class PassportSerializer {
  abstract serializeUser(user: any, done: Function): any;
  abstract deserializeUser(payload: any, done: Function): any;

  constructor() {
    const passportInstance = this.getPassportInstance();
    if (typeof passportInstance.registerUserSerializer === 'function') {
      // "@fastify/passport", whose serializers return a promise
      passportInstance.registerUserSerializer((user: any) =>
        promisify((done) => this.serializeUser(user, done))
      );
      passportInstance.registerUserDeserializer((payload: any) =>
        promisify((done) => this.deserializeUser(payload, done))
      );
      return;
    }
    passportInstance.serializeUser((user, done) =>
      this.serializeUser(user, done)
    );
    passportInstance.deserializeUser((payload, done) =>
      this.deserializeUser(payload, done)
    );
  }

  /**
   * Returns the instance to register the serializer with. Override it to
   * return the one of "@fastify/passport" for sessions on Fastify.
   */
  getPassportInstance(): any {
    return passport;
  }
}

function promisify(
  fn: (done: (err: any, result?: any) => void) => any
): Promise<any> {
  return new Promise((resolve, reject) => {
    const returned = fn((err, result) => (err ? reject(err) : resolve(result)));
    // An async method that throws would otherwise never settle the promise
    if (typeof returned?.then === 'function') {
      returned.then(undefined, reject);
    }
  });
}
