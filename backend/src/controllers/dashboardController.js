import { listDocumentsByUser } from '../repositories/documentRepository.js';
import { listConversationsByUser } from '../repositories/conversationRepository.js';
import { listQuizAttemptsByUser } from '../repositories/quizRepository.js';

export async function getDashboard(req, res) {
  const userId = req.user.id;
  const [documents, conversations, attempts] = await Promise.all([
    listDocumentsByUser(userId),
    listConversationsByUser(userId),
    listQuizAttemptsByUser(userId),
  ]);

  const readyDocuments = documents.filter((d) => d.status === 'ready').length;
  const totalPages = documents.reduce((sum, d) => sum + (Number(d.page_count) || 0), 0);
  const averageScore =
    attempts.length > 0
      ? Number(
          (
            attempts.reduce((sum, a) => sum + (Number(a.percentage) || 0), 0) /
            attempts.length
          ).toFixed(1)
        )
      : null;

  const recentActivity = [
    ...documents.slice(0, 5).map((d) => ({
      id: `doc-${d.id}`,
      type: 'document',
      title: `Uploaded "${d.title}"`,
      meta: `${d.page_count || 0} pages • ${d.status}`,
      timestamp: d.created_at,
      link: '/documents',
    })),
    ...conversations.slice(0, 5).map((c) => ({
      id: `chat-${c.id}`,
      type: 'chat',
      title: c.title,
      meta: `${c.messageCount} messages`,
      timestamp: c.updatedAt,
      link: `/chat?conversation=${c.id}`,
    })),
    ...attempts.slice(0, 5).map((a) => ({
      id: `quiz-${a.id}`,
      type: 'quiz',
      title: `Completed "${a.quizzes?.title || 'Study Quiz'}"`,
      meta: `${a.score}/${a.total_questions} (${Number(a.percentage)}%)`,
      timestamp: a.completed_at,
      link: '/quizzes',
    })),
  ]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, 8);

  res.json({
    stats: {
      totalDocuments: documents.length,
      readyDocuments,
      totalPages,
      totalConversations: conversations.length,
      quizzesAttempted: attempts.length,
      averageScore,
    },
    recentActivity,
  });
}
