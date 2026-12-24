import type { MethodExperience, Verse } from './method-experience';

/** One hand-written day for each method, with its verses (BSB), for the test screen and the tests. */
export interface MethodSample {
  id: string;
  title: string;
  reference: string;
  verses: Verse[];
  experience: MethodExperience;
}

export const METHOD_SAMPLES: readonly MethodSample[] = [
  {
    id: 'lectio',
    title: 'Lectio divina',
    reference: 'Psalm 62:1-2',
    verses: [
      { verse: 1, text: 'In God alone my soul finds rest; my salvation comes from Him.' },
      { verse: 2, text: 'He alone is my rock and my salvation. He is my fortress; I will never be shaken.' },
    ],
    experience: {
      method: 'lectio_divina',
      translation: 'BSB',
      phrases: [
        { text: 'In God alone', thought: 'Alone is a hard word when you have plans and backups. What would it be like to need only Him today?' },
        { text: 'my soul finds rest;', thought: 'Your soul can rest while the list is still long. Where are you tired right now?' },
        { text: 'my salvation comes from Him.', thought: 'It comes from Him. You do not have to produce it. What have you been trying to save by yourself?' },
        { text: 'He alone is my rock', thought: 'A rock does not move when you lean on it. What are you leaning on this week?' },
        { text: 'and my salvation.', thought: 'He is firm enough to stand on, and He is the one who gets you out. Which do you need today?' },
        { text: 'He is my fortress;', thought: 'A fortress is for people who are being chased. What is chasing you?' },
        { text: 'I will never be shaken.', thought: 'You may still be tired, and you may still be sad. You will not be shaken loose from Him.' },
      ],
    },
  },
  {
    id: 'poetry',
    title: 'Poetry and Psalms',
    reference: 'Psalm 30:1-12',
    verses: [
      { verse: 5, text: 'For His anger is fleeting, but His favor lasts a lifetime. Weeping may stay the night, but joy comes in the morning.' },
      { verse: 11, text: 'You turned my mourning into dancing; You peeled off my sackcloth and clothed me with joy,' },
    ],
    experience: {
      method: 'poetry_psalms',
      translation: 'BSB',
      pairs: [
        { verse: 5, night: 'Weeping may stay the night,', morning: 'but joy comes in the morning.' },
        { verse: 5, night: 'For His anger is fleeting,', morning: 'but His favor lasts a lifetime.' },
        { verse: 11, night: 'You turned my mourning', morning: 'into dancing;' },
      ],
      after: 'The same God is in both halves.',
    },
  },
  {
    id: 'narrative',
    title: 'Narrative study',
    reference: 'Daniel 6:16-23',
    verses: [
      { verse: 16, text: 'So the king gave the order, and they brought Daniel and threw him into the den of lions. The king said to Daniel, “May your God, whom you serve continually, deliver you!”' },
      { verse: 17, text: 'A stone was brought and placed over the mouth of the den, and the king sealed it with his own signet ring and with the rings of his nobles, so that nothing concerning Daniel could be changed.' },
      { verse: 18, text: 'Then the king went to his palace and spent the night fasting. No entertainment was brought before him, and sleep fled from him.' },
      { verse: 19, text: 'At the first light of dawn, the king got up and hurried to the den of lions.' },
      { verse: 20, text: 'When he reached the den, he cried out in a voice of anguish, “O Daniel, servant of the living God, has your God, whom you serve continually, been able to deliver you from the lions?”' },
      { verse: 21, text: 'Then Daniel replied, “O king, may you live forever!' },
      { verse: 22, text: 'My God sent His angel and shut the mouths of the lions. They have not hurt me, for I was found innocent in His sight, and I have done no wrong against you, O king.”' },
      { verse: 23, text: 'The king was overjoyed and gave orders to lift Daniel out of the den, and when Daniel was lifted out of the den, no wounds whatsoever were found on him, because he had trusted in his God.' },
    ],
    experience: {
      method: 'narrative_study',
      translation: 'BSB',
      beats: [
        { verse: 16, text: 'So the king gave the order, and they brought Daniel and threw him into the den of lions.' },
        { verse: 17, text: 'A stone was brought and placed over the mouth of the den,' },
        { verse: 18, text: 'Then the king went to his palace and spent the night fasting.' },
        { verse: 19, text: 'At the first light of dawn, the king got up and hurried to the den of lions.' },
        { verse: 20, text: 'When he reached the den, he cried out in a voice of anguish,' },
        { verse: 20, text: 'has your God, whom you serve continually, been able to deliver you from the lions?' },
      ],
      turn: { verse: 22, text: 'My God sent His angel and shut the mouths of the lions.' },
      meaning: 'Daniel answers from inside the den. He was safe long before morning. The king had to wait until dawn to find out.',
      question: 'What are you waiting to find out?',
    },
  },
];
