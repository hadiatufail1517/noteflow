const express = require('express');
const cors = require('cors');
const authMiddleware = require('./middleware/auth');

const authController = require('./controllers/auth');
const usersController = require('./controllers/users');
const notesController = require('./controllers/notes');
const aiController = require('./controllers/ai');
const friendsController = require('./controllers/friends');
const sharesController = require('./controllers/shares');
const messagesController = require('./controllers/messages');
const notificationsController = require('./controllers/notifications');
const eventsController = require('./controllers/events');

function createApp(role = process.env.SERVICE_ROLE || 'notes') {
  const app = express();
  const calls = new Map();
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json());
  app.use((req, res, next) => {
    const start = process.hrtime.bigint();
    res.on('finish', () => {
      const key = `${req.method} ${req.route?.path || req.path} ${res.statusCode}`;
      const elapsed = Number(process.hrtime.bigint() - start) / 1e9;
      const metric = calls.get(key) || { count: 0, sum: 0, buckets: [0, 0, 0, 0] };
      metric.count += 1;
      metric.sum += elapsed;
      [0.1, 0.5, 1, 5].forEach((limit, index) => { if (elapsed <= limit) metric.buckets[index] += 1; });
      calls.set(key, metric);
      app.locals.lastRequestSeconds = elapsed;
    });
    next();
  });
  app.get('/health', (_req, res) => res.json({ status: 'OK', service: role }));
  app.get('/metrics', (_req, res) => {
    const lines = ['# HELP noteflow_http_requests_total Completed HTTP requests.', '# TYPE noteflow_http_requests_total counter'];
    for (const [key, metric] of calls) {
      const [method, route, status] = key.split(' ');
      const labels = `service="${role}",method="${method}",route="${route}",status="${status}"`;
      lines.push(`noteflow_http_requests_total{${labels}} ${metric.count}`);
      [0.1, 0.5, 1, 5].forEach((limit, index) => lines.push(`noteflow_http_request_duration_seconds_bucket{${labels},le="${limit}"} ${metric.buckets[index]}`));
      lines.push(`noteflow_http_request_duration_seconds_bucket{${labels},le="+Inf"} ${metric.count}`);
      lines.push(`noteflow_http_request_duration_seconds_sum{${labels}} ${metric.sum}`);
      lines.push(`noteflow_http_request_duration_seconds_count{${labels}} ${metric.count}`);
    }
    lines.push('# HELP noteflow_http_request_duration_seconds Request duration in seconds.', '# TYPE noteflow_http_request_duration_seconds histogram');
    lines.push('# HELP noteflow_process_resident_memory_bytes Process resident memory in bytes.', '# TYPE noteflow_process_resident_memory_bytes gauge', `noteflow_process_resident_memory_bytes{service="${role}"} ${process.memoryUsage().rss}`);
    res.type('text/plain; version=0.0.4').send(`${lines.join('\n')}\n`);
  });

  if (role === 'identity') {
    app.post('/api/auth/register', authController.register);
    app.post('/api/auth/login', authController.login);
    app.get('/api/auth/me', authMiddleware, authController.getMe);
    app.get('/api/users/check-email', authMiddleware, usersController.checkEmail);
    return app;
  }

  if (role !== 'notes') throw new Error(`Unknown SERVICE_ROLE: ${role}`);
  app.get('/api/notes', authMiddleware, notesController.getAll);
  app.get('/api/notes/shared-with-me', authMiddleware, sharesController.getSharedWithMe);
  app.get('/api/notes/:id', authMiddleware, notesController.getOne);
  app.get('/api/notes/:id/related', authMiddleware, notesController.getRelated);
  app.post('/api/notes', authMiddleware, notesController.create);
  app.put('/api/notes/:id', authMiddleware, notesController.update);
  app.delete('/api/notes/:id', authMiddleware, notesController.delete);
  app.get('/api/friends', authMiddleware, friendsController.getFriends);
  app.get('/api/friends/search', authMiddleware, friendsController.searchUsers);
  app.get('/api/friends/requests', authMiddleware, friendsController.getRequests);
  app.post('/api/friends/requests', authMiddleware, friendsController.sendRequest);
  app.post('/api/friends/requests/:id/accept', authMiddleware, friendsController.acceptRequest);
  app.post('/api/friends/requests/:id/reject', authMiddleware, friendsController.rejectRequest);
  app.delete('/api/friends/:id', authMiddleware, friendsController.removeFriend);
  app.post('/api/notes/:noteId/share', authMiddleware, sharesController.shareNote);
  app.get('/api/notes/:noteId/shares', authMiddleware, sharesController.getNoteShares);
  app.patch('/api/notes/:noteId/shares/:shareId', authMiddleware, sharesController.updateSharePermission);
  app.delete('/api/notes/:noteId/shares/:shareId', authMiddleware, sharesController.removeShare);
  app.post('/api/notes/:noteId/invitations', authMiddleware, sharesController.createInvitation);
  app.delete('/api/notes/:noteId/invitations/:invitationId', authMiddleware, sharesController.removeInvitation);
  app.get('/api/messages', authMiddleware, messagesController.getConversations);
  app.get('/api/messages/:friendId', authMiddleware, messagesController.getMessageHistory);
  app.post('/api/messages', authMiddleware, messagesController.sendMessage);
  app.delete('/api/messages/:id', authMiddleware, messagesController.deleteMessage);
  app.delete('/api/messages/conversation/:friendId', authMiddleware, messagesController.deleteConversation);
  app.get('/api/notifications', authMiddleware, notificationsController.getNotifications);
  app.post('/api/notifications/read', authMiddleware, notificationsController.readAllNotifications);
  app.get('/api/events', authMiddleware, eventsController.getAll);
  app.post('/api/events', authMiddleware, eventsController.create);
  app.delete('/api/events/:id', authMiddleware, eventsController.delete);
  app.post('/api/ai/summarize', authMiddleware, aiController.summarize);
  app.post('/api/ai/improve', authMiddleware, aiController.improve);
  app.post('/api/ai/generate-tags', authMiddleware, aiController.generateTags);
  app.post('/api/ai/extract-actions', authMiddleware, aiController.extractActions);
  app.post('/api/ai/ask-note', authMiddleware, aiController.askNote);
  app.post('/api/ai/semantic-search', authMiddleware, aiController.semanticSearch);
  app.post('/api/ai/agent-chat', authMiddleware, aiController.agentChat);
  app.get('/api/ai/daily-brief', authMiddleware, aiController.getDailyBrief);
  app.post('/api/ai/prepare-day', authMiddleware, aiController.prepareDay);
  app.get('/api/ai/knowledge-graph', authMiddleware, aiController.getKnowledgeGraph);
  app.post('/api/ai/generate-mcqs', authMiddleware, aiController.generateMCQs);
  app.post('/api/ai/generate-quiz', authMiddleware, aiController.generateQuiz);
  return app;
}

module.exports = { createApp };
