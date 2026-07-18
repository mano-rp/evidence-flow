import { parseArtifact } from './dispatcher.js';

self.onmessage = async function handleWorkerMessage(event) {
  const { type, file } = event.data;

  if (type !== 'PARSE') {
    self.postMessage({
      type:    'ERROR',
      message: `Worker received unknown message type: "${type}". Expected "PARSE".`,
    });
    return;
  }

  if (!file || !(file instanceof File)) {
    self.postMessage({
      type:    'ERROR',
      message: 'Worker received a PARSE message without a valid File object.',
    });
    return;
  }

  self.postMessage({
    type:    'PROGRESS',
    message: `Starting parse for: ${file.name} (${file.size} bytes)`,
  });

  try {
    const result = await parseArtifact(file);
    self.postMessage({
      type:    'RESULT',
      payload: result,
    });
  } catch (unexpectedError) {
    self.postMessage({
      type:    'ERROR',
      message: `Unhandled exception in worker during parse of "${file.name}": ${unexpectedError.message}`,
    });
  }
};

