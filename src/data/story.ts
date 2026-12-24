import type { StoryGenre, StoryInput, StoryLength } from '../types';

export const GENRE_LABELS: Record<StoryGenre, string> = {
  masalsi: 'Masalsı',
  gizem: 'Gizem',
  tarihi: 'Tarihi Kurgu',
  bilimkurgu: 'Bilim Kurgu',
  cocuk: 'Çocuk Hikâyesi',
};

export const GENRE_DESCRIPTIONS: Record<StoryGenre, string> = {
  masalsi: 'Büyülü, şiirsel, "bir varmış bir yokmuş" tadında',
  gizem: 'Gerilimli, ipuçlu, sürpriz sonlu',
  tarihi: 'Döneme sadık, atmosferik ve gerçekçi',
  bilimkurgu: 'Gelecek, teknoloji ve büyük sorular',
  cocuk: 'Sıcak, eğlenceli ve öğretici',
};

export const LENGTH_LABELS: Record<StoryLength, string> = {
  kisa: 'Kısa',
  orta: 'Orta',
  uzun: 'Uzun',
};

export const EMPTY_STORY_INPUT: StoryInput = {
  characters: '',
  place: '',
  time: '',
  plot: '',
  genre: 'masalsi',
  length: 'orta',
};

export const STORY_SAMPLES: Omit<StoryInput, 'length'>[] = [
  {
    characters: 'Meraklı bir saat tamircisi ve konuşan bir karga',
    place: 'Sisli bir kasabadaki terk edilmiş tren istasyonu',
    time: "1920'lerin sonbaharı",
    plot: 'Durmuş olan dev saatin gece yarısı geri geri çalışmaya başlaması',
    genre: 'gizem',
  },
  {
    characters: 'Yıldızları toplayan küçük bir kız ve yaşlı bir deniz feneri bekçisi',
    place: 'Karadeniz kıyısında rüzgârlı bir kayalık',
    time: 'Kışın en uzun gecesi',
    plot: 'Gökyüzünden düşen bir yıldızın sahibini araması',
    genre: 'masalsi',
  },
  {
    characters: 'Genç bir hattat çırağı ve Venedikli bir ressam',
    place: "16. yüzyıl İstanbul'u, Kapalıçarşı yakınındaki bir nakkaşhane",
    time: 'Kanuni Sultan Süleyman devri',
    plot: 'Padişaha sunulacak minyatürden bir sayfanın gizemli şekilde kaybolması',
    genre: 'tarihi',
  },
  {
    characters: 'Duygularını yeni keşfeden bir bakım robotu ve inatçı bir botanikçi',
    place: "Mars'taki son sera kolonisi",
    time: 'Uzak bir gelecek, 2387 yılı',
    plot: 'Koloninin son tohumunun aniden konuşmaya başlaması',
    genre: 'bilimkurgu',
  },
  {
    characters: 'Uçmaktan korkan bir leylek yavrusu ve cesur bir kaplumbağa',
    place: 'Kapadokya\'da peri bacalarının arasındaki bir çiftlik',
    time: 'Göç mevsiminin arifesi',
    plot: 'Sürünün yola çıkmasına sadece üç gün kalması',
    genre: 'cocuk',
  },
];
