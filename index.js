import Fastify from 'fastify';
import multipart from '@fastify/multipart';
import staticPlugin from '@fastify/static';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';

const fastify = Fastify({ logger: true });
fastify.register(multipart);

// Serve frontend
fastify.register(staticPlugin, {
  root: path.join(process.cwd(), 'public'),
  prefix: '/', // index.html at /
});

const VIDEO_DIR = './videos';
fs.mkdirSync(VIDEO_DIR, { recursive: true });

/**
 * Create a new recording session
 */
fastify.post('/api/session/create', async () => {
  const sessionId = uuidv4();
  const sessionPath = path.join(VIDEO_DIR, sessionId);
  fs.mkdirSync(sessionPath, { recursive: true });

  return { sessionId };
});

/**
 * Upload a chunk
 */
fastify.post('/api/session/:id/chunk', async (req, reply) => {
  const { id } = req.params;
  const sessionPath = path.join(VIDEO_DIR, id);

  if (!fs.existsSync(sessionPath)) {
    return reply.code(404).send({ error: 'Invalid session' });
  }

  const parts = req.parts();
  let chunkIndex = null;

  for await (const part of parts) {
    if (part.type === 'field' && part.fieldname === 'chunkIndex') {
      chunkIndex = part.value;
    }

    if (part.type === 'file') {
      const finalFile = path.join(sessionPath, 'video.webm');
      const writeStream = fs.createWriteStream(finalFile, { flags: 'a' });
      await part.file.pipe(writeStream);
    }
  }

  return { ok: true, chunkIndex };
});

/**
 * Finalize recording
 */
fastify.post('/api/session/:id/finalize', async (req, reply) => {
  const { id } = req.params;
  const sessionPath = path.join(VIDEO_DIR, id);

  if (!fs.existsSync(sessionPath)) {
    return reply.code(404).send({ error: 'Invalid session' });
  }

  return { status: 'complete', videoPath: `/videos/${id}/video.webm` };
});

/**
 * Serve recorded videos
 */
fastify.get('/videos/:id/video.webm', async (req, reply) => {
  const file = path.join(VIDEO_DIR, req.params.id, 'video.webm');
  return reply.send(fs.createReadStream(file));
});

fastify.listen({ port: 3000, host: '0.0.0.0' });
