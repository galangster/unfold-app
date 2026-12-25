import type { AmbientTrackId } from './ambient-audio-catalog';

/**
 * How loud each song is, twice a second, from 0 to z, each against its own
 * quiet and its own loud. Measured from the files in assets/audio/piano with
 * ffmpeg: a new song needs a row of its own.
 */
const LOUDNESS: Record<AmbientTrackId, string> = {
  'a-lifetime-spent-with-you': 'chnstqpruwwxxwspljikqtrmgb89elruvtqnkfbabbdhkjijkkiedeggec98agouwvsnmruupic63103ckoppnnotxzzzzzywurnf98996313565468behihc87beebaejjhgilorsspnnonkhc99bcba8632110025641001358bb968dimoqqrrrqomlmmmmlmmmlmorrrrrqqsvxyyxvvuuvvvvvwvutrpmhb610000028fjlnprsvyzzzyxusssspmjigd95468769gmqrqpnllmoomllmmmlkihhkmoprtttssuxzzzywvutrqrsrqrqpprtvvvutsqpooonnmlljhebaaaa742111479975458bdfggd8311000000000000000',
  'river-thread': '0000038gpvyyvsoligdb863105goqqpnkiknppnidbeiqwywtqnjfb731136agpvwusqooonnlhc999dnvyxvuttrpligghhhmtvurpqrssrpnljjmquwwuuvwxxwurnjebaepwwtpnljijmnkf9300026dnvyyxxyxxxyywvuuvvvwwvvwwusttqllrvxyyzyxxyyxwwvtsstuuvxxvtstsrsspjhkptvxyzyyzzzzzzywvwxwvwwvttvvurrrlc6547fnqlb766776568889988996558dffeefghikotxxvuuwxyyxxwwxyyxwvurqqqpmkjd510005gmmhda8522599620139lrog97653100000003dpvurmjjlliea631000',
  'tideglass-drift': '00000026995116elqssqmmprqnmoqstsrrqoljgdb84104cjmprssrqpnkgc98ckruvtrrrrrqpomlkigdb86bjpqruwyzzyyxwvuvvvvutsqnkiiikmnonmllmnnmkkllljhfddfkortuvwwwvuuttuuutttspmjjouxzyxvuuuuspnnrtusrqnjfddgjkjhghijknqrrqqqponmmmnoqtuusrpnnnoppppqrrrqomnpqqrsttsssstuwxyxwutsrrponoprsssssqnmoqrstutsssqnid62000000001100133200000002698766557cglswyxwxyzzzzzzzzzzzzzyxxyzzzzzzzzyxwvvtspnkhfdb8779aaaacccbbfhhfedcbbbcca6248cfjnpqswyyyyxvuspopqrrqqsvxxxxxwvutssssrqpnljihfca974100000',
  'alpine-serenity': '000003clqtuwxxwuttsplga8fnrsvyzywrlifb623dowzzxvqljiginstpjgea66ciklkid61000015cjpstrrttromnolhedegkptvvuspnlkkklmnonoqstrpnnnmkfa658bccb85238deb9adhlpssrolifgjlnnlhfgijihhjmoopsuusppppmjhiijkmnnmmoooosvwwvtqoprtuutqnkhilpsttsqonnptwwurommortutrqopqtvwwvtpljjlmlhd96310000004htyzzywtstvwvtqnoswyxxxwwwyzzxuuvyzzzyxxxxxwutvxwuqpqsrpomllkheb999adhkmmnooppmheglpqpnmkifdb974100000000',
  'daylight-sequence': '000000258abba74347acca75446788ab94100029jpoibaejmmptuqhceinprsqmd549gklnpqngbdjnpqrrpmjiijlqtspnmmnrtutsrqqqqponorrme73103blqrple65cjpuwumechlnorssnhfgjlosvuqmlnonorutpljjlosvyyxtoosvwwwwvwwwwwvurnf620004eouxxwwwwxxwutuvvvvvvwxxxwxyzzzzzzyyyyzzzwqh8311245567754567bgmrrmc8htxvqmhc865324blrtsstuvuttttttuwwwwvvvtttvwwwwvvvvwvvwvspoljjloonnoqstuvxyxtqomgabkssla2000000000',
  'morning-light-blooms': '00003dpvvrnkknqqmhcadkonlkmopng7128iopppppoonljhhknomic8421014blstsqqqtuurolkloqrrrqqrrpmjjnqssssrrstrpopqstspmmpsuurompuyzywvvvvvtrponoqrstuvvvusrqsttstuwwvusqoooqrrokhgd9416grxzxtqqtvwxwwvwxyyyxxxwvvuvvwwwuttstuvutsstvwvtqppqrrrqpquxyyywvvwwvtrrtwyzyxwwwxxwwvvxyzyxxyyyzzxwvvusrpoonnopoi9348984200001367620000005gorrtvxyzzzyxwwyzzzzyxwtssrqqrsqmjhgilmlkjilnmlnokiknmlmomhcbcda51000000000',
  'galactic-drift': '0000000000014bggd952000148bba7420000138ehgda87679bdgiigeb9631127cfedddb8657adeeca76678889bbbcdefecb999a98531000015dlooljijmnmmmmlkjiijkklmmmnopooooonmnnmmmmmlllllnprsssrqponnopqqpnlllkkkkjjkkkklmnonmllmmllmnnnnoprrrrrsssrrsssssstsrqqqqppppooqqqponoppqqqqqrsrqpoppppqrssssrrqqqrrssrrqqppppppoprsssrrrrrrsssttttttuuvwwwwvvwwvvvvvvuuuuvvvvuvvwyzzzzywvuuuvvvvvuuvwxxxyzyyzzzzywsojd61005fpuvrld8545bmvyyxussrqpqqtwyzzxwvvspnnruvtpkf8200000000',
  'static-harmony': '00000018jtwwvurle965579cefimomhdcdc83029jqttrnieb8631039glonjfc95101468adglpstutromlkihghhjkkjhfc84359fjlkjjihda9acfhjmquwwvrld7431004eqwyzzzywutttttuwxwvutrnheddcbdilljgginqrqpollqwzzyuqonomjgefmtyzzzzzzyxvtqopstuuutsqomljiigdcgklkjjie8569cegjlljfb853100027gnqrqqqrtwyywsqqrrplfa99abddccfijgcaba9cjnpqsuuqkc87767clswxyyyxwwvtsuwyyxtqomhb63149dfhiigeefea4129hklmoqpnkiihfcaabeimoqqqrrstvwwwxyxwwxvrnkjhfda6215djnpqqqqrrpoooopruxzywsojgeb51000000000',
  'silent-warmth': '47epvvqlhehosngjrvtollpuxxtoquwtojgfkruvvxywrpopsxxupotvvsqnmotxxwvxxwsomnswxuonswvrmjhd96310000000015adhpwyyxvuvxyxvvxyyvtrqruutrrvyyxusqrtvutuwxwtrqpruvwwxyxvtsstuvvtsuvurnjfcccb73347abbbca6438mvyxutsvyzyvtttrmiea6311256524bhie84100000000',
};

