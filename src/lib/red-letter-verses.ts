/**
 * Red letter verses: where Jesus speaks, in the Gospels, Acts and Revelation, by the
 * verse numbers of the Berean Standard Bible. A parable is his words throughout, also
 * where someone in it speaks. His words repeated later by someone else are not listed,
 * except where Paul tells how he was called. A few verses stand only in the King James Version.
 */

/** Book, then chapter, then its verses. */
const HIS_VERSES: Record<number, Record<number, string>> = {
  // Matthew
  40: {
    3: '15',
    4: '4 7 10 17 19',
    5: '3-48',
    6: '1-34',
    7: '1-27',
    8: '3-4 7 10-13 20 22 26 32',
    9: '2 4-6 9 12-13 15-17 22 24 28-30 37-38',
    10: '5-42',
    11: '4-19 21-30',
    12: '3-8 11-13 25-37 39-45 48-50',
    13: '3-9 11-33 37-52 57',
    14: '16 18 27 29 31',
    15: '3-11 13-14 16-20 24 26 28 32 34',
    16: '2-4 6 8-11 13 15 17-19 23-28',
    17: '7 9 11-12 17 20-23 25-27',
    18: '3-20 22-35',
    19: '4-6 8-9 11-12 14 17-19 21 23-24 26 28-30',
    20: '1-16 18-19 21-23 25-28 32',
    21: '2-3 13 16 19 21-22 24-25 27-40 42-44',
    22: '2-14 18-21 29-32 37-40 42-45',
    23: '2-39',
    24: '2 4-51',
    25: '1-46',
    26: '2 10-13 18 21 23-29 31-32 34 36 38-42 45-46 50 52-56 64',
    27: '11 46',
    28: '9-10 18-20',
  },
  // Mark
  41: {
    1: '15 17 25 38 41 44',
    2: '5 8-11 14 17 19-22 25-28',
    3: '3-5 23-29 33-35',
    4: '3-9 11-32 35 39-40',
    5: '8-9 19 30 34 36 39 41',
    6: '4 10-11 31 37-38 50',
    7: '6-16 18-23 27 29 34',
    8: '2-3 5 12 15 17-21 23 26-27 29 33-38',
    9: '1 12-13 16 19 21 23 25 29 31 33 35 37 39-50',
    10: '3 5-9 11-12 14-15 18-19 21 23-25 27 29-31 33-34 36 38-40 42-45 49 51-52',
    11: '2-3 14 17 22-26 29-30 33',
    12: '1-11 15-17 24-27 29-31 34-40 43-44',
    13: '2 5-37',
    14: '6-9 13-15 18 20-22 24-25 27-28 30 32 34 36-38 41-42 48-49 62',
    15: '2 34',
    16: '15-18',
  },
  // Luke
  42: {
    2: '49',
    4: '4 8 12 18-19 21 23-27 35 43',
    5: '4 10 13-14 20 22-24 27 31-32 34-39',
    6: '3-5 8-10 20-49',
    7: '9 13-14 22-28 31-35 40-48 50',
    8: '5-8 10-18 21-22 25 30 39 45-46 48 50 52 54',
    9: '3-5 13-14 18 20 22-27 41 44 48 50 55-56 58-60 62',
    10: '2-16 18-24 26 28 30-37 41-42',
    11: '2-13 17-26 28-36 39-44 46-52',
    12: '1-12 14-40 42-59',
    13: '2-9 12 15-16 18-21 24-30 32-35',
    14: '3 5 8-14 16-24 26-35',
    15: '4-32',
    16: '1-13 15-31',
    17: '1-4 6-10 14 17-37',
    18: '2-8 10-14 16-17 19-20 22 24-25 27 29-33 41-42',
    19: '5 9-10 12-27 30-31 40 42-44 46',
    20: '3-4 8-18 23-25 34-38 41-44 46-47',
    21: '3-4 6 8-36',
    22: '8 10-12 15-22 25-32 34-38 40 42 46 48 51-53 67-70',
    23: '3 28-31 34 43 46',
    24: '17 19 25-26 36 38-39 41 44 46-49',
  },
  // John
  43: {
    1: '38-39 42-43 47-48 50-51',
    2: '4 7-8 16 19',
    3: '3 5-8 10-21',
    4: '7 10 13-14 16-18 21-24 26 32 34-38 48 50',
    5: '6 8 14 17 19-47',
    6: '5 10 12 20 26-27 29 32-33 35-40 43-51 53-58 61-65 67 70',
    7: '6-8 16-19 21-24 28-29 33-34 37-38',
    8: '7 10-12 14-19 21 23-26 28-29 31-32 34-47 49-51 54-56 58',
    9: '3-5 7 35 37 39 41',
    10: '1-5 7-18 25-30 32 34-38',
    11: '4 7 9-11 14-15 23 25-26 34 39-44',
    12: '7-8 23-28 30-32 35-36 44-50',
    13: '7-8 10 12-21 26-27 31-36 38',
    14: '1-4 6-7 9-21 23-31',
    15: '1-27',
    16: '1-16 19-28 31-33',
    17: '1-26',
    18: '4-5 7-8 11 20-21 23 34 36-37',
    19: '11 26-28 30',
    20: '15-17 19 21-23 26-27 29',
    21: '5-6 10 12 15-19 22',
  },
  // Acts
  44: {
    1: '4-5 7-8',
    9: '4-6 10-12 15-16',
    18: '9-10',
    22: '7-8 10 18 21',
    23: '11',
    26: '14-18',
  },
  // Revelation
  66: {
    1: '11 17-20',
    2: '1-29',
    3: '1-22',
    16: '15',
    22: '7 12-13 16 20',
  },
};

