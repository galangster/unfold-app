/**
 * Reminders for a reader who finished the first reading and has no Premium.
 *
 * No series is waiting for them, so each day names one short passage and opens
 * it. The paused lines would say "Renew Premium" to someone who never had it.
 * A line says what is on the page, never what the reader will feel.
 */
export interface PassageReminder {
  title: string;
  body: string;
  bookId: number;
  chapter: number;
  verse: number;
}

export const PASSAGE_REMINDERS: readonly PassageReminder[] = [
  { title: 'Psalm 23', body: 'Six short verses about being led, fed and kept.', bookId: 19, chapter: 23, verse: 1 },
  { title: 'Psalm 121', body: 'Eight verses for anyone looking around for help.', bookId: 19, chapter: 121, verse: 1 },
  { title: 'Psalm 46', body: 'For the days when the ground will not hold still.', bookId: 19, chapter: 46, verse: 1 },
  { title: 'Psalm 139', body: 'You are already known. Read it slowly, as a prayer.', bookId: 19, chapter: 139, verse: 1 },
  { title: 'Psalm 27', body: 'David asks God for one thing. See what it is.', bookId: 19, chapter: 27, verse: 1 },
  { title: 'Psalm 42', body: 'A thirsty deer, and someone talking to their own soul.', bookId: 19, chapter: 42, verse: 1 },
  { title: 'Psalm 131', body: 'Three verses about a quiet heart.', bookId: 19, chapter: 131, verse: 1 },
  { title: 'Psalm 13', body: 'It opens with “How long?” and ends in a song.', bookId: 19, chapter: 13, verse: 1 },
  { title: 'Psalm 103', body: 'A list of what David does not want to forget.', bookId: 19, chapter: 103, verse: 1 },
  { title: 'Isaiah 43:1-3', body: 'God says do not fear, then says why.', bookId: 23, chapter: 43, verse: 1 },
  { title: 'Isaiah 40:28-31', body: 'Strength for people who have run out of it.', bookId: 23, chapter: 40, verse: 28 },
  { title: 'Lamentations 3:22-26', body: 'Hope, from one of the saddest books in the Bible.', bookId: 25, chapter: 3, verse: 22 },
  { title: '1 Kings 19:1-8', body: 'Elijah wants to give up. An angel brings him food.', bookId: 11, chapter: 19, verse: 1 },
  { title: 'Exodus 14:10-14', body: 'The sea ahead, an army behind, and one promise.', bookId: 2, chapter: 14, verse: 10 },
  { title: 'Ruth 1:16-18', body: 'Ruth is told to go home. Read what she says instead.', bookId: 8, chapter: 1, verse: 16 },
  { title: 'Micah 6:8', body: 'One verse on what God asks for. It has three parts.', bookId: 33, chapter: 6, verse: 8 },
  { title: 'Matthew 6:25-34', body: 'Jesus on worry, with birds and wildflowers.', bookId: 40, chapter: 6, verse: 25 },
  { title: 'Matthew 11:28-30', body: 'Three verses for people who are worn out.', bookId: 40, chapter: 11, verse: 28 },
  { title: 'Mark 4:35-41', body: 'A storm, a boat, and a question at the end.', bookId: 41, chapter: 4, verse: 35 },
  { title: 'Mark 10:46-52', body: 'A blind man is told to be quiet. He shouts louder.', bookId: 41, chapter: 10, verse: 46 },
  { title: 'Luke 10:38-42', body: 'Two sisters, one guest, and a lot to get done.', bookId: 42, chapter: 10, verse: 38 },
  { title: 'Luke 15:11-24', body: 'A son practices his apology. His father runs.', bookId: 42, chapter: 15, verse: 11 },
  { title: 'John 15:1-8', body: 'Jesus talks about a vine, and about staying.', bookId: 43, chapter: 15, verse: 1 },
  { title: 'John 21:1-14', body: 'An empty net, a fire on the beach, and a meal with Jesus.', bookId: 43, chapter: 21, verse: 1 },
  { title: 'Romans 8:31-39', body: 'Paul lists what cannot come between you and God’s love.', bookId: 45, chapter: 8, verse: 31 },
  { title: '1 Corinthians 13', body: 'The chapter on love is not only for weddings.', bookId: 46, chapter: 13, verse: 1 },
  { title: '2 Corinthians 12:7-10', body: 'Paul asks three times. The answer is grace.', bookId: 47, chapter: 12, verse: 7 },
  { title: 'Philippians 4:4-9', body: 'Words about peace, written by a prisoner.', bookId: 50, chapter: 4, verse: 4 },
  { title: 'Colossians 3:12-15', body: 'What to put on: compassion, kindness, and love over it all.', bookId: 51, chapter: 3, verse: 12 },
  { title: 'Hebrews 4:14-16', body: 'Three verses on why you can come to God as you are.', bookId: 58, chapter: 4, verse: 14 },
];