const read = new Map<AmbientTrackId, readonly number[]>();

/** How loud a song is all the way through, 0 to 1, two readings a second. */
export function loudnessOf(id: AmbientTrackId): readonly number[] {
  const known = read.get(id);
  if (known) return known;
  const all = Array.from(LOUDNESS[id], (mark) => parseInt(mark, 36) / 35);
  read.set(id, all);
  return all;
}

/** The shape of a whole song in this many parts, each as loud as that part is on the whole. */
export function songShape(id: AmbientTrackId, parts: number): number[] {
  const all = loudnessOf(id);
  return Array.from({ length: parts }, (_, i) => {
    const part = all.slice(Math.floor((i * all.length) / parts), Math.max(Math.floor(((i + 1) * all.length) / parts), Math.floor((i * all.length) / parts) + 1));
    return part.reduce((sum, one) => sum + one, 0) / part.length;
  });
}

/** How loud a song is around this second, over a slow breath of it, so what follows it never twitches. */
export const loudAround = (readings: readonly number[], second: number) => {
  'worklet';
  const at = second * 2 - 0.5;
  let sum = 0;
  let says = 0;
  for (let i = Math.max(0, Math.ceil(at - 4)); i <= Math.min(readings.length - 1, at + 4); i++) {
    const near = 1 - ((i - at) / 4) ** 2;
    sum += readings[i] * near * near;
    says += near * near;
  }
  return says > 0 ? sum / says : 0;
};