/**
 * Someone else also speaks in these verses. The numbers say which of the verse's quotes are theirs,
 * counted from 0 in the Berean Standard Bible.
 */
const OTHERS_ALSO_SPEAK: Record<string, readonly number[]> = {
  '40:9:28': [1], '40:13:51': [1], '40:15:34': [1, 2], '40:17:25': [0], '40:17:26': [0],
  '40:19:18': [0], '40:20:21': [1], '40:20:22': [2], '40:21:16': [0], '40:21:25': [1],
  '40:21:27': [0], '40:21:31': [1], '40:22:21': [0], '40:22:42': [1], '40:26:25': [0],
  '40:27:11': [0], '41:5:9': [1, 2], '41:6:37': [1], '41:6:38': [1], '41:8:5': [1],
  '41:8:19': [1], '41:8:20': [1], '41:8:29': [2], '41:9:21': [1], '41:10:39': [0],
  '41:10:49': [1, 2], '41:10:51': [1, 2], '41:11:33': [0], '41:12:16': [1], '41:15:2': [0],
  '42:7:40': [1], '42:7:43': [0], '42:8:25': [1], '42:8:30': [1], '42:8:45': [1, 2],
  '42:9:13': [1, 2], '42:9:20': [2], '42:9:59': [1], '42:10:37': [0], '42:17:37': [0],
  '42:18:41': [1, 2], '42:20:16': [1], '42:20:24': [1], '42:22:35': [1], '42:22:38': [0],
  '42:22:67': [0], '42:22:70': [0], '42:23:3': [0], '42:24:19': [1, 2], '43:1:38': [1, 2],
  '43:1:48': [0], '43:4:17': [0], '43:8:11': [0], '43:8:19': [0], '43:8:25': [0],
  '43:8:39': [0], '43:8:41': [1, 2], '43:9:7': [1], '43:11:34': [1], '43:11:39': [1, 2],
  '43:12:28': [1], '43:13:8': [0], '43:13:36': [0], '43:18:5': [0], '43:18:7': [1],
  '43:18:37': [0], '43:20:15': [2], '43:20:16': [1, 2], '43:21:5': [1], '43:21:12': [1],
  '43:21:15': [1, 2], '43:21:16': [1, 2], '43:21:17': [1, 2, 3], '44:9:5': [0], '44:9:10': [1],
};

/** Paul tells these inside a speech of his own, so the quotation marks around it can't show which words are his Lord's. */
const RETOLD: Record<string, readonly string[]> = {
  '44:22:7': ['‘Saul, Saul, why do you persecute Me?’'],
  '44:22:8': ['‘I am Jesus of Nazareth, whom you are persecuting,’'],
  '44:22:10': ['‘Get up and go into Damascus,’', '‘There you will be told all that you have been appointed to do.’'],
  '44:22:18': ['‘Hurry! Leave Jerusalem quickly, because the people here will not accept your testimony about Me.’'],
  '44:22:21': ['‘Go! I will send you far away to the Gentiles.’'],
  '44:26:14': ['‘Saul, Saul, why do you persecute Me? It is hard for you to kick against the goads.’'],
  '44:26:15': ['‘I am Jesus, whom you are persecuting,’'],
};

const redLetterVerses = new Set<string>();
for (const [book, chapters] of Object.entries(HIS_VERSES)) {
  for (const [chapter, verses] of Object.entries(chapters)) {
    for (const span of verses.split(' ')) {
      const [first, last = first] = span.split('-').map(Number);
      for (let verse = first; verse <= last; verse += 1) redLetterVerses.add(`${book}:${chapter}:${verse}`);
    }
  }
}

export function isRedLetterVerse(bookId: number, chapter: number, verse: number): boolean {
  return redLetterVerses.has(`${bookId}:${chapter}:${verse}`);
}

export type VerseSpeakers = {
  /** Which of the verse's quotes someone else says, counted from 0. */
  others?: readonly number[];
  /** His words, where the quotation marks can't show them. */
  retold?: readonly string[];
};

/** Who speaks in a red-letter verse besides Jesus, as the Berean Standard Bible prints it. */
export function verseSpeakers(bookId: number, chapter: number, verse: number): VerseSpeakers {
  const key = `${bookId}:${chapter}:${verse}`;
  return { others: OTHERS_ALSO_SPEAK[key], retold: RETOLD[key] };
}
