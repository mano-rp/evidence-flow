/**
 * worker.js
 * ---------
 * Web Worker entry point for the EvidenceFlow artifact parser workbench.
 *
 * WHY A WEB WORKER?
 * Parsing large binary files (up to 5MB as per requirements) on the main thread
 * would freeze the UI. Running inside a Worker keeps the interface fully responsive
 * while parsing happens in a background thread.
 *
 * HOW IT WORKS:
 *   1. The UI posts a message:  { type: 'PARSE', file: <File> }
 *   2. This Worker calls parseArtifact(file) from the dispatcher.
 *   3. On success, it posts back: { type: 'RESULT', payload: <ParseResult> }
 *   4. On unexpected error, it posts: { type: 'ERROR', message: <string> }
 *
 * USAGE (from the main thread):
 *   const worker = new Worker('./src/worker.js', { type: 'module' });
 *
 *   worker.postMessage({ type: 'PARSE', file: myFile });
 *
 *   worker.onmessage = (event) => {
 *     const { type, payload, message } = event.data;
 *     if (type === 'RESULT') { console.log(payload); }
 *     if (type === 'ERROR')  { console.error(message); }
 *   };
 *
 * Contract reference: Section 1 — "each running inside a Web Worker"
 */

import { parseArtifact } from './dispatcher.js';

// ---------------------------------------------------------------------------
// Message handler
// ---------------------------------------------------------------------------

/**
 * Handles incoming messages from the main UI thread.
 *
 * Expected message shape:
 *   { type: 'PARSE', file: File }
 *
 * Response message shapes:
 *   { type: 'RESULT',   payload: ParseResult }
 *   { type: 'ERROR',    message: string }
 *   { type: 'PROGRESS', message: string }   ← optional, for future progress reporting
 */
self.onmessage = async function handleWorkerMessage(event) {
  const { type, file } = event.data;

  // Guard: only handle recognised message types
  if (type !== 'PARSE') {
    self.postMessage({
      type:    'ERROR',
      message: `Worker received unknown message type: "${type}". Expected "PARSE".`,
    });
    return;
  }

  // Guard: file must be present
  if (!file || !(file instanceof File)) {
    self.postMessage({
      type:    'ERROR',
      message: 'Worker received a PARSE message without a valid File object.',
    });
    return;
  }

  // Optional progress ping — lets the UI show a "parsing..." state immediately
  self.postMessage({
    type:    'PROGRESS',
    message: `Starting parse for: ${file.name} (${file.size} bytes)`,
  });

  try {
    // --- Core dispatch — single call, everything happens inside ---
    const result = await parseArtifact(file);

    // Post the unified ParseResult back to the UI thread
    self.postMessage({
      type:    'RESULT',
      payload: result,
    });

  } catch (unexpectedError) {
    // This should never happen if all parsers handle errors gracefully,
    // but we catch here as a safety net so the Worker never silently dies.
    self.postMessage({
      type:    'ERROR',
      message: `Unhandled exception in worker during parse of "${file.name}": ${unexpectedError.message}`,
    });
  }
};
