// Loads Vercel BotID, an invisible bot check. It has to know which requests the
// server checks: keep this list in step with the checkBotId() calls in server.js.
// Run "npm run build:botid" after changing this file.
import { initBotId } from 'botid/client/core';

initBotId({
  protect: [{ path: '/api/subscribe', method: 'POST' }],
});
