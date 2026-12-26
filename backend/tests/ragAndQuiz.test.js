import test from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import {
  buildSourcesFromChunks,
  DEFAULT_SIMILARITY_THRESHOLD,
  filterRelevantChunks,
  gradeQuizSubmission,
  isPureAbstentionAnswer,
} from '../src/services/ragService.js';
import { formatChunksForPrompt } from '../src/services/geminiService.js';

test('buildSourcesFromChunks deduplicates by document and page and ranks by similarity', () => {
  const sources = buildSourcesFromChunks([
    {
      document_id: 'doc-1',
      document_title: 'Operating Systems',
      file_name: 'os.pdf',
      page_number: 12,
      content: 'Lower similarity chunk on page 12.',
      similarity: 0.62,
    },
    {
      document_id: 'doc-1',
      document_title: 'Operating Systems',
      file_name: 'os.pdf',
      page_number: 12,
      content: 'Higher similarity chunk on page 12 explaining virtual memory paging.',
      similarity: 0.89,
    },
    {
      document_id: 'doc-2',
      document_title: 'Computer Networks',
      file_name: 'net.pdf',
      page_number: 4,
      content: 'TCP congestion control uses slow start and AIMD.',
      similarity: 0.77,
    },
  ]);

  assert.equal(sources.length, 2);
  assert.equal(sources[0].documentTitle, 'Operating Systems');
  assert.equal(sources[0].pageNumber, 12);
  assert.equal(sources[0].similarity, 0.89);
  assert.match(sources[0].snippet, /virtual memory paging/);
  assert.equal(sources[1].documentTitle, 'Computer Networks');
  assert.equal(sources[1].pageNumber, 4);
});

test('formatChunksForPrompt includes document titles and page numbers', () => {
  const formatted = formatChunksForPrompt([
    {
      document_title: 'Linear Algebra',
      page_number: 7,
      similarity: 0.85,
      content: 'An eigenvector is scaled by its eigenvalue.',
    },
  ]);

  assert.match(formatted, /Document: "Linear Algebra"/);
  assert.match(formatted, /Page 7/);
  assert.match(formatted, /eigenvector/);

  assert.equal(formatChunksForPrompt([]), 'NO MATCHING EXCERPTS FOUND.');
});

test('gradeQuizSubmission calculates scores, percentages, and explanations accurately', () => {
  const questions = [
    {
      id: 1,
      question: 'What is the time complexity of binary search?',
      options: ['O(n)', 'O(log n)', 'O(n^2)', 'O(1)'],
      correctIndex: 1,
      explanation: 'Binary search halves the search space on every step (p. 3).',
      sourcePage: 3,
    },
    {
      id: 2,
      question: 'Which traversal uses a queue?',
      options: ['DFS', 'BFS', 'Postorder', 'Inorder'],
      correctIndex: 1,
      explanation: 'Breadth-First Search uses a FIFO queue (p. 8).',
      sourcePage: 8,
    },
    {
      id: 3,
      question: 'Which structure follows LIFO?',
      options: ['Queue', 'Heap', 'Stack', 'Graph'],
      correctIndex: 2,
      explanation: 'Stacks are Last-In First-Out (p. 2).',
      sourcePage: 2,
    },
    {
      id: 4,
      question: 'What is a hash collision?',
      options: [
        'Two keys mapping to the same bucket',
        'Deleting an array',
        'Overflowing a stack',
        'Sorting an empty list',
      ],
      correctIndex: 0,
      explanation: 'Collisions occur when distinct keys share a hash slot (p. 11).',
      sourcePage: 11,
    },
    {
      id: 5,
      question: 'Which sort is stable by default?',
      options: ['Quick sort', 'Heap sort', 'Merge sort', 'Selection sort'],
      correctIndex: 2,
      explanation: 'Merge sort preserves relative order of equal elements (p. 15).',
      sourcePage: 15,
    },
  ];

  const graded = gradeQuizSubmission(questions, [
    { questionId: 1, selectedIndex: 1 }, // correct
    { questionId: 2, selectedIndex: 0 }, // wrong
    { questionId: 3, selectedIndex: 2 }, // correct
    { questionId: 4, selectedIndex: 0 }, // correct
    { questionId: 5, selectedIndex: null }, // unanswered
  ]);

  assert.equal(graded.score, 3);
  assert.equal(graded.totalQuestions, 5);
  assert.equal(graded.percentage, 60);
  assert.equal(graded.results[0].isCorrect, true);
  assert.equal(graded.results[1].isCorrect, false);
  assert.equal(graded.results[4].selectedIndex, null);
  assert.equal(graded.results[4].isCorrect, false);
  assert.equal(graded.results[2].sourcePage, 2);
});

test('calibrated similarity threshold excludes low-relevance noise from chunks and sources', () => {
  assert.equal(DEFAULT_SIMILARITY_THRESHOLD, 0.62);
  assert.equal(env.ragSimilarityThreshold, 0.62);

  const mixedChunks = [
    {
      document_id: 'doc-1',
      document_title: 'Distributed Systems & Compiler Notes',
      file_name: 'ds.pdf',
      page_number: 1,
      content: 'Typical Raft election timeouts are configured between 150ms and 300ms.',
      similarity: 0.727,
    },
    {
      document_id: 'doc-1',
      document_title: 'Distributed Systems & Compiler Notes',
      file_name: 'ds.pdf',
      page_number: 2,
      content: 'pgvector HNSW uses vector_cosine_ops.',
      similarity: 0.527,
    },
    {
      document_id: 'doc-1',
      document_title: 'Distributed Systems & Compiler Notes',
      file_name: 'ds.pdf',
      page_number: 3,
      content: 'SSA phi functions merge branches.',
      similarity: 0.493,
    },
  ];

  const relevantOnly = filterRelevantChunks(mixedChunks, DEFAULT_SIMILARITY_THRESHOLD);
  assert.equal(relevantOnly.length, 1);
  assert.equal(relevantOnly[0].page_number, 1);

  // Only high-relevance sources remain when threshold is enforced
  const filteredSources = buildSourcesFromChunks(mixedChunks, DEFAULT_SIMILARITY_THRESHOLD);
  assert.equal(filteredSources.length, 1);
  assert.equal(filteredSources[0].documentTitle, 'Distributed Systems & Compiler Notes');
  assert.equal(filteredSources[0].pageNumber, 1);
  assert.equal(filteredSources[0].similarity, 0.727);

  // When all chunks are below threshold (e.g. unrelated baking question), sources must be empty
  const unrelatedChunks = mixedChunks.map((c) => ({ ...c, similarity: Math.min(c.similarity, 0.49) }));
  assert.deepEqual(filterRelevantChunks(unrelatedChunks, DEFAULT_SIMILARITY_THRESHOLD), []);
  assert.deepEqual(buildSourcesFromChunks(unrelatedChunks, DEFAULT_SIMILARITY_THRESHOLD), []);
});

test('isPureAbstentionAnswer identifies pure abstentions without stripping partially grounded cited answers', () => {
  assert.equal(
    isPureAbstentionAnswer(
      'Your uploaded study materials do not contain enough relevant information across your uploaded study materials to answer this question.'
    ),
    true
  );
  assert.equal(
    isPureAbstentionAnswer(
      'Your uploaded study materials do not contain enough information to answer this question. You might need to upload a document covering baking.'
    ),
    true
  );
  assert.equal(
    isPureAbstentionAnswer(
      'Raft elects leaders using randomized timeouts [Distributed Systems & Compiler Notes, p. 1]. Your uploaded study materials do not contain enough information about Multi-Paxos prepare messages.'
    ),
    false
  );
});
