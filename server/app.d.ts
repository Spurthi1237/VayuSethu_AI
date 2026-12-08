import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Express } from 'express';

export const app: ((
  req: IncomingMessage,
  res: ServerResponse,
  next?: (err?: unknown) => void
) => void) &
  Express;
