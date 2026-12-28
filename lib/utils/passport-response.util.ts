/**
 * Passport redirects through the Node.js response API ("statusCode",
 * "setHeader" and "end"), which a Fastify reply does not have. Returns an
 * object with that API for a Fastify reply, and any other response as it is.
 *
 * It goes through the reply rather than through "reply.raw", so that the
 * "onSend" hooks run (e.g. the ones that save the session and set its cookie).
 */
export function toPassportResponse(response: any): any {
  if (!isFastifyReply(response)) {
    return response;
  }
  return {
    get statusCode() {
      return response.statusCode;
    },
    set statusCode(statusCode: number) {
      response.code(statusCode);
    },
    setHeader(name: string, value: unknown) {
      response.header(name, value);
    },
    end(body?: unknown) {
      response.send(body);
    }
  };
}

function isFastifyReply(response: any): boolean {
  return (
    typeof response?.setHeader !== 'function' &&
    typeof response?.code === 'function' &&
    typeof response?.header === 'function' &&
    typeof response?.send === 'function'
  );
}
