import fastifyCookie from '@fastify/cookie';
import fastifyPassport from '@fastify/passport';
import fastifySession from '@fastify/session';
import {
  FastifyAdapter,
  NestFastifyApplication
} from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../with-register/app.module.js';
import {
  FastifyAppModule,
  FastifyController,
  FastifySessionModule
} from './fastify.module.js';

async function createApp(
  module: any,
  setUp?: (app: NestFastifyApplication) => Promise<unknown>
) {
  const modRef = await Test.createTestingModule({
    imports: [module]
  }).compile();
  const app = modRef.createNestApplication<NestFastifyApplication>(
    new FastifyAdapter(),
    { logger: false }
  );
  await setUp?.(app);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}

describe('Fastify without "@fastify/passport"', () => {
  let app: NestFastifyApplication;
  let redirectApp: NestFastifyApplication;

  beforeAll(async () => {
    app = await createApp(AppModule);
    redirectApp = await createApp(FastifyAppModule, async (instance) =>
      instance
        .getHttpAdapter()
        .getInstance()
        .addHook('onSend', async (_req, reply) => {
          await new Promise((resolve) => setTimeout(resolve, 20));
          reply.header('x-on-send', 'called');
        })
    );
  });

  it('should log in with the local strategy and authenticate the jwt', async () => {
    const login = await app.inject({
      method: 'POST',
      url: '/login',
      payload: { username: 'test1', password: 'test' }
    });
    expect(login.statusCode).toBe(201);

    const response = await app.inject({
      url: '/private',
      headers: { authorization: `Bearer ${login.json().token}` }
    });
    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ message: 'Hello secure world!' });
  });

  it('should return a 401 for an invalid jwt', async () => {
    const response = await app.inject({
      url: '/private',
      headers: { authorization: 'Bearer not-a-jwt' }
    });
    expect(response.statusCode).toBe(401);
  });

  it('should send the redirect of a strategy, and not call the handler', async () => {
    FastifyController.redirectHandlerCalls = 0;
    const response = await redirectApp.inject({ url: '/redirect' });

    expect(response.statusCode).toBe(307);
    expect(response.headers.location).toBe(
      'https://idp.example/authorize?state=1'
    );
    expect(response.headers['x-on-send']).toBe('called');
    expect(response.body).toBe('');
    // The handler would run after the response, if the guard let it through
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(FastifyController.redirectHandlerCalls).toBe(0);
  });

  it('should call the handler when a strategy passes', async () => {
    const response = await redirectApp.inject({ url: '/redirect?pass=1' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ user: null });
  });

  afterAll(() => Promise.all([app.close(), redirectApp.close()]));
});

describe('Fastify with the sessions of "@fastify/passport"', () => {
  let app: NestFastifyApplication;

  beforeAll(async () => {
    app = await createApp(FastifySessionModule, async (instance) => {
      await instance.register(fastifyCookie);
      await instance.register(fastifySession, {
        secret: 'a secret with at least 32 characters',
        cookie: { secure: false }
      });
      await instance.register(fastifyPassport.initialize());
      await instance.register(fastifyPassport.secureSession());
    });
  });

  async function logIn(id: string) {
    const response = await app.inject({
      method: 'POST',
      url: '/login',
      headers: { 'x-user': id }
    });
    const [cookie] = response.cookies;
    return { response, cookies: cookie && { [cookie.name]: cookie.value } };
  }

  it('should keep the user logged in until they log out', async () => {
    const { response, cookies } = await logIn('user-1');
    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({ id: 'user-1' });

    const me = await app.inject({ url: '/me', cookies });
    expect(me.json()).toEqual({ user: { id: 'user-1' }, authenticated: true });

    await app.inject({ method: 'POST', url: '/logout', cookies });
    const afterLogout = await app.inject({ url: '/me', cookies });
    expect(afterLogout.json()).toEqual({ user: null, authenticated: false });
  });

  it('should not log in a user the strategy rejects', async () => {
    const response = await app.inject({ method: 'POST', url: '/login' });
    expect(response.statusCode).toBe(401);
  });

  it('should fail the request when the user cannot be serialized', async () => {
    const { response } = await logIn('unserializable');
    expect(response.statusCode).toBe(500);
  });

  it('should not authenticate a user that no longer exists', async () => {
    const { cookies } = await logIn('deleted');
    const me = await app.inject({ url: '/me', cookies });
    expect(me.json()).toEqual({ user: null, authenticated: false });
  });

  it('should fail the request when the serializer throws', async () => {
    const { cookies } = await logIn('broken');
    const me = await app.inject({ url: '/me', cookies });
    expect(me.statusCode).toBe(500);
  });

  afterAll(() => app.close());
});
